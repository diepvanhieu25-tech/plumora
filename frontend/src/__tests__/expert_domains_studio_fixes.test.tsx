import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ConceptAuthoringStepper } from '../components/expert/ConceptAuthoringStepper'
import { DiagramDslEditor } from '../components/expert/DiagramDslEditor'
import { GoalBlueprintEditor } from '../components/expert/GoalBlueprintEditor'
import { BackOfficeAlertCenter } from '../components/ui/BackOfficeAlertCenter'
import { mapGraphItemsToEditable, useDagTopologyEditor } from '../hooks/useDagTopologyEditor'
import { ExpertDomainsPage } from '../pages/expert/ExpertDomainsPage'
import { BackOfficeStudioProvider } from '../shells/BackOfficeStudioContext'
import { clearBackofficeCache } from '../utils/backofficeCache'
import * as api from '../api'
import * as expertApi from '../api/expertApi'

vi.mock('../api', async () => {
  const actual = await vi.importActual<typeof import('../api')>('../api')
  return {
    ...actual,
    apiGetDomains: vi.fn(),
    apiExpertGetDomainGraph: vi.fn(),
    apiExpertUpdateGraph: vi.fn(),
    apiExpertCopilotDraftConcept: vi.fn(),
    apiExpertGetDomainReadiness: vi.fn(),
    apiExpertListDomains: vi.fn(),
    apiExpertListGoalBlueprints: vi.fn(),
    apiExpertPatchPlaybook: vi.fn(),
    apiExpertPatchDiagram: vi.fn(),
  }
})

vi.mock('../api/expertApi', async () => {
  const actual = await vi.importActual<typeof import('../api/expertApi')>('../api/expertApi')
  return {
    ...actual,
    apiExpertCopilotDraftConcept: vi.fn(),
    apiExpertGetDomainReadiness: vi.fn(),
    apiExpertListDomains: vi.fn(),
    apiExpertListGoalBlueprints: vi.fn(),
    apiExpertPatchPlaybook: vi.fn(),
    apiExpertPatchDiagram: vi.fn(),
  }
})

afterEach(() => {
  clearBackofficeCache()
  cleanup()
  vi.clearAllMocks()
})

function HookHarness() {
  const ed = useDagTopologyEditor()
  return (
    <div>
      <span data-testid="dirty-flag">{String(ed.isDirty)}</span>
      <span data-testid="server-slugs">{Array.from(ed.serverSlugs).join(',')}</span>
      <span data-testid="dsl-title">
        {String((ed.selectedNode?.diagram_dsl_json as { title?: string } | null)?.title ?? 'none')}
      </span>
      <button
        type="button"
        onClick={() =>
          ed.loadFromServer([
            {
              node_idx: 0,
              slug: 'net-internet',
              title: 'Internet',
              tier: 1,
              is_shared: true,
              prerequisites: [],
              lesson_markdown: '## Test Playbook Markdown',
              diagram_dsl_json: { title: 'Real DNS Flow', nodes: [{ id: 'a', label: 'A' }], edges: [], steps: [] },
              question_counts_by_tier: {},
              has_code_challenge: true,
            },
          ])
        }
      >
        load
      </button>
      <button
        type="button"
        onClick={() => ed.updateNode('net-internet', { lesson_markdown: '## Updated' })}
      >
        dirty
      </button>
      <button
        type="button"
        onClick={() => ed.syncNodeSnapshot('net-internet', { lesson_markdown: '## Updated' })}
      >
        sync
      </button>
    </div>
  )
}

