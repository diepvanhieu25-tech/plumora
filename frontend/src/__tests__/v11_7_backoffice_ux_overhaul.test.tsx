import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Activity } from 'lucide-react'
import * as adminApi from '../api/adminApi'
import * as expertApi from '../api/expertApi'
import * as learnerV2Api from '../api/learnerV2Api'
import { AdminCreateStaffModal } from '../components/admin/AdminCreateStaffModal'
import { AiTrainingTab } from '../components/admin/AiTrainingTab'
import { RlModeDonutChart } from '../components/admin/RlModeDonutChart'
import { SafetyAnalyticsCharts } from '../components/admin/SafetyAnalyticsCharts'
import { CreateConceptModal, CreateDomainModal } from '../components/expert/CmsCreateModals'
import { ConceptPlaybookEditor } from '../components/expert/ConceptPlaybookEditor'
import { DiagramDslVisualForm } from '../components/expert/DiagramDslVisualForm'
import { BackOfficeKpiCard } from '../components/ui/BackOfficeKpiCard'
import { InfoTooltip } from '../components/ui/InfoTooltip'
import { defaultPathForRole, parseRoute, pathForView } from '../core/router'
import { AdminAiCenterPage } from '../pages/admin/AdminAiCenterPage'
import { CohortAnalyticsPage } from '../pages/expert/CohortAnalyticsPage'
import { useBackOfficeStudio } from '../hooks/useBackOfficeStudio'
import { BackOfficeAppShell } from '../shells/BackOfficeAppShell'
import { BackOfficeStudioProvider } from '../shells/BackOfficeStudioContext'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('Plumora v11.7 Back-Office UI/UX, URL-Driven Routing & CMS Overhaul (D-80)', () => {
  it('AC-V11.7-01 & 02: places single Bell and 1-step confirmed Logout on rail with static role-icon header badge', async () => {
    const onLogout = vi.fn().mockResolvedValue(undefined)
    render(
      <BackOfficeAppShell
        user={{
          id: 'u-exp',
          username: 'expert_hn',
          display_name: 'Trần Minh Khôi',
          role: 'expert',
          state_version: 1,
        }}
        activeView="expert_cohort"
        onNavigate={vi.fn()}
        onLogout={onLogout}
      />,
    )

    expect(screen.queryByTestId('bo-nav-notifications')).toBeNull()
    expect(screen.getAllByTestId('bo-alert-bell-btn')).toHaveLength(1)
    const aside = document.querySelector('aside')
    expect(aside?.querySelector('[data-testid="bo-alert-bell-btn"]')).not.toBeNull()
    expect(aside?.querySelector('[data-testid="logout-btn"]')).not.toBeNull()

    const header = document.querySelector('header')
    expect(header?.querySelector('[data-testid="bo-alert-bell-btn"]')).toBeNull()
    const badge = screen.getByTestId('bo-account-badge')
    expect(badge).toHaveTextContent('Trần Minh Khôi')
    expect(badge).toHaveTextContent('Chuyên gia Học liệu')
    expect(badge.getAttribute('title')).toContain('@expert_hn')
    expect(screen.queryByTestId('bo-account-menu-trigger')).toBeNull()

    // 1-step confirmation before logout
    fireEvent.click(screen.getByTestId('logout-btn'))
    expect(onLogout).not.toHaveBeenCalled()
    expect(screen.getByTestId('confirm-logout-btn')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('confirm-logout-btn'))
    await waitFor(() => expect(onLogout).toHaveBeenCalledTimes(1))
  })

  it('AC-V11.7-03: renders BackOfficeKpiCard with Forest Green + Water Blue + Earth Brown palette and organic SVG corner shapes', () => {
    render(
      <BackOfficeKpiCard
        cardTestId="kpi-test-card"
        variant="spotlight"
        label="Tổng lượt gợi ý AI"
        value="211"
        helper="Số lượt GNN-PPO đã đề xuất cho học viên"
        icon={Activity}
      />,
    )
    expect(screen.getByTestId('kpi-test-card').className).toContain('pl-kpi-spotlight')
    expect(screen.getByTestId('bo-kpi-corner-shape').getAttribute('class')).toContain('-bottom-2')
    expect(screen.getByTestId('bo-kpi-icon-box').className).toContain('text-on-brand')
    expect(screen.getByText('211')).toBeInTheDocument()
    const descEl = screen.getByText('Số lượt GNN-PPO đã đề xuất cho học viên')
    expect(descEl.className).toContain('truncate')

    cleanup()
    render(
      <div className="grid">
        <BackOfficeKpiCard cardTestId="kpi-emerald" tone="emerald" label="Tiên quyết" value="99.5%" icon={Activity} />
        <BackOfficeKpiCard cardTestId="kpi-water" tone="water" label="Làm theo" value="8.3%" icon={Activity} />
        <BackOfficeKpiCard cardTestId="kpi-earth" tone="earth" label="ZPD" value="100.0%" icon={Activity} />
        <BackOfficeKpiCard cardTestId="kpi-error" tone="error" label="Điểm nghẽn" value="2" icon={Activity} />
      </div>,
    )
    expect(screen.getByTestId('kpi-emerald').tagName).toBe('ARTICLE')
    expect(screen.getByRole('heading', { level: 3, name: 'Tiên quyết' })).toBeInTheDocument()
    const iconBoxes = screen.getAllByTestId('bo-kpi-icon-box')
    expect(iconBoxes[0].className).toContain('bg-kpi-soft-green')
    expect(iconBoxes[0].className).toContain('text-kpi-emerald')
    expect(iconBoxes[1].className).toContain('bg-kpi-soft-blue')
    expect(iconBoxes[1].className).toContain('text-kpi-water')
    expect(iconBoxes[2].className).toContain('bg-kpi-soft-earth')
    expect(iconBoxes[2].className).toContain('text-kpi-earth')
    expect(iconBoxes[3].className).toContain('bg-error-container')
    expect(iconBoxes[3].className).toContain('text-error')
  })

  it('AC-V11.7-05..07: defaults admin to /observability, syncs AI Center tab changes, fixes Donut center, and simplifies Online RL meter & Safety chart', async () => {
    expect(defaultPathForRole('admin')).toBe('/backoffice/mlops/observability')

    const onChangeTab = vi.fn()
    vi.spyOn(adminApi, 'apiAdminGetRlAnalytics').mockResolvedValue({
      total_recommendations: 42,
      guardrail_intervention_rate: 0.05,
      fallback_rate: 0,
      redis_cache_hit_rate: 0.9,
      unmasked_policy_accuracy: 0.98,
      by_mode: [
        { mode: 'Learn_New', count: 30, share_pct: 71.4 },
        { mode: 'Spaced_Review', count: 12, share_pct: 28.6 },
      ],
      by_domain: [],
      top_concepts: [],
      recent_decisions: [],
    })
    vi.spyOn(adminApi, 'apiAdminGetOnlineRlStatus').mockResolvedValue({
      buffer_count: 10,
      kl_target_max: 0.02,
      active_model: {
        model_id: 'm1',
        version_tag: 'gnn_ppo_v6_1_base',
        checkpoint_sha256: 'a'.repeat(64),
        kl_divergence: 0,
        gate_verdict: 'PASSED',
        is_active: true,
        created_at: '2026-12-20T00:00:00Z',
      },
      models: [],
    })
    vi.spyOn(adminApi, 'apiAdminGetBufferSummary').mockResolvedValue({
      total_transitions: 10,
      non_demo_samples: 10,
      excluded_demo_samples: 0,
      avg_behavior_prob: 0.85,
      by_domain: { backend: 10 },
      by_mode: { Learn_New: 10 },
      reward_stats: { mean: 1.0, min: 0.2, max: 1.5 },
      recent_transitions: [],
    })

    render(<AdminAiCenterPage initialTab="overview" onChangeTab={onChangeTab} />)
    await waitFor(() => {
      expect(screen.getByTestId('rl-donut-center-value')).toHaveTextContent('42')
      expect(screen.getByTestId('rl-donut-center-label')).toHaveTextContent('lượt gợi ý')
    })

    fireEvent.click(screen.getByTestId('bo-ai-tab-training'))
    expect(onChangeTab).toHaveBeenCalledWith('training')
    await waitFor(() => {
      const meter = screen.getByTestId('online-rl-batch-meter')
      expect(meter.textContent).toContain('10/128 mẫu')
      expect(meter.textContent).not.toContain('173')
    })

    fireEvent.click(screen.getByTestId('bo-ai-tab-registry'))
    expect(onChangeTab).toHaveBeenCalledWith('registry')
    await waitFor(() => {
      expect(screen.getByTestId('pedagogical-sanity-card')).toBeInTheDocument()
      expect(screen.queryByTestId('admin-counterfactual-dual-inspector')).toBeNull()
    })

    cleanup()
    render(
      <RlModeDonutChart
        items={[
          { mode: 'Learn_New', count: 30, share_pct: 71.4 },
          { mode: 'Spaced_Review', count: 12, share_pct: 28.6 },
        ]}
      />,
    )
    expect(screen.getByTestId('rl-donut-center-value')).toHaveTextContent('42')

    render(
      <AiTrainingTab
        status={{ buffer_count: 10, kl_target_max: 0.02, active_model: null, models: [] }}
        bufferSummary={null}
        loading={false}
        onTrained={async () => {}}
        onOpenRegistryTab={() => {}}
      />,
    )
    expect(screen.getByText(/Ngưỡng chạy lô: 128 mẫu/)).toBeInTheDocument()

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
            created_at: '2026-12-20T00:00:00Z',
          },
        ]}
      />,
    )
    expect(screen.getByText(/Vùng an toàn/)).toBeInTheDocument()
    expect(screen.getByText(/Vùng bị chặn/)).toBeInTheDocument()
  })

  it('AC-V11.7-08: consolidates Cohort page into 2 blocks with Vietnamese tier labels and priority filter', async () => {
    vi.spyOn(learnerV2Api, 'apiGetDomains').mockResolvedValue({
      domains: [
        {
          slug: 'backend',
          title: 'Backend',
          description: 'API',
          total_nodes: 1,
          shared_nodes_count: 0,
          graph_version: 1,
          user_summary: {
            surface_count: 0,
            applied_count: 0,
            deep_count: 0,
            mastery_count: 0,
            needs_review_count: 0,
            placement_completed: false,
          },
        },
      ],
    })
    vi.spyOn(expertApi, 'apiExpertGetCohortAnalytics').mockResolvedValue({
      domain_slug: 'backend',
      total_active_learners: 5,
      total_needs_review_nodes: 2,
      concepts: [
        {
          concept_slug: 'web-http',
          title: 'Giao thức HTTP',
          tier: 1,
          surface_count: 1,
          applied_count: 2,
          deep_count: 1,
          mastery_count: 1,
          needs_review_count: 2,
          bottleneck_tier: 3,
          bottleneck_events: 4,
        },
      ],
      failure_hotspots: [
        {
          concept_slug: 'web-http',
          title: 'Giao thức HTTP',
          bottleneck_tier: 3,
          bottleneck_events: 4,
          fail_pressure: 0.7,
          decay_rate: 0.4,
          severity: 'high',
        },
      ],
    })

    render(<CohortAnalyticsPage onNavigate={vi.fn()} />)
    await waitFor(() => {
      expect(screen.getByTestId('cohort-concept-matrix-table')).toBeInTheDocument()
      expect(screen.getByTestId('cohort-filter-priority')).toBeInTheDocument()
      expect(screen.queryByTestId('cohort-failure-hotspots')).toBeNull()
      expect(screen.getByText(/Áp lực trượt 70%/)).toBeInTheDocument()
    })
  })

  it('AC-V11.7-09 & 10: supports URL-driven 2-Space CMS routes and fixes micro-check, async concept creation & DSL visual selectors', async () => {
    expect(parseRoute('/backoffice/studio/domains/backend/readiness')).toMatchObject({
      portal: 'expert',
      view: 'expert_readiness',
      domainSlug: 'backend',
    })
    expect(parseRoute('/backoffice/studio/blueprints')).toMatchObject({
      portal: 'expert',
      view: 'expert_blueprints',
    })
    expect(parseRoute('/backoffice/studio/domains/backend/concepts/web-http/lab')).toMatchObject({
      portal: 'expert',
      view: 'expert_code',
      domainSlug: 'backend',
      conceptSlug: 'web-http',
    })
    expect(
      pathForView('expert_playbook', { domainSlug: 'backend', conceptSlug: 'web-http' }),
    ).toBe('/backoffice/studio/domains/backend/concepts/web-http/playbook')

    // Async CreateConceptModal waits for server persistence
    const onCreate = vi.fn().mockResolvedValue(true)
    const onClose = vi.fn()
    render(
      <CreateConceptModal
        isOpen
        domainSlug="backend"
        existingSlugs={[]}
        onClose={onClose}
        onCreate={onCreate}
        onSwitchToCopilot={vi.fn()}
      />,
    )
    fireEvent.change(screen.getByLabelText(/Tên chủ đề/i), { target: { value: 'Kafka Queue' } })
    fireEvent.click(screen.getByTestId('create-concept-submit-btn'))
    await waitFor(() => {
      expect(onCreate).toHaveBeenCalledWith({
        slug: 'kafka-queue',
        title: 'Kafka Queue',
        tier: 1,
        isShared: false,
      })
      expect(onClose).toHaveBeenCalled()
    })

    // Micro-Check auto-initializes canonical DSL when concept lacks diagram_dsl_json
    const onUpdateNode = vi.fn()
    render(
      <ConceptPlaybookEditor
        selectedNode={{
          slug: 'kafka-queue',
          title: 'Kafka Queue',
          tier: 1,
          is_shared: false,
          lesson_markdown: '## Kafka Queue\n\nNội dung đủ dài để kiểm thử nút thêm câu kiểm nhanh.',
          diagram_dsl_json: null,
          prerequisites: [],
          question_counts_by_tier: {},
          has_code_challenge: false,
        }}
        isPersistedOnServer
        savingPlaybook={false}
        onQuickSavePlaybook={vi.fn()}
        onUpdateNode={onUpdateNode}
      />,
    )
    fireEvent.click(screen.getByTestId('add-micro-check-btn'))
    expect(onUpdateNode).toHaveBeenCalledWith(
      'kafka-queue',
      expect.objectContaining({
        diagram_dsl_json: expect.objectContaining({
          nodes: expect.any(Array),
          micro_checks: expect.arrayContaining([expect.objectContaining({ correct_key: 'A' })]),
        }),
      }),
    )

    // DiagramDslVisualForm uses <select> for edges and toggle chips for active_nodes
    const onChangeDsl = vi.fn()
    render(
      <DiagramDslVisualForm
        dslObject={{
          title: 'Flow',
          nodes: [
            { id: 'client', label: 'Client', role: 'client' },
            { id: 'api', label: 'API', role: 'service' },
          ],
          edges: [{ from: 'client', to: 'api', label: 'HTTP' }],
          steps: [{ step: 1, caption: 'Step 1', active_nodes: ['client'] }],
        }}
        onChangeDslObject={onChangeDsl}
      />,
    )
    expect(screen.getByLabelText('Nguồn edge 1').tagName).toBe('SELECT')
    expect(screen.getByLabelText('Đích edge 1').tagName).toBe('SELECT')
    fireEvent.click(screen.getByRole('button', { name: 'api' }))
    expect(onChangeDsl).toHaveBeenCalledWith(
      expect.objectContaining({
        steps: [expect.objectContaining({ active_nodes: ['client', 'api'] })],
      }),
    )
  })

  it('Gate 3 fixes: router fallback + safeDecode, Back/Forward studio slug sync, and single discard confirmation', () => {
    expect(parseRoute('/backoffice/mlops/unknown-subpath').view).toBe('admin_rl_observability')
    expect(parseRoute('/backoffice/admin/unknown-subpath').view).toBe('admin_rl_observability')
    expect(parseRoute('/backoffice/studio/domains/%E0%A4%A').domainSlug).toBe('%E0%A4%A')

    function StudioProbe({ onNav }: { onNav: (slug: string) => void }) {
      const studio = useBackOfficeStudio()
      return (
        <div>
          <span data-testid="probe-domain">{studio.selectedDomainSlug}</span>
          <span data-testid="probe-concept">{studio.selectedConceptSlug}</span>
          <span data-testid="probe-open">{String(studio.pendingNavigationPrompt.open)}</span>
          <button type="button" onClick={() => studio.setIsDirty(true)}>dirty</button>
          <button
            type="button"
            onClick={() =>
              studio.requestGuardedAction(() => {
                studio.requestGuardedAction(() => onNav('frontend'))
              })
            }
          >
            nested-nav
          </button>
          <button type="button" onClick={studio.pendingNavigationPrompt.confirmDiscard}>confirm</button>
        </div>
      )
    }

    const onNav = vi.fn()
    const { rerender } = render(
      <BackOfficeStudioProvider initialDomainSlug="backend" initialConceptSlug="net-internet">
        <StudioProbe onNav={onNav} />
      </BackOfficeStudioProvider>,
    )
    expect(screen.getByTestId('probe-domain')).toHaveTextContent('backend')
    expect(screen.getByTestId('probe-concept')).toHaveTextContent('net-internet')

    rerender(
      <BackOfficeStudioProvider initialDomainSlug="frontend" initialConceptSlug="fe-dom-events">
        <StudioProbe onNav={onNav} />
      </BackOfficeStudioProvider>,
    )
    expect(screen.getByTestId('probe-domain')).toHaveTextContent('frontend')
    expect(screen.getByTestId('probe-concept')).toHaveTextContent('fe-dom-events')

    fireEvent.click(screen.getByText('dirty'))
    fireEvent.click(screen.getByText('nested-nav'))
    expect(screen.getByTestId('probe-open')).toHaveTextContent('true')
    fireEvent.click(screen.getByText('confirm'))
    expect(screen.getByTestId('probe-open')).toHaveTextContent('false')
    expect(onNav).toHaveBeenCalledTimes(1)
  })

  it('BackOffice polish: click InfoTooltip, smart slug preview, and password visibility toggle', () => {
    render(
      <InfoTooltip
        mode="click"
        icon="info"
        label="Xem ghi chú"
        title="Quy trình 4 bước"
        text="Nội dung chỉ hiện khi bấm."
        testId="demo-info-tip"
      />,
    )
    const btn = screen.getByTestId('demo-info-tip')
    expect(screen.queryByTestId('demo-info-tip-panel')).toBeNull()
    fireEvent.click(btn)
    expect(screen.getByTestId('demo-info-tip-panel')).toHaveTextContent('Nội dung chỉ hiện khi bấm.')
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('demo-info-tip-panel')).toBeNull()
    expect(document.activeElement).toBe(btn)

    cleanup()
    render(<CreateDomainModal isOpen onClose={vi.fn()} onCreate={vi.fn().mockResolvedValue(undefined)} />)
    fireEvent.change(screen.getByLabelText(/Tên lĩnh vực/i), { target: { value: 'Bảo mật Cloud' } })
    expect(screen.getByTestId('create-domain-slug-preview')).toHaveTextContent('bao-mat-cloud')
    expect(document.getElementById('create-domain-slug')).toBeNull()
    fireEvent.click(screen.getByTestId('toggle-edit-domain-slug-btn'))
    expect(document.getElementById('create-domain-slug')).toHaveValue('bao-mat-cloud')

    cleanup()
    render(<AdminCreateStaffModal isOpen onClose={vi.fn()} onCreated={vi.fn().mockResolvedValue(undefined)} />)
    const pwdInput = screen.getByTestId('staff-password-input')
    expect(pwdInput).toHaveAttribute('type', 'password')
    fireEvent.click(screen.getByTestId('staff-toggle-password-btn'))
    expect(pwdInput).toHaveAttribute('type', 'text')
  })
})
