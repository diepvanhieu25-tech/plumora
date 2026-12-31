import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { apiGetFitAdvisor, apiGetV2Recommendation } from '../../api'
import type { FitAdvisorResponse, V2RecommendationResponse } from '../../types'
import { buildPlumiTransitionNudge, type PlumiNudge } from '../../utils/plumiScenarios'

interface PlumiStateContextValue {
  rec: V2RecommendationResponse | null
  advisor: FitAdvisorResponse | null
  transitionNudge: PlumiNudge | null
  clearTransitionNudge: () => void
}

const PlumiStateContext = createContext<PlumiStateContextValue | null>(null)

// eslint-disable-next-line react-refresh/only-export-components
export function usePlumiSharedState(): PlumiStateContextValue | null {
  return useContext(PlumiStateContext)
}

interface PlumiStateProviderProps {
  recDomainSlug: string
  isLockedByOtherGoal: boolean
  initialRec: V2RecommendationResponse | null
  progressVersion: number
  children: React.ReactNode
}

/**
 * Lifts Plumi recommendation/advisor/transitionNudge state above Rail <-> Topbar
 * layout switches so entering/exiting Focus Mode never loses celebratory nudges
 * or triggers duplicate API refetches.
 */
export function PlumiStateProvider({
  recDomainSlug,
  isLockedByOtherGoal,
  initialRec,
  progressVersion,
  children,
}: PlumiStateProviderProps) {
  const [rec, setRec] = useState<V2RecommendationResponse | null>(initialRec)
  const [advisor, setAdvisor] = useState<FitAdvisorResponse | null>(null)
  const [transitionNudge, setTransitionNudge] = useState<PlumiNudge | null>(null)
  const prevProgressRef = useRef(progressVersion)
  const prevDomainRef = useRef(recDomainSlug)
  const initialRecRef = useRef(initialRec)
  initialRecRef.current = initialRec

  useEffect(() => {
    if (prevDomainRef.current !== recDomainSlug) {
      prevDomainRef.current = recDomainSlug
      setTransitionNudge(null)
    }
  }, [recDomainSlug])

  useEffect(() => {
    if (progressVersion === 0 && initialRec && initialRec.domain_slug === recDomainSlug) {
      setRec(initialRec)
    }
  }, [initialRec, progressVersion, recDomainSlug])

  useEffect(() => {
    const controller = new AbortController()
    const isTransition = progressVersion > prevProgressRef.current
    prevProgressRef.current = progressVersion

    const cachedInitialRec = initialRecRef.current
    const skipRecFetch =
      !isTransition &&
      progressVersion === 0 &&
      cachedInitialRec &&
      cachedInitialRec.domain_slug === recDomainSlug

    const recPromise = !recDomainSlug
      ? Promise.resolve(null)
      : skipRecFetch
        ? Promise.resolve(cachedInitialRec)
        : apiGetV2Recommendation(recDomainSlug, controller.signal, isLockedByOtherGoal).catch(() => null)
    const advisorPromise = apiGetFitAdvisor(controller.signal).catch(() => null)

    void Promise.all([recPromise, advisorPromise]).then(([nextRec, nextAdv]) => {
      if (controller.signal.aborted) return
      if (nextAdv) setAdvisor(nextAdv)
      setRec(nextRec)
      if (nextRec && isTransition) {
        const incomplete = (nextAdv?.blueprints ?? []).filter(
          (b) => !b.is_completed && !b.is_active && b.path_mode !== 'se_adaptive',
        )
        const topNext = incomplete.find((b) => b.is_recommended_next) ?? incomplete[0] ?? null
        setTransitionNudge(buildPlumiTransitionNudge(nextRec, progressVersion, topNext, nextAdv))
      }
    })

    return () => controller.abort()
  }, [recDomainSlug, progressVersion, isLockedByOtherGoal])

  const value = useMemo<PlumiStateContextValue>(
    () => ({
      rec,
      advisor,
      transitionNudge,
      clearTransitionNudge: () => setTransitionNudge(null),
    }),
    [rec, advisor, transitionNudge],
  )

  return <PlumiStateContext.Provider value={value}>{children}</PlumiStateContext.Provider>
}
