import { NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { generateReferenceId } from "@/lib/utils";
import { DEFAULT_SETTLEMENT_FEE_PERCENT } from "@/lib/ledger/calculator";
import { getPaymentProvider } from "@/lib/providers";
import { dispatchMerchantWebhook } from "@/lib/webhooks/dispatcher";
import { timingSafeEqualHex, sha256Hex } from "@/lib/security/crypto";

/**
 * Vercel Cron endpoint for scheduled automatic settlements (runs hourly in UTC).
 * Secured with CRON_SECRET Bearer token.
 * Applies 1.5% platform settlement fee via atomic double-entry ledger RPC.
 */
export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization") || "";

  if (!cronSecret) {
    return NextResponse.json(
      { ok: false, error: "CRON_SECRET belum dikonfigurasi." },
      { status: 503 }
    );
  }

  const provided = authHeader.replace(/^Bearer\s+/i, "");
  if (!timingSafeEqualHex(sha256Hex(provided), sha256Hex(cronSecret))) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json({ ok: false, error: "Database unavailable" }, { status: 503 });
  }

  const { data: cfg } = await admin
    .from("platform_config")
    .select("value")
    .eq("key", "settlement_fee_percent")
    .maybeSingle();

  const feePercent = Number(cfg?.value ?? DEFAULT_SETTLEMENT_FEE_PERCENT);
  const feeRate = feePercent / 100;
  const provider = getPaymentProvider();

  const { data: merchants } = await admin
    .from("merchants")
    .select("id, merchant_settings(settlement_schedule, auto_settlement_enabled)")
    .eq("is_active", true);

  const results: Array<Record<string, unknown>> = [];

  for (const merchant of merchants || []) {
    const settings = Array.isArray(merchant.merchant_settings)
      ? merchant.merchant_settings[0]
      : merchant.merchant_settings;

    if (settings && settings.auto_settlement_enabled === false) continue;

    const settlementRef = generateReferenceId("STL");
    const scheduleType = settings?.settlement_schedule || "daily";

    const { data: rpcRes, error } = await admin.rpc(
      "execute_merchant_settlement",
      {
        p_merchant_id: merchant.id,
        p_settlement_ref: settlementRef,
        p_fee_rate: feeRate,
        p_schedule_type: scheduleType,
        p_provider_name: provider.name,
      }
    );

    if (!error && rpcRes?.settled) {
      results.push({ merchant_id: merchant.id, ...rpcRes });
      await dispatchMerchantWebhook({
        merchantId: merchant.id,
        eventType: "settlement.completed",
        data: {
          settlement_ref: settlementRef,
          gross_amount: rpcRes.gross_amount,
          platform_fee_amount: rpcRes.platform_fee_amount,
          net_amount: rpcRes.net_amount,
          status: "COMPLETED",
        },
      });
    }
  }

  return NextResponse.json({
    ok: true,
    processed_count: results.length,
    fee_percent: feePercent,
    results,
  });
}
