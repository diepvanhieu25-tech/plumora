import { useEffect, useRef, useState } from 'react'
import {
  apiGetActiveLearningPath,
  apiGetDiscoveryStatus,
  apiGetDomains,
  apiGetGoalBlueprints,
  apiGetV2Recommendation,
  type DiscoveryStatusResponse,
} from '../api'
import type {
  ActiveLearningPathResponse,
  ActiveView,
  DomainsListResponse,
  SeGoalBlueprint,
  V2RecommendationResponse,
} from '../types'

export interface PortalBootstrapBundle {
  domainsData: DomainsListResponse
  blueprints: SeGoalBlueprint[]
  activePathRes: ActiveLearningPathResponse
  initialRec: V2RecommendationResponse | null
}

interface UseLearnerPortalBootstrapParams {
  userId: string
  activeView: ActiveView
  skipInitialLoader: boolean
  progressVersion: number
  onRedirectDiscovery: () => void
  onInitialReady?: () => void
}

export function useLearnerPortalBootstrap({
  userId,
  activeView,
  skipInitialLoader,
  progressVersion,
  onRedirectDiscovery,
  onInitialReady,
}: UseLearnerPortalBootstrapParams) {
  const [discoveryStatus, setDiscoveryStatus] = useState<DiscoveryStatusResponse | null>(null)
  const [bootstrapBundle, setBootstrapBundle] = useState<PortalBootstrapBundle | null>(null)
  const [activePathOverride, setActivePathOverride] = useState<ActiveLearningPathResponse | null>(null)
  const [bootstrapError, setBootstrapError] = useState<string | null>(null)
  const [retryBootstrapTick, setRetryBootstrapTick] = useState(0)
  const [portalReady, setPortalReady] = useState<boolean>(activeView !== 'domains' || skipInitialLoader)

  const discoveryCheckedRef = useRef<string | null>(null)
  const readyTimerRef = useRef<number | null>(null)
  const activeViewRef = useRef(activeView)
  activeViewRef.current = activeView
  const onRedirectDiscoveryRef = useRef(onRedirectDiscovery)
  onRedirectDiscoveryRef.current = onRedirectDiscovery
  const skipInitialLoaderRef = useRef(skipInitialLoader)
  skipInitialLoaderRef.current = skipInitialLoader
  const onInitialReadyRef = useRef(onInitialReady)
  onInitialReadyRef.current = onInitialReady

  useEffect(() => {
    let active = true
    const startedAt = Date.now()
    const isInitialEnter = discoveryCheckedRef.current !== userId
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
    const isTestEnv = import.meta.env?.MODE === 'test'
    const minTransitionMs =
      isInitialEnter &&
      activeViewRef.current === 'domains' &&
      !skipInitialLoaderRef.current &&
      !isTestEnv &&
      !prefersReducedMotion
        ? 320
        : 0

    setBootstrapError(null)
    Promise.all([
      apiGetDiscoveryStatus(),
      apiGetDomains(),
      apiGetActiveLearningPath(),
      apiGetGoalBlueprints(),
    ])
      .then(async ([st, domainsRes, activePathRes, bpRes]) => {
        if (!active) return
        setDiscoveryStatus(st)
        const shouldRedirectDiscovery =
          activeViewRef.current === 'domains' &&
          discoveryCheckedRef.current !== userId &&
          st.should_prompt_discovery

        discoveryCheckedRef.current = userId

        if (shouldRedirectDiscovery) {
          setActivePathOverride(null)
          setBootstrapBundle({
            domainsData: domainsRes,
            blueprints: bpRes.blueprints,
            activePathRes,
            initialRec: null,
          })
          onRedirectDiscoveryRef.current()
          return
        }

        const activePath = activePathRes.active_path
        const isSeGoal =
          activePath?.path_mode === 'se_adaptive' ||
          activePath?.goal_blueprint_slug === 'fresher-se-core'
        const targetRecSlug = isSeGoal ? 'se_adaptive' : activePath?.domain_slug || null
        const initialRec = targetRecSlug
          ? await apiGetV2Recommendation(targetRecSlug).catch(() => null)
          : null
        if (!active) return
        setActivePathOverride(null)
        setBootstrapBundle({
          domainsData: domainsRes,
          blueprints: bpRes.blueprints,
          activePathRes,
          initialRec,
        })
      })
      .catch((err: unknown) => {
        if (!active) return
        setBootstrapError(
          err instanceof Error ? err.message : 'Không thể tải dữ liệu lộ trình học tập.',
        )
      })
      .finally(() => {
        if (!active) return
        const remaining = minTransitionMs - (Date.now() - startedAt)
        if (readyTimerRef.current !== null) {
          window.clearTimeout(readyTimerRef.current)
          readyTimerRef.current = null
        }
        if (remaining > 0) {
          readyTimerRef.current = window.setTimeout(() => {
            readyTimerRef.current = null
            if (active) {
              setPortalReady(true)
              onInitialReadyRef.current?.()
            }
          }, remaining)
        } else {
          setPortalReady(true)
          onInitialReadyRef.current?.()
        }
      })

    return () => {
      active = false
      if (readyTimerRef.current !== null) {
        window.clearTimeout(readyTimerRef.current)
        readyTimerRef.current = null
      }
    }
  }, [userId, progressVersion, retryBootstrapTick])

  return {
    discoveryStatus,
    setDiscoveryStatus,
    bootstrapBundle,
    setBootstrapBundle,
    activePathOverride,
    setActivePathOverride,
    bootstrapError,
    retryBootstrap: () => setRetryBootstrapTick((t) => t + 1),
    portalReady,
  }
}
