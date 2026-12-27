import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { hmacSha256Hex } from "@/lib/security/crypto";
import { validateSafeCallbackUrl } from "@/lib/security/url-validator";
import { getNextRetryTimestamp } from "@/lib/webhooks/dispatcher";

export interface DynamicQrisCallbackResult {
  sent: boolean;
  status: "Pending" | "Success" | "Failed" | "Retrying";
  httpStatus: number | null;
  responseBody: string;
  idempotent?: boolean;
  reason?: string;
}

/**
 * Dispatches a signed callback for a verified Dynamic QRIS payment event.
 * - NEVER called on QRIS creation; ONLY triggered after verified provider notification.
 * - Validates callback_url against SSRF attacks before making any outbound HTTP request.
 * - Logs every delivery attempt into qris_callback_logs for full auditability & retry.
 */
export async function sendDynamicQrisCallback(params: {
  dynamicQrisId: string;
  eventType: "payment.paid" | "payment.failed" | "payment.expired";
  idempotencyKey?: string;
}): Promise<DynamicQrisCallbackResult> {
  const admin = createAdminSupabaseClient();
  if (!admin) {
    return {
      sent: false,
      status: "Failed",
      httpStatus: null,
      responseBody: "Supabase admin client unavailable",
    };
  }

  const { data: qris } = await admin
    .from("dynamic_qris")
    .select("*")
    .eq("id", params.dynamicQrisId)
    .maybeSingle();

  if (!qris) {
    return {
      sent: false,
      status: "Failed",
      httpStatus: null,
      responseBody: "Dynamic QRIS record not found",
    };
  }

  // Strictly refuse to send callback for unverified Paid events
  if (params.eventType === "payment.paid" && qris.payment_status !== "Paid") {
    return {
      sent: false,
      status: "Pending",
      httpStatus: null,
      responseBody: "Callback ditahan: status pembayaran belum terverifikasi Paid oleh provider.",
      reason: "UNVERIFIED_PAYMENT",
    };
  }

  if (!qris.callback_url) {
    return {
      sent: false,
      status: "Pending",
      httpStatus: null,
      responseBody: "Callback URL belum dikonfigurasi.",
      reason: "NO_CALLBACK_URL",
    };
  }

  // SSRF safety check before outbound request
  const urlCheck = validateSafeCallbackUrl(qris.callback_url, {
    allowHttp: process.env.NODE_ENV !== "production",
  });
  if (!urlCheck.valid) {
    await admin
      .from("dynamic_qris")
      .update({
        callback_status: "Failed",
        callback_last_response: urlCheck.reason || "Invalid callback URL",
      })
      .eq("id", qris.id);

    return {
      sent: false,
      status: "Failed",
      httpStatus: null,
      responseBody: urlCheck.reason || "Blocked unsafe callback URL",
    };
  }

  const idemKey =
    params.idempotencyKey || `${qris.reference_id}:${params.eventType}`;

  // Check if a successful delivery already exists for this idempotency key
  const { data: alreadySent } = await admin
    .from("qris_callback_logs")
    .select("id, http_status")
    .eq("dynamic_qris_id", qris.id)
    .eq("idempotency_key", idemKey)
    .eq("status", "Success")
    .limit(1)
    .maybeSingle();

  if (alreadySent) {
    return {
      sent: true,
      status: "Success",
      httpStatus: alreadySent.http_status,
      responseBody: "Idempotent: callback sukses sebelumnya sudah tercatat.",
      idempotent: true,
    };
  }

  const attemptNumber = Number(qris.callback_attempts || 0) + 1;
  const payloadObj = {
    event: params.eventType,
    transaction_id: qris.transaction_id,
    reference_id: qris.reference_id,
    external_reference: qris.external_reference,
    merchant_name: qris.merchant_name,
    amount: Number(qris.amount),
    currency: qris.currency,
    payment_status: qris.payment_status,
    paid_at: qris.paid_at,
    timestamp: new Date().toISOString(),
  };
  const rawBody = JSON.stringify(payloadObj);
  const signingKey =
    qris.callback_secret_hash || process.env.WEBHOOK_SIGNING_MASTER_SECRET || "nusapay-default-key";
  const signature = hmacSha256Hex(signingKey, rawBody);

  let httpStatus: number | null = null;
  let responseBody = "";
  let status: "Success" | "Retrying" | "Failed" = "Retrying";

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(qris.callback_url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-NusaPay-Event": params.eventType,
        "X-NusaPay-Idempotency-Key": idemKey,
        "X-NusaPay-Signature": signature,
      },
      body: rawBody,
      signal: controller.signal,
    });
    clearTimeout(timeout);
    httpStatus = res.status;
    responseBody = (await res.text()).slice(0, 1000);
    status = res.ok ? "Success" : attemptNumber >= 5 ? "Failed" : "Retrying";
  } catch (err) {
    responseBody = err instanceof Error ? err.message : "Callback timeout/network error";
    status = attemptNumber >= 5 ? "Failed" : "Retrying";
  }

  const nowIso = new Date().toISOString();
  await admin.from("qris_callback_logs").insert({
    dynamic_qris_id: qris.id,
    merchant_id: qris.merchant_id,
    idempotency_key: idemKey,
    callback_url: qris.callback_url,
    event_type: params.eventType,
    request_payload: payloadObj,
    signature,
    http_status: httpStatus,
    response_body: responseBody,
    attempt_number: attemptNumber,
    status,
    next_retry_at: status === "Retrying" ? getNextRetryTimestamp(attemptNumber) : null,
    sent_at: nowIso,
  });

  await admin
    .from("dynamic_qris")
    .update({
      callback_status: status,
      callback_attempts: attemptNumber,
      callback_last_sent_at: nowIso,
      callback_last_http_status: httpStatus,
      callback_last_response: responseBody,
    })
    .eq("id", qris.id);

  return {
    sent: true,
    status,
    httpStatus,
    responseBody,
  };
}
