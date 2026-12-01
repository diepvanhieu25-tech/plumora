import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CounterfactualDualInspector } from '../components/admin/CounterfactualDualInspector'
import { ReadinessMatrixTable } from '../components/expert/ReadinessMatrixTable'
import { AdminPilotStudyPage } from '../pages/admin/AdminPilotStudyPage'
import { AdminUsersRbacPage } from '../pages/admin/AdminUsersRbacPage'
import type { ExpertDomainReadinessResponse } from '../types/expert'

vi.mock('../api/adminApi', () => ({
  apiAdminListLearners: vi.fn().mockResolvedValue({ total: 0, learners: [] }),
  apiAdminInspectPolicy: vi.fn().mockResolvedValue({
    domain_slug: 'backend',
    user_id: 'u1',
    simulated_time_offset_days: 0,
    model_version: 'gnn_ppo_v2_base',
    checkpoint_sha256: 'abc123',
    value_estimate_v: 1.25,
    unmasked_valid: true,
    selected_action: {
      concept_slug: 'net-internet',
      node_idx: 0,
      learning_mode: 'Learn_New',
      policy_source: 'gnn_ppo',
      guardrail_applied: false,
    },
    nodes: [],
  }),
  apiAdminRunSanityChecks: vi.fn().mockResolvedValue({
    model_version: 'gnn_ppo_v2_base',
    checkpoint_sha256: 'abc123',
    domain_slug: 'backend',
    passed_count: 3,
    total_checks: 3,
    all_passed: true,
    checked_at: '2026-12-01T12:00:00Z',
    checks: [
      { id: 'c1', title: 'Đơn điệu quên theo thời gian', passed: true, evidence: {} },
      { id: 'c2', title: 'Dịch chuyển theo Mục tiêu SE', passed: true, evidence: {} },
      { id: 'c3', title: 'Chặn đẩy Lab khi Fail Streak', passed: true, evidence: {} },
    ],
  }),
  apiAdminListUsers: vi.fn().mockResolvedValue({
    total: 1,
    users: [
      {
        id: 'u-pilot-1',
        username: 'pilot_alice',
        display_name: 'Alice Pilot',
        role: 'learner',
        cohort_type: 'pilot',
        is_active: true,
        created_at: '2026-12-01T10:00:00Z',
      },
    ],
  }),
  apiAdminPatchUser: vi.fn().mockResolvedValue({ user: {}, changes: {} }),
  apiAdminGetPilotSummary: vi.fn().mockResolvedValue({
    pilot_users_count: 1,
    demo_users_excluded: 3,
    standard_users_count: 2,
    avg_pilot_mastery: 0.68,
    total_pilot_attempts: 12,
    total_pilot_rl_decisions: 9,
    pilot_zpd_feedback: { just_right: 6, too_hard: 2, too_easy: 1 },
    case_studies: [
      {
        id: 'u-pilot-1',
        username: 'pilot_alice',
        display_name: 'Alice Pilot',
        cohort_type: 'pilot',
        is_active: true,
        goal_blueprints: ['backend_scale'],
        concepts_touched: 5,
        concepts_mastered: 3,
        avg_mastery: 0.68,
        attempts_count: 12,
        rl_decisions_count: 9,
        zpd_feedback: { just_right: 6, too_hard: 2, too_easy: 1 },
        created_at: '2026-12-01T10:00:00Z',
      },
    ],
  }),
}))

afterEach(() => {
  cleanup()
})

describe('Plumora v5.0 Stage 2 Back-Office UI', () => {
  it('blocks Publish button when Readiness Matrix is incomplete and enables when 100%', () => {
    const incomplete: ExpertDomainReadinessResponse = {
      domain_slug: 'draft_dom',
      title: 'Draft Domain',
      lifecycle_status: 'draft',
      is_published: false,
      graph_version: 1,
      content_version: 1,
      total_active_nodes: 1,
      ready_nodes_count: 0,
      readiness_pct: 0,
      dag_valid: true,
      dag_error: null,
      unreachable_nodes: [],
      can_publish: false,
      missing_items: ['node_a: Câu hỏi 5 tầng (< 2 tầng)'],
      matrix: [
        {
          concept_slug: 'node_a',
          title: 'Node A',
          tier: 1,
          lifecycle_status: 'draft',
          has_playbook: true,
          has_diagram_dsl: false,
          question_tiers_count: 0,
          has_questions: false,
          has_rubrics: false,
          has_engineering_lab: false,
          is_ready: false,
          missing: ['Câu hỏi 5 tầng (< 2 tầng)'],
        },
      ],
    }

    const { rerender } = render(
      <ReadinessMatrixTable
        readiness={incomplete}
        loading={false}
        publishing={false}
        onRefresh={vi.fn()}
        onPublish={vi.fn()}
      />,
    )
    expect(screen.getByTestId('expert-publish-domain-btn')).toBeDisabled()

    rerender(
      <ReadinessMatrixTable
        readiness={{ ...incomplete, ready_nodes_count: 1, readiness_pct: 100, can_publish: true, missing_items: [] }}
        loading={false}
        publishing={false}
        onRefresh={vi.fn()}
        onPublish={vi.fn()}
      />,
    )
    expect(screen.getByTestId('expert-publish-domain-btn')).not.toBeDisabled()
  })

  it('runs 3 pedagogical sanity checks inside CounterfactualDualInspector', async () => {
    render(
      <CounterfactualDualInspector
        availableDomains={['backend', 'frontend', 'devops', 'data_engineering', 'testing_qa']}
      />,
    )
    fireEvent.click(screen.getByTestId('admin-run-sanity-checks-btn'))
    await waitFor(() => {
      expect(screen.getByTestId('admin-sanity-results')).toBeInTheDocument()
      expect(screen.getByText(/3\/3 PASS/i)).toBeInTheDocument()
    })
  })

  it('renders AdminUsersRbacPage and AdminPilotStudyPage with real cohort separation & CSV/JSON export', async () => {
    render(<AdminUsersRbacPage onNotify={vi.fn()} />)
    await waitFor(() => {
      expect(screen.getByText('@pilot_alice')).toBeInTheDocument()
    })

    cleanup()
    render(<AdminPilotStudyPage onNotify={vi.fn()} />)
    await waitFor(() => {
      expect(screen.getByTestId('admin-pilot-export-csv-btn')).toBeInTheDocument()
      expect(screen.getByTestId('admin-pilot-export-json-btn')).toBeInTheDocument()
      expect(screen.getByText('Alice Pilot')).toBeInTheDocument()
    })
  })
})
