import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as api from '../api/learnerV2Api'
import { DepthProbeQuestionCard } from '../components/assessment/DepthProbeQuestionCard'
import { DepthProbeSummaryCard } from '../components/assessment/DepthProbeSummaryCard'
import { DepthProbePage } from '../pages/learner/DepthProbePage'

describe('Plumora v11.1 Stage 2: MCQ layout, 1-spinner loading, retake mode & streamlined summary', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('renders long MCQ options in 1 column with break-words and inline code markdown (#9)', () => {
    const longOpt =
      'Sử dụng `/api/v2/domains/backend/getRoadmapDataWithVeryLongIdentifierToken` kèm `SHA-256` để xác minh trạng thái phiên bản dữ liệu trong hàng đợi bất đồng bộ nhằm tránh trùng lặp thông điệp.'
    render(
      <DepthProbeQuestionCard
        stepItem={{
          question_id: 'q-long-mcq',
          depth_tier: 1,
          task_type: 'mcq',
          prompt: 'Cơ chế nào đảm bảo idempotency với `submission_id`?',
          options: {
            A: longOpt,
            B: 'Phương án B ngắn',
            C: 'Phương án C ngắn',
            D: 'Phương án D ngắn',
          },
          rubric_summary: null,
        }}
        isSpacedReview={false}
        isMcq
        selectedOption="A"
        onSelectOption={vi.fn()}
        writtenExplanation=""
        onWrittenExplanationChange={vi.fn()}
        mcqFeedback={null}
        canSubmit
        submitting={false}
        onContinueAfterMcq={vi.fn()}
        onRequestAbandon={vi.fn()}
        onSubmit={vi.fn()}
      />,
    )

    const radioGroup = screen.getByRole('radiogroup', { name: 'Phương án trả lời' })
    expect(radioGroup.className).toContain('grid-cols-1')
    expect(radioGroup.className).not.toContain('md:grid-cols-2')
    expect(radioGroup.querySelector('code')?.textContent).toContain('/api/v2/domains/backend/getRoadmapDataWithVeryLongIdentifierToken')
  })

  it('renders only ONE spinning loader when submitting Depth Probe answer (#10)', () => {
    const { container } = render(
      <DepthProbeQuestionCard
        stepItem={{
          question_id: 'q-essay',
          depth_tier: 3,
          task_type: 'open_ended',
          prompt: 'Giải thích cơ chế xử lý sự cố.',
          options: null,
          rubric_summary: [{ name: 'Root cause', weight: 0.5 }],
        }}
        isSpacedReview={false}
        isMcq={false}
        selectedOption=""
        onSelectOption={vi.fn()}
        writtenExplanation="Giải thích chi tiết đủ độ dài tối thiểu hai mươi lăm ký tự và năm từ kỹ thuật."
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
    const spinners = container.querySelectorAll('.animate-spin')
    expect(spinners.length).toBe(1)
  })

  it('shows practice retake banner, keeps Lab unlocked, and stops practice as practice_ended without Tier 3 warning (#11, #12)', async () => {
    vi.spyOn(api, 'apiGetConceptPlaybook').mockResolvedValue({
      domain_slug: 'backend',
      domain_title: 'Backend',
      node: {
        node_idx: 0,
        slug: 'net-internet',
        title: 'Mạng Internet & TCP/IP',
        tier: 1,
        is_shared: true,
        prerequisites: [],
        lesson_markdown: '# Net',
        depth_level_norm: 0.75,
        depth_label: 'Deep Understanding',
        confidence: 0.9,
        stability_s: 5.0,
        retention_ebbinghaus: 1.0,
        is_eligible: true,
        needs_review: false,
        code_practice_score: 0,
        highest_verified_tier: 5,
        has_code_challenge: true,
      },
    })
    vi.spyOn(api, 'apiStartAssessmentV2').mockImplementation(async (_d, _c, _m, forceRestart) => {
      if (!forceRestart) {
        return {
          session_id: 'sess-done',
          concept_slug: 'net-internet',
          session_mode: 'depth_probe',
          current_depth_tier: 5,
          step_item: null,
          session_status: 'completed',
          already_completed: true,
          updated_competency: {
            depth_level_norm: 0.75,
            depth_label: 'Deep Understanding',
            confidence: 0.9,
            stability_s: 5.0,
            retention_ebbinghaus: 1.0,
            highest_verified_tier: 5,
          },
        }
      }
      return {
        session_id: 'sess-retake',
        concept_slug: 'net-internet',
        session_mode: 'depth_probe',
        current_depth_tier: 1,
        session_status: 'active',
        already_completed: false,
        is_practice_retake: true,
        step_item: {
          question_id: 'q1',
          depth_tier: 1,
          task_type: 'mcq',
          prompt: 'Câu 1 tự luyện',
          options: { A: 'Đáp án A', B: 'Đáp án B' },
          rubric_summary: null,
        },
        updated_competency: {
          depth_level_norm: 0.75,
          depth_label: 'Deep Understanding',
          confidence: 0.9,
          stability_s: 5.0,
          retention_ebbinghaus: 1.0,
          highest_verified_tier: 5,
        },
      }
    })
    vi.spyOn(api, 'apiAbandonAssessmentV2').mockResolvedValue({
      session_id: 'sess-retake',
      session_status: 'practice_ended',
      updated_competency: {
        depth_level_norm: 0.75,
        depth_label: 'Deep Understanding',
        confidence: 0.9,
        stability_s: 5.0,
        retention_ebbinghaus: 1.0,
        highest_verified_tier: 5,
      },
    })

    render(
      <DepthProbePage
        domainSlug="backend"
        conceptSlug="net-internet"
        sessionMode="depth_probe"
        onBackToRoadmap={vi.fn()}
        onStartCodeSandbox={vi.fn()}
      />,
    )

    const retryBtn = await screen.findByTestId('depth-probe-restart-practice-btn')
    fireEvent.click(retryBtn)

    await waitFor(() => {
      expect(screen.getByTestId('practice-retake-banner')).toBeInTheDocument()
    })
    // Lab step stays unlocked during retake!
    const labStepBtn = screen.getByRole('button', { name: /Thực hành Lab/i })
    expect(labStepBtn).not.toBeDisabled()

    // Stop practice early -> confirm button -> must NOT show "Chưa vượt qua Tầng"
    const stopBtn = screen.getByTestId('abandon-assessment-btn')
    expect(stopBtn.textContent).toContain('Dừng tự luyện')
    fireEvent.click(stopBtn)
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận dừng tự luyện' }))

    await waitFor(() => {
      expect(screen.getByTestId('assessment-session-summary')).toBeInTheDocument()
    })
    expect(screen.queryByText(/Chưa vượt qua Tầng/i)).toBeNull()
  })

  it('streamlines Tier 5 summary without duplicate Back-to-Roadmap / Lab CTAs and localizes depth label (#18)', () => {
    vi.spyOn(api, 'apiGetV2Recommendation').mockResolvedValue({
      domain_slug: 'backend',
      status: 'active',
      recommended_action: {
        concept_slug: 'net-internet',
        title: 'Mạng Internet & TCP/IP',
        tier: 1,
        learning_mode: 'Code_Practice',
        reason_vi: 'Bước tiếp theo là Thực hành Lab.',
      },
      planned_next_steps: [],
      decision_factors: [],
      policy_source: 'gnn_ppo',
      state_source: 'postgres_cache_warm',
      guardrail_applied: false,
      retention_alert: false,
      checkpoint_sha256: 'abc',
    })

    render(
      <DepthProbeSummaryCard
        domainSlug="backend"
        conceptSlug="net-internet"
        conceptTitle="Mạng Internet & TCP/IP"
        sessionStatus="completed"
        isSpacedReview={false}
        alreadyCompletedMode={false}
        hasCodeChallenge
        lastScore={0.92}
        lastAttemptId="att-1"
        failedTier={1}
        remediationPlan={null}
        tutorFeedback={{ summary: 'Nhận xét chi tiết', criteria_results: [] }}
        updatedComp={{
          depth_level_norm: 0.75,
          depth_label: 'Deep Understanding',
          confidence: 0.9,
          stability_s: 5.0,
          retention_ebbinghaus: 1.0,
          highest_verified_tier: 5,
        }}
        conceptCompletedNow
        unlockedConcepts={[{ slug: 'web-http', title: 'Giao thức HTTP' }]}
        onOpenTutorDrawer={vi.fn()}
        onRestartPractice={vi.fn()}
        onOpenConceptPlaybook={vi.fn()}
        onStartCodeSandbox={vi.fn()}
        onBackToRoadmap={vi.fn()}
      />,
    )

    const summary = screen.getByTestId('assessment-session-summary')
    expect(summary.textContent).not.toContain('Deep Understanding')
    expect(summary.textContent).toContain('Hiểu bản chất')
    // No duplicate inline tutor summary box when drawer button exists
    expect(screen.queryByTestId('summary-inline-tutor-preview')).toBeNull()
    // At most 1 Back-to-Roadmap button inside the summary card
    const backBtns = screen.getAllByRole('button', { name: /lộ trình/i })
    expect(backBtns.length).toBe(1)
    // Stage 5 (#18): omit TopicCompletionCard when Code Lab remains (< 100% mastery), show compact unlocked strip
    expect(screen.queryByTestId('topic-completion-card')).toBeNull()
    expect(screen.getByTestId('depth-probe-unlocked-strip')).toBeInTheDocument()
  })

  it('shows paused-practice-closed-note in DepthProbeSummaryCard when exiting Tự luyện lại early (#11)', () => {
    render(
      <DepthProbeSummaryCard
        domainSlug="backend"
        conceptSlug="net-internet"
        conceptTitle="Mạng Internet & TCP/IP"
        sessionStatus="completed"
        isSpacedReview={false}
        alreadyCompletedMode
        hasPausedPracticeSession
        hasCodeChallenge
        lastScore={0.5}
        lastAttemptId="att-p"
        failedTier={2}
        remediationPlan={null}
        tutorFeedback={null}
        updatedComp={{
          depth_level_norm: 0.75,
          depth_label: 'Hiểu bản chất',
          confidence: 0.9,
          stability_s: 5.0,
          retention_ebbinghaus: 1.0,
          highest_verified_tier: 5,
        }}
        conceptCompletedNow={false}
        unlockedConcepts={[]}
        onOpenTutorDrawer={vi.fn()}
        onRestartPractice={vi.fn()}
        onOpenConceptPlaybook={vi.fn()}
        onStartCodeSandbox={vi.fn()}
        onBackToRoadmap={vi.fn()}
      />,
    )
    expect(screen.getByTestId('paused-practice-closed-note')).toBeInTheDocument()
  })
})
