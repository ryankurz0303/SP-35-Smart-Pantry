// Small in-memory cache with expiry, used to avoid repeat calls to rate-limited / quota-billed APIs.
// Limitation: per-process memory (cleared on restart, not shared between servers); use MySQL or Redis for several instances.
export function ttlCache(ttlMs, max = 500) {
  const map = new Map();
  return {
    get(key) {
      const entry = map.get(key);
      if (!entry) return undefined;
      if (entry.expires < Date.now()) {
        map.delete(key);
        return undefined;
      }
      return entry.value;
    },
    set(key, value) {
      if (map.size >= max) map.delete(map.keys().next().value); // drop the oldest
      map.set(key, { value, expires: Date.now() + ttlMs });
    },
    clear: () => map.clear(),
  };
}
