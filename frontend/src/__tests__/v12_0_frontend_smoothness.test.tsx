import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as adminApi from '../api/adminApi'
import * as expertApi from '../api/expertApi'
import type { AdminPilotSummaryResponse } from '../types/admin'
import { AiLlmMonitorTab } from '../components/admin/AiLlmMonitorTab'
import { ExpertGovernancePanel } from '../components/expert/ExpertGovernancePanel'
import { AnimatedCounter } from '../components/ui/AnimatedCounter'
import { SubTabBar } from '../components/ui/SubTabBar'
import { useAsyncQuery } from '../hooks/useAsyncQuery'
import { type StudioSubTab, useExpertCmsWorkspace } from '../hooks/useExpertCmsWorkspace'
import { AdminAiCenterPage } from '../pages/admin/AdminAiCenterPage'
import { AdminPilotStudyPage } from '../pages/admin/AdminPilotStudyPage'
import { AdminUsersRbacPage } from '../pages/admin/AdminUsersRbacPage'
import { CohortAnalyticsPage } from '../pages/expert/CohortAnalyticsPage'
import { clearBackofficeCache, getCached, invalidateCache, setCached } from '../utils/backofficeCache'
import { prefetchBackOfficeView } from '../utils/backofficePrefetch'
import {
  clearLearnerCache,
  invalidateLearnerCache,
  setLearnerCached,
} from '../utils/learnerQueryCache'

