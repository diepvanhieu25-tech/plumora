import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ConceptDeprecateModal } from '../components/expert/ConceptDeprecateModal'
import { DiagramDslEditor } from '../components/expert/DiagramDslEditor'
import { GoalBlueprintEditor } from '../components/expert/GoalBlueprintEditor'
import { PlaybookMicroChecksEditor } from '../components/expert/PlaybookMicroChecksEditor'
import { ExpertCodeChallengesPage } from '../pages/expert/ExpertCodeChallengesPage'
import { ExpertDomainsPage } from '../pages/expert/ExpertDomainsPage'
import { ExpertQuestionsPage } from '../pages/expert/ExpertQuestionsPage'
import * as api from '../api'
import * as expertApi from '../api/expertApi'
import { clearBackofficeCache } from '../utils/backofficeCache'

vi.mock('../api', async () => {
  const actual = await vi.importActual<typeof import('../api')>('../api')
  return {
    ...actual,
    apiGetDomains: vi.fn(),
    apiExpertListDomains: vi.fn(),
    apiExpertGetDomainGraph: vi.fn(),
    apiExpertListQuestions: vi.fn(),
    apiExpertRubricDryRun: vi.fn(),
    apiExpertListCodeChallenges: vi.fn(),
    apiExpertGetDomainReadiness: vi.fn(),
    apiExpertListGoalBlueprints: vi.fn(),
    apiExpertGetDeleteImpact: vi.fn(),
    apiExpertDeprecateConcept: vi.fn(),
  }
})

vi.mock('../api/expertApi', async () => {
  const actual = await vi.importActual<typeof import('../api/expertApi')>('../api/expertApi')
  return {
    ...actual,
    apiExpertGetDomainGraph: vi.fn(),
    apiExpertGetDomainReadiness: vi.fn(),
    apiExpertListGoalBlueprints: vi.fn(),
    apiExpertGetDeleteImpact: vi.fn(),
    apiExpertDeprecateConcept: vi.fn(),
  }
})

afterEach(() => {
  clearBackofficeCache()
  cleanup()
  vi.clearAllMocks()
})

