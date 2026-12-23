import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as api from '../api'
import * as adminApi from '../api/adminApi'
import { clearBackofficeCache } from '../utils/backofficeCache'
import { AiAuthoringCopilotDrawer } from '../components/expert/AiAuthoringCopilotDrawer'
import { DiagramDslEditor } from '../components/expert/DiagramDslEditor'
import { GoalBlueprintEditor } from '../components/expert/GoalBlueprintEditor'
import { BackOfficeStudioProvider } from '../shells/BackOfficeStudioContext'
import { useBackOfficeStudio } from '../hooks/useBackOfficeStudio'
import { CohortAnalyticsPage } from '../pages/expert/CohortAnalyticsPage'
import { ExpertCodeChallengesPage } from '../pages/expert/ExpertCodeChallengesPage'
import { ExpertQuestionsPage } from '../pages/expert/ExpertQuestionsPage'
import { AdminUsersRbacPage } from '../pages/admin/AdminUsersRbacPage'
import { CreateConceptModal, CreateDomainModal } from '../components/expert/CmsCreateModals'
import { ConceptDeprecateModal } from '../components/expert/ConceptDeprecateModal'
import { ShadowTopologyCheckModal } from '../components/expert/ShadowTopologyCheckModal'
import {
  buildDraftNodeFromCopilot,
  persistCopilotDraftBundle,
  persistCopilotOverwriteBundle,
} from '../utils/copilotBundle'

function StudioDirtyProbe() {
  const studio = useBackOfficeStudio()
  return (
    <span data-testid="studio-dirty-probe">{studio.isDirty ? 'DIRTY' : 'CLEAN'}</span>
  )
}

function buildMockCopilotDraftResponse(slug = 'idempotency-keys') {
  return {
    source: 'deterministic_fallback',
    status: 'fallback',
    model_name: '',
    latency_ms: 42,
    requires_expert_review: true,
    fallback_reason: 'LLM key missing in test env',
    draft: {
      concept_slug: slug,
      title: 'Idempotency Keys',
      sdlc_cluster: 'backend',
      tier: 2,
      lifecycle_status: 'draft',
      lesson_markdown: '## Idempotency Keys\n\nContent markdown length >= 40 chars here.',
      diagram_dsl_json: {
        title: 'Luồng Idempotency',
        nodes: [
          { id: 'client', label: 'Client', role: 'client' },
          { id: 'api', label: 'API Gateway', role: 'service' },
        ],
        edges: [{ from: 'client', to: 'api', label: 'Request + Key' }],
        steps: [{ step: 1, active_nodes: ['client', 'api'], caption: 'Kiểm tra khóa' }],
        micro_checks: [
          {
            id: 'mc-1',
            prompt: 'Mục đích chính của Idempotency Key là gì?',
            options: { A: 'Giảm log', B: 'Chống xử lý trùng khi retry', C: 'Tăng RAM', D: 'Tắt TLS' },
            correct_key: 'B',
            explanation: 'Tránh side effect lặp.',
          },
        ],
      },
      questions: [
        {
          depth_tier: 1,
          task_type: 'mcq',
          prompt: 'Câu 1',
          options: { A: '1', B: '2', C: '3', D: '4' },
          correct_option_key: 'B',
          rubric: null,
        },
        {
          depth_tier: 3,
          task_type: 'troubleshooting',
          prompt: 'Câu 3 tự luận',
          options: null,
          correct_option_key: null,
          rubric: {
            criteria: [{ name: 'Tiêu chí A', weight: 1.0, required_keywords: ['retry'] }],
            reference_explanation: 'Giải thích chuẩn.',
          },
        },
      ],
      engineering_lab: {
        title: 'Lab Idempotency',
        language: 'python',
        lab_type: 'code_fix',
        prompt: 'Sửa hàm handle_request',
        buggy_starter_code: 'def handle_request(): return 1',
        solution_code: 'def handle_request(): return 2',
        test_cases: [{ name: 't1', call: 'handle_request()', expected: 2, is_hidden: false }],
      },
    },
  }
}

