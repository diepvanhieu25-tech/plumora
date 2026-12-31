import { useEffect, useState } from 'react'

/**
 * Delays showing a skeleton/loader so fast local/warm API calls (20–60ms) never flash a skeleton.
 * Returns `active` immediately during Vitest runs so skeleton unit tests remain deterministic.
 */
export function useDelayedFlag(active: boolean, delayMs = 180): boolean {
  const effectiveDelay = import.meta.env?.MODE === 'test' ? 0 : delayMs
  const [shown, setShown] = useState<boolean>(active && effectiveDelay <= 0)

  useEffect(() => {
    if (!active) {
      setShown(false)
      return
    }
    if (effectiveDelay <= 0) {
      setShown(true)
      return
    }
    setShown(false)
    const timer = window.setTimeout(() => setShown(true), effectiveDelay)
    return () => window.clearTimeout(timer)
  }, [active, effectiveDelay])

  return effectiveDelay <= 0 ? active : shown && active
}
