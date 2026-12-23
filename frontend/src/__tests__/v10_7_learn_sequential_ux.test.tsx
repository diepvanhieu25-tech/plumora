import { createRef } from 'react'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as api from '../api'
import * as adminApi from '../api/adminApi'
import { SafetyAnalyticsCharts } from '../components/admin/SafetyAnalyticsCharts'
import { CodeExecutionConsole } from '../components/assessment/CodeExecutionConsole'
import { DepthProbeQuestionCard } from '../components/assessment/DepthProbeQuestionCard'
import { DepthProbeSummaryCard } from '../components/assessment/DepthProbeSummaryCard'
import { AdminUsersRbacPage } from '../pages/admin/AdminUsersRbacPage'
import { AdaptivePlacementPage } from '../pages/learner/AdaptivePlacementPage'
import { MultiDomainHubPage } from '../pages/learner/MultiDomainHubPage'
import type { DepthStepItem, RemediationPlanOut } from '../types'
import type { ModelRegistryItem } from '../types/admin'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('Plumora v10.7 Sequential Learning UX & Clarity', () => {
  it('AdaptivePlacementPage renders neutral UNSURE feedback & never falsely marks unasked tiers as Đã qua', async () => {
    vi.spyOn(api, 'apiStartPlacement').mockResolvedValue({
      session_id: 'ps1',
      domain_slug: 'backend',
      max_questions: 6,
      current_question: {
        question_id: 'pq1',
        concept_slug: 'net-internet',
        concept_title: 'HTTP & Mạng Internet',
        tier: 2,
        prompt: 'Cơ chế DNS hoạt động như thế nào?',
        options: { A: 'Đáp án A', B: 'Đáp án B' },
      },
    })
    vi.spyOn(api, 'apiSubmitPlacementAnswer').mockResolvedValue({
      idempotent_replay: false,
      step_passed: false,
      is_unsure: true,
      placement_status: 'in_progress',
      next_question: {
        question_id: 'pq2',
        concept_slug: 'os-basics',
        concept_title: 'Hệ điều hành',
        tier: 1,
        prompt: 'Process vs Thread?',
        options: { A: 'P', B: 'T' },
      },
      initialized_nodes: [
        {
          concept_slug: 'net-internet',
          concept_title: 'HTTP & Mạng Internet',
          depth_level_norm: 0.0,
          confidence: 0.3,
          stability_s: 3.0,
          placement_cleared: false,
        },
      ],
    })

    render(
      <AdaptivePlacementPage domainSlug="backend" onFinished={vi.fn()} onBack={vi.fn()} />,
    )

    await screen.findByText('HTTP & Mạng Internet')
    // Tier 1 was NOT asked -> must NOT show 'Đã qua' when starting at Tier 2
    expect(screen.queryByText('Đã qua')).toBeNull()

    fireEvent.click(screen.getByDisplayValue('UNSURE'))
    fireEvent.click(screen.getByRole('button', { name: /Kiểm tra đáp án/i }))

    const fb = await screen.findByTestId('placement-step-feedback')
    expect(fb).toHaveTextContent(/Đã ghi nhận bạn chưa nắm chắc chủ đề này/)
    expect(fb.textContent).not.toContain('Chưa chính xác')
  })

  it('DepthProbeSummaryCard shows warning + RemediationCard on ceiling_reached even at depth 0.75 without Lab CTA', () => {
    const remediationPlan: RemediationPlanOut = {
      reason_vi: 'Bạn chưa vượt qua Tầng 4 sau 3 lần thử.',
      failed_tier: 4,
      highest_passed_tier: 3,
      weak_criteria: [
        {
          name: 'Đánh đổi hiệu năng',
          score: 0.0,
          socratic_hint: 'So sánh latency khi cache miss.',
          missing_keywords: ['latency'],
        },
      ],
      recommended_playbook_sections: ['Cơ chế Cache & Invalidation'],
      weak_prerequisites: [],
      repeat_ceiling_count: 1,
      primary_cta: {
        label: 'Ôn lại Playbook',
        href: '/domains/backend/concepts/net-internet/playbook',
      },
      secondary_cta: { label: 'Làm lại từ Tầng 4', next_tier: 4 },
    }

    render(
      <DepthProbeSummaryCard
        domainSlug="backend"
        conceptSlug="net-internet"
        conceptTitle="HTTP & Mạng Internet"
        sessionStatus="ceiling_reached"
        isSpacedReview={false}
        alreadyCompletedMode={false}
        hasCodeChallenge
        lastScore={0.5}
        lastAttemptId={null}
        failedTier={4}
        remediationPlan={remediationPlan}
        tutorFeedback={null}
        updatedComp={{
          depth_level_norm: 0.75,
          depth_label: 'Deep Understanding',
          confidence: 0.85,
          stability_s: 3.0,
          retention_ebbinghaus: 1.0,
          highest_verified_tier: 3,
        }}
        conceptCompletedNow={false}
        unlockedConcepts={[]}
        onOpenTutorDrawer={vi.fn()}
        onRestartPractice={vi.fn()}
        onRetryCeiling={vi.fn()}
        onOpenConceptPlaybook={vi.fn()}
        onStartCodeSandbox={vi.fn()}
        onBackToRoadmap={vi.fn()}
      />,
    )

    expect(screen.getByTestId('depth-probe-remediation-card')).toBeInTheDocument()
    expect(screen.getByText(/Chưa vượt qua Tầng 4/)).toBeInTheDocument()
    expect(screen.getByTestId('remediation-open-playbook-btn')).toHaveTextContent('Ôn lại Playbook')
    expect(screen.queryByText(/Sang Engineering Lab/)).toBeNull()
  })

  it('DepthProbeQuestionCard renders cumulative rubric checklist, 3-attempt badge, and hides Abandon in spaced_review', () => {
    const step: DepthStepItem = {
      question_id: 'dq1',
      depth_tier: 4,
      task_type: 'troubleshooting',
      prompt: 'Phân tích bottleneck kết nối HTTP.',
      options: null,
      rubric_summary: [
        { name: 'Connection Pool', weight: 0.5 },
        { name: 'Timeout Guard', weight: 0.5 },
      ],
    }

    const { rerender } = render(
      <DepthProbeQuestionCard
        stepItem={step}
        isSpacedReview={false}
        isMcq={false}
        selectedOption=""
        onSelectOption={vi.fn()}
        writtenExplanation=""
        onWrittenExplanationChange={vi.fn()}
        mcqFeedback={null}
        canSubmit={false}
        submitting={false}
        attemptsUsed={1}
        maxAttempts={3}
        priorCriteriaStatus={{
          'Connection Pool': { score: 1.0, weight: 0.5, preserved_from_prior: true },
        }}
        onContinueAfterMcq={vi.fn()}
        onRequestAbandon={vi.fn()}
        onSubmit={vi.fn()}
      />,
    )

    expect(screen.getByTestId('depth-attempt-badge')).toHaveTextContent('Lần thử 2/3')
    expect(screen.getByTestId('rubric-cumulative-checklist')).toHaveTextContent('Đã bảo lưu')
    expect(screen.getByTestId('abandon-assessment-btn')).toHaveTextContent(
      'Kết thúc & Chốt kết quả sớm?',
    )

    rerender(
      <DepthProbeQuestionCard
        stepItem={step}
        isSpacedReview
        isMcq={false}
        selectedOption=""
        onSelectOption={vi.fn()}
        writtenExplanation=""
        onWrittenExplanationChange={vi.fn()}
        mcqFeedback={null}
        canSubmit={false}
        submitting={false}
        attemptsUsed={0}
        maxAttempts={3}
        onContinueAfterMcq={vi.fn()}
        onRequestAbandon={vi.fn()}
        onSubmit={vi.fn()}
      />,
    )
    expect(screen.queryByTestId('abandon-assessment-btn')).toBeNull()
  })

  it('CodeExecutionConsole hides premature ZPD bar on runs 1-2 and reveals stuck-helper at run >= 3 fail', () => {
    const failedResult = {
      attempt_id: 'a1',
      idempotent_replay: false,
      passed_tests: 1,
      total_tests: 3,
      code_score: 0.33,
      runtime_ms: 42,
      memory_kb: 1024,
      test_results: [{ name: 'case1', passed: false }],
      updated_competency: {
        depth_level_norm: 0.75,
        depth_label: 'Deep Understanding',
        confidence: 0.9,
        stability_s: 3.0,
        retention_ebbinghaus: 1.0,
      },
    }

    const { rerender } = render(
      <CodeExecutionConsole
        language="python"
        timeoutMs={3000}
        running={false}
        runCount={1}
        runError={null}
        result={failedResult}
        hasCompletionState={false}
        onOpenCompletionModal={vi.fn()}
        consoleRef={createRef()}
        testRowsRef={createRef()}
      />,
    )
    expect(screen.queryByTestId('quick-zpd-feedback-bar')).toBeNull()

    rerender(
      <CodeExecutionConsole
        language="python"
        timeoutMs={3000}
        running={false}
        runCount={3}
        runError={null}
        result={failedResult}
        hasCompletionState={false}
        onOpenCompletionModal={vi.fn()}
        consoleRef={createRef()}
        testRowsRef={createRef()}
      />,
    )
    expect(screen.getByTestId('quick-zpd-feedback-bar')).toBeInTheDocument()
  })

  it('MultiDomainHubPage unlocks all 5 SE domains in se_adaptive mode and Back-Office uses Nhóm học viên (Cohort) + Base 1.000 note', async () => {
    vi.spyOn(api, 'apiGetDomains').mockResolvedValue({
      unique_concepts_total: 33,
      unique_learned_total: 0,
      unique_proficient_total: 0,
      unique_needs_review_total: 0,
      avg_retention_ebbinghaus: null,
      due_review_items: [],
      domains: [
        {
          slug: 'backend',
          title: 'Kỹ thuật Backend',
          description: 'API',
          total_nodes: 12,
          shared_nodes_count: 5,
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
        {
          slug: 'frontend',
          title: 'Kỹ thuật Frontend',
          description: 'UI',
          total_nodes: 9,
          shared_nodes_count: 3,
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
    })
    vi.spyOn(api, 'apiGetGoalBlueprints').mockResolvedValue({ blueprints: [] })
    vi.spyOn(api, 'apiGetActiveLearningPath').mockResolvedValue({
      has_active_goal: true,
      active_path: {
        domain_slug: 'backend',
        goal_type: 'target_concept',
        goal_blueprint_slug: 'fresher-se-core',
        path_mode: 'se_adaptive',
        target_concept_slugs: ['net-internet'],
        goal_subgraph_slugs: ['net-internet'],
        weekly_minutes: 180,
        active_graph_version: 1,
        status: 'active',
        goal_nodes_total: 1,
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
    await screen.findByText(/Lộ trình SE Toàn diện đang mở/i)
    expect(screen.queryByText(/Ngoài mục tiêu hiện tại/)).toBeNull()

    vi.spyOn(adminApi, 'apiAdminListUsers').mockResolvedValue({
      total: 1,
      users: [
        {
          id: 'u1',
          username: 'pilot1',
          display_name: 'Pilot One',
          role: 'learner',
          cohort_type: 'pilot',
          is_active: true,
          created_at: '2026-12-08T00:00:00Z',
        },
      ],
    })

    cleanup()
    render(<AdminUsersRbacPage onNotify={vi.fn()} />)
    await waitFor(() => {
      expect(screen.getByText('Nhóm học viên (Cohort)')).toBeInTheDocument()
    })
    expect(screen.queryByText(/đoàn hệ/i)).toBeNull()

    const mockModel: ModelRegistryItem = {
      model_id: 'm1',
      version_tag: 'gnn_ppo_v6_base',
      checkpoint_sha256: 'abc123',
      is_active: true,
      gate_verdict: 'PASSED',
      kl_divergence: 0.0,
      created_at: '2026-12-08T00:00:00Z',
      eval_metrics: {
        mean_reward_ratio_vs_prod: 1.0,
        invalid_action_rate_unmasked: 0.0,
        masked_violation_rate: 0.0,
      },
    }
    render(<SafetyAnalyticsCharts models={[mockModel]} selectedCandidate={mockModel} klMax={0.02} />)
    fireEvent.click(screen.getByRole('button', { name: 'Hiệu quả vs Prod' }))
    expect(screen.getByText(/Mốc chuẩn bản gốc = 1\.000/)).toBeInTheDocument()
  })
})
