import { createContext, useContext } from 'react'
import type { DomainListItem } from '../types/learnerV2'

export interface BackOfficeStudioContextValue {
  domains: DomainListItem[]
  loadingDomains: boolean
  refreshDomains: () => Promise<DomainListItem[]>
  selectedDomainSlug: string
  setSelectedDomainSlug: (slug: string) => void
  selectedConceptSlug: string
  setSelectedConceptSlug: (slug: string) => void
  selectedDepthTier: number
  setSelectedDepthTier: (tier: number) => void
  isDirty: boolean
  setIsDirty: (dirty: boolean) => void
  setDirtySource?: (sourceId: string, dirty: boolean) => void
  registerDiscardHandler?: (sourceId: string, handler: () => void) => () => void
  requestGuardedAction: (action: () => void) => void
  pendingNavigationPrompt: {
    open: boolean
    confirmDiscard: () => void
    cancel: () => void
  }
}

export const BackOfficeStudioContext = createContext<BackOfficeStudioContextValue | null>(null)

export function useBackOfficeStudio(): BackOfficeStudioContextValue {
  const ctx = useContext(BackOfficeStudioContext)
  if (!ctx) {
    throw new Error('useBackOfficeStudio must be used inside BackOfficeStudioProvider')
  }
  return ctx
}

/** Optional variant for pages rendered standalone in unit tests without BackOfficeStudioProvider. */
export function useOptionalBackOfficeStudio(): BackOfficeStudioContextValue | null {
  return useContext(BackOfficeStudioContext)
}
