import crypto from "crypto";

export function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

export function hmacSha256Hex(secret: string, payload: string): string {
  return crypto
    .createHmac("sha256", secret)
    .update(payload, "utf8")
    .digest("hex");
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  try {
    const bufA = Buffer.from(a, "utf8");
    const bufB = Buffer.from(b, "utf8");
    return crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

export function generateApiKeyPair(env: "sandbox" | "production") {
  const prefix = env === "production" ? "pn_live_" : "pn_test_";
  const secretPrefix = env === "production" ? "pns_live_" : "pns_test_";
  const apiKey = `${prefix}${crypto.randomBytes(20).toString("hex")}`;
  const secretKey = `${secretPrefix}${crypto.randomBytes(28).toString("hex")}`;

  return {
    apiKey,
    secretKey,
    keyPrefix: apiKey.slice(0, 14),
    apiKeyHash: sha256Hex(apiKey),
    secretHash: sha256Hex(secretKey),
  };
}

export function generateWebhookSecret(): { secret: string; secretHash: string } {
  const secret = `whsec_${crypto.randomBytes(24).toString("hex")}`;
  return {
    secret,
    secretHash: sha256Hex(secret),
  };
}

/**
 * Verifies request timestamp freshness (default window: 5 minutes)
 * to prevent replay attacks on API v1 and webhooks.
 */
export function isTimestampFresh(
  timestampHeader: string | null,
  maxSkewSeconds = 300
): boolean {
  if (!timestampHeader) return false;
  const parsed = Number(timestampHeader);
  if (!Number.isFinite(parsed)) return false;
  const nowSeconds = Math.floor(Date.now() / 1000);
  const tsSeconds = parsed > 1e12 ? Math.floor(parsed / 1000) : Math.floor(parsed);
  return Math.abs(nowSeconds - tsSeconds) <= maxSkewSeconds;
}

export function buildCanonicalSignaturePayload(params: {
  timestamp: string;
  nonce: string;
  method: string;
  path: string;
  rawBody: string;
}): string {
  const bodyHash = sha256Hex(params.rawBody || "");
  return `${params.timestamp}.${params.nonce}.${params.method.toUpperCase()}.${params.path}.${bodyHash}`;
}
