import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { hmacSha256Hex } from "@/lib/security/crypto";
import crypto from "crypto";

export interface OutboundWebhookPayload {
  event_id: string;
  event_type: string;
  created_at: string;
  data: Record<string, unknown>;
}

/**
 * Dispatches signed webhooks to active merchant endpoints and logs delivery attempts.
 * Uses exponential backoff schedule: 1m, 5m, 15m, 60m, 6h.
 */
export function getNextRetryTimestamp(attemptCount: number): string {
  const backoffMinutes = [1, 5, 15, 60, 360];
  const delay = backoffMinutes[Math.min(attemptCount, backoffMinutes.length - 1)] ?? 360;
  return new Date(Date.now() + delay * 60 * 1000).toISOString();
}

export async function dispatchMerchantWebhook(params: {
  merchantId: string;
  eventType: string;
  data: Record<string, unknown>;
}): Promise<{ dispatched: number; delivered: number }> {
  const admin = createAdminSupabaseClient();
  if (!admin) return { dispatched: 0, delivered: 0 };

  const { data: endpoints } = await admin
    .from("webhook_endpoints")
    .select("*")
    .eq("merchant_id", params.merchantId)
    .eq("is_active", true);

  if (!endpoints || endpoints.length === 0) {
    return { dispatched: 0, delivered: 0 };
  }

  let dispatched = 0;
  let delivered = 0;

  for (const ep of endpoints) {
    const subscribedEvents = (ep.events as string[]) || [];
    if (!subscribedEvents.includes(params.eventType)) continue;

    const eventId = `evt_${crypto.randomBytes(12).toString("hex")}`;
    const bodyObj: OutboundWebhookPayload = {
      event_id: eventId,
      event_type: params.eventType,
      created_at: new Date().toISOString(),
      data: params.data,
    };
    const rawBody = JSON.stringify(bodyObj);
    const signature = hmacSha256Hex(ep.secret_hash, rawBody);

    let responseStatus: number | null = null;
    let responseBody = "";
    let status: "DELIVERED" | "RETRYING" | "FAILED" = "RETRYING";

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      const res = await fetch(ep.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-PayNusa-Event": params.eventType,
          "X-PayNusa-Event-Id": eventId,
          "X-PayNusa-Signature": signature,
        },
        body: rawBody,
        signal: controller.signal,
      });
      clearTimeout(timeout);
      responseStatus = res.status;
      responseBody = (await res.text()).slice(0, 1000);
      status = res.ok ? "DELIVERED" : "RETRYING";
      if (res.ok) delivered++;
    } catch (err) {
      responseBody = err instanceof Error ? err.message : "Delivery timeout/error";
      status = "RETRYING";
    }

    dispatched++;

    await admin.from("webhook_deliveries").insert({
      endpoint_id: ep.id,
      merchant_id: params.merchantId,
      event_type: params.eventType,
      event_id: eventId,
      payload: bodyObj,
      signature,
      response_status: responseStatus,
      response_body: responseBody,
      attempt_count: 1,
      max_attempts: 5,
      next_retry_at: status === "RETRYING" ? getNextRetryTimestamp(1) : null,
      delivered_at: status === "DELIVERED" ? new Date().toISOString() : null,
      status,
    });
  }

  return { dispatched, delivered };
}
