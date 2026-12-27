/**
 * SSRF-safe validation for merchant-configured callback & webhook URLs.
 * Blocks internal/private IP ranges, localhost, link-local metadata endpoints,
 * and non-HTTP(S) protocols.
 */
export interface UrlValidationResult {
  valid: boolean;
  reason?: string;
}

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "0.0.0.0",
  "127.0.0.1",
  "::1",
  "[::1]",
  "metadata.google.internal",
  "metadata",
]);

function isPrivateIpv4(hostname: string): boolean {
  const parts = hostname.split(".").map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return false;
  }
  const [a, b] = parts;
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // loopback
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 169 && b === 254) return true; // link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  return false;
}

export function validateSafeCallbackUrl(
  rawUrl: string,
  options?: { allowHttp?: boolean }
): UrlValidationResult {
  if (!rawUrl || !rawUrl.trim()) {
    return { valid: false, reason: "Callback URL wajib diisi." };
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { valid: false, reason: "Format Callback URL tidak valid." };
  }

  const allowHttp = options?.allowHttp ?? false;
  if (parsed.protocol !== "https:" && !(allowHttp && parsed.protocol === "http:")) {
    return {
      valid: false,
      reason: "Callback URL wajib menggunakan protokol HTTPS yang aman.",
    };
  }

  if (parsed.username || parsed.password) {
    return {
      valid: false,
      reason: "Callback URL tidak boleh mengandung kredensial username/password.",
    };
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    BLOCKED_HOSTNAMES.has(hostname) ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    isPrivateIpv4(hostname)
  ) {
    return {
      valid: false,
      reason: "Callback URL tidak boleh mengarah ke jaringan lokal atau internal (proteksi SSRF).",
    };
  }

  if (hostname.includes(":") && (hostname.startsWith("fc") || hostname.startsWith("fd") || hostname.startsWith("fe80") || hostname === "::1")) {
    return {
      valid: false,
      reason: "Callback URL IPv6 internal tidak diizinkan.",
    };
  }

  return { valid: true };
}
