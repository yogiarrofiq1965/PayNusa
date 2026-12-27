import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthContext, writeAuditLog } from "@/lib/auth/session";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getPaymentProvider } from "@/lib/providers";
import { generateReferenceId } from "@/lib/utils";
import { generateWebhookSecret } from "@/lib/security/crypto";
import { validateSafeCallbackUrl } from "@/lib/security/url-validator";
import { sendDynamicQrisCallback } from "@/lib/webhooks/qris-callback";

const createDynamicQrisSchema = z.object({
  merchant_name: z.string().min(2, "Nama toko / merchant minimal 2 karakter").max(120),
  amount: z
    .number()
    .int("Nominal harus bilangan bulat IDR")
    .min(1000, "Nominal minimum Rp1.000")
    .max(50000000, "Nominal maksimum Rp50.000.000"),
  description: z.string().max(255).optional(),
  external_reference: z.string().max(120).optional(),
  callback_url: z.string().min(1, "Callback URL wajib diisi untuk QRIS Dinamis"),
  expires_in_seconds: z.number().int().min(300).max(86400).default(1800),
});

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx?.merchant) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json({ success: false, error: "Database unavailable" }, { status: 503 });
  }

  const [{ data: qrisRows, error }, { data: logs }] = await Promise.all([
    admin
      .from("dynamic_qris")
      .select("*")
      .eq("merchant_id", ctx.merchant.id)
      .order("created_at", { ascending: false })
      .limit(100),
    admin
      .from("qris_callback_logs")
      .select("id, dynamic_qris_id, event_type, http_status, response_body, attempt_number, status, sent_at")
      .eq("merchant_id", ctx.merchant.id)
      .order("sent_at", { ascending: false })
      .limit(50),
  ]);

  if (error) {
    return NextResponse.json(
      {
        success: false,
        error: `Tabel dynamic_qris belum tersedia atau error: ${error.message}. Jalankan migration 00004_qris_separation_and_callbacks.sql di Supabase.`,
      },
      { status: 500 }
    );
  }

  return NextResponse.json({
    success: true,
    data: qrisRows ?? [],
    callback_logs: logs ?? [],
  });
}

