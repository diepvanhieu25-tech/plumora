/**
 * Lightweight in-memory Stale-While-Revalidate (SWR) cache for Learner views
 * so returning from lessons/roadmaps renders immediately without white skeleton flashes.
 */

interface CacheEntry<T> {
  data: T
  updatedAt: number
}

const DEFAULT_TTL_MS = 120_000
const store = new Map<string, CacheEntry<unknown>>()
let activeScopeUserId: string | null = null
let cacheEpoch = 0
let inFlightFetches = 0
const fetchingListeners = new Set<(fetching: boolean) => void>()

function emitFetchingState(): void {
  const fetching = inFlightFetches > 0
  fetchingListeners.forEach((listener) => listener(fetching))
}

export function notifyLearnerFetchStart(): void {
  inFlightFetches += 1
  if (inFlightFetches === 1) emitFetchingState()
}

export function notifyLearnerFetchEnd(epoch?: number): void {
  if (epoch !== undefined && epoch !== cacheEpoch) return
  if (inFlightFetches <= 0) return
  inFlightFetches -= 1
  if (inFlightFetches === 0) emitFetchingState()
}

export function isLearnerFetching(): boolean {
  return inFlightFetches > 0
}

export function subscribeLearnerFetching(listener: (fetching: boolean) => void): () => void {
  fetchingListeners.add(listener)
  return () => {
    fetchingListeners.delete(listener)
  }
}

export function getLearnerCacheEpoch(): number {
  return cacheEpoch
}

export function setLearnerCacheScope(userId: string | null): void {
  if (userId !== activeScopeUserId) {
    store.clear()
    activeScopeUserId = userId
    cacheEpoch += 1
    if (inFlightFetches > 0) {
      inFlightFetches = 0
      // Defer listener notification so synchronous render-time scoping never calls setState during render.
      queueMicrotask(() => {
        if (inFlightFetches === 0) emitFetchingState()
      })
    }
  }
}

export function isLearnerCacheFresh(key: string, staleTimeMs = 15_000): boolean {
  const entry = store.get(key)
  if (!entry) return false
  return Date.now() - entry.updatedAt <= staleTimeMs
}

export function getLearnerCached<T>(key: string, maxAgeMs = DEFAULT_TTL_MS): T | null {
  const entry = store.get(key)
  if (!entry) return null
  if (Date.now() - entry.updatedAt > maxAgeMs) {
    store.delete(key)
    return null
  }
  return entry.data as T
}

export function setLearnerCached<T>(key: string, data: T): void {
  store.set(key, { data, updatedAt: Date.now() })
}

export function invalidateLearnerCache(prefix?: string): void {
  cacheEpoch += 1
  if (!prefix) {
    store.clear()
    return
  }
  for (const k of Array.from(store.keys())) {
    if (k.startsWith(prefix)) store.delete(k)
  }
}

export function markLearnerCacheStale(prefix?: string): void {
  cacheEpoch += 1
  for (const [k, entry] of store.entries()) {
    if (!prefix || k.startsWith(prefix)) {
      store.set(k, { ...entry, updatedAt: 0 })
    }
  }
}

export function clearLearnerCache(): void {
  store.clear()
  activeScopeUserId = null
  cacheEpoch += 1
  if (inFlightFetches > 0) {
    inFlightFetches = 0
    emitFetchingState()
  }
}
