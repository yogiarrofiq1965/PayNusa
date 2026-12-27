import { describe, it, expect } from "vitest";
import { validateSafeCallbackUrl } from "@/lib/security/url-validator";
import { getNextRetryTimestamp } from "@/lib/webhooks/dispatcher";

describe("Dynamic QRIS Callback Security & SSRF Protection", () => {
  it("accepts valid HTTPS public callback URLs", () => {
    expect(validateSafeCallbackUrl("https://toko.example.com/api/callback").valid).toBe(true);
    expect(validateSafeCallbackUrl("https://api.nusapay-merchant.id/webhook").valid).toBe(true);
  });

  it("blocks HTTP callback URLs when allowHttp is false", () => {
    const res = validateSafeCallbackUrl("http://toko.example.com/callback", { allowHttp: false });
    expect(res.valid).toBe(false);
  });

  it("blocks localhost, loopback, private IPv4, and cloud metadata endpoints (SSRF guard)", () => {
    const blocked = [
      "https://localhost/callback",
      "https://127.0.0.1/callback",
      "https://0.0.0.0/callback",
      "https://10.0.0.5/internal",
      "https://192.168.1.1/admin",
      "https://172.16.0.1/secret",
      "https://169.254.169.254/latest/meta-data/",
      "https://metadata.google.internal/computeMetadata/v1/",
      "https://user:pass@toko.example.com/callback",
    ];

    for (const url of blocked) {
      expect(validateSafeCallbackUrl(url).valid).toBe(false);
    }
  });

  it("rejects empty or malformed callback URLs", () => {
    expect(validateSafeCallbackUrl("").valid).toBe(false);
    expect(validateSafeCallbackUrl("not-a-url").valid).toBe(false);
    expect(validateSafeCallbackUrl("ftp://toko.example.com/file").valid).toBe(false);
  });

  it("schedules exponential backoff retry timestamps in the future", () => {
    const now = Date.now();
    const t1 = new Date(getNextRetryTimestamp(0)).getTime();
    const t2 = new Date(getNextRetryTimestamp(1)).getTime();
    const t3 = new Date(getNextRetryTimestamp(2)).getTime();

    expect(t1).toBeGreaterThan(now);
    expect(t2).toBeGreaterThan(t1);
    expect(t3).toBeGreaterThan(t2);
  });
});
