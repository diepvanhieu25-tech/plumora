import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { ActiveMissionHero } from '../components/learner/ActiveMissionHero'
import { AiTutorRubricDrawer } from '../components/learner/AiTutorRubricDrawer'
import { DomainClusterArt } from '../components/learner/DomainClusterArt'
import { DomainHubCard } from '../components/learner/DomainHubCard'
import { GoalChangeModal } from '../components/learner/GoalChangeModal'
import { HubBentoKpiStrip } from '../components/learner/HubBentoKpiStrip'
import { HubReviewScheduleCard } from '../components/learner/HubReviewScheduleCard'
import { LearnerHeaderAccountMenu } from '../components/learner/LearnerHeaderAccountMenu'
import { MultiDomainKgNodeCard } from '../components/learner/MultiDomainKgNodeCard'
import { NotificationPopover } from '../components/learner/NotificationPopover'
import { PlumiCompanionDock } from '../components/learner/PlumiCompanionDock'
import { PortalTransitionLoader } from '../components/learner/PortalTransitionLoader'
import { PlumoraMascot } from '../components/ui/PlumoraMascot'
import { SlideActionButton } from '../components/ui/SlideActionButton'
import { AdaptivePlacementPage } from '../pages/learner/AdaptivePlacementPage'
import { OnboardingDiscoveryPage } from '../pages/learner/OnboardingDiscoveryPage'
import { LearnerAppShell } from '../shells/LearnerAppShell'
import { formatAssessmentStartError } from '../utils/learningUiFormatters'
import type { DomainListItem, DomainRoadmapNode, LearnerUser, V2RecommendationResponse } from '../types'

const TEST_USER: LearnerUser = {
  id: 'u-v115',
  username: 'minhse',
  email: 'minh@example.com',
  display_name: 'Nguyễn Văn Minh',
  role: 'learner',
  email_verified: true,
  state_version: 1,
}

const SAMPLE_DOMAINS: DomainListItem[] = [
  {
    slug: 'backend',
    title: 'Backend Engineering',
    description: 'API, SQL, Redis',
    total_nodes: 12,
    shared_nodes_count: 6,
    graph_version: 1,
    user_summary: {
      surface_count: 1,
      applied_count: 1,
      deep_count: 2,
      mastery_count: 1,
      needs_review_count: 1,
      placement_completed: true,
    },
  },
]

const SAMPLE_BLUEPRINTS = [
  {
    slug: 'backend-core',
    title: 'Backend Architect',
    description: 'API & SQL',
    target_role: 'Backend Engineer',
    primary_domain_slug: 'backend',
    path_mode: 'focused_domain' as const,
    goal_nodes: ['net-internet'],
    default_weekly_minutes: 240,
  },
]

const SAMPLE_REC: V2RecommendationResponse = {
  domain_slug: 'backend',
  status: 'active',
  recommended_action: {
    concept_slug: 'net-internet',
    title: 'Internet & DNS',
    tier: 1,
    learning_mode: 'Learn_New',
    reason_vi: 'Bắt đầu từ nền tảng mạng.',
    target_domain_slug: 'backend',
  },
  policy_source: 'gnn_ppo',
  state_source: 'postgres_cache_warm',
  guardrail_applied: false,
  retention_alert: false,
  checkpoint_sha256: 'abc',
}

