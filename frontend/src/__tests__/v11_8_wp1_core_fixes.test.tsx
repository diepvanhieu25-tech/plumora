import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as api from '../api/learnerV2Api'
import { ExpertDomainsToolbar } from '../components/expert/ExpertDomainsToolbar'
import { CodeSandboxPage } from '../pages/learner/CodeSandboxPage'
import { BackOfficeAppShell } from '../shells/BackOfficeAppShell'

vi.mock('../hooks/useBackOfficeAlerts', () => ({
  resolveNotificationTarget: vi.fn(() => null),
  useBackOfficeAlerts: () => ({
    notifications: [],
    unreadCount: 0,
    criticalCount: 0,
    scanning: false,
    lastCheckedAt: null,
    refreshNotifications: vi.fn(),
    scanNow: vi.fn(),
    markRead: vi.fn(),
    markAllRead: vi.fn(),
    dismissNotification: vi.fn(),
  }),
}))

vi.mock('../pages/expert/ExpertDomainsPage', () => ({
  ExpertDomainsPage: () => <div data-testid="mock-expert-domains-page">CMS Body</div>,
}))

const BASE_REVIEW_CHALLENGE = {
  challenge_id: 'ch-rev-1',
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

const PASSING_REVIEW_RES = {
  attempt_id: 'att-rev-1',
  idempotent_replay: false,
  passed: true,
  total_score: 0.92,
  line_score: 1.0,
  cause_score: 1.0,
  rubric_score: 0.8,
  grader_source: 'deterministic',
  line_feedback: { matched: [2], missed: [], extra: [] },
  cause_feedback: { matched: ['c1'], missed: [], extra: [] },
  tutor_feedback: {
    summary: 'Phân tích nguyên nhân và giải pháp đạt yêu cầu.',
    criteria_results: [],
  },
  updated_competency: {
    depth_level_norm: 1.0,
    depth_label: 'Làm chủ',
    confidence: 0.95,
    stability_s: 6.0,
    retention_ebbinghaus: 1.0,
    highest_verified_tier: 5,
  },
  unlocked_concepts: [],
}

describe('Plumora v11.8 WP-1 Core Fixes (AC-V11.8-01 & AC-V11.8-04)', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it.each(['incident_triage', 'pr_review'] as const)(
    'preserves %s submission state and grading feedback after returning from LabOutcomeView without reload (AC-V11.8-01)',
    async (labType) => {
      const challenge = {
        ...BASE_REVIEW_CHALLENGE,
        challenge_id: `ch-${labType}`,
        lab_type: labType,
      }
      vi.spyOn(api, 'apiGetCodeChallenge').mockResolvedValue(challenge)
      vi.spyOn(api, 'apiSubmitEngineeringLabReview').mockResolvedValue(PASSING_REVIEW_RES)

      render(
        <CodeSandboxPage
          domainSlug="testing_qa"
          conceptSlug="qa-observability-slo"
          onBackToRoadmap={vi.fn()}
        />,
      )

      await waitFor(() => {
        expect(screen.getByTestId('review-line-2')).toBeInTheDocument()
      })

      fireEvent.click(screen.getByTestId('review-line-2'))
      fireEvent.click(screen.getByTestId('review-cause-c1').querySelector('input')!)
      const expText =
        'Dòng 2 mở kết nối không giới hạn pool làm cạn tài nguyên database và cần cấu hình connection pool timeout an toàn.'
      fireEvent.change(screen.getByTestId('review-explanation-input'), {
        target: { value: expText },
      })

      fireEvent.click(screen.getByTestId('run-code-sandbox-btn'))

      await waitFor(() => {
        expect(screen.getByTestId('open-lab-outcome-btn')).toBeInTheDocument()
      })

      // Open completion view (unmounts InteractiveReviewLabPanel)
      fireEvent.click(screen.getByTestId('open-lab-outcome-btn'))
      await waitFor(() => {
        expect(screen.getByTestId('lab-outcome-view')).toBeInTheDocument()
      })

      // Return back to workspace — all choices, explanation & feedback MUST persist
      fireEvent.click(screen.getByTestId('back-to-lab-workspace-btn'))
      await waitFor(() => {
        expect(screen.getByTestId('review-lab-feedback')).toBeInTheDocument()
      })
      expect(screen.getByTestId('review-line-2')).toHaveAttribute('aria-pressed', 'true')
      expect(screen.getByTestId('review-cause-c1').querySelector('input')).toBeChecked()
      expect(screen.getByTestId('review-explanation-input')).toHaveValue(expText)
    },
  )

  it('removes duplicate unsaved indicator from Back-Office Top Header and surfaces Draft Delete button on CMS toolbar (AC-V11.8-04)', () => {
    const { unmount } = render(
      <BackOfficeAppShell
        user={{
          id: 'u-exp',
          username: 'expert',
          display_name: 'Chuyên gia UAT',
          role: 'expert',
          state_version: 1,
        }}
        activeView="expert_domains"
        onNavigate={vi.fn()}
        onLogout={vi.fn()}
      />,
    )
    expect(screen.queryByTestId('bo-dirty-indicator')).not.toBeInTheDocument()
    unmount()

    const commonProps = {
      activeSubTab: 'graph' as const,
      domains: [{ slug: 'draft_dom', title: 'Ngành Nháp', description: '', graph_version: 1, total_nodes: 0, shared_nodes_count: 0, user_summary: { surface_count: 0, applied_count: 0, deep_count: 0, mastery_count: 0, needs_review_count: 0, placement_completed: false } }],
      selectedDomain: 'draft_dom',
      graphVersion: 1,
      nodesCount: 1,
      edgesCount: 0,
      sharedNodesCount: 0,
      submitting: false,
      isDirty: true,
      cycleAnalysis: { hasCycle: false, cyclePath: [], cycleNodeSet: new Set<string>(), cycleEdgeKeys: new Set<string>(), topoOrder: [] },
      onSelectDomain: vi.fn(),
      onSelectSubTab: vi.fn(),
      onOpenCopilot: vi.fn(),
      onDiscardChanges: vi.fn(),
      onSaveGraph: vi.fn(),
      onOpenCreateDomain: vi.fn(),
      onOpenManageDomain: vi.fn(),
      onRequestDeleteDraftDomain: vi.fn(),
    }

    const { rerender } = render(
      <ExpertDomainsToolbar {...commonProps} selectedDomainIsDraft={true} />,
    )
    expect(screen.getByTestId('expert-open-manage-domain-btn')).toHaveTextContent('Cài đặt ngành')
    expect(screen.getByTestId('expert-toolbar-delete-draft-btn')).toHaveTextContent('Xóa nháp')

    rerender(<ExpertDomainsToolbar {...commonProps} selectedDomainIsDraft={false} />)
    expect(screen.queryByTestId('expert-toolbar-delete-draft-btn')).not.toBeInTheDocument()
  })
})
