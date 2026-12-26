import { NextResponse } from "next/server";
import { getAuthContext, writeAuditLog } from "@/lib/auth/session";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { webhookEndpointSchema } from "@/lib/validations/schemas";
import { generateWebhookSecret } from "@/lib/security/crypto";
import { dispatchMerchantWebhook } from "@/lib/webhooks/dispatcher";

export async function POST(request: Request) {
  const ctx = await getAuthContext();
  if (!ctx?.merchant) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }
  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json({ success: false, error: "Database unavailable" }, { status: 503 });
  }

  const body = await request.json().catch(() => ({}));

  if (body.action === "test") {
    const res = await dispatchMerchantWebhook({
      merchantId: ctx.merchant.id,
      eventType: "payment.pending",
      data: {
        test: true,
        reference_id: "TEST-WEBHOOK-UI",
        amount: 25000,
        status: "PENDING",
      },
    });
    return NextResponse.json({ success: true, ...res });
  }

  if (body.action === "rotate_secret" && body.endpointId) {
    const { secret, secretHash } = generateWebhookSecret();
    await admin
      .from("webhook_endpoints")
      .update({ secret_hash: secretHash })
      .eq("id", body.endpointId)
      .eq("merchant_id", ctx.merchant.id);

    await writeAuditLog({
      actorId: ctx.userId,
      merchantId: ctx.merchant.id,
      action: "WEBHOOK_SECRET_ROTATED",
      resourceType: "webhook_endpoint",
      resourceId: body.endpointId,
    });

    return NextResponse.json({
      success: true,
      webhook_secret: secret,
      warning: "Simpan Webhook Secret ini sekarang. Tidak akan ditampilkan lagi.",
    });
  }

  if (body.action === "delete" && body.endpointId) {
    await admin
      .from("webhook_endpoints")
      .delete()
      .eq("id", body.endpointId)
      .eq("merchant_id", ctx.merchant.id);
    return NextResponse.json({ success: true });
  }

  const parsed = webhookEndpointSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: "Validasi webhook gagal.", details: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  const { secret, secretHash } = generateWebhookSecret();
  const { data: endpoint, error } = await admin
    .from("webhook_endpoints")
    .insert({
      merchant_id: ctx.merchant.id,
      url: parsed.data.url,
      description: parsed.data.description || null,
      events: parsed.data.events,
      is_active: parsed.data.is_active,
      secret_hash: secretHash,
    })
    .select("id, url, description, events, is_active, created_at")
    .single();

  if (error) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }

  return NextResponse.json(
    {
      success: true,
      webhook_secret: secret,
      warning: "Simpan Webhook Secret ini sekarang. Tidak akan ditampilkan lagi.",
      data: endpoint,
    },
    { status: 201 }
  );
}