describe('Plumora v11.4 Pha 3 — CMS isDirty Guards, Confirmation Modals & Copilot 4-Tab Staging', () => {
  afterEach(() => {
    clearBackofficeCache()
    cleanup()
    vi.restoreAllMocks()
  })

  it('tracks isDirty in DiagramDslEditor & GoalBlueprintEditor and enforces 1200-min cap + Blueprint Delete confirm', async () => {
    const deleteSpy = vi.fn().mockResolvedValue(undefined)
    render(
      <BackOfficeStudioProvider initialDomainSlug="backend" initialConceptSlug="net-internet">
        <StudioDirtyProbe />
        <DiagramDslEditor
          conceptSlug="net-internet"
          initialDsl={{
            title: 'Test DSL',
            nodes: [{ id: 'a', label: 'Node A', role: 'client' }],
            edges: [],
            steps: [],
          }}
          onSaveDiagram={vi.fn().mockResolvedValue(undefined)}
        />
        <GoalBlueprintEditor
          blueprints={[
            {
              slug: 'qa-bp',
              title: 'QA Blueprint',
              description: 'Desc',
              target_role: 'Backend',
              primary_domain_slug: 'backend',
              path_mode: 'focused_domain',
              goal_nodes: ['net-internet'],
              goal_subgraph_slugs: ['net-internet'],
              goal_subgraph_count: 1,
              default_weekly_minutes: 180,
              is_published: false,
              created_at: '2026-12-01T00:00:00Z',
            },
          ]}
          availableConcepts={[{ slug: 'net-internet', title: 'Internet' }]}
          currentDomainSlug="backend"
          onSaveBlueprint={vi.fn().mockResolvedValue(undefined)}
          onDeleteBlueprint={deleteSpy}
        />
      </BackOfficeStudioProvider>,
    )

    expect(screen.getByTestId('studio-dirty-probe')).toHaveTextContent('CLEAN')

    fireEvent.click(screen.getByTestId('diagram-mode-raw-btn'))
    const dslArea = screen.getByLabelText('JSON Sơ đồ Kiến trúc Động') as HTMLTextAreaElement
    fireEvent.change(dslArea, { target: { value: dslArea.value.replace('Node A', 'Node B') } })
    expect(screen.getByTestId('studio-dirty-probe')).toHaveTextContent('DIRTY')

    // GoalBlueprintEditor delete requires SafetyConfirmModal confirmation
    fireEvent.click(screen.getByTestId('blueprint-item-qa-bp'))
    expect(screen.getByText(/Phút học \/ tuần/i).querySelector('input')?.getAttribute('max')).toBe('1200')
    fireEvent.click(screen.getByTestId('delete-blueprint-btn'))
    expect(screen.getByText(/Xóa khuôn mẫu mục tiêu 'qa-bp'/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận xóa Blueprint' }))
    await waitFor(() => expect(deleteSpy).toHaveBeenCalledWith('qa-bp'))
  })

  it('tracks isDirty & rejects blank title/prompt/reference_explanation in Questions & Labs', async () => {
    const domainsSpy = vi.spyOn(api, 'apiExpertListDomains').mockResolvedValue({
      domains: [
        {
          slug: 'backend',
          title: 'Backend',
          description: '',
          is_published: true,
          lifecycle_status: 'published',
          graph_version: 1,
          content_version: 1,
          node_count: 1,
        },
      ],
    })
    const graphSpy = vi.spyOn(api, 'apiExpertGetDomainGraph').mockResolvedValue({
      domain_slug: 'backend',
      title: 'Backend',
      description: '',
      graph_version: 1,
      nodes: [
        {
          node_idx: 0,
          slug: 'net-internet',
          title: 'Internet',
          tier: 1,
          is_shared: true,
          prerequisites: [],
          lesson_markdown: '## Internet',
          question_counts_by_tier: {},
          has_code_challenge: true,
        },
      ],
      edges: [],
    })
    const qListSpy = vi.spyOn(api, 'apiExpertListQuestions').mockResolvedValue({
      concept_slug: 'net-internet',
      questions: [],
    })
    const cListSpy = vi.spyOn(api, 'apiExpertListCodeChallenges').mockResolvedValue({
      concept_slug: 'net-internet',
      challenges: [],
    })
    const dryRunSpy = vi.spyOn(api, 'apiExpertDryRunCodeChallenge')

    const firstView = render(
      <BackOfficeStudioProvider initialDomainSlug="backend" initialConceptSlug="net-internet">
        <StudioDirtyProbe />
        <ExpertQuestionsPage embedded />
      </BackOfficeStudioProvider>,
    )

    await waitFor(() => expect(qListSpy).toHaveBeenCalled())
    fireEvent.change(screen.getByPlaceholderText(/Nhập câu hỏi, tình huống sự cố/i), {
      target: { value: 'Câu hỏi kiểm tra chi tiết?' },
    })
    expect(screen.getByTestId('studio-dirty-probe')).toHaveTextContent('DIRTY')

    firstView.unmount()
    render(<ExpertCodeChallengesPage embedded />)
    await waitFor(() => expect(cListSpy).toHaveBeenCalled())
    fireEvent.change(screen.getByLabelText(/Tiêu đề bài tập/i), { target: { value: '' } })
    fireEvent.click(screen.getByTestId('dry-run-sandbox-btn'))
    await waitFor(() => {
      expect(screen.getAllByText(/Tiêu đề bài tập Lab phải có ít nhất 3 ký tự/i).length).toBeGreaterThan(0)
    })
    expect(dryRunSpy).not.toHaveBeenCalled()

    domainsSpy.mockRestore()
    graphSpy.mockRestore()
    qListSpy.mockRestore()
    cListSpy.mockRestore()
    dryRunSpy.mockRestore()
  })

  it('requires SafetyConfirmModal for Cohort change & supports AdminCreateStaffModal', async () => {
    const listSpy = vi.spyOn(adminApi, 'apiAdminListUsers').mockResolvedValue({
      total: 1,
      users: [
        {
          id: 'u-1',
          username: 'pilot_learner',
          display_name: 'Pilot Learner',
          role: 'learner',
          cohort_type: 'standard',
          is_active: true,
          created_at: '2026-12-01T00:00:00Z',
        },
      ],
    })
    const patchSpy = vi.spyOn(adminApi, 'apiAdminPatchUser').mockResolvedValue({
      user: {
        id: 'u-1',
        username: 'pilot_learner',
        display_name: 'Pilot Learner',
        role: 'learner',
        cohort_type: 'pilot',
        is_active: true,
        created_at: '2026-12-01T00:00:00Z',
      },
      changes: { cohort_type: { from: 'standard', to: 'pilot' } },
      cohort_synced: true,
      cohort_sync_warning: null,
    })
    const createStaffSpy = vi.spyOn(adminApi, 'apiAdminCreateStaffUser').mockResolvedValue({
      user: {
        id: 'u-staff',
        username: 'new_expert',
        display_name: 'New Expert',
        role: 'expert',
        cohort_type: 'qa_internal',
        is_active: true,
        created_at: '2026-12-18T00:00:00Z',
      },
    })

    render(<AdminUsersRbacPage onNotify={vi.fn()} />)
    await waitFor(() => expect(screen.getByText('Pilot Learner')).toBeInTheDocument())

    const cohortTrigger = screen.getByLabelText('Nhóm học viên của @pilot_learner')
    fireEvent.click(cohortTrigger)
    fireEvent.click(screen.getAllByRole('option', { name: 'Pilot' })[0])

    // Not patched immediately — confirmation modal opens first
    expect(patchSpy).not.toHaveBeenCalled()
    expect(screen.getByText(/Đổi nhóm học viên của @pilot_learner/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận thay đổi' }))
    await waitFor(() =>
      expect(patchSpy).toHaveBeenCalledWith('u-1', expect.objectContaining({ cohort_type: 'pilot' })),
    )

    fireEvent.click(screen.getByTestId('admin-open-create-staff-btn'))
    fireEvent.change(screen.getByTestId('staff-username-input'), { target: { value: 'new_expert' } })
    fireEvent.change(screen.getByTestId('staff-display-name-input'), { target: { value: 'New Expert' } })
    fireEvent.change(screen.getByTestId('staff-password-input'), { target: { value: 'StrongPass#2026' } })
    fireEvent.click(screen.getByTestId('staff-submit-btn'))
    await waitFor(() =>
      expect(createStaffSpy).toHaveBeenCalledWith(
        expect.objectContaining({ username: 'new_expert', role: 'expert', cohort_type: 'qa_internal' }),
      ),
    )

    listSpy.mockRestore()
    patchSpy.mockRestore()
    createStaffSpy.mockRestore()
    cleanup()
  })

  it('jumps directly to playbook tab from CohortAnalyticsPage "Sửa Bài giảng"', async () => {
    const cohortSpy = vi.spyOn(api, 'apiExpertGetCohortAnalytics').mockResolvedValue({
      domain_slug: 'backend',
      total_active_learners: 2,
      total_needs_review_nodes: 0,
      concepts: [
        {
          concept_slug: 'net-internet',
          title: 'Mạng Internet',
          tier: 1,
          surface_count: 1,
          applied_count: 1,
          deep_count: 0,
          mastery_count: 0,
          needs_review_count: 0,
          bottleneck_tier: 2,
          bottleneck_events: 3,
        },
      ],
    })
    const navSpy = vi.fn()
    render(<CohortAnalyticsPage onNavigate={navSpy} />)
    await waitFor(() => expect(screen.getAllByText('Playbook').length).toBeGreaterThan(0))
    fireEvent.click(screen.getAllByText('Playbook')[0])
    expect(navSpy).toHaveBeenCalledWith('expert_playbook', {
      domainSlug: 'backend',
      conceptSlug: 'net-internet',
      cmsSubTab: 'playbook',
    })
    cohortSpy.mockRestore()
  })

  it('renders 4-tab Copilot Staging Review, blocks published overwrite, clears on domain switch & updates existing questions without duplicates', async () => {
    const draftSpy = vi
      .spyOn(api, 'apiExpertCopilotDraftConcept')
      .mockResolvedValue(buildMockCopilotDraftResponse())

    const onApplyDraft = vi.fn().mockResolvedValue({
      ok: true,
      message: 'Cảnh báo một phần',
      warnings: ['Lab: validation warning'],
    })
    const onClose = vi.fn()

    const { rerender } = render(
      <AiAuthoringCopilotDrawer
        open
        domainSlug="backend"
        selectedNode={{ slug: 'net-internet', title: 'Internet', lifecycle_status: 'published' }}
        onClose={onClose}
        onApplyDraft={onApplyDraft}
      />,
    )

    fireEvent.change(screen.getByPlaceholderText(/Idempotency Keys/i), {
      target: { value: 'Idempotency Keys' },
    })
    fireEvent.click(screen.getByTestId('copilot-generate-btn'))

    await waitFor(() => expect(screen.getByTestId('copilot-staging-tabs')).toBeInTheDocument())
    expect(screen.getByTestId('copilot-fallback-banner')).toBeInTheDocument()
    expect(screen.getByTestId('copilot-published-overwrite-block')).toBeInTheDocument()
    expect((screen.getByTestId('copilot-apply-overwrite-btn') as HTMLButtonElement).disabled).toBe(true)

    // Switch to Diagram tab & verify real SVG render
    fireEvent.click(screen.getByTestId('copilot-tab-diagram'))
    expect(screen.getByTestId('architecture-svg-canvas')).toBeInTheDocument()

    // Switch to Questions & Lab tabs
    fireEvent.click(screen.getByTestId('copilot-tab-questions'))
    expect(screen.getByDisplayValue('Câu 3 tự luận')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('copilot-tab-lab'))
    expect(screen.getByDisplayValue('Lab Idempotency')).toBeInTheDocument()

    // Warnings keep drawer open rather than calling onClose()
    fireEvent.click(screen.getByTestId('copilot-apply-create-btn'))
    await waitFor(() => expect(screen.getByTestId('copilot-apply-feedback')).toBeInTheDocument())
    expect(onClose).not.toHaveBeenCalled()

    // Domain switch clears stale result
    rerender(
      <AiAuthoringCopilotDrawer
        open
        domainSlug="frontend"
        selectedNode={{ slug: 'fe-dom', title: 'DOM', lifecycle_status: 'draft' }}
        onClose={onClose}
        onApplyDraft={onApplyDraft}
      />,
    )
    expect(screen.queryByTestId('copilot-staging-tabs')).toBeNull()

    // Overwrite uses PUT update-in-place when tier exists instead of POST duplicate
    const listQSpy = vi.spyOn(api, 'apiExpertListQuestions').mockResolvedValue({
      concept_slug: 'draft-node',
      questions: [
        {
          id: 'q-existing-t1',
          concept_slug: 'draft-node',
          depth_tier: 1,
          task_type: 'mcq',
          prompt: 'Old T1',
          options: { A: '1', B: '2', C: '3', D: '4' },
          correct_option_key: 'A',
          is_placement_eligible: true,
          is_active: true,
          version: 1,
          rubric: null,
        },
      ],
    })
    const updateQSpy = vi.spyOn(api, 'apiExpertUpdateQuestion').mockResolvedValue({
      item_id: 'q-existing-t1',
      concept_slug: 'draft-node',
      depth_tier: 1,
      version: 2,
    })
    const createQSpy = vi.spyOn(api, 'apiExpertCreateQuestion').mockResolvedValue({
      item_id: 'q-new-t3',
      concept_slug: 'draft-node',
      depth_tier: 3,
      version: 1,
    })

    const overwriteStats = await persistCopilotOverwriteBundle({
      conceptSlug: 'draft-node',
      draft: buildMockCopilotDraftResponse().draft,
      options: {
        applyPlaybook: false,
        applyDiagram: false,
        applyQuestions: true,
        applyLab: false,
      },
    })
    expect(updateQSpy).toHaveBeenCalledTimes(1)
    expect(createQSpy).toHaveBeenCalledTimes(1)
    expect(overwriteStats.questionsSaved).toBe(2)

    draftSpy.mockRestore()
    listQSpy.mockRestore()
    updateQSpy.mockRestore()
    createQSpy.mockRestore()
  })

  it('avoids archived slug collisions, forwards sdlc_cluster, and portals Back-Office modals to document.body', async () => {
    const graphSpy = vi.spyOn(api, 'apiExpertGetDomainGraph').mockResolvedValue({
      domain_slug: 'backend',
      title: 'Backend',
      description: '',
      graph_version: 1,
      nodes: [
        {
          node_idx: 0,
          slug: 'net-internet',
          title: 'Internet',
          tier: 1,
          is_shared: true,
          sdlc_cluster: 'backend',
          prerequisites: [],
          lesson_markdown: '## Internet',
          question_counts_by_tier: {},
          has_code_challenge: true,
        },
      ],
      edges: [],
      archived_nodes: [
        { node_idx: 1, slug: 'idempotency-keys', title: 'Archived Idempotency', tier: 2 },
      ],
    })
    const updateGraphSpy = vi.spyOn(api, 'apiExpertUpdateGraph').mockResolvedValue({
      domain_slug: 'backend',
      graph_version: 2,
      dag_valid: true,
      total_nodes: 2,
      shared_nodes_count: 1,
      published_event_id: 'ev-1',
    })
    const draft = buildMockCopilotDraftResponse('idempotency-keys').draft
    draft.sdlc_cluster = 'devops'
    const res = await persistCopilotDraftBundle({
      domainSlug: 'backend',
      newNode: buildDraftNodeFromCopilot(draft, []),
      draft,
      options: {
        applyPlaybook: true,
        applyDiagram: false,
        applyQuestions: false,
        applyLab: false,
      },
    })
    expect(res.createdSlug).toBe('idempotency-keys-2')
    const sentPayload = updateGraphSpy.mock.calls[0][1]
    const inserted = sentPayload.nodes.find((n) => n.slug === 'idempotency-keys-2')
    expect(inserted?.sdlc_cluster).toBe('devops')

    graphSpy.mockRestore()
    updateGraphSpy.mockRestore()

    const { container } = render(
      <div id="transform-trap">
        <CreateDomainModal isOpen onClose={vi.fn()} onCreate={vi.fn().mockResolvedValue(undefined)} />
        <CreateConceptModal
          isOpen
          domainSlug="backend"
          existingSlugs={[]}
          onClose={vi.fn()}
          onCreate={vi.fn(() => true)}
          onSwitchToCopilot={vi.fn()}
        />
        <ShadowTopologyCheckModal
          open
          loading={false}
          result={null}
          error={null}
          onClose={vi.fn()}
          onRunAgain={vi.fn()}
        />
        <ConceptDeprecateModal
          isOpen
          domainSlug="backend"
          conceptSlug="draft-node"
          isPersistedOnServer={false}
          allNodes={[{ slug: 'draft-node', title: 'Draft', tier: 1, lifecycle_status: 'draft', prerequisites: [] }]}
          onClose={vi.fn()}
          onDeleteDraftConfirm={vi.fn()}
          onDeprecated={vi.fn()}
        />
      </div>,
    )
    expect(container.querySelector('[data-portal="backoffice"]')).toBeNull()
    expect(document.body.querySelectorAll(':scope > [data-portal="backoffice"]').length).toBe(4)
  })
})
