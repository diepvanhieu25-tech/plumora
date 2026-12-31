import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as adminApi from '../api/adminApi'
import { DepthProbeSummaryCard } from '../components/assessment/DepthProbeSummaryCard'
import { LabOutcomeView } from '../components/assessment/LabOutcomeView'
import { ActiveMissionHero } from '../components/learner/ActiveMissionHero'
import { AdminPilotStudyPage } from '../pages/admin/AdminPilotStudyPage'
import { SeAdaptiveRoadmapPage } from '../pages/learner/SeAdaptiveRoadmapPage'
import type { DomainRoadmapNode, FitAdvisorResponse, V2RecommendationResponse } from '../types'
import { resolveLearnerNextMission } from '../utils/learnerMissionResolver'
import { buildPlumiTransitionNudge, resolvePlumiScenario } from '../utils/plumiScenarios'
import * as seHelpers from '../utils/seAdaptiveRoadmapHelpers'

function mkNode(slug: string, title: string, tier: number, depth = 0, hasLab = true): DomainRoadmapNode {
  return {
    slug,
    node_idx: tier,
    title,
    tier,
    is_shared: false,
    lesson_markdown: '',
    prerequisites: [],
    depth_level_norm: depth,
    depth_label: depth >= 1 ? 'Làm chủ' : depth >= 0.75 ? 'Hiểu sâu' : 'Mới bắt đầu',
    confidence: depth,
    stability_s: 5,
    code_practice_score: depth >= 1 ? 1 : 0,
    retention_ebbinghaus: 1,
    needs_review: false,
    is_eligible: true,
    has_code_challenge: hasLab,
    playbook_completed: depth >= 0.25,
    highest_verified_tier: depth >= 0.75 ? 5 : 0,
  }
}

const CORE_NODES = [
  mkNode('net-internet', 'Internet & DNS', 1, 0),
  mkNode('os-basics', 'Hệ điều hành', 1, 0),
  mkNode('web-http', 'HTTP/HTTPS', 2, 0),
  mkNode('db-relational', 'CSDL Quan hệ', 2, 0),
  mkNode('docker-containers', 'Docker Containers', 2, 0),
  mkNode('api-rest', 'RESTful API', 3, 0),
]