export async function POST(request: Request) {
  const ctx = await getAuthContext();
  if (!ctx?.merchant) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = createDynamicQrisSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        success: false,
        error: "Validasi QRIS Dinamis gagal.",
        details: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const urlCheck = validateSafeCallbackUrl(parsed.data.callback_url, {
    allowHttp: process.env.NODE_ENV !== "production",
  });
  if (!urlCheck.valid) {
    return NextResponse.json(
      { success: false, error: urlCheck.reason },
      { status: 400 }
    );
  }

  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json({ success: false, error: "Database unavailable" }, { status: 503 });
  }

  const referenceId = generateReferenceId("TXN");
  const provider = getPaymentProvider();
  const providerResult = await provider.createPayment({
    referenceId,
    amount: parsed.data.amount,
    currency: "IDR",
    customerName: parsed.data.merchant_name,
    description: parsed.data.description || `QRIS Dinamis ${parsed.data.merchant_name}`,
    paymentMethod: "QRIS",
    expiresInSeconds: parsed.data.expires_in_seconds,
  });

  const expiresAt =
    providerResult.expiresAt ||
    new Date(Date.now() + parsed.data.expires_in_seconds * 1000).toISOString();

  // Create linked transaction row
  const { data: tx } = await admin
    .from("transactions")
    .insert({
      merchant_id: ctx.merchant.id,
      user_id: ctx.userId,
      reference_id: referenceId,
      external_id: parsed.data.external_reference || null,
      customer_name: parsed.data.merchant_name,
      description: parsed.data.description || `QRIS Dinamis - ${parsed.data.merchant_name}`,
      amount: parsed.data.amount,
      net_amount: parsed.data.amount,
      payment_method: "QRIS_DINAMIS",
      qris_payload: providerResult.qrisString || null,
      provider_name: providerResName(providerResult.providerName),
      provider_reference: providerResult.providerReference || null,
      environment: ctx.merchant.environment,
      status: "PENDING",
      expired_at: expiresAt,
      metadata: {
        qris_category: "dynamic",
        merchant_name: parsed.data.merchant_name,
        callback_url: parsed.data.callback_url,
        integration_ready: providerResult.integrationReady,
        provider_error: providerResult.errorMessage || null,
      },
    })
    .select("id")
    .single();

  const { secret: callbackSecret, secretHash: callbackSecretHash } =
    generateWebhookSecret();

  const { data: created, error } = await admin
    .from("dynamic_qris")
    .insert({
      merchant_id: ctx.merchant.id,
      user_id: ctx.userId,
      transaction_id: tx?.id || null,
      reference_id: referenceId,
      external_reference: parsed.data.external_reference || null,
      merchant_name: parsed.data.merchant_name,
      amount: parsed.data.amount,
      description: parsed.data.description || null,
      callback_url: parsed.data.callback_url.trim(),
      callback_secret_hash: callbackSecretHash,
      qris_payload: providerResult.qrisString || null,
      qris_image_url: providerResult.qrisImageUrl || null,
      provider_name: providerResName(providerResult.providerName),
      provider_reference: providerResult.providerReference || null,
      environment: ctx.merchant.environment,
      payment_status: "Pending",
      callback_status: "Pending",
      expires_at: expiresAt,
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }

  await writeAuditLog({
    actorId: ctx.userId,
    merchantId: ctx.merchant.id,
    action: "DYNAMIC_QRIS_CREATED",
    resourceType: "dynamic_qris",
    resourceId: created.id,
    details: { merchant_name: parsed.data.merchant_name, amount: parsed.data.amount },
  });

  // Note: Callback is NEVER sent on creation — ONLY after verified provider payment webhook.
  return NextResponse.json(
    {
      success: true,
      integration_ready: providerResult.integrationReady,
      provider_message: providerResult.success
        ? undefined
        : providerResult.errorMessage,
      callback_secret: callbackSecret,
      data: created,
    },
    { status: 201 }
  );
}

export async function PATCH(request: Request) {
  const ctx = await getAuthContext();
  if (!ctx?.merchant) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    action?: "retry_callback" | "cancel";
    id?: string;
  };

  if (!body.id) {
    return NextResponse.json({ success: false, error: "ID QRIS wajib diisi." }, { status: 400 });
  }

  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json({ success: false, error: "Database unavailable" }, { status: 503 });
  }

  const { data: item } = await admin
    .from("dynamic_qris")
    .select("id, merchant_id, payment_status")
    .eq("id", body.id)
    .eq("merchant_id", ctx.merchant.id)
    .maybeSingle();

  if (!item) {
    return NextResponse.json({ success: false, error: "QRIS Dinamis tidak ditemukan." }, { status: 404 });
  }

  if (body.action === "cancel") {
    if (item.payment_status !== "Pending") {
      return NextResponse.json(
        { success: false, error: "Hanya QRIS berstatus Pending yang dapat dibatalkan." },
        { status: 400 }
      );
    }
    await admin
      .from("dynamic_qris")
      .update({ payment_status: "Cancelled" })
      .eq("id", item.id);
    return NextResponse.json({ success: true, message: "QRIS Dinamis dibatalkan." });
  }

  if (body.action === "retry_callback") {
    const res = await sendDynamicQrisCallback({
      dynamicQrisId: item.id,
      eventType:
        item.payment_status === "Paid"
          ? "payment.paid"
          : item.payment_status === "Expired"
            ? "payment.expired"
            : "payment.failed",
    });

    if (!res.sent && res.reason === "UNVERIFIED_PAYMENT") {
      return NextResponse.json({ success: false, error: res.responseBody }, { status: 400 });
    }

    return NextResponse.json({
      success: res.status === "Success",
      callback_result: res,
    });
  }

  return NextResponse.json({ success: false, error: "Aksi tidak dikenali." }, { status: 400 });
}

function providerResName(name?: string) {
  return name || "unconfigured";
}
