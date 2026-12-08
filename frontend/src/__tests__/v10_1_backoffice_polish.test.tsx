import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as api from '../api'
import * as adminApi from '../api/adminApi'
import * as expertApi from '../api/expertApi'
import { AiRegistryTab } from '../components/admin/AiRegistryTab'
import { AiTrainingBufferPanel } from '../components/admin/AiTrainingBufferPanel'
import { ConceptAuthoringStepper } from '../components/expert/ConceptAuthoringStepper'
import { ConceptPlaybookEditor } from '../components/expert/ConceptPlaybookEditor'
import { DiagramDslEditor } from '../components/expert/DiagramDslEditor'
import { ExpertDomainsToolbar } from '../components/expert/ExpertDomainsToolbar'
import { ExpertGovernancePanel } from '../components/expert/ExpertGovernancePanel'
import { AdminPilotStudyPage } from '../pages/admin/AdminPilotStudyPage'
import { AdminUsersRbacPage } from '../pages/admin/AdminUsersRbacPage'
import { BackOfficeAppShell } from '../shells/BackOfficeAppShell'
import { clearBackofficeCache } from '../utils/backofficeCache'
import type { OnlineRlStatusResponse } from '../types/admin'

vi.mock('../api', async () => {
  const actual = await vi.importActual<typeof import('../api')>('../api')
  return {
    ...actual,
    apiAdminDeleteModel: vi.fn(),
    apiAdminCleanupBlockedModels: vi.fn(),
  }
})

vi.mock('../api/expertApi', async () => {
  const actual = await vi.importActual<typeof import('../api/expertApi')>('../api/expertApi')
  return {
    ...actual,
    apiExpertListGoalBlueprints: vi.fn(),
    apiExpertGetDomainReadiness: vi.fn(),
  }
})

vi.mock('../api/adminApi', async () => {
  const actual = await vi.importActual<typeof import('../api/adminApi')>('../api/adminApi')
  return {
    ...actual,
    apiAdminListUsers: vi.fn(),
    apiAdminPatchUser: vi.fn(),
    apiAdminDeleteUser: vi.fn(),
    apiAdminGetPilotSummary: vi.fn(),
  }
})

afterEach(() => {
  clearBackofficeCache()
  cleanup()
  vi.clearAllMocks()
})

