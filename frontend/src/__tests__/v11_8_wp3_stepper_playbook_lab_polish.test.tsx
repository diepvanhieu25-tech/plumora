import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as api from '../api/learnerV2Api'
import { DepthProbeStepperBar } from '../components/assessment/DepthProbeStepperBar'
import { InteractiveReviewLabPanel } from '../components/assessment/InteractiveReviewLabPanel'
import { LabOutcomeView } from '../components/assessment/LabOutcomeView'
import { ConceptJourneyStepper } from '../components/learner/ConceptJourneyStepper'
import { PlaybookReflectionCard } from '../components/learner/PlaybookReflectionCard'
import { QuickZpdFeedbackBar } from '../components/learner/QuickZpdFeedbackBar'
import { RetentionMeter } from '../components/ui/RetentionMeter'
import { DepthProbePage } from '../pages/learner/DepthProbePage'
import { LessonPlaybookPage } from '../pages/learner/LessonPlaybookPage'
import type { CodeChallengeOut, DepthStepItem, DomainRoadmapNode } from '../types'

const SAMPLE_NODE: DomainRoadmapNode = {
  node_idx: 0,
  slug: 'net-http',
  title: 'Giao thức HTTP',
  tier: 1,
  is_shared: true,
  prerequisites: [],
  lesson_markdown: '## 1. Tổng quan\nNội dung cơ bản.\n\n## 5. Tự suy ngẫm\n1. Vì sao HTTP là stateless?',
  depth_level_norm: 0.25,
  depth_label: 'Cơ bản',
  confidence: 0.5,
  stability_s: 2.0,
  retention_ebbinghaus: 1.0,
  is_eligible: true,
  playbook_completed: true,
  playbook_explicitly_completed: true,
  has_code_challenge: true,
  needs_review: false,
  code_practice_score: 0,
  highest_verified_tier: 1,
}

const PR_CHALLENGE: CodeChallengeOut = {
  challenge_id: 'ch-pr-wp3',
  concept_slug: 'net-http',
  title: 'Review middleware HTTP',
  lab_type: 'pr_review',
  prompt: 'Tìm lỗi trong PR diff.',
  language: 'python',
  buggy_starter_code: '',
  public_test_cases: [],
  timeout_ms: 2000,
  memory_limit_mb: 128,
  is_locked: false,
  current_depth_norm: 0.75,
  highest_verified_tier: 5,
  lab_config: {
    artifact_filename: 'http_middleware.py',
    artifact_lines: [
      'def handle(req):',
      '    token = req.headers.get("Authorization")',
      '    return verify(token)',
    ],
    diff_added_lines: [2],
    pr_branch: 'fix/auth-header',
    pr_author: 'dev',
    pr_summary: 'Thêm bước đọc header xác thực',
    root_cause_options: [{ id: 'c1', label: 'Thiếu kiểm tra header rỗng' }],
  },
}

const INCIDENT_CHALLENGE: CodeChallengeOut = {
  ...PR_CHALLENGE,
  challenge_id: 'ch-inc-wp3',
  lab_type: 'incident_triage',
  lab_config: {
    artifact_filename: 'pool.yaml',
    artifact_lines: ['pool_size: 2', 'timeout_ms: 100'],
    incident_severity: 'SEV-1',
    service_name: 'api-gateway',
    alert_metric: 'p99 4.8s',
    incident_log: 'ERROR pool exhausted\nWARN retrying',
    root_cause_options: [{ id: 'c1', label: 'Pool quá nhỏ' }],
  },
}

const STEP_ITEM: DepthStepItem = {
  question_id: 'q-t2',
  depth_tier: 2,
  task_type: 'essay',
  prompt: 'Giải thích cơ chế HTTP Keep-Alive.',
  options: null,
  rubric_summary: [{ name: 'Cơ chế', weight: 1 }],
}

