import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/session";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createPaymentSchema } from "@/lib/validations/schemas";
import { getPaymentProvider } from "@/lib/providers";
import { generateReferenceId } from "@/lib/utils";

export async function POST(request: Request) {
  const ctx = await getAuthContext();
  if (!ctx?.merchant) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = createPaymentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: "Validasi gagal", details: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json({ success: false, error: "Database unavailable" }, { status: 503 });
  }

  const referenceId = generateReferenceId("TXN");
  const provider = getPaymentProvider();
  const providerRes = await provider.createPayment({
    referenceId,
    amount: parsed.data.amount,
    currency: "IDR",
    customerName: parsed.data.customer_name,
    customerEmail: parsed.data.customer_email || undefined,
    description: parsed.data.description,
    paymentMethod: parsed.data.payment_method,
    expiresInSeconds: parsed.data.expires_in_seconds,
  });

  const expiresAt =
    providerRes.expiresAt ||
    new Date(Date.now() + parsed.data.expires_in_seconds * 1000).toISOString();

  const { data: tx, error } = await admin
    .from("transactions")
    .insert({
      merchant_id: ctx.merchant.id,
      user_id: ctx.userId,
      reference_id: referenceId,
      customer_name: parsed.data.customer_name || null,
      customer_email: parsed.data.customer_email || null,
      description: parsed.data.description || null,
      amount: parsed.data.amount,
      net_amount: parsed.data.amount,
      payment_method: parsed.data.payment_method,
      qris_payload: providerRes.qrisString || null,
      payment_url: providerRes.checkoutUrl || null,
      provider_name: providerRes.providerName,
      provider_reference: providerRes.providerReference || null,
      environment: ctx.merchant.environment,
      status: "PENDING",
      expired_at: expiresAt,
      metadata: {
        integration_ready: providerRes.integrationReady,
        provider_note: providerRes.errorMessage || null,
      },
    })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }

  return NextResponse.json(
    {
      success: true,
      integration_ready: providerRes.integrationReady,
      provider_message: providerRes.success ? undefined : providerRes.errorMessage,
      data: tx,
    },
    { status: 201 }
  );
}