function stubLearnerFetch(options?: { discoveryCompleted?: boolean }) {
  const discoveryCompleted = options?.discoveryCompleted ?? true
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/discover/status')) {
        return new Response(
          JSON.stringify({ completed: discoveryCompleted, skipped: false, should_prompt_discovery: false, profile: null }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (url.includes('/placement/start')) {
        return new Response(
          JSON.stringify({
            session_id: 'ps-1',
            max_questions: 6,
            current_question: {
              question_id: 'q1',
              tier: 1,
              concept_slug: 'net-internet',
              concept_title: 'Internet & DNS',
              prompt: 'TCP đảm bảo điều gì?',
              options: { A: 'Tin cậy & thứ tự', B: 'Không kết nối' },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (url.includes('/domains')) {
        return new Response(
          JSON.stringify({
            domains: SAMPLE_DOMAINS,
            unique_concepts_total: 33,
            unique_learned_total: 5,
            unique_proficient_total: 3,
            unique_needs_review_total: 1,
            avg_retention_ebbinghaus: 0.84,
            due_review_items: [],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (url.includes('/learning-paths/active')) {
        return new Response(JSON.stringify({ has_active_goal: false, active_path: null }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }
      if (url.includes('/goal-blueprints')) {
        return new Response(JSON.stringify({ blueprints: SAMPLE_BLUEPRINTS }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }
      return new Response(JSON.stringify({ notifications: [], unread_count: 0, items: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }),
  )
}

describe('Plumora v11.5 Learn Soft Bento UI (Options 1A, 2A, 3A, 4, 5, 6A)', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('keeps borderless Top Header (Logo + basic profile) with 3-group Floating Rail (tooltips, conditional Discovery, direct Logout) on Overview Desktop and switches cleanly in Focus Mode', async () => {
    stubLearnerFetch({ discoveryCompleted: true })
    const { rerender } = render(
      <LearnerAppShell
        user={TEST_USER}
        activeView="domains"
        onNavigate={() => {}}
        onLogout={async () => {}}
      />,
    )

    const rail = await screen.findByTestId('learner-floating-rail')
    expect(rail.className).toContain('top-[76px]')
    const overviewHeader = document.querySelector('header')
    expect(overviewHeader).not.toBeNull()
    expect(overviewHeader?.className).not.toContain('border-b')
    expect(overviewHeader?.textContent).not.toContain('Learn')
    expect(screen.getAllByTestId('header-home-logo-btn')).toHaveLength(1)
    expect(screen.getByTestId('header-welcome-greeting')).toHaveTextContent('Chào mừng, Minh')
    const profileChip = screen.getByTestId('learner-header-profile')
    expect(profileChip).toBeInTheDocument()
    expect(screen.getByTestId('active-username')).toHaveTextContent('Nguyễn Văn Minh')
    expect(profileChip.textContent).not.toContain('@minhse')
    expect(rail.innerHTML).toContain('w-[64px]')
    expect(rail.innerHTML).toContain('group-has-[:focus-visible]/rail:opacity-100')
    expect(rail.innerHTML).not.toContain('group-focus-within/rail:opacity-100')
    const railButtons = Array.from(rail.querySelectorAll('button'))
    railButtons.forEach((btn) => {
      expect(btn.className).not.toContain('hover:scale-105')
    })
    expect(screen.getByTestId('rail-nav-hub-btn')).toBeInTheDocument()
    expect(screen.getByTestId('rail-nav-roadmap-btn')).toBeInTheDocument()
    expect(screen.queryByTestId('nav-discovery-btn')).toBeNull()
    expect(await screen.findByTestId('rail-goal-switch-btn')).toBeInTheDocument()
    expect(screen.getByTestId('rail-notifications-btn')).toBeInTheDocument()
    expect(screen.getAllByTestId('logout-btn')).toHaveLength(1)
    expect(screen.getAllByTestId('plumi-companion-dock')).toHaveLength(1)
    expect(screen.getByTestId('plumi-companion-dock').getAttribute('data-placement')).toBe('rail')

    const tooltipTexts = Array.from(rail.querySelectorAll('[role="tooltip"]')).map((el) => el.textContent?.trim())
    expect(tooltipTexts).toEqual(
      expect.arrayContaining(['Tổng quan học tập', 'Khám phá lộ trình', 'Đổi mục tiêu học tập', 'Trợ lý Plumi', 'Thông báo', 'Đăng xuất']),
    )

    rerender(
      <LearnerAppShell
        user={TEST_USER}
        activeView="depth_probe"
        domainSlug="backend"
        conceptSlug="net-internet"
        onNavigate={() => {}}
        onLogout={async () => {}}
      />,
    )

    expect(screen.queryByTestId('learner-floating-rail')).toBeNull()
    const header = document.querySelector('header')
    expect(header).not.toBeNull()
    expect(header?.className).not.toContain('border-b')
    expect(header?.textContent).not.toContain('Learn')
    expect(screen.getByTestId('header-focus-context').textContent).toContain('Đào sâu 5 tầng')
    expect(screen.getAllByTestId('plumi-companion-dock')).toHaveLength(1)
    expect(screen.getByTestId('plumi-companion-dock').getAttribute('data-placement')).toBe('topbar')
    expect(screen.getAllByTestId('logout-btn')).toHaveLength(1)
  })

  it('shows Discovery button on Floating Rail when discovery is not yet completed', async () => {
    stubLearnerFetch({ discoveryCompleted: false })
    render(
      <LearnerAppShell
        user={TEST_USER}
        activeView="domains"
        onNavigate={() => {}}
        onLogout={async () => {}}
      />,
    )
    expect(await screen.findByTestId('nav-discovery-btn')).toBeInTheDocument()
  })

  it('renders Soft Bento NotificationPopover and direct Logout button with Focus Mode safety confirmation', async () => {
    stubLearnerFetch()
    const onLogout = vi.fn().mockResolvedValue(undefined)
    render(
      <>
        <NotificationPopover placement="rail" testId="rail-bell-test" onNavigateRoadmap={() => {}} />
        <LearnerHeaderAccountMenu isFocusView={true} onLogout={onLogout} />
      </>,
    )

    fireEvent.click(screen.getByTestId('rail-bell-test'))
    const notifDialog = await screen.findByTestId('notifications-popover')
    expect(notifDialog.textContent).toContain('Thông báo')
    expect(notifDialog.className).toContain('max-h-[min(640px,calc(100dvh-96px))]')
    expect(screen.getByLabelText('Đóng thông báo')).toBeInTheDocument()
    expect(notifDialog.innerHTML).toContain('rounded-full')
    fireEvent.click(screen.getByLabelText('Đóng thông báo'))
    expect(screen.queryByTestId('notifications-popover')).toBeNull()

    const logoutBtn = screen.getByTestId('logout-btn')
    fireEvent.click(logoutBtn)
    expect(onLogout).not.toHaveBeenCalled()
    expect(screen.getByTestId('logout-confirm-popover')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('confirm-logout-btn'))
    expect(onLogout).toHaveBeenCalledTimes(1)
  })

  it('renders Plumi without full-screen backdrop blur, expands to spacious side panel on Rail, deduplicates status text, and animates mascot alive', () => {
    stubLearnerFetch()
    render(
      <PlumiCompanionDock
        activeView="domains"
        domainSlug="backend"
        conceptSlug="net-internet"
        recDomainSlug="backend"
        activePath={null}
        discoveryCompleted={true}
        initialRec={SAMPLE_REC}
        needsReviewCount={1}
        progressVersion={0}
        placement="rail"
        onNavigateNextStep={() => {}}
        onOpenRoadmap={() => {}}
        onOpenHub={() => {}}
        onStartDiscovery={() => {}}
        onProgressMutated={() => {}}
      />,
    )

    const dock = screen.getByTestId('plumi-companion-dock')
    expect(dock.className).not.toContain('fixed')
    expect(dock.className).not.toContain('bottom-4')
    expect(dock.querySelector('[data-testid="plumora-mascot"]')?.className).toContain('pl-mascot-alive')

    fireEvent.click(screen.getByTestId('plumi-dock-toggle-btn'))
    const portal = screen.getByTestId('plumi-popover-portal')
    expect(portal.getAttribute('data-portal')).toBe('learner')
    expect(portal.innerHTML).not.toContain('backdrop-blur')
    const popover = screen.getByTestId('plumi-companion-popover')
    expect(popover.className).toContain('max-h-[min(640px,calc(100dvh-96px))]')
    expect(popover.textContent).toContain('Plumi · Điều phối')
    expect(popover.textContent).not.toContain('AI Adaptive')
    expect(popover.innerHTML).not.toContain('max-h-[38%]')
    expect(screen.getByTestId('plumi-primary-cta-btn').className).toContain('pl-btn-slide')
  })

  it('renders redesigned GoalChangeModal (max-w-3xl, DomainClusterArt, hourly segmented pills, SlideActionButton)', () => {
    stubLearnerFetch()
    render(
      <GoalChangeModal
        open={true}
        blueprints={SAMPLE_BLUEPRINTS}
        currentDomainSlug="backend"
        currentBlueprintSlug="backend-core"
        currentWeeklyMinutes={180}
        onClose={() => {}}
        onSaved={() => {}}
      />,
    )

    const modal = screen.getByTestId('goal-change-modal')
    expect(modal.innerHTML).toContain('max-w-3xl')
    expect(modal.textContent).toContain('2 giờ/tuần')
    expect(modal.textContent).toContain('3 giờ/tuần')
    expect(modal.textContent).toContain('5 giờ/tuần')
    expect(modal.textContent).toContain('7 giờ/tuần')
    expect(modal.querySelectorAll('svg').length).toBeGreaterThanOrEqual(3)
    expect(screen.getByTestId('confirm-goal-change-btn').className).toContain('pl-btn-slide')
  })

  it('renders hybrid PlumoraMascot across sm & lg sizes and 6 Nano Banana domain WebP illustrations', () => {
    render(
      <>
        <PlumoraMascot mood="guiding" size="sm" />
        <PlumoraMascot mood="celebrating" size="lg" />
        <PlumoraMascot mood="reminding" size="md" />
        <DomainClusterArt slug="backend" />
        <DomainClusterArt slug="frontend" />
        <DomainClusterArt slug="devops" />
        <DomainClusterArt slug="data_engineering" />
        <DomainClusterArt slug="testing_qa" />
        <DomainClusterArt slug="unsure_core" />
      </>,
    )

    expect(screen.getAllByTestId('plumora-mascot')).toHaveLength(3)
    const mascotImgs = document.querySelectorAll('[data-testid="plumora-mascot"] img')
    expect(mascotImgs).toHaveLength(3)
    mascotImgs.forEach((img) => expect(img.className).toContain('mix-blend-multiply'))
    const domainImgs = document.querySelectorAll('[data-domain-art] img')
    expect(domainImgs).toHaveLength(6)
    domainImgs.forEach((img) => expect(img.className).toContain('mix-blend-multiply'))
  })

  it('renders redesigned Discovery (Dark Hero + IT marks) and Adaptive Placement (compact header + vertical timeline)', async () => {
    stubLearnerFetch()
    const { rerender } = render(
      <OnboardingDiscoveryPage
        onSkipToHub={() => {}}
        onSelectBlueprintForPlacement={() => {}}
        onOpenRoadmap={() => {}}
      />,
    )

    const discoveryPage = screen.getByTestId('onboarding-discovery-page')
    expect(discoveryPage.innerHTML).toContain('pl-bento-dark-hero')
    expect(screen.getByTestId('start-discovery-quiz-btn')).toBeInTheDocument()

    rerender(
      <AdaptivePlacementPage
        domainSlug="backend"
        onFinished={() => {}}
        onBack={() => {}}
      />,
    )

    expect(await screen.findByText('TCP đảm bảo điều gì?')).toBeInTheDocument()
    expect(screen.getByText('Tiến trình Định vị 4 Tầng')).toBeInTheDocument()
    const placementEl = screen.getByTestId('scr10-adaptive-placement')
    expect(placementEl.querySelectorAll('input[type="radio"].opacity-0').length).toBeGreaterThanOrEqual(2)
  })

  it('renders Option 3A Hub Bento KPI & Review Schedule strip with zero large Plumi mascot in ActiveMissionHero', () => {
    render(
      <>
        <HubBentoKpiStrip
          totalProficient={3}
          totalNodes={33}
          avgRetention={0.84}
          needsReview={0}
          sharedMappings={6}
          onOpenGoalSwitch={() => {}}
        />
        <HubReviewScheduleCard
          dueReviewItems={[]}
          needsReview={0}
          onSelectDomainRoadmap={() => {}}
        />
        <ActiveMissionHero
          domains={SAMPLE_DOMAINS}
          totalProficient={3}
          totalNodes={33}
          needsReview={0}
          discoveryCompleted={true}
          onSelectDomainRoadmap={() => {}}
        />
      </>,
    )

    const kpiStrip = screen.getByTestId('hub-bento-kpi-strip')
    expect(kpiStrip.textContent).toContain('84')
    expect(kpiStrip.textContent).not.toContain('Cốt lõi')
    expect(kpiStrip.innerHTML).toContain('pl-bento-card')
    const masteryArc = screen.getByTestId('kpi-corner-arc-mastery')
    const retentionArc = screen.getByTestId('kpi-corner-arc-retention')
    expect(masteryArc.className).toContain('rounded-br-[28px]')
    expect(masteryArc.className).toContain('top-0 left-0')
    expect(retentionArc.className).toContain('rounded-br-[28px]')
    expect(retentionArc.className).toContain('top-0 left-0')
    expect(screen.getByTestId('change-active-goal-btn')).toBeInTheDocument()
    const reviewStrip = screen.getByTestId('hub-review-schedule-card')
    expect(reviewStrip.textContent).toContain('Lịch ôn tập Ebbinghaus')
    expect(reviewStrip.textContent).toContain('0 đến hạn')
    expect(reviewStrip.textContent).not.toContain('AI Adaptive')
    const hero = screen.getByTestId('active-mission-hero')
    expect(hero.className).toContain('pl-bento-spotlight')
    expect(hero.innerHTML).not.toContain('blur-2xl')
    expect(hero.querySelector('[data-testid="plumora-mascot"]')).toBeNull()
  })

  it('renders SlideActionButton with pl-btn-slide hover, omits disabled buttons on locked Roadmap nodes, and uses Soft Indigo Tutor drawer', () => {
    const lockedNode: DomainRoadmapNode = {
      node_idx: 1,
      slug: 'be-sql',
      title: 'SQL cơ bản',
      tier: 2,
      is_shared: false,
      prerequisites: ['net-internet'],
      prerequisite_titles: [{ slug: 'net-internet', title: 'Internet & DNS' }],
      lesson_markdown: '## 1. SQL cơ bản',
      is_eligible: false,
      depth_level_norm: 0,
      highest_verified_tier: 0,
      depth_label: 'Chưa học',
      confidence: 0,
      stability_s: 3.0,
      retention_ebbinghaus: 1,
      needs_review: false,
      code_practice_score: 0,
      playbook_completed: false,
      has_code_challenge: true,
      last_practiced_at: null,
      next_review_due_at: null,
    }

    render(
      <>
        <SlideActionButton testId="slide-cta">Bắt đầu</SlideActionButton>
        <MultiDomainKgNodeCard
          node={lockedNode}
          onStartDepthProbe={() => {}}
          onStartCodeSandbox={() => {}}
          onStartReview={() => {}}
          onFocusPrerequisite={() => {}}
        />
        <AiTutorRubricDrawer
          isOpen={true}
          onClose={() => {}}
          conceptTitle="HTTP & DNS"
          graderSource="llm_rubric"
          stepScore={0.8}
          tutorFeedback={{
            summary: 'Trình bày rõ cơ chế.',
            criteria_results: [
              { name: 'Cơ chế lõi', score: 0.8, weight: 1.0, matched_keywords: ['DNS'] },
            ],
          }}
          updatedCompetency={null}
          onCompleteAndReturn={() => {}}
        />
      </>,
    )

    const slideBtn = screen.getByTestId('slide-cta')
    expect(slideBtn.className).toContain('pl-btn-slide')
    expect(slideBtn.querySelector('.pl-btn-slide-alt')).not.toBeNull()
    const lockedCard = screen.getByTestId('kg-node-be-sql')
    expect(lockedCard.className).toContain('rounded-2xl')
    expect(lockedCard.className).not.toContain('border-l-')
    expect(lockedCard.querySelectorAll('button:disabled')).toHaveLength(0)

    const drawer = screen.getByTestId('scr14-ai-tutor-drawer')
    expect(drawer.innerHTML).toContain('bg-ai-container')
    expect(drawer.innerHTML).toContain('bg-ai-accent')
  })

  it('collapses multiple prerequisites on locked Roadmap nodes into +N bài khác toggle', () => {
    const multiPrereqNode: DomainRoadmapNode = {
      node_idx: 2,
      slug: 'be-api-sec',
      title: 'Bảo mật API cơ bản',
      tier: 3,
      is_shared: false,
      prerequisites: ['net-internet', 'be-sql', 'be-http'],
      prerequisite_titles: [
        { slug: 'net-internet', title: 'Internet & DNS' },
        { slug: 'be-sql', title: 'SQL cơ bản' },
        { slug: 'be-http', title: 'Giao thức HTTP' },
      ],
      lesson_markdown: '## 1. Bảo mật API',
      is_eligible: false,
      depth_level_norm: 0,
      highest_verified_tier: 0,
      depth_label: 'Chưa học',
      confidence: 0,
      stability_s: 3.0,
      retention_ebbinghaus: 1,
      needs_review: false,
      code_practice_score: 0,
      playbook_completed: false,
      has_code_challenge: true,
      last_practiced_at: null,
      next_review_due_at: null,
    }

    render(
      <MultiDomainKgNodeCard
        node={multiPrereqNode}
        onStartDepthProbe={() => {}}
        onStartCodeSandbox={() => {}}
        onStartReview={() => {}}
        onFocusPrerequisite={() => {}}
      />,
    )

    const toggle = screen.getByTestId('expand-prereqs-be-api-sec')
    expect(toggle.textContent).toBe('+2 bài khác')
    expect(screen.queryByText('SQL cơ bản')).toBeNull()
    fireEvent.click(toggle)
    expect(screen.getByText('SQL cơ bản')).toBeInTheDocument()
    expect(screen.getByText('Giao thức HTTP')).toBeInTheDocument()
    expect(toggle.textContent).toBe('Thu gọn')
  })

  it('scopes PortalTransitionLoader inside data-portal="learner" so bootstrap matches Sunlit Botanical palette', () => {
    render(<PortalTransitionLoader />)
    const loader = screen.getByTestId('learner-portal-bootstrap-loading')
    expect(loader.getAttribute('data-portal')).toBe('learner')
  })

  it('renders 3D visual-first DomainHubCard stages in horizontal and vertical layouts and translates Playbook 409 gate to Vietnamese', () => {
    const { rerender } = render(
      <DomainHubCard
        domain={SAMPLE_DOMAINS[0]}
        layout="horizontal"
        onSelectDomainRoadmap={() => {}}
      />,
    )
    const horiz = screen.getByTestId('domain-card-backend')
    expect(horiz.innerHTML).toContain('sm:grid-cols-12')
    expect(horiz.querySelector('[data-testid="domain-trim-backend"]')).toBeNull()
    expect(horiz.innerHTML).toContain('bg-surface-bright')
    expect(horiz.innerHTML).toContain('bg-surface-container-low')
    expect(horiz.querySelector('[data-domain-art="domain-backend"] img')).not.toBeNull()

    rerender(
      <DomainHubCard
        domain={SAMPLE_DOMAINS[0]}
        layout="vertical"
        onSelectDomainRoadmap={() => {}}
      />,
    )
    const vert = screen.getByTestId('domain-card-backend')
    expect(vert.className).toContain('flex-col')
    expect(vert.innerHTML).not.toContain('line-clamp-')
    expect(vert.querySelector('[data-testid="domain-trim-backend"]')).toBeNull()
    expect(vert.innerHTML).toContain('bg-surface-bright')
    expect(vert.innerHTML).toContain('bg-surface-container-low')
    expect(vert.innerHTML).toContain('bg-domain-be-ink')
    expect(vert.querySelector('[data-domain-art="domain-backend"] img')).not.toBeNull()

    const mapped = formatAssessmentStartError(
      new Error('Complete the concept Playbook lesson before starting 5-Depth Probing.'),
    )
    expect(mapped.needsPlaybook).toBe(true)
    expect(mapped.message).toContain('bài học Lý thuyết (Playbook)')
  })

  it('renders full due-review titles in HubReviewScheduleCard without ellipsis truncation', () => {
    const longTitle = 'Thiết kế kiến trúc Event-Driven & Distributed Caching với Redis Streams'
    render(
      <HubReviewScheduleCard
        weeklyMinutes={240}
        needsReview={1}
        dueReviewItems={[
          {
            domain_slug: 'backend',
            concept_slug: 'be-event-driven',
            title: longTitle,
            retention_ebbinghaus: 0.48,
          },
        ]}
        onSelectDomainRoadmap={() => {}}
      />,
    )
    const titleEl = screen.getByText(longTitle)
    expect(titleEl).toBeInTheDocument()
    expect(titleEl.className).not.toContain('truncate')
    expect(titleEl.className).not.toContain('line-clamp-')
  })

  it('highlights recommended Roadmap nodes with crisp white surface, brand border, and emerald left stripe (V2 60-30-10)', () => {
    const recNode: DomainRoadmapNode = {
      node_idx: 2,
      slug: 'be-os',
      title: 'Hệ điều hành, Process/Thread & I/O',
      tier: 1,
      is_shared: true,
      prerequisites: [],
      prerequisite_titles: [],
      lesson_markdown: '## 1. OS',
      is_eligible: true,
      depth_level_norm: 0,
      highest_verified_tier: 0,
      depth_label: 'Sẵn sàng học',
      confidence: 0,
      stability_s: 3.0,
      retention_ebbinghaus: 1,
      needs_review: false,
      code_practice_score: 0,
      playbook_completed: false,
      has_code_challenge: true,
      last_practiced_at: null,
      next_review_due_at: null,
    }
    render(
      <MultiDomainKgNodeCard
        node={recNode}
        isRecommended={true}
        onOpenPlaybook={() => {}}
        onStartDepthProbe={() => {}}
        onStartCodeSandbox={() => {}}
        onStartReview={() => {}}
      />,
    )
    const card = screen.getByTestId('kg-node-be-os')
    expect(card.className).toContain('bg-surface-bright')
    expect(card.className).toContain('border-l-[5px]')
    expect(card.className).toContain('border-l-primary')
    expect(card.className).toContain('border-brand')
  })
})
