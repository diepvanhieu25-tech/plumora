import { useEffect, useRef } from 'react'

export interface UseAutoRefreshOptions {
  intervalMs?: number
  enabled?: boolean
  minFocusGapMs?: number
}

/**
 * Periodically and silently refreshes Back-Office data on interval and tab focus/visibility return.
 */
export function useAutoRefresh(
  callback: () => void | Promise<void>,
  {
    intervalMs = 30_000,
    enabled = true,
    minFocusGapMs = 30_000,
  }: UseAutoRefreshOptions = {},
): void {
  const callbackRef = useRef(callback)
  const lastFocusSyncRef = useRef(0)

  useEffect(() => {
    callbackRef.current = callback
  }, [callback])

  useEffect(() => {
    if (!enabled) return

    const invoke = () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return
      void callbackRef.current()
    }

    const timer = window.setInterval(invoke, intervalMs)

    const onReturn = () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return
      const now = Date.now()
      if (now - lastFocusSyncRef.current < minFocusGapMs) return
      lastFocusSyncRef.current = now
      void callbackRef.current()
    }

    window.addEventListener('focus', onReturn)
    document.addEventListener('visibilitychange', onReturn)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', onReturn)
      document.removeEventListener('visibilitychange', onReturn)
    }
  }, [enabled, intervalMs, minFocusGapMs])
}
