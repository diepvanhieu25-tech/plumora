import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as api from '../api'
import { AiAuthoringCopilotDrawer } from '../components/expert/AiAuthoringCopilotDrawer'
import { GoalBlueprintEditor } from '../components/expert/GoalBlueprintEditor'
import { ReadinessMatrixTable } from '../components/expert/ReadinessMatrixTable'
import type { ExpertCopilotDraftResponse } from '../types/expert'
import {
  buildDraftNodeFromCopilot,
  persistCopilotDraftBundle,
  runCopilotApplyWorkflow,
} from '../utils/copilotBundle'

function makeCopilotDraft(overrides?: Partial<ExpertCopilotDraftResponse>): ExpertCopilotDraftResponse {
  return {
    source: 'llm',
    status: 'llm_ok',
    model_name: 'gemini-3.8-flash',
    latency_ms: 120,
    requires_expert_review: true,
    regenerated_pillar: null,
    lab_validation_error: null,
    draft: {
      concept_slug: 'test-cms-draft-01',
      title: 'Chủ đề nháp',
      sdlc_cluster: 'backend',
      tier: 2,
      lifecycle_status: 'draft',
      lesson_markdown:
        '## 1. Mô hình Tư duy\nNội dung bài học mẫu chi tiết để đạt chuẩn readiness. '.repeat(8) +
        '\n\n## 2. Cơ chế Cốt lõi\nChi tiết.\n\n## 3. Thực hành\nChi tiết.',
      diagram_dsl_json: {
        title: 'Diagram',
        nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }],
        edges: [{ from: 'a', to: 'b', label: 'call' }],
        steps: [{ step: 1, active_nodes: ['a', 'b'], caption: 'Step 1' }],
      },
      questions: [
        {
          depth_tier: 1,
          task_type: 'mcq',
          prompt: 'Câu hỏi Tầng 1 kiểm tra khái niệm cốt lõi?',
          options: { A: '1', B: '2' },
          correct_option_key: 'A',
          rubric: null,
        },
        {
          depth_tier: 3,
          task_type: 'troubleshooting',
          prompt: 'Phân tích sự cố độ trễ Tầng 3 trong production?',
          options: null,
          correct_option_key: null,
          rubric: {
            criteria: [{ name: 'C1', weight: 1.0, required_keywords: ['log'] }],
            reference_explanation: 'Check log.',
          },
        },
      ],
      engineering_lab: {
        title: 'Token Bucket Lab',
        language: 'python',
        lab_type: 'code_fix',
        prompt: 'Fix allow_request.',
        buggy_starter_code: 'import time\ndef allow(): return True',
        solution_code: 'import time\ndef allow(): return False',
        test_cases: [{ name: 'c1', call: 'allow()', expected: false, is_hidden: false }],
      },
    },
    ...overrides,
  }
}

