import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { apiExpertListDomains } from '../api/expertApi'
import { apiGetDomains } from '../api/learnerV2Api'
import {
  BackOfficeStudioContext,
  type BackOfficeStudioContextValue,
} from '../hooks/useBackOfficeStudio'
import type { DomainListItem } from '../types/learnerV2'

export function BackOfficeStudioProvider({
  initialDomainSlug = 'backend',
  initialConceptSlug = 'net-internet',
  children,
}: {
  initialDomainSlug?: string
  initialConceptSlug?: string
  children: React.ReactNode
}) {
  const [domains, setDomains] = useState<DomainListItem[]>([])
  const [loadingDomains, setLoadingDomains] = useState(true)
  const [selectedDomainSlug, setSelectedDomainSlugState] = useState(initialDomainSlug)
  const [selectedConceptSlug, setSelectedConceptSlugState] = useState(initialConceptSlug)
  const [selectedDepthTier, setSelectedDepthTier] = useState(3)
  const [isDirty, setIsDirtyState] = useState(false)
  const isDirtyRef = useRef(false)
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null)

  const setIsDirty = useCallback((dirty: boolean) => {
    isDirtyRef.current = dirty
    setIsDirtyState(dirty)
  }, [])

  useEffect(() => {
    setSelectedDomainSlugState(initialDomainSlug)
  }, [initialDomainSlug])

  useEffect(() => {
    setSelectedConceptSlugState(initialConceptSlug)
  }, [initialConceptSlug])

  const refreshDomains = useCallback(async (): Promise<DomainListItem[]> => {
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
      setDomains(mapped)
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
    }
  }, [])

  useEffect(() => {
    void refreshDomains()
  }, [refreshDomains])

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
      isDirty,
      setIsDirty,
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
