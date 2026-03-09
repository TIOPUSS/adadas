const MAX_CACHE_SIZE = 200;
const cache = new Map<string, { data: unknown; timestamp: number }>();
const DEFAULT_TTL = 60_000;
const listeners = new Map<string, Set<(data: unknown) => void>>();

function evictOldest() {
    if (cache.size <= MAX_CACHE_SIZE) return;
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
}

export function getCached<T>(key: string, ttl = DEFAULT_TTL): T | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.timestamp > ttl) {
    cache.delete(key);
    return null;
  }
  return entry.data as T;
}

export function setCache(key: string, data: unknown): void {
  evictOldest();
  cache.set(key, { data, timestamp: Date.now() });
  const subs = listeners.get(key);
  if (subs) subs.forEach(fn => fn(data));
}

export function invalidateCache(key: string): void {
  cache.delete(key);
}

export function clearAllCache(): void {
  cache.clear();
}

export function subscribe(key: string, fn: (data: unknown) => void): () => void {
  if (!listeners.has(key)) listeners.set(key, new Set());
  listeners.get(key)!.add(fn);
  return () => { listeners.get(key)?.delete(fn); };
}