describe('v12.0 Frontend Smoothness Pack (AC-V12.0-FE-01..07)', () => {
  beforeEach(() => {
    clearBackofficeCache()
    clearLearnerCache()
    vi.restoreAllMocks()
  })

  it('AC-V12.0-FE-01/02: stabilizes scrollbar gutter, removes blur & nested remount keys', async () => {
    const fsMod = 'node:fs'
    const { readFileSync } = (await import(/* @vite-ignore */ fsMod)) as {
      readFileSync: (p: string, enc: 'utf-8') => string
    }
    const indexCssRaw = readFileSync('src/index.css', 'utf-8')
    const backOfficeShellRaw = readFileSync('src/shells/BackOfficeAppShell.tsx', 'utf-8')
    const learnerShellRaw = readFileSync('src/shells/LearnerAppShell.tsx', 'utf-8')
    const expertDomainsRaw = readFileSync('src/pages/expert/ExpertDomainsPage.tsx', 'utf-8')
    expect(indexCssRaw).toContain('scrollbar-gutter: stable;')
    expect(indexCssRaw).toMatch(/@keyframes boPanelEnter\s*\{[\s\S]*?opacity:\s*0\.92;/)
    expect(indexCssRaw).toMatch(/@keyframes boSubtabEnter\s*\{[\s\S]*?opacity:\s*0\.94;/)
    expect(backOfficeShellRaw).not.toContain('backdrop-blur-sm')
    expect(backOfficeShellRaw).toContain('prefetchBackOfficeView')
    expect(backOfficeShellRaw).not.toContain('className="bo-panel-enter"')
    expect(learnerShellRaw).not.toContain('<LearnerSyncProgressBar')
    expect(expertDomainsRaw).not.toContain('key={`${cms.activeSubTab}:${selectedNode?.slug')
    expect(expertDomainsRaw).not.toContain('bo-subtab-enter')
  })

  it('keeps visited AI Center tabs mounted via hidden attribute instead of destroying Recharts trees', () => {
    setCached('ai-center:all', {
      analytics: {
        total_recommendations: 12, guardrail_intervention_rate: 0, fallback_rate: 0, redis_cache_hit_rate: 1,
        available_domains: ['backend'], by_mode: [{ mode: 'Learn_New', count: 12, share_pct: 100 }],
        by_domain: [{ domain_slug: 'backend', count: 12, share_pct: 100 }],
        top_concepts: [{ concept_slug: 'net-internet', title: 'Cơ chế Internet', count: 4, share_pct: 33 }],
        recent_decisions: [],
      },
      status: { buffer_count: 26, new_samples_since_last_train: 26, kl_target_max: 0.02, active_model: null, models: [] },
      bufferSummary: null, llmObs: null,
    })
    render(<AdminAiCenterPage initialTab="overview" />)
    expect(screen.getByTestId('bo-ai-overview-panel')).toBeVisible()
    fireEvent.click(screen.getByTestId('bo-ai-tab-training'))
    expect(screen.getByTestId('scr18-admin-online-rl')).toBeVisible()
    expect(screen.getByTestId('bo-ai-overview-panel').parentElement).toHaveAttribute('hidden')
    fireEvent.click(screen.getByTestId('bo-ai-tab-overview'))
    expect(screen.getByTestId('bo-ai-overview-panel').parentElement).not.toHaveAttribute('hidden')
    expect(screen.getByTestId('scr18-admin-online-rl').parentElement).toHaveAttribute('hidden')
  })

  it('AC-V12.0-FE-05: SubTabBar switches active tab via pure CSS without ResizeObserver reflows', () => {
    const roSpy = vi.fn()
    const origRo = globalThis.ResizeObserver
    globalThis.ResizeObserver = roSpy as unknown as typeof ResizeObserver
    try {
      const onChange = vi.fn()
      const { rerender } = render(
        <SubTabBar
          activeTab="a"
          onChange={onChange}
          tabs={[
            { id: 'a', label: 'Tab A' },
            { id: 'b', label: 'Tab B' },
          ]}
        />,
      )
      rerender(
        <SubTabBar
          activeTab="b"
          onChange={onChange}
          tabs={[
            { id: 'a', label: 'Tab A' },
            { id: 'b', label: 'Tab B' },
          ]}
        />,
      )
      expect(roSpy).not.toHaveBeenCalled()
      fireEvent.click(screen.getByRole('tab', { name: 'Tab A' }))
      expect(onChange).toHaveBeenCalledWith('a')
    } finally {
      globalThis.ResizeObserver = origRo
    }
  })

  it('AC-V12.0-FE-03: hydrates cached Back-Office pages synchronously with zero skeleton flash', () => {
    setCached('ai-center:all', {
      analytics: {
        total_recommendations: 12,
        guardrail_intervention_rate: 0,
        fallback_rate: 0,
        redis_cache_hit_rate: 1,
        available_domains: ['backend'],
        by_mode: [{ mode: 'Learn_New', count: 12, share_pct: 100 }],
        by_domain: [{ domain_slug: 'backend', count: 12, share_pct: 100 }],
        top_concepts: [{ concept_slug: 'net-internet', title: 'Cơ chế Internet', count: 4, share_pct: 33 }],
        recent_decisions: [],
      },
      status: {
        buffer_count: 26,
        new_samples_since_last_train: 26,
        kl_target_max: 0.02,
        active_model: null,
        models: [],
      },
      bufferSummary: null,
      llmObs: null,
    })
    setCached('ai-center:llm-obs', {
      runtime: {
        configured: true,
        model_name: 'gemini-3.8-flash',
        timeout_s: 8,
        pregate_enabled: true,
        circuit_open: false,
        circuit_cooldown_remaining_s: 0,
        consecutive_failures: 0,
        daily_requests_used: 3,
        daily_request_limit: 500,
        daily_tokens_used: 1200,
        daily_token_limit: 250000,
      },
      summary_24h: {
        total_calls: 3,
        llm_ok_calls: 3,
        fallback_calls: 0,
        timeout_calls: 0,
        success_rate: 1,
        total_tokens: 1200,
        avg_latency_ms: 450,
        p95_latency_ms: 600,
        estimated_cost_vnd: 45,
      },
      summary_all: {
        total_calls: 3,
        llm_ok_calls: 3,
        fallback_calls: 0,
        timeout_calls: 0,
        success_rate: 1,
        total_tokens: 1200,
        avg_latency_ms: 450,
        p95_latency_ms: 600,
        estimated_cost_vnd: 45,
      },
      by_feature: [],
      recent_logs: [],
      pricing_note: '',
    })
    setCached('admin-pilot', {
      pilot_users_count: 2,
      demo_users_excluded: 0,
      standard_users_count: 0,
      avg_pilot_mastery: 0.75,
      total_pilot_attempts: 10,
      total_pilot_rl_decisions: 4,
      pilot_zpd_feedback: { just_right: 0, too_hard: 0, too_easy: 0 },
      case_studies: [],
    })
    setCached('admin-users:::', {
      users: [
        {
          id: 'u1',
          username: 'cached_user',
          display_name: 'Người Dùng Cache',
          role: 'learner',
          cohort_type: 'standard',
          is_active: true,
          created_at: new Date().toISOString(),
        },
      ],
      total: 1,
    })
    setCached('cohort:backend', {
      domain_slug: 'backend',
      total_active_learners: 5,
      total_needs_review_nodes: 1,
      concepts: [],
    })

    const r1 = render(<AdminAiCenterPage initialTab="overview" />)
    expect(screen.queryByTestId('ai-overview-skeleton')).toBeNull()
    expect(screen.getByText('Cơ chế Internet')).toBeInTheDocument()
    r1.unmount()

    const r2 = render(<AiLlmMonitorTab />)
    expect(screen.queryByTestId('ai-llm-skeleton')).toBeNull()
    expect(screen.getByTestId('llm-configured-badge')).toBeInTheDocument()
    r2.unmount()

    const r3 = render(<AdminPilotStudyPage onNotify={vi.fn()} />)
    expect(screen.getByText('Hồ sơ học viên thực nghiệm (Pilot)')).toBeInTheDocument()
    r3.unmount()

    const r4 = render(<AdminUsersRbacPage onNotify={vi.fn()} />)
    expect(screen.getByText('Người Dùng Cache')).toBeInTheDocument()
    r4.unmount()

    const r5 = render(<CohortAnalyticsPage />)
    expect(screen.getByText('Học viên đang hoạt động')).toBeInTheDocument()
    r5.unmount()

    // Also verify fresh cache suppresses redundant network calls for pilot/users
    const pilotSpy = vi.spyOn(adminApi, 'apiAdminGetPilotSummary')
    const usersSpy = vi.spyOn(adminApi, 'apiAdminListUsers')
    render(<AdminPilotStudyPage onNotify={vi.fn()} />)
    render(<AdminUsersRbacPage onNotify={vi.fn()} />)
    expect(pilotSpy).not.toHaveBeenCalled()
    expect(usersSpy).not.toHaveBeenCalled()
  })

  it('AC-V12.0-FE-04: ExpertGovernancePanel skips blueprints fetch when on readiness tab', () => {
    const bpSpy = vi.spyOn(expertApi, 'apiExpertListGoalBlueprints').mockResolvedValue({ blueprints: [], total: 0 })
    render(
      <ExpertGovernancePanel
        domainSlug="backend"
        mode="readiness"
        nodes={[]}
        readiness={null}
        loadingReadiness={false}
        onSelectConcept={vi.fn()}
        onGraphChanged={vi.fn()}
        onFeedback={vi.fn()}
      />,
    )
    expect(bpSpy).not.toHaveBeenCalled()
  })

  it('AC-V12.0-FE-04: useAsyncQuery skips fetch while cache is fresh and refetches after invalidate/refetch', async () => {
    setLearnerCached('learner:test-stale', { count: 1 })
    const fetcher = vi.fn().mockResolvedValue({ count: 2 })

    const { result, rerender } = renderHook(
      ({ dep }) =>
        useAsyncQuery(fetcher, [dep], { cacheKey: 'learner:test-stale', staleTimeMs: 15_000 }),
      { initialProps: { dep: 0 } },
    )

    expect(result.current.data).toEqual({ count: 1 })
    expect(result.current.loading).toBe(false)
    expect(fetcher).not.toHaveBeenCalled()

    await act(async () => {
      result.current.refetch()
    })
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1))
    expect(result.current.data).toEqual({ count: 2 })

    invalidateLearnerCache('learner:test-stale')
    rerender({ dep: 1 })
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2))
  })

  it('AC-V12.0-FE-06: AnimatedCounter renders exact formatted value immediately', () => {
    render(<AnimatedCounter value={1234} prefix="~" suffix=" mẫu" />)
    expect(screen.getByText('~1234 mẫu')).toBeInTheDocument()
  })

  it('drops stale in-flight hover prefetch writes after clearBackofficeCache/invalidateCache (M-1)', async () => {
    let resolvePilot!: (val: AdminPilotSummaryResponse) => void
    const deferred = new Promise<AdminPilotSummaryResponse>((res) => {
      resolvePilot = res
    })
    vi.spyOn(adminApi, 'apiAdminGetPilotSummary').mockReturnValueOnce(deferred)

    prefetchBackOfficeView('admin_pilot')
    clearBackofficeCache()
    resolvePilot({
      pilot_users_count: 9, demo_users_excluded: 0, standard_users_count: 0,
      avg_pilot_mastery: 0.9, total_pilot_attempts: 9, total_pilot_rl_decisions: 9,
      pilot_zpd_feedback: { just_right: 0, too_hard: 0, too_easy: 0 }, case_studies: [],
    })
    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
    })
    expect(getCached('admin-pilot')).toBeNull()

    invalidateCache('ai-center:')
    expect(getCached('ai-center:all')).toBeNull()
  })

  it('AC-V12.0-FE-03 (M-1): useExpertCmsWorkspace syncs initialTab during render without 2-pass useEffect flicker', async () => {
    vi.spyOn(expertApi, 'apiExpertListDomains').mockResolvedValue({ domains: [] })
    const { result, rerender } = renderHook(
      ({ tab }: { tab: StudioSubTab }) => useExpertCmsWorkspace({ initialTab: tab, onNavigate: vi.fn() }),
      { initialProps: { tab: 'graph' as StudioSubTab } },
    )
    expect(result.current.activeSubTab).toBe('graph')
    await act(async () => {
      rerender({ tab: 'governance' })
    })
    expect(result.current.activeSubTab).toBe('governance')
  })
})
