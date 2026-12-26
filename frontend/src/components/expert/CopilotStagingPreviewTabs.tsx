import { useEffect, useState } from 'react'
import { CheckCircle2, Code2, Cpu, FileQuestion, Loader2, Play, RefreshCw, Wrench } from 'lucide-react'
import type { CopilotPillarId, ExpertCopilotDraftResponse } from '../../types/expert'
import type { DiagramDsl } from '../../types/learnerV2'
import { ArchitectureMotionPlayer } from '../learner/ArchitectureMotionPlayer'
import { MarkdownRenderer } from '../ui/MarkdownRenderer'
import {
  CopilotLabInlineEditor,
  CopilotQuestionsInlineEditor,
} from './CopilotStagingAssessLabEditors'

export interface CopilotApplyOptions {
  applyPlaybook: boolean
  applyDiagram: boolean
  applyQuestions: boolean
  applyLab: boolean
}

function toRenderableDsl(
  raw: Record<string, unknown> | undefined,
  fallbackTitle: string,
): DiagramDsl | null {
  if (!raw || !Array.isArray(raw.nodes)) return null
  const nodes = raw.nodes
    .filter((n): n is Record<string, unknown> => Boolean(n && typeof n === 'object'))
    .map((n, idx) => ({
      id: String(n.id ?? `node-${idx}`),
      label: String(n.label ?? n.id ?? `Node ${idx + 1}`),
      role: typeof n.role === 'string' ? n.role : undefined,
    }))
  if (nodes.length === 0) return null
  const edges = Array.isArray(raw.edges)
    ? raw.edges
        .filter((e): e is Record<string, unknown> => Boolean(e && typeof e === 'object'))
        .map((e) => ({
          from: String(e.from ?? ''),
          to: String(e.to ?? ''),
          label: typeof e.label === 'string' ? e.label : undefined,
        }))
    : []
  const steps = Array.isArray(raw.steps)
    ? raw.steps
        .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
        .map((s, idx) => ({
          step: typeof s.step === 'number' ? s.step : idx + 1,
          title: typeof s.title === 'string' ? s.title : undefined,
          caption: typeof s.caption === 'string' ? s.caption : undefined,
          description: typeof s.description === 'string' ? s.description : undefined,
          active_nodes: Array.isArray(s.active_nodes) ? s.active_nodes.map((x) => String(x)) : [],
        }))
    : []
  return {
    title: typeof raw.title === 'string' ? raw.title : fallbackTitle,
    nodes,
    edges,
    steps,
    failure_scenario:
      raw.failure_scenario && typeof raw.failure_scenario === 'object'
        ? (raw.failure_scenario as DiagramDsl['failure_scenario'])
        : undefined,
  }
}

