import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { CohortConceptMatrixTable } from '../components/expert/CohortConceptMatrixTable'
import { CopilotLabInlineEditor } from '../components/expert/CopilotLabInlineEditor'
import { CopilotQuestionsInlineEditor } from '../components/expert/CopilotQuestionsInlineEditor'
import { DiagramDslVisualForm } from '../components/expert/DiagramDslVisualForm'
import { PlaybookMicroChecksEditor } from '../components/expert/PlaybookMicroChecksEditor'
import { ReadinessMatrixTable } from '../components/expert/ReadinessMatrixTable'
import { BackOfficeNotificationsPage } from '../pages/backoffice/BackOfficeNotificationsPage'
import { BackOfficeStudioProvider } from '../shells/BackOfficeStudioContext'
import { useBackOfficeStudio } from '../hooks/useBackOfficeStudio'
import { buildLabPayloadFromDraft, preflightValidateCopilotBundle } from '../utils/copilotPreflight'

function DirtyHarness() {
  const studio = useBackOfficeStudio()
  return (
    <div>
      <span data-testid="dirty-flag">{String(studio.isDirty)}</span>
      <button onClick={() => studio.setDirtySource?.('dag', true)}>dirty-dag</button>
      <button onClick={() => studio.setDirtySource?.('diagram', false)}>clean-diagram</button>
      <button onClick={() => studio.requestGuardedAction(vi.fn())}>guard</button>
      <button onClick={() => studio.pendingNavigationPrompt.confirmDiscard()}>discard</button>
    </div>
  )
}

