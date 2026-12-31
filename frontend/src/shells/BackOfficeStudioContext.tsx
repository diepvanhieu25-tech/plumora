import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { apiExpertListDomains } from '../api/expertApi'
import { apiGetDomains } from '../api/learnerV2Api'
import {
  BackOfficeStudioContext,
  type BackOfficeStudioContextValue,
} from '../hooks/useBackOfficeStudio'
import { getBackofficeCacheEpoch, getCached, isCacheFresh, setCached } from '../utils/backofficeCache'
import type { DomainListItem } from '../types/learnerV2'

export function BackOfficeStudioProvider({
  initialDomainSlug = 'backend',
  initialConceptSlug = 'net-internet',
  skipInitialFetch = false,
  children,
}: {
  initialDomainSlug?: string
  initialConceptSlug?: string
  skipInitialFetch?: boolean
  children: React.ReactNode
}) {
  const [domains, setDomains] = useState<DomainListItem[]>(
    () => getCached<DomainListItem[]>('cms-domains') ?? [],
  )
  const [loadingDomains, setLoadingDomains] = useState(
    () => !skipInitialFetch && !getCached<DomainListItem[]>('cms-domains'),
  )
  const inFlightDomainsRef = useRef<Promise<DomainListItem[]> | null>(null)
  const [selectedDomainSlug, setSelectedDomainSlugState] = useState(initialDomainSlug)
  const [selectedConceptSlug, setSelectedConceptSlugState] = useState(initialConceptSlug)
  const [selectedDepthTier, setSelectedDepthTier] = useState(3)
  const [isDirty, setIsDirtyState] = useState(false)
  const isDirtyRef = useRef(false)
  const dirtySourcesRef = useRef<Set<string>>(new Set())
  const discardHandlersRef = useRef<Map<string, () => void>>(new Map())
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null)

  const setDirtySource = useCallback((sourceId: string, dirty: boolean) => {
    if (dirty) dirtySourcesRef.current.add(sourceId)
    else dirtySourcesRef.current.delete(sourceId)
    const nextDirty = dirtySourcesRef.current.size > 0
    isDirtyRef.current = nextDirty
    setIsDirtyState(nextDirty)
  }, [])

  const registerDiscardHandler = useCallback((sourceId: string, handler: () => void) => {
    discardHandlersRef.current.set(sourceId, handler)
    return () => {
      if (discardHandlersRef.current.get(sourceId) === handler) {
        discardHandlersRef.current.delete(sourceId)
      }
    }
  }, [])

  const setIsDirty = useCallback(
    (dirty: boolean) => setDirtySource('default', dirty),
    [setDirtySource],
  )

  useEffect(() => {
    setSelectedDomainSlugState(initialDomainSlug)
  }, [initialDomainSlug])

  useEffect(() => {
    setSelectedConceptSlugState(initialConceptSlug)
  }, [initialConceptSlug])

  const refreshDomains = useCallback(async (): Promise<DomainListItem[]> => {
    if (inFlightDomainsRef.current) return inFlightDomainsRef.current
    const reqEpoch = getBackofficeCacheEpoch()
    const promise = (async () => {
      setLoadingDomains(true)
      try {
        const expertRes = await apiExpertListDomains()
        const mapped: DomainListItem[] = expertRes.domains.map((d) => ({
          slug: d.slug,
          title: d.lifecycle_status === 'draft' ? `${d.title} [Draft]` : d.title,
          description: d.description ?? '',
          graph_version: d.graph_version,
          total_nodes: d.node_count,
          shared_nodes_count: 0,
          user_summary: {
            mastery_count: 0,
            deep_count: 0,
            applied_count: 0,
            surface_count: 0,
            needs_review_count: 0,
            placement_completed: false,
          },
        }))
        if (reqEpoch === getBackofficeCacheEpoch()) {
          setCached('cms-domains', mapped)
          setDomains(mapped)
        }
        return mapped
      } catch {
        try {
          const res = await apiGetDomains()
          setDomains(res.domains)
          return res.domains
        } catch {
          return []
        }
      } finally {
        setLoadingDomains(false)
        inFlightDomainsRef.current = null
      }
    })()
    inFlightDomainsRef.current = promise
    return promise
  }, [])

  useEffect(() => {
    if (!skipInitialFetch && !isCacheFresh('cms-domains', 15_000)) {
      void refreshDomains()
    }
  }, [refreshDomains, skipInitialFetch])

  const setSelectedDomainSlug = useCallback((slug: string) => {
    setSelectedDomainSlugState(slug)
  }, [])

  const setSelectedConceptSlug = useCallback((slug: string) => {
    setSelectedConceptSlugState(slug)
  }, [])

  const requestGuardedAction = useCallback((action: () => void) => {
    if (!isDirtyRef.current) {
      action()
      return
    }
    setPendingAction(() => action)
  }, [])

  const confirmDiscard = useCallback(() => {
    const fn = pendingAction
    for (const discard of discardHandlersRef.current.values()) {
      discard()
    }
    dirtySourcesRef.current.clear()
    isDirtyRef.current = false
    setIsDirtyState(false)
    setPendingAction(null)
    if (fn) fn()
  }, [pendingAction])

  const cancel = useCallback(() => {
    setPendingAction(null)
  }, [])

  const contextValue = useMemo<BackOfficeStudioContextValue>(
    () => ({
      domains,
      loadingDomains,
      refreshDomains,
      selectedDomainSlug,
      setSelectedDomainSlug,
      selectedConceptSlug,
      setSelectedConceptSlug,
      selectedDepthTier,
      setSelectedDepthTier,
      isDirty,
      setIsDirty,
      setDirtySource,
      registerDiscardHandler,
      requestGuardedAction,
      pendingNavigationPrompt: {
        open: pendingAction !== null,
        confirmDiscard,
        cancel,
      },
    }),
    [
      domains,
      loadingDomains,
      refreshDomains,
      selectedDomainSlug,
      setSelectedDomainSlug,
      selectedConceptSlug,
      setSelectedConceptSlug,
      selectedDepthTier,
      setSelectedDepthTier,
      isDirty,
      setIsDirty,
      setDirtySource,
      registerDiscardHandler,
      requestGuardedAction,
      pendingAction,
      confirmDiscard,
      cancel,
    ],
  )

  return (
    <BackOfficeStudioContext.Provider value={contextValue}>
      {children}
    </BackOfficeStudioContext.Provider>
  )
}
