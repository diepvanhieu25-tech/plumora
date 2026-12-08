import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as api from '../api'
import { CreateConceptModal, CreateDomainModal } from '../components/expert/CmsCreateModals'
import { ExpertDagCanvas } from '../components/expert/ExpertDagCanvas'
import { BackOfficeAlertCenter } from '../components/ui/BackOfficeAlertCenter'
import { SafetyConfirmModal } from '../components/ui/SafetyConfirmModal'
import { StatusAlertBanner } from '../components/ui/StatusAlertBanner'
import type { EditableGraphNode } from '../hooks/useDagTopologyEditor'
import { AdminAiCenterPage } from '../pages/admin/AdminAiCenterPage'
import { ExpertDomainsPage } from '../pages/expert/ExpertDomainsPage'
import { slugifyVietnamese } from '../utils/slugify'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const SAMPLE_NODES: EditableGraphNode[] = [
  {
    node_idx: 0,
    slug: 'net-internet',
    title: 'Mạng Internet & TCP/IP',
    tier: 1,
    is_shared: true,
    lifecycle_status: 'published',
    lesson_markdown: '## Net',
    diagram_dsl_json: null,
    prerequisites: [],
    question_counts_by_tier: { '1': 1, '2': 1, '3': 1, '4': 1, '5': 1 },
    has_code_challenge: true,
  },
  {
    node_idx: 1,
    slug: 'db-sql',
    title: 'Cơ sở dữ liệu Quan hệ SQL',
    tier: 2,
    is_shared: false,
    lifecycle_status: 'draft',
    lesson_markdown: '## SQL',
    diagram_dsl_json: null,
    prerequisites: ['net-internet'],
    question_counts_by_tier: { '1': 1 },
    has_code_challenge: false,
  },
]

