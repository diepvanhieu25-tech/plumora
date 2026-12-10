import { useCallback, useEffect, useRef, useState } from 'react'

export type StagedRunnerPhase = 'idle' | 'initializing' | 'revealing' | 'done'

function isInstantTestOrReducedMotion(): boolean {
  if (typeof import.meta !== 'undefined' && import.meta.env?.MODE === 'test') {
    return true
  }
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  }
  return false
}

/**
 * Provides progressive staged test-case reveal timing (~250ms init + ~120ms/test)
 * while resolving immediately (0ms) under unit tests or prefers-reduced-motion.
 */
export function useStagedTestRunner() {
  const [stagePhase, setStagePhase] = useState<StagedRunnerPhase>('idle')
  const [revealedCount, setRevealedCount] = useState(0)
  const timersRef = useRef<number[]>([])
  const mountedRef = useRef(true)

  const clearAllTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id)
    }
    timersRef.current = []
  }, [])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      clearAllTimers()
    }
  }, [clearAllTimers])

  const resetStaged = useCallback(() => {
    clearAllTimers()
    setStagePhase('idle')
    setRevealedCount(0)
  }, [clearAllTimers])

  const runStagedReveal = useCallback(
    (totalTests: number): Promise<void> => {
      clearAllTimers()
      const safeTotal = Math.max(0, totalTests)

      if (isInstantTestOrReducedMotion() || safeTotal === 0) {
        setRevealedCount(safeTotal)
        setStagePhase('done')
        return Promise.resolve()
      }

      setStagePhase('initializing')
      setRevealedCount(0)

      return new Promise((resolve) => {
        const initMs = 250
        const perTestMs = 120

        const initTimer = window.setTimeout(() => {
          if (!mountedRef.current) return
          setStagePhase('revealing')

          for (let idx = 1; idx <= safeTotal; idx += 1) {
            const stepTimer = window.setTimeout(() => {
              if (!mountedRef.current) return
              setRevealedCount(idx)
              if (idx === safeTotal) {
                setStagePhase('done')
                resolve()
              }
            }, idx * perTestMs)
            timersRef.current.push(stepTimer)
          }
        }, initMs)

        timersRef.current.push(initTimer)
      })
    },
    [clearAllTimers],
  )

  return { stagePhase, revealedCount, runStagedReveal, resetStaged }
}