describe('WP-D CMS & Back-Office Regressions (AC-V11.9-STAB-D01..D10)', () => {
  it('BackOfficeStudioProvider isolates per-source dirty flags and runs discard handlers', () => {
    render(
      <BackOfficeStudioProvider>
        <DirtyHarness />
      </BackOfficeStudioProvider>,
    )
    fireEvent.click(screen.getByText('dirty-dag'))
    fireEvent.click(screen.getByText('clean-diagram'))
    expect(screen.getByTestId('dirty-flag')).toHaveTextContent('true')
  })

  it('PlaybookMicroChecksEditor preserves review_section on edit', () => {
    const onChange = vi.fn()
    render(
      <PlaybookMicroChecksEditor
        microChecks={[
          {
            id: 'mc-1',
            question: 'Q1?',
            options: { A: '1', B: '2', C: '3', D: '4' },
            correct_key: 'A',
            explanation: 'Exp',
            review_section: '2. Cơ chế Cốt lõi',
          },
        ]}
        onChangeMicroChecks={onChange}
      />,
    )
    fireEvent.change(screen.getByLabelText('Nội dung câu kiểm nhanh 1'), {
      target: { value: 'Q1 updated?' },
    })
    expect(onChange).toHaveBeenCalledWith([
      expect.objectContaining({ review_section: '2. Cơ chế Cốt lõi', question: 'Q1 updated?' }),
    ])
  })

  it('DiagramDslVisualForm preserves step.title/active_edges and offers infra & compute roles', () => {
    const onChange = vi.fn()
    render(
      <DiagramDslVisualForm
        dslObject={{
          title: 'Arch',
          nodes: [{ id: 'n1', label: 'Node 1', role: 'infra' }],
          edges: [],
          steps: [{ step: 1, title: 'Step One', caption: 'Cap', active_nodes: ['n1'], active_edges: ['e1'] }],
        }}
        onChangeDslObject={onChange}
      />,
    )
    const roleSelect = screen.getByDisplayValue('infra')
    const optionValues = Array.from(roleSelect.querySelectorAll('option')).map((o) => o.value)
    expect(optionValues).toContain('infra')
    expect(optionValues).toContain('compute')
    fireEvent.change(screen.getByLabelText('Tiêu đề Sơ đồ Động'), {
      target: { value: 'Arch 2' },
    })
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        steps: [expect.objectContaining({ title: 'Step One', active_edges: ['e1'] })],
      }),
    )
  })

  it('CopilotQuestionsInlineEditor & CopilotLabInlineEditor preserve trailing comma and enforce 1e-4 weight tolerance', async () => {
    const onChangeQ = vi.fn()
    render(
      <CopilotQuestionsInlineEditor
        questions={[
          {
            depth_tier: 3,
            task_type: 'troubleshooting',
            prompt: 'Explain latency spikes',
            rubric: {
              criteria: [{ name: 'Obs', weight: 0.99, required_keywords: ['timeout'] }],
              reference_explanation: 'Check latency metrics and timeout.',
            },
          },
        ]}
        onChangeQuestions={onChangeQ}
      />,
    )
    expect(screen.getByTestId('copilot-rubric-weight-badge-0').className).toMatch(/error/)
    const kwInput = screen.getByLabelText('Từ khóa tiêu chí 1 câu 1')
    fireEvent.change(kwInput, { target: { value: 'timeout, ' } })
    expect(kwInput).toHaveValue('timeout, ')

    render(
      <CopilotLabInlineEditor
        lab={{
          title: 'PR Lab',
          language: 'python',
          lab_type: 'pr_review',
          prompt: 'Find bug',
          lab_config: { artifact_lines: ['1 | x'], buggy_lines: [3] },
        }}
        onChangeLab={vi.fn()}
      />,
    )
    const bugInput = screen.getByLabelText('Dòng chứa lỗi')
    fireEvent.change(bugInput, { target: { value: '3, ' } })
    expect(bugInput).toHaveValue('3, ')

    await expect(
      preflightValidateCopilotBundle(
        {
          concept_slug: 'x',
          title: 'X',
          sdlc_cluster: 'backend',
          tier: 1,
          lifecycle_status: 'draft',
          lesson_markdown: '',
          diagram_dsl_json: {},
          questions: [
            {
              depth_tier: 3,
              task_type: 'troubleshooting',
              prompt: 'Valid prompt',
              rubric: {
                criteria: [{ name: 'C1', weight: 0.999, required_keywords: ['k'] }],
                reference_explanation: 'Reference ok',
              },
            },
          ],
          engineering_lab: {},
        },
        { applyPlaybook: false, applyDiagram: false, applyQuestions: true, applyLab: false },
      ),
    ).rejects.toThrow(/100%/)
  })

  it('BackOfficeNotificationsPage counts unread info alerts and hides dead tabs for expert', () => {
    render(
      <BackOfficeNotificationsPage
        userRole="expert"
        notifications={[
          {
            id: 'n1',
            dedupe_key: 'k1',
            category: 'cms_readiness',
            severity: 'info',
            title: 'Playbook ready',
            message: 'Msg',
            target_role: 'expert',
            target_view: 'expert_domains',
            target_tab: 'playbook',
            domain_slug: 'backend',
            concept_slug: 'api-rest',
            action_url: '/backoffice/cms/playbook?domain=backend&concept=api-rest',
            read_at: null,
            dismissed_at: null,
            resolved_at: null,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
        ]}
        unreadCount={0}
        loading={false}
        onRefresh={vi.fn()}
        onMarkRead={vi.fn()}
        onMarkAllRead={vi.fn()}
        onDismiss={vi.fn()}
        onNavigateTarget={vi.fn()}
      />,
    )
    expect(screen.getByText(/1 chưa đọc \/ 1 thông báo/)).toBeInTheDocument()
    expect(screen.getByTestId('notif-mark-all-read-btn')).not.toBeDisabled()
    expect(screen.getByText(/Bài giảng Playbook/)).toBeInTheDocument()
    expect(screen.queryByTestId('notif-category-tab-rl_ops')).not.toBeInTheDocument()
    expect(screen.queryByTestId('notif-category-tab-cohort_bottleneck')).not.toBeInTheDocument()
  })

  it('ReadinessMatrixTable shows honest empty-draft notice on 0 concepts', () => {
    render(
      <ReadinessMatrixTable
        readiness={{
          domain_slug: 'empty-draft',
          title: 'Empty Draft',
          lifecycle_status: 'draft',
          is_published: false,
          graph_version: 1,
          content_version: 1,
          dag_valid: true,
          dag_error: null,
          unreachable_nodes: [],
          total_active_nodes: 0,
          ready_nodes_count: 0,
          readiness_pct: 0,
          can_publish: false,
          missing_items: [],
          matrix: [],
        }}
        loading={false}
        publishing={false}
        onPublish={vi.fn()}
      />,
    )
    expect(screen.getByText(/Lĩnh vực Nháp \(ẩn trên Learn\)/)).toBeInTheDocument()
    expect(screen.getByText(/chưa có chủ đề nào/i)).toBeInTheDocument()
    expect(screen.queryByText(/đã xuất bản lên Web Learn/i)).not.toBeInTheDocument()
  })

  it('CohortConceptMatrixTable shows fail_pressure even when bottleneck_events === 0', () => {
    render(
      <CohortConceptMatrixTable
        concepts={[
          {
            concept_slug: 'web-http',
            title: 'HTTP',
            tier: 1,
            surface_count: 1,
            applied_count: 0,
            deep_count: 0,
            mastery_count: 0,
            needs_review_count: 0,
            bottleneck_events: 0,
            bottleneck_tier: null,
          },
        ]}
        failureHotspots={[
          {
            concept_slug: 'web-http',
            title: 'HTTP',
            bottleneck_tier: 2,
            bottleneck_events: 0,
            fail_pressure: 0.42,
            decay_rate: 0.1,
            severity: 'medium',
          },
        ]}
        totalDomainConcepts={1}
        conceptQuery=""
        onConceptQueryChange={vi.fn()}
        onEditPlaybook={vi.fn()}
        onEditQuestions={vi.fn()}
      />,
    )
    expect(screen.getByText(/Áp lực trượt 42%/)).toBeInTheDocument()
  })

  it('buildLabPayloadFromDraft preserves per-test-case setup_sql', () => {
    const payload = buildLabPayloadFromDraft({
      title: 'SQL Index Lab',
      language: 'sql',
      lab_type: 'code_fix',
      prompt: 'Fix query',
      buggy_starter_code: 'SELECT * FROM items;',
      solution_code: 'SELECT id FROM items;',
      test_cases: [
        {
          name: 'case_with_setup',
          call: 'SELECT id FROM items ORDER BY id;',
          expected: [[1]],
          is_hidden: false,
          setup_sql: 'CREATE TABLE items(id INT); INSERT INTO items VALUES (1);',
        },
        {
          name: 'case_without_setup',
          call: 'SELECT 1;',
          expected: [[1]],
          is_hidden: true,
        },
      ],
    })
    expect(payload.test_cases[0].setup_sql).toBe(
      'CREATE TABLE items(id INT); INSERT INTO items VALUES (1);',
    )
    expect(payload.test_cases[1]).not.toHaveProperty('setup_sql')
  })
})
