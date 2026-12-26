import { NextResponse } from "next/server";
import { getAuthContext, writeAuditLog } from "@/lib/auth/session";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { generateApiKeyPair } from "@/lib/security/crypto";
import { getEnvMode } from "@/lib/utils";

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx?.merchant) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }
  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json({ success: false, error: "Database unavailable" }, { status: 503 });
  }

  const { data } = await admin
    .from("api_keys")
    .select("id, name, key_prefix, environment, permissions, is_active, last_used_at, revoked_at, created_at")
    .eq("merchant_id", ctx.merchant.id)
    .order("created_at", { ascending: false });

  return NextResponse.json({ success: true, data: data ?? [] });
}

export async function POST(request: Request) {
  const ctx = await getAuthContext();
  if (!ctx?.merchant) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }
  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json({ success: false, error: "Database unavailable" }, { status: 503 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    action?: "create" | "revoke" | "rotate";
    name?: string;
    keyId?: string;
  };

  if (body.action === "revoke" && body.keyId) {
    await admin
      .from("api_keys")
      .update({ is_active: false, revoked_at: new Date().toISOString() })
      .eq("id", body.keyId)
      .eq("merchant_id", ctx.merchant.id);

    await writeAuditLog({
      actorId: ctx.userId,
      merchantId: ctx.merchant.id,
      action: "API_KEY_REVOKED",
      resourceType: "api_key",
      resourceId: body.keyId,
    });

    return NextResponse.json({ success: true, message: "API Key dicabut." });
  }

  if (body.action === "rotate" && body.keyId) {
    await admin
      .from("api_keys")
      .update({ is_active: false, revoked_at: new Date().toISOString() })
      .eq("id", body.keyId)
      .eq("merchant_id", ctx.merchant.id);
  }

  const env = ctx.merchant.environment || getEnvMode();
  const pair = generateApiKeyPair(env);

  const { data: created, error } = await admin
    .from("api_keys")
    .insert({
      merchant_id: ctx.merchant.id,
      name: body.name?.trim() || "Merchant API Key",
      key_prefix: pair.keyPrefix,
      api_key_hash: pair.apiKeyHash,
      secret_hash: pair.secretHash,
      environment: env,
    })
    .select("id, name, key_prefix, environment, created_at")
    .single();

  if (error) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }

  await writeAuditLog({
    actorId: ctx.userId,
    merchantId: ctx.merchant.id,
    action: body.action === "rotate" ? "API_KEY_ROTATED" : "API_KEY_CREATED",
    resourceType: "api_key",
    resourceId: created.id,
  });

  // IMPORTANT: apiKey & secretKey are returned ONCE and never stored in plaintext.
  return NextResponse.json(
    {
      success: true,
      warning: "Simpan API Key dan Secret Key sekarang. Secret tidak akan ditampilkan lagi.",
      data: {
        ...created,
        api_key: pair.apiKey,
        secret_key: pair.secretKey,
      },
    },
    { status: 201 }
  );
}
