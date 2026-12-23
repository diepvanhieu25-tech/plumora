import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as api from '../api'
import { AiAuthoringCopilotDrawer } from '../components/expert/AiAuthoringCopilotDrawer'
import { ConceptAuthoringStepper } from '../components/expert/ConceptAuthoringStepper'
import type { ExpertCopilotDraftResponse } from '../types/expert'

function makeDraft(slug = 'rate-limiting'): ExpertCopilotDraftResponse {
  return {
    source: 'llm',
    status: 'llm_ok',
    model_name: 'gemini-3.8-flash',
    latency_ms: 110,
    requires_expert_review: true,
    regenerated_pillar: null,
    draft: {
      concept_slug: slug,
      title: 'Rate Limiting',
      sdlc_cluster: 'backend',
      tier: 3,
      lifecycle_status: 'draft',
      lesson_markdown:
        '## 1. Bản chất\nKiểm soát tốc độ truy cập.\n\n## 2. Cơ chế\nToken bucket.\n\n## 3. Sự cố\nBurst traffic.\n' +
        'Chi tiết vận hành hệ thống sản xuất ổn định. '.repeat(8),
      diagram_dsl_json: {
        title: 'Luồng Rate Limiting',
        nodes: [
          { id: 'c', label: 'Client', role: 'client' },
          { id: 'g', label: 'Gateway', role: 'service' },
        ],
        edges: [{ from: 'c', to: 'g', label: 'req' }],
        steps: [{ step: 1, active_nodes: ['c', 'g'], caption: 'Check quota' }],
        micro_checks: [
          {
            id: 'mc-1',
            prompt: 'Token bucket dùng để làm gì?',
            options: { A: 'Giới hạn lưu lượng', B: 'Xóa log' },
            correct_key: 'A',
          },
        ],
      },
      questions: [
        {
          depth_tier: 1,
          task_type: 'mcq',
          prompt: 'Câu hỏi MCQ tầng 1 gốc',
          options: { A: 'Đáp án A', B: 'Đáp án B' },
          correct_option_key: 'A',
          rubric: null,
        },
        {
          depth_tier: 3,
          task_type: 'troubleshooting',
          prompt: 'Hệ thống bị burst 429, bạn xử lý ra sao?',
          options: null,
          correct_option_key: null,
          rubric: {
            criteria: [
              { name: 'Phát hiện spike', weight: 1.0, required_keywords: ['metric', 'limit'] },
            ],
            reference_explanation: 'Theo dõi metric và áp dụng rate limit với backoff.',
          },
        },
      ],
      engineering_lab: {
        title: 'Lab Rate Limiting gốc',
        language: 'python',
        lab_type: 'code_fix',
        prompt: 'Sửa hàm kiểm tra quota.',
        buggy_starter_code: 'def allow(n): return True',
        solution_code: 'def allow(n): return n <= 5',
        test_cases: [{ name: 't1', call: 'allow(3)', expected: true, is_hidden: false }],
      },
    },
  }
}

