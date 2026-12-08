/**
 * Lightweight in-memory Stale-While-Revalidate (SWR) cache for Back-Office views
 * so returning to recently visited tabs/pages renders instantaneously without layout flicker.
 */

interface CacheEntry<T> {
  data: T
  updatedAt: number
}

const DEFAULT_TTL_MS = 30_000
const store = new Map<string, CacheEntry<unknown>>()

export function getCached<T>(key: string, maxAgeMs = DEFAULT_TTL_MS): T | null {
  const entry = store.get(key)
  if (!entry) return null
  if (Date.now() - entry.updatedAt > maxAgeMs) {
    store.delete(key)
    return null
  }
  return entry.data as T
}

export function setCached<T>(key: string, data: T): void {
  store.set(key, { data, updatedAt: Date.now() })
}

export function invalidateCache(prefix?: string): void {
  if (!prefix) {
    store.clear()
    return
  }
  for (const k of Array.from(store.keys())) {
    if (k.startsWith(prefix)) store.delete(k)
  }
}

export function clearBackofficeCache(): void {
  store.clear()
}
