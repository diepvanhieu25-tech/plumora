import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as api from '../api/learnerV2Api'
import { LabOutcomeView } from '../components/assessment/LabOutcomeView'
import { ActiveMissionHero } from '../components/learner/ActiveMissionHero'
import { AiTutorRubricDrawer } from '../components/learner/AiTutorRubricDrawer'
import { DomainMasteryCelebrationCard } from '../components/learner/DomainMasteryCelebrationCard'
import { MultiDomainKgNodeCard } from '../components/learner/MultiDomainKgNodeCard'
import { PlacementResultSummary } from '../components/learner/PlacementResultSummary'
import { PlumiCompanionDock } from '../components/learner/PlumiCompanionDock'
import { PlumoraMascot } from '../components/ui/PlumoraMascot'
import { LearnerAuthPage } from '../pages/auth/LearnerAuthPage'
import { LessonPlaybookPage } from '../pages/learner/LessonPlaybookPage'
import { MultiDomainRoadmapPage } from '../pages/learner/MultiDomainRoadmapPage'
import { LearnerAppShell } from '../shells/LearnerAppShell'
import type {
  DomainListItem,
  DomainRoadmapNode,
  FitAdvisorResponse,
  UserLearningPathResponse,
  V2RecommendationResponse,
} from '../types'
import { buildPlumiTransitionNudge, resolvePlumiScenario } from '../utils/plumiScenarios'

function makeNode(overrides: Partial<DomainRoadmapNode> = {}): DomainRoadmapNode {
  return {
    node_idx: 0,
    slug: 'net-internet',
    title: 'Internet & Mô hình Mạng',
    tier: 1,
    is_shared: true,
    sdlc_cluster: 'backend',
    prerequisites: [],
    prerequisite_titles: [],
    lesson_markdown:
      '## 1. Tư duy cốt lõi\n\nNội dung mạng TCP/IP.\n\n## 5. Tự kiểm chứng nhanh\n1. Tại sao cần bước ACK cuối cùng trong TCP?',
    diagram_dsl_json: {
      title: 'TCP Flow',
      nodes: [
        { id: 'c', label: 'Client', role: 'client', layer: 0 },
        { id: 's', label: 'Server', role: 'service', layer: 1 },
      ],
      edges: [{ from: 'c', to: 's', label: 'SYN/ACK' }],
      micro_checks: [
        {
          id: 'mc1',
          question: 'TCP bắt tay mấy bước?',
          options: ['1', '2', '3'],
        },
      ],
      reflection_prompt: 'Hãy tự giải thích vì sao cần bước ACK cuối cùng.',
      reference_reflection: 'Đảm bảo cả 2 phía xác nhận sequence number hợp lệ.',
    },
    depth_level_norm: 0.5,
    effective_mastery: 0.5,
    fail_streak: 0,
    depth_label: 'Thực hành cơ bản',
    confidence: 0.7,
    stability_s: 3.0,
    retention_ebbinghaus: 1.0,
    is_eligible: true,
    needs_review: false,
    code_practice_score: 0.0,
    has_code_challenge: true,
    playbook_completed: true,
    placement_cleared: true,
    playbook_explicitly_completed: false,
    highest_verified_tier: 3,
    ...overrides,
  } as DomainRoadmapNode
}

function makeActivePath(overrides: Partial<UserLearningPathResponse> = {}): UserLearningPathResponse {
  return {
    domain_slug: 'backend',
    goal_blueprint_slug: 'backend-architect',
    goal_type: 'full_domain',
    target_concept_slugs: [],
    goal_subgraph_slugs: [],
    goal_nodes_total: 12,
    goal_nodes_deep_or_more: 2,
    goal_nodes_mastered: 2,
    progress_pct: 17,
    weekly_minutes: 180,
    active_graph_version: 1,
    status: 'active',
    path_mode: 'focused_domain',
    ...overrides,
  }
}

