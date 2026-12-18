// In-memory limiter for failed attempts (resets when the server restarts; use a shared store if you run several servers).
function createLimiter({ windowMs, max }) {
  const entries = new Map();
  const live = (key, now) => {
    const e = entries.get(key);
    return e && e.resetAt > now ? e : null;
  };
  return {
    // Seconds until the key may try again, or 0 if it is allowed now.
    retryAfter(key, now = Date.now()) {
      const e = live(key, now);
      return e && e.count >= max ? Math.ceil((e.resetAt - now) / 1000) : 0;
    },
    fail(key, now = Date.now()) {
      if (entries.size > 5000) for (const [k, e] of entries) if (e.resetAt <= now) entries.delete(k);
      const e = live(key, now);
      if (e) e.count += 1;
      else entries.set(key, { count: 1, resetAt: now + windowMs });
    },
    reset(key) {
      entries.delete(key);
    },
  };
}

module.exports = { createLimiter };
