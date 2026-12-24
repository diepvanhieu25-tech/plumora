import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parseRoute, pathForView } from '../core/router'
import { resolveNotificationTarget } from '../hooks/useBackOfficeAlerts'
import { AiTutorRubricDrawer } from '../components/learner/AiTutorRubricDrawer'
import { ReviewLabFeedbackCard } from '../components/assessment/ReviewLabFeedbackCard'
import { AdminAiCenterPage } from '../pages/admin/AdminAiCenterPage'
import { LearnerAuthPage } from '../pages/auth/LearnerAuthPage'
import { BackOfficeNotificationsPage } from '../pages/backoffice/BackOfficeNotificationsPage'
import * as api from '../api'

vi.mock('../api', async () => {
  const actual = await vi.importActual<typeof import('../api')>('../api')
  return {
    ...actual,
    apiAdminGetRlAnalytics: vi.fn(),
    apiAdminGetOnlineRlStatus: vi.fn(),
    apiAdminGetBufferSummary: vi.fn(),
    apiAdminGetLlmObservability: vi.fn(),
    apiAdminPingLlmGateway: vi.fn(),
    apiAdminResetLlmCircuit: vi.fn(),
    apiGetAuthProviders: vi.fn(),
  }
})

describe('Plumora v11.9 Admin LLM Monitor & Auth Guard (D-82)', () => {
  beforeEach(() => {
    vi.mocked(api.apiAdminGetRlAnalytics).mockResolvedValue({
      total_recommendations: 12,
      guardrail_intervention_rate: 0.1,
      fallback_rate: 0,
      redis_cache_hit_rate: 0.8,
      available_domains: ['backend'],
      by_mode: [],
      by_domain: [],
      top_concepts: [],
      recent_decisions: [],
    })
    vi.mocked(api.apiAdminGetOnlineRlStatus).mockResolvedValue({
      buffer_count: 4,
      kl_target_max: 0.02,
      active_model: {
        model_id: 'm-1',
        version_tag: 'gnn_ppo_v6_1_base',
        checkpoint_sha256: 'abc',
        kl_divergence: 0,
        gate_verdict: 'PASSED',
        is_active: true,
        created_at: '2026-12-24T00:00:00Z',
      },
      models: [],
    })
    vi.mocked(api.apiAdminGetBufferSummary).mockResolvedValue({
      total_transitions: 4,
      by_domain: {},
      by_mode: {},
      reward_stats: { mean: 0.5, min: 0, max: 1 },
      recent_transitions: [],
    })
    vi.mocked(api.apiAdminGetLlmObservability).mockResolvedValue({
      runtime: {
        configured: true,
        model_name: 'gemini-3.8-flash',
        grader_model: 'gemini-3.8-flash',
        copilot_model: 'gemini-3.8-flash',
        pregate_enabled: true,
        timeout_s: 8,
        circuit_open: true,
        circuit_cooldown_remaining_s: 42,
        consecutive_failures: 3,
        daily_requests_used: 18,
        daily_tokens_used: 12450,
        daily_request_limit: 150,
        daily_token_limit: 100000,
      },
      summary_24h: {
        total_calls: 10,
        llm_ok_calls: 8,
        fallback_calls: 1,
        timeout_calls: 1,
        quota_exceeded_calls: 0,
        circuit_open_calls: 0,
        success_rate: 0.8,
        avg_latency_ms: 540,
        p95_latency_ms: 1200,
        total_tokens: 9500,
        estimated_cost_usd: 0.01425,
        estimated_cost_vnd: 362,
      },
      summary_all: {
        total_calls: 10,
        llm_ok_calls: 8,
        fallback_calls: 1,
        timeout_calls: 1,
        quota_exceeded_calls: 0,
        circuit_open_calls: 0,
        success_rate: 0.8,
        avg_latency_ms: 540,
        p95_latency_ms: 1200,
        total_tokens: 9500,
        estimated_cost_usd: 0.01425,
        estimated_cost_vnd: 362,
      },
      by_feature: [
        {
          caller_feature: 'semantic_rubric_grader',
          total_calls: 10,
          llm_ok_calls: 8,
          fallback_calls: 2,
          total_tokens: 9500,
          avg_latency_ms: 540,
          estimated_cost_usd: 0.01425,
          estimated_cost_vnd: 362,
        },
      ],
      recent_logs: [
        {
          id: 'log-1',
          created_at: '2026-12-24T03:00:00Z',
          caller_feature: 'semantic_rubric_grader',
          model_name: 'gemini-3.8-flash',
          status: 'fallback',
          latency_ms: 210,
          tokens_total: 0,
          error_summary: 'HTTP 429 Too Many Requests',
        },
      ],
      pricing_note: 'Ước tính tham khảo',
    })
    vi.mocked(api.apiAdminPingLlmGateway).mockResolvedValue({
      ok: true,
      status: 'llm_ok',
      model_name: 'gemini-3.8-flash',
      latency_ms: 310,
      tokens_total: 24,
      error_summary: null,
      runtime: {
        configured: true,
        model_name: 'gemini-3.8-flash',
        grader_model: 'gemini-3.8-flash',
        copilot_model: 'gemini-3.8-flash',
        pregate_enabled: true,
        timeout_s: 8,
        circuit_open: false,
        circuit_cooldown_remaining_s: 0,
        consecutive_failures: 0,
        daily_requests_used: 19,
        daily_tokens_used: 12474,
        daily_request_limit: 150,
        daily_token_limit: 100000,
      },
    })
    vi.mocked(api.apiAdminResetLlmCircuit).mockResolvedValue({
      reset: true,
      runtime: {
        configured: true,
        model_name: 'gemini-3.8-flash',
        grader_model: 'gemini-3.8-flash',
        copilot_model: 'gemini-3.8-flash',
        pregate_enabled: true,
        timeout_s: 8,
        circuit_open: false,
        circuit_cooldown_remaining_s: 0,
        consecutive_failures: 0,
        daily_requests_used: 18,
        daily_tokens_used: 12450,
        daily_request_limit: 150,
        daily_token_limit: 100000,
      },
    })
  })

  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('maps /backoffice/mlops/llm <-> admin_llm_monitor cleanly', () => {
    expect(parseRoute('/backoffice/mlops/llm').view).toBe('admin_llm_monitor')
    expect(parseRoute('/admin/llm').view).toBe('admin_llm_monitor')
    expect(pathForView('admin_llm_monitor')).toBe('/backoffice/mlops/llm')
  })

  it('renders 4th Giám sát LLM tab, displays KPIs/error, runs Ping & Reset Circuit', async () => {
    const onChangeTab = vi.fn()
    render(<AdminAiCenterPage initialTab="llm" onChangeTab={onChangeTab} />)

    expect(await screen.findByTestId('bo-ai-llm-monitor-panel')).toBeTruthy()
    expect(await screen.findByTestId('llm-circuit-badge')).toHaveTextContent(/Circuit mở/i)
    expect(screen.getByTestId('llm-kpi-success-rate')).toHaveTextContent('80%')
    expect(screen.getByTestId('llm-kpi-daily-req')).toHaveTextContent('18/150')
    expect(screen.getByText('HTTP 429 Too Many Requests')).toBeTruthy()

    fireEvent.click(screen.getByTestId('llm-reset-circuit-btn'))
    await waitFor(() => {
      expect(api.apiAdminResetLlmCircuit).toHaveBeenCalledTimes(1)
    })

    fireEvent.click(screen.getByTestId('llm-ping-btn'))
    expect(await screen.findByTestId('llm-ping-result')).toHaveTextContent(/Ping OK/i)
  })

  it('hides local register tab when local_register_enabled is false', async () => {
    vi.mocked(api.apiGetAuthProviders).mockResolvedValue({
      google_enabled: true,
      github_enabled: false,
      smtp_enabled: false,
      local_register_enabled: false,
      require_pilot_invite_code: false,
    })

    const setAuthMode = vi.fn()
    render(
      <LearnerAuthPage
        authMode="register"
        setAuthMode={setAuthMode}
        usernameInput=""
        setUsernameInput={vi.fn()}
        displayNameInput=""
        setDisplayNameInput={vi.fn()}
        passwordInput=""
        setPasswordInput={vi.fn()}
        authError={null}
        isLoading={false}
        onSubmit={vi.fn()}
      />,
    )

    expect(await screen.findByTestId('pilot-google-only-notice')).toBeTruthy()
    expect(screen.queryByTestId('tab-register-btn')).toBeNull()
    expect(screen.queryByTestId('input-display-name')).toBeNull()
    expect(setAuthMode).toHaveBeenCalledWith('login')
  })

  it('routes llm_ops notifications to admin_llm_monitor, shows warning banner on overview tab, and shows learner fallback notice', async () => {
    expect(
      resolveNotificationTarget({
        id: 'n-1',
        dedupe_key: 'llm:circuit_open',
        category: 'llm_ops',
        severity: 'critical',
        title: 'LLM Circuit Open',
        message: 'Circuit open',
        target_role: 'admin',
        target_view: 'admin_ai_center',
        target_tab: 'llm',
        domain_slug: null,
        concept_slug: null,
        action_url: '/backoffice/mlops/llm',
        read_at: null,
        dismissed_at: null,
        resolved_at: null,
        created_at: '2026-12-24T04:00:00Z',
        updated_at: '2026-12-24T04:00:00Z',
      }),
    ).toEqual({ view: 'admin_llm_monitor' })

    const onChangeTab = vi.fn()
    render(<AdminAiCenterPage initialTab="overview" onChangeTab={onChangeTab} />)
    expect(await screen.findByTestId('llm-health-warning-banner')).toHaveTextContent(/Circuit Breaker LLM/i)
    fireEvent.click(screen.getByTestId('llm-warning-open-tab-btn'))
    expect(onChangeTab).toHaveBeenCalledWith('llm')
    expect(await screen.findByTestId('bo-ai-llm-monitor-panel')).toBeTruthy()

    render(
      <AiTutorRubricDrawer
        isOpen
        onClose={vi.fn()}
        conceptTitle="HTTP Basics"
        stepScore={0.8}
        graderSource="deterministic_fallback"
        tutorFeedback={{ summary: 'Ổn định', criteria_results: [] }}
        updatedCompetency={null}
        onCompleteAndReturn={vi.fn()}
      />,
    )
    expect(screen.getByTestId('rubric-fallback-notice')).toBeTruthy()
  })

  it('covers final audit UX fixes: required pilot invite, llm_ops notification tab, lab fallback notice & immediate audit refresh', async () => {
    // [H-02] Required Pilot Invite input in Google-only mode
    vi.mocked(api.apiGetAuthProviders).mockResolvedValue({
      google_enabled: true,
      github_enabled: false,
      smtp_enabled: false,
      local_register_enabled: false,
      require_pilot_invite_code: true,
    })
    render(
      <LearnerAuthPage
        authMode="login"
        setAuthMode={vi.fn()}
        usernameInput=""
        setUsernameInput={vi.fn()}
        displayNameInput=""
        setDisplayNameInput={vi.fn()}
        passwordInput=""
        setPasswordInput={vi.fn()}
        authError={null}
        isLoading={false}
        onSubmit={vi.fn()}
      />,
    )
    expect(await screen.findByTestId('input-pilot-code')).toBeTruthy()
    expect(screen.getByText(/Mã mời Thực nghiệm \(Pilot\) \*/i)).toBeTruthy()
    cleanup()

    // [M-03] BackOfficeNotificationsPage displays llm_ops filter tab & Vietnamese labels
    render(
      <BackOfficeNotificationsPage
        notifications={[
          {
            id: 'notif-llm-1',
            dedupe_key: 'llm:circuit_open',
            category: 'llm_ops',
            severity: 'critical',
            title: 'Circuit đang mở',
            message: 'Tạm ngắt gọi AI',
            target_role: 'admin',
            target_view: 'admin_ai_center',
            target_tab: 'llm',
            domain_slug: null,
            concept_slug: null,
            action_url: '/backoffice/mlops/llm',
            read_at: null,
            dismissed_at: null,
            resolved_at: null,
            created_at: '2026-12-24T04:00:00Z',
            updated_at: '2026-12-24T04:00:00Z',
          },
        ]}
        unreadCount={1}
        loading={false}
        onRefresh={vi.fn()}
        onMarkRead={vi.fn()}
        onMarkAllRead={vi.fn()}
        onDismiss={vi.fn()}
        onNavigateTarget={vi.fn()}
      />,
    )
    expect(screen.getByTestId('notif-category-tab-llm_ops')).toHaveTextContent(/Giám sát LLM/i)
    expect(screen.getByText(/Mục: Giám sát LLM/i)).toBeTruthy()
    cleanup()

    // [M-05] ReviewLabFeedbackCard fallback notice shown iff grader_source !== 'llm_rubric'
    const baseReview = {
      attempt_id: 'att-1',
      idempotent_replay: false,
      passed: true,
      total_score: 0.85,
      line_score: 1,
      cause_score: 1,
      rubric_score: 0.7,
      line_feedback: { matched: [1], missed: [], extra: [] },
      cause_feedback: { matched: ['c1'], missed: [], extra: [] },
      tutor_feedback: { summary: 'Tốt', criteria_results: [] },
      updated_competency: {
        depth_level_norm: 0.8,
        depth_label: 'Tier 5',
        confidence: 0.9,
        stability_s: 3.0,
        retention_ebbinghaus: 0.95,
        highest_verified_tier: 5,
      },
    }
    render(
      <ReviewLabFeedbackCard
        feedbackRef={{ current: null }}
        reviewResult={{ ...baseReview, grader_source: 'deterministic_fallback' }}
        feedbackHeading="Kết quả"
        canOpenOutcome={false}
      />,
    )
    expect(screen.getByTestId('review-lab-fallback-notice')).toBeTruthy()
    cleanup()

    render(
      <ReviewLabFeedbackCard
        feedbackRef={{ current: null }}
        reviewResult={{ ...baseReview, grader_source: 'llm_rubric' }}
        feedbackHeading="Kết quả"
        canOpenOutcome={false}
      />,
    )
    expect(screen.queryByTestId('review-lab-fallback-notice')).toBeNull()
    cleanup()

    // [M-05] AdminAiCenterPage triggers onAuditTrigger immediately on Ping/Reset in AiLlmMonitorTab
    const onAuditTrigger = vi.fn()
    render(
      <AdminAiCenterPage
        initialTab="llm"
        onChangeTab={vi.fn()}
        onAuditTrigger={onAuditTrigger}
      />,
    )
    expect(await screen.findByTestId('bo-ai-llm-monitor-panel')).toBeTruthy()
    fireEvent.click(screen.getByTestId('llm-reset-circuit-btn'))
    await waitFor(() => expect(onAuditTrigger).toHaveBeenCalledTimes(1))
    fireEvent.click(screen.getByTestId('llm-ping-btn'))
    await waitFor(() => expect(onAuditTrigger).toHaveBeenCalledTimes(2))
  })
})
