import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as api from '../api'
import * as authApi from '../api/authApi'
import { CodeSyntaxEditor } from '../components/assessment/CodeSyntaxEditor'
import { GoalChangeModal } from '../components/learner/GoalChangeModal'
import { PlaybookQuickCheckPanel } from '../components/learner/PlaybookQuickCheckPanel'
import { LearnerAuthPage } from '../pages/auth/LearnerAuthPage'
import { LessonPlaybookPage } from '../pages/learner/LessonPlaybookPage'
import { SeAdaptiveRoadmapPage } from '../pages/learner/SeAdaptiveRoadmapPage'
import type { DomainRoadmapNode, SeGoalBlueprint, V2RecommendationResponse } from '../types'
import { resolveLearnerNextMission } from '../utils/learnerMissionResolver'
import * as seHelpers from '../utils/seAdaptiveRoadmapHelpers'

function mkNode(slug: string, title: string, tier: number, depth = 0): DomainRoadmapNode {
  return {
    slug,
    node_idx: tier,
    title,
    tier,
    is_shared: false,
    lesson_markdown: '',
    prerequisites: [],
    depth_level_norm: depth,
    depth_label: depth >= 1 ? 'Mastery' : 'Surface',
    confidence: depth,
    stability_s: 5,
    code_practice_score: 0,
    retention_ebbinghaus: 1,
    needs_review: false,
    is_eligible: true,
    has_code_challenge: true,
    playbook_completed: depth >= 0.25,
    highest_verified_tier: 0,
  }
}