describe('Plumora v10.0 SLICE-2A Back-Office CMS Fixes', () => {
  it('useExpertDomainConcepts does not refetch graph on concept switch & ExpertQuestionsPage resets/hydrates across tiers + shows tier-aware dry-run threshold', async () => {
    vi.mocked(api.apiGetDomains).mockResolvedValue({
      domains: [
        {
          slug: 'backend',
          title: 'Backend Systems',
          description: 'BE',
          total_nodes: 2,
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
        },
      ],
    })
    const graphPayload = {
      domain_slug: 'backend',
      title: 'Backend Systems',
      description: 'BE',
      graph_version: 1,
      nodes: [
        {
          node_idx: 0,
          slug: 'net-internet',
          title: 'Internet Basics',
          tier: 1,
          is_shared: true,
          lifecycle_status: 'published',
          prerequisites: [],
          lesson_markdown: '## Internet',
          question_counts_by_tier: {},
          has_code_challenge: true,
        },
        {
          node_idx: 1,
          slug: 'http-protocol',
          title: 'HTTP Protocol',
          tier: 1,
          is_shared: true,
          lifecycle_status: 'published',
          prerequisites: ['net-internet'],
          lesson_markdown: '## HTTP',
          question_counts_by_tier: {},
          has_code_challenge: true,
        },
      ],
      edges: [{ concept_slug: 'http-protocol', prereq_slug: 'net-internet' }],
    }
    vi.mocked(api.apiExpertGetDomainGraph).mockResolvedValue(graphPayload)
    vi.mocked(api.apiExpertListQuestions).mockResolvedValue({
      concept_slug: 'net-internet',
      questions: [
        {
          id: 'q-tier3',
          concept_slug: 'net-internet',
          depth_tier: 3,
          task_type: 'troubleshooting',
          prompt: 'Câu hỏi Tầng 3 về DNS timeout',
          options: null,
          correct_option_key: null,
          rubric: {
            criteria: [
              { name: 'Chẩn đoán DNS', weight: 1, required_keywords: ['dns', 'ttl'], socratic_hint: 'Kiểm tra TTL' },
            ],
            reference_explanation: 'DNS lookup TTL hết hạn.',
          },
          is_active: true,
          is_placement_eligible: false,
          version: 1,
        },
      ],
    })
    vi.mocked(api.apiExpertRubricDryRun).mockResolvedValue({
      rubric_score: 0.65,
      passed: false,
      grader_source: 'deterministic_rubric',
      tutor_summary: 'Khớp cơ bản',
      criteria_results: [],
    })

    render(<ExpertQuestionsPage />)

    // Duplicate tier dropdown was removed
    expect(screen.queryByLabelText('Tầng sâu (1–5)')).toBeNull()

    await waitFor(() => {
      expect(screen.getByDisplayValue('Câu hỏi Tầng 3 về DNS timeout')).toBeTruthy()
    })

    // Switching concept does NOT refetch domain graph (1 initial call only)
    const callsBeforeConceptSwitch = vi.mocked(api.apiExpertGetDomainGraph).mock.calls.length
    fireEvent.change(screen.getByLabelText('Khái niệm mục tiêu'), { target: { value: 'http-protocol' } })
    await waitFor(() => {
      expect(vi.mocked(api.apiExpertListQuestions)).toHaveBeenCalledWith('http-protocol')
    })
    expect(vi.mocked(api.apiExpertGetDomainGraph).mock.calls.length).toBe(callsBeforeConceptSwitch)

    // Switch back and test T3 -> T4 (empty tier resets prompt & respects server 75% threshold on dry-run)
    fireEvent.click(screen.getByTestId('scr16-tier-btn-4'))
    await waitFor(() => {
      expect(
        (screen.getByLabelText('Nội dung câu hỏi / Tình huống kỹ thuật') as HTMLTextAreaElement)
          .value,
      ).toBe('')
    })
    // Run rubric dry-run on T4 -> 65% with server passed: false renders CHƯA ĐẠT (< 75%)
    const sampleBox = screen.getByPlaceholderText(/Nhập thử câu trả lời mẫu của học viên/i)
    fireEvent.change(sampleBox, { target: { value: 'dns ttl' } })
    const kwInputs = screen.getAllByPlaceholderText(/Từ khóa bắt buộc/i)
    fireEvent.change(kwInputs[0], { target: { value: 'dns, ttl' } })
    fireEvent.change(kwInputs[1], { target: { value: 'tradeoff' } })
    fireEvent.click(screen.getByText('Chạy thử Bộ chấm'))
    await waitFor(() => {
      const resultBox = screen.getByTestId('live-rubric-dry-run-result')
      expect(resultBox.textContent).toContain('65%')
      expect(resultBox.textContent).toContain('CHƯA ĐẠT (< 75%)')
    })
  })

  it('ConceptDeprecateModal enforces deprecate + edge rewire for published nodes & ExpertDomainsPage offers Undo for draft deletion', async () => {
    vi.mocked(expertApi.apiExpertGetDeleteImpact).mockResolvedValue({
      domain_slug: 'backend',
      concept_slug: 'sql-joins',
      title: 'SQL Joins',
      lifecycle_status: 'published',
      dependent_child_slugs: ['api-pagination'],
      referencing_blueprint_slugs: ['backend-api'],
      active_learner_count: 14,
      requires_deprecate_rewire: true,
    })
    vi.mocked(expertApi.apiExpertDeprecateConcept).mockResolvedValue({
      domain_slug: 'backend',
      concept_slug: 'sql-joins',
      lifecycle_status: 'archived',
      graph_version: 5,
      rewired_children: { 'api-pagination': ['db-relational'] },
      published_event_id: 'evt-1',
    })

    const onDeprecated = vi.fn()
    const onDeleteDraftConfirm = vi.fn()
    render(
      <ConceptDeprecateModal
        isOpen
        domainSlug="backend"
        conceptSlug="sql-joins"
        isPersistedOnServer
        allNodes={[
          { slug: 'db-relational', title: 'Relational DB', tier: 1, lifecycle_status: 'published', prerequisites: [] },
          { slug: 'sql-joins', title: 'SQL Joins', tier: 2, lifecycle_status: 'published', prerequisites: ['db-relational'] },
          { slug: 'api-pagination', title: 'Pagination', tier: 3, lifecycle_status: 'published', prerequisites: ['sql-joins'] },
        ]}
        onClose={vi.fn()}
        onDeleteDraftConfirm={onDeleteDraftConfirm}
        onDeprecated={onDeprecated}
      />,
    )

    await waitFor(() => {
      expect(screen.getByTestId('confirm-deprecate-concept-btn')).toBeTruthy()
    })
    expect(screen.queryByTestId('confirm-delete-draft-concept-btn')).toBeNull()

    fireEvent.click(screen.getByTestId('confirm-deprecate-concept-btn'))
    await waitFor(() => {
      expect(expertApi.apiExpertDeprecateConcept).toHaveBeenCalledWith(
        'backend',
        'sql-joins',
        expect.objectContaining({
          rewire_edges: { 'api-pagination': ['db-relational'] },
        }),
      )
      expect(onDeprecated).toHaveBeenCalled()
    })

    // Draft deletion Undo flow inside ExpertDomainsPage
    cleanup()
    vi.mocked(api.apiExpertListDomains).mockResolvedValue({
      domains: [
        {
          slug: 'backend',
          title: 'Backend',
          description: 'BE',
          is_published: false,
          lifecycle_status: 'draft',
          graph_version: 2,
          content_version: 1,
          node_count: 1,
        },
      ],
    })
    vi.mocked(api.apiGetDomains).mockResolvedValue({
      domains: [
        {
          slug: 'backend',
          title: 'Backend',
          description: 'BE',
          total_nodes: 1,
          shared_nodes_count: 0,
          graph_version: 2,
          user_summary: {
            surface_count: 0,
            applied_count: 0,
            deep_count: 0,
            mastery_count: 0,
            needs_review_count: 0,
            placement_completed: true,
          },
        },
      ],
    })
    vi.mocked(api.apiExpertGetDomainGraph).mockResolvedValue({
      domain_slug: 'backend',
      title: 'Backend',
      description: 'BE',
      graph_version: 2,
      nodes: [
        {
          node_idx: 0,
          slug: 'draft-node-x',
          title: 'Draft X',
          tier: 1,
          is_shared: false,
          lifecycle_status: 'draft',
          prerequisites: [],
          lesson_markdown: '## Draft X',
          question_counts_by_tier: {},
          has_code_challenge: false,
        },
      ],
      edges: [],
    })
    vi.mocked(expertApi.apiExpertGetDomainGraph).mockResolvedValue({
      domain_slug: 'backend',
      title: 'Backend',
      description: 'BE',
      graph_version: 2,
      nodes: [
        {
          node_idx: 0,
          slug: 'draft-node-x',
          title: 'Draft X',
          tier: 1,
          is_shared: false,
          lifecycle_status: 'draft',
          prerequisites: [],
          lesson_markdown: '## Draft X',
          question_counts_by_tier: {},
          has_code_challenge: false,
        },
      ],
      edges: [],
    })
    vi.mocked(expertApi.apiExpertGetDomainReadiness).mockResolvedValue({
      domain_slug: 'backend',
      title: 'Backend',
      lifecycle_status: 'draft',
      is_published: false,
      graph_version: 2,
      content_version: 1,
      total_active_nodes: 1,
      ready_nodes_count: 0,
      readiness_pct: 0,
      dag_valid: true,
      dag_error: null,
      unreachable_nodes: [],
      can_publish: false,
      missing_items: [],
      matrix: [],
    })
    vi.mocked(expertApi.apiExpertGetDeleteImpact).mockResolvedValue({
      domain_slug: 'backend',
      concept_slug: 'draft-node-x',
      title: 'Draft X',
      lifecycle_status: 'draft',
      dependent_child_slugs: [],
      referencing_blueprint_slugs: [],
      active_learner_count: 0,
      requires_deprecate_rewire: false,
    })

    render(<ExpertDomainsPage onNavigate={vi.fn()} />)
    await waitFor(() => {
      expect(screen.getByLabelText('Xóa Node')).toBeTruthy()
    })
    fireEvent.click(screen.getByLabelText('Xóa Node'))
    await waitFor(() => {
      expect(screen.getByTestId('confirm-delete-draft-concept-btn')).toBeTruthy()
    })
    fireEvent.click(screen.getByTestId('confirm-delete-draft-concept-btn'))
    await waitFor(() => {
      expect(screen.getByTestId('draft-delete-undo-bar')).toBeTruthy()
    })
    fireEvent.click(screen.getByTestId('draft-delete-undo-btn'))
    await waitFor(() => {
      expect(screen.queryByTestId('draft-delete-undo-bar')).toBeNull()
      expect(screen.getByDisplayValue('Draft X')).toBeTruthy()
    })
  })

  it('ExpertCodeChallengesPage hides sandbox controls for pr_review unless fallback enabled, uses textarea prompt, and renders single footer', async () => {
    vi.mocked(api.apiGetDomains).mockResolvedValue({
      domains: [
        {
          slug: 'backend',
          title: 'Backend',
          description: 'BE',
          total_nodes: 1,
          shared_nodes_count: 0,
          graph_version: 1,
          user_summary: {
            surface_count: 0,
            applied_count: 0,
            deep_count: 0,
            mastery_count: 0,
            needs_review_count: 0,
            placement_completed: true,
          },
        },
      ],
    })
    vi.mocked(api.apiExpertGetDomainGraph).mockResolvedValue({
      domain_slug: 'backend',
      title: 'Backend',
      description: 'BE',
      graph_version: 1,
      nodes: [
        {
          node_idx: 0,
          slug: 'net-internet',
          title: 'Internet',
          tier: 1,
          is_shared: true,
          lifecycle_status: 'published',
          prerequisites: [],
          lesson_markdown: '## Internet',
          question_counts_by_tier: {},
          has_code_challenge: true,
        },
      ],
      edges: [],
    })
    vi.mocked(api.apiExpertListCodeChallenges).mockResolvedValue({
      concept_slug: 'net-internet',
      challenges: [],
    })

    render(<ExpertCodeChallengesPage />)
    await waitFor(() => {
      expect(screen.getByTestId('expert-lab-type-select')).toBeTruthy()
    })

    // Prompt field is now a multi-line textarea
    const promptEl = screen.getByLabelText('Đề bài & Yêu cầu nghiệm thu')
    expect(promptEl.tagName.toLowerCase()).toBe('textarea')

    // 3 canonical lab types in dropdown
    const labOptions = Array.from(
      (screen.getByTestId('expert-lab-type-select') as HTMLSelectElement).options,
    ).map((o) => o.value)
    expect(labOptions).toEqual(['code_fix', 'pr_review', 'incident_triage'])

    // Switch to pr_review -> hides Language / Timeout / RAM
    fireEvent.change(screen.getByTestId('expert-lab-type-select'), {
      target: { value: 'pr_review' },
    })
    expect(screen.queryByLabelText('Ngôn ngữ thực thi')).toBeNull()
    expect(screen.queryByLabelText('Timeout (200–3000ms)')).toBeNull()
    expect(screen.queryByLabelText('RAM (32–128MB)')).toBeNull()
    expect(screen.getAllByTestId('review-lab-publish-btn')).toHaveLength(1)

    // Enable sandbox fallback -> reveals Language/Timeout/RAM and hides duplicate review footer
    fireEvent.click(screen.getByTestId('expert-allow-sandbox-fallback-checkbox'))
    expect(screen.getByLabelText('Ngôn ngữ thực thi')).toBeTruthy()
    expect(screen.queryByTestId('review-lab-publish-btn')).toBeNull()
    expect(screen.getByTestId('dry-run-sandbox-btn')).toBeTruthy()
  })

  it('GoalBlueprintEditor displays SE Toàn diện label, PlaybookMicroChecksEditor & DiagramDslVisualForm edit structured fields', async () => {
    render(
      <GoalBlueprintEditor
        blueprints={[
          {
            slug: 'fresher-se-core',
            title: 'Lộ trình Kỹ sư Phần mềm Toàn diện (SE Adaptive)',
            description: 'Adaptive 5 clusters',
            target_role: 'Fullstack Software Engineer',
            primary_domain_slug: 'backend',
            path_mode: 'se_adaptive',
            goal_nodes: ['http-protocol', 'docker-containers'],
            goal_subgraph_slugs: ['net-internet', 'http-protocol', 'docker-containers'],
            goal_subgraph_count: 3,
            default_weekly_minutes: 300,
            is_published: true,
            created_at: '2026-12-01T00:00:00Z',
          },
        ]}
        availableConcepts={[{ slug: 'http-protocol', title: 'HTTP Protocol' }]}
        currentDomainSlug="backend"
        onSaveBlueprint={vi.fn()}
      />,
    )
    expect(screen.getByText(/\[SE Toàn diện · 5 cụm \(Adaptive\)\]/)).toBeTruthy()
    expect(within(screen.getByTestId('blueprint-item-fresher-se-core')).queryByText(/\[backend\]/)).toBeNull()
    expect(screen.getByTestId('blueprint-subgraph-fresher-se-core')).toBeTruthy()

    // PlaybookMicroChecksEditor adds and edits micro check
    const onChecks = vi.fn()
    render(<PlaybookMicroChecksEditor microChecks={[]} onChangeMicroChecks={onChecks} />)
    fireEvent.click(screen.getByTestId('add-micro-check-btn'))
    expect(onChecks).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          correct_key: 'A',
          options: { A: '', B: '', C: '', D: '' },
        }),
      ]),
    )

    // DiagramDslVisualForm switches seamlessly in DiagramDslEditor
    render(
      <DiagramDslEditor
        conceptSlug="http-protocol"
        initialDsl={{
          title: 'HTTP Lifecycle',
          nodes: [{ id: 'client', label: 'Browser', role: 'client' }],
          edges: [],
          steps: [],
        }}
        onSaveDiagram={vi.fn()}
      />,
    )
    fireEvent.click(screen.getByTestId('diagram-mode-visual-btn'))
    expect(screen.getByTestId('diagram-dsl-visual-form')).toBeTruthy()
    const titleInput = screen.getByLabelText('Tiêu đề Sơ đồ Động') as HTMLInputElement
    fireEvent.change(titleInput, { target: { value: 'HTTP/2 Multiplexing' } })
    fireEvent.click(screen.getByTestId('diagram-mode-raw-btn'))
    const rawTextarea = screen.getByLabelText('JSON Sơ đồ Kiến trúc Động') as HTMLTextAreaElement
    expect(rawTextarea.value).toContain('HTTP/2 Multiplexing')
  })
})
