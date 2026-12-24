import { useState } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as learnerApi from '../api'
import { DiscoveryReadonlyPanel } from '../components/learner/DiscoveryReadonlyPanel'
import { GoalChangeModal } from '../components/learner/GoalChangeModal'
import { LearnerAppShell } from '../shells/LearnerAppShell'
import type { ActiveView, SeGoalBlueprint, UserLearningPathResponse } from '../types'
import * as seHelpers from '../utils/seAdaptiveRoadmapHelpers'

const SAMPLE_BLUEPRINTS: SeGoalBlueprint[] = [
  {
    slug: 'fresher-se-core',
    title: 'Kỹ sư Phần mềm Toàn diện',
    description: '2 pha: 6 Core Spine + 5 cụm chuyên ngành',
    target_role: 'Software Engineer',
    primary_domain_slug: 'backend',
    path_mode: 'se_adaptive',
    goal_nodes: ['net-internet', 'os-basics'],
    default_weekly_minutes: 240,
  },
  {
    slug: 'junior-backend-dev',
    title: 'Lập trình viên Backend',
    description: 'Chuyên sâu API & Cơ sở dữ liệu',
    target_role: 'Backend Developer',
    primary_domain_slug: 'backend',
    path_mode: 'focused_domain',
    goal_nodes: ['api-rest'],
    default_weekly_minutes: 240,
  },
]

