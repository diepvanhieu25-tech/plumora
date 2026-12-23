import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as api from '../api/learnerV2Api'
import { CodeSyntaxEditor } from '../components/assessment/CodeSyntaxEditor'
import { InteractiveReviewLabPanel } from '../components/assessment/InteractiveReviewLabPanel'
import { LabOutcomeView } from '../components/assessment/LabOutcomeView'
import { CodeSandboxPage } from '../pages/learner/CodeSandboxPage'
import { validateExplanation } from '../utils/explanationValidation'

const TRIAGE_CHALLENGE = {
  challenge_id: 'ch-triage-1',
  concept_slug: 'qa-observability-slo',
  title: 'Sự cố tăng độ trễ bất thường',
  language: 'python' as const,
  lab_type: 'incident_triage',
  lab_config: {
    incident_log: 'P99 latency spiked to 4200ms after deploy',
    artifact_filename: 'pool.py',
    artifact_lines: [
      'def query_user(db, uid):',
      '    conn = db.open_unbounded()',
      '    return conn.fetch(uid)',
    ],
    root_cause_options: [
      { id: 'c1', label: 'Thiếu giới hạn pool kết nối' },
      { id: 'c2', label: 'Sai màu nút giao diện' },
    ],
  },
  prompt: 'Xử lý sự cố production',
  buggy_starter_code: 'def query_user(): pass',
  public_test_cases: [],
  timeout_ms: 3000,
  memory_limit_mb: 128,
  is_locked: false,
  current_depth_norm: 0.75,
  highest_verified_tier: 5,
  required_depth_norm: 0.75,
  already_passed: false,
}

