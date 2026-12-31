import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiDomainError } from '../api/httpClient'
import {
  getLearnerCached,
  getLearnerCacheEpoch,
  isLearnerCacheFresh,
  notifyLearnerFetchEnd,
  notifyLearnerFetchStart,
  setLearnerCached,
} from '../utils/learnerQueryCache'

export interface AsyncQueryResult<T> {
  data: T | null
  loading: boolean
  error: ApiDomainError | Error | null
  errorMessage: string | null
  refetch: () => void
}

export function useAsyncQuery<T>(
  fetcher: (signal: AbortSignal) => Promise<T>,
  deps: readonly unknown[],
  options: {
    enabled?: boolean
    initialData?: T | null
    cacheKey?: string
    cacheTtlMs?: number
    staleTimeMs?: number
  } = {},
): AsyncQueryResult<T> {
  const { enabled = true, initialData = null, cacheKey, cacheTtlMs, staleTimeMs = 0 } = options
  const seeded =
    (cacheKey ? getLearnerCached<T>(cacheKey, cacheTtlMs) : null) ?? initialData
  const [data, setData] = useState<T | null>(seeded)
  const [loading, setLoading] = useState<boolean>(enabled && seeded === null)
  const [error, setError] = useState<ApiDomainError | Error | null>(null)
  const [reloadTick, setReloadTick] = useState(0)
  const fetcherRef = useRef(fetcher)
  fetcherRef.current = fetcher
  const initialDataRef = useRef(initialData)
  initialDataRef.current = initialData
  const hasDataRef = useRef(seeded !== null)
  const prevCacheKeyRef = useRef(cacheKey)

  const refetch = useCallback(() => {
    setReloadTick((t) => t + 1)
  }, [])

  useEffect(() => {
    if (cacheKey !== prevCacheKeyRef.current) {
      prevCacheKeyRef.current = cacheKey
      const nextSeed =
        (cacheKey ? getLearnerCached<T>(cacheKey, cacheTtlMs) : null) ??
        initialDataRef.current
      hasDataRef.current = nextSeed !== null
      setData(nextSeed)
      setLoading(enabled && nextSeed === null)
    }
    if (!enabled) {
      setLoading(false)
      return
    }
    if (
      cacheKey &&
      reloadTick === 0 &&
      hasDataRef.current &&
      isLearnerCacheFresh(cacheKey, staleTimeMs)
    ) {
      setLoading(false)
      return
    }
    const controller = new AbortController()
    const reqEpoch = getLearnerCacheEpoch()
    let active = true
    let fetchTracked = false
    const finishFetchTrack = () => {
      if (!fetchTracked) return
      fetchTracked = false
      notifyLearnerFetchEnd(reqEpoch)
    }
    if (!hasDataRef.current) {
      setLoading(true)
    }
    setError(null)
    if (cacheKey) {
      fetchTracked = true
      notifyLearnerFetchStart()
    }

    fetcherRef
      .current(controller.signal)
      .then((res) => {
        if (!active || controller.signal.aborted) return
        if (cacheKey && reqEpoch === getLearnerCacheEpoch()) {
          setLearnerCached(cacheKey, res)
        }
        hasDataRef.current = true
        setData(res)
        setLoading(false)
      })
      .catch((err: unknown) => {
        if (!active || controller.signal.aborted) return
        if (err instanceof DOMException && err.name === 'AbortError') return
        setError(err instanceof Error ? err : new Error('Đã xảy ra lỗi khi tải dữ liệu'))
        setLoading(false)
      })
      .finally(finishFetchTrack)

    return () => {
      active = false
      controller.abort()
      finishFetchTrack()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, reloadTick, cacheKey, cacheTtlMs, staleTimeMs, ...deps])

  return {
    data,
    loading,
    error,
    errorMessage: error ? error.message : null,
    refetch,
  }
}