const SAMPLE_ADVISOR: FitAdvisorResponse = {
  active_domain_slug: 'backend',
  active_blueprint_slug: 'fresher-se-core',
  should_suggest_pivot: false,
  blueprints: [
    {
      blueprint_slug: 'backend-microservices',
      domain_slug: 'backend',
      title: 'Kỹ sư Backend & Microservices',
      target_role: 'Backend Engineer',
      path_mode: 'focused_domain',
      fit_score_pct: 84,
      shared_mastered_count: 6,
      reason_vi: 'Kế thừa 6/12 chủ đề.',
      is_active: false,
      is_recommended_next: true,
      is_completed: false,
      mastered_nodes_count: 0,
      total_nodes_count: 12,
      inherited_nodes_count: 6,
    },
    {
      blueprint_slug: 'frontend-architecture',
      domain_slug: 'frontend',
      title: 'Kỹ sư Frontend & Kiến trúc UI',
      target_role: 'Frontend Engineer',
      path_mode: 'focused_domain',
      fit_score_pct: 76,
      shared_mastered_count: 6,
      reason_vi: 'Kế thừa 3/10 chủ đề.',
      is_active: false,
      is_recommended_next: false,
      is_completed: false,
      mastered_nodes_count: 0,
      total_nodes_count: 10,
      inherited_nodes_count: 3,
    },
    {
      blueprint_slug: 'quality-devops-sre',
      domain_slug: 'devops',
      title: 'Kỹ sư DevOps & SRE',
      target_role: 'DevOps Engineer',
      path_mode: 'focused_domain',
      fit_score_pct: 71,
      shared_mastered_count: 6,
      reason_vi: 'Kế thừa 2/9 chủ đề.',
      is_active: false,
      is_recommended_next: false,
      is_completed: false,
      mastered_nodes_count: 0,
      total_nodes_count: 9,
      inherited_nodes_count: 2,
    },
  ],
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('v11.9 Milestone Celebrations, PA 3 Progressive Unlock & Pilot Active Goal UI', () => {
  it('resolves Plumi se_phase1_completed scenario and transition nudge before Phase 2 starts (AC-V11.9-MILESTONE-02)', () => {
    const recPhase1Done: V2RecommendationResponse = {
      domain_slug: 'se_adaptive',
      status: 'active',
      recommended_action: {
        concept_slug: 'be-caching-redis',
        title: 'Caching & Redis',
        tier: 3,
        learning_mode: 'Learn_New',
        reason_vi: 'Bắt đầu nhánh chuyên sâu.',
        target_domain_slug: 'backend',
      },
      policy_source: 'gnn_ppo',
      state_source: 'redis_cache',
      guardrail_applied: false,
      retention_alert: false,
      checkpoint_sha256: 'abc',
      se_phase: 'specialization',
      recommended_cluster: 'backend',
      se_phase1_transition_pending: true,
    }
    const scenario = resolvePlumiScenario({
      activeView: 'se_roadmap',
      domainSlug: 'se_adaptive',
      conceptSlug: '',
      activePath: {
        domain_slug: 'backend',
        goal_type: 'full_domain',
        goal_blueprint_slug: 'fresher-se-core',
        path_mode: 'se_adaptive',
        target_concept_slugs: [],
        goal_subgraph_slugs: [],
        weekly_minutes: 240,
        active_graph_version: 1,
        status: 'active',
        goal_nodes_total: 33,
        goal_nodes_deep_or_more: 6,
        goal_nodes_mastered: 0,
        progress_pct: 18,
      },
      rec: recPhase1Done,
      advisor: SAMPLE_ADVISOR,
      discoveryCompleted: true,
      placementCompleted: true,
      sePlacementCompleted: true,
      learnedCount: 6,
      needsReviewCount: 0,
      isLockedByOtherGoal: false,
    })

    expect(scenario.scenarioId).toBe('se_phase1_completed')
    expect(scenario.mood).toBe('celebrating')
    expect(scenario.primaryActionType).toBe('open_roadmap')
    expect(scenario.nextTrack?.blueprint_slug).toBe('backend-microservices')

    const nudge = buildPlumiTransitionNudge(recPhase1Done, 2, SAMPLE_ADVISOR.blueprints[0], SAMPLE_ADVISOR)
    expect(nudge?.badge).toContain('Pha 1')

    // Once learner starts a specialized cluster, recommended_cluster is set -> back to active_guiding
    const afterStart = resolvePlumiScenario({
      activeView: 'se_roadmap',
      domainSlug: 'se_adaptive',
      conceptSlug: '',
      activePath: {
        domain_slug: 'backend',
        goal_type: 'full_domain',
        goal_blueprint_slug: 'fresher-se-core',
        path_mode: 'se_adaptive',
        target_concept_slugs: [],
        goal_subgraph_slugs: [],
        weekly_minutes: 240,
        active_graph_version: 1,
        status: 'active',
        goal_nodes_total: 33,
        goal_nodes_deep_or_more: 7,
        goal_nodes_mastered: 0,
        progress_pct: 21,
      },
      rec: { ...recPhase1Done, recommended_cluster: 'backend', se_phase1_transition_pending: false },
      advisor: SAMPLE_ADVISOR,
      discoveryCompleted: true,
      placementCompleted: true,
      sePlacementCompleted: true,
      learnedCount: 7,
      needsReviewCount: 0,
      isLockedByOtherGoal: false,
    })
    expect(afterStart.scenarioId).toBe('active_guiding')
  })

  it('PA 3: soft-locks 5 specialization tabs during Phase 1 and keeps Core Spine displayed', async () => {
    const onNotify = vi.fn()
    vi.spyOn(seHelpers, 'loadSeAdaptiveRoadmapBundle').mockResolvedValue({
      domains: [],
      blueprints: [],
      activeGoalRes: { has_active_goal: true, active_path: null, se_placement_completed: true },
      seRec: null,
      advisor: SAMPLE_ADVISOR,
      coreSpineEntries: CORE_NODES.map((n) => ({ node: n, canonicalDomainSlug: 'backend' })),
      coreDagNodes: CORE_NODES,
      clusterEntries: { backend: [], frontend: [], devops: [], data_engineering: [], testing_qa: [] },
      clusterNodes: {
        backend: [mkNode('be-caching', 'Caching Redis', 3)],
        frontend: [],
        devops: [],
        data_engineering: [],
        testing_qa: [],
      },
      domainBySlug: { 'be-caching': 'backend' },
      totalUniqueNodes: 33,
      coreMasteredCount: 2,
      specCompletedCount: 0,
      specTotalCount: 27,
      specStartedCount: 0,
      sePhase: 'core_spine',
      sePlacementCompleted: true,
    })

    render(
      <SeAdaptiveRoadmapPage
        onBackToHub={vi.fn()}
        onOpenPlaybook={vi.fn()}
        onStartDepthProbe={vi.fn()}
        onStartCodeSandbox={vi.fn()}
        onStartReview={vi.fn()}
        onStartPlacement={vi.fn()}
        onNotify={onNotify}
      />,
    )

    await waitFor(() => expect(screen.getByTestId('se-adaptive-roadmap-page')).toBeInTheDocument())
    const beTab = screen.getByTestId('se-cluster-tab-backend')
    expect(beTab).toHaveAttribute('data-locked', 'true')
    expect(beTab).toHaveAttribute('aria-disabled', 'true')

    fireEvent.click(beTab)
    expect(onNotify).toHaveBeenCalledWith(expect.stringContaining('4'), 'info')
    expect(screen.getByText('Internet & DNS')).toBeInTheDocument()
  })

  it('unlocks Phase 2 tabs and shows Phase 1 transition card with Top 3 Fit Advisor recommendations', async () => {
    const onChooseGoal = vi.fn()
    const masteredCore = CORE_NODES.map((n) => ({ ...n, depth_level_norm: 0.75, playbook_completed: true }))
    vi.spyOn(seHelpers, 'loadSeAdaptiveRoadmapBundle').mockResolvedValue({
      domains: [],
      blueprints: [],
      activeGoalRes: { has_active_goal: true, active_path: null, se_placement_completed: true },
      seRec: null,
      advisor: SAMPLE_ADVISOR,
      coreSpineEntries: masteredCore.map((n) => ({ node: n, canonicalDomainSlug: 'backend' })),
      coreDagNodes: masteredCore,
      clusterEntries: { backend: [], frontend: [], devops: [], data_engineering: [], testing_qa: [] },
      clusterNodes: {
        backend: [mkNode('be-caching', 'Caching Redis', 3)],
        frontend: [],
        devops: [],
        data_engineering: [],
        testing_qa: [],
      },
      domainBySlug: { 'be-caching': 'backend' },
      totalUniqueNodes: 33,
      coreMasteredCount: 6,
      specCompletedCount: 0,
      specTotalCount: 27,
      specStartedCount: 0,
      sePhase: 'specialization',
      sePlacementCompleted: true,
    })

    const onSelectFocusCluster = vi.fn()
    render(
      <SeAdaptiveRoadmapPage
        onBackToHub={vi.fn()}
        onOpenPlaybook={vi.fn()}
        onStartDepthProbe={vi.fn()}
        onStartCodeSandbox={vi.fn()}
        onStartReview={vi.fn()}
        onStartPlacement={vi.fn()}
        onChooseGoal={onChooseGoal}
        onSelectFocusCluster={onSelectFocusCluster}
      />,
    )

    await waitFor(() => expect(screen.getByTestId('se-phase1-transition-card')).toBeInTheDocument())
    expect(screen.getByTestId('se-cluster-tab-backend')).not.toHaveAttribute('data-locked', 'true')
    expect(screen.getByText('Kỹ sư Backend & Microservices')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('se-phase1-select-goal-backend'))
    expect(onSelectFocusCluster).toHaveBeenCalledWith('backend')
  })

  it('renders DomainMasteryCelebrationCard at 100% SE completion and cluster banner when 1 cluster is complete', async () => {
    const masteredCore = CORE_NODES.map((n) => ({ ...n, depth_level_norm: 1.0, playbook_completed: true }))
    const doneBe = [mkNode('be-caching', 'Caching Redis', 3, 1.0)]
    const openFe = [mkNode('fe-dom', 'DOM Events', 3, 0.25)]
    vi.spyOn(seHelpers, 'loadSeAdaptiveRoadmapBundle').mockResolvedValue({
      domains: [],
      blueprints: [],
      activeGoalRes: { has_active_goal: true, active_path: null, se_placement_completed: true },
      seRec: {
        domain_slug: 'se_adaptive',
        status: 'active',
        recommended_action: {
          concept_slug: 'fe-dom',
          title: 'DOM Events',
          tier: 3,
          learning_mode: 'Deep_Probe',
          reason_vi: 'Tiếp tục Frontend.',
          target_domain_slug: 'frontend',
        },
        policy_source: 'gnn_ppo',
        state_source: 'redis_cache',
        guardrail_applied: false,
        retention_alert: false,
        checkpoint_sha256: 'abc',
        se_phase: 'specialization',
        recommended_cluster: 'frontend',
      },
      advisor: SAMPLE_ADVISOR,
      coreSpineEntries: masteredCore.map((n) => ({ node: n, canonicalDomainSlug: 'backend' })),
      coreDagNodes: masteredCore,
      clusterEntries: { backend: [], frontend: [], devops: [], data_engineering: [], testing_qa: [] },
      clusterNodes: {
        backend: doneBe,
        frontend: openFe,
        devops: [],
        data_engineering: [],
        testing_qa: [],
      },
      domainBySlug: { 'be-caching': 'backend', 'fe-dom': 'frontend' },
      totalUniqueNodes: 8,
      coreMasteredCount: 6,
      specCompletedCount: 1,
      specTotalCount: 2,
      specStartedCount: 2,
      sePhase: 'specialization',
      sePlacementCompleted: true,
    })

    const { unmount } = render(
      <SeAdaptiveRoadmapPage
        onBackToHub={vi.fn()}
        onOpenPlaybook={vi.fn()}
        onStartDepthProbe={vi.fn()}
        onStartCodeSandbox={vi.fn()}
        onStartReview={vi.fn()}
        onStartPlacement={vi.fn()}
      />,
    )

    await waitFor(() => expect(screen.getByTestId('se-cluster-tab-backend')).toBeInTheDocument())
    fireEvent.click(screen.getByTestId('se-cluster-tab-backend'))
    await waitFor(() => expect(screen.getByTestId('se-cluster-completed-banner')).toBeInTheDocument())
    unmount()

    // Core Spine only at 0.75 (Labs unpassed) + spec nodes at 1.0 -> MUST NOT show 100% SE celebration
    const proficientCore = CORE_NODES.map((n) => ({ ...n, depth_level_norm: 0.75, playbook_completed: true }))
    vi.spyOn(seHelpers, 'loadSeAdaptiveRoadmapBundle').mockResolvedValue({
      domains: [],
      blueprints: [],
      activeGoalRes: { has_active_goal: true, active_path: null, se_placement_completed: true },
      seRec: {
        domain_slug: 'se_adaptive',
        status: 'active',
        recommended_action: {
          concept_slug: 'api-rest',
          title: 'RESTful API',
          tier: 3,
          learning_mode: 'Code_Practice',
          reason_vi: 'Hoàn thành Lab.',
          target_domain_slug: 'backend',
        },
        policy_source: 'gnn_ppo',
        state_source: 'redis_cache',
        guardrail_applied: false,
        retention_alert: false,
        checkpoint_sha256: 'abc',
        se_phase: 'specialization',
        recommended_cluster: 'backend',
      },
      advisor: SAMPLE_ADVISOR,
      coreSpineEntries: proficientCore.map((n) => ({ node: n, canonicalDomainSlug: 'backend' })),
      coreDagNodes: proficientCore,
      clusterEntries: { backend: [], frontend: [], devops: [], data_engineering: [], testing_qa: [] },
      clusterNodes: { backend: doneBe, frontend: [], devops: [], data_engineering: [], testing_qa: [] },
      domainBySlug: { 'be-caching': 'backend' },
      totalUniqueNodes: 7,
      coreMasteredCount: 6,
      coreCompletedCount: 0,
      specCompletedCount: 1,
      specTotalCount: 1,
      specStartedCount: 1,
      sePhase: 'specialization',
      sePlacementCompleted: true,
    })

    const { unmount: unmountPartial } = render(
      <SeAdaptiveRoadmapPage
        onBackToHub={vi.fn()}
        onOpenPlaybook={vi.fn()}
        onStartDepthProbe={vi.fn()}
        onStartCodeSandbox={vi.fn()}
        onStartReview={vi.fn()}
        onStartPlacement={vi.fn()}
      />,
    )
    await waitFor(() => expect(screen.getByTestId('se-adaptive-roadmap-page')).toBeInTheDocument())
    expect(screen.queryByTestId('domain-mastery-celebration')).not.toBeInTheDocument()
    unmountPartial()

    vi.spyOn(seHelpers, 'loadSeAdaptiveRoadmapBundle').mockResolvedValue({
      domains: [],
      blueprints: [],
      activeGoalRes: { has_active_goal: true, active_path: null, se_placement_completed: true },
      seRec: {
        domain_slug: 'se_adaptive',
        status: 'completed',
        recommended_action: null,
        policy_source: 'gnn_ppo',
        state_source: 'redis_cache',
        guardrail_applied: false,
        retention_alert: false,
        checkpoint_sha256: 'abc',
      },
      advisor: SAMPLE_ADVISOR,
      coreSpineEntries: masteredCore.map((n) => ({ node: n, canonicalDomainSlug: 'backend' })),
      coreDagNodes: masteredCore,
      clusterEntries: { backend: [], frontend: [], devops: [], data_engineering: [], testing_qa: [] },
      clusterNodes: { backend: doneBe, frontend: [], devops: [], data_engineering: [], testing_qa: [] },
      domainBySlug: { 'be-caching': 'backend' },
      totalUniqueNodes: 7,
      coreMasteredCount: 6,
      coreCompletedCount: 6,
      specCompletedCount: 1,
      specTotalCount: 1,
      specStartedCount: 1,
      sePhase: 'specialization',
      sePlacementCompleted: true,
    })

    render(
      <SeAdaptiveRoadmapPage
        onBackToHub={vi.fn()}
        onOpenPlaybook={vi.fn()}
        onStartDepthProbe={vi.fn()}
        onStartCodeSandbox={vi.fn()}
        onStartReview={vi.fn()}
        onStartPlacement={vi.fn()}
      />,
    )
    await waitFor(() => expect(screen.getByTestId('domain-mastery-celebration')).toBeInTheDocument())
  })

  it('forwards pathCompleted and phase1Completed banners in LabOutcomeView (AC-V11.9-MILESTONE-03)', () => {
    const comp = {
      depth_level_norm: 1.0,
      effective_mastery: 1.0,
      depth_label: 'Làm chủ',
      confidence: 0.95,
      stability_s: 6.0,
      retention_ebbinghaus: 1.0,
    }
    const { rerender } = render(
      <LabOutcomeView
        conceptTitle="REST API"
        attemptId="att-1"
        competency={comp}
        pathCompleted
        onBackToWorkspace={vi.fn()}
        onBackToRoadmap={vi.fn()}
        onChooseNextGoal={vi.fn()}
      />,
    )
    expect(screen.getByTestId('path-completion-banner')).toBeInTheDocument()

    rerender(
      <LabOutcomeView
        conceptTitle="REST API"
        attemptId="att-2"
        competency={comp}
        phase1Completed
        onBackToWorkspace={vi.fn()}
        onBackToRoadmap={vi.fn()}
      />,
    )
    expect(screen.getByTestId('phase1-completion-banner')).toBeInTheDocument()
  })

  it('shows DepthProbeSummaryCard Phase 1 banner and suppresses it when domainCompleted=true', () => {
    const comp = {
      depth_level_norm: 0.75,
      effective_mastery: 0.75,
      depth_label: 'Hiểu sâu',
      confidence: 0.85,
      stability_s: 5.0,
      retention_ebbinghaus: 1.0,
      highest_verified_tier: 5,
    }
    const { rerender } = render(
      <DepthProbeSummaryCard
        domainSlug="backend"
        conceptSlug="api-rest"
        conceptTitle="RESTful API"
        sessionStatus="completed"
        isSpacedReview={false}
        alreadyCompletedMode={false}
        hasCodeChallenge
        lastScore={0.85}
        lastAttemptId={null}
        tutorFeedback={null}
        updatedComp={comp}
        conceptCompletedNow={false}
        sePhase1Completed
        domainCompleted={false}
        unlockedConcepts={[]}
        onOpenTutorDrawer={vi.fn()}
        onRestartPractice={vi.fn()}
        onBackToRoadmap={vi.fn()}
      />,
    )
    expect(screen.getByTestId('depth-phase1-celebration-banner')).toBeInTheDocument()

    rerender(
      <DepthProbeSummaryCard
        domainSlug="backend"
        conceptSlug="api-rest"
        conceptTitle="RESTful API"
        sessionStatus="completed"
        isSpacedReview={false}
        alreadyCompletedMode={false}
        hasCodeChallenge
        lastScore={0.85}
        lastAttemptId={null}
        tutorFeedback={null}
        updatedComp={comp}
        conceptCompletedNow
        sePhase1Completed
        domainCompleted
        unlockedConcepts={[]}
        onOpenTutorDrawer={vi.fn()}
        onRestartPractice={vi.fn()}
        onBackToRoadmap={vi.fn()}
      />,
    )
    expect(screen.queryByTestId('depth-phase1-celebration-banner')).not.toBeInTheDocument()
  })

  it('separates active goal badge from paused goal history in AdminPilotStudyPage (AC-V11.9-MILESTONE-05)', async () => {
    vi.spyOn(adminApi, 'apiAdminGetPilotSummary').mockResolvedValue({
      pilot_users_count: 1,
      demo_users_excluded: 0,
      qa_internal_users_excluded: 0,
      standard_users_count: 0,
      avg_pilot_mastery: 0.45,
      total_pilot_attempts: 10,
      total_pilot_rl_decisions: 8,
      pilot_zpd_feedback: { just_right: 2, too_hard: 0, too_easy: 0 },
      case_studies: [
        {
          id: 'u-1',
          username: 'nghiatq04_dev',
          display_name: 'Nghĩa Trần Quang',
          cohort_type: 'pilot',
          is_active: true,
          active_goal_blueprint: 'quality-devops-sre',
          goal_blueprints: ['quality-devops-sre', 'fresher-se-core', 'frontend-architecture'],
          concepts_touched: 6,
          concepts_proficient: 2,
          concepts_mastered: 1,
          avg_mastery: 0.45,
          attempts_count: 10,
          rl_decisions_count: 8,
          zpd_feedback: { just_right: 2, too_hard: 0, too_easy: 0 },
          created_at: '2026-12-25T00:00:00Z',
        },
      ],
    })

    render(<AdminPilotStudyPage onNotify={vi.fn()} />)
    await waitFor(() => expect(screen.getByTestId('pilot-active-goal-badge')).toBeInTheDocument())
    expect(screen.getByTestId('pilot-active-goal-badge')).toHaveTextContent('Đang học: quality-devops-sre')
    expect(screen.getByText(/Trước đó: fresher-se-core, frontend-architecture/)).toBeInTheDocument()
  })

  it('stops pushing a direct Phase 2 lesson on Hub and prompts choosing next specialization goal (AC-V11.9-MILESTONE-06)', () => {
    const sePath = {
      domain_slug: 'backend',
      goal_blueprint_slug: 'fresher-se-core',
      path_mode: 'se_adaptive' as const,
      goal_type: 'full_domain' as const,
      target_concept_slugs: [],
      goal_subgraph_slugs: [],
      weekly_minutes: 240,
      active_graph_version: 1,
      status: 'active' as const,
      goal_nodes_total: 33,
      goal_nodes_deep_or_more: 6,
      goal_nodes_mastered: 6,
      progress_pct: 18.2,
      se_phase: 'specialization' as const,
      phase_nodes_total: 6,
      phase_nodes_deep_or_more: 6,
      phase_nodes_mastered: 6,
      phase_progress_pct: 100,
    }
    const pendingRec: V2RecommendationResponse = {
      domain_slug: 'se_adaptive',
      status: 'active',
      recommended_action: {
        concept_slug: 'react-rendering',
        title: 'React Rendering Pipeline',
        tier: 3,
        learning_mode: 'Learn_New',
        reason_vi: 'Tiếp tục Pha 2',
        target_domain_slug: 'frontend',
      },
      decision_factors: [],
      policy_source: 'gnn_ppo',
      state_source: 'postgres',
      guardrail_applied: false,
      retention_alert: false,
      checkpoint_sha256: 'abc',
      se_phase: 'specialization',
      recommended_cluster: null,
      se_phase1_transition_pending: true,
    }

    const pendingMission = resolveLearnerNextMission({
      activePath: sePath,
      rec: pendingRec,
      discoveryCompleted: true,
      totalProficient: 6,
    })
    expect(pendingMission.stage).toBe('phase1_transition')

    const activeMission = resolveLearnerNextMission({
      activePath: sePath,
      rec: { ...pendingRec, se_phase1_transition_pending: false, recommended_cluster: 'frontend' },
      discoveryCompleted: true,
      totalProficient: 6,
    })
    expect(activeMission.stage).toBe('active_learning')

    const onOpenGoalChange = vi.fn()
    const onOpenSeRoadmap = vi.fn()
    render(
      <ActiveMissionHero
        domains={[
          {
            slug: 'backend',
            title: 'Backend',
            description: 'Backend',
            graph_version: 1,
            total_nodes: 12,
            shared_nodes_count: 6,
            user_summary: {
              surface_count: 0,
              applied_count: 0,
              deep_count: 0,
              mastery_count: 6,
              needs_review_count: 0,
              placement_completed: true,
            },
          },
        ]}
        totalProficient={6}
        totalNodes={33}
        needsReview={0}
        activePath={sePath}
        initialRec={pendingRec}
        discoveryCompleted
        onSelectDomainRoadmap={vi.fn()}
        onOpenSeRoadmap={onOpenSeRoadmap}
        onOpenGoalChange={onOpenGoalChange}
      />,
    )

    const stageEl = screen.getByTestId('hero-stage-phase1_transition')
    expect(stageEl).toHaveTextContent(/Hoàn thành Pha 1/i)
    expect(stageEl).toHaveTextContent(/Chọn mục tiêu chuyên ngành tiếp theo/i)
    expect(screen.queryByTestId('hero-primary-next-btn')).toBeNull()

    // D-83: primary CTA opens SE roadmap to pick a Phase 2 branch; secondary CTA switches goal away
    fireEvent.click(screen.getByTestId('hero-phase1-choose-goal-btn'))
    expect(onOpenSeRoadmap).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByTestId('hero-phase1-open-roadmap-btn'))
    expect(onOpenGoalChange).toHaveBeenCalledTimes(1)
  })
})
