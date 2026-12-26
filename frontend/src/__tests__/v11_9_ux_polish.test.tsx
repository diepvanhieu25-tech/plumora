import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AiTutorRubricDrawer } from '../components/learner/AiTutorRubricDrawer'
import { GoalChangeModal } from '../components/learner/GoalChangeModal'
import { HubBentoKpiStrip } from '../components/learner/HubBentoKpiStrip'
import { MultiDomainKgNodeCard } from '../components/learner/MultiDomainKgNodeCard'
import { NotificationPopover } from '../components/learner/NotificationPopover'
import { PlaybookQuickCheckPanel } from '../components/learner/PlaybookQuickCheckPanel'
import { PlaybookQuickDrawer } from '../components/learner/PlaybookQuickDrawer'
import {
  LearnerSyncProgressBar,
  PortalTransitionLoader,
} from '../components/learner/PortalTransitionLoader'
import { ProgressBar } from '../components/ui/ProgressBar'
import { SafetyConfirmModal } from '../components/ui/SafetyConfirmModal'
import { Toast } from '../components/ui/Toast'
import { useAsyncQuery } from '../hooks/useAsyncQuery'
import { LearnerAuthPage } from '../pages/auth/LearnerAuthPage'
import { DepthProbePage } from '../pages/learner/DepthProbePage'
import { LearnerAppShell } from '../shells/LearnerAppShell'
import {
  clearLearnerCache,
  getLearnerCached,
  getLearnerCacheEpoch,
  notifyLearnerFetchEnd,
  notifyLearnerFetchStart,
  setLearnerCacheScope,
  setLearnerCached,
} from '../utils/learnerQueryCache'
import { resolveGoalProgressDisplay } from '../utils/learningUiFormatters'
import { App } from '../App'
import * as api from '../api'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  clearLearnerCache()
})

