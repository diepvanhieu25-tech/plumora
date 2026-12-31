import {
  apiAdminGetBufferSummary,
  apiAdminGetLlmObservability,
  apiAdminGetOnlineRlStatus,
  apiAdminGetPilotSummary,
  apiAdminGetRlAnalytics,
  apiAdminListUsers,
} from '../api/adminApi'
import {
  apiExpertGetCohortAnalytics,
  apiExpertGetDomainGraph,
  apiExpertGetDomainReadiness,
  apiExpertListDomains,
} from '../api/expertApi'
import type { BackOfficeView } from '../types/expert'
import { mapExpertDomainsToListItems } from './copilotBundle'
import { getBackofficeCacheEpoch, isCacheFresh, setCached } from './backofficeCache'

const inFlight = new Map<string, Promise<unknown>>()

function prefetchKey(key: string, loader: () => Promise<unknown>): void {
  if (isCacheFresh(key, 15_000) || inFlight.has(key)) return
  const reqEpoch = getBackofficeCacheEpoch()
  const task = loader()
    .then((data) => {
      if (reqEpoch === getBackofficeCacheEpoch()) {
        setCached(key, data)
      }
      return data
    })
    .catch(() => null)
    .finally(() => {
      inFlight.delete(key)
    })
  inFlight.set(key, task)
}

/**
 * Warms Back-Office caches on Rail hover/focus so first click renders real data immediately at 0ms.
 */
export function prefetchBackOfficeView(view: BackOfficeView, domainSlug = 'backend'): void {
  const dom = domainSlug || 'backend'
  if (view === 'admin_users') {
    prefetchKey('admin-users:::', async () => {
      const res = await apiAdminListUsers({})
      return { users: res.users, total: res.total }
    })
    return
  }
  if (view === 'admin_pilot') {
    prefetchKey('admin-pilot', () => apiAdminGetPilotSummary())
    return
  }
  if (view === 'expert_cohort') {
    prefetchKey(`cohort:${dom}`, () => apiExpertGetCohortAnalytics(dom))
    return
  }
  if (
    view === 'expert_domains' ||
    view === 'expert_readiness' ||
    view === 'expert_blueprints' ||
    view === 'expert_playbook' ||
    view === 'expert_diagram' ||
    view === 'expert_questions' ||
    view === 'expert_code'
  ) {
    prefetchKey('cms-domains', async () => {
      const res = await apiExpertListDomains()
      return mapExpertDomainsToListItems(res.domains)
    })
    prefetchKey(`cms-graph:${dom}`, () => apiExpertGetDomainGraph(dom))
    prefetchKey(`cms-readiness:${dom}`, () => apiExpertGetDomainReadiness(dom))
    return
  }
  if (view === 'admin_llm_monitor') {
    prefetchKey('ai-center:llm-obs', () => apiAdminGetLlmObservability(40))
    return
  }
  if (
    view === 'admin_rl_observability' ||
    view === 'admin_online_rl' ||
    view === 'admin_registry'
  ) {
    prefetchKey('ai-center:all', async () => {
      const [analytics, status, bufferSummary, llmObs] = await Promise.all([
        apiAdminGetRlAnalytics({ limit: 30 }),
        apiAdminGetOnlineRlStatus(),
        apiAdminGetBufferSummary(10).catch(() => null),
        apiAdminGetLlmObservability(5).catch(() => null),
      ])
      return { analytics, status, bufferSummary, llmObs }
    })
  }
}
