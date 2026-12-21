import { useState } from 'react'
import { CheckCircle2, Code2, Cpu, FileQuestion, Play, Wrench } from 'lucide-react'
import type { ExpertCopilotDraftResponse } from '../../types/expert'
import type { DiagramDsl } from '../../types/learnerV2'
import { ArchitectureMotionPlayer } from '../learner/ArchitectureMotionPlayer'
import { MarkdownRenderer } from '../ui/MarkdownRenderer'

export interface CopilotApplyOptions {
  applyPlaybook: boolean
  applyDiagram: boolean
  applyQuestions: boolean
  applyLab: boolean
}

type StagingTab = 'playbook' | 'diagram' | 'questions' | 'lab'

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
  pillars,
  onChangePillars,
}: {
  draft: ExpertCopilotDraftResponse['draft']
  pillars: CopilotApplyOptions
  onChangePillars: (next: CopilotApplyOptions) => void
}) {
  const [activeTab, setActiveTab] = useState<StagingTab>('playbook')
  const [rawMarkdownView, setRawMarkdownView] = useState(false)

  const renderableDsl = toRenderableDsl(draft.diagram_dsl_json, draft.title)
  const microChecks = Array.isArray(draft.diagram_dsl_json?.micro_checks)
    ? (draft.diagram_dsl_json.micro_checks as Array<Record<string, unknown>>)
    : []
  const lab = (draft.engineering_lab ?? {}) as Record<string, unknown>
  const labCfg = (lab.lab_config && typeof lab.lab_config === 'object'
    ? lab.lab_config
    : {}) as Record<string, unknown>
  const labType = String(lab.lab_type ?? 'code_fix')
  const isReviewLab = labType === 'pr_review' || labType === 'incident_triage'

  const tabs: Array<{ id: StagingTab; label: string; icon: typeof FileQuestion }> = [
    { id: 'playbook', label: 'Playbook', icon: CheckCircle2 },
    { id: 'diagram', label: 'Sơ đồ Preview', icon: Cpu },
    { id: 'questions', label: `5 Câu hỏi (${draft.questions.length})`, icon: FileQuestion },
    { id: 'lab', label: 'Lab', icon: isReviewLab ? Wrench : Code2 },
  ]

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

      {activeTab === 'playbook' && (
        <div className="space-y-3" data-testid="copilot-panel-playbook">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-on-surface">
              Nội dung Playbook ({draft.lesson_markdown.length} ký tự)
            </span>
            <button
              type="button"
              onClick={() => setRawMarkdownView((v) => !v)}
              className="rounded-lg border border-outline-variant bg-surface-bright px-2.5 py-1 text-[11px] font-semibold text-on-surface-variant cursor-pointer"
            >
              {rawMarkdownView ? 'Xem định dạng Markdown' : 'Xem Markdown thô'}
            </button>
          </div>
          <div className="max-h-64 overflow-y-auto rounded-lg border border-outline-variant bg-surface-bright p-3.5 text-xs">
            {rawMarkdownView ? (
              <pre className="whitespace-pre-wrap font-mono text-on-surface">{draft.lesson_markdown}</pre>
            ) : (
              <MarkdownRenderer markdown={draft.lesson_markdown} />
            )}
          </div>
          {microChecks.length > 0 && (
            <div className="space-y-2 rounded-lg border border-outline-variant bg-surface-bright p-3">
              <div className="text-xs font-semibold text-on-surface">
                Micro-Checks đi kèm ({microChecks.length} câu)
              </div>
              {microChecks.map((mc, idx) => (
                <div key={String(mc.id ?? idx)} className="rounded-md bg-background p-2.5 text-[11px] space-y-1">
                  <div className="font-semibold text-on-surface">
                    #{idx + 1}. {String(mc.prompt ?? mc.question ?? '')}
                  </div>
                  <div className="font-mono text-primary">
                    Đáp án đúng: {String(mc.correct_key ?? mc.correct_option_key ?? 'A')}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'diagram' && (
        <div className="space-y-2" data-testid="copilot-panel-diagram">
          {renderableDsl ? (
            <ArchitectureMotionPlayer dsl={renderableDsl} />
          ) : (
            <div className="rounded-lg border border-outline-variant bg-surface-bright p-4 text-xs text-outline">
              Sơ đồ DSL chưa đủ nút để hiển thị xem trước.
            </div>
          )}
        </div>
      )}

      {activeTab === 'questions' && (
        <div className="max-h-80 space-y-2.5 overflow-y-auto pr-1" data-testid="copilot-panel-questions">
          {draft.questions.map((rawQ, idx) => {
            const q = rawQ as Record<string, unknown>
            const opts = (q.options as Record<string, string> | null) ?? null
            const rub = (q.rubric as Record<string, unknown> | null) ?? null
            const criteria = Array.isArray(rub?.criteria)
              ? (rub.criteria as Array<Record<string, unknown>>)
              : []
            return (
              <div
                key={idx}
                className="rounded-lg border border-outline-variant bg-surface-bright p-3 text-xs space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-primary">
                    Tầng {String(q.depth_tier ?? idx + 1)} · {String(q.task_type ?? '')}
                  </span>
                  {Boolean(q.correct_option_key) && (
                    <span className="rounded bg-primary-container px-2 py-0.5 font-mono text-[11px] font-semibold text-on-primary-container">
                      Đáp án: {String(q.correct_option_key)}
                    </span>
                  )}
                </div>
                <p className="font-medium text-on-surface">{String(q.prompt ?? '')}</p>
                {opts && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[11px] text-on-surface-variant">
                    {Object.entries(opts).map(([k, v]) => (
                      <div key={k} className="rounded bg-background px-2 py-1">
                        <strong>{k}:</strong> {v}
                      </div>
                    ))}
                  </div>
                )}
                {criteria.length > 0 && (
                  <div className="space-y-1 pt-1 border-t border-outline-variant/60 text-[11px]">
                    {criteria.map((c, cIdx) => (
                      <div key={cIdx} className="flex items-center justify-between gap-2">
                        <span className="text-on-surface-variant">{String(c.name ?? '')}</span>
                        <span className="font-mono text-primary font-semibold shrink-0">
                          {Math.round(Number(c.weight ?? 0) * 100)}%
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {activeTab === 'lab' && (
        <div className="max-h-80 space-y-2.5 overflow-y-auto rounded-lg border border-outline-variant bg-surface-bright p-3.5 text-xs" data-testid="copilot-panel-lab">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-on-surface">{String(lab.title ?? 'Engineering Lab')}</span>
            <span className="rounded-full bg-surface-container-low border border-outline-variant px-2 py-0.5 font-mono text-[11px]">
              {labType} · {String(lab.language ?? 'python')}
            </span>
          </div>
          <p className="text-on-surface-variant leading-relaxed">{String(lab.prompt ?? '')}</p>
          {isReviewLab && Array.isArray(labCfg.artifact_lines) ? (
            <pre className="overflow-x-auto rounded-lg bg-obsidian p-2.5 font-mono text-[11px] text-obsidian-text">
              {(labCfg.artifact_lines as string[]).join('\n')}
            </pre>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <div className="text-[11px] font-semibold text-outline mb-1">Starter Code (Có lỗi)</div>
                <pre className="overflow-x-auto rounded-lg bg-obsidian p-2 font-mono text-[11px] text-obsidian-text">
                  {String(lab.buggy_starter_code ?? '')}
                </pre>
              </div>
              <div>
                <div className="text-[11px] font-semibold text-outline mb-1">Solution Code (Chuẩn)</div>
                <pre className="overflow-x-auto rounded-lg bg-obsidian p-2 font-mono text-[11px] text-obsidian-accent">
                  {String(lab.solution_code ?? '')}
                </pre>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="rounded-lg border border-outline-variant bg-surface-bright p-3 space-y-2">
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
