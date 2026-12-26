import { NextResponse } from "next/server";
import { authenticateApiV1Request } from "@/lib/auth/api-key";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createPaymentSchema } from "@/lib/validations/schemas";
import { getPaymentProvider } from "@/lib/providers";
import { generateReferenceId } from "@/lib/utils";
import { dispatchMerchantWebhook } from "@/lib/webhooks/dispatcher";

export async function POST(request: Request) {
  const startedAt = Date.now();
  const rawBody = await request.text();
  const auth = await authenticateApiV1Request(request, rawBody, "payments:write");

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
    return NextResponse.json(
      { success: false, error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const validation = createPaymentSchema.safeParse(parsedBody);
  if (!validation.success) {
    return NextResponse.json(
      {
        success: false,
        error: "Validasi gagal",
        details: validation.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const input = validation.data;
  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json(
      { success: false, error: "Database server belum dikonfigurasi." },
      { status: 503 }
    );
  }

  const idempotencyKey =
    request.headers.get("idempotency-key") || input.idempotency_key || null;

  if (idempotencyKey) {
    const { data: existing } = await admin
      .from("transactions")
      .select("*")
      .eq("merchant_id", auth.merchantId)
      .eq("idempotency_key", idempotencyKey)
      .maybeSingle();

    if (existing) {
      return NextResponse.json({
        success: true,
        idempotent: true,
        data: existing,
      });
    }
  }

  const referenceId = generateReferenceId("TXN");
  const provider = getPaymentProvider();
  const providerResult = await provider.createPayment({
    referenceId,
    amount: input.amount,
    currency: "IDR",
    customerName: input.customer_name,
    customerEmail: input.customer_email || undefined,
    description: input.description,
    paymentMethod: input.payment_method,
    expiresInSeconds: input.expires_in_seconds,
  });

  const expiresAt =
    providerResult.expiresAt ||
    new Date(Date.now() + input.expires_in_seconds * 1000).toISOString();

  const { data: tx, error: txError } = await admin
    .from("transactions")
    .insert({
      merchant_id: auth.merchantId,
      user_id: auth.userId,
      reference_id: referenceId,
      external_id: input.external_id || null,
      idempotency_key: idempotencyKey,
      customer_name: input.customer_name || null,
      customer_email: input.customer_email || null,
      customer_phone: input.customer_phone || null,
      description: input.description || null,
      amount: input.amount,
      net_amount: input.amount,
      currency: "IDR",
      payment_method: input.payment_method,
      qris_payload: providerResult.qrisString || null,
      payment_url: providerResult.checkoutUrl || null,
      provider_name: providerResult.providerName,
      provider_reference: providerResult.providerReference || null,
      environment: auth.environment || "sandbox",
      status: "PENDING",
      expired_at: expiresAt,
      metadata: {
        ...(input.metadata || {}),
        integration_ready: providerResult.integrationReady,
        provider_error: providerResult.errorMessage || null,
      },
    })
    .select()
    .single();

  if (txError || !tx) {
    return NextResponse.json(
      { success: false, error: txError?.message || "Gagal menyimpan transaksi." },
      { status: 500 }
    );
  }

  await admin.from("payment_sessions").insert({
    transaction_id: tx.id,
    merchant_id: auth.merchantId,
    session_token: generateReferenceId("SES"),
    provider_name: providerResult.providerName,
    provider_session_id: providerResult.providerReference || null,
    qris_string: providerResult.qrisString || null,
    qris_image_url: providerResult.qrisImageUrl || null,
    checkout_url: providerResult.checkoutUrl || null,
    raw_response: providerResult.rawResponse || {
      note: providerResult.errorMessage || null,
    },
    expires_at: expiresAt,
    status: providerResult.success ? "ACTIVE" : "AWAITING_PROVIDER_CONFIG",
  });

  await admin.from("api_request_logs").insert({
    merchant_id: auth.merchantId,
    api_key_id: auth.apiKeyId,
    method: "POST",
    path: "/api/v1/payments",
    status_code: providerResult.integrationReady ? (providerResult.success ? 201 : 502) : 202,
    idempotency_key: idempotencyKey,
    response_summary: { reference_id: referenceId, provider_ready: providerResult.integrationReady },
    duration_ms: Date.now() - startedAt,
  });

  await dispatchMerchantWebhook({
    merchantId: auth.merchantId,
    eventType: "payment.pending",
    data: {
      id: tx.id,
      reference_id: tx.reference_id,
      amount: tx.amount,
      status: tx.status,
      payment_method: tx.payment_method,
    },
  });

  return NextResponse.json(
    {
      success: true,
      integration_ready: providerResult.integrationReady,
      provider_message: providerResult.success ? undefined : providerResult.errorMessage,
      data: {
        id: tx.id,
        reference_id: tx.reference_id,
        external_id: tx.external_id,
        amount: tx.amount,
        currency: tx.currency,
        payment_method: tx.payment_method,
        qris_string: tx.qris_payload,
        qris_image_url: providerResult.qrisImageUrl || null,
        payment_url: tx.payment_url,
        status: tx.status,
        environment: tx.environment,
        expires_at: tx.expired_at,
      },
    },
    { status: providerResult.integrationReady ? 201 : 202 }
  );
}
