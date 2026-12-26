import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import * as adminApi from '../api/adminApi'
import { AdminAiCenterPage } from '../pages/admin/AdminAiCenterPage'
import { AdminPilotStudyPage } from '../pages/admin/AdminPilotStudyPage'
import { AdminUsersRbacPage } from '../pages/admin/AdminUsersRbacPage'
import { LearnerAuthPage } from '../pages/auth/LearnerAuthPage'
import { PedagogicalSanityCard } from '../components/admin/PedagogicalSanityCard'
import { SafetyAnalyticsCharts } from '../components/admin/SafetyAnalyticsCharts'
import { RubricDryRunPanel } from '../components/expert/RubricDryRunPanel'

describe('Pha 2 WP-09 & WP-10: Cohort clarity, Retrain banner, KL chart, What-If presets & Rubric 75%', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('renders Pilot invite code input in LearnerAuthPage and attaches it to OAuth links', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            google_enabled: true,
            github_enabled: false,
            smtp_enabled: false,
            require_pilot_invite_code: true,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    )
    render(
      <LearnerAuthPage
        authMode="register"
        setAuthMode={() => {}}
        usernameInput=""
        setUsernameInput={() => {}}
        displayNameInput=""
        setDisplayNameInput={() => {}}
        passwordInput=""
        setPasswordInput={() => {}}
        pilotCodeInput="PILOT-K68"
        onPilotCodeChange={() => {}}
        authError={null}
        isLoading={false}
        onSubmit={async () => {}}
      />,
    )
    const pilotInput = (await screen.findByTestId('input-pilot-code')) as HTMLInputElement
    expect(pilotInput.value).toBe('PILOT-K68')
    await waitFor(() => {
      const gLink = screen.getByTestId('oauth-google-btn') as HTMLAnchorElement
      expect(gLink.getAttribute('href')).toContain('pilot_code=PILOT-K68')
    })
  })

  it('shows qa_internal filter/badge & cohort_sync_warning toast in AdminUsersRbacPage & exclusion pill in Pilot Study', async () => {
    vi.spyOn(adminApi, 'apiAdminListUsers').mockResolvedValue({
      total: 2,
      users: [
        {
          id: 'u-1',
          username: 'real_friend',
          display_name: 'Real Friend',
          role: 'learner',
          cohort_type: 'pilot',
          is_active: true,
          created_at: '2026-12-18T00:00:00Z',
        },
        {
          id: 'u-2',
          username: 'qa_script',
          display_name: 'QA Bot',
          role: 'learner',
          cohort_type: 'qa_internal',
          is_active: true,
          created_at: '2026-12-18T00:00:00Z',
        },
      ],
    })
    vi.spyOn(adminApi, 'apiAdminPatchUser').mockResolvedValue({
      user: {
        id: 'u-1',
        username: 'real_friend',
        display_name: 'Real Friend',
        role: 'learner',
        cohort_type: 'qa_internal',
        is_active: true,
        created_at: '2026-12-18T00:00:00Z',
      },
      changes: { cohort_type: { from: 'pilot', to: 'qa_internal' } },
      cohort_synced: false,
      cohort_sync_warning: 'Chưa đồng bộ sang RL Experience Buffer.',
    })
    vi.spyOn(adminApi, 'apiAdminGetPilotSummary').mockResolvedValue({
      pilot_users_count: 1,
      demo_users_excluded: 2,
      qa_internal_users_excluded: 3,
      standard_users_count: 4,
      avg_pilot_mastery: 0.72,
      total_pilot_attempts: 12,
      total_pilot_rl_decisions: 18,
      pilot_zpd_feedback: { just_right: 5, too_hard: 1, too_easy: 0 },
      case_studies: [],
    })

    const notify = vi.fn()
    render(<AdminUsersRbacPage onNotify={notify} />)
    await waitFor(() => {
      expect(screen.getByText('1 Demo/QA (loại khỏi RL)')).toBeInTheDocument()
    })
    const cohortFilter = screen.getByLabelText('Lọc theo nhóm học viên') as HTMLSelectElement
    expect(Array.from(cohortFilter.options).some((o) => o.value === 'qa_internal')).toBe(true)

    fireEvent.click(screen.getByLabelText('Nhóm học viên của @real_friend'))
    const qaButtons = screen.getAllByRole('option', { name: 'QA nội bộ' })
    fireEvent.click(qaButtons[qaButtons.length - 1])
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận thay đổi' }))
    await waitFor(() => {
      expect(notify).toHaveBeenCalledWith('Chưa đồng bộ sang RL Experience Buffer.', 'info')
    })

    cleanup()
    render(<AdminPilotStudyPage onNotify={notify} />)
    await waitFor(() => {
      const badge = screen.getByTestId('pilot-cohort-exclusion-badge')
      expect(badge.textContent).toContain('2 Demo')
      expect(badge.textContent).toContain('3 QA nội bộ')
      expect(badge.textContent).toContain('4 Standard')
    })
  })

  it('explains active retrain_recommended alert on AdminAiCenterPage & clarifies zero-KL base chart', async () => {
    vi.spyOn(adminApi, 'apiAdminGetRlAnalytics').mockResolvedValue({
      total_recommendations: 0,
      guardrail_intervention_rate: 0,
      fallback_rate: 0,
      redis_cache_hit_rate: 0.9,
      by_mode: [],
      by_domain: [],
      top_concepts: [],
      recent_decisions: [],
    })
    vi.spyOn(adminApi, 'apiAdminGetOnlineRlStatus').mockResolvedValue({
      buffer_count: 4,
      kl_target_max: 0.02,
      active_model: {
        model_id: 'm1',
        version_tag: 'gnn_ppo_v6_1_base',
        checkpoint_sha256: 'a'.repeat(64),
        kl_divergence: 0,
        gate_verdict: 'PASSED',
        is_active: true,
        retrain_recommended: true,
        created_at: '2026-12-18T00:00:00Z',
        eval_metrics: {
          retrain_reason: {
            domain_slug: 'backend',
            unmasked_validity_rate: 0.72,
            completion_rate: 0.35,
          },
        },
      },
      models: [],
    })
    vi.spyOn(adminApi, 'apiAdminGetBufferSummary').mockResolvedValue({
      total_transitions: 4,
      non_demo_samples: 4,
      excluded_demo_samples: 0,
      by_domain: {},
      by_mode: {},
      reward_stats: { mean: 0, min: 0, max: 0 },
      recent_transitions: [],
    })

    render(<AdminAiCenterPage initialTab="overview" />)
    await waitFor(() => {
      const banner = screen.getByTestId('retrain-recommended-detail-banner')
      expect(banner.textContent).toContain('backend')
      expect(banner.textContent).toContain('PASSED_ZERO_SHOT')
    })

    render(
      <SafetyAnalyticsCharts
        klMax={0.02}
        selectedCandidate={null}
        models={[
          {
            model_id: 'm1',
            version_tag: 'gnn_ppo_v6_1_base',
            checkpoint_sha256: 'a'.repeat(64),
            kl_divergence: 0,
            gate_verdict: 'PASSED',
            is_active: true,
            created_at: '2026-12-18T00:00:00Z',
          },
        ]}
      />,
    )
    expect(screen.getByTestId('kl-all-base-note')).toHaveTextContent('0.0000')
    expect(screen.getByText(/Ngưỡng an toàn <= 0\.020/)).toBeInTheDocument()
  })

  it('renders PedagogicalSanityCard inline checks & enforces backend 75% pass threshold on RubricDryRunPanel', async () => {
    const sanitySpy = vi.spyOn(adminApi, 'apiAdminRunSanityChecks').mockResolvedValueOnce({
      model_version: 'gnn_ppo_v6_1_base',
      checkpoint_sha256: 'a'.repeat(64),
      domain_slug: 'backend',
      passed_count: 5,
      total_checks: 5,
      all_passed: true,
      checked_at: '2026-12-23T00:00:00Z',
      checks: [
        { id: 'forgetting_monotonicity', title: 'Nhắc ôn theo thời gian quên', passed: true, evidence: { p_review_fresh: 0.1, p_review_after_30d: 0.8 } },
      ],
    })

    render(<PedagogicalSanityCard availableDomains={['backend', 'frontend']} />)
    fireEvent.click(screen.getByTestId('admin-run-sanity-checks-btn'))
    await waitFor(() => {
      expect(screen.getByTestId('admin-sanity-results').textContent).toContain('5/5 nguyên tắc đạt chuẩn')
    })
    expect(sanitySpy).toHaveBeenCalledWith({ domain_slug: 'backend' })

    const { rerender } = render(
      <RubricDryRunPanel
        depthTier={4}
        sampleAnswer="test"
        onSampleAnswerChange={() => {}}
        dryRunning={false}
        canRun
        dryRunResult={{
          rubric_score: 0.65,
          passed: false,
          grader_source: 'deterministic_rubric',
          tutor_summary: 'Chưa đủ ý',
          criteria_results: [],
        }}
        onRun={() => {}}
      />,
    )
    expect(screen.getByTestId('live-rubric-dry-run-result').textContent).toContain('CHƯA ĐẠT (< 75%)')

    rerender(
      <RubricDryRunPanel
        depthTier={4}
        sampleAnswer="test"
        onSampleAnswerChange={() => {}}
        dryRunning={false}
        canRun
        dryRunResult={{
          rubric_score: 0.8,
          passed: true,
          grader_source: 'deterministic_rubric',
          tutor_summary: 'Đạt chuẩn',
          criteria_results: [],
        }}
        onRun={() => {}}
      />,
    )
    expect(screen.getByTestId('live-rubric-dry-run-result').textContent).toContain('ĐẠT NGƯỠNG (>= 75%)')
  })
})