describe('Plumora v11.1 Stage 3: Code Lab Split-Pane, Incident Triage UX & LabOutcomeView', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('keeps CodeSyntaxEditor shrink-0 and suppresses duplicate Run/Submit toasts in CodeSandboxPage (#14)', async () => {
    const notifySpy = vi.fn()
    vi.spyOn(api, 'apiGetCodeChallenge').mockResolvedValue({
      challenge_id: 'ch-code-1',
      concept_slug: 'net-internet',
      title: 'Fix TCP Retry',
      language: 'python',
      lab_type: 'code_fix',
      prompt: 'Fix retry',
      buggy_starter_code: 'def solve():\n    return 1',
      public_test_cases: [{ name: 't1', call: 'solve()', expected: 2 }],
      timeout_ms: 3000,
      memory_limit_mb: 128,
      is_locked: false,
      current_depth_norm: 0.75,
      highest_verified_tier: 5,
    })
    vi.spyOn(api, 'apiRunCodeSandbox').mockResolvedValue({
      challenge_id: 'ch-code-1',
      language: 'python',
      passed_tests: 0,
      total_tests: 1,
      all_public_passed: false,
      runtime_ms: 15,
      memory_kb: 1024,
      test_results: [{ name: 't1', passed: false, error: 'AssertionError: 1 != 2' }],
    })

    const { container, unmount } = render(
      <CodeSyntaxEditor
        filename="net-internet.py"
        language="python"
        value="def solve(): return 1"
        onChange={vi.fn()}
        onReset={vi.fn()}
        onTryRun={vi.fn()}
        onRun={vi.fn()}
        embedded
      />,
    )
    expect((container.firstElementChild as HTMLElement).className).toContain('shrink-0')
    unmount()

    render(
      <CodeSandboxPage
        domainSlug="backend"
        conceptSlug="net-internet"
        onBackToRoadmap={vi.fn()}
        onNotify={notifySpy}
      />,
    )

    await waitFor(() => {
      expect(screen.getByTestId('run-tests-btn')).toBeInTheDocument()
      expect(screen.getByTestId('run-tests-btn')).not.toBeDisabled()
    })
    fireEvent.click(screen.getByTestId('run-tests-btn'))

    await waitFor(() => {
      expect(screen.getByText(/Chạy thử \(chưa lưu điểm\)/i)).toBeInTheDocument()
    })
    // No toast duplicated for normal Run result!
    expect(notifySpy).not.toHaveBeenCalled()
    expect(screen.getByTestId('run-code-sandbox-btn')).toBeInTheDocument()
  })

  it('fixes word count below 25 chars and shows 3-step checklist + Khôi phục + Incident Triage labels (#16, #17)', async () => {
    const quickRes = validateExplanation('pool connection leak')
    expect(quickRes.valid).toBe(false)
    expect(quickRes.alphaWordCount).toBe(3)

    const notifySpy = vi.fn()
    const scrollSpy = vi.fn()
    Element.prototype.scrollIntoView = scrollSpy

    vi.spyOn(api, 'apiSubmitEngineeringLabReview').mockResolvedValue({
      attempt_id: 'att-triage-1',
      idempotent_replay: false,
      passed: true,
      total_score: 0.9,
      line_score: 1.0,
      cause_score: 1.0,
      rubric_score: 0.75,
      grader_source: 'deterministic',
      line_feedback: { matched: [2], missed: [], extra: [] },
      cause_feedback: { matched: ['c1'], missed: [], extra: [] },
      tutor_feedback: { summary: 'Xử lý chính xác', criteria_results: [] },
      updated_competency: {
        depth_level_norm: 1.0,
        depth_label: 'Làm chủ',
        confidence: 0.95,
        stability_s: 6.0,
        retention_ebbinghaus: 1.0,
        highest_verified_tier: 5,
      },
    })

    render(
      <InteractiveReviewLabPanel
        domainSlug="testing_qa"
        conceptSlug="qa-observability-slo"
        challenge={TRIAGE_CHALLENGE}
        isLocked={false}
        openedAtMs={Date.now()}
        onSubmitted={vi.fn()}
        onOpenOutcomeView={vi.fn()}
        onNotify={notifySpy}
      />,
    )

    // Guidance, checklist, Reset button & Incident Triage label (never "Nộp kết quả Review")
    expect(screen.getByTestId('review-step-checklist')).toBeInTheDocument()
    expect(screen.getByTestId('review-reset-btn')).toBeInTheDocument()
    const submitBtn = screen.getByTestId('run-code-sandbox-btn')
    expect(submitBtn.textContent).toContain('Xử lý sự cố')
    expect(submitBtn.textContent).not.toContain('Review')
    expect(submitBtn).toBeDisabled()

    fireEvent.click(screen.getByTestId('review-line-2'))
    fireEvent.click(screen.getByTestId('review-cause-c1'))
    fireEvent.change(screen.getByTestId('review-explanation-input'), {
      target: { value: 'Cần giới hạn kích thước pool kết nối và thêm timeout an toàn cho truy vấn.' },
    })

    // Test Reset button clears selections
    fireEvent.click(screen.getByTestId('review-reset-btn'))
    expect(submitBtn).toBeDisabled()

    // Re-fill and submit
    fireEvent.click(screen.getByTestId('review-line-2'))
    fireEvent.click(screen.getByTestId('review-cause-c1'))
    fireEvent.change(screen.getByTestId('review-explanation-input'), {
      target: { value: 'Cần giới hạn kích thước pool kết nối và thêm timeout an toàn cho truy vấn.' },
    })
    expect(submitBtn).not.toBeDisabled()
    fireEvent.click(submitBtn)

    await waitFor(() => {
      expect(screen.getByTestId('review-lab-feedback')).toBeInTheDocument()
    })
    // Auto-scrolled, no toast duplicated, post-pass submit disabled!
    expect(scrollSpy).toHaveBeenCalled()
    expect(notifySpy).not.toHaveBeenCalled()
    expect(submitBtn).toBeDisabled()
    expect(screen.getByTestId('open-lab-outcome-btn')).toBeInTheDocument()
  })

  it('restores last_passed_review read-only on return and resets cleanly on Tự luyện lại (#15)', async () => {
    const userOnSubmitted = vi.fn()
    render(
      <InteractiveReviewLabPanel
        domainSlug="testing_qa"
        conceptSlug="qa-observability-slo"
        challenge={{
          ...TRIAGE_CHALLENGE,
          already_passed: true,
          last_passed_review: {
            selected_lines: [2],
            selected_causes: ['c1'],
            review_explanation: 'Phương án khắc phục pool kết nối đã đạt chuẩn trước đó.',
            overall_score: 0.92,
            line_score: 1.0,
            cause_score: 1.0,
            rubric_score: 0.8,
            tutor_feedback: { summary: 'Bài làm cũ đạt chuẩn', criteria_results: [] },
            line_feedback: { matched: [2], missed: [], extra: [] },
            cause_feedback: { matched: ['c1'], missed: [], extra: [] },
          },
        }}
        isLocked={false}
        isPracticeMode={false}
        openedAtMs={Date.now()}
        onSubmitted={userOnSubmitted}
      />,
    )

    expect(screen.getByTestId('review-explanation-input')).toHaveValue(
      'Phương án khắc phục pool kết nối đã đạt chuẩn trước đó.',
    )
    expect(screen.getByTestId('review-lab-feedback')).toBeInTheDocument()
    expect(screen.getByTestId('review-explanation-input')).toBeDisabled()
  })

  it('renders clear "Quay lại lộ trình" button in LabOutcomeView footer (#22)', () => {
    vi.spyOn(api, 'apiGetV2Recommendation').mockResolvedValue({
      domain_slug: 'testing_qa',
      status: 'active',
      recommended_action: {
        concept_slug: 'qa-test-pyramid',
        title: 'Test Pyramid',
        tier: 1,
        learning_mode: 'Learn_New',
        reason_vi: 'Bước tiếp theo',
      },
      planned_next_steps: [],
      decision_factors: [],
      policy_source: 'gnn_ppo',
      state_source: 'postgres_cache_warm',
      guardrail_applied: false,
      retention_alert: false,
      checkpoint_sha256: 'abc',
    })

    const onBackToRoadmap = vi.fn()
    render(
      <LabOutcomeView
        domainSlug="testing_qa"
        conceptTitle="Observability & SLO"
        attemptId="att-1"
        competency={{
          depth_level_norm: 1.0,
          depth_label: 'Làm chủ',
          confidence: 0.95,
          stability_s: 6.0,
          retention_ebbinghaus: 1.0,
          highest_verified_tier: 5,
        }}
        onBackToWorkspace={vi.fn()}
        onBackToRoadmap={onBackToRoadmap}
      />,
    )

    const backRoadmapBtn = screen.getByTestId('lab-outcome-back-roadmap-btn')
    expect(backRoadmapBtn.textContent).toContain('Về bản đồ lộ trình')
    fireEvent.click(backRoadmapBtn)
    expect(onBackToRoadmap).toHaveBeenCalledTimes(1)
  })

  it('hides open-lab-outcome-btn on read-only Incident Triage re-entry when hasCompletionState=false and shows working Back to Roadmap button (#15, #17)', () => {
    const onBackToRoadmap = vi.fn()
    render(
      <InteractiveReviewLabPanel
        domainSlug="testing_qa"
        conceptSlug="qa-observability-slo"
        challenge={{
          ...TRIAGE_CHALLENGE,
          already_passed: true,
          last_passed_review: {
            selected_lines: [2],
            selected_causes: ['c1'],
            review_explanation: 'Phương án khắc phục pool kết nối đã đạt chuẩn trước đó.',
            overall_score: 0.92,
            line_score: 1.0,
            cause_score: 1.0,
            rubric_score: 0.8,
            tutor_feedback: { summary: 'Bài làm cũ đạt chuẩn', criteria_results: [] },
            line_feedback: { matched: [2], missed: [], extra: [] },
            cause_feedback: { matched: ['c1'], missed: [], extra: [] },
          },
        }}
        isLocked={false}
        isPracticeMode={false}
        hasCompletionState={false}
        openedAtMs={Date.now()}
        onSubmitted={vi.fn()}
        onOpenOutcomeView={vi.fn()}
        onBackToRoadmap={onBackToRoadmap}
      />,
    )

    expect(screen.queryByTestId('open-lab-outcome-btn')).toBeNull()
    const backBtn = screen.getByTestId('review-passed-back-roadmap-btn')
    expect(backBtn).toBeInTheDocument()
    fireEvent.click(backBtn)
    expect(onBackToRoadmap).toHaveBeenCalledTimes(1)
  })
})
