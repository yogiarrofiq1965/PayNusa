import { NextResponse } from "next/server";
import { getAuthContext, writeAuditLog } from "@/lib/auth/session";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createWithdrawalSchema } from "@/lib/validations/schemas";
import {
  evaluatePinLockout,
  nextPinLockoutState,
  verifyTransactionPin,
} from "@/lib/security/pin";
import {
  calculateWithdrawal,
  DEFAULT_WITHDRAWAL_FEE_IDR,
} from "@/lib/ledger/calculator";
import { generateReferenceId } from "@/lib/utils";
import { getPayoutProvider } from "@/lib/providers";

export async function POST(request: Request) {
  const ctx = await getAuthContext();
  if (!ctx?.merchant) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = createWithdrawalSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        success: false,
        error: "Validasi formulir pencairan gagal.",
        details: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json({ success: false, error: "Database unavailable" }, { status: 503 });
  }

  const { data: profile } = await admin
    .from("profiles")
    .select("transaction_pin_hash, pin_failed_attempts, pin_locked_until")
    .eq("id", ctx.userId)
    .maybeSingle();

  if (!profile?.transaction_pin_hash) {
    return NextResponse.json(
      {
        success: false,
        error: "Anda belum mengatur PIN keamanan transaksi. Atur di menu Security Settings terlebih dahulu.",
      },
      { status: 400 }
    );
  }

  const lock = evaluatePinLockout(profile.pin_failed_attempts, profile.pin_locked_until);
  if (lock.isLocked) {
    return NextResponse.json(
      {
        success: false,
        error: `PIN terkunci sementara karena terlalu banyak percobaan gagal. Coba lagi dalam ${lock.remainingMinutes} menit.`,
      },
      { status: 429 }
    );
  }

  const pinOk = await verifyTransactionPin(parsed.data.pin, profile.transaction_pin_hash);
  if (!pinOk) {
    const nextState = nextPinLockoutState(profile.pin_failed_attempts || 0);
    await admin
      .from("profiles")
      .update({
        pin_failed_attempts: nextState.pin_failed_attempts,
        pin_locked_until: nextState.pin_locked_until,
      })
      .eq("id", ctx.userId);

    return NextResponse.json(
      {
        success: false,
        error: nextState.locked
          ? "PIN salah 5 kali. Akun terkunci sementara selama 15 menit."
          : "PIN keamanan transaksi tidak cocok.",
      },
      { status: 403 }
    );
  }

  // Reset failed PIN attempts on success
  if ((profile.pin_failed_attempts || 0) > 0) {
    await admin
      .from("profiles")
      .update({ pin_failed_attempts: 0, pin_locked_until: null })
      .eq("id", ctx.userId);
  }

  if (ctx.merchant.status === "suspended" || !ctx.merchant.is_active) {
    return NextResponse.json(
      { success: false, error: "Akun merchant Anda sedang tidak aktif atau ditangguhkan." },
      { status: 403 }
    );
  }

  const calc = calculateWithdrawal(parsed.data.amount, DEFAULT_WITHDRAWAL_FEE_IDR);
  const referenceId = generateReferenceId("WDR");
  const payoutProvider = getPayoutProvider();

  const { data: holdRes, error: holdErr } = await admin.rpc(
    "request_withdrawal_hold",
    {
      p_merchant_id: ctx.merchant.id,
      p_user_id: ctx.userId,
      p_reference_id: referenceId,
      p_idempotency_key: parsed.data.idempotency_key || referenceId,
      p_method_type: parsed.data.method_type,
      p_channel_code: parsed.data.channel_code,
      p_channel_name: parsed.data.channel_name,
      p_account_number: parsed.data.account_number,
      p_account_holder_name: parsed.data.account_holder_name,
      p_amount: calc.requestedAmount,
      p_fee_amount: calc.feeAmount,
      p_payout_timing: parsed.data.payout_timing,
      p_scheduled_for: parsed.data.scheduled_for || null,
      p_provider_name: payoutProvider.name,
      p_environment: ctx.merchant.environment,
    }
  );

  if (holdErr || !holdRes?.ok) {
    return NextResponse.json(
      {
        success: false,
        error:
          holdRes?.error === "INSUFFICIENT_BALANCE"
            ? `Saldo tersedia tidak mencukupi. Dibutuhkan Rp${calc.totalDebited.toLocaleString("id-ID")} (termasuk biaya transfer Rp1.500).`
            : holdErr?.message || "Gagal menahan saldo pencairan.",
      },
      { status: 400 }
    );
  }

  const disb = await payoutProvider.createDisbursement({
    referenceId,
    amount: calc.requestedAmount,
    channelCode: parsed.data.channel_code,
    accountNumber: parsed.data.account_number,
    accountHolderName: parsed.data.account_holder_name,
    idempotencyKey: referenceId,
  });

  if (!disb.success) {
    await admin.rpc("finalize_withdrawal_failed", {
      p_withdrawal_id: holdRes.withdrawal_id,
      p_reason: disb.errorMessage || "Disbursement provider belum aktif",
    });

    return NextResponse.json(
      {
        success: false,
        integration_ready: disb.integrationReady,
        error: `${disb.errorMessage} Dana yang ditahan telah dikembalikan ke saldo tersedia.`,
      },
      { status: disb.integrationReady ? 502 : 503 }
    );
  }

  await admin
    .from("withdrawals")
    .update({ status: "PROCESSING", provider_reference: disb.providerReference || null })
    .eq("id", holdRes.withdrawal_id);

  await writeAuditLog({
    actorId: ctx.userId,
    merchantId: ctx.merchant.id,
    action: "WITHDRAWAL_REQUESTED",
    resourceType: "withdrawal",
    resourceId: holdRes.withdrawal_id,
    details: { amount: calc.requestedAmount, fee: calc.feeAmount, channel: parsed.data.channel_code },
  });

  return NextResponse.json(
    {
      success: true,
      data: {
        withdrawal_id: holdRes.withdrawal_id,
        reference_id: referenceId,
        amount: calc.requestedAmount,
        fee_amount: calc.feeAmount,
        total_debited: calc.totalDebited,
        status: "PROCESSING",
      },
    },
    { status: 201 }
  );
}
