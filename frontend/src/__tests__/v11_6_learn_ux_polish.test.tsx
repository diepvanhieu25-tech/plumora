import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ActiveMissionHero } from '../components/learner/ActiveMissionHero'
import { AdaptivePlacementCtaBanner } from '../components/learner/AdaptivePlacementCtaBanner'
import { DomainHubCard } from '../components/learner/DomainHubCard'
import { DomainMasteryCelebrationCard } from '../components/learner/DomainMasteryCelebrationCard'
import { HubBentoKpiStrip } from '../components/learner/HubBentoKpiStrip'
import { LearnerFloatingRail } from '../components/learner/LearnerFloatingRail'
import { LearnerTopHeader } from '../components/learner/LearnerTopHeader'
import { MultiDomainKgNodeCard } from '../components/learner/MultiDomainKgNodeCard'
import { PlumiCompanionDock } from '../components/learner/PlumiCompanionDock'
import { TopicCompletionCard } from '../components/learner/TopicCompletionCard'
import { DepthProbeSummaryCard } from '../components/assessment/DepthProbeSummaryCard'
import { LabOutcomeView } from '../components/assessment/LabOutcomeView'
import { AdaptivePlacementPage } from '../pages/learner/AdaptivePlacementPage'
import { CodeSandboxPage } from '../pages/learner/CodeSandboxPage'
import { DepthProbePage } from '../pages/learner/DepthProbePage'
import { LessonPlaybookPage } from '../pages/learner/LessonPlaybookPage'
import { MultiDomainRoadmapPage } from '../pages/learner/MultiDomainRoadmapPage'
import type {
  DomainListItem,
  DomainRoadmapNode,
  LearnerUser,
  UserLearningPathResponse,
  V2RecommendationResponse,
} from '../types'

const TEST_USER: LearnerUser = {
  id: 'u-v116',
  username: 'linhse',
  email: 'linh@example.com',
  display_name: 'Trần Ngọc Linh',
  role: 'learner',
  email_verified: true,
  state_version: 1,
}

const UNPLACED_DOMAIN: DomainListItem = {
  slug: 'backend',
  title: 'Backend Engineering',
  description: 'Thiết kế API, cơ sở dữ liệu SQL và bộ nhớ đệm Redis.',
  total_nodes: 12,
  shared_nodes_count: 6,
  graph_version: 1,
  user_summary: {
    surface_count: 0,
    applied_count: 0,
    deep_count: 0,
    mastery_count: 0,
    needs_review_count: 0,
    placement_completed: false,
  },
}

const ACTIVE_PATH: UserLearningPathResponse = {
  domain_slug: 'backend',
  goal_blueprint_slug: 'backend-core',
  path_mode: 'focused_domain',
  goal_type: 'target_concept',
  target_concept_slugs: ['be-caching'],
  goal_subgraph_slugs: ['net-internet', 'be-sql'],
  weekly_minutes: 240,
  active_graph_version: 1,
  status: 'active',
  goal_nodes_total: 12,
  goal_nodes_mastered: 0,
  goal_nodes_deep_or_more: 0,
  progress_pct: 0,
}

const SAMPLE_REC: V2RecommendationResponse = {
  domain_slug: 'backend',
  status: 'active',
  recommended_action: {
    concept_slug: 'net-internet',
    title: 'Internet & DNS',
    tier: 1,
    learning_mode: 'Learn_New',
    target_domain_slug: 'backend',
    reason_vi: 'Bắt đầu từ nền tảng mạng cơ bản.',
  },
  planned_next_steps: [],
  decision_factors: [],
  policy_source: 'gnn_ppo_v6_1',
  state_source: 'redis',
  guardrail_applied: false,
  retention_alert: false,
  checkpoint_sha256: 'sha256-test',
}

const LOCKED_NODE: DomainRoadmapNode = {
  node_idx: 2,
  slug: 'be-sql',
  title: 'SQL cơ bản',
  tier: 2,
  is_shared: false,
  prerequisites: ['net-internet'],
  prerequisite_titles: [{ slug: 'net-internet', title: 'Internet & DNS' }],
  lesson_markdown: '## 1. SQL cơ bản',
  depth_level_norm: 0,
  depth_label: 'Chưa học',
  confidence: 0,
  stability_s: 1,
  retention_ebbinghaus: 1,
  is_eligible: false,
  needs_review: false,
  code_practice_score: 0,
  has_code_challenge: true,
  playbook_completed: false,
}

