import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { App } from '../App'
import { ApiDomainError } from '../api/httpClient'
import * as authApi from '../api/authApi'
import * as learnerApi from '../api/learnerV2Api'
import { LabOutcomeView } from '../components/assessment/LabOutcomeView'
import { EmailVerificationPendingCard } from '../components/learner/EmailVerificationPendingCard'
import { DiscoveryIntroView } from '../components/learner/DiscoveryIntroView'
import { PlumiPopoverContent } from '../components/learner/PlumiPopoverContent'
import { TopicCompletionCard } from '../components/learner/TopicCompletionCard'
import { VerifyEmailPage } from '../pages/auth/VerifyEmailPage'
import { MultiDomainHubPage } from '../pages/learner/MultiDomainHubPage'
import { OnboardingDiscoveryPage } from '../pages/learner/OnboardingDiscoveryPage'
import { resolvePlumiScenario } from '../utils/plumiScenarios'
import type { LearnerUser, SeGoalBlueprint } from '../types'

const MOCK_USER: LearnerUser = {
  id: 'u-otp',
  username: 'otp_learner',
  email: 'otp@example.test',
  display_name: 'OTP Learner',
  role: 'learner',
  state_version: 1,
}

const SAMPLE_BPS: SeGoalBlueprint[] = [
  {
    slug: 'fresher-se-core',
    title: 'Kỹ sư Phần mềm Toàn diện',
    description: 'Lộ trình 2 pha',
    target_role: 'Software Engineer',
    primary_domain_slug: 'backend',
    path_mode: 'se_adaptive',
    goal_nodes: ['net-internet'],
    default_weekly_minutes: 240,
  },
  {
    slug: 'backend-api',
    title: 'Backend API Specialist',
    description: 'Lộ trình Backend',
    target_role: 'Backend Engineer',
    primary_domain_slug: 'backend',
    path_mode: 'focused_domain',
    goal_nodes: ['net-internet'],
    default_weekly_minutes: 180,
  },
]

