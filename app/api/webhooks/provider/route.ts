import { NextResponse } from "next/server";
import { getPaymentProvider } from "@/lib/providers";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { dispatchMerchantWebhook } from "@/lib/webhooks/dispatcher";
import { sendDynamicQrisCallback } from "@/lib/webhooks/qris-callback";

/**
 * Inbound official payment & disbursement provider webhook endpoint.
 * - Verifies provider signature before touching any transaction/ledger
 * - Stores provider_events with UNIQUE(provider_name, event_id) for strict idempotency
 * - Executes atomic PostgreSQL ledger RPC functions
 * - Dispatches signed outbound merchant webhooks
 */
export async function POST(request: Request) {
  const rawBody = await request.text();
  const url = new URL(request.url);
  const providerOverride = url.searchParams.get("provider") || undefined;
  const provider = getPaymentProvider(providerOverride);

  const verification = await provider.verifyWebhook(request.headers, rawBody);
  if (!verification.valid) {
    return NextResponse.json(
      { ok: false, error: verification.reason || "Invalid webhook signature" },
      { status: 401 }
    );
  }

  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json({ ok: false, error: "Database unavailable" }, { status: 503 });
  }

  const eventId = verification.eventId || `evt-${Date.now()}`;

  // Idempotency guard via provider_events UNIQUE(provider_name, event_id)
  const { error: eventErr } = await admin.from("provider_events").insert({
    provider_name: provider.name,
    event_id: eventId,
    event_type: verification.eventType || "unknown",
    reference_id: verification.referenceId || null,
    signature_valid: true,
    payload: verification.rawPayload || {},
    processed: false,
  });

  if (eventErr) {
    if (eventErr.code === "23505") {
      return NextResponse.json({ ok: true, idempotent: true });
    }
    return NextResponse.json({ ok: false, error: eventErr.message }, { status: 500 });
  }

  const referenceId = verification.referenceId;
  if (!referenceId) {
    return NextResponse.json({ ok: true, ignored: true, reason: "Missing reference_id" });
  }

  // Handle disbursement / withdrawal webhook
  if (referenceId.startsWith("WDR-")) {
    const { data: wd } = await admin
      .from("withdrawals")
      .select("id, merchant_id, reference_id, amount, status")
      .eq("reference_id", referenceId)
      .maybeSingle();

    if (wd) {
      if (verification.status === "SUCCESS") {
        await admin.rpc("finalize_withdrawal_success", {
          p_withdrawal_id: wd.id,
          p_provider_reference: verification.providerReference || null,
        });
        await dispatchMerchantWebhook({
          merchantId: wd.merchant_id,
          eventType: "withdrawal.success",
          data: { reference_id: wd.reference_id, amount: wd.amount, status: "SUCCESS" },
        });
      } else if (verification.status === "FAILED") {
        await admin.rpc("finalize_withdrawal_failed", {
          p_withdrawal_id: wd.id,
          p_reason: verification.reason || "Provider disbursement failed",
        });
        await dispatchMerchantWebhook({
          merchantId: wd.merchant_id,
          eventType: "withdrawal.failed",
          data: { reference_id: wd.reference_id, amount: wd.amount, status: "FAILED" },
        });
      }
    }
  } else {
    // Handle payment transaction webhook
    const { data: tx } = await admin
      .from("transactions")
      .select("id, merchant_id, reference_id, amount, status")
      .eq("reference_id", referenceId)
      .maybeSingle();

    if (tx) {
      // Strictly validate amount matches expected transaction amount
      if (
        verification.amount &&
        verification.amount > 0 &&
        Math.round(verification.amount) !== Number(tx.amount)
      ) {
        await admin
          .from("provider_events")
          .update({ error_message: "AMOUNT_MISMATCH" })
          .eq("provider_name", provider.name)
          .eq("event_id", eventId);

        return NextResponse.json(
          { ok: false, error: "Transaction amount mismatch" },
          { status: 400 }
        );
      }

      if (verification.status === "PAID") {
        const { data: rpcRes } = await admin.rpc("record_payment_paid", {
          p_transaction_id: tx.id,
          p_provider_name: provider.name,
          p_provider_reference: verification.providerReference || null,
          p_provider_fee: verification.providerFee || 0,
          p_event_id: eventId,
        });

        if (rpcRes?.ok && !rpcRes?.idempotent) {
          await dispatchMerchantWebhook({
            merchantId: tx.merchant_id,
            eventType: "payment.paid",
            data: {
              id: tx.id,
              reference_id: tx.reference_id,
              amount: tx.amount,
              status: "PAID",
            },
          });

          // If linked to a Dynamic QRIS, update status & send verified callback
          const { data: dyn } = await admin
            .from("dynamic_qris")
            .select("id")
            .eq("reference_id", tx.reference_id)
            .maybeSingle();

          if (dyn) {
            await admin
              .from("dynamic_qris")
              .update({ payment_status: "Paid", paid_at: new Date().toISOString() })
              .eq("id", dyn.id);

            await sendDynamicQrisCallback({
              dynamicQrisId: dyn.id,
              eventType: "payment.paid",
              idempotencyKey: `${tx.reference_id}:payment.paid`,
            });
          }
        }
      } else if (verification.status === "FAILED" || verification.status === "EXPIRED") {
        await admin
          .from("transactions")
          .update({ status: verification.status })
          .eq("id", tx.id)
          .eq("status", "PENDING");

        await dispatchMerchantWebhook({
          merchantId: tx.merchant_id,
          eventType: `payment.${verification.status.toLowerCase()}`,
          data: {
            id: tx.id,
            reference_id: tx.reference_id,
            amount: tx.amount,
            status: verification.status,
          },
        });

        const { data: dyn } = await admin
          .from("dynamic_qris")
          .select("id")
          .eq("reference_id", tx.reference_id)
          .maybeSingle();

        if (dyn) {
          const mapped = verification.status === "EXPIRED" ? "Expired" : "Failed";
          await admin
            .from("dynamic_qris")
            .update({ payment_status: mapped })
            .eq("id", dyn.id);

          await sendDynamicQrisCallback({
            dynamicQrisId: dyn.id,
            eventType: verification.status === "EXPIRED" ? "payment.expired" : "payment.failed",
            idempotencyKey: `${tx.reference_id}:payment.${verification.status.toLowerCase()}`,
          });
        }
      }
    }
  }

  await admin
    .from("provider_events")
    .update({ processed: true, processed_at: new Date().toISOString() })
    .eq("provider_name", provider.name)
    .eq("event_id", eventId);

  return NextResponse.json({ ok: true, processed: true });
}