describe('Plumora v10.1 Back-Office & CMS Overhaul', () => {
  it('renders 5-domain distinct colors in AiTrainingBufferPanel', () => {
    render(
      <AiTrainingBufferPanel
        bufferSummary={{
          total_transitions: 100,
          non_demo_samples: 90,
          excluded_demo_samples: 10,
          avg_behavior_prob: 0.72,
          by_domain: {
            backend: 30,
            frontend: 25,
            devops: 20,
            data_engineering: 15,
            testing_qa: 10,
          },
          by_mode: {
            Learn_New: 40,
            Deep_Probe: 25,
            Code_Practice: 20,
            Spaced_Review: 15,
          },
          reward_stats: { mean: 1.45, min: 0.2, max: 3.1 },
          recent_transitions: [],
        }}
      />,
    )

    const panel = screen.getByTestId('domain-buffer-breakdown')
    const swatches = panel.querySelectorAll('[data-domain-color]')
    const colors = Array.from(swatches).map((el) => el.getAttribute('data-domain-color'))
    expect(new Set(colors).size).toBe(5)
    expect(panel.textContent).toContain('Độ phủ 5/5 chuyên ngành')
  })

  it('supports single model delete & cleanup-blocked in AiRegistryTab while shielding base/active models', async () => {
    vi.mocked(api.apiAdminDeleteModel).mockResolvedValue({
      deleted_model_id: 'm-blocked-1',
      version_tag: 'gnn_ppo_v6_cand_bad',
      file_removed: true,
    })
    vi.mocked(api.apiAdminCleanupBlockedModels).mockResolvedValue({
      deleted_count: 1,
      deleted_versions: ['gnn_ppo_v6_cand_bad'],
      files_removed: 1,
    })

    const onChanged = vi.fn().mockResolvedValue(undefined)
    const status: OnlineRlStatusResponse = {
      active_model: {
        model_id: 'm-active',
        version_tag: 'gnn_ppo_v6_base',
        checkpoint_sha256: 'a'.repeat(64),
        is_active: true,
        gate_verdict: 'PASSED',
        kl_divergence: 0,
        eval_metrics: {
          mean_reward_ratio_vs_prod: 1,
          masked_violation_rate: 0,
        },
        created_at: '2026-12-08T00:00:00Z',
        activated_at: '2026-12-08T00:00:00Z',
      },
      models: [
        {
          model_id: 'm-active',
          version_tag: 'gnn_ppo_v6_base',
          checkpoint_sha256: 'a'.repeat(64),
          is_active: true,
          gate_verdict: 'PASSED',
          kl_divergence: 0,
          eval_metrics: {
            mean_reward_ratio_vs_prod: 1,
            masked_violation_rate: 0,
          },
          created_at: '2026-12-08T00:00:00Z',
          activated_at: '2026-12-08T00:00:00Z',
        },
        {
          model_id: 'm-blocked-1',
          version_tag: 'gnn_ppo_v6_cand_bad',
          checkpoint_sha256: 'b'.repeat(64),
          is_active: false,
          gate_verdict: 'BLOCKED',
          kl_divergence: 0.08,
          eval_metrics: {
            mean_reward_ratio_vs_prod: 0.9,
            masked_violation_rate: 0.15,
          },
          created_at: '2026-12-08T01:00:00Z',
          activated_at: null,
        },
      ],
      buffer_count: 0,
      kl_target_max: 0.02,
    }

    render(<AiRegistryTab status={status} loading={false} onChanged={onChanged} />)
    expect(screen.queryByTestId('delete-model-gnn_ppo_v6_base')).toBeNull()
    expect(screen.getByTestId('delete-model-gnn_ppo_v6_cand_bad')).toBeInTheDocument()
    expect(screen.getByTestId('cleanup-blocked-models-btn')).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('delete-model-gnn_ppo_v6_cand_bad'))
    fireEvent.click(screen.getByRole('button', { name: 'Xóa phiên bản' }))
    await waitFor(() => expect(api.apiAdminDeleteModel).toHaveBeenCalledWith('m-blocked-1'))
  })

  it('shows clean staff/learner provenance & allows deleting non-admin users while guarding admin', async () => {
    vi.mocked(adminApi.apiAdminListUsers).mockResolvedValue({
      total: 2,
      users: [
        {
          id: 'u-adm',
          username: 'admin',
          display_name: 'Admin Root',
          email: null,
          email_verified: false,
          auth_provider: 'local',
          role: 'admin',
          cohort_type: 'standard',
          is_active: true,
          created_at: '2026-12-01T00:00:00Z',
        },
        {
          id: 'u-legacy',
          username: 'legacy_test',
          display_name: 'Legacy Junk',
          email: null,
          email_verified: false,
          auth_provider: 'local',
          role: 'learner',
          cohort_type: 'standard',
          is_active: true,
          created_at: '2026-12-01T00:00:00Z',
        },
      ],
    })
    vi.mocked(adminApi.apiAdminDeleteUser).mockResolvedValue({
      deleted_user_id: 'u-legacy',
      username: 'legacy_test',
    })

    render(<AdminUsersRbacPage onNotify={vi.fn()} />)
    await waitFor(() => expect(screen.getByText('@legacy_test')).toBeInTheDocument())
    expect(screen.getByText('Nội bộ · Staff')).toBeInTheDocument()
    expect(screen.getByText('Đăng ký trực tiếp')).toBeInTheDocument()
    expect(screen.queryByText(/Seed Demo/i)).toBeNull()
    expect(screen.queryByTestId('admin-delete-user-admin')).toBeNull()

    fireEvent.click(screen.getByTestId('admin-delete-user-legacy_test'))
    fireEvent.click(screen.getByRole('button', { name: 'Xóa vĩnh viễn' }))
    await waitFor(() => expect(adminApi.apiAdminDeleteUser).toHaveBeenCalledWith('u-legacy'))
  })

  it('omits ZPD Tri-Zone Spectrum from AdminPilotStudyPage', async () => {
    vi.mocked(adminApi.apiAdminGetPilotSummary).mockResolvedValue({
      pilot_users_count: 1,
      demo_users_excluded: 5,
      standard_users_count: 2,
      avg_pilot_mastery: 0.72,
      total_pilot_attempts: 14,
      total_pilot_rl_decisions: 10,
      pilot_zpd_feedback: { just_right: 0, too_hard: 0, too_easy: 0 },
      case_studies: [],
    })

    render(<AdminPilotStudyPage onNotify={vi.fn()} />)
    await waitFor(() => expect(screen.getByText(/Hồ sơ Học viên Thực nghiệm/)).toBeInTheDocument())
    expect(screen.queryByText(/Cân bằng Độ vừa sức/)).toBeNull()
    expect(screen.queryByText(/ZPD Tri-Zone/)).toBeNull()
  })

  it('gates CMS steps on unsaved DAG nodes, hides graph actions on non-graph tabs, and separates Blueprints in Governance', async () => {
    vi.mocked(expertApi.apiExpertGetDomainReadiness).mockResolvedValue({
      domain_slug: 'backend',
      title: 'Backend',
      lifecycle_status: 'published',
      is_published: true,
      graph_version: 1,
      content_version: 1,
      total_active_nodes: 1,
      ready_nodes_count: 1,
      readiness_pct: 100,
      dag_valid: true,
      dag_error: null,
      unreachable_nodes: [],
      can_publish: true,
      missing_items: [],
      matrix: [],
    })
    vi.mocked(expertApi.apiExpertListGoalBlueprints).mockResolvedValue({ blueprints: [], total: 0 })

    const domainItem = {
      slug: 'backend',
      title: 'Backend',
      description: '',
      total_nodes: 6,
      shared_nodes_count: 1,
      graph_version: 1,
      user_summary: {
        surface_count: 0,
        applied_count: 0,
        deep_count: 0,
        mastery_count: 0,
        needs_review_count: 0,
        placement_completed: true,
      },
    }
    const cleanCycle = {
      hasCycle: false,
      cyclePath: [],
      cycleNodeSet: new Set<string>(),
      cycleEdgeKeys: new Set<string>(),
      topoOrder: [],
    }

    const { rerender } = render(
      <ExpertDomainsToolbar
        activeSubTab="graph"
        domains={[domainItem]}
        selectedDomain="backend"
        graphVersion={1}
        nodesCount={6}
        edgesCount={5}
        sharedNodesCount={1}
        submitting={false}
        isDirty={false}
        cycleAnalysis={cleanCycle}
        onSelectDomain={vi.fn()}
        onSelectSubTab={vi.fn()}
        onOpenCopilot={vi.fn()}
        onDiscardChanges={vi.fn()}
        onSaveGraph={vi.fn()}
        onOpenCreateDomain={vi.fn()}
      />,
    )
    expect(screen.getByTestId('expert-publish-dag-btn')).toBeInTheDocument()

    rerender(
      <ExpertDomainsToolbar
        activeSubTab="governance"
        domains={[domainItem]}
        selectedDomain="backend"
        graphVersion={1}
        nodesCount={6}
        edgesCount={5}
        sharedNodesCount={1}
        submitting={false}
        isDirty={false}
        cycleAnalysis={cleanCycle}
        onSelectDomain={vi.fn()}
        onSelectSubTab={vi.fn()}
        onOpenCopilot={vi.fn()}
        onDiscardChanges={vi.fn()}
        onSaveGraph={vi.fn()}
        onOpenCreateDomain={vi.fn()}
      />,
    )
    expect(screen.queryByTestId('expert-publish-dag-btn')).toBeNull()

    render(
      <ConceptAuthoringStepper
        activeSubTab="diagram"
        selectedNode={{ slug: 'draft-node', title: 'Draft Node', tier: 2 }}
        isPersistedOnServer={false}
        onSelectStep={vi.fn()}
      />,
    )
    expect(screen.getByTestId('cms-unsaved-dag-guard')).toBeInTheDocument()

    render(
      <ExpertGovernancePanel
        domainSlug="backend"
        nodes={[{ slug: 'http-protocol', title: 'HTTP Protocol' }]}
        onSelectConcept={vi.fn()}
        onGraphChanged={vi.fn()}
        onFeedback={vi.fn()}
      />,
    )
    await waitFor(() => {
      expect(expertApi.apiExpertGetDomainReadiness).toHaveBeenCalled()
      expect(expertApi.apiExpertListGoalBlueprints).toHaveBeenCalled()
    })
    expect(screen.getByTestId('gov-submode-blueprints')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('gov-submode-blueprints'))
    expect(screen.getByTestId('expert-goal-blueprint-editor')).toBeInTheDocument()
  })

  it('renders Floating Deep Emerald-Pine Slim Icon Rail with hover tooltips in BackOfficeAppShell', async () => {
    vi.mocked(adminApi.apiAdminListUsers).mockResolvedValue({ total: 0, users: [] })
    render(
      <BackOfficeAppShell
        user={{
          id: 'u-admin',
          username: 'admin1',
          display_name: 'Admin Root',
          role: 'admin',
          state_version: 1,
        }}
        activeView="admin_users"
        onNavigate={vi.fn()}
        onLogout={vi.fn().mockResolvedValue(undefined)}
      />,
    )

    const shell = screen.getByTestId('backoffice-app-shell')
    expect(shell).toBeInTheDocument()
    const rail = screen.getByRole('complementary', { name: 'Thanh điều hướng Back-Office' })
    expect(rail.className).toContain('bg-brand')
    expect(rail.className).not.toMatch(/bg-\[#/)
    expect(rail.className).toContain('rounded-2xl')
    expect(screen.getByTestId('bo-nav-ai-center')).toHaveAttribute('title', 'Trung tâm AI Khuyến nghị')
    expect(screen.getByTestId('bo-nav-users')).toHaveAttribute('title', 'Tài khoản & Phân quyền')
    expect(screen.getByTestId('bo-nav-cms')).toHaveAttribute('title', 'Quản lý Học liệu (CMS)')
    await waitFor(() => expect(adminApi.apiAdminListUsers).toHaveBeenCalled())
  })

  it('supports ConceptPlaybookEditor split mode & DiagramDslEditor default visual mode without duplicate selector when embedded', () => {
    render(
      <ConceptPlaybookEditor
        selectedNode={{
          node_idx: 0,
          slug: 'http-protocol',
          title: 'HTTP/HTTPS Protocol',
          tier: 2,
          is_shared: true,
          lesson_markdown: '## Giao thức HTTP\n\nNội dung chi tiết ít nhất bốn mươi ký tự để kiểm tra.',
          prerequisites: [],
          question_counts_by_tier: {},
          has_code_challenge: false,
        }}
        isPersistedOnServer
        savingPlaybook={false}
        onQuickSavePlaybook={vi.fn()}
        onUpdateNode={vi.fn()}
      />,
    )

    expect(screen.getByTestId('lesson-markdown-editor-panel')).toBeInTheDocument()
    expect(screen.getByLabelText('Nội dung bài giảng Playbook Markdown')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('playbook-mode-preview-btn'))
    expect(screen.queryByLabelText('Nội dung bài giảng Playbook Markdown')).toBeNull()

    render(
      <DiagramDslEditor
        embedded
        conceptSlug="http-protocol"
        initialDsl={{
          title: 'HTTP Flow',
          nodes: [{ id: 'c', label: 'Client', role: 'client' }],
          edges: [],
          steps: [],
        }}
        conceptOptions={[{ slug: 'http-protocol', title: 'HTTP', tier: 2, hasDsl: true }]}
        onSelectConcept={vi.fn()}
        onSaveDiagram={vi.fn()}
      />,
    )

    expect(screen.getByTestId('diagram-dsl-visual-form')).toBeInTheDocument()
    expect(screen.queryByLabelText('Chọn khái niệm sửa Sơ đồ DSL')).toBeNull()
  })
})
