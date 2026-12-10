import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as api from '../api'
import { InteractiveReviewLabPanel } from '../components/assessment/InteractiveReviewLabPanel'
import { ArchitectureMotionPlayer } from '../components/learner/ArchitectureMotionPlayer'
import { ConceptModeBanner } from '../components/learner/ConceptModeBanner'
import { CodeSandboxPage } from '../pages/learner/CodeSandboxPage'
import { DepthProbePage } from '../pages/learner/DepthProbePage'
import type { CodeChallengeOut } from '../types'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('Plumora v11.0 Modern Calm Learn UX (Pha B)', () => {
  it('ConceptModeBanner renders single-line calm status and triggers retry callback', () => {
    const onRetry = vi.fn()
    render(
      <ConceptModeBanner
        bannerTestId="test-concept-banner"
        detail="Mastery 100%"
        retryLabel="Tự luyện lại"
        retryTestId="test-retry-btn"
        onRetry={onRetry}
      />,
    )

    const banner = screen.getByTestId('test-concept-banner')
    expect(banner).toHaveTextContent('Đã hoàn thành · Điểm được bảo lưu')
    expect(banner).toHaveTextContent('Mastery 100%')
    fireEvent.click(screen.getByTestId('test-retry-btn'))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('DepthProbePage Essay Studio renders exactly 1 rubric checklist in split-pane & MCQ renders without empty sidebar', async () => {
    const startSpy = vi.spyOn(api, 'apiStartAssessmentV2')
    startSpy.mockResolvedValueOnce({
      session_id: 'sess-essay-1',
      concept_slug: 'net-internet',
      session_mode: 'depth_probe',
      current_depth_tier: 3,
      attempts_used_at_tier: 1,
      max_attempts_at_tier: 3,
      prior_criteria_status: {
        'Timeout Budget': { score: 1.0, weight: 0.5, preserved_from_prior: true },
      },
      step_item: {
        question_id: 'q-t3',
        depth_tier: 3,
        task_type: 'troubleshooting',
        prompt: 'Phân tích nguyên nhân lỗi kết nối TCP bị treo khi tải cao.',
        options: null,
        rubric_summary: [
          { name: 'Timeout Budget', weight: 0.5 },
          { name: 'Connection Pool Cap', weight: 0.5 },
        ],
      },
    })

    render(
      <DepthProbePage
        domainSlug="backend"
        conceptSlug="net-internet"
        sessionMode="depth_probe"
        onBackToRoadmap={vi.fn()}
      />,
    )

    await waitFor(() => {
      expect(screen.getByTestId('submit-depth-answer-btn')).toBeInTheDocument()
    })

    // Exact 1 unified rubric checklist (zero duplication between left sidebar & right editor)
    expect(screen.getAllByTestId('rubric-cumulative-checklist')).toHaveLength(1)
    expect(screen.getByTestId('rubric-cumulative-checklist')).toHaveTextContent('Đã bảo lưu')
    // Abandon CTA sits in workspace bar once
    expect(screen.getAllByTestId('abandon-assessment-btn')).toHaveLength(1)

    cleanup()

    // MCQ Focus Studio: single centered column without rubric checklist or empty sidebar
    startSpy.mockResolvedValueOnce({
      session_id: 'sess-mcq-1',
      concept_slug: 'net-internet',
      session_mode: 'depth_probe',
      current_depth_tier: 1,
      step_item: {
        question_id: 'q-t1',
        depth_tier: 1,
        task_type: 'mcq',
        prompt: 'Giao thức nào đảm bảo thứ tự gói tin?',
        options: { A: 'UDP', B: 'TCP' },
        rubric_summary: null,
      },
    })

    render(
      <DepthProbePage
        domainSlug="backend"
        conceptSlug="net-internet"
        sessionMode="depth_probe"
        onBackToRoadmap={vi.fn()}
      />,
    )

    await waitFor(() => {
      expect(screen.getByText(/Giao thức nào đảm bảo thứ tự gói tin/)).toBeInTheDocument()
    })
    expect(screen.queryByTestId('rubric-cumulative-checklist')).toBeNull()
    expect(screen.queryByText(/Tiến trình Phiên này/)).toBeNull()
  })

  it('CodeSandboxPage separates read-only Chạy thử from Nộp bài and transitions inline to LabOutcomeView', async () => {
    const challenge: CodeChallengeOut = {
      challenge_id: 'ch-py-1',
      concept_slug: 'be-concurrency',
      title: 'Thread-safe Counter Lock',
      language: 'python',
      lab_type: 'code_fix',
      prompt: 'Sửa race condition trong bộ đếm đồng thời.',
      buggy_starter_code: 'def inc(x):\n    return x\n',
      public_test_cases: [{ name: 'test_inc', call: 'inc(1)', expected: 2 }],
      timeout_ms: 2000,
      memory_limit_mb: 128,
      is_locked: false,
      current_depth_norm: 0.75,
    }
    vi.spyOn(api, 'apiGetCodeChallenge').mockResolvedValue(challenge)
    vi.spyOn(api, 'apiGetV2Recommendation').mockResolvedValue({
      domain_slug: 'backend',
      status: 'active',
      recommended_action: null,
      planned_next_steps: [],
      decision_factors: [],
      policy_source: 'rl',
      state_source: 'db',
      guardrail_applied: false,
      retention_alert: false,
      checkpoint_sha256: 'sha-test',
    })

    const trySpy = vi.spyOn(api, 'apiRunCodeSandbox').mockResolvedValue({
      challenge_id: 'ch-py-1',
      language: 'python',
      passed_tests: 1,
      total_tests: 1,
      all_public_passed: true,
      runtime_ms: 11,
      memory_kb: 2048,
      test_results: [{ name: 'test_inc', passed: true }],
    })
    const submitSpy = vi.spyOn(api, 'apiSubmitCodeSandbox').mockResolvedValue({
      attempt_id: 'sub-pass-1',
      idempotent_replay: false,
      passed_tests: 1,
      total_tests: 1,
      code_score: 1.0,
      runtime_ms: 15,
      memory_kb: 2100,
      test_results: [{ name: 'test_inc', passed: true }],
      updated_competency: {
        depth_level_norm: 1.0,
        depth_label: 'Mastery',
        confidence: 0.96,
        stability_s: 6.0,
        retention_ebbinghaus: 1.0,
      },
    })
    const onProgressMutated = vi.fn()

    render(
      <CodeSandboxPage
        domainSlug="backend"
        conceptSlug="be-concurrency"
        onBackToRoadmap={vi.fn()}
        onProgressMutated={onProgressMutated}
      />,
    )

    await waitFor(() => {
      expect(screen.getByTestId('run-tests-btn')).toBeInTheDocument()
      expect(screen.getByTestId('run-tests-btn')).not.toBeDisabled()
      expect(screen.getByTestId('run-code-sandbox-btn')).not.toBeDisabled()
    })

    // 1. Read-only Chạy thử calls /code-sandbox/run without mutating progress or showing outcome CTA
    fireEvent.click(screen.getByTestId('run-tests-btn'))
    await waitFor(() => {
      expect(trySpy).toHaveBeenCalledTimes(1)
      expect(screen.getByText(/Chạy thử \(chưa lưu điểm\)/)).toBeInTheDocument()
    })
    expect(onProgressMutated).not.toHaveBeenCalled()
    expect(screen.queryByTestId('open-lab-outcome-btn')).toBeNull()

    // 2. Official Nộp bài stays on green Console until learner explicitly clicks open-lab-outcome-btn
    fireEvent.click(screen.getByTestId('run-code-sandbox-btn'))
    await waitFor(() => {
      expect(submitSpy).toHaveBeenCalledTimes(1)
      expect(screen.getByTestId('open-lab-outcome-btn')).toBeInTheDocument()
    })
    expect(onProgressMutated).toHaveBeenCalledTimes(1)
    expect(screen.queryByTestId('lab-outcome-view')).toBeNull()

    // 3. Clicking CTA transitions inline to LabOutcomeView and back button returns to console
    fireEvent.click(screen.getByTestId('open-lab-outcome-btn'))
    expect(screen.getByTestId('lab-outcome-view')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('back-to-lab-workspace-btn'))
    expect(screen.queryByTestId('lab-outcome-view')).toBeNull()
    expect(screen.getByTestId('open-lab-outcome-btn')).toBeInTheDocument()
  })

  it('InteractiveReviewLabPanel applies syntax highlight tokens and triggers inline outcome CTA after pass', async () => {
    const prChallenge: CodeChallengeOut = {
      challenge_id: 'ch-pr-syntax',
      concept_slug: 'sec-authn',
      title: 'SQL & Auth PR Review',
      language: 'python',
      lab_type: 'pr_review',
      prompt: 'Tìm dòng xử lý token sai.',
      buggy_starter_code: '# code',
      public_test_cases: [],
      timeout_ms: 2000,
      memory_limit_mb: 128,
      lab_config: {
        artifact_filename: 'auth.py',
        artifact_lines: ["def verify(token):", "    return 'ok' # unsafe"],
        root_cause_options: [{ id: 'rc1', label: 'Bypass verify' }],
      },
    }

    vi.spyOn(api, 'apiSubmitEngineeringLabReview').mockResolvedValue({
      attempt_id: 'rev-pass-1',
      idempotent_replay: false,
      passed: true,
      total_score: 0.95,
      line_score: 1.0,
      cause_score: 1.0,
      rubric_score: 0.9,
      grader_source: 'deterministic_rubric',
      line_feedback: { matched: [2], missed: [], extra: [] },
      cause_feedback: { matched: ['rc1'], missed: [], extra: [] },
      tutor_feedback: { summary: 'Tốt', criteria_results: [] },
      updated_competency: {
        depth_level_norm: 1.0,
        depth_label: 'Mastery',
        confidence: 0.95,
        stability_s: 6.0,
        retention_ebbinghaus: 1.0,
      },
    })

    const onOpenOutcomeView = vi.fn()
    const { container } = render(
      <InteractiveReviewLabPanel
        domainSlug="backend"
        conceptSlug="sec-authn"
        challenge={prChallenge}
        isLocked={false}
        openedAtMs={Date.now() - 1000}
        hasCompletionState
        onOpenOutcomeView={onOpenOutcomeView}
        onSubmitted={vi.fn()}
      />,
    )

    expect(container.querySelector('.text-syntax-keyword')).not.toBeNull()
    expect(container.querySelector('.text-syntax-string')).not.toBeNull()

    fireEvent.click(screen.getByTestId('review-line-2'))
    fireEvent.click(screen.getByTestId('review-cause-rc1'))
    fireEvent.change(screen.getByTestId('review-explanation-input'), {
      target: {
        value: 'Cần xác thực chữ ký JWT bằng RS256 trước khi trả về payload người dùng.',
      },
    })
    fireEvent.click(screen.getByTestId('run-code-sandbox-btn'))

    await waitFor(() => {
      expect(screen.getByTestId('open-lab-outcome-btn')).toBeInTheDocument()
    })
    fireEvent.click(screen.getByTestId('open-lab-outcome-btn'))
    expect(onOpenOutcomeView).toHaveBeenCalledTimes(1)
  })

  it('ArchitectureMotionPlayer renders interactive SVG canvas with clickable nodes and active edges', () => {
    render(
      <ArchitectureMotionPlayer
        dsl={{
          title: 'HTTP Lifecycle',
          nodes: [
            { id: 'c', label: 'Client Browser', role: 'client' },
            { id: 'gw', label: 'API Gateway', role: 'gateway' },
            { id: 'svc', label: 'Core Service', role: 'service' },
          ],
          edges: [
            { from: 'c', to: 'gw', label: '1. HTTPS' },
            { from: 'gw', to: 'svc', label: '2. gRPC' },
          ],
          steps: [
            { step: 1, title: 'Edge Ingress', active_nodes: ['c', 'gw'], caption: 'Vào qua Gateway.' },
            { step: 2, title: 'Service Handle', active_nodes: ['gw', 'svc'], caption: 'Xử lý tại Core Service.' },
          ],
          failure_scenario: {
            trigger_label: 'Timeout',
            failed_nodes: ['svc'],
            impact: '504 Gateway Timeout',
            mitigation: 'Add timeout guard',
          },
        }}
      />,
    )

    expect(screen.getByTestId('architecture-svg-canvas')).toBeInTheDocument()
    expect(screen.getByTestId('diagram-node-svc')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('diagram-node-svc'))
    expect(screen.getByText('Xử lý tại Core Service.')).toBeInTheDocument()
  })
})