describe('Expert Domains Studio v6.3 Fixes', () => {
  beforeEach(() => {
    vi.mocked(api.apiGetDomains).mockResolvedValue({
      domains: [
        {
          slug: 'draft_empty',
          title: 'Draft Empty Domain',
          description: 'Empty test domain',
          total_nodes: 0,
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
    vi.mocked(api.apiExpertGetDomainGraph).mockResolvedValue({
      domain_slug: 'draft_empty',
      title: 'Draft Empty Domain',
      description: 'Empty test domain',
      graph_version: 1,
      nodes: [],
      edges: [],
    })
  })

  it('preserves diagram_dsl_json and clears isDirty on syncNodeSnapshot', () => {
    render(<HookHarness />)
    fireEvent.click(screen.getByText('load'))
    expect(screen.getByTestId('dsl-title').textContent).toBe('Real DNS Flow')
    expect(screen.getByTestId('server-slugs').textContent).toBe('net-internet')

    fireEvent.click(screen.getByText('dirty'))
    expect(screen.getByTestId('dirty-flag').textContent).toBe('true')

    fireEvent.click(screen.getByText('sync'))
    expect(screen.getByTestId('dirty-flag').textContent).toBe('false')

    const mapped = mapGraphItemsToEditable([
      {
        node_idx: 0,
        slug: 'c1',
        title: 'C1',
        tier: 1,
        is_shared: false,
        prerequisites: [],
        lesson_markdown: '## Playbook',
        diagram_dsl_json: { title: 'Keep Me', nodes: [], edges: [], steps: [] },
        question_counts_by_tier: {},
        has_code_challenge: false,
      },
    ])
    expect(mapped[0].diagram_dsl_json).toEqual({ title: 'Keep Me', nodes: [], edges: [], steps: [] })
  })

  it('renders saved initialDsl and live ArchitectureMotionPlayer preview inside DiagramDslEditor', () => {
    const realDsl = {
      title: 'Vòng đời DNS -> TLS -> HTTP',
      nodes: [
        { id: 'client', label: 'Browser', role: 'client' },
        { id: 'dns', label: 'DNS Resolver', role: 'infra' },
      ],
      edges: [{ from: 'client', to: 'dns', label: '1. Lookup' }],
      steps: [{ step: 1, active_nodes: ['client', 'dns'], caption: 'Phân giải tên miền' }],
      failure_scenario: {
        trigger_label: 'Timeout DNS',
        failed_node: 'dns',
        impact: 'Treo kết nối',
        mitigation: 'Dùng preconnect',
      },
      micro_checks: [],
    }
    render(
      <DiagramDslEditor
        conceptSlug="net-internet"
        initialDsl={realDsl}
        onSaveDiagram={vi.fn().mockResolvedValue(undefined)}
      />,
    )

    const preview = screen.getByTestId('diagram-dsl-live-preview')
    expect(preview).toBeInTheDocument()
    expect(within(preview).getByText(/Phân giải tên miền/)).toBeInTheDocument()
    expect(screen.getByDisplayValue('Vòng đời DNS -> TLS -> HTTP')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('diagram-mode-raw-btn'))
    const textarea = screen.getByLabelText(/JSON Sơ đồ Kiến trúc Động/i) as HTMLTextAreaElement
    expect(textarea.value).toContain('Vòng đời DNS -> TLS -> HTTP')
    expect(textarea.value).not.toContain('Core Service')
  })

  it('GoalBlueprintEditor preserves primary_domain_slug, filters cross-domain concepts, and surfaces save errors', async () => {
    const onSave = vi.fn().mockRejectedValue(new Error('HTTP 409: Blueprint already exists'))
    render(
      <GoalBlueprintEditor
        blueprints={[
          {
            slug: 'fe-arch',
            title: 'Frontend Architecture',
            description: 'FE path',
            target_role: 'Frontend Engineer',
            primary_domain_slug: 'frontend',
            goal_nodes: ['fe-dom-events'],
            goal_subgraph_slugs: ['fe-dom-events'],
            goal_subgraph_count: 1,
            default_weekly_minutes: 180,
            is_published: true,
            created_at: '2026-12-01T00:00:00Z',
          },
        ]}
        availableConcepts={[{ slug: 'net-internet', title: 'Internet Backend' }]}
        allDomains={[
          { slug: 'backend', title: 'Backend' },
          { slug: 'frontend', title: 'Frontend' },
        ]}
        allConcepts={[
          { slug: 'net-internet', title: 'Internet Backend', domainSlug: 'backend' },
          { slug: 'fe-dom-events', title: 'DOM & Events', domainSlug: 'frontend' },
        ]}
        currentDomainSlug="backend"
        onSaveBlueprint={onSave}
      />,
    )

    // Cross-domain concept visible immediately
    expect(screen.getByText('DOM & Events')).toBeInTheDocument()

    // Select frontend blueprint while staying in backend domain -> preserves primary_domain_slug = 'frontend'
    fireEvent.click(screen.getByTestId('blueprint-item-fe-arch'))
    fireEvent.click(screen.getByTestId('save-blueprint-btn'))

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({
          slug: 'fe-arch',
          primary_domain_slug: 'frontend',
        }),
        true,
      )
      expect(screen.getByTestId('blueprint-form-error')).toHaveTextContent(
        'HTTP 409: Blueprint already exists',
      )
    })
  })

  it('ExpertDomainsPage splits into 3 SubTabBar tabs and lets AI Copilot create a node on an empty domain', async () => {
    const apiMod = await import('../api')
    vi.mocked(apiMod.apiExpertCopilotDraftConcept).mockResolvedValue({
      source: 'deterministic_fallback',
      status: 'fallback',
      model_name: 'deterministic',
      latency_ms: 12,
      requires_expert_review: true,
      draft: {
        concept_slug: 'idempotency-keys',
        title: 'Idempotency Keys',
        sdlc_cluster: 'draft_empty',
        tier: 2,
        lifecycle_status: 'draft',
        lesson_markdown: '## 1. Bản chất kỹ thuật của Idempotency Keys\nNội dung chi tiết...',
        diagram_dsl_json: {
          title: 'Flow',
          nodes: [{ id: 'client', label: 'Client' }],
          edges: [],
          steps: [],
        },
        questions: [],
        engineering_lab: {},
      },
    })
    vi.mocked(apiMod.apiExpertListDomains).mockResolvedValue({
      domains: [
        {
          slug: 'backend',
          title: 'Backend',
          description: 'Backend',
          is_published: false,
          lifecycle_status: 'draft',
          graph_version: 1,
          content_version: 1,
          node_count: 0,
        },
      ],
    })
    vi.mocked(apiMod.apiExpertUpdateGraph).mockResolvedValue({
      domain_slug: 'backend',
      graph_version: 2,
      dag_valid: true,
      total_nodes: 1,
      shared_nodes_count: 0,
      published_event_id: 'evt-1',
    })

    render(<ExpertDomainsPage onNavigate={vi.fn()} />)

    await waitFor(() => {
      expect(screen.getByTestId('expert-subtab-graph')).toBeInTheDocument()
      expect(screen.getByTestId('expert-subtab-governance')).toBeInTheDocument()
      expect(screen.getByTestId('expert-subtab-blueprints')).toBeInTheDocument()
      expect(screen.queryByTestId('expert-subtab-diagram')).toBeNull()
    })

    // Open Copilot drawer on empty domain & create draft node (Playbook + DSL only -> stays Draft)
    fireEvent.click(screen.getByTestId('expert-open-copilot-btn'))
    fireEvent.change(screen.getByPlaceholderText(/Idempotency Keys/i), {
      target: { value: 'Idempotency Keys' },
    })
    fireEvent.click(screen.getByTestId('copilot-generate-btn'))

    await waitFor(() => {
      expect(screen.getByTestId('copilot-apply-create-btn')).toBeInTheDocument()
    })
    fireEvent.click(screen.getByTestId('copilot-pillar-applyQuestions'))
    fireEvent.click(screen.getByTestId('copilot-pillar-applyLab'))

    // Mock updated graph after create_node server persistence
    vi.mocked(apiMod.apiExpertGetDomainGraph).mockResolvedValue({
      domain_slug: 'backend',
      title: 'Backend',
      description: 'Backend',
      graph_version: 2,
      nodes: [
        {
          node_idx: 0,
          slug: 'idempotency-keys',
          title: 'Idempotency Keys',
          tier: 2,
          is_shared: false,
          lifecycle_status: 'draft',
          prerequisites: [],
          lesson_markdown: '## 1. Bản chất kỹ thuật của Idempotency Keys',
          diagram_dsl_json: { title: 'Flow', nodes: [{ id: 'client', label: 'Client' }], edges: [], steps: [] },
          question_counts_by_tier: {},
          has_code_challenge: false,
        },
      ],
      edges: [],
    })
    fireEvent.click(screen.getByTestId('copilot-apply-create-btn'))

    await waitFor(() => {
      expect(screen.getByTestId('cms-studio-concept-select')).toHaveValue('idempotency-keys')
      expect(screen.getAllByText('idempotency-keys').length).toBeGreaterThanOrEqual(1)
    })
    expect(screen.getByTestId('publish-concept-btn')).toBeDisabled()
    expect(screen.getByTestId('concept-lifecycle-badge')).toHaveTextContent(/Nháp/i)
    fireEvent.click(screen.getByTestId('expert-subtab-questions'))
    await waitFor(() => {
      expect(screen.getByTestId('scr16-expert-questions')).toBeInTheDocument()
    })
  })

  it('ConceptAuthoringStepper enforces all 5 pillars before enabling publish', () => {
    const partialRow = {
      concept_slug: 'design_pattern',
      title: 'Design Pattern',
      tier: 3,
      lifecycle_status: 'draft',
      has_playbook: true,
      has_diagram_dsl: true,
      question_tiers_count: 2,
      has_questions: false,
      has_rubrics: false,
      has_engineering_lab: false,
      is_ready: false,
      missing: ['Câu hỏi 5 tầng (2/5 tầng)'],
    }
    const baseNode = {
      slug: 'design_pattern',
      title: 'Design Pattern',
      tier: 3,
      lifecycle_status: 'draft',
    }
    const { rerender } = render(
      <ConceptAuthoringStepper
        domainTitle="Backend"
        activeSubTab="playbook"
        selectedNode={baseNode}
        nodes={[baseNode]}
        isPersistedOnServer
        readinessRow={partialRow}
        onSelectStep={vi.fn()}
        onSelectConcept={vi.fn()}
        onPublishConcept={vi.fn()}
        onUnpublishConcept={vi.fn()}
      />,
    )
    expect(screen.getByTestId('publish-concept-btn')).toBeDisabled()

    rerender(
      <ConceptAuthoringStepper
        domainTitle="Backend"
        activeSubTab="playbook"
        selectedNode={baseNode}
        nodes={[baseNode]}
        isPersistedOnServer
        readinessRow={{
          ...partialRow,
          question_tiers_count: 5,
          has_questions: true,
          has_rubrics: true,
          has_engineering_lab: true,
          is_ready: true,
          missing: [],
        }}
        onSelectStep={vi.fn()}
        onSelectConcept={vi.fn()}
        onPublishConcept={vi.fn()}
        onUnpublishConcept={vi.fn()}
      />,
    )
    expect(screen.getByTestId('publish-concept-btn')).not.toBeDisabled()
  })

  it('selecting a draft concept inside BackOfficeStudioProvider stays stable without ping-pong flicker or manual refresh buttons', async () => {
    vi.mocked(expertApi.apiExpertListDomains).mockResolvedValue({
      domains: [
        {
          slug: 'backend',
          title: 'Backend',
          description: 'Backend KG',
          is_published: true,
          lifecycle_status: 'published',
          graph_version: 1,
          content_version: 1,
          node_count: 2,
        },
      ],
    })
    vi.mocked(api.apiExpertGetDomainGraph).mockResolvedValue({
      domain_slug: 'backend',
      title: 'Backend',
      description: 'Backend KG',
      graph_version: 1,
      nodes: [
        {
          node_idx: 0,
          slug: 'net-internet',
          title: 'Internet Co Ban',
          tier: 1,
          is_shared: true,
          lifecycle_status: 'published',
          prerequisites: [],
          lesson_markdown: '## Net Playbook Content',
          diagram_dsl_json: null,
          question_counts_by_tier: { '1': 1, '2': 1, '3': 1, '4': 1, '5': 1 },
          has_code_challenge: true,
        },
        {
          node_idx: 1,
          slug: 'design_pattern',
          title: 'Design Pattern Nhap',
          tier: 2,
          is_shared: false,
          lifecycle_status: 'draft',
          prerequisites: [],
          lesson_markdown: '## Draft',
          diagram_dsl_json: null,
          question_counts_by_tier: {},
          has_code_challenge: false,
        },
      ],
      edges: [],
    })
    vi.mocked(api.apiExpertGetDomainReadiness).mockResolvedValue({
      domain_slug: 'backend',
      title: 'Backend',
      lifecycle_status: 'published',
      is_published: true,
      graph_version: 1,
      content_version: 1,
      total_active_nodes: 2,
      ready_nodes_count: 1,
      readiness_pct: 50,
      dag_valid: true,
      dag_error: null,
      unreachable_nodes: [],
      can_publish: false,
      missing_items: ['design_pattern'],
      matrix: [],
    })

    render(
      <BackOfficeStudioProvider initialDomainSlug="backend" initialConceptSlug="net-internet">
        <ExpertDomainsPage onNavigate={vi.fn()} onNotify={vi.fn()} />
      </BackOfficeStudioProvider>,
    )

    const draftNodeBtn = await screen.findByText('Design Pattern Nhap')
    const graphCallsBeforeClick = vi.mocked(api.apiExpertGetDomainGraph).mock.calls.length
    fireEvent.click(draftNodeBtn)

    await waitFor(() => {
      expect(screen.getByTestId('concept-lifecycle-badge')).toHaveTextContent(/Nháp/i)
    })
    expect(screen.getByDisplayValue('Design Pattern Nhap')).toBeInTheDocument()
    expect(vi.mocked(api.apiExpertGetDomainGraph).mock.calls.length).toBe(graphCallsBeforeClick)
    expect(screen.queryByRole('button', { name: /Tải lại đồ thị/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Làm mới/i })).not.toBeInTheDocument()
  })

  it('BackOfficeAlertCenter uses automatic sync indicator instead of manual Quét lại button', () => {
    render(
      <BackOfficeAlertCenter
        notifications={[]}
        scanning={false}
        lastScannedAt="04:00"
        badgeCount={0}
        onNavigateNotification={vi.fn()}
        onMarkNotificationRead={vi.fn()}
        onOpenAllNotifications={vi.fn()}
      />,
    )
    fireEvent.click(screen.getByTestId('bo-alert-bell-btn'))
    expect(screen.getByText('Tự động đồng bộ')).toBeInTheDocument()
    expect(screen.queryByTestId('bo-alert-rescan-btn')).not.toBeInTheDocument()
  })

  it('Quick Save Playbook persists both Playbook markdown and Diagram Micro Checks', async () => {
    vi.mocked(api.apiExpertListDomains).mockResolvedValue({
      domains: [{
        slug: 'backend',
        title: 'Backend',
        description: 'API & DB',
        is_published: false,
        lifecycle_status: 'draft',
        graph_version: 2,
        content_version: 1,
        node_count: 1,
      }],
    })
    vi.mocked(api.apiGetDomains).mockResolvedValue({
      domains: [{ slug: 'backend', title: 'Backend', description: 'API & DB' }],
    } as never)
    vi.mocked(api.apiExpertGetDomainGraph).mockResolvedValue({
      domain_slug: 'backend',
      graph_version: 2,
      edges: [],
      nodes: [
        {
          slug: 'http-protocol',
          title: 'HTTP Protocol',
          tier: 2,
          is_shared: false,
          lifecycle_status: 'draft',
          lesson_markdown: '## HTTP Protocol\n\nNội dung chi tiết tối thiểu bốn mươi ký tự để lưu Playbook.',
          diagram_dsl_json: {
            title: 'HTTP Flow',
            nodes: [{ id: 'c', label: 'Client' }],
            edges: [],
            steps: [],
            micro_checks: [
              {
                id: 'mc-1',
                prompt: 'Method nào idempotent?',
                options: { A: 'GET', B: 'POST' },
                correct_answer: 'A',
                explanation: 'GET không thay đổi tài nguyên.',
              },
            ],
          },
          prerequisites: [],
          question_counts_by_tier: { '1': 1, '2': 1, '3': 1, '4': 1, '5': 1 },
          has_code_challenge: true,
        },
      ],
    } as never)
    vi.mocked(api.apiExpertGetDomainReadiness).mockResolvedValue({
      domain_slug: 'backend',
      ready_count: 1,
      total_count: 1,
      can_publish: false,
      missing_items: [],
      matrix: [],
    } as never)
    vi.mocked(api.apiExpertPatchPlaybook).mockResolvedValue({
      concept_slug: 'http-protocol',
      markdown_length: 70,
      updated_domains_count: 1,
    } as never)
    vi.mocked(api.apiExpertPatchDiagram).mockResolvedValue({
      concept_slug: 'http-protocol',
    } as never)

    render(<ExpertDomainsPage onNavigate={vi.fn()} onNotify={vi.fn()} />)
    const openStudioBtn = await screen.findByTestId('open-concept-studio-btn')
    fireEvent.click(openStudioBtn)
    const saveBtn = await screen.findByTestId('quick-save-playbook-btn')
    fireEvent.click(saveBtn)

    await waitFor(() => {
      expect(api.apiExpertPatchPlaybook).toHaveBeenCalledWith(
        'http-protocol',
        expect.stringContaining('HTTP Protocol'),
      )
      expect(api.apiExpertPatchDiagram).toHaveBeenCalledWith(
        'http-protocol',
        expect.objectContaining({
          micro_checks: expect.arrayContaining([
            expect.objectContaining({ id: 'mc-1' }),
          ]),
        }),
      )
    })
  })

  it('writes canonical prompt key when editing Playbook micro_checks so Readiness Gate accepts it', async () => {
    vi.mocked(api.apiExpertListDomains).mockResolvedValue({
      domains: [{ slug: 'backend', title: 'Backend', description: 'BE', concept_count: 1, is_published: false }],
    } as never)
    vi.mocked(api.apiExpertGetDomainGraph).mockResolvedValue({
      domain_slug: 'backend',
      graph_version: 1,
      nodes: [
        {
          slug: 'http-protocol',
          title: 'HTTP Protocol',
          tier: 1,
          lifecycle_status: 'draft',
          lesson_markdown: '## HTTP Protocol\n\nNội dung chi tiết tối thiểu bốn mươi ký tự để lưu Playbook.',
          diagram_dsl_json: {
            title: 'HTTP Flow',
            nodes: [{ id: 'c', label: 'Client' }, { id: 's', label: 'Server' }],
            edges: [{ from: 'c', to: 's', label: 'req' }],
            steps: [{ step: 1, title: 'Send', description: 'send', highlight_nodes: ['c', 's'] }],
            micro_checks: [],
          },
          prerequisites: [],
          question_counts_by_tier: { '1': 1, '2': 1, '3': 1, '4': 1, '5': 1 },
          has_code_challenge: true,
        },
      ],
    } as never)
    vi.mocked(api.apiExpertGetDomainReadiness).mockResolvedValue({
      domain_slug: 'backend',
      ready_count: 0,
      total_count: 1,
      can_publish: false,
      missing_items: [],
      matrix: [],
    } as never)
    vi.mocked(api.apiExpertPatchPlaybook).mockResolvedValue({
      concept_slug: 'http-protocol',
      markdown_length: 70,
      updated_domains_count: 1,
    } as never)
    vi.mocked(api.apiExpertPatchDiagram).mockResolvedValue({ concept_slug: 'http-protocol' } as never)

    render(<ExpertDomainsPage onNavigate={vi.fn()} onNotify={vi.fn()} />)
    fireEvent.click(await screen.findByTestId('open-concept-studio-btn'))
    fireEvent.click(await screen.findByTestId('add-micro-check-btn'))
    fireEvent.change(screen.getByLabelText('Nội dung câu kiểm nhanh 1'), {
      target: { value: 'Idempotency key giải quyết vấn đề gì?' },
    })
    fireEvent.change(screen.getByLabelText('Đáp án A câu 1'), { target: { value: 'Tránh xử lý lặp' } })
    fireEvent.change(screen.getByLabelText('Đáp án B câu 1'), { target: { value: 'Tăng latency' } })
    fireEvent.click(screen.getByTestId('quick-save-playbook-btn'))

    await waitFor(() => {
      expect(api.apiExpertPatchDiagram).toHaveBeenCalledWith(
        'http-protocol',
        expect.objectContaining({
          micro_checks: [
            expect.objectContaining({
              prompt: 'Idempotency key giải quyết vấn đề gì?',
              correct_key: 'A',
            }),
          ],
        }),
      )
      const sentChecks = vi.mocked(api.apiExpertPatchDiagram).mock.calls[0][1].micro_checks as Array<Record<string, unknown>>
      expect(sentChecks[0].question).toBeUndefined()
    })
  })
})