describe('Plumora v11.9 UAT UX Polish (AC-V11.9-UX-POLISH-01..04)', () => {
  it('AC-V11.9-UX-POLISH-01: HubBentoKpiStrip distinguishes làm chủ and Đã vững counts', () => {
    render(
      <HubBentoKpiStrip
        totalProficient={6}
        totalNodes={33}
        goalMastered={2}
        goalDeepOrMore={6}
        goalTotal={33}
        goalProgressPct={25.5}
        activeGoalTitle="Kỹ sư Phần mềm Toàn diện"
        avgRetention={0.88}
        needsReview={0}
        sharedMappings={6}
      />,
    )

    const strip = screen.getByTestId('hub-bento-kpi-strip')
    expect(strip.textContent).toContain('2/33 làm chủ')
    expect(strip.textContent).toContain('26%')
    expect(strip.textContent).toContain('Đã vững 6/33')
    expect(strip.textContent).toContain('Kỹ sư Phần mềm Toàn diện')
  })

  it('AC-V11.9-UX-POLISH-02: useAsyncQuery serves cached data immediately while revalidating and isolates keys', async () => {
    let resolveSecond: (value: string) => void = () => {}
    const fetcher1 = vi.fn(() => Promise.resolve('data-A'))
    const first = renderHook(() => useAsyncQuery(fetcher1, [1], { cacheKey: 'learner:test-k1' }))

    await waitFor(() => expect(first.result.current.data).toBe('data-A'))
    expect(first.result.current.loading).toBe(false)
    first.unmount()

    const fetcher2 = vi.fn(
      () =>
        new Promise<string>((resolve) => {
          resolveSecond = resolve
        }),
    )
    const second = renderHook(
      ({ key }: { key: string }) => useAsyncQuery(fetcher2, [key], { cacheKey: key }),
      { initialProps: { key: 'learner:test-k1' } },
    )

    // Instant cached hit — zero skeleton flash
    expect(second.result.current.data).toBe('data-A')
    expect(second.result.current.loading).toBe(false)

    act(() => resolveSecond('data-B'))
    await waitFor(() => expect(second.result.current.data).toBe('data-B'))

    // Switching to an uncached key must NOT leak k1 data
    const fetcherOther = vi.fn(() => new Promise<string>(() => {}))
    const third = renderHook(
      ({ key, fn }: { key: string; fn: () => Promise<string> }) =>
        useAsyncQuery(fn, [key], { cacheKey: key }),
      { initialProps: { key: 'learner:test-k1', fn: fetcher2 } },
    )
    expect(third.result.current.data).toBe('data-B')
    third.rerender({ key: 'learner:test-k2', fn: fetcherOther })
    await waitFor(() => expect(third.result.current.data).toBeNull())
    expect(third.result.current.loading).toBe(true)

    // clearLearnerCache drops cached entries
    clearLearnerCache()
    const fourth = renderHook(() => useAsyncQuery(fetcherOther, [99], { cacheKey: 'learner:test-k1' }))
    expect(fourth.result.current.data).toBeNull()
    expect(fourth.result.current.loading).toBe(true)

    // In-flight response started before scope change/clear must NOT repopulate cleared cache
    let resolveStale: (v: string) => void = () => {}
    const staleFetcher = vi.fn(
      () =>
        new Promise<string>((resolve) => {
          resolveStale = resolve
        }),
    )
    setLearnerCacheScope('user-A')
    renderHook(() => useAsyncQuery(staleFetcher, ['stale'], { cacheKey: 'learner:stale-key' }))
    setLearnerCacheScope('user-B')
    act(() => resolveStale('user-A-secret'))
    await Promise.resolve()
    expect(getLearnerCached('learner:stale-key')).toBeNull()
  })

  it('AC-V11.9-UX-POLISH-01b: HubBentoKpiStrip caps 99.9% display at 99% until full 100% mastery', () => {
    const { rerender } = render(
      <HubBentoKpiStrip
        totalProficient={33}
        totalNodes={33}
        goalMastered={32}
        goalDeepOrMore={33}
        goalTotal={33}
        goalProgressPct={99.9}
        avgRetention={0.9}
        needsReview={0}
        sharedMappings={6}
      />,
    )
    expect(screen.getByTestId('hub-bento-kpi-strip').textContent).toContain('99%')
    expect(screen.getByTestId('hub-bento-kpi-strip').textContent).not.toContain('100%')

    rerender(
      <HubBentoKpiStrip
        totalProficient={33}
        totalNodes={33}
        goalMastered={33}
        goalDeepOrMore={33}
        goalTotal={33}
        goalProgressPct={100}
        avgRetention={0.9}
        needsReview={0}
        sharedMappings={6}
      />,
    )
    expect(screen.getByTestId('hub-bento-kpi-strip').textContent).toContain('100%')
  })

  it('AC-V11.9-UX-POLISH-03: NotificationPopover and Toast have wider non-truncating layout', async () => {
    const longTitle =
      'Hoàn thành Pha 1 Kỹ sư Phần mềm Toàn diện — Bạn đã sẵn sàng mở khóa chuyên ngành Pha 2 theo gợi ý AI'
    const longBody =
      'Bạn đã làm chủ nền tảng Core Spine trên cả 6 trụ cột cốt lõi. Hãy quay lại Lộ trình SE Toàn diện để chọn cụm chuyên sâu phù hợp nhất với thế mạnh của bạn và tiếp tục chinh phục các bài Lab thực chiến.'

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        json: async () => ({
          notifications: [
            {
              id: 'n-long-1',
              category: 'phase_unlock',
              severity: 'success',
              title: longTitle,
              body: longBody,
              action_url: '/se-roadmap',
              is_read: false,
              created_at: new Date().toISOString(),
            },
          ],
          unread_count: 1,
        }),
      }),
    )

    render(<NotificationPopover onNavigateRoadmap={() => {}} />)
    fireEvent.click(screen.getByTestId('header-notifications-btn'))

    const popover = await screen.findByTestId('notifications-popover')
    expect(popover.className).toContain('480px')
    const titleEl = await screen.findByText(longTitle)
    const bodyEl = await screen.findByText(longBody)
    expect(titleEl.className).not.toContain('truncate')
    expect(bodyEl.className).not.toContain('line-clamp-2')

    const { container } = render(
      <Toast
        toast={{
          id: 't1',
          type: 'success',
          message: longBody,
        }}
        onClose={() => {}}
      />,
    )
    const toastWrap = container.firstElementChild as HTMLElement
    expect(toastWrap.className).toContain('sm:w-[440px]')
  })

  it('AC-V11.9-UX-POLISH-04: clicking review_section chip smoothly scrolls to matching Playbook heading', () => {
    const sec2 = document.createElement('h2')
    sec2.id = 'playbook-sec-2'
    const sec3 = document.createElement('h2')
    sec3.id = 'playbook-sec-3'
    const scrollSec3 = vi.fn()
    sec2.scrollIntoView = vi.fn()
    sec3.scrollIntoView = scrollSec3
    document.body.appendChild(sec2)
    document.body.appendChild(sec3)

    try {
      render(
        <PlaybookQuickCheckPanel
          microChecks={[
            {
              id: 'mc-1',
              review_section: '3. Thực hành Production & Bẫy Phổ biến',
              prompt: 'Câu hỏi kiểm tra?',
              options: { A: 'Đáp án A', B: 'Đáp án B' },
            },
          ]}
          selectedAnswers={{ 'mc-1': 'B' }}
          onSelectAnswer={() => {}}
          isPlaybookCompleted={false}
          submitting={false}
          cooldownSeconds={0}
          errorFeedback={{
            message: 'Chưa đạt yêu cầu',
            correct: 0,
            total: 1,
            reviewSections: [
              '2. Cơ chế Cốt lõi & Đánh đổi Kiến trúc',
              '3. Thực hành Production & Bẫy Phổ biến',
            ],
          }}
          onSubmit={() => {}}
        />,
      )

      const chips = screen.getAllByTestId('review-section-jump-btn')
      expect(chips).toHaveLength(2)
      fireEvent.click(chips[1])
      expect(scrollSec3).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' })
    } finally {
      sec2.remove()
      sec3.remove()
    }
  })

  it('AC-V11.9-UX-POLISH-05: HubBentoKpiStrip shows Phase 1 Core Spine progress then switches to 33-node SE total', () => {
    const { rerender } = render(
      <HubBentoKpiStrip
        totalProficient={3}
        totalNodes={33}
        sePhase="core_spine"
        phaseNodesTotal={6}
        phaseNodesDeepOrMore={3}
        phaseProgressPct={50}
        goalMastered={0}
        goalDeepOrMore={3}
        goalTotal={33}
        goalProgressPct={6.8}
        activeGoalTitle="Kỹ sư Phần mềm Toàn diện"
        avgRetention={null}
        needsReview={0}
        sharedMappings={6}
      />,
    )

    const strip = screen.getByTestId('hub-bento-kpi-strip')
    expect(strip.textContent).toContain('Tiến độ Pha 1 · Core Spine')
    expect(strip.textContent).toContain('3/6 vững')
    expect(strip.textContent).toContain('50%')
    expect(strip.textContent).toContain('Tổng SE 0/33 làm chủ')

    rerender(
      <HubBentoKpiStrip
        totalProficient={8}
        totalNodes={33}
        sePhase="specialization"
        phaseNodesTotal={6}
        phaseNodesDeepOrMore={6}
        phaseProgressPct={100}
        goalMastered={6}
        goalDeepOrMore={8}
        goalTotal={33}
        goalProgressPct={22.7}
        activeGoalTitle="Kỹ sư Phần mềm Toàn diện"
        avgRetention={0.85}
        needsReview={0}
        sharedMappings={6}
      />,
    )

    expect(strip.textContent).toContain('Tiến độ mục tiêu')
    expect(strip.textContent).toContain('6/33 làm chủ')
    expect(strip.textContent).toContain('23%')
    expect(strip.textContent).toContain('Đã vững 8/33')
  })

  it('AC-V11.9-UX-POLISH-06: PortalTransitionLoader supports inline variant and custom testId with Plumi mascot', () => {
    const { rerender } = render(
      <PortalTransitionLoader
        variant="inline"
        message="Plumi đang chuẩn bị bài giảng Playbook..."
      />,
    )
    const inline = screen.getByTestId('learner-inline-loading')
    expect(inline.className).not.toContain('min-h-screen')
    expect(inline.textContent).toContain('Plumi đang chuẩn bị bài giảng Playbook...')
    expect(screen.getByTestId('plumora-mascot')).toHaveAttribute('data-mood', 'loading')

    rerender(<PortalTransitionLoader testId="auth-bootstrap-loader" />)
    const full = screen.getByTestId('auth-bootstrap-loader')
    expect(full.className).toContain('min-h-screen')
    expect(screen.getByTestId('plumora-mascot')).toHaveAttribute('data-mood', 'loading')
  })

  it('AC-V11.9-UX-POLISH-07: LearnerSyncProgressBar reflects active learner SWR fetches and resists stale epoch ends', () => {
    render(<LearnerSyncProgressBar />)
    expect(screen.queryByTestId('learner-sync-bar')).toBeNull()

    setLearnerCacheScope('user-A')
    const oldEpoch = getLearnerCacheEpoch()
    act(() => notifyLearnerFetchStart())
    expect(screen.getByTestId('learner-sync-bar')).toBeInTheDocument()

    // Switch scope to user-B and start new fetch; stale user-A end must NOT hide sync bar
    setLearnerCacheScope('user-B')
    const newEpoch = getLearnerCacheEpoch()
    act(() => notifyLearnerFetchStart())
    act(() => notifyLearnerFetchEnd(oldEpoch))
    expect(screen.getByTestId('learner-sync-bar')).toBeInTheDocument()

    act(() => notifyLearnerFetchEnd(newEpoch))
    expect(screen.queryByTestId('learner-sync-bar')).toBeNull()
  })

  it('AC-V11.9-UX-POLISH-05b: resolveGoalProgressDisplay formats Phase 1 and Phase 2 consistently', () => {
    const p1 = resolveGoalProgressDisplay(
      {
        path_mode: 'se_adaptive',
        se_phase: 'core_spine',
        phase_nodes_total: 6,
        phase_nodes_deep_or_more: 3,
        phase_progress_pct: 50,
        goal_nodes_total: 33,
        goal_nodes_deep_or_more: 3,
        goal_nodes_mastered: 0,
        progress_pct: 6.8,
      },
      'Kỹ sư Phần mềm Toàn diện',
    )
    expect(p1.isPhase1).toBe(true)
    expect(p1.counterLabel).toBe('3/6 vững')
    expect(p1.footerLabel).toBe('3/6 nền tảng Pha 1')
    expect(p1.bannerSummary).toBe('Pha 1 · 3/6 vững · 50%')

    const p2 = resolveGoalProgressDisplay(
      {
        path_mode: 'se_adaptive',
        se_phase: 'specialization',
        phase_nodes_total: 6,
        phase_nodes_deep_or_more: 6,
        phase_progress_pct: 100,
        goal_nodes_total: 33,
        goal_nodes_deep_or_more: 8,
        goal_nodes_mastered: 6,
        progress_pct: 22.7,
      },
      'Kỹ sư Phần mềm Toàn diện',
    )
    expect(p2.isPhase1).toBe(false)
    expect(p2.counterLabel).toBe('6/33 làm chủ')
    expect(p2.footerLabel).toBe('6/33 hoàn thành')
    expect(p2.helperNote).toContain('Đã vững 8/33')
  })

  it('AC-V11.9-UX-POLISH-06b: App bootstrap shows Plumi mascot for Learner F5 and keeps non-mascot loader for Back-Office', () => {
    const getMeSpy = vi.spyOn(api, 'apiGetMe').mockReturnValue(new Promise(() => {}))
    window.history.pushState({}, '', '/domains')
    const { unmount } = render(<App />)
    expect(screen.getByTestId('auth-bootstrap-loader')).toBeInTheDocument()
    expect(screen.getByTestId('plumora-mascot')).toHaveAttribute('data-mood', 'loading')
    unmount()

    window.history.pushState({}, '', '/backoffice/dashboard')
    const bo = render(<App />)
    expect(screen.getByTestId('auth-bootstrap-loader')).toBeInTheDocument()
    expect(screen.queryByTestId('plumora-mascot')).toBeNull()
    bo.unmount()

    getMeSpy.mockRestore()
    window.history.pushState({}, '', '/login')
  })

  it('AC-V11.9-UX-POLISH-08: portals drawers to document.body, shares Playbook SWR cache, and guards Step 1 exit on DepthProbePage', async () => {
    const onClose = vi.fn()
    setLearnerCached('learner:playbook:backend:net-internet', {
      domain_slug: 'backend',
      domain_title: 'Backend',
      node: {
        slug: 'net-internet',
        title: 'Internet & DNS Fundamentals',
        lesson_markdown: '## 1. Tổng quan\n\nNội dung cached.',
      },
    })
    const pbSpy = vi.spyOn(api, 'apiGetConceptPlaybook').mockReturnValue(new Promise(() => {}))

    const { unmount: unmountPb } = render(
      <div data-testid="nested-container">
        <PlaybookQuickDrawer
          isOpen
          onClose={onClose}
          domainSlug="backend"
          conceptSlug="net-internet"
        />
      </div>,
    )
    const nested = screen.getByTestId('nested-container')
    const drawer = screen.getByTestId('playbook-quick-drawer')
    expect(nested.contains(drawer)).toBe(false)
    expect(drawer.textContent).toContain('Internet & DNS Fundamentals')
    fireEvent.mouseDown(drawer)
    expect(onClose).toHaveBeenCalledTimes(1)
    unmountPb()

    const triggerBtn = document.createElement('button')
    document.body.appendChild(triggerBtn)
    triggerBtn.focus()
    const tutorClose = vi.fn()
    const { rerender: rerenderTutor, unmount: unmountTutor } = render(
      <div data-testid="nested-tutor">
        <AiTutorRubricDrawer
          isOpen
          onClose={tutorClose}
          conceptTitle="DNS"
          graderSource="llm_rubric"
          stepScore={0.8}
          tutorFeedback={null}
          updatedCompetency={null}
          onCompleteAndReturn={vi.fn()}
        />
      </div>,
    )
    const tutorDrawer = screen.getByTestId('scr14-ai-tutor-drawer')
    expect(screen.getByTestId('nested-tutor').contains(tutorDrawer)).toBe(false)
    expect(document.body.style.overflow).toBe('hidden')

    // Re-render with a fresh inline onClose while open must NOT reset focus return or unlock scroll
    const tutorClose2 = vi.fn()
    rerenderTutor(
      <div data-testid="nested-tutor">
        <AiTutorRubricDrawer
          isOpen
          onClose={tutorClose2}
          conceptTitle="DNS"
          graderSource="llm_rubric"
          stepScore={0.8}
          tutorFeedback={null}
          updatedCompetency={null}
          onCompleteAndReturn={vi.fn()}
        />
      </div>,
    )
    expect(document.body.style.overflow).toBe('hidden')
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(tutorClose2).toHaveBeenCalledTimes(1)
    fireEvent.mouseDown(tutorDrawer)
    expect(tutorClose2).toHaveBeenCalledTimes(2)
    unmountTutor()
    expect(document.body.style.overflow).toBe('')
    expect(document.activeElement).toBe(triggerBtn)
    triggerBtn.remove()

    const startSpy = vi.spyOn(api, 'apiStartAssessmentV2').mockResolvedValue({
      session_id: 'sess-1',
      domain_slug: 'backend',
      concept_slug: 'net-internet',
      session_mode: 'depth_probe',
      session_status: 'active',
      current_depth_tier: 1,
      highest_passed_tier: 0,
      has_code_challenge: true,
      step_item: {
        question_id: 'q-1',
        depth_tier: 1,
        task_type: 'mcq',
        prompt: 'Câu hỏi Tầng 1?',
        options: { A: 'Opt A', B: 'Opt B' },
        rubric_summary: null,
      },
    } as Awaited<ReturnType<typeof api.apiStartAssessmentV2>>)
    pbSpy.mockResolvedValue({
      domain_slug: 'backend',
      domain_title: 'Backend',
      node: {
        node_idx: 0,
        slug: 'net-internet',
        title: 'Internet & DNS',
        tier: 1,
        is_shared: true,
        prerequisites: [],
        lesson_markdown: '## 1. Tổng quan',
        depth_level_norm: 0.25,
        depth_label: 'Surface',
        confidence: 0.5,
        stability_s: 3,
        retention_ebbinghaus: 1,
        is_eligible: true,
        needs_review: false,
        code_practice_score: 0,
        has_code_challenge: true,
      },
    })
    const onOpenPlaybook = vi.fn()
    render(
      <DepthProbePage
        domainSlug="backend"
        conceptSlug="net-internet"
        sessionMode="depth_probe"
        onBackToRoadmap={vi.fn()}
        onOpenConceptPlaybook={onOpenPlaybook}
      />,
    )
    await waitFor(() => expect(screen.getByText('Câu hỏi Tầng 1?')).toBeInTheDocument())

    // Clicking "Xem nhanh Lý thuyết" opens quick drawer without exit modal
    fireEvent.click(screen.getByTestId('open-playbook-quick-drawer-btn'))
    expect(screen.getByTestId('playbook-quick-drawer')).toBeInTheDocument()
    expect(screen.queryByTestId('depth-probe-confirm-playbook-btn')).toBeNull()
    fireEvent.click(screen.getByLabelText('Đóng khung tra cứu lý thuyết'))

    // Clicking Step 1 ("Lý thuyết") on stepper opens safety confirm modal instead of quick drawer
    const stepper = screen.getByTestId('concept-journey-stepper')
    fireEvent.click(stepper.querySelector('button') as HTMLButtonElement)
    expect(screen.queryByTestId('playbook-quick-drawer')).toBeNull()
    const confirmBtn = await screen.findByTestId('depth-probe-confirm-playbook-btn')
    fireEvent.click(confirmBtn)
    expect(onOpenPlaybook).toHaveBeenCalledWith('net-internet')

    pbSpy.mockRestore()
    startSpy.mockRestore()
  })

  it('AC-V11.9-UX-POLISH-09: LearnerAppShell skips second fullscreen Plumi loader when App already bootstrapped F5', () => {
    const discSpy = vi.spyOn(api, 'apiGetDiscoveryStatus').mockReturnValue(new Promise(() => {}))
    const domSpy = vi.spyOn(api, 'apiGetDomains').mockReturnValue(new Promise(() => {}))
    const pathSpy = vi.spyOn(api, 'apiGetActiveLearningPath').mockReturnValue(new Promise(() => {}))
    const bpSpy = vi.spyOn(api, 'apiGetGoalBlueprints').mockReturnValue(new Promise(() => {}))
    const notifSpy = vi.spyOn(api, 'apiGetNotifications').mockResolvedValue({
      unread_count: 0,
      total: 0,
      notifications: [],
    })

    const { unmount } = render(
      <LearnerAppShell
        user={{ id: 'u-skip', username: 'skipper', display_name: 'Skip', role: 'learner', state_version: 1 }}
        activeView="domains"
        skipInitialLoader
        onNavigate={vi.fn()}
        onLogout={vi.fn().mockResolvedValue(undefined)}
      />,
    )
    expect(screen.queryByTestId('learner-portal-bootstrap-loading')).toBeNull()
    unmount()

    discSpy.mockRestore()
    domSpy.mockRestore()
    pathSpy.mockRestore()
    bpSpy.mockRestore()
    notifSpy.mockRestore()
  })

  it('AC-V11.9-UX-POLISH-10: PortalTransitionLoader inline delays Plumi reveal to avoid fast-load flash', () => {
    vi.useFakeTimers()
    try {
      render(<PortalTransitionLoader variant="inline" delayMs={180} message="Đang tải..." />)
      expect(screen.queryByTestId('plumora-mascot')).toBeNull()

      act(() => {
        vi.advanceTimersByTime(100)
      })
      expect(screen.queryByTestId('plumora-mascot')).toBeNull()

      act(() => {
        vi.advanceTimersByTime(80)
      })
      expect(screen.getByTestId('plumora-mascot')).toHaveAttribute('data-mood', 'loading')
    } finally {
      vi.useRealTimers()
    }
  })

  it('AC-V11.9-UX-POLISH-09b: App F5 keeps exact same single Plumi loader DOM node through apiGetMe and LearnerAppShell bootstrap', async () => {
    let resolveMe!: (u: { id: string; username: string; display_name: string; role: 'learner'; state_version: number } | null) => void
    let resolveDomains!: (d: { domains: [] }) => void
    const getMeSpy = vi.spyOn(api, 'apiGetMe').mockReturnValue(new Promise((r) => { resolveMe = r }))
    const domSpy = vi.spyOn(api, 'apiGetDomains').mockReturnValue(new Promise((r) => { resolveDomains = r }))
    const discSpy = vi.spyOn(api, 'apiGetDiscoveryStatus').mockResolvedValue({
      completed: true, skipped: false, should_prompt_discovery: false, profile: null,
    })
    const pathSpy = vi.spyOn(api, 'apiGetActiveLearningPath').mockResolvedValue({
      has_active_goal: false, active_path: null,
    })
    const bpSpy = vi.spyOn(api, 'apiGetGoalBlueprints').mockResolvedValue({ blueprints: [] })
    const notifSpy = vi.spyOn(api, 'apiGetNotifications').mockResolvedValue({
      unread_count: 0, total: 0, notifications: [],
    })

    window.history.pushState({}, '', '/domains')
    const { unmount } = render(<App />)

    const loaderEl = screen.getByTestId('auth-bootstrap-loader')
    expect(screen.getByTestId('plumora-mascot')).toHaveAttribute('data-mood', 'loading')

    // Resolve apiGetMe while apiGetDomains is still pending: MUST stay the exact same DOM node with zero second loader!
    await act(async () => {
      resolveMe({ id: 'u-single', username: 'single', display_name: 'Single', role: 'learner', state_version: 1 })
      await Promise.resolve()
    })
    expect(screen.getByTestId('auth-bootstrap-loader')).toBe(loaderEl)
    expect(screen.queryByTestId('learner-portal-bootstrap-loading')).toBeNull()
    expect(screen.queryByTestId('learner-inline-loading')).toBeNull()

    // Resolve apiGetDomains: overlay disappears cleanly and Hub renders
    await act(async () => {
      resolveDomains({ domains: [] })
      await Promise.resolve()
    })
    await waitFor(() => {
      expect(screen.queryByTestId('auth-bootstrap-loader')).toBeNull()
      expect(screen.getByTestId('scr09-multi-domain-hub')).toBeInTheDocument()
    })

    unmount()
    getMeSpy.mockRestore()
    domSpy.mockRestore()
    discSpy.mockRestore()
    pathSpy.mockRestore()
    bpSpy.mockRestore()
    notifSpy.mockRestore()
    window.history.pushState({}, '', '/login')
  })

  it('AC-V11.9-UX-POLISH-12: switches PlaybookQuickCheckPanel to optional self-review when depth >= 0.75', () => {
    const checks = [
      {
        id: 'q1',
        prompt: 'HTTP là giao thức gì?',
        options: { A: 'Stateless', B: 'Stateful' },
      },
      {
        id: 'q2',
        prompt: 'Mã 201 nghĩa là gì?',
        options: { A: 'Created', B: 'Not Found' },
      },
    ]

    const mastered = render(
      <PlaybookQuickCheckPanel
        microChecks={checks}
        selectedAnswers={{}}
        onSelectAnswer={vi.fn()}
        isPlaybookCompleted={false}
        placementCleared={true}
        depthLevelNorm={1.0}
        submitting={false}
        cooldownSeconds={0}
        errorFeedback={null}
        onSubmit={vi.fn()}
      />,
    )
    expect(screen.getByText('Tự ôn tập · 0/2')).toBeInTheDocument()
    expect(screen.queryByText('Đã chọn 0/2')).toBeNull()
    const masteredNotice = screen.getByTestId('mastered-quickcheck-notice')
    expect(masteredNotice.textContent).toContain('100%')
    expect(masteredNotice.textContent?.toLowerCase()).toContain('tự ôn tập')
    expect(screen.queryByTestId('placement-quickcheck-notice')).toBeNull()
    expect(screen.getByTestId('complete-playbook-btn').textContent).toContain('Chấm bài tự ôn tập')
    expect(screen.getByTestId('complete-playbook-btn').textContent).not.toContain(
      'Nộp kiểm tra nhanh & Hoàn thành Lý thuyết',
    )
    mastered.unmount()

    render(
      <PlaybookQuickCheckPanel
        microChecks={checks}
        selectedAnswers={{}}
        onSelectAnswer={vi.fn()}
        isPlaybookCompleted={false}
        placementCleared={true}
        depthLevelNorm={0.5}
        submitting={false}
        cooldownSeconds={0}
        errorFeedback={null}
        onSubmit={vi.fn()}
      />,
    )
    expect(screen.getByTestId('placement-quickcheck-notice')).toBeInTheDocument()
    expect(screen.queryByTestId('mastered-quickcheck-notice')).toBeNull()
    expect(screen.getByText('Đã chọn 0/2')).toBeInTheDocument()
  })

  it('AC-V11.9-UX-POLISH-13: hides Pilot invite input on login & register when require_pilot_invite_code is false', async () => {
    vi.spyOn(api, 'apiGetAuthProviders').mockResolvedValue({
      google_enabled: true,
      github_enabled: true,
      smtp_enabled: true,
      local_register_enabled: true,
      require_pilot_invite_code: false,
    })

    const loginView = render(
      <LearnerAuthPage
        authMode="login"
        setAuthMode={vi.fn()}
        usernameInput=""
        setUsernameInput={vi.fn()}
        displayNameInput=""
        setDisplayNameInput={vi.fn()}
        passwordInput=""
        setPasswordInput={vi.fn()}
        authError={null}
        isLoading={false}
        onSubmit={vi.fn()}
      />,
    )
    await screen.findByTestId('oauth-google-btn')
    expect(screen.queryByTestId('input-pilot-code')).toBeNull()
    loginView.unmount()

    const regView = render(
      <LearnerAuthPage
        authMode="register"
        setAuthMode={vi.fn()}
        usernameInput=""
        setUsernameInput={vi.fn()}
        displayNameInput=""
        setDisplayNameInput={vi.fn()}
        passwordInput=""
        setPasswordInput={vi.fn()}
        authError={null}
        isLoading={false}
        onSubmit={vi.fn()}
      />,
    )
    await screen.findByTestId('oauth-google-btn')
    expect(screen.queryByTestId('input-pilot-code')).toBeNull()
    regView.unmount()

    vi.spyOn(api, 'apiGetAuthProviders').mockResolvedValue({
      google_enabled: true,
      github_enabled: false,
      smtp_enabled: true,
      local_register_enabled: true,
      require_pilot_invite_code: true,
    })
    render(
      <LearnerAuthPage
        authMode="register"
        setAuthMode={vi.fn()}
        usernameInput=""
        setUsernameInput={vi.fn()}
        displayNameInput=""
        setDisplayNameInput={vi.fn()}
        passwordInput=""
        setPasswordInput={vi.fn()}
        authError={null}
        isLoading={false}
        onSubmit={vi.fn()}
      />,
    )
    expect(await screen.findByTestId('input-pilot-code')).toBeInTheDocument()
  })

  it('AC-V11.9-UX-POLISH-14: implements clean Learn-native motion without stacking, dim-flash, or fake hover bounce', async () => {
    const fsMod = 'node:fs'
    const { readFileSync } = (await import(/* @vite-ignore */ fsMod)) as {
      readFileSync: (p: string, enc: 'utf-8') => string
    }
    const css = readFileSync('src/index.css', 'utf-8')
    const keyframes = [
      'plViewEnter',
      'plTabPanelEnter',
      'plStepEnter',
      'plProgressFill',
      'plRingDraw',
      'plBackdropEnter',
      'plDrawerEnter',
      'plModalEnter',
    ]
    for (const kf of keyframes) {
      expect(css).toContain(`@keyframes ${kf}`)
    }
    for (const kf of ['plViewEnter', 'plTabPanelEnter', 'plStepEnter', 'plDrawerEnter', 'plModalEnter']) {
      const m = css.match(new RegExp(`@keyframes ${kf}\\s*\\{[\\s\\S]*?\\n\\}`))
      expect(m?.[0]).toContain('opacity: 0;')
      expect(m?.[0]).not.toMatch(/opacity:\s*0\.(35|4|45|5|65)/)
    }
    expect(css).not.toContain('plCardCascade')
    expect(css).not.toContain('.pl-stagger-grid')
    expect(css).toMatch(/\.pl-view-enter\s*\{[^}]*backwards/)
    expect(css).toMatch(/\.pl-tab-panel-enter\s*\{[^}]*backwards/)
    expect(css).toMatch(/\.pl-step-enter\s*\{[^}]*backwards/)
    expect(css).toMatch(/\.pl-progress-fill\s*\{[^}]*backwards/)
    expect(css).toMatch(/\.pl-ring-draw\s*\{[^}]*backwards/)
    expect(css).toMatch(/\.pl-drawer-enter\s*\{[^}]*backwards/)
    expect(css).toMatch(/\.pl-modal-enter\s*\{[^}]*backwards/)

    const reducedBlock = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'))
    for (const cls of [
      '.pl-view-enter',
      '.pl-tab-panel-enter',
      '.pl-step-enter',
      '.pl-progress-fill',
      '.pl-ring-draw',
      '.pl-backdrop-enter',
      '.pl-drawer-enter',
      '.pl-modal-enter',
      '.pl-card-hover',
      '.pl-row-hover',
      '.pl-press',
    ]) {
      expect(reducedBlock).toContain(cls)
    }

    const kpi = render(
      <HubBentoKpiStrip
        totalProficient={2}
        totalNodes={6}
        sharedMappings={0}
        needsReview={0}
        avgRetention={0.9}
      />,
    )
    kpi.container.querySelectorAll('article').forEach((card) => {
      expect(card.className).not.toContain('pl-card-hover')
    })
    kpi.unmount()

    const row = render(
      <MultiDomainKgNodeCard
        node={{
          node_idx: 0,
          slug: 'http-basics',
          title: 'HTTP Basics',
          tier: 1,
          is_shared: true,
          sdlc_cluster: 'backend',
          prerequisites: [],
          prerequisite_titles: [],
          lesson_markdown: '',
          diagram_dsl_json: null,
          depth_level_norm: 1.0,
          effective_mastery: 1.0,
          fail_streak: 0,
          depth_label: 'Mastery',
          confidence: 0.95,
          stability_s: 5,
          retention_ebbinghaus: 0.98,
          is_eligible: true,
          needs_review: false,
          code_practice_score: 1.0,
          has_code_challenge: true,
          playbook_completed: true,
          last_practiced_at: null,
        }}
        onStartDepthProbe={vi.fn()}
        onStartCodeSandbox={vi.fn()}
        onStartReview={vi.fn()}
      />,
    )
    const rowEl = screen.getByTestId('kg-node-http-basics')
    expect(rowEl.className).not.toContain('pl-card-hover')
    expect(rowEl.className).toContain('pl-row-hover')
    row.unmount()

    const pbBar = render(<ProgressBar ratio={0.5} ariaLabel="Tiến độ" />)
    expect(pbBar.container.innerHTML).toContain('pl-progress-fill')
    pbBar.unmount()

    const pbSpy = vi.spyOn(api, 'apiGetConceptPlaybook').mockReturnValue(new Promise(() => {}))
    const fitSpy = vi.spyOn(api, 'apiGetFitAdvisor').mockReturnValue(new Promise(() => {}))

    const pb = render(
      <PlaybookQuickDrawer isOpen onClose={vi.fn()} domainSlug="backend" conceptSlug="net-internet" />,
    )
    const pbOverlay = screen.getByTestId('playbook-quick-drawer')
    expect(pbOverlay.className).toContain('pl-backdrop-enter')
    expect(pbOverlay.firstElementChild?.className).toContain('pl-drawer-enter')
    pb.unmount()

    const tutor = render(
      <AiTutorRubricDrawer
        isOpen
        onClose={vi.fn()}
        conceptTitle="DNS"
        graderSource="llm_rubric"
        stepScore={0.8}
        tutorFeedback={null}
        updatedCompetency={null}
        onCompleteAndReturn={vi.fn()}
      />,
    )
    const tutorOverlay = screen.getByTestId('scr14-ai-tutor-drawer')
    expect(tutorOverlay.className).toContain('pl-backdrop-enter')
    expect(tutorOverlay.firstElementChild?.className).toContain('pl-drawer-enter')
    tutor.unmount()

    const safety = render(
      <SafetyConfirmModal
        isOpen
        title="Xác nhận"
        description="Mô tả"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    )
    const safetyDialog = screen.getByRole('dialog')
    expect(safetyDialog.className).toContain('pl-backdrop-enter')
    expect(safetyDialog.firstElementChild?.className).toContain('pl-modal-enter')
    safety.unmount()

    const goal = render(
      <GoalChangeModal
        open
        blueprints={[
          {
            slug: 'backend-microservices',
            title: 'Backend',
            primary_domain_slug: 'backend',
            path_mode: 'focused_domain',
            description: 'Mô tả',
            target_role: 'Backend Dev',
            goal_nodes: ['net-internet'],
            default_weekly_minutes: 180,
          },
        ]}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    )
    const goalDialog = screen.getByTestId('goal-change-modal')
    expect(goalDialog.className).toContain('pl-backdrop-enter')
    expect(goalDialog.firstElementChild?.className).toContain('pl-modal-enter')
    goal.unmount()

    pbSpy.mockRestore()
    fitSpy.mockRestore()
  })
})
