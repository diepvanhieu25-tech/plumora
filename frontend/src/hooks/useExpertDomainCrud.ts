import {
  apiExpertCreateDomain,
  apiExpertDeleteDraftDomain,
  apiExpertListDomains,
  apiExpertUpdateDomain,
} from '../api'
import type { BackOfficeStudioContextValue } from './useBackOfficeStudio'
import type { DomainListItem } from '../types/learnerV2'
import { invalidateCache } from '../utils/backofficeCache'
import { mapExpertDomainsToListItems } from '../utils/copilotBundle'

interface UseExpertDomainCrudParams {
  studio: BackOfficeStudioContextValue | null
  setLocalDomains: (next: DomainListItem[]) => void
  setSelectedDomain: (slug: string) => void
  setGraphVersion: (v: number) => void
  setLoadedDomain: (slug: string) => void
  loadFromServer: (nodes: []) => void
  loadReadiness: (slug: string, useCache?: boolean) => Promise<void>
  loadDomainGraph: (slug: string, preferredConcept?: string | null, silent?: boolean) => Promise<void>
  setErrorMsg: (msg: string | null) => void
  setStatusMsg: (msg: string | null) => void
  reportSuccess: (msg: string) => void
  reportError: (msg: string) => void
  onInvalidateCrossDomain: () => void
  onAuditTrigger?: () => void
}

export function createExpertDomainCrudHandlers(params: UseExpertDomainCrudParams) {
  const refreshAllDomains = async (): Promise<DomainListItem[]> => {
    params.onInvalidateCrossDomain()
    if (params.studio) return params.studio.refreshDomains()
    const mapped = mapExpertDomainsToListItems((await apiExpertListDomains()).domains)
    params.setLocalDomains(mapped)
    return mapped
  }

  async function handleCreateDomain(input: { slug: string; title: string; description: string }) {
    params.setErrorMsg(null)
    params.setStatusMsg(null)
    try {
      const created = await apiExpertCreateDomain(input)
      invalidateCache('cms-')
      params.reportSuccess(`Đã tạo lĩnh vực nháp '${created.title}' (${created.slug}).`)
      params.setLoadedDomain(created.slug)
      await refreshAllDomains()
      params.setSelectedDomain(created.slug)
      params.setGraphVersion(created.graph_version)
      params.loadFromServer([])
      void params.loadReadiness(created.slug, false)
      params.onAuditTrigger?.()
    } catch (err) {
      params.reportError(err instanceof Error ? err.message : 'Không thể tạo lĩnh vực mới')
      throw err
    }
  }

  async function handleUpdateDomain(slug: string, input: { title: string; description: string }) {
    const updated = await apiExpertUpdateDomain(slug, input)
    invalidateCache('cms-')
    await refreshAllDomains()
    params.onAuditTrigger?.()
    params.reportSuccess(`Đã cập nhật thông tin lĩnh vực '${updated.title}'.`)
  }

  async function handleDeleteDraftDomain(slug: string) {
    await apiExpertDeleteDraftDomain(slug)
    invalidateCache('cms-')
    const nextDomains = await refreshAllDomains()
    const fallbackSlug = nextDomains[0]?.slug ?? 'backend'
    params.setSelectedDomain(fallbackSlug)
    await params.loadDomainGraph(fallbackSlug, null)
    params.onAuditTrigger?.()
    params.reportSuccess(`Đã xóa vĩnh viễn lĩnh vực nháp '${slug}'.`)
  }

  return { handleCreateDomain, handleUpdateDomain, handleDeleteDraftDomain }
}
