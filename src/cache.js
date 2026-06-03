import { LRUCache } from 'lru-cache';

const stores = new Map();

export function getCacheStore(namespace = 'default') {
  if (!stores.has(namespace)) {
    stores.set(
      namespace,
      new LRUCache({
        max: 500,
        ttl: 3600_000,
        ttlAutopurge: true,
      }),
    );
  }
  return stores.get(namespace);
}

export function cacheGet(key, ttlSeconds, namespace) {
  const store = getCacheStore(namespace);
  const entry = store.get(`db_api_${key}`);
  return entry ?? null;
}

export function cacheSet(key, value, ttlSeconds, namespace) {
  const store = getCacheStore(namespace);
  const ttlMs = Math.max(1, Number(ttlSeconds) || 3600) * 1000;
  store.set(`db_api_${key}`, value, { ttl: ttlMs });
}

export function clearCache(namespace) {
  if (namespace) {
    stores.get(namespace)?.clear();
    return;
  }
  for (const store of stores.values()) {
    store.clear();
  }
}
