import { describe, it, expect, beforeEach } from "vitest";
import {
  buildCanonicalSignaturePayload,
  generateApiKeyPair,
  hmacSha256Hex,
  isTimestampFresh,
  timingSafeEqualHex,
} from "@/lib/security/crypto";
import {
  evaluatePinLockout,
  hashTransactionPin,
  isValidPinFormat,
  MAX_PIN_ATTEMPTS,
  nextPinLockoutState,
  verifyTransactionPin,
} from "@/lib/security/pin";
import {
  checkRateLimit,
  consumeNonce,
  resetRateLimitBucketsForTest,
} from "@/lib/security/rate-limit";
import { UnconfiguredProviderAdapter } from "@/lib/providers/unconfigured";

describe("Security, Auth, PIN, Rate Limit & Provider Guard", () => {
  beforeEach(() => {
    resetRateLimitBucketsForTest();
  });

  it("hashes and verifies 6-digit transaction PIN with bcrypt", async () => {
    expect(isValidPinFormat("123456")).toBe(true);
    expect(isValidPinFormat("12ab")).toBe(false);

    const hash = await hashTransactionPin("482910");
    expect(hash).not.toBe("482910");
    expect(await verifyTransactionPin("482910", hash)).toBe(true);
    expect(await verifyTransactionPin("000000", hash)).toBe(false);
  });

  it("locks transaction PIN after 5 consecutive failed attempts", () => {
    let attempts = 0;
    let locked = false;
    let lockedUntil: string | null = null;

    for (let i = 0; i < MAX_PIN_ATTEMPTS; i++) {
      const next = nextPinLockoutState(attempts);
      attempts = next.pin_failed_attempts;
      locked = next.locked;
      lockedUntil = next.pin_locked_until;
    }

    expect(locked).toBe(true);
    expect(evaluatePinLockout(attempts, lockedUntil).isLocked).toBe(true);
  });

  it("generates hashed API key pair with no plaintext secret duplication", () => {
    const pair = generateApiKeyPair("sandbox");
    expect(pair.apiKey.startsWith("np_test_")).toBe(true);
    expect(pair.secretKey.startsWith("nps_test_")).toBe(true);
    expect(pair.apiKeyHash).not.toBe(pair.apiKey);
    expect(pair.secretHash).not.toBe(pair.secretKey);
  });

  it("verifies HMAC-SHA256 canonical payload and rejects expired timestamps", () => {
    const nowTs = String(Math.floor(Date.now() / 1000));
    const oldTs = String(Math.floor(Date.now() / 1000) - 600);
    expect(isTimestampFresh(nowTs)).toBe(true);
    expect(isTimestampFresh(oldTs)).toBe(false);

    const canonical = buildCanonicalSignaturePayload({
      timestamp: nowTs,
      nonce: "nonce-123",
      method: "POST",
      path: "/api/v1/payments",
      rawBody: '{"amount":50000}',
    });
    const sig = hmacSha256Hex("secret-hash", canonical);
    expect(timingSafeEqualHex(sig, hmacSha256Hex("secret-hash", canonical))).toBe(true);
    expect(timingSafeEqualHex(sig, hmacSha256Hex("wrong", canonical))).toBe(false);
  });

  it("blocks replay nonces and enforces rate limiting", () => {
    expect(consumeNonce("unique-nonce-1")).toBe(true);
    expect(consumeNonce("unique-nonce-1")).toBe(false);

    for (let i = 0; i < 3; i++) {
      expect(checkRateLimit("k1", 3, 60_000).allowed).toBe(true);
    }
    expect(checkRateLimit("k1", 3, 60_000).allowed).toBe(false);
  });

  it("never fabricates successful payment or webhook in unconfigured adapter", async () => {
    const adapter = new UnconfiguredProviderAdapter();
    const pay = await adapter.createPayment();
    expect(pay.success).toBe(false);
    expect(pay.integrationReady).toBe(false);

    const wh = await adapter.verifyWebhook();
    expect(wh.valid).toBe(false);
  });
});