describe('Plumora v11.8 WP-3: Stepper UX & Playbook / 5-Depth / Lab Polish', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('renders connected linear steppers with progress connector colors (AC-V11.8-09)', () => {
    const { rerender } = render(
      <ConceptJourneyStepper
        variant="inline"
        currentStep="depth_probe"
        playbookCompleted
        depthNorm={0.25}
        highestVerifiedTier={1}
        hasCodeChallenge
      />,
    )
    expect(screen.getByTestId('concept-stepper-connector-playbook').className).toContain('bg-brand')
    expect(screen.getByTestId('concept-stepper-connector-depth_probe').className).toContain('bg-outline-variant')

    rerender(
      <ConceptJourneyStepper
        variant="card"
        currentStep="engineering_lab"
        playbookCompleted
        depthNorm={0.75}
        highestVerifiedTier={5}
        hasCodeChallenge
      />,
    )
    expect(screen.getByTestId('concept-stepper-connector-playbook').className).toContain('bg-brand')
    expect(screen.getByTestId('concept-stepper-connector-depth_probe').className).toContain('bg-brand')

    render(
      <DepthProbeStepperBar
        isSpacedReview={false}
        sessionStatus="active"
        stepItem={STEP_ITEM}
        completedTiers={[{ tier: 1, score: 1.0 }]}
        updatedComp={null}
      />,
    )
    expect(screen.getByTestId('depth-probe-stepper-rail')).toBeInTheDocument()
    expect(screen.getByTestId('depth-stepper-connector-1').className).toContain('bg-brand')
    expect(screen.getByTestId('depth-stepper-connector-2').className).toContain('bg-outline-variant')
  })

  it('removes textarea from Playbook reflection, shows green mastery bar, and hides gray RetentionMeter below 50% (AC-V11.8-10)', async () => {
    vi.spyOn(api, 'apiGetConceptPlaybook').mockResolvedValue({
      domain_slug: 'backend',
      domain_title: 'Backend',
      node: SAMPLE_NODE,
    })

    const { container } = render(
      <PlaybookReflectionCard
        conceptSlug="net-http"
        questions={['Vì sao HTTP là stateless?']}
        hints={['Mỗi request độc lập và không lưu trạng thái session mặc định.']}
      />,
    )
    expect(container.querySelectorAll('textarea')).toHaveLength(0)
    fireEvent.click(screen.getByRole('button', { name: /Xem gợi ý đối chiếu/i }))
    expect(screen.getByText(/Mỗi request độc lập/)).toBeInTheDocument()

    render(
      <LessonPlaybookPage
        domainSlug="backend"
        conceptSlug="net-http"
        initialNode={SAMPLE_NODE}
        onBackToRoadmap={vi.fn()}
        onStartDepthProbe={vi.fn()}
        onStartCodeSandbox={vi.fn()}
      />,
    )
    expect(screen.getByTestId('playbook-mastery-progress').innerHTML).toContain('bg-primary')
    expect(screen.queryByTestId('retention-meter-bar')).toBeNull()

    const { rerender } = render(<RetentionMeter retention={0.4} needsReview={false} active={false} showSchedule />)
    expect(screen.queryByTestId('retention-meter-bar')).toBeNull()
    rerender(<RetentionMeter retention={0.85} needsReview={false} active={true} showSchedule />)
    expect(screen.getByTestId('retention-meter-bar')).toBeInTheDocument()
  })

  it('shows exit confirmation modal on Back during active DepthProbe and adaptive ZPD responses (AC-V11.8-11)', async () => {
    vi.spyOn(api, 'apiStartAssessmentV2').mockResolvedValue({
      session_id: 'sess-wp3',
      concept_slug: 'net-http',
      session_mode: 'depth_probe',
      session_status: 'active',
      current_depth_tier: 2,
      step_item: STEP_ITEM,
      attempts_used_at_tier: 0,
      max_attempts_at_tier: 3,
      steps_completed_in_session: 1,
    })
    vi.spyOn(api, 'apiGetConceptPlaybook').mockResolvedValue({
      domain_slug: 'backend',
      domain_title: 'Backend',
      node: SAMPLE_NODE,
    })
    const onBack = vi.fn()
    render(
      <DepthProbePage
        domainSlug="backend"
        conceptSlug="net-http"
        sessionMode="depth_probe"
        onBackToRoadmap={onBack}
      />,
    )

    await waitFor(() => expect(screen.getByText(/HTTP Keep-Alive/)).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: /Quay lại lộ trình/i }))
    expect(onBack).not.toHaveBeenCalled()
    expect(screen.getByText(/Rời phiên Kiểm tra Đào sâu đang làm dở/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục làm bài' }))
    expect(onBack).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: /Quay lại lộ trình/i }))
    fireEvent.click(screen.getByTestId('depth-probe-confirm-back-btn'))
    expect(onBack).toHaveBeenCalledTimes(1)

    vi.spyOn(api, 'apiSubmitZpdFeedback').mockResolvedValue({ attempt_id: 'a1', zpd_feedback: 'too_easy' })
    const { rerender } = render(<QuickZpdFeedbackBar attemptId="a1" />)
    const bar = screen.getByTestId('quick-zpd-feedback-bar')
    expect(bar.className).toContain('flex-col')
    expect(bar.className).not.toContain('sm:flex-row')
    const optionsGrid = screen.getByTestId('zpd-options-grid')
    expect(optionsGrid.className).toContain('grid-cols-3')
    expect(screen.getByTestId('zpd-btn-too_easy').className).toContain('whitespace-nowrap')
    expect(screen.getByTestId('zpd-btn-just_right').className).toContain('whitespace-nowrap')
    expect(screen.getByTestId('zpd-btn-too_hard').className).toContain('whitespace-nowrap')
    expect(bar.textContent).not.toContain('nghiên cứu thử nghiệm')
    expect(bar.textContent).toContain('tinh chỉnh nhịp độ')
    fireEvent.click(screen.getByTestId('zpd-btn-too_easy'))
    expect((await screen.findByTestId('zpd-adaptive-response')).textContent).toContain('tăng tốc')

    rerender(<QuickZpdFeedbackBar attemptId="a2" compact allowSkip />)
    const skipBtn = screen.getByTestId('zpd-skip-btn')
    expect(screen.getByTestId('zpd-options-grid').contains(skipBtn)).toBe(false)
    fireEvent.click(screen.getByTestId('zpd-btn-too_hard'))
    expect((await screen.findByTestId('zpd-adaptive-response')).textContent).toContain('ví dụ nền')
    expect(screen.queryByTestId('zpd-skip-btn')).toBeNull()

    rerender(<QuickZpdFeedbackBar attemptId="a3" compact />)
    fireEvent.click(screen.getByTestId('zpd-btn-just_right'))
    expect((await screen.findByTestId('zpd-adaptive-response')).textContent).toContain('tối ưu')
  })

  it('refines LabOutcomeView labels and removes "Chọn chuyên ngành khác" (AC-V11.8-12)', () => {
    render(
      <LabOutcomeView
        conceptTitle="Giao thức HTTP"
        attemptId="att-wp3"
        competency={{
          depth_level_norm: 1.0,
          depth_label: 'Làm chủ',
          confidence: 0.95,
          stability_s: 6.0,
          retention_ebbinghaus: 1.0,
          highest_verified_tier: 5,
        }}
        onBackToWorkspace={vi.fn()}
        onBackToRoadmap={vi.fn()}
        onOpenHub={vi.fn()}
      />,
    )
    expect(screen.getByTestId('back-to-lab-workspace-btn').textContent?.trim()).toBe('Xem lại bài làm')
    expect(screen.getByTestId('lab-outcome-back-roadmap-btn').textContent).toContain('Về bản đồ lộ trình')
    expect(screen.queryByText('Chọn chuyên ngành khác')).toBeNull()
  })

  it('shows prominent 3-step guide and separates PR diff + line color from graded-correct color (AC-V11.8-13)', () => {
    const { rerender } = render(
      <InteractiveReviewLabPanel
        domainSlug="backend"
        conceptSlug="net-http"
        challenge={PR_CHALLENGE}
        isLocked={false}
        openedAtMs={Date.now()}
        onSubmitted={vi.fn()}
      />,
    )
    expect(screen.getByTestId('review-lab-guide-steps')).toBeInTheDocument()
    expect(screen.getByTestId('pr-diff-added-legend')).toBeInTheDocument()
    const addedLine = screen.getByTestId('review-line-2')
    expect(addedLine.className).toContain('bg-info-ink/15')
    expect(addedLine.className).not.toContain('bg-primary/10')

    rerender(
      <InteractiveReviewLabPanel
        domainSlug="backend"
        conceptSlug="net-http"
        challenge={INCIDENT_CHALLENGE}
        isLocked={false}
        openedAtMs={Date.now()}
        onSubmitted={vi.fn()}
      />,
    )
    expect(screen.getByTestId('review-lab-guide-steps').textContent).toContain('Hướng dẫn 3 bước hoàn thành')

    rerender(
      <InteractiveReviewLabPanel
        domainSlug="backend"
        conceptSlug="net-http"
        challenge={PR_CHALLENGE}
        isLocked={false}
        openedAtMs={Date.now()}
        persistedReview={{
          selectedLines: [2],
          selectedCauses: ['c1'],
          explanation: 'Cần kiểm tra header Authorization trước khi gọi verify để tránh lỗi.',
          reviewResult: {
            attempt_id: 'att-rev-1',
            idempotent_replay: false,
            passed: true,
            total_score: 0.9,
            line_score: 1,
            cause_score: 1,
            rubric_score: 0.8,
            grader_source: 'llm',
            line_feedback: { matched: [2], missed: [], extra: [] },
            cause_feedback: { matched: ['c1'], missed: [], extra: [] },
            tutor_feedback: { summary: 'Đạt chuẩn', criteria_results: [] },
            updated_competency: {
              depth_level_norm: 1,
              depth_label: 'Làm chủ',
              confidence: 0.95,
              stability_s: 6,
              retention_ebbinghaus: 1,
              highest_verified_tier: 5,
            },
          },
        }}
        onSubmitted={vi.fn()}
      />,
    )
    expect(screen.getByTestId('review-line-2').className).toContain('bg-primary/30')
    expect(screen.getByTestId('review-lab-feedback').textContent).toContain('Xanh lá = Chấm đúng')
  })
})