function makeRec(overrides: Partial<V2RecommendationResponse> = {}): V2RecommendationResponse {
  return {
    domain_slug: 'backend',
    status: 'active',
    recommended_action: {
      concept_slug: 'be-auth-jwt',
      title: 'Xác thực JWT, Refresh Token Rotation & Bảo mật Phiên đăng nhập Phân tán',
      tier: 2,
      learning_mode: 'Deep_Probe',
      reason_vi: 'Củng cố bảo mật API trước khi mở rộng sang dịch vụ tầng cao hơn trên đồ thị.',
      target_domain_slug: 'backend',
    },
    alternative_action: {
      concept_slug: 'be-caching-redis',
      title: 'Chiến lược Bộ nhớ đệm Redis & Xử lý Cache Stampede Phân tán',
      tier: 3,
      learning_mode: 'Learn_New',
      reason_vi: 'Hoặc học trước bài lý thuyết về caching.',
      target_domain_slug: 'backend',
    },
    planned_next_steps: [
      {
        step_order: 1,
        concept_slug: 'be-auth-jwt',
        title: 'Xác thực JWT, Refresh Token Rotation & Bảo mật Phiên đăng nhập Phân tán',
        tier: 2,
        learning_mode: 'Deep_Probe',
        estimated_minutes: 15,
        goal_summary: 'Ưu tiên hiện tại',
        target_domain_slug: 'backend',
      },
      {
        step_order: 2,
        concept_slug: 'be-caching-redis',
        title: 'Chiến lược Bộ nhớ đệm Redis & Xử lý Cache Stampede Phân tán',
        tier: 3,
        learning_mode: 'Learn_New',
        estimated_minutes: 20,
        goal_summary: 'Bước kế tiếp',
        target_domain_slug: 'backend',
      },
    ],
    decision_factors: ['Đang ở nhánh Backend Engineer', 'Đã hoàn thành tiên quyết HTTP/HTTPS'],
    policy_source: 'gnn_ppo',
    state_source: 'postgres_cache_warm',
    guardrail_applied: false,
    retention_alert: false,
    checkpoint_sha256: 'abc',
    session_fatigue_signal: 0,
    ...overrides,
  }
}

function makeAdvisor(overrides: Partial<FitAdvisorResponse> = {}): FitAdvisorResponse {
  return {
    active_domain_slug: 'backend',
    active_blueprint_slug: 'backend-architect',
    should_suggest_pivot: false,
    pivot_reason_vi: '',
    blueprints: [
      {
        blueprint_slug: 'devops-cloud-sre',
        domain_slug: 'devops',
        title: 'DevOps & Cloud SRE',
        target_role: 'DevOps',
        path_mode: 'focused_domain',
        fit_score_pct: 88,
        shared_mastered_count: 6,
        inherited_nodes_count: 6,
        total_nodes_count: 12,
        reason_vi: 'Thừa hưởng 6/12 chủ đề nền tảng từ Backend',
        is_active: false,
        is_recommended_next: true,
        is_completed: false,
      },
    ],
    ...overrides,
  }
}