const ROOT_NODE: DomainRoadmapNode = {
  ...LOCKED_NODE,
  node_idx: 1,
  slug: 'net-internet',
  title: 'Internet & DNS',
  tier: 1,
  is_shared: true,
  prerequisites: [],
  prerequisite_titles: [],
  is_eligible: true,
  playbook_completed: false,
}

function stubFetchForRoadmapAndFocus(onSkip?: (url: string) => void) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.includes('/placement/skip') && init?.method === 'POST') {
        onSkip?.(url)
        return new Response(
          JSON.stringify({ domain_slug: 'backend', status: 'skipped', placement_completed: true }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (url.includes('/learning-paths/active')) {
        return new Response(
          JSON.stringify({ has_active_goal: true, active_path: ACTIVE_PATH }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (url.includes('/learning-paths')) {
        return new Response(JSON.stringify(ACTIVE_PATH), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }
      if (url.includes('/goal-blueprints')) {
        return new Response(JSON.stringify({ blueprints: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }
      if (url.includes('/roadmap')) {
        return new Response(
          JSON.stringify({
            domain_slug: 'backend',
            domain_title: 'Backend Engineering',
            graph_version: 1,
            nodes: [ROOT_NODE, LOCKED_NODE],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (url.includes('/recommendations')) {
        return new Response(JSON.stringify(SAMPLE_REC), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }
      if (url.includes('/domains') && !url.includes('/concepts/')) {
        return new Response(
          JSON.stringify({
            domains: [UNPLACED_DOMAIN],
            unique_concepts_total: 12,
            unique_proficient_total: 0,
            unique_needs_review_total: 0,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (url.includes('/playbook')) {
        return new Response(
          JSON.stringify({ domain_slug: 'backend', domain_title: 'Backend Engineering', node: ROOT_NODE }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (url.includes('/code-challenge')) {
        return new Response(
          JSON.stringify({
            challenge_id: 'ch-1',
            concept_slug: 'net-internet',
            title: 'DNS Lab',
            prompt: 'Sửa hàm DNS',
            buggy_starter_code: 'def f(): pass',
            public_test_cases: [],
            timeout_ms: 1000,
            memory_limit_mb: 128,
            language: 'python',
            lab_type: 'code_fix',
            is_locked: false,
            already_passed: false,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (url.includes('/assessments/start')) {
        return new Response(
          JSON.stringify({
            detail: { error_code: 'PLAYBOOK_NOT_COMPLETED', message: 'Cần hoàn thành Playbook trước.' },
          }),
          { status: 409, headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (url.includes('/placement/start')) {
        return new Response(
          JSON.stringify({
            session_id: 'p-1',
            domain_slug: 'backend',
            max_questions: 6,
            current_question: null,
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        )
      }
      return new Response(JSON.stringify({}), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }),
  )
}

afterEach(() => {
  cleanup()
  sessionStorage.clear()
  vi.unstubAllGlobals()
})

describe('Plumora v11.6 Learn UI/UX polish (D-79 / AC-V11.6-01..09)', () => {
  it('Item 1: HubBentoKpiStrip does not render duplicate change-active-goal-btn', () => {
    render(
      <HubBentoKpiStrip
        totalProficient={0}
        totalNodes={33}
        avgRetention={null}
        needsReview={0}
        sharedMappings={6}
      />,
    )
    expect(screen.queryByTestId('change-active-goal-btn')).toBeNull()
  })

  it('Item 1.1: ActiveMissionHero uses high-contrast progress ring and concise CTA count', () => {
    stubFetchForRoadmapAndFocus()
    const { rerender } = render(
      <ActiveMissionHero
        domains={[UNPLACED_DOMAIN]}
        totalProficient={0}
        totalNodes={12}
        needsReview={0}
        activePath={ACTIVE_PATH}
        initialRec={SAMPLE_REC}
        discoveryCompleted={true}
        onSelectDomainRoadmap={() => {}}
        onStartPlacement={() => {}}
      />,
    )
    const hero = screen.getByTestId('active-mission-hero')
    expect(hero.innerHTML).not.toContain('var(--color-brand-deep)')
    expect(hero.innerHTML).not.toContain('var(--color-brand-border)')
    expect(screen.getByTestId('hero-start-placement-btn')).toBeInTheDocument()
    expect(screen.getByTestId('hero-skip-placement-start-btn')).toBeInTheDocument()
    expect(screen.queryByTestId('hero-open-roadmap-btn')).toBeNull()

    rerender(
      <ActiveMissionHero
        domains={[
          {
            ...UNPLACED_DOMAIN,
            user_summary: { ...UNPLACED_DOMAIN.user_summary, placement_completed: true },
          },
        ]}
        totalProficient={0}
        totalNodes={12}
        needsReview={0}
        activePath={ACTIVE_PATH}
        initialRec={SAMPLE_REC}
        discoveryCompleted={true}
        onSelectDomainRoadmap={() => {}}
      />,
    )
    expect(screen.getByTestId('hero-primary-next-btn')).toBeInTheDocument()
    const openMapLink = screen.getByTestId('hero-open-roadmap-btn')
    expect(openMapLink.className).not.toContain('w-full')
  })

  it('Item 1.2: DomainHubCard positions code & progress tags flush to top corners, distinguishes active card via bg-brand-deep without border-2, and centers Two-Pod Rail', () => {
    const { rerender } = render(
      <DomainHubCard
        domain={UNPLACED_DOMAIN}
        layout="vertical"
        isActiveGoal={true}
        onSelectDomainRoadmap={() => {}}
      />,
    )
    const vertCard = screen.getByTestId('domain-card-backend')
    expect(vertCard.className).not.toContain('border-2 border-brand')
    expect(screen.getByTestId('domain-info-panel-backend').className).toContain('bg-brand-deep')
    const codeArc = screen.getByTestId('domain-corner-arc-backend')
    const progressArc = screen.getByTestId('domain-progress-arc-backend')
    expect(codeArc.className).toContain('top-0 left-0')
    expect(codeArc.className).toContain('rounded-br-[22px]')
    expect(codeArc.className).toContain('text-[13px]')
    expect(progressArc.className).toContain('top-0 right-0')
    expect(progressArc.className).toContain('rounded-bl-[22px]')
    expect(progressArc.className).toContain('text-xs')

    rerender(
      <DomainHubCard
        domain={UNPLACED_DOMAIN}
        layout="vertical"
        isActiveGoal={false}
        onSelectDomainRoadmap={() => {}}
      />,
    )
    expect(screen.getByTestId('domain-info-panel-backend').className).toContain('bg-surface-container-low')

    render(
      <LearnerFloatingRail
        activeView="domains"
        hasActiveGoal={true}
        needsReviewTotal={0}
        discoveryCompleted={true}
        showGoalSwitch={true}
        onNavigateHub={() => {}}
        onNavigateRoadmap={() => {}}
        onNavigateDiscovery={() => {}}
        onOpenGoalSwitch={() => {}}
        onLogout={vi.fn().mockResolvedValue(undefined)}
      />,
    )
    const rail = screen.getByTestId('learner-floating-rail')
    expect(rail.className).toContain('top-16')
    expect(rail.className).toContain('justify-center')
    expect(rail.className).toContain('h-[calc(100dvh-64px)]')
    expect(rail.className).toContain('gap-4')
    expect(rail.innerHTML).toContain('py-4 px-2 flex flex-col items-center gap-4')
    expect(rail.innerHTML).toContain('gap-3')
    expect(rail.innerHTML).toContain('group-has-[[data-peek-open=true]]/rail:!opacity-0')
    expect(rail.innerHTML).not.toContain('min-h-[min(560px')
    const logoutPod = screen.getByTestId('rail-logout-pod')
    expect(logoutPod.querySelector('[data-testid="logout-btn"]')).not.toBeNull()
    expect(logoutPod.querySelector('[data-testid="rail-tooltip-logout"]')).not.toBeNull()
  })

  it('Item 2: skipping placement calls POST /placement/skip and dismisses prompt in Hero & Banner', async () => {
    const skippedUrls: string[] = []
    stubFetchForRoadmapAndFocus((url) => skippedUrls.push(url))
    const onMutated = vi.fn()

    render(
      <ActiveMissionHero
        domains={[UNPLACED_DOMAIN]}
        totalProficient={0}
        totalNodes={12}
        needsReview={0}
        activePath={ACTIVE_PATH}
        initialRec={SAMPLE_REC}
        discoveryCompleted={true}
        onSelectDomainRoadmap={() => {}}
        onStartPlacement={() => {}}
        onProgressMutated={onMutated}
      />,
    )

    fireEvent.click(screen.getByTestId('hero-skip-placement-start-btn'))
    await waitFor(() => {
      expect(skippedUrls.some((u) => u.includes('/api/v2/domains/backend/placement/skip'))).toBe(true)
      expect(screen.getByTestId('hero-stage-active')).toBeInTheDocument()
    })
    expect(onMutated).toHaveBeenCalled()

    const onSkipBanner = vi.fn()
    render(
      <AdaptivePlacementCtaBanner
        domainTitle="Backend Engineering"
        onStartPlacement={() => {}}
        onSkipPlacement={onSkipBanner}
      />,
    )
    fireEvent.click(screen.getByTestId('roadmap-skip-placement-btn'))
    expect(onSkipBanner).toHaveBeenCalledTimes(1)

    // Verify error toast surfaced when /placement/skip fails (Gate 3 P2-2)
    cleanup()
    const onNotifyErr = vi.fn()
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ detail: 'boom' }), { status: 500 })),
    )
    render(
      <ActiveMissionHero
        domains={[UNPLACED_DOMAIN]}
        totalProficient={0}
        totalNodes={12}
        needsReview={0}
        activePath={ACTIVE_PATH}
        initialRec={SAMPLE_REC}
        discoveryCompleted={true}
        onSelectDomainRoadmap={() => {}}
        onStartPlacement={() => {}}
        onNotify={onNotifyErr}
      />,
    )
    fireEvent.click(screen.getByTestId('hero-skip-placement-start-btn'))
    await waitFor(() => {
      expect(onNotifyErr).toHaveBeenCalledWith(expect.stringContaining('Không thể lưu'), 'error')
    })
  })

  it('Item 3 & Item 7: Roadmap omits customize button, notifies on prerequisite click, and highlights target card', async () => {
    stubFetchForRoadmapAndFocus()
    const onNotify = vi.fn()

    render(
      <MultiDomainRoadmapPage
        domainSlug="backend"
        onBackToHub={() => {}}
        onOpenPlaybook={() => {}}
        onStartDepthProbe={() => {}}
        onStartCodeSandbox={() => {}}
        onStartReview={() => {}}
        onNotify={onNotify}
      />,
    )

    expect(await screen.findByTestId('kg-node-be-sql')).toBeInTheDocument()
    expect(screen.queryByTestId('toggle-goal-replan-btn')).toBeNull()
    expect(screen.queryByTestId('path-replan-diff-card')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Xem bài tiên quyết' }))
    expect(onNotify).toHaveBeenCalledWith(expect.stringContaining('Internet & DNS'), 'warning')
    expect(await screen.findByTestId('prereq-focus-pill')).toBeInTheDocument()
  })

  it('Item 4: 3-tier Completion Cards avoid raw slug leakage and nested duplicate headers', () => {
    const { rerender } = render(
      <TopicCompletionCard
        conceptTitle="Internet & DNS"
        masteryNorm={1}
        stabilityDays={6.5}
        unlockedConcepts={[{ slug: 'net-http', title: 'Giao thức HTTP' }]}
        onBackToRoadmap={() => {}}
      />,
    )
    const card = screen.getByTestId('topic-completion-card')
    expect(card.textContent).toContain('Giao thức HTTP')
    expect(card.textContent).not.toContain('net-http')

    rerender(
      <LabOutcomeView
        conceptTitle="Internet & DNS"
        attemptId="att-1"
        competency={{
          depth_level_norm: 1,
          depth_label: 'Làm chủ',
          confidence: 0.9,
          stability_s: 7,
          retention_ebbinghaus: 1,
          highest_verified_tier: 5,
        }}
        unlockedConcepts={[{ slug: 'net-http', title: 'Giao thức HTTP' }]}
        onBackToWorkspace={() => {}}
        onBackToRoadmap={() => {}}
      />,
    )
    const outcome = screen.getByTestId('lab-outcome-view')
    expect(outcome.textContent?.match(/Internet & DNS/g)?.length ?? 0).toBe(1)
    const labBackBtn = screen.getByTestId('back-to-lab-workspace-btn')
    expect(labBackBtn).toHaveAttribute('aria-label', 'Xem lại bài làm & Console')
    expect(labBackBtn).toHaveAttribute('title', 'Xem lại bài làm & Console')
    expect(labBackBtn.textContent?.trim()).toBe('Xem lại bài làm')

    rerender(
      <DepthProbeSummaryCard
        domainSlug="backend"
        conceptSlug="net-internet"
        conceptTitle="Internet & DNS"
        sessionStatus="completed"
        isSpacedReview={false}
        alreadyCompletedMode={false}
        hasCodeChallenge={false}
        lastScore={1}
        lastAttemptId="att-2"
        tutorFeedback={null}
        updatedComp={{
          depth_level_norm: 1,
          depth_label: 'Làm chủ',
          confidence: 0.9,
          stability_s: 8,
          retention_ebbinghaus: 1,
          highest_verified_tier: 5,
        }}
        conceptCompletedNow={true}
        unlockedConcepts={[{ slug: 'net-http', title: 'Giao thức HTTP' }]}
        onOpenTutorDrawer={() => {}}
        onRestartPractice={() => {}}
        onBackToRoadmap={() => {}}
      />,
    )
    const summary = screen.getByTestId('assessment-session-summary')
    expect(summary.textContent?.match(/Ebbinghaus|Chu kỳ nhớ/g)?.length ?? 0).toBeLessThanOrEqual(2)
    expect(summary.textContent).not.toContain('net-http')

    rerender(
      <DomainMasteryCelebrationCard
        domainTitle="Backend Engineering"
        totalNodes={12}
        masteredCount={12}
        avgRetentionPct={92}
        onChooseNextGoal={() => {}}
        onFreePractice={() => {}}
      />,
    )
    const celebration = screen.getByTestId('domain-mastery-celebration')
    expect(celebration.querySelectorAll('button').length).toBeLessThanOrEqual(2)
    expect(celebration.textContent).toContain('92%')
  })

  it('Item 5: LearnerTopHeader hides logout button in Focus Mode and keeps it on Mobile Overview', () => {
    const { rerender } = render(
      <LearnerTopHeader
        user={TEST_USER}
        isFocusView={true}
        showRailOnDesktop={false}
        focusContextLabel="Lý thuyết Playbook · Backend Engineering"
        needsReviewTotal={0}
        totalLearned={1}
        progressVersion={0}
        onNavigate={() => {}}
        onLogout={vi.fn().mockResolvedValue(undefined)}
      />,
    )
    expect(screen.queryByTestId('logout-btn')).toBeNull()

    rerender(
      <LearnerTopHeader
        user={TEST_USER}
        isFocusView={false}
        showRailOnDesktop={false}
        needsReviewTotal={0}
        totalLearned={1}
        progressVersion={0}
        onNavigate={() => {}}
        onLogout={vi.fn().mockResolvedValue(undefined)}
      />,
    )
    expect(screen.getByTestId('logout-btn')).toBeInTheDocument()
  })

  it('Item 6: Focus page back buttons show concise "Quay lại" label', async () => {
    stubFetchForRoadmapAndFocus()
    const { unmount: u1 } = render(
      <LessonPlaybookPage
        domainSlug="backend"
        conceptSlug="net-internet"
        initialNode={ROOT_NODE}
        onBackToRoadmap={() => {}}
        onStartDepthProbe={() => {}}
        onStartCodeSandbox={() => {}}
      />,
    )
    expect(screen.getByRole('button', { name: /Quay lại lộ trình/i }).textContent?.trim()).toBe('Quay lại')
    u1()

    const { unmount: u2 } = render(
      <DepthProbePage
        domainSlug="backend"
        conceptSlug="net-internet"
        sessionMode="depth_probe"
        onBackToRoadmap={() => {}}
      />,
    )
    expect(await screen.findByRole('button', { name: /Quay lại lộ trình/i })).toHaveTextContent(/^Quay lại$/)
    u2()

    const { unmount: u3 } = render(
      <CodeSandboxPage
        domainSlug="backend"
        conceptSlug="net-internet"
        onBackToRoadmap={() => {}}
      />,
    )
    expect(await screen.findByRole('button', { name: /Quay lại lộ trình/i })).toHaveTextContent(/^Quay lại$/)
    u3()

    render(<AdaptivePlacementPage domainSlug="backend" onFinished={() => {}} onBack={() => {}} />)
    expect(await screen.findByRole('button', { name: /Quay lại Trung tâm/i })).toHaveTextContent(/^Quay lại$/)
  })

  it('Item 7 (unit): locked MultiDomainKgNodeCard invokes onFocusPrerequisite with title metadata', () => {
    const onFocus = vi.fn()
    render(
      <MultiDomainKgNodeCard
        node={LOCKED_NODE}
        isFocused={false}
        onStartDepthProbe={() => {}}
        onStartCodeSandbox={() => {}}
        onStartReview={() => {}}
        onFocusPrerequisite={onFocus}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Xem bài tiên quyết' }))
    expect(onFocus).toHaveBeenCalledWith('net-internet', 'SQL cơ bản', ['Internet & DNS'])
  })

  it('Plumi suggestion beacon, dot & auto-peek bubble show on unread nudge, clear on open/close, and stay hidden in Focus Mode', () => {
    stubFetchForRoadmapAndFocus()
    render(
      <PlumiCompanionDock
        activeView="domains"
        domainSlug="backend"
        conceptSlug="net-internet"
        recDomainSlug="backend"
        activePath={ACTIVE_PATH}
        discoveryCompleted={true}
        placementCompleted={true}
        learnedCount={1}
        needsReviewCount={0}
        initialRec={SAMPLE_REC}
        progressVersion={0}
        placement="rail"
        onNavigateNextStep={() => {}}
        onOpenRoadmap={() => {}}
        onOpenHub={() => {}}
        onStartDiscovery={() => {}}
        onProgressMutated={() => {}}
      />,
    )

    expect(screen.getByTestId('plumi-companion-dock')).toHaveAttribute('data-peek-open', 'true')
    expect(screen.getByTestId('plumi-suggestion-beacon')).toBeInTheDocument()
    expect(screen.getByTestId('plumi-suggestion-dot')).toBeInTheDocument()
    expect(screen.queryByTestId('plumi-status-dot')).toBeNull()
    expect(screen.getByTestId('plumi-peek-bubble')).toHaveTextContent('Internet & DNS')
    expect(screen.getByTestId('plumi-dock-toggle-btn').className).not.toContain('overflow-hidden')

    fireEvent.click(screen.getByTestId('plumi-peek-open-btn'))
    expect(screen.getByTestId('plumi-companion-popover')).toBeInTheDocument()
    expect(screen.queryByTestId('plumi-peek-bubble')).toBeNull()
    expect(screen.queryByTestId('plumi-suggestion-beacon')).toBeNull()
    expect(screen.queryByTestId('plumi-suggestion-dot')).toBeNull()

    fireEvent.click(screen.getByTestId('plumi-popover-close-btn'))
    expect(screen.queryByTestId('plumi-peek-bubble')).toBeNull()
    expect(screen.queryByTestId('plumi-suggestion-dot')).toBeNull()

    // Dismissing with close button clears unread state for a new suggestion key
    cleanup()
    sessionStorage.clear()
    const sqlRec: V2RecommendationResponse = {
      ...SAMPLE_REC,
      recommended_action: { ...SAMPLE_REC.recommended_action!, concept_slug: 'be-sql', title: 'SQL cơ bản' },
    }
    render(
      <PlumiCompanionDock
        activeView="domains"
        domainSlug="backend"
        conceptSlug="be-sql"
        recDomainSlug="backend"
        activePath={ACTIVE_PATH}
        discoveryCompleted={true}
        placementCompleted={true}
        learnedCount={1}
        needsReviewCount={0}
        initialRec={sqlRec}
        progressVersion={0}
        placement="rail"
        onNavigateNextStep={() => {}}
        onOpenRoadmap={() => {}}
        onOpenHub={() => {}}
        onStartDiscovery={() => {}}
        onProgressMutated={() => {}}
      />,
    )
    expect(screen.getByTestId('plumi-peek-bubble')).toHaveTextContent('SQL cơ bản')
    fireEvent.click(screen.getByTestId('plumi-peek-close-btn'))
    expect(screen.queryByTestId('plumi-peek-bubble')).toBeNull()
    expect(screen.queryByTestId('plumi-suggestion-beacon')).toBeNull()

    // Focus mode keeps Plumi silent with zero peek bubble or beacon
    cleanup()
    sessionStorage.clear()
    render(
      <PlumiCompanionDock
        activeView="playbook"
        domainSlug="backend"
        conceptSlug="net-internet"
        recDomainSlug="backend"
        activePath={ACTIVE_PATH}
        discoveryCompleted={true}
        placementCompleted={true}
        learnedCount={1}
        needsReviewCount={0}
        initialRec={SAMPLE_REC}
        progressVersion={0}
        placement="topbar"
        onNavigateNextStep={() => {}}
        onOpenRoadmap={() => {}}
        onOpenHub={() => {}}
        onStartDiscovery={() => {}}
        onProgressMutated={() => {}}
      />,
    )
    expect(screen.queryByTestId('plumi-peek-bubble')).toBeNull()
    expect(screen.queryByTestId('plumi-suggestion-beacon')).toBeNull()
  })

  it('PlaybookTocCard tracks reading progress & ScrollSpy states inside LessonPlaybookPage with zero top 2px bar', () => {
    stubFetchForRoadmapAndFocus()
    const multiSectionNode: DomainRoadmapNode = {
      ...ROOT_NODE,
      lesson_markdown: [
        '## 1. Tổng quan mạng',
        'Nội dung phần 1.',
        '## 2. Giao thức TCP',
        'Nội dung phần 2.',
        '## 3. Bảo mật TLS',
        'Nội dung phần 3.',
      ].join('\n\n'),
    }

    const { container } = render(
      <LessonPlaybookPage
        domainSlug="backend"
        conceptSlug="net-internet"
        initialNode={multiSectionNode}
        onBackToRoadmap={() => {}}
        onStartDepthProbe={() => {}}
        onStartCodeSandbox={() => {}}
      />,
    )

    expect(container.querySelector('.h-\\[2px\\]')).toBeNull()
    const progressBar = screen.getByTestId('playbook-toc-progress-bar')
    expect(progressBar).toHaveAttribute('aria-valuenow', '0')
    expect(screen.getByTestId('playbook-toc-progress-label')).toHaveTextContent('1/3 phần · 0%')
    expect(screen.getByTestId('playbook-toc-item-1')).toHaveAttribute('data-state', 'active')
    expect(screen.getByTestId('playbook-toc-item-2')).toHaveAttribute('data-state', 'upcoming')

    Object.defineProperty(document.documentElement, 'scrollHeight', { configurable: true, value: 2000 })
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 1000 })
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 500 })

    const sec1 = document.getElementById('playbook-sec-1')!
    const sec2 = document.getElementById('playbook-sec-2')!
    const sec3 = document.getElementById('playbook-sec-3')!
    vi.spyOn(sec1, 'getBoundingClientRect').mockReturnValue({ top: -200 } as DOMRect)
    vi.spyOn(sec2, 'getBoundingClientRect').mockReturnValue({ top: 80 } as DOMRect)
    vi.spyOn(sec3, 'getBoundingClientRect').mockReturnValue({ top: 600 } as DOMRect)

    fireEvent.scroll(window)
    expect(screen.getByTestId('playbook-toc-progress-bar')).toHaveAttribute('aria-valuenow', '50')
    expect(screen.getByTestId('playbook-toc-progress-label')).toHaveTextContent('2/3 phần · 50%')
    expect(screen.getByTestId('playbook-toc-item-1')).toHaveAttribute('data-state', 'passed')
    expect(screen.getByTestId('playbook-toc-item-2')).toHaveAttribute('data-state', 'active')
    expect(screen.getByTestId('playbook-toc-item-3')).toHaveAttribute('data-state', 'upcoming')
  })
})