const SAMPLE_BP: SeGoalBlueprint = {
  slug: 'backend-microservices',
  title: 'Backend Engineer',
  target_role: 'Backend',
  description: 'Backend track',
  primary_domain_slug: 'backend',
  goal_nodes: ['net-internet'],
  default_weekly_minutes: 180,
  path_mode: 'focused_domain',
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('WP-C Frontend Regressions (AC-V11.9-STAB-C01..C12)', () => {
  it('PlaybookQuickCheckPanel shows honest 0/2 self-review outcome and error highlight on wrong choices', () => {
    render(
      <PlaybookQuickCheckPanel
        microChecks={[
          {
            id: 'mc1',
            prompt: 'Q1',
            options: { A: 'Opt A', B: 'Opt B' },
            correct_key: undefined,
            explanation: 'Exp 1',
          },
          {
            id: 'mc2',
            prompt: 'Q2',
            options: { A: 'Opt A2', B: 'Opt B2' },
            correct_key: undefined,
            explanation: 'Exp 2',
          },
        ]}
        selectedAnswers={{ mc1: 'A', mc2: 'B' }}
        onSelectAnswer={vi.fn()}
        isPlaybookCompleted
        depthLevelNorm={1.0}
        selfReviewOutcome={{
          passed: false,
          correct: 0,
          total: 2,
          correctKeys: { mc1: 'B', mc2: 'A' },
        }}
        onResetSelfReview={vi.fn()}
        submitting={false}
        cooldownSeconds={0}
        errorFeedback={null}
        onSubmit={vi.fn()}
      />,
    )
    expect(screen.getByTestId('quick-check-score-badge')).toHaveTextContent('Tự ôn: 0/2 câu đúng')
    expect(screen.getByText(/Kết quả tự ôn: 0\/2 câu đúng/)).toBeInTheDocument()
    expect(screen.getByTestId('retry-self-review-btn')).toBeInTheDocument()
    expect(screen.queryByText(/Đã đạt 2\/2/)).not.toBeInTheDocument()
    expect(screen.queryByTestId('complete-playbook-btn')).not.toBeInTheDocument()
    expect(screen.getByTestId('micro-check-opt-mc1-A').className).toMatch(/error/)
    expect(screen.getByTestId('micro-check-opt-mc1-B').className).toMatch(/primary/)
  })

  it('CodeSyntaxEditor blocks Ctrl+Enter when isLocked is true', () => {
    const onRun = vi.fn()
    const onTryRun = vi.fn()
    render(
      <CodeSyntaxEditor
        filename="solution.py"
        language="python"
        value="def foo():\n    return 1"
        onChange={vi.fn()}
        onReset={vi.fn()}
        onTryRun={onTryRun}
        onRun={onRun}
        isLocked
      />,
    )
    const ta = screen.getByRole('textbox')
    fireEvent.keyDown(ta, { key: 'Enter', ctrlKey: true })
    fireEvent.keyDown(ta, { key: 'Enter', ctrlKey: true, shiftKey: true })
    expect(onTryRun).not.toHaveBeenCalled()
    expect(onRun).not.toHaveBeenCalled()
  })

  it('resolveLearnerNextMission prioritizes ebbinghaus_review over phase1_transition and aligns se_adaptive pre_placement', () => {
    const reviewRec: V2RecommendationResponse = {
      domain_slug: 'se_adaptive',
      status: 'active',
      recommended_action: {
        concept_slug: 'net-internet',
        title: 'Internet',
        tier: 1,
        learning_mode: 'Spaced_Review',
        reason_vi: 'Cần ôn tập ngay',
      },
      policy_source: 'gnn_ppo',
      state_source: 'sql',
      guardrail_applied: true,
      retention_alert: true,
      checkpoint_sha256: 'abc',
      node_features_snapshot: [],
      se_phase1_transition_pending: true,
    }
    const r1 = resolveLearnerNextMission({
      activePath: {
        domain_slug: 'backend',
        path_mode: 'se_adaptive',
        goal_blueprint_slug: 'fresher-se-core',
        goal_type: 'target_concept',
        target_concept_slugs: ['net-internet'],
        goal_subgraph_slugs: ['net-internet'],
        active_graph_version: 1,
        status: 'active',
        weekly_minutes: 180,
        goal_nodes_total: 33,
        goal_nodes_mastered: 6,
        goal_nodes_deep_or_more: 6,
        progress_pct: 18,
      },
      rec: reviewRec,
      discoveryCompleted: true,
      sePlacementCompleted: true,
      learnedCount: 6,
    })
    expect(r1.stage).toBe('ebbinghaus_review')

    const r2 = resolveLearnerNextMission({
      activePath: {
        domain_slug: 'backend',
        path_mode: 'se_adaptive',
        goal_blueprint_slug: 'fresher-se-core',
        goal_type: 'target_concept',
        target_concept_slugs: ['net-internet'],
        goal_subgraph_slugs: ['net-internet'],
        active_graph_version: 1,
        status: 'active',
        weekly_minutes: 180,
        goal_nodes_total: 33,
        goal_nodes_mastered: 0,
        goal_nodes_deep_or_more: 0,
        progress_pct: 0,
      },
      rec: null,
      discoveryCompleted: true,
      sePlacementCompleted: false,
      learnedCount: 0,
    })
    expect(r2.stage).toBe('pre_placement')
  })

  it('GoalChangeModal does not require switch confirmation checkbox when updating weekly minutes on same goal', () => {
    render(
      <GoalChangeModal
        open
        mode="change"
        blueprints={[SAMPLE_BP]}
        currentDomainSlug="backend"
        currentBlueprintSlug="backend-microservices"
        currentWeeklyMinutes={180}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    )
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    const submitBtn = screen.getByTestId('confirm-goal-change-btn')
    expect(submitBtn).not.toBeDisabled()
    expect(submitBtn).toHaveTextContent('Cập nhật thời lượng')
  })

  it('SeAdaptiveRoadmapPage renders RoadmapGoalLockBanner when learner is on a focused_domain goal', async () => {
    vi.spyOn(seHelpers, 'loadSeAdaptiveRoadmapBundle').mockResolvedValue({
      domains: [],
      blueprints: [SAMPLE_BP],
      activeGoalRes: {
        has_active_goal: true,
        se_placement_completed: false,
        active_path: {
          domain_slug: 'backend',
          path_mode: 'focused_domain',
          goal_blueprint_slug: 'backend-microservices',
          goal_type: 'target_concept',
          target_concept_slugs: ['net-internet'],
          goal_subgraph_slugs: ['net-internet'],
          active_graph_version: 1,
          status: 'active',
          weekly_minutes: 180,
          goal_nodes_total: 12,
          goal_nodes_mastered: 1,
          goal_nodes_deep_or_more: 1,
          progress_pct: 8,
        },
      },
      seRec: null,
      coreSpineEntries: [{ node: mkNode('net-internet', 'Internet', 1, 0), canonicalDomainSlug: 'backend' }],
      coreDagNodes: [mkNode('net-internet', 'Internet', 1, 0)],
      clusterEntries: { backend: [], frontend: [], devops: [], data_engineering: [], testing_qa: [] },
      clusterNodes: { backend: [], frontend: [], devops: [], data_engineering: [], testing_qa: [] },
      domainBySlug: { 'net-internet': 'backend' },
      totalUniqueNodes: 33,
      coreMasteredCount: 0,
      specCompletedCount: 0,
      specTotalCount: 27,
      sePhase: 'core_spine',
      sePlacementCompleted: false,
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
    expect(await screen.findByTestId('roadmap-goal-locked-banner')).toBeInTheDocument()
  })

  it('LearnerAuthPage renders Pilot invite code above OAuth buttons on /register when required', async () => {
    vi.spyOn(authApi, 'apiGetAuthProviders').mockResolvedValue({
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
        pilotCodeInput=""
        onPilotCodeChange={vi.fn()}
        authError={null}
        isLoading={false}
        onSubmit={vi.fn()}
      />,
    )
    await waitFor(() => expect(screen.getByTestId('oauth-google-btn')).toBeInTheDocument())
    const pilotInput = screen.getByTestId('input-pilot-code')
    const googleBtn = screen.getByTestId('oauth-google-btn')
    expect(Boolean(pilotInput.compareDocumentPosition(googleBtn) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true)
    expect(screen.getAllByTestId('input-pilot-code')).toHaveLength(1)
  })

  it('LessonPlaybookPage retry-self-review-btn unlocks choices even when playbook_explicitly_completed is true', async () => {
    const masteredNode: DomainRoadmapNode = {
      ...mkNode('net-internet', 'Internet', 1, 1.0),
      playbook_completed: true,
      playbook_explicitly_completed: false,
      highest_verified_tier: 5,
      diagram_dsl_json: {
        title: 'Internet',
        nodes: [],
        edges: [],
        steps: [],
        micro_checks: [
          { id: 'mc1', prompt: 'Q1?', options: { A: 'Opt A', B: 'Opt B' } },
          { id: 'mc2', prompt: 'Q2?', options: { A: 'Opt A2', B: 'Opt B2' } },
        ],
      },
    }
    const masteredNodeAfterRefetch: DomainRoadmapNode = {
      ...masteredNode,
      playbook_explicitly_completed: true,
    }
    const getSpy = vi.spyOn(api, 'apiGetConceptPlaybook').mockResolvedValue({
      domain_slug: 'backend',
      domain_title: 'Backend',
      node: masteredNode,
    })
    vi.spyOn(api, 'apiCompletePlaybook').mockResolvedValue({
      domain_slug: 'backend',
      concept_slug: 'net-internet',
      playbook_completed: true,
      idempotent_replay: false,
      updated_competency: {
        depth_level_norm: 1.0,
        depth_label: 'Mastery',
        confidence: 0.95,
        stability_s: 10,
        retention_ebbinghaus: 1.0,
      },
      quick_check_passed: false,
      quick_check_correct: 0,
      quick_check_total: 2,
      quick_check_correct_keys: { mc1: 'B', mc2: 'A' },
      quick_check_explanations: { mc1: 'Exp 1', mc2: 'Exp 2' },
      unlocked_concepts: [],
    })

    const { rerender } = render(
      <LessonPlaybookPage
        domainSlug="backend"
        conceptSlug="net-internet"
        initialNode={masteredNode}
        onBackToRoadmap={vi.fn()}
        onStartDepthProbe={vi.fn()}
        onStartCodeSandbox={vi.fn()}
      />,
    )

    fireEvent.click(await screen.findByTestId('micro-check-opt-mc1-A'))
    fireEvent.click(screen.getByTestId('micro-check-opt-mc2-B'))
    fireEvent.click(screen.getByTestId('complete-playbook-btn'))

    expect(await screen.findByTestId('quick-check-score-badge')).toHaveTextContent(
      'Tự ôn: 0/2 câu đúng',
    )

    // Simulate refetched/previously completed server node before clicking retry
    getSpy.mockResolvedValue({
      domain_slug: 'backend',
      domain_title: 'Backend',
      node: masteredNodeAfterRefetch,
    })
    rerender(
      <LessonPlaybookPage
        domainSlug="backend"
        conceptSlug="net-internet"
        initialNode={masteredNodeAfterRefetch}
        onBackToRoadmap={vi.fn()}
        onStartDepthProbe={vi.fn()}
        onStartCodeSandbox={vi.fn()}
      />,
    )

    fireEvent.click(await screen.findByTestId('retry-self-review-btn'))

    await waitFor(() => {
      expect(screen.getByTestId('complete-playbook-btn')).toHaveTextContent('Chấm bài tự ôn tập')
    })
    expect(screen.getByTestId('micro-check-opt-mc1-A')).not.toBeDisabled()
    expect(screen.queryByText(/Đã đạt 2\/2/)).not.toBeInTheDocument()
  })
})
