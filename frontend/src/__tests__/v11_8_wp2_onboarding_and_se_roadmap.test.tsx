import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as api from '../api/learnerV2Api'
import { AdaptivePlacementPage } from '../pages/learner/AdaptivePlacementPage'
import { MultiDomainRoadmapPage } from '../pages/learner/MultiDomainRoadmapPage'
import { OnboardingDiscoveryPage } from '../pages/learner/OnboardingDiscoveryPage'
import { SeAdaptiveRoadmapPage } from '../pages/learner/SeAdaptiveRoadmapPage'
import * as seHelpers from '../utils/seAdaptiveRoadmapHelpers'

describe('Plumora v11.8 WP-2: 2-Track Onboarding, RIASEC, Core Spine Placement & /se-roadmap', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('shows 2-track Intro, lets Nhóm 1 pick goal directly, and hides Hero Banner in Nhóm 2 survey (AC-V11.8-05)', async () => {
    const bp = {
      slug: 'fresher-se-core',
      title: 'Lộ trình Kỹ sư Phần mềm Toàn diện',
      description: '6 Core Spine + 5 cụm',
      target_role: 'Software Engineer',
      primary_domain_slug: 'backend',
      path_mode: 'se_adaptive' as const,
      goal_nodes: ['net-internet', 'os-basics'],
      default_weekly_minutes: 240,
    }
    vi.spyOn(api, 'apiGetDiscoveryStatus').mockResolvedValue({
      completed: false,
      skipped: false,
      should_prompt_discovery: true,
      profile: null,
    })
    vi.spyOn(api, 'apiGetGoalBlueprints').mockResolvedValue({ blueprints: [bp] })
    vi.spyOn(api, 'apiSkipDiscovery').mockResolvedValue({ skipped: true })
    const mockLp = {
      domain_slug: 'backend',
      goal_type: 'target_concept',
      goal_blueprint_slug: 'fresher-se-core',
      path_mode: 'se_adaptive' as const,
      target_concept_slugs: bp.goal_nodes,
      goal_subgraph_slugs: bp.goal_nodes,
      weekly_minutes: 240,
      active_graph_version: 1,
      status: 'active',
      goal_nodes_total: 2,
      goal_nodes_deep_or_more: 0,
      goal_nodes_mastered: 0,
      progress_pct: 0,
    }
    vi.spyOn(api, 'apiPutLearningPath').mockResolvedValue(mockLp)
    const onSelectPlacement = vi.fn()

    const { unmount } = render(
      <OnboardingDiscoveryPage
        onSkipToHub={vi.fn()}
        onSelectBlueprintForPlacement={onSelectPlacement}
        onOpenRoadmap={vi.fn()}
      />,
    )

    await waitFor(() => {
      expect(screen.getByTestId('discovery-intro-view')).toBeInTheDocument()
    })
    fireEvent.click(screen.getByTestId('intro-direct-goal-btn'))
    fireEvent.click(screen.getByTestId('direct-goal-card-fresher-se-core'))
    fireEvent.click(screen.getByTestId('confirm-direct-goal-btn'))

    await waitFor(() => {
      expect(onSelectPlacement).toHaveBeenCalledWith('se_adaptive', 'fresher-se-core')
    })
    unmount()

    render(
      <OnboardingDiscoveryPage
        onSkipToHub={vi.fn()}
        onSelectBlueprintForPlacement={vi.fn()}
        onOpenRoadmap={vi.fn()}
      />,
    )
    await waitFor(() => {
      expect(screen.getByTestId('intro-start-discovery-btn')).toBeInTheDocument()
    })
    fireEvent.click(screen.getByTestId('intro-start-discovery-btn'))
    expect(screen.queryByTestId('discovery-intro-view')).not.toBeInTheDocument()
    expect(screen.getByTestId('discovery-track-card-infra_ops')).toBeInTheDocument()
    expect(screen.getByTestId('survey-skip-discovery-btn')).toBeInTheDocument()
    expect(screen.getByTestId('discovery-step-progress')).toBeInTheDocument()
  })

  it('supports skip-placement-btn on AdaptivePlacementPage for se_adaptive (AC-V11.8-07)', async () => {
    vi.spyOn(api, 'apiStartPlacement').mockResolvedValue({
      session_id: 'sess-se-1',
      domain_slug: 'se_adaptive',
      max_questions: 6,
      current_question: {
        question_id: 'q-core-1',
        concept_slug: 'net-internet',
        concept_title: 'Internet & Mô hình mạng',
        tier: 1,
        prompt: 'DNS dùng để làm gì?',
        options: { A: 'Phân giải tên miền', B: 'Nén ảnh' },
      },
    })
    const skipSpy = vi.spyOn(api, 'apiSkipPlacement').mockResolvedValue({
      domain_slug: 'se_adaptive',
      status: 'skipped',
      placement_completed: true,
    })
    const onSkipped = vi.fn()

    render(
      <AdaptivePlacementPage
        domainSlug="se_adaptive"
        onFinished={vi.fn()}
        onSkipped={onSkipped}
        onBack={vi.fn()}
      />,
    )
    await waitFor(() => {
      expect(screen.getByTestId('skip-placement-btn')).toBeInTheDocument()
    })
    fireEvent.click(screen.getByTestId('skip-placement-btn'))
    await waitFor(() => {
      expect(skipSpy).toHaveBeenCalledWith('se_adaptive')
      expect(onSkipped).toHaveBeenCalledWith('se_adaptive')
    })
  })

  it('renders dedicated 2-phase SeAdaptiveRoadmapPage with all 6 Core Spine nodes and hides backend placement banner on focused roadmap (AC-V11.8-08)', async () => {
    const mkNode = (slug: string, title: string, tier: number) => ({
      slug,
      node_idx: 0,
      title,
      tier,
      is_shared: true,
      prerequisites: [],
      prerequisite_titles: [],
      lesson_markdown: '',
      depth_level_norm: 0,
      peak_depth_level_norm: 0,
      depth_label: 'Mới bắt đầu',
      confidence: 0,
      stability_s: 3,
      code_practice_score: 0,
      retention_ebbinghaus: 1,
      needs_review: false,
      is_eligible: true,
      has_code_challenge: true,
      playbook_completed: false,
      highest_verified_tier: 0,
    })
    const coreNodes = [
      mkNode('net-internet', 'Internet & DNS', 1),
      mkNode('os-basics', 'Hệ điều hành', 1),
      mkNode('web-http', 'HTTP/HTTPS', 2),
      mkNode('db-relational', 'CSDL Quan hệ', 2),
      mkNode('docker-containers', 'Docker Containers', 2),
      mkNode('api-rest', 'RESTful API', 3),
    ]
    vi.spyOn(seHelpers, 'loadSeAdaptiveRoadmapBundle').mockResolvedValue({
      domains: [],
      blueprints: [],
      activeGoalRes: { has_active_goal: true, active_path: null, se_placement_completed: true },
      seRec: null,
      coreSpineEntries: coreNodes.map((n) => ({
        node: n,
        canonicalDomainSlug: n.slug === 'docker-containers' ? 'devops' : 'backend',
      })),
      coreDagNodes: coreNodes,
      clusterEntries: { backend: [], frontend: [], devops: [], data_engineering: [], testing_qa: [] },
      clusterNodes: { backend: [], frontend: [], devops: [], data_engineering: [], testing_qa: [] },
      domainBySlug: { 'docker-containers': 'devops' },
      totalUniqueNodes: 33,
      coreMasteredCount: 0,
      specCompletedCount: 0,
      specTotalCount: 27,
      sePhase: 'core_spine',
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
    await waitFor(() => {
      expect(screen.getByTestId('se-adaptive-roadmap-page')).toBeInTheDocument()
    })
    expect(screen.getByText('Lộ trình Kỹ sư Phần mềm Toàn diện')).toBeInTheDocument()
    expect(screen.getByTestId('se-cluster-tab-core')).toHaveTextContent('Trục nền Core (0/6)')
    expect(screen.getByText('Docker Containers')).toBeInTheDocument()
    unmount()

    vi.spyOn(api, 'apiGetDomainRoadmap').mockResolvedValue({
      domain_slug: 'backend',
      domain_title: 'Backend Engineering',
      graph_version: 1,
      nodes: [mkNode('net-internet', 'Internet & DNS', 1)],
    })
    vi.spyOn(api, 'apiGetV2Recommendation').mockResolvedValue({
      domain_slug: 'backend',
      status: 'active',
      recommended_action: null,
      policy_source: 'gnn_ppo',
      state_source: 'postgres',
      guardrail_applied: false,
      retention_alert: false,
      checkpoint_sha256: 'abc',
      node_features_snapshot: [],
    })
    const activeSePath = {
      domain_slug: 'backend',
      goal_type: 'target_concept',
      goal_blueprint_slug: 'fresher-se-core',
      path_mode: 'se_adaptive' as const,
      target_concept_slugs: ['net-internet'],
      goal_subgraph_slugs: ['net-internet'],
      weekly_minutes: 240,
      active_graph_version: 1,
      status: 'active',
      goal_nodes_total: 1,
      goal_nodes_deep_or_more: 0,
      goal_nodes_mastered: 0,
      progress_pct: 0,
    }
    vi.spyOn(api, 'apiGetLearningPath').mockResolvedValue(activeSePath)
    vi.spyOn(api, 'apiGetActiveLearningPath').mockResolvedValue({
      has_active_goal: true,
      active_path: activeSePath,
    })
    vi.spyOn(api, 'apiGetGoalBlueprints').mockResolvedValue({ blueprints: [] })
    vi.spyOn(api, 'apiGetDomains').mockResolvedValue({ domains: [] })

    render(
      <MultiDomainRoadmapPage
        domainSlug="backend"
        onBackToHub={vi.fn()}
        onOpenPlaybook={vi.fn()}
        onStartDepthProbe={vi.fn()}
        onStartCodeSandbox={vi.fn()}
        onStartReview={vi.fn()}
        onStartPlacement={vi.fn()}
      />,
    )
    await waitFor(() => {
      expect(screen.getByTestId('scr11-multi-domain-roadmap')).toBeInTheDocument()
    })
    expect(screen.queryByTestId('adaptive-placement-cta-banner')).not.toBeInTheDocument()
  })
})