describe('Back-Office Overhaul UX & Functional Invariants', () => {
  it('ExpertDagCanvas filters topics live by title/slug, delegates add click to modal, and auto-expands edges only on cycle', () => {
    const emptyCycle = {
      hasCycle: false,
      cycleNodeSet: new Set<string>(),
      cycleEdgeKeys: new Set<string>(),
      cyclePath: [],
      topoOrder: ['net-internet', 'db-sql'],
    }
    const onOpenCreateConcept = vi.fn()
    const { rerender } = render(
      <ExpertDagCanvas
        selectedDomain="backend"
        nodes={SAMPLE_NODES}
        selectedNodeSlug="net-internet"
        allEdges={[{ source: 'net-internet', target: 'db-sql' }]}
        outDegreeMap={{ 'net-internet': 1, 'db-sql': 0 }}
        cycleAnalysis={emptyCycle}
        sharedNodesCount={1}
        loadingGraph={false}
        onSelectNode={vi.fn()}
        onOpenCreateConcept={onOpenCreateConcept}
        onTogglePrereq={vi.fn()}
      />,
    )

    // Clean button text (no duplicate '+ +') and clicking invokes modal callback
    const addBtn = screen.getByTestId('expert-toggle-add-node-btn')
    expect(addBtn.textContent?.trim()).toBe('Thêm chủ đề')
    fireEvent.click(addBtn)
    expect(onOpenCreateConcept).toHaveBeenCalledTimes(1)

    // Edges list collapsed by default
    expect(screen.queryByText('Gỡ cạnh')).toBeNull()

    // Topic Search filters live
    const searchInput = screen.getByTestId('expert-concept-search-input')
    fireEvent.change(searchInput, { target: { value: 'SQL' } })
    expect(screen.getByText('Cơ sở dữ liệu Quan hệ SQL')).toBeInTheDocument()
    expect(screen.queryByText('Mạng Internet & TCP/IP')).toBeNull()

    // Cycle detected auto-expands prerequisite edges table
    rerender(
      <ExpertDagCanvas
        selectedDomain="backend"
        nodes={SAMPLE_NODES}
        selectedNodeSlug="net-internet"
        allEdges={[{ source: 'net-internet', target: 'db-sql' }]}
        outDegreeMap={{ 'net-internet': 1, 'db-sql': 0 }}
        cycleAnalysis={{
          hasCycle: true,
          cycleNodeSet: new Set(['net-internet', 'db-sql']),
          cycleEdgeKeys: new Set(['net-internet->db-sql']),
          cyclePath: ['net-internet', 'db-sql'],
          topoOrder: [],
        }}
        sharedNodesCount={1}
        loadingGraph={false}
        onSelectNode={vi.fn()}
        onOpenCreateConcept={onOpenCreateConcept}
        onTogglePrereq={vi.fn()}
      />,
    )
    expect(screen.getByText('Gỡ cạnh')).toBeInTheDocument()
  })

  it('SafetyConfirmModal closes on Escape, populates defaultReason, and displays inline errorMessage', () => {
    const onCancel = vi.fn()
    render(
      <SafetyConfirmModal
        isOpen
        variant="danger"
        title="Xác nhận Rollback"
        description="Khôi phục bản cũ"
        requireReason
        defaultReason="Khôi phục khẩn cấp"
        errorMessage="MODEL_ARTIFACT_INVALID"
        onConfirm={vi.fn()}
        onCancel={onCancel}
      />,
    )

    expect(screen.getByTestId('safety-modal-error')).toHaveTextContent('MODEL_ARTIFACT_INVALID')
    expect((screen.getByLabelText(/Lý do thực hiện/i) as HTMLTextAreaElement).value).toBe(
      'Khôi phục khẩn cấp',
    )
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('StatusAlertBanner supports clean X dismiss button without retry icon', () => {
    const onDismiss = vi.fn()
    render(<StatusAlertBanner variant="error" message="Lỗi lưu bản nháp" onDismiss={onDismiss} />)
    const closeBtn = screen.getByLabelText('Đóng thông báo')
    fireEvent.click(closeBtn)
    expect(onDismiss).toHaveBeenCalledTimes(1)
  })

  it('AdminAiCenterPage surfaces rollback API error inside SafetyConfirmModal instead of failing silently', async () => {
    vi.spyOn(api, 'apiAdminGetRlAnalytics').mockResolvedValue({
      total_recommendations: 50,
      guardrail_intervention_rate: 0.02,
      unmasked_policy_accuracy: 0.98,
      fallback_rate: 0,
      redis_cache_hit_rate: 0.9,
      follow_through_rate: 0.8,
      zpd_distribution: {
        from_outcomes: { just_right: 8, too_hard: 1, too_easy: 1, total: 10, zpd_hit_rate: 0.8 },
        from_pilot_feedback: { just_right: 0, too_hard: 0, too_easy: 0, total: 0, just_right_rate: 0 },
      },
      by_mode: [{ mode: 'Learn_New', count: 50, share_pct: 100 }],
      by_domain: [],
      top_concepts: [{ concept_slug: 'net-internet', count: 20, share_pct: 40 }],
      recent_decisions: [],
    })
    vi.spyOn(api, 'apiAdminGetOnlineRlStatus').mockResolvedValue({
      buffer_count: 149,
      kl_target_max: 0.02,
      active_model: {
        model_id: 'm1',
        version_tag: 'gnn_ppo_v5_base',
        checkpoint_sha256: 'abc',
        kl_divergence: 0,
        gate_verdict: 'PASSED',
        is_active: true,
        created_at: '2026-12-01T00:00:00Z',
      },
      models: [
        {
          model_id: 'm1',
          version_tag: 'gnn_ppo_v5_base',
          checkpoint_sha256: 'abc',
          kl_divergence: 0,
          gate_verdict: 'PASSED',
          is_active: true,
          created_at: '2026-12-01T00:00:00Z',
        },
        {
          model_id: 'm2',
          version_tag: 'gnn_ppo_cand',
          checkpoint_sha256: 'def',
          kl_divergence: 0.005,
          gate_verdict: 'PASSED',
          is_active: false,
          created_at: '2026-12-03T00:00:00Z',
        },
      ],
    })
    vi.spyOn(api, 'apiAdminRollbackModel').mockRejectedValue(
      new Error('Không tìm thấy phiên bản an toàn trước đó'),
    )

    render(<AdminAiCenterPage initialTab="registry" />)
    await waitFor(() => {
      expect(screen.getByTestId('open-rollback-modal-btn')).not.toBeDisabled()
    })

    // Overview UI copy avoids raw DB table names
    expect(screen.queryByText(/rec_ai_svc/i)).toBeNull()

    fireEvent.click(screen.getByTestId('open-rollback-modal-btn'))
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận Rollback/i }))

    await waitFor(() => {
      expect(screen.getByTestId('safety-modal-error')).toHaveTextContent(
        'Không tìm thấy phiên bản an toàn trước đó',
      )
    })
  })

  it('slugifies Vietnamese titles cleanly and validates CreateDomainModal & CreateConceptModal', async () => {
    expect(slugifyVietnamese('Bảo mật Hạ tầng Đường truyền')).toBe('bao-mat-ha-tang-duong-truyen')

    const onCreateDomain = vi.fn().mockResolvedValue(undefined)
    const { unmount } = render(
      <CreateDomainModal isOpen onClose={vi.fn()} onCreate={onCreateDomain} />,
    )
    fireEvent.change(screen.getByLabelText(/Tên lĩnh vực/i), {
      target: { value: 'Kỹ thuật Hệ thống Phân tán' },
    })
    expect((screen.getByLabelText(/Mã định danh/i) as HTMLInputElement).value).toBe(
      'ky-thuat-he-thong-phan-tan',
    )
    fireEvent.click(screen.getByTestId('create-domain-submit-btn'))
    await waitFor(() => {
      expect(onCreateDomain).toHaveBeenCalledWith(
        expect.objectContaining({ slug: 'ky-thuat-he-thong-phan-tan' }),
      )
    })
    unmount()

    const onCreateConcept = vi.fn(() => true)
    render(
      <CreateConceptModal
        isOpen
        domainSlug="backend"
        existingSlugs={['net-internet']}
        onClose={vi.fn()}
        onCreate={onCreateConcept}
        onSwitchToCopilot={vi.fn()}
      />,
    )
    fireEvent.change(screen.getByLabelText(/Tên chủ đề/i), {
      target: { value: 'Hàng đợi Kafka' },
    })
    expect((screen.getByLabelText(/Mã chủ đề/i) as HTMLInputElement).value).toBe('hang-doi-kafka')
    fireEvent.change(screen.getByLabelText(/Mã chủ đề/i), {
      target: { value: 'net-internet' },
    })
    fireEvent.click(screen.getByTestId('create-concept-submit-btn'))
    expect(screen.getByTestId('create-concept-error')).toHaveTextContent(/đã tồn tại/i)
    expect(onCreateConcept).not.toHaveBeenCalled()
  })

  it('BackOfficeAlertCenter surfaces auto-audit alerts & persistent session errors with 1-click jump', () => {
    const onNavigateNotification = vi.fn()
    render(
      <BackOfficeAlertCenter
        notifications={[
          {
            id: 'a1',
            dedupe_key: 'cms:incomplete:backend:design_pattern',
            category: 'cms_readiness',
            severity: 'warning',
            title: 'backend / Design Pattern',
            message: 'Thiếu trụ cột: Câu hỏi 5 tầng',
            target_role: 'expert',
            target_view: 'expert_domains',
            target_tab: 'questions',
            domain_slug: 'backend',
            concept_slug: 'design_pattern',
            action_url: '/backoffice/studio/domains/backend',
            read_at: null,
            dismissed_at: null,
            resolved_at: null,
            created_at: '2026-12-07T02:00:00Z',
            updated_at: '2026-12-07T02:00:00Z',
          },
        ]}
        sessionEvents={[
          {
            id: 'e1',
            tone: 'error',
            message: 'Lỗi lưu Playbook thử nghiệm',
            createdAt: '02:30:00',
            unread: true,
          },
        ]}
        scanning={false}
        lastScannedAt="02:30"
        badgeCount={2}
        onNavigateNotification={onNavigateNotification}
        onMarkNotificationRead={vi.fn()}
        onOpenAllNotifications={vi.fn()}
        onMarkEventsRead={vi.fn()}
        onClearEvents={vi.fn()}
      />,
    )

    expect(screen.getByTestId('bo-alert-badge')).toHaveTextContent('2')
    fireEvent.click(screen.getByTestId('bo-alert-bell-btn'))
    expect(screen.getByTestId('bo-alert-popover')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Mở xử lý/i }))
    expect(onNavigateNotification).toHaveBeenCalledWith(
      expect.objectContaining({ domain_slug: 'backend', concept_slug: 'design_pattern' }),
    )

    fireEvent.click(screen.getByTestId('bo-alert-bell-btn'))
    fireEvent.click(screen.getByTestId('bo-alert-tab-logs'))
    expect(screen.getByText('Lỗi lưu Playbook thử nghiệm')).toBeInTheDocument()
  })

  it('ExpertDomainsPage unifies 5 CMS tabs including Questions and Code Lab', async () => {
    vi.spyOn(api, 'apiGetDomains').mockResolvedValue({
      domains: [
        {
          slug: 'backend',
          title: 'Backend',
          description: 'Backend',
          graph_version: 1,
          total_nodes: 1,
          shared_nodes_count: 0,
          user_summary: {
            mastery_count: 0,
            deep_count: 0,
            applied_count: 0,
            surface_count: 0,
            needs_review_count: 0,
            placement_completed: false,
          },
        },
      ],
    })
    vi.spyOn(api, 'apiExpertGetDomainGraph').mockResolvedValue({
      domain_slug: 'backend',
      title: 'Backend',
      description: 'Backend',
      graph_version: 1,
      nodes: [
        {
          node_idx: 0,
          slug: 'net-internet',
          title: 'Internet',
          tier: 1,
          is_shared: true,
          prerequisites: [],
          lesson_markdown: '## Playbook đủ dài hơn 40 ký tự để kiểm tra thử nghiệm',
          diagram_dsl_json: null,
          question_counts_by_tier: {},
          has_code_challenge: false,
        },
      ],
      edges: [],
    })
    vi.spyOn(api, 'apiExpertGetDomainReadiness').mockResolvedValue({
      domain_slug: 'backend',
      title: 'Backend',
      lifecycle_status: 'published',
      is_published: true,
      graph_version: 1,
      content_version: 1,
      total_active_nodes: 1,
      ready_nodes_count: 0,
      readiness_pct: 0,
      dag_valid: true,
      dag_error: null,
      unreachable_nodes: [],
      can_publish: false,
      missing_items: ['net-internet: Engineering Lab'],
      matrix: [
        {
          concept_slug: 'net-internet',
          title: 'Internet',
          tier: 1,
          lifecycle_status: 'draft',
          has_playbook: true,
          has_diagram_dsl: false,
          question_tiers_count: 0,
          has_questions: false,
          has_rubrics: false,
          has_engineering_lab: false,
          is_ready: false,
          missing: ['Engineering Lab'],
        },
      ],
    })
    vi.spyOn(api, 'apiExpertListQuestions').mockResolvedValue({
      concept_slug: 'net-internet',
      questions: [],
    })
    vi.spyOn(api, 'apiExpertListCodeChallenges').mockResolvedValue({
      concept_slug: 'net-internet',
      challenges: [],
    })

    render(<ExpertDomainsPage initialTab="questions" onNavigate={vi.fn()} />)
    await waitFor(() => {
      expect(screen.getByTestId('expert-subtab-questions')).toBeInTheDocument()
      expect(screen.getByTestId('expert-subtab-code')).toBeInTheDocument()
      expect(screen.queryByTestId('cms-auto-audit-strip')).not.toBeInTheDocument()
      expect(screen.getByTestId('scr16-expert-questions')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByTestId('expert-subtab-code'))
    await waitFor(() => {
      expect(screen.getByTestId('scr17-expert-code')).toBeInTheDocument()
    })
  })
})