describe('Plumora v11.8 WP-4: AI Authoring Copilot 2-Column Staging Workspace', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('portals wide 2-column workspace, forwards inline edits across all 4 pillars & supports per-pillar regen (AC-V11.8-14, 15, 16)', async () => {
    const initialRes = makeDraft()
    const regenRes = makeDraft()
    regenRes.regenerated_pillar = 'playbook'
    regenRes.draft.lesson_markdown =
      '## 1. Playbook sinh lại\nNội dung mới từ AI Copilot.\n\n## 2. Cơ chế\nSliding window.\n\n## 3. Lưu ý\nChống retry storm.'

    const copilotSpy = vi
      .spyOn(api, 'apiExpertCopilotDraftConcept')
      .mockResolvedValueOnce(initialRes)
      .mockResolvedValueOnce(regenRes)

    const onApply = vi.fn().mockResolvedValue({ ok: true, message: 'OK', warnings: [] })
    const onClose = vi.fn()

    const { container } = render(
      <div id="trap">
        <AiAuthoringCopilotDrawer
          open
          domainSlug="backend"
          selectedNode={{ slug: 'net-http', title: 'HTTP', lifecycle_status: 'published' }}
          onClose={onClose}
          onApplyDraft={onApply}
        />
      </div>,
    )

    expect(container.querySelector('[data-portal="backoffice"]')).toBeNull()
    expect(screen.getByTestId('copilot-two-col-workspace')).toBeInTheDocument()

    fireEvent.change(screen.getByPlaceholderText(/Idempotency Keys/i), {
      target: { value: 'Rate Limiting' },
    })
    fireEvent.click(screen.getByTestId('copilot-generate-btn'))
    await waitFor(() => expect(screen.getByTestId('copilot-staging-workspace')).toBeInTheDocument())

    // Published overwrite remains blocked
    expect(screen.getByTestId('copilot-published-overwrite-block')).toBeInTheDocument()
    expect(screen.getByTestId('copilot-apply-overwrite-btn')).toBeDisabled()

    // Inline edit Playbook
    fireEvent.change(screen.getByTestId('copilot-edit-playbook'), {
      target: { value: '## 1. Edited Playbook\nBản đã chỉnh trực tiếp.' },
    })

    // Inline edit Diagram JSON
    fireEvent.click(screen.getByTestId('copilot-tab-diagram'))
    expect(screen.getByTestId('architecture-svg-canvas')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('copilot-toggle-diagram-json-btn'))
    const diagramArea = screen.getByTestId('copilot-edit-diagram-json') as HTMLTextAreaElement
    fireEvent.change(diagramArea, {
      target: { value: diagramArea.value.replace('Luồng Rate Limiting', 'Sơ đồ Đã Sửa') },
    })

    // Inline edit Question prompt
    fireEvent.click(screen.getByTestId('copilot-tab-questions'))
    fireEvent.change(screen.getByTestId('copilot-edit-question-prompt-0'), {
      target: { value: 'Câu hỏi MCQ tầng 1 đã chỉnh sửa' },
    })

    // Inline edit Lab title
    fireEvent.click(screen.getByTestId('copilot-tab-lab'))
    fireEvent.change(screen.getByTestId('copilot-edit-lab-title'), {
      target: { value: 'Lab Rate Limiting đã sửa' },
    })

    // Regenerate ONLY playbook pillar; edits on diagram/questions/lab MUST stay intact
    fireEvent.click(screen.getByTestId('copilot-tab-playbook'))
    fireEvent.change(screen.getByTestId('copilot-pillar-instruction-input'), {
      target: { value: 'Ưu tiên sliding window' },
    })
    fireEvent.click(screen.getByTestId('copilot-regen-pillar-btn'))

    await waitFor(() => expect(copilotSpy).toHaveBeenCalledTimes(2))
    expect(copilotSpy.mock.calls[1][0]).toEqual(
      expect.objectContaining({
        regenerate_pillar: 'playbook',
        pillar_instruction: 'Ưu tiên sliding window',
      }),
    )
    expect(screen.getByTestId('copilot-edit-playbook')).toHaveValue(regenRes.draft.lesson_markdown)

    // 1-Click Save forwards edited draft with regenerated playbook + preserved inline edits
    fireEvent.click(screen.getByTestId('copilot-apply-create-btn'))
    await waitFor(() => expect(onApply).toHaveBeenCalledTimes(1))
    const savedDraft = onApply.mock.calls[0][0] as ExpertCopilotDraftResponse['draft']
    expect(savedDraft.lesson_markdown).toBe(regenRes.draft.lesson_markdown)
    expect((savedDraft.diagram_dsl_json as Record<string, unknown>).title).toBe('Sơ đồ Đã Sửa')
    expect((savedDraft.questions[0] as Record<string, unknown>).prompt).toBe(
      'Câu hỏi MCQ tầng 1 đã chỉnh sửa',
    )
    expect((savedDraft.engineering_lab as Record<string, unknown>).title).toBe(
      'Lab Rate Limiting đã sửa',
    )
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('runs Rubric Dry-Run and Lab Dry-Run directly inside Copilot Staging (AC-V11.8-15)', async () => {
    vi.spyOn(api, 'apiExpertCopilotDraftConcept').mockResolvedValue(makeDraft())
    const rubricDrySpy = vi.spyOn(api, 'apiExpertRubricDryRun').mockResolvedValue({
      rubric_score: 0.9,
      passed: true,
      grader_source: 'deterministic',
      tutor_summary: 'Đạt chuẩn tiêu chí kiểm tra.',
      criteria_results: [],
    })
    const labDrySpy = vi.spyOn(api, 'apiExpertDryRunCodeChallenge').mockResolvedValue({
      verified: true,
      solution_passed: true,
      starter_failed: true,
      runtime_ms: 18,
      memory_kb: 1024,
      passed_tests: 1,
      total_tests: 1,
      test_results: [{ name: 't1', passed: true }],
    })

    render(
      <AiAuthoringCopilotDrawer
        open
        domainSlug="backend"
        onClose={vi.fn()}
        onApplyDraft={vi.fn().mockResolvedValue({ ok: true, message: 'OK', warnings: [] })}
      />,
    )

    fireEvent.change(screen.getByPlaceholderText(/Idempotency Keys/i), {
      target: { value: 'Rate Limiting' },
    })
    fireEvent.click(screen.getByTestId('copilot-generate-btn'))
    await waitFor(() => expect(screen.getByTestId('copilot-staging-workspace')).toBeInTheDocument())

    // Rubric dry-run inside Questions tab
    fireEvent.click(screen.getByTestId('copilot-tab-questions'))
    fireEvent.click(screen.getByTestId('copilot-toggle-rubric-dryrun-1'))
    fireEvent.click(screen.getByTestId('copilot-dryrun-rubric-btn-1'))
    await waitFor(() => expect(screen.getByTestId('copilot-rubric-dryrun-result')).toBeInTheDocument())
    expect(rubricDrySpy).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('copilot-rubric-dryrun-result').textContent).toContain('90%')

    // Lab dry-run inside Lab tab
    fireEvent.click(screen.getByTestId('copilot-tab-lab'))
    fireEvent.click(screen.getByTestId('copilot-dryrun-lab-btn'))
    await waitFor(() => expect(screen.getByTestId('copilot-lab-dryrun-result')).toBeInTheDocument())
    expect(labDrySpy).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('copilot-lab-dryrun-result').textContent).toContain('ĐẠT kiểm chứng')
  })

  it('exposes AI Copilot trigger button inside ConceptAuthoringStepper header', () => {
    const onOpenCopilot = vi.fn()
    render(
      <ConceptAuthoringStepper
        domainTitle="Backend"
        activeSubTab="playbook"
        selectedNode={{ slug: 'net-http', title: 'HTTP', tier: 1, lifecycle_status: 'draft' }}
        isPersistedOnServer
        onSelectStep={vi.fn()}
        onOpenCopilot={onOpenCopilot}
      />,
    )
    fireEvent.click(screen.getByTestId('studio-open-copilot-btn'))
    expect(onOpenCopilot).toHaveBeenCalledTimes(1)
  })
})
