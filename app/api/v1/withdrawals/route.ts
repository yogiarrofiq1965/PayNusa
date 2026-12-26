import { NextResponse } from "next/server";
import { authenticateApiV1Request } from "@/lib/auth/api-key";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createWithdrawalSchema } from "@/lib/validations/schemas";
import { verifyTransactionPin } from "@/lib/security/pin";
import { calculateWithdrawal, DEFAULT_WITHDRAWAL_FEE_IDR } from "@/lib/ledger/calculator";
import { generateReferenceId } from "@/lib/utils";
import { getPayoutProvider } from "@/lib/providers";

export async function POST(request: Request) {
  const rawBody = await request.text();
  const auth = await authenticateApiV1Request(request, rawBody, "withdrawals:write");
  if (!auth.ok || !auth.merchantId || !auth.userId) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.status }
    );
  }

  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ success: false, error: "Invalid JSON." }, { status: 400 });
  }

  const validation = createWithdrawalSchema.safeParse(parsedBody);
  if (!validation.success) {
    return NextResponse.json(
      {
        success: false,
        error: "Validasi pencairan gagal.",
        details: validation.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const input = validation.data;
  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json({ success: false, error: "Database unavailable" }, { status: 503 });
  }

  const { data: profile } = await admin
    .from("profiles")
    .select("transaction_pin_hash")
    .eq("id", auth.userId)
    .maybeSingle();

  const pinOk = await verifyTransactionPin(input.pin, profile?.transaction_pin_hash);
  if (!pinOk) {
    return NextResponse.json(
      { success: false, error: "PIN keamanan transaksi tidak valid." },
      { status: 403 }
    );
  }

  const calc = calculateWithdrawal(input.amount, DEFAULT_WITHDRAWAL_FEE_IDR);
  const referenceId = generateReferenceId("WDR");
  const payoutProvider = getPayoutProvider();

  const { data: holdRes, error: holdErr } = await admin.rpc(
    "request_withdrawal_hold",
    {
      p_merchant_id: auth.merchantId,
      p_user_id: auth.userId,
      p_reference_id: referenceId,
      p_idempotency_key: request.headers.get("idempotency-key") || input.idempotency_key || null,
      p_method_type: input.method_type,
      p_channel_code: input.channel_code,
      p_channel_name: input.channel_name,
      p_account_number: input.account_number,
      p_account_holder_name: input.account_holder_name,
      p_amount: calc.requestedAmount,
      p_fee_amount: calc.feeAmount,
      p_payout_timing: input.payout_timing,
      p_scheduled_for: input.scheduled_for || null,
      p_provider_name: payoutProvider.name,
      p_environment: auth.environment || "sandbox",
    }
  );

  if (holdErr || !holdRes?.ok) {
    return NextResponse.json(
      {
        success: false,
        error: holdRes?.error === "INSUFFICIENT_BALANCE"
          ? "Saldo withdrawable tidak mencukupi (termasuk biaya transfer Rp1.500)."
          : holdErr?.message || "Gagal memproses pencairan.",
      },
      { status: 400 }
    );
  }

  if (holdRes.idempotent) {
    return NextResponse.json({ success: true, idempotent: true, data: holdRes });
  }

  const disb = await payoutProvider.createDisbursement({
    referenceId,
    amount: calc.requestedAmount,
    channelCode: input.channel_code,
    accountNumber: input.account_number,
    accountHolderName: input.account_holder_name,
    idempotencyKey: referenceId,
  });

  if (!disb.success) {
    // Refund held balance immediately when provider rejects or is unconfigured
    await admin.rpc("finalize_withdrawal_failed", {
      p_withdrawal_id: holdRes.withdrawal_id,
      p_reason: disb.errorMessage || "Disbursement provider unavailable",
    });

    return NextResponse.json(
      {
        success: false,
        integration_ready: disb.integrationReady,
        error: disb.errorMessage || "Disbursement gagal dikirim ke provider. Saldo telah dikembalikan.",
      },
      { status: disb.integrationReady ? 502 : 503 }
    );
  }

  await admin
    .from("withdrawals")
    .update({ status: "PROCESSING", provider_reference: disb.providerReference || null })
    .eq("id", holdRes.withdrawal_id);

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