export function CopilotStagingPreviewTabs({
  draft,
  draftVersionKey = 0,
  pillars,
  onChangePillars,
  onUpdateDraft,
  regeneratingPillar = null,
  onRegeneratePillar,
}: {
  draft: ExpertCopilotDraftResponse['draft']
  draftVersionKey?: string | number
  pillars: CopilotApplyOptions
  onChangePillars: (next: CopilotApplyOptions) => void
  onUpdateDraft?: (
    updater: (prev: ExpertCopilotDraftResponse['draft']) => ExpertCopilotDraftResponse['draft'],
  ) => void
  regeneratingPillar?: CopilotPillarId | null
  onRegeneratePillar?: (pillar: CopilotPillarId, instruction?: string) => void
}) {
  const [activeTab, setActiveTab] = useState<CopilotPillarId>('playbook')
  const [playbookPreview, setPlaybookPreview] = useState(false)
  const [showDiagramJson, setShowDiagramJson] = useState(false)
  const [diagramJsonText, setDiagramJsonText] = useState(() =>
    JSON.stringify(draft.diagram_dsl_json ?? {}, null, 2),
  )
  const [diagramJsonErr, setDiagramJsonErr] = useState<string | null>(null)
  const [instruction, setInstruction] = useState('')

  useEffect(() => {
    const incoming = JSON.stringify(draft.diagram_dsl_json ?? {}, null, 2)
    setDiagramJsonText((curr) => {
      try {
        if (JSON.stringify(JSON.parse(curr)) === JSON.stringify(draft.diagram_dsl_json ?? {})) {
          return curr
        }
      } catch {
        // Invalid mid-edit JSON is handled only when concept/version changes
      }
      return incoming
    })
    setDiagramJsonErr(null)
  }, [draft.concept_slug, draftVersionKey]) // eslint-disable-line react-hooks/exhaustive-deps

  const renderableDsl = toRenderableDsl(draft.diagram_dsl_json, draft.title)
  const microChecks = Array.isArray(draft.diagram_dsl_json?.micro_checks)
    ? (draft.diagram_dsl_json.micro_checks as Array<Record<string, unknown>>)
    : []
  const lab = (draft.engineering_lab ?? {}) as Record<string, unknown>
  const labType = String(lab.lab_type ?? 'code_fix')
  const isReviewLab = labType === 'pr_review' || labType === 'incident_triage'

  const mdTrim = draft.lesson_markdown.trim()
  const mdWords = mdTrim ? mdTrim.split(/\s+/).length : 0
  const mdH2 = mdTrim
    .split('\n')
    .filter((ln) => ln.trim().startsWith('## ')).length
  const playbookReady = mdTrim.length >= 300 && mdWords >= 60 && mdH2 >= 3

  const tabs: Array<{ id: CopilotPillarId; label: string; icon: typeof FileQuestion }> = [
    { id: 'playbook', label: 'Playbook', icon: CheckCircle2 },
    { id: 'diagram', label: 'Sơ đồ Preview', icon: Cpu },
    { id: 'questions', label: `5 Câu hỏi (${draft.questions.length})`, icon: FileQuestion },
    { id: 'lab', label: 'Lab', icon: isReviewLab ? Wrench : Code2 },
  ]

  const patchDraft = (
    updater: (prev: ExpertCopilotDraftResponse['draft']) => ExpertCopilotDraftResponse['draft'],
  ) => {
    onUpdateDraft?.(updater)
  }

  return (
    <div className="space-y-3" data-testid="copilot-staging-workspace">
      <div
        role="tablist"
        aria-label="Kiểm duyệt bản nháp Copilot 4 trụ cột"
        data-testid="copilot-staging-tabs"
        className="flex flex-wrap gap-1 rounded-xl border border-outline-variant bg-surface-container-low p-1"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon
          const active = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`copilot-tab-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                active
                  ? 'bg-primary text-on-primary shadow-2xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          )
        })}
      </div>

      {onRegeneratePillar && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-low/50 p-2.5">
          <input
            type="text"
            maxLength={600}
            data-testid="copilot-pillar-instruction-input"
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            placeholder="Gợi ý tinh chỉnh trụ cột hiện tại (tùy chọn)..."
            className="flex-1 min-w-[200px] rounded-lg border border-outline-variant bg-surface-bright px-3 py-1.5 text-xs text-on-surface"
          />
          <button
            type="button"
            disabled={Boolean(regeneratingPillar)}
            data-testid="copilot-regen-pillar-btn"
            onClick={() => onRegeneratePillar(activeTab, instruction.trim() || undefined)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-primary/35 bg-surface-bright hover:bg-primary-container/35 px-3 py-1.5 text-xs font-semibold text-primary disabled:opacity-45 cursor-pointer shrink-0"
          >
            {regeneratingPillar === activeTab ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>
              {regeneratingPillar === activeTab ? 'Đang sinh lại...' : 'Sinh lại trụ cột này'}
            </span>
          </button>
        </div>
      )}

      {activeTab === 'playbook' && (
        <div className="space-y-3" data-testid="copilot-panel-playbook">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span
              className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold border ${
                playbookReady
                  ? 'border-primary/30 bg-primary-container/40 text-on-primary-container'
                  : 'border-ai-sunlit-border/50 bg-ai-sunlit-bg text-ai-sunlit-text'
              }`}
            >
              {mdTrim.length}/300 ký tự · {mdWords}/60 từ · {mdH2}/3 mục ##
            </span>
            <button
              type="button"
              onClick={() => setPlaybookPreview((v) => !v)}
              className="rounded-lg border border-outline-variant bg-surface-bright px-2.5 py-1 text-[11px] font-semibold text-on-surface-variant cursor-pointer"
            >
              {playbookPreview ? 'Chỉnh sửa trực tiếp' : 'Xem trước Markdown'}
            </button>
          </div>
          {playbookPreview ? (
            <div className="max-h-72 overflow-y-auto rounded-xl border border-outline-variant bg-surface-bright p-4 text-xs">
              <MarkdownRenderer markdown={draft.lesson_markdown} />
            </div>
          ) : (
            <textarea
              rows={10}
              data-testid="copilot-edit-playbook"
              aria-label="Chỉnh sửa nội dung Playbook"
              value={draft.lesson_markdown}
              onChange={(e) =>
                patchDraft((prev) => ({ ...prev, lesson_markdown: e.target.value }))
              }
              className="w-full rounded-xl border border-outline-variant bg-surface-bright p-3.5 font-mono text-xs text-on-surface focus:border-primary focus:outline-none"
            />
          )}
          {microChecks.length > 0 && (
            <div className="space-y-2 rounded-xl border border-outline-variant bg-surface-bright p-3">
              <div className="text-xs font-semibold text-on-surface">
                Micro-Checks đi kèm ({microChecks.length} câu)
              </div>
              {microChecks.map((mc, idx) => (
                <div key={String(mc.id ?? idx)} className="rounded-lg bg-background p-2.5 text-[11px] space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-primary shrink-0">#{idx + 1}</span>
                    <input
                      type="text"
                      value={String(mc.prompt ?? mc.question ?? '')}
                      onChange={(e) =>
                        patchDraft((prev) => {
                          const list = Array.isArray(prev.diagram_dsl_json?.micro_checks)
                            ? [...(prev.diagram_dsl_json.micro_checks as Array<Record<string, unknown>>)]
                            : []
                          list[idx] = { ...list[idx], prompt: e.target.value }
                          return {
                            ...prev,
                            diagram_dsl_json: { ...prev.diagram_dsl_json, micro_checks: list },
                          }
                        })
                      }
                      className="flex-1 rounded border border-outline-variant bg-surface-bright px-2 py-1 text-on-surface"
                    />
                    <select
                      aria-label={`Đáp án Micro-Check ${idx + 1}`}
                      value={String(mc.correct_key ?? mc.correct_option_key ?? 'A')}
                      onChange={(e) =>
                        patchDraft((prev) => {
                          const list = Array.isArray(prev.diagram_dsl_json?.micro_checks)
                            ? [...(prev.diagram_dsl_json.micro_checks as Array<Record<string, unknown>>)]
                            : []
                          list[idx] = { ...list[idx], correct_key: e.target.value }
                          return {
                            ...prev,
                            diagram_dsl_json: { ...prev.diagram_dsl_json, micro_checks: list },
                          }
                        })
                      }
                      className="rounded border border-outline-variant bg-surface-bright px-1.5 py-1 font-mono text-primary"
                    >
                      {Object.keys((mc.options as Record<string, string>) ?? { A: '', B: '', C: '', D: '' }).map(
                        (k) => (
                          <option key={k} value={k}>{k}</option>
                        ),
                      )}
                    </select>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'diagram' && (
        <div className="space-y-2.5" data-testid="copilot-panel-diagram">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-on-surface">Xem trước Sơ đồ Kiến trúc SVG</span>
            <button
              type="button"
              data-testid="copilot-toggle-diagram-json-btn"
              onClick={() => setShowDiagramJson((v) => !v)}
              className="rounded-lg border border-outline-variant bg-surface-bright px-2.5 py-1 text-[11px] font-semibold text-on-surface-variant cursor-pointer"
            >
              {showDiagramJson ? 'Ẩn JSON Sơ đồ' : 'Chỉnh sửa JSON Sơ đồ'}
            </button>
          </div>
          {renderableDsl ? (
            <ArchitectureMotionPlayer dsl={renderableDsl} />
          ) : (
            <div className="rounded-lg border border-outline-variant bg-surface-bright p-4 text-xs text-outline">
              Sơ đồ DSL chưa đủ nút để hiển thị xem trước.
            </div>
          )}
          {showDiagramJson && (
            <div className="space-y-1.5">
              <textarea
                rows={9}
                data-testid="copilot-edit-diagram-json"
                aria-label="JSON Sơ đồ kiến trúc Copilot"
                value={diagramJsonText}
                onChange={(e) => {
                  const val = e.target.value
                  setDiagramJsonText(val)
                  try {
                    const parsed = JSON.parse(val)
                    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
                      setDiagramJsonErr(null)
                      patchDraft((prev) => ({ ...prev, diagram_dsl_json: parsed as Record<string, unknown> }))
                    } else {
                      setDiagramJsonErr('JSON phải là object.')
                    }
                  } catch {
                    setDiagramJsonErr('Cú pháp JSON chưa hợp lệ — đang giữ bản sơ đồ gần nhất.')
                  }
                }}
                className="w-full rounded-xl bg-obsidian border border-obsidian-border p-3 font-mono text-[11px] text-obsidian-ink"
              />
              {diagramJsonErr && (
                <p className="text-[11px] text-error font-medium">{diagramJsonErr}</p>
              )}
            </div>
          )}
        </div>
      )}

      {activeTab === 'questions' && (
        <CopilotQuestionsInlineEditor
          questions={draft.questions}
          draftVersionKey={`${draft.concept_slug}:${draftVersionKey}`}
          onChangeQuestions={(next) => patchDraft((prev) => ({ ...prev, questions: next }))}
        />
      )}

      {activeTab === 'lab' && (
        <CopilotLabInlineEditor
          lab={lab}
          draftVersionKey={`${draft.concept_slug}:${draftVersionKey}`}
          onChangeLab={(next) => patchDraft((prev) => ({ ...prev, engineering_lab: next }))}
        />
      )}

      <div className="rounded-xl border border-outline-variant bg-surface-bright p-3 space-y-2">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-on-surface">
          <Play className="h-3 w-3 text-primary" aria-hidden="true" />
          <span>Chọn các trụ cột muốn áp dụng từ bản nháp này:</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          {(
            [
              ['applyPlaybook', 'Playbook'],
              ['applyDiagram', 'Sơ đồ & Micro-Checks'],
              ['applyQuestions', `5 Câu hỏi (${draft.questions.length})`],
              ['applyLab', 'Engineering Lab'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex items-center gap-1.5 cursor-pointer text-on-surface">
              <input
                type="checkbox"
                data-testid={`copilot-pillar-${key}`}
                checked={pillars[key]}
                onChange={(e) => onChangePillars({ ...pillars, [key]: e.target.checked })}
                className="accent-primary"
              />
              <span className="truncate">{label}</span>
            </label>
          ))}
        </div>
      </div>
    </div>
  )
}
