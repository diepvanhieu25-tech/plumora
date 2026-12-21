import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { CodeExecutionConsole } from '../components/assessment/CodeExecutionConsole'
import { InteractiveReviewLabPanel } from '../components/assessment/InteractiveReviewLabPanel'
import { AiTutorRubricDrawer } from '../components/learner/AiTutorRubricDrawer'
import { PlaybookQuickCheckPanel } from '../components/learner/PlaybookQuickCheckPanel'
import { Toast } from '../components/ui/Toast'
import { DepthProbePage } from '../pages/learner/DepthProbePage'
import type { CodeChallengeOut, EngineeringLabReviewSubmitResponse } from '../types'

describe('WP-08 Visual Grading UI & Mobile/Toast Fixes', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('stacks Quick Check question header cleanly on narrow mobile and keeps Toast below header (top-20)', () => {
    const { container } = render(
      <>
        <Toast
          toasts={[{ id: 't1', type: 'info', message: 'Thông báo kiểm tra' }]}
          onClose={() => {}}
        />
        <PlaybookQuickCheckPanel
          microChecks={[
            {
              id: 'mc-3',
              prompt: 'Điều gì xảy ra nếu TTL quá nhỏ?',
              options: { A: 'Tăng cache miss', B: 'Không đổi' },
              correct_key: 'A',
              review_section: '2. Cơ chế TTL',
            },
          ]}
          selectedAnswers={{ 'mc-3': 'A' }}
          onSelectAnswer={() => {}}
          isPlaybookCompleted={true}
          submitting={false}
          cooldownSeconds={0}
          errorFeedback={null}
          onSubmit={() => {}}
        />
      </>,
    )

    const toastWrap = screen.getByTestId('system-toast-info').parentElement
    expect(toastWrap?.className).toContain('top-20')
    expect(toastWrap?.className).not.toContain('top-4')

    const headerRow = container.querySelector('[data-testid="micro-check-mc-3"] > div')
    expect(headerRow?.className).toContain('flex-col')
    expect(headerRow?.className).toContain('sm:flex-row')
  })

  it('shows inline AI Tutor feedback without opening drawer on Tier 1-2 essay failure and explains wrong MCQ', async () => {
    let submitCount = 0
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (url: RequestInfo | URL) => {
        const href = String(url)
        if (href.includes('/playbook')) {
          return new Response(
            JSON.stringify({
              domain_slug: 'backend',
              domain_title: 'Backend',
              node: { title: 'Web HTTP', has_code_challenge: true },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          )
        }
        if (href.includes('/assessments/start')) {
          return new Response(
            JSON.stringify({
              session_id: 'sess-1',
              concept_slug: 'web-http',
              session_mode: 'depth_probe',
              current_depth_tier: 3,
              step_item: {
                question_id: 'q-essay-1',
                depth_tier: 3,
                task_type: 'troubleshooting',
                prompt: 'Phân tích sự cố 504 Gateway Timeout.',
                options: null,
                rubric_summary: [{ name: 'Nêu timeout upstream', weight: 1.0 }],
              },
              attempts_used_at_tier: 0,
              max_attempts_at_tier: 3,
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          )
        }
        if (href.includes('/submit')) {
          submitCount += 1
          return new Response(
            JSON.stringify({
              attempt_id: `att-${submitCount}`,
              idempotent_replay: false,
              step_score: 0.25,
              step_passed: false,
              grader_source: 'deterministic_rubric',
              session_status: 'active',
              next_depth_tier: 3,
              attempts_used_at_tier: 1,
              max_attempts_at_tier: 3,
              steps_completed_in_session: 1,
              next_step_item: {
                question_id: 'q-essay-1',
                depth_tier: 3,
                task_type: 'troubleshooting',
                prompt: 'Phân tích sự cố 504 Gateway Timeout.',
                options: null,
                rubric_summary: [{ name: 'Nêu timeout upstream', weight: 1.0 }],
              },
              tutor_feedback: {
                summary: 'Cần nêu rõ ngưỡng timeout giữa Reverse Proxy và Upstream.',
                criteria_results: [
                  {
                    name: 'Nêu timeout upstream',
                    weight: 1.0,
                    score: 0.0,
                    socratic_hint: 'Proxy chờ bao lâu trước khi cắt kết nối?',
                  },
                ],
              },
              updated_competency: {
                depth_level_norm: 0.5,
                depth_label: 'Biết áp dụng',
                confidence: 0.7,
                stability_s: 3.0,
                retention_ebbinghaus: 1.0,
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          )
        }
        return new Response(JSON.stringify({}), { status: 200 })
      }),
    )

    render(
      <DepthProbePage
        domainSlug="backend"
        conceptSlug="web-http"
        sessionMode="depth_probe"
        onBackToRoadmap={() => {}}
      />,
    )

    const textarea = (await screen.findByLabelText(/Phân tích Kỹ thuật/i)) as HTMLTextAreaElement
    fireEvent.change(textarea, {
      target: { value: 'Kết nối giữa client và server bị chậm do nghẽn mạng kéo dài.' },
    })
    fireEvent.click(screen.getByTestId('submit-depth-answer-btn'))

    await waitFor(() => {
      expect(screen.getByTestId('inline-retry-tutor-feedback')).toBeInTheDocument()
    })
    expect(screen.getByTestId('inline-retry-tutor-feedback').textContent).toContain(
      'Proxy chờ bao lâu trước khi cắt kết nối?',
    )
    expect(screen.queryByTestId('scr14-ai-tutor-drawer')).toBeNull()
  })

  it('uses distinct AI Grader title and 0% progress bar width on 0-score criterion in AiTutorRubricDrawer', () => {
    const { container } = render(
      <AiTutorRubricDrawer
        isOpen={true}
        onClose={() => {}}
        conceptTitle="Web HTTP"
        graderSource="deterministic_rubric"
        stepScore={0}
        tutorFeedback={{
          summary: 'Chưa nêu được cơ chế.',
          criteria_results: [
            { name: 'Tiêu chí trống', weight: 1.0, score: 0, socratic_hint: 'Gợi ý Socratic' },
          ],
        }}
        updatedCompetency={null}
        onCompleteAndReturn={() => {}}
      />,
    )

    expect(screen.getByTestId('scr14-ai-tutor-drawer').textContent).toContain(
      'Gia sư AI · Chấm bài & Gợi mở',
    )
    const zeroBar = container.querySelector('[style*="width: 0%"]')
    expect(zeroBar).not.toBeNull()
  })

  it('separates public vs hidden tests with Expected/Actual comparison and renders visual Review score bars & line badges', () => {
    const dummyRef = { current: null }
    const reviewRes: EngineeringLabReviewSubmitResponse = {
      attempt_id: 'rev-1',
      idempotent_replay: false,
      passed: true,
      total_score: 0.85,
      line_score: 0.8,
      cause_score: 1.0,
      rubric_score: 0.8,
      grader_source: 'deterministic_rubric',
      line_feedback: { matched: [2], missed: [3], extra: [1] },
      cause_feedback: { matched: ['c1'], missed: [], extra: [] },
      tutor_feedback: { summary: 'Tốt', criteria_results: [] },
      updated_competency: {
        depth_level_norm: 1.0,
        depth_label: 'Làm chủ',
        confidence: 0.9,
        stability_s: 7.0,
        retention_ebbinghaus: 1.0,
      },
    }
    const ch: CodeChallengeOut = {
      challenge_id: 'ch-rev',
      concept_slug: 'sec-api',
      title: 'PR Review API Auth',
      language: 'python',
      lab_type: 'pr_review',
      prompt: 'Audit PR',
      buggy_starter_code: '',
      public_test_cases: [],
      timeout_ms: 3000,
      memory_limit_mb: 128,
      already_passed: true,
      last_passed_review: {
        selected_lines: [1, 2],
        selected_causes: ['c1'],
        review_explanation: 'Đã giải thích chi tiết lỗi xác thực JWT trong middleware.',
        overall_score: 0.85,
        line_score: 0.8,
        cause_score: 1.0,
        rubric_score: 0.8,
        tutor_feedback: reviewRes.tutor_feedback,
        line_feedback: reviewRes.line_feedback,
        cause_feedback: reviewRes.cause_feedback,
      },
      lab_config: {
        artifact_lines: ['line 1', 'line 2', 'line 3', 'line 4'],
        root_cause_options: [{ id: 'c1', label: 'Thiếu verify chữ ký' }],
      },
    }

    render(
      <>
        <CodeExecutionConsole
          language="python"
          timeoutMs={3000}
          running={false}
          runCount={1}
          runMode="submit"
          stagePhase="done"
          runError={null}
          result={{
            attempt_id: 'att-c1',
            passed_tests: 1,
            total_tests: 3,
            code_score: 0.33,
            runtime_ms: 25,
            memory_kb: 512,
            test_results: [
              { name: 'pub_fail', passed: false, call: 'f(1)', expected: 2, actual: 0 },
              { name: 'hidden_pass', passed: true, is_hidden: true },
              { name: 'hidden_fail', passed: false, is_hidden: true },
            ],
          }}
          hasCompletionState={false}
          onOpenCompletionModal={() => {}}
          consoleRef={dummyRef}
          testRowsRef={dummyRef}
        />
        <InteractiveReviewLabPanel
          domainSlug="backend"
          conceptSlug="sec-api"
          challenge={ch}
          isLocked={false}
          openedAtMs={0}
          onSubmitted={() => {}}
        />
      </>,
    )

    expect(screen.getByTestId('console-public-tests-group')).toBeInTheDocument()
    expect(screen.getByTestId('console-hidden-tests-group')).toBeInTheDocument()
    expect(screen.getByTestId('test-diff-comparison')).toBeInTheDocument()

    expect(screen.getByTestId('review-score-bars')).toBeInTheDocument()
    expect(screen.getByTestId('review-line-badge-2').textContent).toBe('Đúng')
    expect(screen.getByTestId('review-line-badge-1').textContent).toBe('Chọn thừa')
    expect(screen.getByTestId('review-line-badge-3').textContent).toBe('Bỏ sót')
  })
})