describe('Plumora v11.8 Pure 6-Digit OTP & Adaptive Single-Flow Plumi Discovery', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    window.localStorage.clear()
    window.sessionStorage.clear()
    window.history.pushState({}, '', '/login')
  })

  it('supports pasting pure 6-digit OTP on Tab 1 without backup link messaging', async () => {
    const otpSpy = vi.spyOn(authApi, 'apiVerifyEmailOtp').mockResolvedValue({
      verified: true,
      user: MOCK_USER,
      access_token: 'tok-otp',
      next_path: '/onboarding/discover',
    })
    const onVerified = vi.fn()

    const { container } = render(
      <EmailVerificationPendingCard
        verificationPending={{
          email: 'otp@example.test',
          emailMasked: 'ot***@example.test',
          cooldownS: 60,
          deliveryProvider: 'smtp',
        }}
        cooldownLeft={60}
        resending={false}
        resendFeedback={null}
        onResend={vi.fn()}
        onBackToLogin={vi.fn()}
        onEmailVerified={onVerified}
      />,
    )

    expect(container.textContent).not.toMatch(/liên kết dự phòng/i)
    fireEvent.paste(screen.getByTestId('otp-digit-0'), {
      clipboardData: { getData: () => '482910' },
    })
    expect(screen.getByTestId('otp-digit-5')).toHaveValue('0')
    fireEvent.click(screen.getByTestId('verify-otp-submit-btn'))

    await waitFor(() => expect(otpSpy).toHaveBeenCalledWith('otp@example.test', '482910'))
    expect(onVerified).toHaveBeenCalledWith(MOCK_USER, '/onboarding/discover')
  })

  it('App opens 6-digit OTP screen on 403 EMAIL_NOT_VERIFIED login and preserves it across F5 reload', async () => {
    vi.spyOn(authApi, 'apiGetMe').mockResolvedValue(null)
    vi.spyOn(authApi, 'apiGetAuthProviders').mockResolvedValue({
      google_enabled: false,
      github_enabled: false,
      smtp_enabled: true,
    })
    vi.spyOn(authApi, 'apiLogin').mockRejectedValue(
      new ApiDomainError(403, 'EMAIL_NOT_VERIFIED', 'Chưa xác thực email', {
        details: { email: 'pending@example.test', email_masked: 'pe***g@example.test' },
      }),
    )

    const { unmount } = render(<App />)
    await waitFor(() => expect(screen.getByTestId('input-username')).toBeInTheDocument())
    fireEvent.change(screen.getByTestId('input-username'), {
      target: { value: 'pending@example.test' },
    })
    fireEvent.change(screen.getByTestId('input-password'), {
      target: { value: 'StrongPassword#2026' },
    })
    fireEvent.click(screen.getByTestId('login-submit-btn'))

    await waitFor(() =>
      expect(screen.getByTestId('email-verification-pending-card')).toBeInTheDocument(),
    )
    expect(screen.getByTestId('resend-verification-btn')).not.toBeDisabled()
    expect(window.sessionStorage.getItem('plumora_pending_email_verification')).toContain(
      'pending@example.test',
    )

    // Simulate F5 reload on /login
    unmount()
    render(<App />)
    await waitFor(() =>
      expect(screen.getByTestId('email-verification-pending-card')).toBeInTheDocument(),
    )

    // Returning authenticated via apiGetMe clears stale sessionStorage OTP key
    cleanup()
    vi.spyOn(authApi, 'apiGetMe').mockResolvedValue(MOCK_USER)
    render(<App />)
    await waitFor(() =>
      expect(window.sessionStorage.getItem('plumora_pending_email_verification')).toBeNull(),
    )
  })

  it('VerifyEmailPage hides back-to-login during verifying & success and avoids double call on re-render', async () => {
    const verifySpy = vi.spyOn(authApi, 'apiVerifyEmail').mockResolvedValue({
      verified: true,
      user: MOCK_USER,
      access_token: 'tok-once',
      next_path: '/onboarding/discover',
    })

    const { rerender } = render(
      <VerifyEmailPage token="single-use-token-12345" onVerified={() => {}} onBackToLogin={vi.fn()} />,
    )
    expect(screen.queryByTestId('verify-back-login-btn')).toBeNull()
    await waitFor(() => expect(screen.getByTestId('verify-continue-now-btn')).toBeInTheDocument())
    rerender(
      <VerifyEmailPage token="single-use-token-12345" onVerified={() => {}} onBackToLogin={vi.fn()} />,
    )
    expect(verifySpy).toHaveBeenCalledTimes(1)
    expect(screen.queryByTestId('verify-back-login-btn')).toBeNull()
  })

  it('Plumi adaptive single-flow: beginner finishes in 4 questions (zero quiz & no 0% radar)', async () => {
    vi.spyOn(learnerApi, 'apiGetDiscoveryStatus').mockResolvedValue({
      completed: false,
      skipped: false,
      should_prompt_discovery: true,
      profile: null,
    })
    vi.spyOn(learnerApi, 'apiGetGoalBlueprints').mockResolvedValue({ blueprints: SAMPLE_BPS })
    const startQuizSpy = vi.spyOn(learnerApi, 'apiStartDiscovery')
    const submitSpy = vi.spyOn(learnerApi, 'apiSubmitDiscovery').mockResolvedValue({
      cluster_scores: { backend: 0, frontend: 0, devops: 0, data_engineering: 0, testing_qa: 0 },
      core_readiness: 0,
      answered_count: 0,
      recommended_blueprints: [
        {
          slug: 'fresher-se-core',
          title: 'Kỹ sư Phần mềm Toàn diện',
          description: 'Lộ trình 2 pha',
          primary_domain_slug: 'backend',
          path_mode: 'se_adaptive',
          goal_nodes: ['net-internet'],
          subgraph_size: 6,
          estimated_weeks: 6,
          fit_score: 90,
          challenge_track: false,
          score_breakdown: { interest: 100, zpd: 100, prereq_readiness: 75, time_fit: 85 },
          reasons: ['Phù hợp với người mới bắt đầu'],
          guardrail_note: null,
        },
      ],
    })

    const { container } = render(
      <OnboardingDiscoveryPage
        onSkipToHub={vi.fn()}
        onSelectBlueprintForPlacement={vi.fn()}
        onOpenRoadmap={vi.fn()}
      />,
    )
    await waitFor(() => expect(screen.getByTestId('intro-start-discovery-btn')).toBeInTheDocument())
    expect(container.textContent).not.toMatch(/Holland|RIASEC|10 câu/i)

    fireEvent.click(screen.getByTestId('intro-start-discovery-btn'))
    expect(screen.getByTestId('survey-dialogue-step-badge')).toHaveTextContent('Câu 1/4')
    expect(screen.getByTestId('survey-next-step-btn')).toBeDisabled()

    fireEvent.click(screen.getByTestId('discovery-track-card-unsure_core'))
    fireEvent.click(screen.getByTestId('survey-next-step-btn'))
    expect(screen.getByTestId('survey-dialogue-step-badge')).toHaveTextContent('Câu 2/4')

    fireEvent.click(screen.getByTestId('survey-next-step-btn'))
    expect(screen.getByTestId('survey-dialogue-step-badge')).toHaveTextContent('Câu 3/4')

    fireEvent.click(screen.getByTestId('survey-next-step-btn'))
    expect(screen.getByTestId('survey-dialogue-step-badge')).toHaveTextContent('Câu 4/4')
    expect(screen.getByTestId('start-discovery-quiz-btn')).toHaveTextContent('Xem gợi ý lộ trình ngay')

    fireEvent.click(screen.getByTestId('start-discovery-quiz-btn'))
    await waitFor(() => expect(screen.getByTestId('discovery-results-panel')).toBeInTheDocument())
    expect(startQuizSpy).not.toHaveBeenCalled()
    expect(submitSpy).toHaveBeenCalledWith(
      expect.objectContaining({ experience_level: 'beginner', answers: [] }),
    )
    expect(container.textContent).not.toMatch(/Holland|RIASEC|10 câu/i)
    expect(container.textContent).toContain('Gợi ý cá nhân hóa từ Plumi')
  })

  it('Plumi adaptive single-flow: fresher continues seamlessly to Câu 5/9 quick check', async () => {
    vi.spyOn(learnerApi, 'apiGetDiscoveryStatus').mockResolvedValue({
      completed: false,
      skipped: false,
      should_prompt_discovery: true,
      profile: null,
    })
    vi.spyOn(learnerApi, 'apiGetGoalBlueprints').mockResolvedValue({ blueprints: SAMPLE_BPS })
    const startQuizSpy = vi.spyOn(learnerApi, 'apiStartDiscovery').mockResolvedValue({
      total_questions: 5,
      clusters: ['backend', 'frontend', 'devops', 'data_engineering', 'testing_qa'],
      questions: [
        {
          question_id: 'q1',
          cluster_slug: 'backend',
          concept_slug: 'api-rest',
          concept_title: 'REST API',
          depth_tier: 1,
          prompt: 'HTTP status nào dùng khi tạo mới tài nguyên thành công?',
          options: { A: '201 Created', B: '404 Not Found', UNSURE: 'Chưa chắc' },
        },
        {
          question_id: 'q2',
          cluster_slug: 'frontend',
          concept_slug: 'fe-dom',
          concept_title: 'DOM',
          depth_tier: 1,
          prompt: 'DOM là viết tắt của gì?',
          options: { A: 'Document Object Model', B: 'Data Object Map', UNSURE: 'Chưa chắc' },
        },
        {
          question_id: 'q3',
          cluster_slug: 'devops',
          concept_slug: 'docker-containers',
          concept_title: 'Docker',
          depth_tier: 1,
          prompt: 'Dockerfile dùng để làm gì?',
          options: { A: 'Đóng gói image', B: 'Lưu CSS', UNSURE: 'Chưa chắc' },
        },
        {
          question_id: 'q4',
          cluster_slug: 'data_engineering',
          concept_slug: 'de-etl',
          concept_title: 'ETL',
          depth_tier: 1,
          prompt: 'ETL gồm 3 bước nào?',
          options: { A: 'Extract, Transform, Load', B: 'Edit, Test, Launch', UNSURE: 'Chưa chắc' },
        },
        {
          question_id: 'q5',
          cluster_slug: 'testing_qa',
          concept_slug: 'qa-unit',
          concept_title: 'Unit Test',
          depth_tier: 1,
          prompt: 'Unit test kiểm tra gì?',
          options: { A: 'Hàm/đơn vị nhỏ độc lập', B: 'Cáp mạng', UNSURE: 'Chưa chắc' },
        },
      ],
    })

    render(
      <OnboardingDiscoveryPage
        onSkipToHub={vi.fn()}
        onSelectBlueprintForPlacement={vi.fn()}
        onOpenRoadmap={vi.fn()}
      />,
    )
    await waitFor(() => expect(screen.getByTestId('intro-start-discovery-btn')).toBeInTheDocument())
    fireEvent.click(screen.getByTestId('intro-start-discovery-btn'))
    fireEvent.click(screen.getByTestId('discovery-track-card-backend_logic'))
    fireEvent.click(screen.getByTestId('survey-next-step-btn'))
    fireEvent.click(screen.getByTestId('survey-next-step-btn'))
    fireEvent.click(screen.getByTestId('survey-next-step-btn'))

    fireEvent.click(screen.getByTestId('discovery-exp-fresher'))
    expect(screen.getByTestId('survey-dialogue-step-badge')).toHaveTextContent('Câu 4/9')
    expect(screen.getByTestId('start-discovery-quiz-btn')).toHaveTextContent(
      'Tiếp tục 5 câu kiểm tra nhanh',
    )

    fireEvent.click(screen.getByTestId('start-discovery-quiz-btn'))
    await waitFor(() => expect(screen.getByTestId('plumi-adaptive-quiz')).toBeInTheDocument())
    expect(startQuizSpy).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('quiz-dialogue-step-badge')).toHaveTextContent('Câu 5/9')
  })

  it('DiscoveryIntroView has zero Holland RIASEC or 10 câu jargon', () => {
    const { container } = render(
      <DiscoveryIntroView
        blueprints={SAMPLE_BPS}
        busy={false}
        onStartDiscovery={vi.fn()}
        onSelectDirectGoal={vi.fn()}
        onSkipToHub={vi.fn()}
      />,
    )
    expect(container.textContent).not.toMatch(/Holland|RIASEC|Nhóm 1|Nhóm 2|10 câu/i)
  })

  it('clicking Backend domain card in no_goal Hub pre-selects focused_domain blueprint instead of se_adaptive', async () => {
    vi.spyOn(learnerApi, 'apiGetFitAdvisor').mockResolvedValue({
      should_suggest_pivot: false,
      blueprints: [],
    })
    const putSpy = vi.spyOn(learnerApi, 'apiPutLearningPath').mockResolvedValue({
      domain_slug: 'backend',
      goal_type: 'target_concept',
      goal_blueprint_slug: 'backend-api',
      path_mode: 'focused_domain',
      target_concept_slugs: ['net-internet'],
      goal_subgraph_slugs: ['net-internet'],
      weekly_minutes: 180,
      active_graph_version: 1,
      status: 'active',
      goal_nodes_total: 1,
      goal_nodes_deep_or_more: 0,
      goal_nodes_mastered: 0,
      progress_pct: 0,
    })
    const onStartPlacement = vi.fn()

    render(
      <MultiDomainHubPage
        discoveryCompleted={true}
        initialDomainsData={{
          domains: [
            {
              slug: 'backend',
              title: 'Backend Engineering',
              description: 'API & DB',
              graph_version: 1,
              total_nodes: 12,
              shared_nodes_count: 4,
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
          unique_concepts_total: 33,
          unique_proficient_total: 0,
          unique_needs_review_total: 0,
        }}
        initialBlueprints={SAMPLE_BPS}
        initialActivePathRes={{ has_active_goal: false, active_path: null }}
        onSelectDomainRoadmap={vi.fn()}
        onStartPlacement={onStartPlacement}
      />,
    )

    fireEvent.click(
      within(screen.getByTestId('domain-card-backend')).getByRole('button', {
        name: /Chọn làm mục tiêu/i,
      }),
    )
    await waitFor(() => expect(screen.getByTestId('goal-change-modal')).toBeInTheDocument())
    fireEvent.click(screen.getByTestId('confirm-goal-change-btn'))

    await waitFor(() => expect(putSpy).toHaveBeenCalledTimes(1))
    expect(putSpy).toHaveBeenCalledWith(
      'backend',
      expect.objectContaining({ goal_blueprint_slug: 'backend-api' }),
    )
    expect(onStartPlacement).toHaveBeenCalledWith('backend')
  })

  it('unifies Completion card buttons into the footer bar (LabOutcomeView & TopicCompletionCard)', () => {
    const { rerender } = render(
      <LabOutcomeView
        conceptTitle="HTTP Basics"
        attemptId="att-lab-1"
        competency={{
          depth_level_norm: 1.0,
          depth_label: 'Làm chủ',
          confidence: 0.95,
          stability_s: 7.0,
          retention_ebbinghaus: 1.0,
          highest_verified_tier: 5,
        }}
        unlockedConcepts={[{ slug: 'be-sql', title: 'SQL cơ bản' }]}
        onBackToWorkspace={vi.fn()}
        onBackToRoadmap={vi.fn()}
      />,
    )
    const backLab = screen.getByTestId('back-to-lab-workspace-btn')
    const backMap = screen.getByTestId('lab-outcome-back-roadmap-btn')
    // Both buttons share the exact same footer flex container
    expect(backLab.parentElement).toBe(backMap.parentElement)

    rerender(
      <TopicCompletionCard
        conceptTitle="REST API"
        masteryNorm={1.0}
        stabilityDays={6.0}
        onBackToRoadmap={vi.fn()}
      />,
    )
    expect(screen.getByTestId('topic-completion-back-roadmap-btn')).toBeInTheDocument()
  })

  it('fixes Plumi scenarios (onboarding dismiss, se_adaptive placement, zero ZPD jargon) and widens popover to 520px', () => {
    const onbScenario = resolvePlumiScenario({
      activeView: 'onboarding_discover',
      domainSlug: 'backend',
      conceptSlug: 'net-internet',
      activePath: null,
      rec: null,
      advisor: null,
      discoveryCompleted: false,
      placementCompleted: false,
      learnedCount: 0,
      needsReviewCount: 0,
      isLockedByOtherGoal: false,
    })
    expect(onbScenario.primaryActionType).toBe('dismiss')
    expect(onbScenario.primaryCtaLabel).toBe('Tiếp tục định hướng')

    const sePreScenario = resolvePlumiScenario({
      activeView: 'se_roadmap',
      domainSlug: 'se_adaptive',
      conceptSlug: 'net-internet',
      activePath: {
        domain_slug: 'backend',
        goal_blueprint_slug: 'fresher-se-core',
        goal_type: 'target_concept',
        path_mode: 'se_adaptive',
        target_concept_slugs: ['net-internet'],
        goal_subgraph_slugs: ['net-internet'],
        weekly_minutes: 240,
        active_graph_version: 1,
        status: 'active',
        goal_nodes_total: 6,
        goal_nodes_deep_or_more: 0,
        goal_nodes_mastered: 0,
        progress_pct: 0,
      },
      rec: null,
      advisor: null,
      discoveryCompleted: true,
      placementCompleted: false,
      sePlacementCompleted: false,
      learnedCount: 0,
      needsReviewCount: 0,
      isLockedByOtherGoal: false,
    })
    expect(sePreScenario.scenarioId).toBe('pre_placement')
    expect(sePreScenario.primaryActionType).toBe('placement')

    const fatigueScenario = resolvePlumiScenario({
      activeView: 'domains',
      domainSlug: 'backend',
      conceptSlug: 'net-internet',
      activePath: null,
      rec: {
        domain_slug: 'backend',
        status: 'active',
        session_fatigue_signal: 0.8,
        recommended_action: null,
        policy_source: 'gnn_ppo',
        state_source: 'postgres_cache_warm',
        guardrail_applied: false,
        retention_alert: false,
        checkpoint_sha256: 'abc',
      },
      advisor: null,
      discoveryCompleted: true,
      placementCompleted: true,
      learnedCount: 2,
      needsReviewCount: 0,
      isLockedByOtherGoal: false,
    })
    expect(fatigueScenario.statusCaption).not.toMatch(/ZPD/i)

    render(
      <PlumiPopoverContent
        activeView="domains"
        domainSlug="backend"
        placement="rail"
        rec={null}
        scenario={fatigueScenario}
        needsReviewCount={0}
        snoozing={false}
        onClose={vi.fn()}
        onPrimaryAction={vi.fn()}
        onNavigateNextStep={vi.fn()}
        onOpenRoadmap={vi.fn()}
        onOpenHub={vi.fn()}
        onSnooze={vi.fn()}
      />,
    )
    const popover = screen.getByTestId('plumi-companion-popover')
    expect(popover.className).toContain('520px')
    expect(popover.textContent).not.toMatch(/ZPD/i)

    // Verify plumi-skip-placement-btn sends 'se_adaptive' (not cluster slug 'backend') when isSeAdaptive=true
    const skipPlacementSpy = vi.fn()
    const navNextSpy = vi.fn()
    render(
      <PlumiPopoverContent
        activeView="se_roadmap"
        domainSlug="se_adaptive"
        placement="rail"
        rec={{
          domain_slug: 'se_adaptive',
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
        }}
        scenario={sePreScenario}
        needsReviewCount={0}
        snoozing={false}
        onClose={vi.fn()}
        onPrimaryAction={vi.fn()}
        onNavigateNextStep={navNextSpy}
        onOpenRoadmap={vi.fn()}
        onOpenHub={vi.fn()}
        onSkipPlacement={skipPlacementSpy}
        onSnooze={vi.fn()}
      />,
    )
    fireEvent.click(screen.getByTestId('plumi-skip-placement-btn'))
    expect(skipPlacementSpy).toHaveBeenCalledWith('se_adaptive')
    expect(navNextSpy).toHaveBeenCalledWith('net-internet', 'Learn_New', 'backend')
  })

  it('Hub with SE Toàn diện active highlights SE spotlight card, hides misleading 5/0 filter, and routes domain clicks to GoalChangeModal', async () => {
    vi.spyOn(learnerApi, 'apiGetFitAdvisor').mockResolvedValue({
      should_suggest_pivot: false,
      blueprints: [],
    })
    const onSelectDomainRoadmap = vi.fn()
    const onOpenSeRoadmap = vi.fn()

    render(
      <MultiDomainHubPage
        discoveryCompleted={true}
        initialDomainsData={{
          domains: [
            {
              slug: 'backend',
              title: 'Backend Engineering',
              description: 'API & DB',
              graph_version: 1,
              total_nodes: 12,
              shared_nodes_count: 4,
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
          unique_concepts_total: 33,
          unique_proficient_total: 0,
          unique_needs_review_total: 0,
        }}
        initialBlueprints={SAMPLE_BPS}
        initialActivePathRes={{
          has_active_goal: true,
          active_path: {
            domain_slug: 'backend',
            goal_type: 'target_concept',
            goal_blueprint_slug: 'fresher-se-core',
            path_mode: 'se_adaptive',
            target_concept_slugs: ['net-internet'],
            goal_subgraph_slugs: ['net-internet'],
            weekly_minutes: 240,
            active_graph_version: 1,
            status: 'active',
            goal_nodes_total: 24,
            goal_nodes_deep_or_more: 0,
            goal_nodes_mastered: 0,
            progress_pct: 0,
          },
        }}
        onSelectDomainRoadmap={onSelectDomainRoadmap}
        onOpenSeRoadmap={onOpenSeRoadmap}
        onStartPlacement={vi.fn()}
      />,
    )

    expect(screen.getByTestId('hub-se-adaptive-banner')).toBeInTheDocument()
    expect(screen.queryByTestId('filter-domains-active')).toBeNull()
    expect(screen.getByText('Thuộc Pha 2 · SE Toàn diện')).toBeInTheDocument()
    expect(screen.getByTestId('open-se-cluster-backend')).toHaveTextContent('Mở nhánh trên SE Toàn diện')

    fireEvent.click(screen.getByTestId('hub-open-se-roadmap-btn'))
    expect(onOpenSeRoadmap).toHaveBeenCalledTimes(1)

    // D-83: clicking an SE member card opens that branch inside SE Toàn diện instead of leaving it
    fireEvent.click(screen.getByTestId('open-se-cluster-backend'))
    expect(onOpenSeRoadmap).toHaveBeenCalledWith('backend')
    expect(onSelectDomainRoadmap).not.toHaveBeenCalled()
  })
})
