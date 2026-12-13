// Sliding-Window In-Memory Rate Limiter (Server & Socket.IO Protection)

const buckets = global._ludoRoyalRateBuckets || new Map();
global._ludoRoyalRateBuckets = buckets;

// Periodic cleanup to keep memory flat
if (!global._ludoRoyalRateCleanup) {
  global._ludoRoyalRateCleanup = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of buckets.entries()) {
      if (entry.expiresAt <= now) {
        buckets.delete(key);
      }
    }
  }, 60_000);
  if (typeof global._ludoRoyalRateCleanup.unref === "function") {
    global._ludoRoyalRateCleanup.unref();
  }
}

export function checkRateLimit(key, maxRequests = 30, windowMs = 60_000) {
  const now = Date.now();
  const existing = buckets.get(key);

  if (!existing || existing.expiresAt <= now) {
    buckets.set(key, { count: 1, expiresAt: now + windowMs });
    return { ok: true, remaining: maxRequests - 1 };
  }

  if (existing.count >= maxRequests) {
    return {
      ok: false,
      remaining: 0,
      retryAfterMs: Math.max(0, existing.expiresAt - now),
    };
  }

  existing.count += 1;
  return { ok: true, remaining: maxRequests - existing.count };
}