describe('Plumora v11.9 CMS Hardening (AC-V11.9-CMS-01..03)', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('AC-V11.9-CMS-01: clarifies ReadinessMatrixTable Exceptions-First domain badge in Vietnamese', () => {
    render(
      <ReadinessMatrixTable
        readiness={{
          domain_slug: 'backend',
          title: 'Backend Engineering',
          lifecycle_status: 'published',
          is_published: true,
          can_publish: false,
          graph_version: 1,
          content_version: 1,
          dag_valid: true,
          dag_error: null,
          unreachable_nodes: [],
          total_active_nodes: 3,
          ready_nodes_count: 2,
          readiness_pct: 66.7,
          missing_items: ['draft-1: thiếu Lab'],
          matrix: [
            {
              concept_slug: 'draft-1',
              title: 'Draft 1',
              tier: 2,
              lifecycle_status: 'draft',
              has_playbook: true,
              has_diagram_dsl: true,
              question_tiers_count: 5,
              has_questions: true,
              has_rubrics: true,
              has_engineering_lab: false,
              is_ready: false,
              missing: ['Lab'],
            },
            {
              concept_slug: 'pub-1',
              title: 'Pub 1',
              tier: 1,
              lifecycle_status: 'published',
              has_playbook: true,
              has_diagram_dsl: true,
              question_tiers_count: 5,
              has_questions: true,
              has_rubrics: true,
              has_engineering_lab: true,
              is_ready: true,
              missing: [],
            },
            {
              concept_slug: 'pub-2',
              title: 'Pub 2',
              tier: 1,
              lifecycle_status: 'published',
              has_playbook: true,
              has_diagram_dsl: true,
              question_tiers_count: 5,
              has_questions: true,
              has_rubrics: true,
              has_engineering_lab: true,
              is_ready: true,
              missing: [],
            },
          ],
        }}
        loading={false}
        publishing={false}
        onPublish={vi.fn()}
      />,
    )

    expect(screen.getByText('Lĩnh vực đang mở trên Learn')).toBeInTheDocument()
    expect(screen.queryByText('Published')).toBeNull()
    const hint = screen.getByTestId('readiness-exceptions-hint')
    expect(hint.textContent).toContain('1 chủ đề Nháp / thiếu trụ cột')
    expect(hint.textContent).toContain('2 chủ đề đã mở trên Learn')
  })

  it('AC-V11.9-CMS-02: displays Learn-matched Vietnamese node badge in GoalBlueprintEditor', () => {
    render(
      <GoalBlueprintEditor
        blueprints={[
          {
            slug: 'fresher-se-core',
            title: 'Lộ trình Kỹ sư Phần mềm Toàn diện',
            description: 'Adaptive',
            target_role: 'Fullstack SE',
            primary_domain_slug: 'backend',
            path_mode: 'se_adaptive',
            goal_nodes: ['net-internet'],
            goal_subgraph_slugs: ['net-internet'],
            goal_subgraph_count: 33,
            default_weekly_minutes: 240,
            is_published: true,
            created_at: '2026-12-01T00:00:00Z',
          },
        ]}
        availableConcepts={[{ slug: 'net-internet', title: 'Internet' }]}
        currentDomainSlug="backend"
        onSaveBlueprint={vi.fn()}
      />,
    )

    expect(screen.getByText('33 chủ đề (khớp Learn)')).toBeInTheDocument()
    expect(screen.queryByText(/IS_GOAL_PATH/)).toBeNull()
  })

  it('AC-V11.9-CMS-03: pre-flight rejects Sandbox/Rubric failures BEFORE creating orphan draft nodes', async () => {
    const graphSpy = vi.spyOn(api, 'apiExpertGetDomainGraph')
    const updateGraphSpy = vi.spyOn(api, 'apiExpertUpdateGraph')
    const createQSpy = vi.spyOn(api, 'apiExpertCreateQuestion')
    const dryRunSpy = vi
      .spyOn(api, 'apiExpertDryRunCodeChallenge')
      .mockRejectedValueOnce(new Error("Forbidden module import blocked by Sandbox: 'time'"))

    const res = makeCopilotDraft()
    await expect(
      persistCopilotDraftBundle({
        domainSlug: 'backend',
        newNode: buildDraftNodeFromCopilot(res.draft, []),
        draft: res.draft,
        options: { applyPlaybook: true, applyDiagram: true, applyQuestions: true, applyLab: true },
      }),
    ).rejects.toThrow(/time/)

    expect(dryRunSpy).toHaveBeenCalledTimes(1)
    expect(graphSpy).not.toHaveBeenCalled()
    expect(updateGraphSpy).not.toHaveBeenCalled()
    expect(createQSpy).not.toHaveBeenCalled()

    // Invalid rubric weight sum must also fail before calling dry-run or updateGraph
    const badRubric = makeCopilotDraft()
    badRubric.draft.questions[1] = {
      depth_tier: 3,
      task_type: 'troubleshooting',
      prompt: 'Phân tích sự cố độ trễ Tầng 3 trong production?',
      options: null,
      correct_option_key: null,
      rubric: {
        criteria: [{ name: 'C1', weight: 0.5, required_keywords: ['log'] }],
        reference_explanation: 'Check log.',
      },
    }
    await expect(
      persistCopilotDraftBundle({
        domainSlug: 'backend',
        newNode: buildDraftNodeFromCopilot(badRubric.draft, []),
        draft: badRubric.draft,
        options: { applyPlaybook: true, applyDiagram: false, applyQuestions: true, applyLab: false },
      }),
    ).rejects.toThrow(/100%|1\.0|trọng số/i)
    expect(updateGraphSpy).not.toHaveBeenCalled()
  })

  it('AC-V11.9-CMS-03: pre-fills selected draft node and displays lab_validation_error banner in Copilot drawer', async () => {
    const res = makeCopilotDraft({
      lab_validation_error: "Forbidden module import blocked by Sandbox: 'time'",
    })
    vi.spyOn(api, 'apiExpertCopilotDraftConcept').mockResolvedValueOnce(res)

    const { rerender } = render(
      <AiAuthoringCopilotDrawer
        open
        domainSlug="backend"
        selectedNode={{
          slug: 'test-cms-draft-01',
          title: 'Chủ đề thử nghiệm CMS',
          lifecycle_status: 'draft',
        }}
        onClose={vi.fn()}
        onApplyDraft={vi.fn().mockResolvedValue({ ok: true, message: 'ok', warnings: [] })}
      />,
    )

    expect(screen.getByPlaceholderText(/Idempotency Keys/i)).toHaveValue('Chủ đề thử nghiệm CMS')
    expect(screen.getByPlaceholderText(/idempotency-keys/i)).toHaveValue('test-cms-draft-01')

    fireEvent.click(screen.getByTestId('copilot-generate-btn'))
    await waitFor(() =>
      expect(screen.getByTestId('copilot-lab-validation-warning')).toBeInTheDocument(),
    )
    expect(screen.getByTestId('copilot-lab-validation-warning').textContent).toContain('time')

    // Switching to another draft node refreshes pre-fill (no stale values from previous node)
    rerender(
      <AiAuthoringCopilotDrawer
        open
        domainSlug="backend"
        selectedNode={{
          slug: 'test-cms-draft-02',
          title: 'Chủ đề nháp thứ hai',
          lifecycle_status: 'draft',
        }}
        onClose={vi.fn()}
        onApplyDraft={vi.fn().mockResolvedValue({ ok: true, message: 'ok', warnings: [] })}
      />,
    )
    expect(screen.getByPlaceholderText(/Idempotency Keys/i)).toHaveValue('Chủ đề nháp thứ hai')
    expect(screen.getByPlaceholderText(/idempotency-keys/i)).toHaveValue('test-cms-draft-02')

    // overwrite_selected MUST NOT mutate local node state when pre-flight rejects bad Lab
    vi.spyOn(api, 'apiExpertDryRunCodeChallenge').mockRejectedValueOnce(
      new Error("Forbidden module import blocked by Sandbox: 'time'"),
    )
    const onUpdateLocal = vi.fn()
    const onFail = vi.fn()
    const overwriteRes = await runCopilotApplyWorkflow({
      mode: 'overwrite_selected',
      domainSlug: 'backend',
      selectedNode: {
        slug: 'test-cms-draft-02',
        title: 'Chủ đề nháp thứ hai',
        tier: 2,
        is_shared: false,
        sdlc_cluster: 'backend',
        lifecycle_status: 'draft',
        lesson_markdown: '## Cũ',
        prerequisites: [],
        question_counts_by_tier: {},
        has_code_challenge: false,
      },
      existingNodes: [],
      isServerPersisted: true,
      draft: res.draft,
      options: { applyPlaybook: true, applyDiagram: true, applyQuestions: true, applyLab: true },
      onUpdateNodeLocal: onUpdateLocal,
      onReload: vi.fn().mockResolvedValue(undefined),
      onAfterSave: vi.fn(),
      onLocalSuccess: vi.fn(),
      onFail,
    })
    expect(overwriteRes.ok).toBe(false)
    expect(onUpdateLocal).not.toHaveBeenCalled()
    expect(onFail).toHaveBeenCalledTimes(1)
  })
})
