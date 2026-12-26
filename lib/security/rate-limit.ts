interface RateLimitEntry {
  timestamps: number[];
}

const buckets = new Map<string, RateLimitEntry>();
const seenNonces = new Map<string, number>();

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
}

/**
 * In-memory sliding window rate limiter suitable for single-instance / edge guard.
 * For multi-region high-scale production, swap the backing store with Upstash Redis.
 */
export function checkRateLimit(
  key: string,
  limit = 60,
  windowMs = 60_000
): RateLimitResult {
  const now = Date.now();
  const cutoff = now - windowMs;
  const entry = buckets.get(key) ?? { timestamps: [] };
  const valid = entry.timestamps.filter((ts) => ts > cutoff);

  if (valid.length >= limit) {
    buckets.set(key, { timestamps: valid });
    const oldest = valid[0] ?? now;
    return {
      allowed: false,
      limit,
      remaining: 0,
      resetAt: oldest + windowMs,
    };
  }

  valid.push(now);
  buckets.set(key, { timestamps: valid });

  return {
    allowed: true,
    limit,
    remaining: Math.max(0, limit - valid.length),
    resetAt: now + windowMs,
  };
}

/**
 * Replay protection: rejects duplicate nonce within TTL window (default 10 min).
 */
export function consumeNonce(nonce: string, ttlMs = 600_000): boolean {
  const now = Date.now();
  if (seenNonces.size > 10_000) {
    for (const [k, exp] of seenNonces.entries()) {
      if (exp < now) seenNonces.delete(k);
    }
  }
  const existingExp = seenNonces.get(nonce);
  if (existingExp && existingExp > now) {
    return false;
  }
  seenNonces.set(nonce, now + ttlMs);
  return true;
}

export function resetRateLimitBucketsForTest() {
  buckets.clear();
  seenNonces.clear();
}
