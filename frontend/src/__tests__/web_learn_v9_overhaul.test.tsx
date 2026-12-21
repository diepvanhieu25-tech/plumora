import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as api from '../api'
import { DepthProbeQuestionCard } from '../components/assessment/DepthProbeQuestionCard'
import { InteractiveReviewLabPanel } from '../components/assessment/InteractiveReviewLabPanel'
import { DepthProbeSummaryCard } from '../components/assessment/DepthProbeSummaryCard'
import { DomainHubCard } from '../components/learner/DomainHubCard'
import { ActiveMissionHero } from '../components/learner/ActiveMissionHero'
import { QuickZpdFeedbackBar } from '../components/learner/QuickZpdFeedbackBar'
import { ExpertRubricEditorPanel } from '../components/expert/ExpertRubricEditorPanel'
import { PlaybookQuickCheckPanel } from '../components/learner/PlaybookQuickCheckPanel'
import { CodeSandboxPage } from '../pages/learner/CodeSandboxPage'
import { DepthProbePage } from '../pages/learner/DepthProbePage'
import { MultiDomainHubPage } from '../pages/learner/MultiDomainHubPage'
import { MultiDomainRoadmapPage } from '../pages/learner/MultiDomainRoadmapPage'
import { ExpertCodeChallengesPage } from '../pages/expert/ExpertCodeChallengesPage'
import { LearnerAppShell } from '../shells/LearnerAppShell'
import type {
  CodeChallengeOut,
  DepthStepItem,
  DomainListItem,
  UserLearningPathResponse,
} from '../types'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('Web Learn v9.0 Comprehensive Overhaul (D-60)', () => {
  it('MultiDomainHubPage enforces Single Active Goal locking and preselects target blueprint on switch request', async () => {
    vi.spyOn(api, 'apiGetDomains').mockResolvedValue({
      unique_concepts_total: 33,
      unique_learned_total: 3,
      unique_proficient_total: 2,
      unique_needs_review_total: 1,
      avg_retention_ebbinghaus: 0.88,
      due_review_items: [
        {
          domain_slug: 'backend',
          concept_slug: 'net-internet',
          title: 'HTTP & Mạng Internet',
          retention_ebbinghaus: 0.42,
        },
      ],
      domains: [
        {
          slug: 'backend',
          title: 'Kỹ thuật Backend',
          description: 'API & Transaction',
          total_nodes: 12,
          shared_nodes_count: 5,
          graph_version: 1,
          user_summary: {
            placement_completed: false,
            surface_count: 1,
            applied_count: 0,
            deep_count: 2,
            mastery_count: 0,
            needs_review_count: 1,
          },
        },
        {
          slug: 'frontend',
          title: 'Kỹ thuật Frontend',
          description: 'DOM & React',
          total_nodes: 9,
          shared_nodes_count: 3,
          graph_version: 1,
          user_summary: {
            placement_completed: false,
            surface_count: 0,
            applied_count: 0,
            deep_count: 0,
            mastery_count: 0,
            needs_review_count: 0,
          },
        },
      ],
    })
    vi.spyOn(api, 'apiGetGoalBlueprints').mockResolvedValue({
      blueprints: [
        {
          slug: 'backend-api-reliability',
          title: 'Lộ trình Kỹ sư Backend',
          description: 'Backend API & DB',
          target_role: 'Backend Engineer',
          primary_domain_slug: 'backend',
          goal_nodes: ['sec-authn'],
          default_weekly_minutes: 180,
        },
        {
          slug: 'frontend-react-resilience',
          title: 'Lộ trình Kỹ sư Frontend',
          description: 'React & Web Performance',
          target_role: 'Frontend Engineer',
          primary_domain_slug: 'frontend',
          goal_nodes: ['fe-dom-events'],
          default_weekly_minutes: 180,
        },
      ],
    })
    vi.spyOn(api, 'apiGetActiveLearningPath').mockResolvedValue({
      has_active_goal: true,
      active_path: {
        domain_slug: 'backend',
        goal_blueprint_slug: 'backend-api-reliability',
        goal_type: 'target_concept',
        target_concept_slugs: ['sec-authn'],
        goal_subgraph_slugs: ['net-internet', 'sec-authn'],
        weekly_minutes: 180,
        active_graph_version: 1,
        status: 'active',
        goal_nodes_total: 2,
        goal_nodes_deep_or_more: 1,
        goal_nodes_mastered: 0,
        progress_pct: 50,
      },
    })

    render(
      <MultiDomainHubPage
        onSelectDomainRoadmap={vi.fn()}
        onStartPlacement={vi.fn()}
        onStartReview={vi.fn()}
      />,
    )

    await waitFor(() => {
      expect(screen.getByTestId('domain-card-backend')).toBeInTheDocument()
      expect(screen.getByTestId('domain-card-frontend')).toBeInTheDocument()
    })

    const switchBtn = screen.getByTestId('switch-goal-frontend')
    expect(switchBtn).toHaveTextContent('Đổi sang mục tiêu này')
    fireEvent.click(switchBtn)

    await waitFor(() => {
      expect(screen.getByTestId('goal-change-modal')).toBeInTheDocument()
    })
    // Preselected blueprint button matches frontend blueprint
    const feBtn = screen.getByRole('button', { name: /Lộ trình Kỹ sư Frontend/i })
    expect(feBtn).toHaveAttribute('aria-pressed', 'true')
  })

  it('DepthProbeQuestionCard blocks numeric spam like 1234567890 and displays grading spinner', () => {
    const stepItem: DepthStepItem = {
      question_id: 'q-tier3',
      depth_tier: 3,
      task_type: 'troubleshooting',
      prompt: '[Tầng 3 — Xử lý Sự cố] Hệ thống bị dead-lock khi cập nhật đồng thời hai tài khoản.',
      options: null,
      rubric_summary: [{ name: 'Phát hiện nguyên nhân', weight: 1.0 }],
    }

    const { rerender } = render(
      <DepthProbeQuestionCard
        stepItem={stepItem}
        isSpacedReview={false}
        isMcq={false}
        selectedOption=""
        onSelectOption={vi.fn()}
        writtenExplanation="1234567890"
        onWrittenExplanationChange={vi.fn()}
        mcqFeedback={null}
        canSubmit
        submitting={false}
        onContinueAfterMcq={vi.fn()}
        onRequestAbandon={vi.fn()}
        onSubmit={vi.fn()}
      />,
    )

    // Redundant prefix is stripped
    expect(screen.queryByText(/\[Tầng 3 — Xử lý Sự cố\]/)).toBeNull()
    expect(screen.getByTestId('explanation-validation-error')).toBeInTheDocument()
    expect(screen.getByTestId('submit-depth-answer-btn')).toBeDisabled()

    rerender(
      <DepthProbeQuestionCard
        stepItem={stepItem}
        isSpacedReview={false}
        isMcq={false}
        selectedOption=""
        onSelectOption={vi.fn()}
        writtenExplanation="Cần khóa các hàng theo thứ tự id tăng dần để loại bỏ chu trình chờ giữa hai transaction."
        onWrittenExplanationChange={vi.fn()}
        mcqFeedback={null}
        canSubmit
        submitting
        onContinueAfterMcq={vi.fn()}
        onRequestAbandon={vi.fn()}
        onSubmit={vi.fn()}
      />,
    )

    expect(screen.getByTestId('grading-in-progress-banner')).toBeInTheDocument()
    expect(screen.getByTestId('submit-depth-answer-btn')).toBeDisabled()
  })

  it('DepthProbePage renders completion summary directly on Tier 5 completion without forcing AiTutorRubricDrawer open', async () => {
    vi.spyOn(api, 'apiGetConceptPlaybook').mockResolvedValue({
      domain_slug: 'backend',
      domain_title: 'Kỹ thuật Backend',
      node: {
        node_idx: 0,
        slug: 'net-internet',
        title: 'HTTP & Mạng Internet',
        tier: 1,
        is_shared: false,
        prerequisites: [],
        lesson_markdown: '# HTTP',
        depth_level_norm: 0.75,
        depth_label: 'Deep',
        confidence: 0.9,
        stability_s: 3.0,
        retention_ebbinghaus: 1.0,
        is_eligible: true,
        needs_review: false,
        code_practice_score: 0,
        has_code_challenge: true,
        playbook_completed: true,
      },
    })
    vi.spyOn(api, 'apiStartAssessmentV2').mockResolvedValue({
      session_id: 'sess-t5',
      concept_slug: 'net-internet',
      session_mode: 'depth_probe',
      current_depth_tier: 5,
      step_item: {
        question_id: 'q-t5',
        depth_tier: 5,
        task_type: 'teach_back',
        prompt: 'Giải thích cơ chế TCP handshake và TLS termination.',
        options: null,
        rubric_summary: [{ name: 'Cơ chế cốt lõi', weight: 1.0 }],
      },
    })
    vi.spyOn(api, 'apiSubmitAssessmentV2').mockResolvedValue({
      attempt_id: 'att-t5',
      idempotent_replay: false,
      step_score: 0.92,
      step_passed: true,
      grader_source: 'llm_gateway',
      session_status: 'completed',
      next_depth_tier: null,
      next_step_item: null,
      concept_completed_now: false,
      unlocked_concepts: [],
      updated_competency: {
        depth_level_norm: 0.75,
        depth_label: 'Deep',
        confidence: 0.92,
        stability_s: 4.2,
        retention_ebbinghaus: 1.0,
      },
      tutor_feedback: {
        summary: 'Giải thích rõ ràng quá trình bắt tay 3 bước và vai trò TLS.',
        criteria_results: [
          { name: 'Cơ chế cốt lõi', score: 0.92, feedback: 'Chính xác' },
        ],
      },
    })

    render(
      <DepthProbePage
        domainSlug="backend"
        conceptSlug="net-internet"
        sessionMode="depth_probe"
        onBackToRoadmap={vi.fn()}
      />,
    )

    await waitFor(() => {
      expect(screen.getByLabelText(/Phân tích Kỹ thuật/i)).toBeInTheDocument()
    })

    fireEvent.change(screen.getByLabelText(/Phân tích Kỹ thuật/i), {
      target: {
        value:
          'TCP dùng SYN, SYN-ACK, ACK để thiết lập kết nối tin cậy hai chiều trước khi TLS bắt tay mã hóa khóa phiên.',
      },
    })
    fireEvent.click(screen.getByTestId('submit-depth-answer-btn'))

    await waitFor(() => {
      expect(screen.getByTestId('assessment-session-summary')).toBeInTheDocument()
    })
    expect(screen.getByTestId('summary-open-tutor-btn')).toBeInTheDocument()
    // Drawer stays closed until user clicks "Xem chi tiết nhận xét Gia sư AI"
    expect(screen.queryByTestId('scr14-ai-tutor-drawer')).toBeNull()
  })

  it('CodeSandboxPage shows Expected vs Actual diff on FAIL and stays on green Console until user clicks open-lab-outcome-btn on 100% PASS', async () => {
    const challenge: CodeChallengeOut = {
      challenge_id: 'ch-fe-1',
      concept_slug: 'fe-dom-events',
      title: 'Tối ưu Event Delegation',
      language: 'javascript',
      lab_type: 'code_fix',
      prompt: 'Sửa hàm đếm click theo event delegation.',
      buggy_starter_code: 'function countClicks(items) { return 0; }',
      public_test_cases: [{ name: 'test_basic', call: 'countClicks(["a", "b"])', expected: 2 }],
      timeout_ms: 2000,
      memory_limit_mb: 128,
      is_locked: false,
      current_depth_norm: 0.75,
    }
    vi.spyOn(api, 'apiGetCodeChallenge').mockResolvedValue(challenge)
    vi.spyOn(api, 'apiGetV2Recommendation').mockResolvedValue({
      domain_slug: 'frontend',
      status: 'active',
      recommended_action: null,
      planned_next_steps: [],
      decision_factors: [],
      policy_source: 'rl',
      state_source: 'db',
      guardrail_applied: false,
      retention_alert: false,
      checkpoint_sha256: 'abc',
    })

    const submitSpy = vi.spyOn(api, 'apiSubmitCodeSandbox')
    submitSpy.mockResolvedValueOnce({
      attempt_id: 'run-fail-1',
      idempotent_replay: false,
      passed_tests: 0,
      total_tests: 1,
      code_score: 0,
      runtime_ms: 14,
      memory_kb: 4120,
      test_results: [
        {
          name: 'test_basic',
          passed: false,
          call: 'countClicks(["a", "b"])',
          expected: 2,
          actual: 0,
        },
      ],
      updated_competency: {
        depth_level_norm: 0.75,
        depth_label: 'Deep',
        confidence: 0.85,
        stability_s: 3.0,
        retention_ebbinghaus: 1.0,
      },
    })
    submitSpy.mockResolvedValueOnce({
      attempt_id: 'run-pass-2',
      idempotent_replay: false,
      passed_tests: 1,
      total_tests: 1,
      code_score: 1.0,
      runtime_ms: 12,
      memory_kb: 4096,
      test_results: [{ name: 'test_basic', passed: true }],
      updated_competency: {
        depth_level_norm: 1.0,
        depth_label: 'Mastery',
        confidence: 0.95,
        stability_s: 6.0,
        retention_ebbinghaus: 1.0,
      },
    })

    const onNotify = vi.fn()
    render(
      <CodeSandboxPage
        domainSlug="frontend"
        conceptSlug="fe-dom-events"
        onBackToRoadmap={vi.fn()}
        onNotify={onNotify}
      />,
    )

    await waitFor(() => {
      expect(screen.getByTestId('run-code-sandbox-btn')).toBeInTheDocument()
      expect(screen.getByTestId('run-code-sandbox-btn')).not.toBeDisabled()
    })

    // First run -> FAIL diff shown inline without duplicate toast (Plumora v11.1 #14)
    fireEvent.click(screen.getByTestId('run-code-sandbox-btn'))
    await waitFor(() => {
      expect(screen.getByTestId('sandbox-run-count')).toHaveTextContent('Lần chạy #1')
    })
    expect(screen.getByText(/Kỳ vọng:/)).toBeInTheDocument()
    expect(screen.getByText(/Thực tế:/)).toBeInTheDocument()
    expect(onNotify).not.toHaveBeenCalled()

    // Second run -> 100% PASS keeps green Console open and reveals inline open-lab-outcome-btn
    fireEvent.click(screen.getByTestId('run-code-sandbox-btn'))
    await waitFor(() => {
      expect(screen.getByTestId('open-lab-outcome-btn')).toBeInTheDocument()
    })
    expect(screen.queryByTestId('lab-completion-modal')).toBeNull()
    expect(screen.queryByTestId('lab-outcome-view')).toBeNull()
    expect(onNotify).not.toHaveBeenCalled()

    fireEvent.click(screen.getByTestId('open-lab-outcome-btn'))
    expect(screen.getByTestId('lab-outcome-view')).toBeInTheDocument()
  })

  it('InteractiveReviewLabPanel allows line selection, cause selection, anti-spam validation, and submits review', async () => {
    const prChallenge: CodeChallengeOut = {
      challenge_id: 'ch-sec-1',
      concept_slug: 'sec-authn',
      title: 'JWT Auth PR Review',
      language: 'python',
      lab_type: 'pr_review',
      prompt: 'Rà soát lỗ hổng JWT.',
      buggy_starter_code: '# code',
      public_test_cases: [],
      timeout_ms: 2000,
      memory_limit_mb: 128,
      lab_config: {
        artifact_filename: 'auth_middleware.py',
        artifact_lines: [
          'def verify(token):',
          "    alg = header.get('alg', 'none')",
          "    return jwt.decode(token, key, algorithms=[alg], options={'verify_exp': False})",
        ],
        root_cause_options: [
          { id: 'alg_none', label: 'Tin cậy header alg và tắt verify_exp' },
          { id: 'minor_style', label: 'Đặt tên biến ngắn' },
        ],
      },
    }

    const reviewSpy = vi.spyOn(api, 'apiSubmitEngineeringLabReview').mockResolvedValue({
      attempt_id: 'rev-1',
      idempotent_replay: false,
      passed: true,
      total_score: 0.9,
      line_score: 1.0,
      cause_score: 1.0,
      rubric_score: 0.75,
      grader_source: 'deterministic_rubric',
      line_feedback: { matched: [2, 3], missed: [], extra: [] },
      cause_feedback: { matched: ['alg_none'], missed: [], extra: [] },
      tutor_feedback: {
        summary: 'Khoanh vùng chính xác lỗ hổng JWT.',
        criteria_results: [{ name: 'Algorithm allowlist', score: 0.75, feedback: 'Tốt' }],
      },
      updated_competency: {
        depth_level_norm: 1.0,
        depth_label: 'Mastery',
        confidence: 0.95,
        stability_s: 6.0,
        retention_ebbinghaus: 1.0,
      },
    })

    const onSubmitted = vi.fn()
    render(
      <InteractiveReviewLabPanel
        domainSlug="backend"
        conceptSlug="sec-authn"
        challenge={prChallenge}
        isLocked={false}
        openedAtMs={Date.now() - 1000}
        onSubmitted={onSubmitted}
      />,
    )

    fireEvent.click(screen.getByTestId('review-line-2'))
    fireEvent.click(screen.getByTestId('review-line-3'))
    fireEvent.click(screen.getByTestId('review-cause-alg_none'))

    fireEvent.change(screen.getByTestId('review-explanation-input'), {
      target: {
        value: 'Cần khóa cứng algorithms=[RS256] và bật verify_exp=True để chặn bypass xác thực JWT.',
      },
    })

    const submitBtn = screen.getByTestId('run-code-sandbox-btn')
    expect(submitBtn).not.toBeDisabled()
    fireEvent.click(submitBtn)

    await waitFor(() => {
      expect(reviewSpy).toHaveBeenCalledTimes(1)
      expect(screen.getByTestId('review-lab-feedback')).toBeInTheDocument()
    })
    expect(onSubmitted).toHaveBeenCalled()
  })

  it('shows Step 2 Adaptive Placement CTAs on Hub & Roadmap when unplaced, hides nav-discovery-btn after completion, and hides Playbook section hints until completed', async () => {
    const unplacedDomain: DomainListItem = {
      slug: 'backend',
      title: 'Kỹ thuật Backend',
      description: 'API & DB',
      total_nodes: 12,
      shared_nodes_count: 5,
      graph_version: 1,
      user_summary: {
        placement_completed: false,
        surface_count: 0,
        applied_count: 0,
        deep_count: 0,
        mastery_count: 0,
        needs_review_count: 0,
      },
    }
    vi.spyOn(api, 'apiGetV2Recommendation').mockResolvedValue({
      domain_slug: 'backend',
      status: 'active',
      recommended_action: null,
      planned_next_steps: [],
      decision_factors: [],
      policy_source: 'rl',
      state_source: 'db',
      guardrail_applied: false,
      retention_alert: false,
      checkpoint_sha256: 'abc',
    })
    vi.spyOn(api, 'apiGetDomainRoadmap').mockResolvedValue({
      domain_slug: 'backend',
      domain_title: 'Kỹ thuật Backend',
      graph_version: 1,
      nodes: [
        {
          node_idx: 0,
          slug: 'net-internet',
          title: 'HTTP & Mạng',
          tier: 1,
          is_shared: false,
          prerequisites: [],
          lesson_markdown: '# Net',
          depth_level_norm: 0,
          depth_label: 'Untested',
          confidence: 0,
          stability_s: 3,
          retention_ebbinghaus: 1,
          is_eligible: true,
          needs_review: false,
          code_practice_score: 0,
          playbook_completed: false,
        },
      ],
    })
    vi.spyOn(api, 'apiGetLearningPath').mockResolvedValue(null as never)
    vi.spyOn(api, 'apiGetGoalBlueprints').mockResolvedValue({ blueprints: [] })
    vi.spyOn(api, 'apiGetActiveLearningPath').mockResolvedValue({ has_active_goal: false, active_path: null })
    vi.spyOn(api, 'apiGetGoalBlueprints').mockResolvedValue({ blueprints: [] })
    vi.spyOn(api, 'apiGetDomains').mockResolvedValue({ domains: [unplacedDomain] })

    const onHeroPlacement = vi.fn()
    const unplacedActivePath: UserLearningPathResponse = {
      domain_slug: 'backend',
      goal_blueprint_slug: 'backend-system-design',
      goal_type: 'target_concept',
      path_mode: 'focused_domain',
      target_concept_slugs: ['net-internet'],
      goal_subgraph_slugs: ['net-internet'],
      weekly_minutes: 180,
      active_graph_version: 1,
      status: 'active',
      goal_nodes_total: 12,
      goal_nodes_deep_or_more: 0,
      goal_nodes_mastered: 0,
      progress_pct: 0,
    }
    const { rerender } = render(
      <ActiveMissionHero
        domains={[unplacedDomain]}
        totalProficient={0}
        totalNodes={33}
        needsReview={0}
        activePath={unplacedActivePath}
        discoveryCompleted
        onSelectDomainRoadmap={vi.fn()}
        onStartPlacement={onHeroPlacement}
      />,
    )
    const heroBtn = screen.getByTestId('hero-start-placement-btn')
    expect(heroBtn).toHaveTextContent('Bước 2: Định vị Đầu vào')
    fireEvent.click(heroBtn)
    expect(onHeroPlacement).toHaveBeenCalledWith('backend')

    rerender(
      <ActiveMissionHero
        domains={[{ ...unplacedDomain, user_summary: { ...unplacedDomain.user_summary, placement_completed: true } }]}
        totalProficient={0}
        totalNodes={33}
        needsReview={0}
        activePath={unplacedActivePath}
        discoveryCompleted
        onSelectDomainRoadmap={vi.fn()}
        onStartPlacement={onHeroPlacement}
      />,
    )
    expect(screen.queryByTestId('hero-start-placement-btn')).toBeNull()

    const onRoadmapPlacement = vi.fn()
    render(
      <MultiDomainRoadmapPage
        domainSlug="backend"
        onBackToHub={vi.fn()}
        onOpenPlaybook={vi.fn()}
        onStartDepthProbe={vi.fn()}
        onStartCodeSandbox={vi.fn()}
        onStartReview={vi.fn()}
        onStartPlacement={onRoadmapPlacement}
      />,
    )
    await waitFor(() => {
      expect(screen.getByTestId('roadmap-start-placement-banner')).toBeInTheDocument()
    })
    fireEvent.click(screen.getByTestId('roadmap-start-placement-btn'))
    expect(onRoadmapPlacement).toHaveBeenCalledWith('backend')

    cleanup()

    // LearnerAppShell hides nav-discovery-btn ("Hồ sơ năng lực") once completed
    vi.spyOn(api, 'apiGetDiscoveryStatus').mockResolvedValue({
      completed: true,
      skipped: false,
      should_prompt_discovery: false,
      profile: null,
    })
    vi.spyOn(api, 'apiGetNotifications').mockResolvedValue({
      unread_count: 0,
      total: 0,
      notifications: [],
    })
    render(
      <LearnerAppShell
        user={{ id: 'u-1', username: 'hieu', display_name: 'Hieu', state_version: 1 }}
        activeView="domains"
        onNavigate={vi.fn()}
        onLogout={vi.fn().mockResolvedValue(undefined)}
      />,
    )
    await waitFor(() => {
      expect(api.apiGetDiscoveryStatus).toHaveBeenCalled()
    })
    expect(screen.queryByTestId('nav-discovery-btn')).toBeNull()

    // PlaybookQuickCheckPanel hides "Liên quan:" section badge before completion
    const checks = [
      {
        id: 'mc-1',
        review_section: '2. Cơ chế Hoạt động Tầng sâu',
        prompt: 'Câu hỏi kiểm tra',
        options: { A: 'Lựa chọn A', B: 'Lựa chọn B' },
      },
    ]
    const { rerender: rerenderQc } = render(
      <PlaybookQuickCheckPanel
        microChecks={checks}
        selectedAnswers={{}}
        onSelectAnswer={vi.fn()}
        isPlaybookCompleted={false}
        submitting={false}
        cooldownSeconds={0}
        errorFeedback={null}
        onSubmit={vi.fn()}
      />,
    )
    expect(screen.queryByText(/Liên quan:/)).toBeNull()

    rerenderQc(
      <PlaybookQuickCheckPanel
        microChecks={checks}
        selectedAnswers={{ 'mc-1': 'A' }}
        onSelectAnswer={vi.fn()}
        isPlaybookCompleted
        explanations={{ 'mc-1': 'Giải thích sau khi hoàn thành' }}
        submitting={false}
        cooldownSeconds={0}
        errorFeedback={null}
        onSubmit={vi.fn()}
      />,
    )
    expect(screen.getByText(/Liên quan:/)).toBeInTheDocument()
  })

  it('enforces ZPD soft-gate, single AI Tutor button, completed guard, Tier 3 retry draft retention, and hides sandbox toggle on pure PR Review', async () => {
    vi.spyOn(api, 'apiGetConceptPlaybook').mockResolvedValue({
      domain_slug: 'frontend',
      node: {
        slug: 'fe-dom-events',
        title: 'Event Delegation & DOM',
        tier: 2,
        is_shared: false,
        prerequisites: [],
        lesson_markdown: '## 1. Test',
        is_eligible: true,
        depth_level_norm: 0.75,
        depth_label: 'Deep Understanding',
        retention_ebbinghaus: 0.95,
        stability_s: 5,
        needs_review: false,
        has_code_challenge: true,
      },
    } as never)
    vi.spyOn(api, 'apiGetV2Recommendation').mockResolvedValue({
      domain_slug: 'frontend',
      status: 'active',
      recommended_action: null,
      planned_next_steps: [],
      decision_factors: [],
      policy_source: 'rl',
      state_source: 'db',
      guardrail_applied: false,
      retention_alert: false,
      checkpoint_sha256: 'abc',
    })

    // 1. Tier 3 retry keeps learner draft text & renders retry-attempt-banner, then completion shows 1 tutor btn + ZPD soft-gate
    const tier3Q: DepthStepItem = {
      question_id: 'q-retry-t3',
      depth_tier: 3,
      task_type: 'code_review',
      prompt: 'Phân tích rò rỉ listener trên DOM.',
      options: null,
      rubric_summary: [{ name: 'Cleanup listener', weight: 1.0 }],
    }
    vi.spyOn(api, 'apiStartAssessmentV2').mockResolvedValue({
      session_id: 'sess-retry-1',
      concept_slug: 'fe-dom-events',
      session_mode: 'depth_probe',
      current_depth_tier: 3,
      step_item: tier3Q,
      attempts_used_at_tier: 0,
      max_attempts_at_tier: 2,
    })
    const submitSpy = vi.spyOn(api, 'apiSubmitAssessmentV2')
    submitSpy.mockResolvedValueOnce({
      attempt_id: 'att-miss-1',
      idempotent_replay: false,
      step_score: 0.5,
      step_passed: false,
      grader_source: 'deterministic_fallback',
      session_status: 'active',
      next_depth_tier: 3,
      next_step_item: tier3Q,
      attempts_used_at_tier: 1,
      max_attempts_at_tier: 2,
      updated_competency: {
        depth_level_norm: 0.5,
        depth_label: 'Applied',
        confidence: 0.7,
        stability_s: 4,
        retention_ebbinghaus: 1,
      },
      tutor_feedback: {
        summary: 'Hãy giải thích thêm về removeEventListener khi unmount.',
        criteria_results: [],
      },
    })
    submitSpy.mockResolvedValueOnce({
      attempt_id: 'att-pass-2',
      idempotent_replay: false,
      step_score: 1.0,
      step_passed: true,
      grader_source: 'llm_rubric',
      session_status: 'completed',
      next_depth_tier: null,
      next_step_item: null,
      attempts_used_at_tier: 0,
      max_attempts_at_tier: 2,
      updated_competency: {
        depth_level_norm: 0.75,
        depth_label: 'Deep Understanding',
        confidence: 0.9,
        stability_s: 8,
        retention_ebbinghaus: 1,
      },
      tutor_feedback: {
        summary: 'Giải thích rất chính xác!',
        criteria_results: [],
      },
    })
    const zpdSpy = vi.spyOn(api, 'apiSubmitZpdFeedback').mockResolvedValue({
      attempt_id: 'att-pass-2',
      zpd_feedback: 'just_right',
    })

    render(
      <DepthProbePage
        domainSlug="frontend"
        conceptSlug="fe-dom-events"
        sessionMode="depth_probe"
        onBackToRoadmap={vi.fn()}
      />,
    )
    await waitFor(() => {
      expect(screen.getByTestId('depth-attempt-badge')).toHaveTextContent('Lần thử 1/2')
    })

    const initialAnswer =
      'Cần gỡ bỏ event listener trong cleanup effect để tránh giữ tham chiếu bộ nhớ ngoài ý muốn.'
    fireEvent.change(screen.getByLabelText(/Phân tích Kỹ thuật/i), {
      target: { value: initialAnswer },
    })
    fireEvent.click(screen.getByTestId('submit-depth-answer-btn'))

    await waitFor(() => {
      const hasInline =
        screen.queryByTestId('inline-retry-tutor-feedback') ??
        screen.queryByTestId('retry-attempt-banner')
      expect(hasInline).not.toBeNull()
    })
    expect(screen.getByTestId('depth-attempt-badge')).toHaveTextContent('Lần thử 2/2')
    // Draft preserved cleanly!
    expect((screen.getByLabelText(/Phân tích Kỹ thuật/i) as HTMLTextAreaElement).value).toBe(
      initialAnswer,
    )

    fireEvent.click(screen.getByTestId('submit-depth-answer-btn'))
    await waitFor(() => {
      expect(screen.getByTestId('assessment-session-summary')).toBeInTheDocument()
    })
    // Exactly 1 AI Tutor button when finished
    expect(screen.getByTestId('summary-open-tutor-btn')).toBeInTheDocument()
    expect(screen.queryByTestId('sidebar-open-tutor-btn')).toBeNull()
    expect(screen.queryByText(/^Nhận xét Gia sư AI$/)).toBeNull()

    // Optional 1-click ZPD bar submits cleanly WITHOUT locking exit navigation buttons (Mục 7)
    const exitBtn = screen.getByRole('button', { name: 'Quay về Bản đồ Lộ trình' })
    expect(exitBtn).not.toBeDisabled()
    expect(screen.getByTestId('zpd-skip-btn')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('zpd-btn-just_right'))
    await waitFor(() => {
      expect(zpdSpy).toHaveBeenCalledWith('att-pass-2', 'just_right')
    })

    cleanup()

    // 2. Completed 5-Depth guard shows completed summary + force_restart button
    vi.spyOn(api, 'apiStartAssessmentV2').mockResolvedValueOnce({
      session_id: 'sess-done-5',
      concept_slug: 'fe-dom-events',
      session_mode: 'depth_probe',
      current_depth_tier: 5,
      step_item: null,
      already_completed: true,
      session_status: 'completed',
      updated_competency: {
        depth_level_norm: 0.75,
        depth_label: 'Deep Understanding',
        confidence: 0.9,
        stability_s: 8,
        retention_ebbinghaus: 1,
      },
    })
    render(
      <DepthProbePage
        domainSlug="frontend"
        conceptSlug="fe-dom-events"
        sessionMode="depth_probe"
        onBackToRoadmap={vi.fn()}
      />,
    )
    await waitFor(() => {
      expect(screen.getByTestId('depth-probe-restart-practice-btn')).toBeInTheDocument()
    })

    cleanup()

    // 3. Pure PR Review hides switch-to-code-sandbox-btn on CodeSandboxPage
    vi.spyOn(api, 'apiGetCodeChallenge').mockResolvedValue({
      challenge_id: 'ch-pr-only',
      concept_slug: 'sec-authn',
      title: 'JWT PR Review Only',
      language: 'python',
      lab_type: 'pr_review',
      prompt: 'Review JWT.',
      buggy_starter_code: '# placeholder',
      public_test_cases: [],
      timeout_ms: 2000,
      memory_limit_mb: 128,
      lab_config: {
        artifact_filename: 'auth.py',
        artifact_lines: ['def verify(t):', '    return True'],
        root_cause_options: [
          { id: 'c1', label: 'Opt 1' },
          { id: 'c2', label: 'Opt 2' },
        ],
        allow_code_sandbox_fallback: false,
      },
    })
    render(<CodeSandboxPage domainSlug="backend" conceptSlug="sec-authn" onBackToRoadmap={vi.fn()} />)
    await waitFor(() => {
      expect(screen.getByTestId('interactive-review-lab-panel')).toBeInTheDocument()
    })
    expect(screen.queryByTestId('switch-to-code-sandbox-btn')).toBeNull()

    cleanup()

    // 4. ExpertCodeChallengesPage renders ExpertReviewLabConfigPanel for lab_type='pr_review'
    vi.spyOn(api, 'apiExpertListDomains').mockResolvedValue({
      domains: [
        {
          slug: 'backend',
          title: 'Backend',
          description: '',
          is_published: true,
          lifecycle_status: 'published',
          graph_version: 1,
          content_version: 1,
          node_count: 1,
        },
      ],
    })
    vi.spyOn(api, 'apiExpertGetDomainGraph').mockResolvedValue({
      domain_slug: 'backend',
      title: 'Backend',
      description: '',
      graph_version: 1,
      nodes: [
        {
          node_idx: 0,
          slug: 'sec-authn',
          title: 'JWT Auth',
          tier: 2,
          is_shared: false,
          prerequisites: [],
          lesson_markdown: '## 1.',
          question_counts_by_tier: {},
          has_code_challenge: true,
        },
      ],
      edges: [],
    })
    vi.spyOn(api, 'apiExpertListCodeChallenges').mockResolvedValue({
      concept_slug: 'sec-authn',
      challenges: [
        {
          id: 'ch-1',
          concept_slug: 'sec-authn',
          title: 'JWT Review',
          language: 'python',
          lab_type: 'pr_review',
          lab_config: {
            artifact_filename: 'auth.py',
            artifact_lines: ['def verify():', '    pass'],
            buggy_lines: [2],
            root_cause_options: [
              { id: 'a', label: 'A' },
              { id: 'b', label: 'B' },
            ],
            correct_causes: ['a'],
            rubric_criteria: [{ name: 'C1', weight: 1, required_keywords: ['pass'] }],
            reference_explanation: 'Fix pass.',
            allow_code_sandbox_fallback: false,
          },
          prompt: 'Review auth.',
          buggy_starter_code: '# code',
          solution_code: '# sol',
          test_cases: [],
          timeout_ms: 2000,
          memory_limit_mb: 128,
          setup_sql: null,
          is_active: true,
          version: 1,
        },
      ],
    })
    render(<ExpertCodeChallengesPage />)
    await waitFor(() => {
      expect(screen.getByTestId('expert-review-lab-config-panel')).toBeInTheDocument()
    })

    cleanup()

    // 5. Follow-up 7-item fixes: Hub status filters, domain tags, no standalone header tab, Tier 5 ceiling warning, CMS ref copy above Rubric, optional ZPD skip
    vi.spyOn(api, 'apiGetDomains').mockResolvedValue({
      unique_concepts_total: 33,
      unique_learned_total: 1,
      unique_proficient_total: 1,
      unique_needs_review_total: 0,
      avg_retention_ebbinghaus: 0.9,
      due_review_items: [],
      domains: [
        {
          slug: 'backend',
          title: 'Kỹ thuật Backend',
          description: 'API & Transaction',
          total_nodes: 12,
          shared_nodes_count: 5,
          graph_version: 1,
          user_summary: {
            placement_completed: true,
            surface_count: 1,
            applied_count: 0,
            deep_count: 0,
            mastery_count: 0,
            needs_review_count: 0,
          },
        },
        {
          slug: 'frontend',
          title: 'Kỹ thuật Frontend',
          description: 'DOM & React',
          total_nodes: 9,
          shared_nodes_count: 3,
          graph_version: 1,
          user_summary: {
            placement_completed: false,
            surface_count: 1,
            applied_count: 0,
            deep_count: 0,
            mastery_count: 0,
            needs_review_count: 0,
          },
        },
      ],
    })
    vi.spyOn(api, 'apiGetGoalBlueprints').mockResolvedValue({ blueprints: [] })
    vi.spyOn(api, 'apiGetActiveLearningPath').mockResolvedValue({
      has_active_goal: true,
      active_path: {
        domain_slug: 'backend',
        goal_blueprint_slug: 'backend-api-reliability',
        goal_type: 'target_concept',
        target_concept_slugs: ['sec-authn'],
        goal_subgraph_slugs: ['net-internet', 'sec-authn'],
        weekly_minutes: 180,
        active_graph_version: 1,
        status: 'active',
        goal_nodes_total: 2,
        goal_nodes_deep_or_more: 0,
        goal_nodes_mastered: 0,
        progress_pct: 0,
      },
    })
    render(
      <MultiDomainHubPage
        discoveryCompleted
        onSelectDomainRoadmap={vi.fn()}
        onStartPlacement={vi.fn()}
      />,
    )
    await waitFor(() => {
      expect(screen.getByTestId('filter-domains-active')).toHaveTextContent('Mục tiêu đang theo (1)')
    })
    expect(screen.getByTestId('filter-domains-other')).toHaveTextContent('Chuyên ngành khác (1)')
    expect(screen.queryByText(/Liên thông \(/)).toBeNull()
    expect(screen.getByTestId('domain-tags-backend')).toHaveTextContent('REST API')

    // Filter to active goal -> only backend visible (even though frontend has surface_count: 1!)
    fireEvent.click(screen.getByTestId('filter-domains-active'))
    expect(screen.getByTestId('domain-card-backend')).toBeInTheDocument()
    expect(screen.queryByTestId('domain-card-frontend')).toBeNull()

    cleanup()

    // Header must NOT show standalone "Hành trình học" tab
    vi.spyOn(api, 'apiGetDiscoveryStatus').mockResolvedValue({
      completed: true,
      skipped: false,
      should_prompt_discovery: false,
      profile: null,
    })
    vi.spyOn(api, 'apiGetNotifications').mockResolvedValue({ unread_count: 0, total: 0, notifications: [] })
    render(
      <LearnerAppShell
        user={{ id: 'u-hdr', username: 'hieu', display_name: 'Hieu', state_version: 1 }}
        activeView="domains"
        onNavigate={vi.fn()}
        onLogout={vi.fn().mockResolvedValue(undefined)}
      />,
    )
    expect(screen.queryByText('Hành trình học')).toBeNull()

    cleanup()

    // Tier 5 ceiling (depth 0.65 < 0.75) renders warning state + retry-from-ceiling-btn and NO Engineering Lab CTA
    const onRetryCeiling = vi.fn()
    render(
      <DepthProbeSummaryCard
        domainSlug="data_engineering"
        conceptSlug="de-batch-etl"
        conceptTitle="Batch ETL"
        sessionStatus="ceiling_reached"
        isSpacedReview={false}
        alreadyCompletedMode={false}
        hasCodeChallenge
        lastScore={0.0}
        lastAttemptId={null}
        failedTier={5}
        tutorFeedback={null}
        updatedComp={{
          depth_level_norm: 0.65,
          depth_label: 'Applied',
          confidence: 0.82,
          stability_s: 3.7,
          retention_ebbinghaus: 1.0,
        }}
        conceptCompletedNow={false}
        unlockedConcepts={[]}
        onOpenTutorDrawer={vi.fn()}
        onRestartPractice={vi.fn()}
        onRetryCeiling={onRetryCeiling}
        onBackToRoadmap={vi.fn()}
      />,
    )
    expect(screen.getByText(/Chưa vượt qua Tầng 5/)).toBeInTheDocument()
    expect(screen.getByTestId('retry-from-ceiling-btn')).toHaveTextContent('Thử lại từ Tầng 5')
    expect(screen.queryByText(/Sang Engineering Lab/)).toBeNull()
    expect(screen.queryByTestId('topic-completion-card')).toBeNull()
    fireEvent.click(screen.getByTestId('retry-from-ceiling-btn'))
    expect(onRetryCeiling).toHaveBeenCalled()

    cleanup()

    // QuickZpdFeedbackBar allowSkip dismisses bar cleanly when clicked
    render(<QuickZpdFeedbackBar attemptId="att-skip-1" allowSkip />)
    expect(screen.getByTestId('zpd-skip-btn')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('zpd-skip-btn'))
    expect(screen.queryByTestId('quick-zpd-feedback-bar')).toBeNull()

    // DomainHubCard standalone tag check
    render(
      <DomainHubCard
        domain={{
          slug: 'devops',
          title: 'DevOps & Cloud',
          description: 'Docker & CI/CD',
          total_nodes: 9,
          shared_nodes_count: 2,
          graph_version: 1,
          user_summary: {
            placement_completed: false,
            surface_count: 0,
            applied_count: 0,
            deep_count: 0,
            mastery_count: 0,
            needs_review_count: 0,
          },
        }}
        onSelectDomainRoadmap={vi.fn()}
      />,
    )
    expect(screen.getByTestId('domain-tags-devops')).toHaveTextContent('Docker')

    cleanup()

    // ExpertRubricEditorPanel shows copy-ref-answer-btn ABOVE Rubric criteria table
    render(
      <ExpertRubricEditorPanel
        conceptSlug="de-batch-etl"
        depthTier={5}
        editingId="q-5"
        taskType="teach_back"
        prompt="Giải thích WAP"
        onPromptChange={vi.fn()}
        mcqOptions={{ A: '', B: '', C: '', D: '' }}
        onMcqOptionsChange={vi.fn()}
        correctOptionKey="A"
        onCorrectOptionKeyChange={vi.fn()}
        criteria={[{ name: 'C1', weight: 1, keywords: 'wap, staging', socratic_hint: '' }]}
        onCriteriaChange={vi.fn()}
        refExp="WAP ghi vào staging rồi swap sang production."
        onRefExpChange={vi.fn()}
        totalWeight={1}
        isWeightValid
        isMcqValid
        hasAllKeywords
        submitting={false}
        statusMsg={null}
        errorMsg={null}
        onError={vi.fn()}
        onResetToNew={vi.fn()}
        onSave={vi.fn()}
        buildRubricPayload={() => ({ criteria: [], reference_explanation: '' })}
        dryRunResetKey="k-1"
      />,
    )
    expect(screen.getByTestId('copy-ref-answer-btn')).toBeInTheDocument()
  })
})