const SAMPLE_DOMAINS = {
  domains: [
    {
      slug: 'backend',
      title: 'Backend Engineering',
      description: 'API & Database',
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
}

const SE_SAVED_PATH: UserLearningPathResponse = {
  domain_slug: 'backend',
  goal_type: 'target_concept',
  goal_blueprint_slug: 'fresher-se-core',
  path_mode: 'se_adaptive',
  target_concept_slugs: ['net-internet', 'os-basics'],
  goal_subgraph_slugs: ['net-internet', 'os-basics'],
  weekly_minutes: 240,
  active_graph_version: 1,
  status: 'active',
  goal_nodes_total: 24,
  goal_nodes_deep_or_more: 0,
  goal_nodes_mastered: 0,
  progress_pct: 0,
}

const SE_REC_ACTIVE = {
  domain_slug: 'se_adaptive',
  status: 'active' as const,
  policy_source: 'gnn_ppo_v6_1',
  state_source: 'real_postgres',
  guardrail_applied: false,
  retention_alert: false,
  checkpoint_sha256: 'c12ba58f4ec144ee5a57759888613440a8a963c20a2d30f5302273b096f3848d',
  recommended_action: {
    concept_slug: 'net-internet',
    target_domain_slug: 'backend',
    title: 'Internet & Mô hình mạng',
    tier: 1,
    learning_mode: 'Learn_New' as const,
    reason_vi: 'Bắt đầu với trụ cột Core Spine đầu tiên.',
  },
  planned_next_steps: [],
}

const TEST_USER = {
  id: 'u-se-sync-1',
  username: 'se_learner',
  display_name: 'Học viên SE',
  role: 'learner' as const,
  state_version: 1,
}

function StatefulLearnerShell({ initialView }: { initialView: ActiveView }) {
  const [view, setView] = useState<ActiveView>(initialView)
  const [domainSlug, setDomainSlug] = useState<string>('backend')
  return (
    <LearnerAppShell
      user={TEST_USER}
      activeView={view}
      domainSlug={domainSlug}
      onNavigate={(nextView, params) => {
        setView(nextView)
        if (params?.domainSlug) setDomainSlug(params.domainSlug)
      }}
      onLogout={async () => {}}
    />
  )
}

function mockBaselineShellApis() {
  let savedGoalRes: {
    has_active_goal: boolean
    active_path: UserLearningPathResponse | null
    se_placement_completed: boolean
  } = {
    has_active_goal: false,
    active_path: null,
    se_placement_completed: false,
  }
  vi.spyOn(learnerApi, 'apiGetNotifications').mockResolvedValue({
    notifications: [],
    total: 0,
    unread_count: 0,
  })
  vi.spyOn(learnerApi, 'apiGetDomains').mockResolvedValue(SAMPLE_DOMAINS)
  vi.spyOn(learnerApi, 'apiGetGoalBlueprints').mockResolvedValue({ blueprints: SAMPLE_BLUEPRINTS })
  vi.spyOn(learnerApi, 'apiGetActiveLearningPath').mockImplementation(async () => savedGoalRes)
  vi.spyOn(learnerApi, 'apiSkipDiscovery').mockResolvedValue({ skipped: true })
  vi.spyOn(learnerApi, 'apiPutLearningPath').mockImplementation(async () => {
    savedGoalRes = {
      has_active_goal: true,
      active_path: SE_SAVED_PATH,
      se_placement_completed: false,
    }
    return SE_SAVED_PATH
  })
  vi.spyOn(learnerApi, 'apiGetV2Recommendation').mockResolvedValue(SE_REC_ACTIVE)
  vi.spyOn(learnerApi, 'apiGetFitAdvisor').mockResolvedValue({
    blueprints: [],
    should_suggest_pivot: false,
  })
  vi.spyOn(learnerApi, 'apiStartPlacement').mockResolvedValue({
    session_id: 'sess-se-sync',
    domain_slug: 'se_adaptive',
    max_questions: 6,
    current_question: {
      question_id: 'q1',
      concept_slug: 'net-internet',
      concept_title: 'Internet & Mô hình mạng',
      tier: 1,
      prompt: 'DNS có vai trò gì?',
      options: { A: 'Phân giải tên miền', B: 'Nén video' },
    },
  })
  vi.spyOn(learnerApi, 'apiSkipPlacement').mockImplementation(async () => {
    savedGoalRes = { ...savedGoalRes, se_placement_completed: true }
    return {
      domain_slug: 'se_adaptive',
      status: 'skipped',
      placement_completed: true,
    }
  })
  vi.spyOn(seHelpers, 'loadSeAdaptiveRoadmapBundle').mockResolvedValue({
    domains: SAMPLE_DOMAINS.domains,
    blueprints: SAMPLE_BLUEPRINTS,
    activeGoalRes: {
      has_active_goal: true,
      active_path: SE_SAVED_PATH,
      se_placement_completed: true,
    },
    seRec: SE_REC_ACTIVE,
    coreSpineEntries: [],
    coreDagNodes: [],
    clusterEntries: {
      backend: [],
      frontend: [],
      devops: [],
      data_engineering: [],
      testing_qa: [],
    },
    clusterNodes: {
      backend: [],
      frontend: [],
      devops: [],
      data_engineering: [],
      testing_qa: [],
    },
    domainBySlug: {},
    totalUniqueNodes: 33,
    coreMasteredCount: 0,
    specCompletedCount: 0,
    specTotalCount: 27,
    sePhase: 'core_spine',
    sePlacementCompleted: true,
  })
}

describe('Plumora v11.9: SE Toàn diện immediate state sync without F5', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('syncs direct SE Toàn diện goal pick straight into Hub banner, Hero SE label, Hero roadmap button & Rail', async () => {
    mockBaselineShellApis()
    vi.spyOn(learnerApi, 'apiGetDiscoveryStatus').mockResolvedValue({
      completed: false,
      skipped: false,
      should_prompt_discovery: true,
      profile: null,
    })

    render(<StatefulLearnerShell initialView="onboarding_discover" />)

    await waitFor(() => expect(screen.getByTestId('intro-direct-goal-btn')).toBeInTheDocument())
    fireEvent.click(screen.getByTestId('intro-direct-goal-btn'))
    fireEvent.click(screen.getByTestId('direct-goal-card-fresher-se-core'))
    fireEvent.click(screen.getByTestId('confirm-direct-goal-btn'))

    // Moves to SE Adaptive Placement first
    await waitFor(() => expect(screen.getByTestId('scr10-adaptive-placement')).toBeInTheDocument())

    // Navigate back to Hub via header logo (Rail is hidden in focus placement view) — no F5 reload!
    fireEvent.click(screen.getByTestId('header-home-logo-btn'))
    await waitFor(() => expect(screen.getByTestId('hub-se-adaptive-banner')).toBeInTheDocument())

    // Hero shows SE Toàn diện (NOT Backend) and hides discovery icon on Rail
    const hero = screen.getByTestId('active-mission-hero')
    await waitFor(() => expect(hero).toHaveTextContent('SE Toàn diện'))
    expect(hero).not.toHaveTextContent('· Backend Engineering')
    expect(screen.queryByTestId('nav-discovery-btn')).toBeNull()

    // Clicking "Xem bản đồ" on Hero opens SE Roadmap (not Backend domain_roadmap)
    fireEvent.click(screen.getByTestId('hero-open-roadmap-btn'))
    await waitFor(() => expect(screen.getByTestId('se-adaptive-roadmap-page')).toBeInTheDocument())
    expect(screen.getByTestId('rail-nav-roadmap-btn')).toHaveAttribute('aria-current', 'page')
  })

  it('syncs Plumi discovery SE Toàn diện choice directly to se_roadmap with active Rail & Plumi', async () => {
    mockBaselineShellApis()
    vi.spyOn(learnerApi, 'apiGetDiscoveryStatus').mockResolvedValue({
      completed: false,
      skipped: false,
      should_prompt_discovery: true,
      profile: null,
    })
    vi.spyOn(learnerApi, 'apiSubmitDiscovery').mockResolvedValue({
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
          fit_score: 92,
          challenge_track: false,
          score_breakdown: { interest: 100, zpd: 100, prereq_readiness: 75, time_fit: 85 },
          reasons: ['Phù hợp với người mới'],
          guardrail_note: null,
        },
      ],
    })

    render(<StatefulLearnerShell initialView="onboarding_discover" />)

    await waitFor(() => expect(screen.getByTestId('intro-start-discovery-btn')).toBeInTheDocument())
    fireEvent.click(screen.getByTestId('intro-start-discovery-btn'))
    fireEvent.click(screen.getByTestId('discovery-track-card-unsure_core'))
    fireEvent.click(screen.getByTestId('survey-next-step-btn'))
    fireEvent.click(screen.getByTestId('survey-next-step-btn'))
    fireEvent.click(screen.getByTestId('survey-next-step-btn'))
    fireEvent.click(screen.getByTestId('start-discovery-quiz-btn'))

    await waitFor(() =>
      expect(screen.getByTestId('discovery-choose-placement-fresher-se-core')).toBeInTheDocument(),
    )
    fireEvent.click(screen.getByTestId('discovery-choose-placement-fresher-se-core'))

    await waitFor(() => expect(screen.getByTestId('se-adaptive-roadmap-page')).toBeInTheDocument())
    expect(screen.getByTestId('rail-nav-roadmap-btn')).toHaveAttribute('aria-current', 'page')
    expect(screen.queryByTestId('nav-discovery-btn')).toBeNull()

    // Switch to Hub — banner renders immediately without F5
    fireEvent.click(screen.getByTestId('rail-nav-hub-btn'))
    await waitFor(() => expect(screen.getByTestId('hub-se-adaptive-banner')).toBeInTheDocument())
  })

  it('DiscoveryReadonlyPanel routes fresher-se-core to se_adaptive and GoalChangeModal pre-selects it', async () => {
    vi.spyOn(learnerApi, 'apiGetFitAdvisor').mockResolvedValue({
      blueprints: [],
      should_suggest_pivot: false,
    })
    const onRequestSwitchGoal = vi.fn()

    render(
      <DiscoveryReadonlyPanel
        profile={{
          interest_tracks: ['unsure_core'],
          experience_level: 'fresher',
          cluster_scores: { backend: 0.5, frontend: 0.4, devops: 0.3, data_engineering: 0.2, testing_qa: 0.2 },
          weekly_minutes: 240,
          answered_count: 5,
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
              score_breakdown: { interest: 90, zpd: 85, prereq_readiness: 80, time_fit: 90 },
              reasons: ['Nền tảng vững'],
              guardrail_note: null,
            },
          ],
        }}
        completedAt="2026-12-24T00:00:00Z"
        onSkipToHub={vi.fn()}
        onOpenRoadmap={vi.fn()}
        onRequestSwitchGoal={onRequestSwitchGoal}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: /Kỹ sư Phần mềm Toàn diện/ }))
    expect(onRequestSwitchGoal).toHaveBeenCalledWith('se_adaptive')

    render(
      <GoalChangeModal
        open={true}
        mode="change"
        blueprints={SAMPLE_BLUEPRINTS}
        currentDomainSlug="backend"
        currentBlueprintSlug="junior-backend-dev"
        initialDomainSlug="se_adaptive"
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    )

    expect(screen.getByTestId('goal-blueprint-fresher-se-core')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByTestId('goal-blueprint-junior-backend-dev')).toHaveAttribute(
      'aria-pressed',
      'false',
    )
    await waitFor(() => expect(learnerApi.apiGetFitAdvisor).toHaveBeenCalled())
  })
})