describe('Plumora v11.1 Single-Orchestrator Plumi, Shell, Roadmap, Playbook & Outcomes', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('shows bootstrap loader before initial domains settle & unified Account Control (#1, #2)', async () => {
    let resolveDomains!: (v: Awaited<ReturnType<typeof api.apiGetDomains>>) => void
    vi.spyOn(api, 'apiGetDiscoveryStatus').mockResolvedValue({
      completed: true,
      skipped: false,
      should_prompt_discovery: false,
      profile: null,
    })
    vi.spyOn(api, 'apiGetDomains').mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveDomains = resolve
        }),
    )
    vi.spyOn(api, 'apiGetNotifications').mockResolvedValue({
      unread_count: 0,
      total: 0,
      notifications: [],
    })

    render(
      <LearnerAppShell
        user={{ id: 'u1', username: 'hieu', display_name: 'Hieu', role: 'learner', state_version: 1 }}
        activeView="domains"
        onNavigate={vi.fn()}
        onLogout={vi.fn().mockResolvedValue(undefined)}
      />,
    )

    expect(screen.getByTestId('learner-portal-bootstrap-loading')).toBeInTheDocument()
    expect(screen.getByTestId('plumora-mascot')).toHaveAttribute('data-mood', 'loading')
    expect(screen.queryByTestId('logout-btn')).toBeNull()

    resolveDomains({ domains: [] })
    await waitFor(() => {
      expect(screen.queryByTestId('learner-portal-bootstrap-loading')).toBeNull()
    })

    expect(screen.getByTestId('learner-header-profile')).toBeInTheDocument()
    expect(screen.getByTestId('active-username')).toHaveTextContent('Hieu')
    expect(screen.queryByTestId('learner-account-dropdown')).toBeNull()
    expect(screen.queryByRole('button', { name: /^thoát$/i })).toBeNull()
    expect(screen.getAllByTestId('logout-btn')).toHaveLength(1)
  })

  it('renders clean auth page with zero duplicate logout-notice-banner (#20)', () => {
    render(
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
        verificationPending={null}
        onClearVerificationPending={vi.fn()}
        onSubmit={vi.fn()}
      />,
    )
    expect(screen.queryByTestId('logout-notice-banner')).toBeNull()
  })

  it('uses Plumi đề xuất badge, clickable unmet prereq jump, and routes Tier < 5 to Depth Probe (#5, #6)', () => {
    const focusPrereqSpy = vi.fn()
    const startProbeSpy = vi.fn()

    const { rerender } = render(
      <MultiDomainKgNodeCard
        node={makeNode({
          slug: 'web-http',
          title: 'HTTP/HTTPS',
          is_eligible: false,
          prerequisites: ['net-internet'],
          prerequisite_titles: [{ slug: 'net-internet', title: 'Internet cơ bản' }],
          depth_level_norm: 0.0,
          highest_verified_tier: 0,
          placement_cleared: false,
          playbook_completed: false,
        })}
        isInGoal
        isGoalLocked={false}
        showGoalBadge={false}
        onStartDepthProbe={startProbeSpy}
        onStartCodeSandbox={vi.fn()}
        onStartReview={vi.fn()}
        onFocusPrerequisite={focusPrereqSpy}
      />,
    )

    expect(screen.queryByText('Thuộc mục tiêu')).toBeNull()
    fireEvent.click(screen.getByTestId('jump-prereq-net-internet'))
    expect(focusPrereqSpy).toHaveBeenCalledWith('net-internet', 'HTTP/HTTPS', ['Internet cơ bản'])

    rerender(
      <MultiDomainKgNodeCard
        node={makeNode({ depth_level_norm: 0.75, highest_verified_tier: 3 })}
        isRecommended
        isInGoal
        isGoalLocked={false}
        showGoalBadge
        onStartDepthProbe={startProbeSpy}
        onStartCodeSandbox={vi.fn()}
        onStartReview={vi.fn()}
      />,
    )
    expect(screen.getByText('Plumi đề xuất')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('start-probe-net-internet'))
    expect(startProbeSpy).toHaveBeenCalledWith('net-internet')
  })

  it('keeps Playbook Quick Check interactive after Placement & renders reflection card (#7)', async () => {
    vi.spyOn(api, 'apiGetConceptPlaybook').mockResolvedValueOnce({
      domain_slug: 'backend',
      domain_title: 'Backend Engineering',
      node: makeNode({
        placement_cleared: true,
        playbook_explicitly_completed: false,
        playbook_completed: false,
      }),
    })

    render(
      <LessonPlaybookPage
        domainSlug="backend"
        conceptSlug="net-internet"
        onBackToRoadmap={vi.fn()}
        onStartDepthProbe={vi.fn()}
        onStartCodeSandbox={vi.fn()}
      />,
    )

    await waitFor(() => {
      expect(screen.getByTestId('placement-quickcheck-notice')).toBeInTheDocument()
    })
    expect(screen.getByTestId('playbook-reflection-card').textContent).toContain('ACK')
    expect(screen.getByTestId('complete-playbook-btn')).toBeInTheDocument()
  })

  it('keeps ActiveMissionHero & DomainMasteryCelebrationCard concise with ZERO redundant RL panels/tracks', () => {
    const sampleDomain: DomainListItem = {
      slug: 'backend',
      title: 'Kỹ thuật Backend',
      description: 'Backend track',
      graph_version: 1,
      total_nodes: 12,
      shared_nodes_count: 6,
      user_summary: {
        placement_completed: true,
        surface_count: 1,
        applied_count: 1,
        deep_count: 1,
        mastery_count: 0,
        needs_review_count: 0,
      },
    }
    const rec = makeRec()

    const { rerender } = render(
      <ActiveMissionHero
        domains={[sampleDomain]}
        totalProficient={1}
        totalNodes={12}
        needsReview={0}
        discoveryCompleted
        initialRec={rec}
        onSelectDomainRoadmap={vi.fn()}
        onNavigateNextStep={vi.fn()}
      />,
    )

    expect(screen.getByTestId('hero-stage-active')).toBeInTheDocument()
    expect(screen.queryByTestId('rl-orchestration-strip')).toBeNull()
    expect(screen.queryByTestId('hero-planned-path')).toBeNull()
    expect(screen.queryByTestId('snooze-review-btn')).toBeNull()
    expect(screen.queryByTestId('alternative-action-btn')).toBeNull()
    expect(screen.queryByTestId('plumora-mascot')).toBeNull()

    rerender(
      <DomainMasteryCelebrationCard
        domainTitle="Backend"
        totalNodes={12}
        masteredCount={12}
        avgRetentionPct={91}
        onChooseNextGoal={vi.fn()}
        onFreePractice={vi.fn()}
      />,
    )
    expect(screen.getByTestId('domain-mastery-celebration')).toBeInTheDocument()
    expect(screen.queryByTestId('celebration-next-tracks')).toBeNull()
    expect(screen.queryByText(/Lộ trình kế tiếp Plumi đề xuất/i)).toBeNull()
  })

  it('renders clean MultiDomainRoadmapPage without Banner/CompanionPanel & refetches on progressVersion', async () => {
    const roadmapSpy = vi.spyOn(api, 'apiGetDomainRoadmap').mockResolvedValue({
      domain_slug: 'backend',
      domain_title: 'Backend Engineering',
      graph_version: 1,
      nodes: [makeNode({ depth_level_norm: 0.5, highest_verified_tier: 3 })],
    })
    vi.spyOn(api, 'apiGetV2Recommendation').mockResolvedValue(
      makeRec({
        recommended_action: {
          concept_slug: 'net-internet',
          title: 'Internet & Mô hình Mạng',
          tier: 1,
          learning_mode: 'Deep_Probe',
          reason_vi: 'Tiếp tục đào sâu',
          target_domain_slug: 'backend',
        },
      }),
    )
    const activePath = makeActivePath()
    vi.spyOn(api, 'apiGetLearningPath').mockResolvedValue(activePath)
    vi.spyOn(api, 'apiGetActiveLearningPath').mockResolvedValue({
      has_active_goal: true,
      active_path: activePath,
    })
    vi.spyOn(api, 'apiGetGoalBlueprints').mockResolvedValue({ blueprints: [] })
    vi.spyOn(api, 'apiGetDomains').mockResolvedValue({ domains: [] })

    const { rerender } = render(
      <MultiDomainRoadmapPage
        domainSlug="backend"
        progressVersion={0}
        onBackToHub={vi.fn()}
        onOpenPlaybook={vi.fn()}
        onStartDepthProbe={vi.fn()}
        onStartCodeSandbox={vi.fn()}
        onStartReview={vi.fn()}
      />,
    )

    await waitFor(() => {
      expect(screen.getByTestId('scr11-multi-domain-roadmap')).toBeInTheDocument()
    })
    expect(screen.queryByTestId('gnn-ppo-banner')).toBeNull()
    expect(screen.queryByTestId('se-adaptive-companion-panel')).toBeNull()
    expect(screen.getByText('Plumi đề xuất (1)')).toBeInTheDocument()
    expect(roadmapSpy).toHaveBeenCalledTimes(1)

    rerender(
      <MultiDomainRoadmapPage
        domainSlug="backend"
        progressVersion={1}
        onBackToHub={vi.fn()}
        onOpenPlaybook={vi.fn()}
        onStartDepthProbe={vi.fn()}
        onStartCodeSandbox={vi.fn()}
        onStartReview={vi.fn()}
      />,
    )
    await waitFor(() => {
      expect(roadmapSpy).toHaveBeenCalledTimes(2)
    })
  })

  it('removes AdaptiveNextStepCard from Placement & Lab outcomes and wires ZPD feedback mutation callback', async () => {
    const onProgressMutated = vi.fn()
    vi.spyOn(api, 'apiSubmitZpdFeedback').mockResolvedValue({
      attempt_id: 'att-1',
      zpd_feedback: 'skipped',
    })

    const { rerender } = render(
      <PlacementResultSummary
        domainSlug="backend"
        initializedNodes={[]}
        seRadar={{}}
        onFinished={vi.fn()}
      />,
    )
    expect(screen.queryByTestId('adaptive-next-step-card')).toBeNull()

    rerender(
      <LabOutcomeView
        domainSlug="backend"
        conceptTitle="HTTP Lab"
        attemptId="att-1"
        competency={{
          depth_level_norm: 1.0,
          depth_label: 'Làm chủ',
          confidence: 0.9,
          stability_s: 7.0,
          retention_ebbinghaus: 1.0,
          next_review_due_at: null,
        }}
        onBackToWorkspace={vi.fn()}
        onBackToRoadmap={vi.fn()}
        onProgressMutated={onProgressMutated}
      />,
    )
    expect(screen.queryByTestId('adaptive-next-step-card')).toBeNull()
    expect(screen.getByTestId('lab-outcome-back-roadmap-btn')).toBeInTheDocument()

    const skipZpdBtn = screen.getByRole('button', { name: /Bỏ qua/i })
    fireEvent.click(skipZpdBtn)
    await waitFor(() => {
      expect(onProgressMutated).toHaveBeenCalledTimes(1)
    })
  })

  it('covers all Plumi orchestrator scenarios & guarantees ZERO truncation ellipsis on long Vietnamese titles', async () => {
    const moods = ['loading', 'guiding', 'reminding', 'supporting', 'celebrating'] as const
    const { rerender: rerenderMascot, unmount: unmountMascot } = render(<PlumoraMascot mood={moods[0]} />)
    for (const mood of moods) {
      rerenderMascot(<PlumoraMascot mood={mood} />)
      expect(screen.getByTestId('plumora-mascot')).toHaveAttribute('data-mood', mood)
    }
    unmountMascot()

    const rec = makeRec()
    const advisor = makeAdvisor()

    // Pure scenario resolution unit checks across all scenarios
    expect(
      resolvePlumiScenario({
        activeView: 'domains',
        domainSlug: 'backend',
        conceptSlug: 'net-internet',
        activePath: null,
        rec,
        advisor,
        discoveryCompleted: false,
        placementCompleted: false,
        learnedCount: 0,
        needsReviewCount: 0,
        isLockedByOtherGoal: false,
      }).scenarioId,
    ).toBe('discovery')

    expect(
      resolvePlumiScenario({
        activeView: 'domain_roadmap',
        domainSlug: 'backend',
        conceptSlug: 'net-internet',
        activePath: makeActivePath(),
        rec,
        advisor,
        discoveryCompleted: true,
        placementCompleted: false,
        learnedCount: 0,
        needsReviewCount: 0,
        isLockedByOtherGoal: false,
      }).scenarioId,
    ).toBe('pre_placement')

    expect(
      resolvePlumiScenario({
        activeView: 'domain_roadmap',
        domainSlug: 'frontend',
        conceptSlug: 'fe-dom-events',
        activePath: makeActivePath({ domain_slug: 'backend' }),
        rec,
        advisor,
        discoveryCompleted: true,
        placementCompleted: true,
        learnedCount: 2,
        needsReviewCount: 0,
        isLockedByOtherGoal: true,
      }).scenarioId,
    ).toBe('locked_other_goal')

    expect(
      resolvePlumiScenario({
        activeView: 'domain_roadmap',
        domainSlug: 'backend',
        conceptSlug: 'net-internet',
        activePath: makeActivePath({
          path_mode: 'se_adaptive',
          goal_blueprint_slug: 'fresher-se-core',
          domain_slug: 'se_adaptive',
        }),
        rec: makeRec({
          se_phase: 'core_spine',
          recommended_action: {
            concept_slug: 'do-docker',
            title: 'Container Docker',
            tier: 2,
            learning_mode: 'Learn_New',
            reason_vi: 'Ưu tiên nhánh DevOps',
            target_domain_slug: 'devops',
          },
        }),
        advisor,
        discoveryCompleted: true,
        placementCompleted: true,
        learnedCount: 2,
        needsReviewCount: 0,
        isLockedByOtherGoal: false,
      }).scenarioId,
    ).toBe('se_cross_domain')

    expect(
      resolvePlumiScenario({
        activeView: 'domain_roadmap',
        domainSlug: 'backend',
        conceptSlug: 'net-internet',
        activePath: makeActivePath(),
        rec: makeRec({ status: 'completed', recommended_action: null }),
        advisor,
        discoveryCompleted: true,
        placementCompleted: true,
        learnedCount: 12,
        needsReviewCount: 0,
        isLockedByOtherGoal: false,
      }).scenarioId,
    ).toBe('completed')

    expect(buildPlumiTransitionNudge(rec, 2)?.badge).toBe('Mở khóa Đào sâu 5 tầng')

    // Interactive PlumiCompanionDock scenarios + Long Vietnamese title non-truncation audit
    vi.spyOn(api, 'apiGetV2Recommendation').mockResolvedValue(rec)
    vi.spyOn(api, 'apiGetFitAdvisor').mockResolvedValue(advisor)
    const notifySpy = vi.fn()

    const { rerender } = render(
      <PlumiCompanionDock
        activeView="domain_roadmap"
        domainSlug="backend"
        conceptSlug="be-auth-jwt"
        recDomainSlug="backend"
        activePath={makeActivePath()}
        discoveryCompleted
        placementCompleted
        learnedCount={2}
        needsReviewCount={0}
        initialRec={rec}
        progressVersion={0}
        onNavigateNextStep={vi.fn()}
        onOpenRoadmap={vi.fn()}
        onOpenHub={vi.fn()}
        onStartDiscovery={vi.fn()}
        onRequestSwitchGoal={vi.fn()}
        onProgressMutated={vi.fn()}
        onNotify={notifySpy}
      />,
    )

    // D-78 (v11.5) Plumi Kiểu 2 removes floating speech-nudge bubble and shows full non-truncated title inside popover
    expect(screen.queryByTestId('plumi-speech-nudge')).toBeNull()
    expect(screen.getByTestId('plumi-nudge-badge').textContent).toContain('Bước tiếp')

    fireEvent.click(screen.getByTestId('plumi-dock-toggle-btn'))
    expect(screen.getByTestId('plumi-companion-popover')).toHaveAttribute('data-scenario', 'active_guiding')
    expect(screen.queryByTestId('rl-orchestration-strip')).toBeNull()
    expect(screen.getByTestId('plumi-scenario-headline').textContent).toContain('Xác thực JWT, Refresh Token Rotation & Bảo mật Phiên đăng nhập Phân tán')
    expect(screen.getByTestId('plumi-scenario-headline').className).not.toContain('truncate')
    expect(screen.getByTestId('plumi-scenario-headline').className).toContain('whitespace-normal')
    expect(screen.getByTestId('plumi-scenario-guidance').className).not.toContain('line-clamp')
    expect(screen.getByTestId('plumi-step-1').tagName).toBe('BUTTON')
    expect(screen.getByTestId('plumi-step-2').tagName).toBe('LI')
    expect(screen.getByTestId('plumi-step-2').textContent).toContain('Mở khóa sau bước 1')
    expect(screen.getByTestId('plumi-alt-action-btn').textContent).toContain('Chiến lược Bộ nhớ đệm Redis')

    // Collapsible "Vì sao Plumi chọn bước này?"
    expect(screen.queryByTestId('plumi-why-factors-list')).toBeNull()
    fireEvent.click(screen.getByTestId('plumi-why-toggle-btn'))
    expect(screen.getByTestId('plumi-why-factors-list').textContent).toContain('Đã hoàn thành tiên quyết HTTP/HTTPS')
    fireEvent.click(screen.getByTestId('plumi-popover-close-btn'))

    // Ebbinghaus Review + Snooze error notification handling (Gate 3 P2 fix)
    const reviewRec = makeRec({
      recommended_action: {
        concept_slug: 'be-auth-jwt',
        title: 'Xác thực JWT',
        tier: 2,
        learning_mode: 'Spaced_Review',
        reason_vi: 'Độ bền nhớ giảm dưới 60%.',
        target_domain_slug: 'backend',
      },
      retention_alert: true,
    })
    vi.spyOn(api, 'apiSnoozeConceptReview').mockRejectedValueOnce(new Error('network'))
    vi.spyOn(api, 'apiGetV2Recommendation').mockResolvedValueOnce(reviewRec)

    rerender(
      <PlumiCompanionDock
        activeView="domain_roadmap"
        domainSlug="backend"
        conceptSlug="be-auth-jwt"
        recDomainSlug="backend"
        activePath={makeActivePath()}
        discoveryCompleted
        placementCompleted
        learnedCount={2}
        needsReviewCount={1}
        initialRec={reviewRec}
        progressVersion={1}
        onNavigateNextStep={vi.fn()}
        onOpenRoadmap={vi.fn()}
        onOpenHub={vi.fn()}
        onStartDiscovery={vi.fn()}
        onRequestSwitchGoal={vi.fn()}
        onProgressMutated={vi.fn()}
        onNotify={notifySpy}
      />,
    )

    fireEvent.click(screen.getByTestId('plumi-dock-toggle-btn'))
    await waitFor(() => {
      expect(screen.getByTestId('plumi-snooze-btn')).toBeInTheDocument()
    })
    fireEvent.click(screen.getByTestId('plumi-snooze-btn'))
    await waitFor(() => {
      expect(notifySpy).toHaveBeenCalledWith(
        'Không thể tạm hoãn ôn tập lúc này. Vui lòng thử lại.',
        'error',
      )
    })
    fireEvent.click(screen.getByTestId('plumi-popover-close-btn'))

    // Pivot Suggested + Fit Advisor Switch CTA
    const pivotAdvisor = makeAdvisor({
      should_suggest_pivot: true,
      pivot_reason_vi: 'Cân nhắc chuyển sang DevOps để phù hợp thế mạnh hiện tại.',
    })
    vi.spyOn(api, 'apiGetFitAdvisor').mockResolvedValueOnce(pivotAdvisor)
    vi.spyOn(api, 'apiGetV2Recommendation').mockResolvedValueOnce(rec)
    const switchSpy = vi.fn()

    rerender(
      <PlumiCompanionDock
        activeView="domain_roadmap"
        domainSlug="backend"
        conceptSlug="be-auth-jwt"
        recDomainSlug="backend"
        activePath={makeActivePath()}
        discoveryCompleted
        placementCompleted
        learnedCount={2}
        needsReviewCount={0}
        initialRec={rec}
        progressVersion={2}
        onNavigateNextStep={vi.fn()}
        onOpenRoadmap={vi.fn()}
        onOpenHub={vi.fn()}
        onStartDiscovery={vi.fn()}
        onRequestSwitchGoal={switchSpy}
        onProgressMutated={vi.fn()}
        onNotify={notifySpy}
      />,
    )

    await waitFor(() => {
      expect(screen.getByTestId('plumi-nudge-badge').textContent).toContain('Gợi ý điều chỉnh hướng học')
    })
    fireEvent.click(screen.getByTestId('plumi-dock-toggle-btn'))
    fireEvent.click(screen.getByTestId('plumi-pivot-switch-btn'))
    expect(switchSpy).toHaveBeenCalledWith('devops')

    // Focus Mode 8a (silent initial load; 3-stage bar inside popover)
    rerender(
      <PlumiCompanionDock
        activeView="playbook"
        domainSlug="backend"
        conceptSlug="be-auth-jwt"
        recDomainSlug="backend"
        activePath={makeActivePath()}
        discoveryCompleted
        placementCompleted
        learnedCount={2}
        needsReviewCount={0}
        initialRec={rec}
        progressVersion={2}
        onNavigateNextStep={vi.fn()}
        onOpenRoadmap={vi.fn()}
        onOpenHub={vi.fn()}
        onStartDiscovery={vi.fn()}
        onRequestSwitchGoal={switchSpy}
        onProgressMutated={vi.fn()}
        onNotify={notifySpy}
      />,
    )
    fireEvent.click(screen.getByTestId('plumi-dock-toggle-btn'))
    expect(screen.getByTestId('plumi-companion-popover')).toHaveAttribute('data-scenario', 'focus_in_progress')
    expect(screen.getByTestId('plumi-focus-stages')).toBeInTheDocument()

    // AiTutorRubricDrawer uses Brain icon cleanly with ZERO Plumi mascot
    render(
      <AiTutorRubricDrawer
        isOpen
        onClose={vi.fn()}
        conceptTitle="TCP/IP"
        graderSource="deterministic_rubric"
        stepScore={0.85}
        tutorFeedback={{ summary: 'Tốt', criteria_results: [] }}
        updatedCompetency={null}
        onCompleteAndReturn={vi.fn()}
      />,
    )
    expect(screen.getByTestId('scr14-ai-tutor-drawer').querySelector('[data-testid="plumora-mascot"]')).toBeNull()
  })

  it('scopes Hub (/domains) recommendation and Ebbinghaus badge to activePath domain rather than defaulting to backend', async () => {
    vi.spyOn(api, 'apiGetDiscoveryStatus').mockResolvedValue({
      completed: true,
      skipped: false,
      should_prompt_discovery: false,
      profile: null,
    })
    vi.spyOn(api, 'apiGetDomains').mockResolvedValue({
      domains: [
        {
          slug: 'backend',
          title: 'Backend Engineering',
          description: 'Backend',
          total_nodes: 12,
          shared_nodes_count: 6,
          graph_version: 1,
          user_summary: {
            surface_count: 0,
            applied_count: 0,
            deep_count: 1,
            mastery_count: 0,
            needs_review_count: 2,
            placement_completed: true,
          },
        },
        {
          slug: 'frontend',
          title: 'Frontend Engineering',
          description: 'Frontend',
          total_nodes: 10,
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
        },
      ],
      unique_needs_review_total: 0,
      due_review_items: [],
    })
    vi.spyOn(api, 'apiGetActiveLearningPath').mockResolvedValue({
      has_active_goal: true,
      active_path: makeActivePath({ domain_slug: 'frontend', goal_blueprint_slug: 'frontend-specialist' }),
    })
    vi.spyOn(api, 'apiGetGoalBlueprints').mockResolvedValue({ blueprints: [] })
    vi.spyOn(api, 'apiGetNotifications').mockResolvedValue({
      unread_count: 0,
      total: 0,
      notifications: [],
    })
    vi.spyOn(api, 'apiGetFitAdvisor').mockResolvedValue(makeAdvisor())
    const recSpy = vi.spyOn(api, 'apiGetV2Recommendation').mockResolvedValue(
      makeRec({
        domain_slug: 'frontend',
        recommended_action: {
          concept_slug: 'fe-dom-events',
          title: 'DOM & Browser Events',
          tier: 1,
          learning_mode: 'Learn_New',
          reason_vi: 'Khởi đầu Frontend.',
          target_domain_slug: 'frontend',
        },
      }),
    )

    render(
      <LearnerAppShell
        user={{ id: 'u-scope', username: 'hieu2', display_name: 'Hieu 2', role: 'learner', state_version: 1 }}
        activeView="domains"
        onNavigate={vi.fn()}
        onLogout={vi.fn().mockResolvedValue(undefined)}
      />,
    )

    await waitFor(() => {
      expect(screen.getByTestId('scr09-multi-domain-hub')).toBeInTheDocument()
    })
    await waitFor(() => {
      expect(recSpy).toHaveBeenCalled()
    })
    expect(recSpy.mock.calls.every((args) => args[0] === 'frontend')).toBe(true)
    expect(screen.queryByTestId('plumi-status-dot')).toBeNull()
  })
})
