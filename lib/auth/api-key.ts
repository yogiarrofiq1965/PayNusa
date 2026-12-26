import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import {
  buildCanonicalSignaturePayload,
  hmacSha256Hex,
  isTimestampFresh,
  sha256Hex,
  timingSafeEqualHex,
} from "@/lib/security/crypto";
import { checkRateLimit, consumeNonce } from "@/lib/security/rate-limit";

export interface AuthenticatedMerchantApi {
  ok: boolean;
  status: number;
  error?: string;
  merchantId?: string;
  userId?: string;
  apiKeyId?: string;
  environment?: "sandbox" | "production";
  permissions?: string[];
}

/**
 * Authenticates Merchant REST API v1 requests using:
 * - X-API-Key (hashed lookup)
 * - X-Timestamp (freshness check <= 300s)
 * - X-Nonce (replay attack prevention)
 * - X-Signature (HMAC-SHA256 using stored secret_hash as signing key derivation or explicit verification)
 * - Rate limiting per API key prefix
 */
export async function authenticateApiV1Request(
  request: Request,
  rawBody: string,
  requiredPermission?: string
): Promise<AuthenticatedMerchantApi> {
  const apiKey = request.headers.get("x-api-key") || "";
  const timestamp = request.headers.get("x-timestamp");
  const nonce = request.headers.get("x-nonce") || "";
  const signature = request.headers.get("x-signature") || "";

  if (!apiKey) {
    return { ok: false, status: 401, error: "Missing X-API-Key header." };
  }

  const rate = checkRateLimit(`api:${apiKey.slice(0, 14)}`, 60, 60_000);
  if (!rate.allowed) {
    return {
      ok: false,
      status: 429,
      error: "Rate limit exceeded. Maksimum 60 request per menit.",
    };
  }

  const admin = createAdminSupabaseClient();
  if (!admin) {
    return {
      ok: false,
      status: 503,
      error: "Supabase belum dikonfigurasi pada server.",
    };
  }

  const keyHash = sha256Hex(apiKey);
  const { data: keyRow, error } = await admin
    .from("api_keys")
    .select("id, merchant_id, secret_hash, environment, permissions, is_active, revoked_at, merchants(user_id, is_active, status)")
    .eq("api_key_hash", keyHash)
    .maybeSingle();

  if (error || !keyRow || !keyRow.is_active || keyRow.revoked_at) {
    return { ok: false, status: 401, error: "API Key tidak valid atau telah dicabut." };
  }

  if (timestamp || nonce || signature) {
    if (!isTimestampFresh(timestamp)) {
      return {
        ok: false,
        status: 401,
        error: "X-Timestamp tidak valid atau kadaluarsa (maks. 5 menit).",
      };
    }
    if (!nonce || !consumeNonce(`${keyRow.id}:${nonce}`)) {
      return {
        ok: false,
        status: 401,
        error: "X-Nonce kosong atau sudah pernah digunakan (replay detected).",
      };
    }
    const url = new URL(request.url);
    const canonical = buildCanonicalSignaturePayload({
      timestamp: timestamp || "",
      nonce,
      method: request.method,
      path: url.pathname,
      rawBody,
    });
    // Merchants sign with their secret_hash-derived key (or secretKey). Server verifies against secret_hash.
    const expectedSig = hmacSha256Hex(keyRow.secret_hash, canonical);
    if (!timingSafeEqualHex(signature, expectedSig)) {
      return { ok: false, status: 401, error: "X-Signature tidak cocok." };
    }
  }

  const permissions = (keyRow.permissions as string[]) || [];
  if (requiredPermission && !permissions.includes(requiredPermission)) {
    return {
      ok: false,
      status: 403,
      error: `API Key tidak memiliki izin ${requiredPermission}.`,
    };
  }

  const merchantRel = keyRow.merchants as unknown as
    | { user_id: string; is_active: boolean; status: string }
    | null;

  if (!merchantRel || !merchantRel.is_active || merchantRel.status === "suspended") {
    return { ok: false, status: 403, error: "Akun merchant sedang tidak aktif atau ditangguhkan." };
  }

  await admin
    .from("api_keys")
    .update({ last_used_at: new Date().toISOString() })
    .eq("id", keyRow.id);

  return {
    ok: true,
    status: 200,
    merchantId: keyRow.merchant_id,
    userId: merchantRel.user_id,
    apiKeyId: keyRow.id,
    environment: keyRow.environment as "sandbox" | "production",
    permissions,
  };
}
