import { AlertTriangle, CheckCircle2, FileCode2, Loader2, Play, Plus, Send, Trash2 } from 'lucide-react'
import type { SandboxTestResultItem } from '../../types/expert'

interface RootCauseOption {
  id: string
  label: string
}

interface LabRubricItem {
  name: string
  weight: number
  required_keywords: string[]
  socratic_hint?: string
}

export interface ExpertReviewLabConfigPanelProps {
  labType: 'pr_review' | 'incident_triage'
  labConfig: Record<string, unknown>
  onLabConfigChange: (next: Record<string, unknown>) => void
  errorMsg: string | null
  statusMsg: string | null
  verificationResults: SandboxTestResultItem[]
  dryRunning: boolean
  submitting: boolean
  onDryRun: () => void
  onPublish: () => void
  hideActionFooter?: boolean
}

function asLines(raw: unknown): string[] {
  return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : []
}

function asBuggyLines(raw: unknown): number[] {
  return Array.isArray(raw) ? raw.filter((x): x is number => typeof x === 'number') : []
}

function asCauses(raw: unknown): RootCauseOption[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((o): o is Record<string, unknown> => Boolean(o && typeof o === 'object'))
    .map((o, idx) => ({
      id: typeof o.id === 'string' && o.id ? o.id : `cause_${idx + 1}`,
      label: typeof o.label === 'string' ? o.label : '',
    }))
}

function asCriteria(raw: unknown): LabRubricItem[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
    .map((c) => ({
      name: typeof c.name === 'string' ? c.name : '',
      weight: typeof c.weight === 'number' ? c.weight : 0.5,
      required_keywords: Array.isArray(c.required_keywords)
        ? c.required_keywords.filter((k): k is string => typeof k === 'string')
        : [],
      socratic_hint: typeof c.socratic_hint === 'string' ? c.socratic_hint : '',
    }))
}

export function ExpertReviewLabConfigPanel({
  labType,
  labConfig,
  onLabConfigChange,
  errorMsg,
  statusMsg,
  verificationResults,
  dryRunning,
  submitting,
  onDryRun,
  onPublish,
  hideActionFooter = false,
}: ExpertReviewLabConfigPanelProps) {
  const artifactFilename =
    typeof labConfig.artifact_filename === 'string' ? labConfig.artifact_filename : 'review_target.py'
  const prSummary = typeof labConfig.pr_summary === 'string' ? labConfig.pr_summary : ''
  const incidentLog = typeof labConfig.incident_log === 'string' ? labConfig.incident_log : ''
  const artifactLines = asLines(labConfig.artifact_lines)
  const buggyLines = asBuggyLines(labConfig.buggy_lines)
  const rootCauseOptions = asCauses(labConfig.root_cause_options)
  const correctCauses = asLines(labConfig.correct_causes)
  const rubricCriteria = asCriteria(labConfig.rubric_criteria)
  const refExplanation =
    typeof labConfig.reference_explanation === 'string' ? labConfig.reference_explanation : ''
  const allowFallback = Boolean(labConfig.allow_code_sandbox_fallback)

  const patchCfg = (patch: Record<string, unknown>) =>
    onLabConfigChange({ ...labConfig, ...patch })

  const toggleBugLine = (lineNo: number) => {
    const next = buggyLines.includes(lineNo)
      ? buggyLines.filter((n) => n !== lineNo)
      : [...buggyLines, lineNo].sort((a, b) => a - b)
    patchCfg({ buggy_lines: next })
  }

  const toggleCorrectCause = (causeId: string) => {
    const next = correctCauses.includes(causeId)
      ? correctCauses.filter((id) => id !== causeId)
      : [...correctCauses, causeId]
    patchCfg({ correct_causes: next })
  }

  return (
    <div
      data-testid="expert-review-lab-config-panel"
      className="bg-surface-bright rounded-xl border border-outline-variant p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-outline-variant/60">
        <div className="flex items-center gap-2">
          <FileCode2 className="w-4 h-4 text-primary" aria-hidden="true" />
          <h2 className="text-sm font-bold text-on-surface">
            Cấu hình {labType === 'incident_triage' ? 'Incident Triage Lab' : 'PR Review Lab'}
          </h2>
        </div>
        <label className="inline-flex items-center gap-2 text-xs font-semibold text-on-surface-variant cursor-pointer">
          <input
            type="checkbox"
            checked={allowFallback}
            data-testid="expert-allow-sandbox-fallback-checkbox"
            onChange={(e) => patchCfg({ allow_code_sandbox_fallback: e.target.checked })}
            className="accent-primary"
          />
          <span>Cho phép học viên chuyển sang Code Sandbox nâng cao (tùy chọn)</span>
        </label>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <label htmlFor="lab-artifact-file" className="block text-xs font-bold text-on-surface mb-1">
            Tên tệp mã nguồn / log hiển thị
          </label>
          <input
            id="lab-artifact-file"
            value={artifactFilename}
            onChange={(e) => patchCfg({ artifact_filename: e.target.value })}
            className="w-full rounded-lg border border-outline-variant bg-background px-3 py-2 text-xs font-mono"
          />
        </div>
        <div>
          <label htmlFor="lab-context-summary" className="block text-xs font-bold text-on-surface mb-1">
            {labType === 'incident_triage' ? 'Log sự cố Production (Incident Log)' : 'Bối cảnh Pull Request'}
          </label>
          <input
            id="lab-context-summary"
            value={labType === 'incident_triage' ? incidentLog || prSummary : prSummary}
            onChange={(e) =>
              patchCfg(
                labType === 'incident_triage'
                  ? { incident_log: e.target.value }
                  : { pr_summary: e.target.value },
              )
            }
            placeholder="Mô tả PR hoặc đoạn log cảnh báo để học viên định hướng phân tích..."
            className="w-full rounded-lg border border-outline-variant bg-background px-3 py-2 text-xs"
          />
        </div>
      </div>

      {/* Artifact Lines + Interactive Buggy Line Selector */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label htmlFor="lab-artifact-lines" className="block text-xs font-bold text-on-surface">
            Nội dung mã nguồn rà soát (mỗi dòng 1 câu lệnh)
          </label>
          <textarea
            id="lab-artifact-lines"
            rows={8}
            value={artifactLines.join('\n')}
            onChange={(e) => patchCfg({ artifact_lines: e.target.value.split('\n') })}
            spellCheck={false}
            className="w-full rounded-xl border border-obsidian-border bg-obsidian text-obsidian-ink p-3 font-mono text-xs leading-relaxed"
          />
        </div>
        <div className="space-y-1.5">
          <span className="block text-xs font-bold text-on-surface">
            Bấm số dòng để đánh dấu dòng lỗi (
            <code className="px-1 py-0.5 rounded bg-surface-container font-mono text-[11px]">
              buggy_lines
            </code>
            : {buggyLines.join(', ') || 'chưa chọn'})
          </span>
          <div className="max-h-52 overflow-y-auto rounded-xl border border-outline-variant bg-obsidian text-obsidian-ink font-mono text-[11px] divide-y divide-white/10">
            {artifactLines.map((ln, idx) => {
              const lineNo = idx + 1
              const isBug = buggyLines.includes(lineNo)
              return (
                <button
                  key={lineNo}
                  type="button"
                  onClick={() => toggleBugLine(lineNo)}
                  className={`w-full text-left px-3 py-1.5 flex items-start gap-2.5 cursor-pointer ${
                    isBug ? 'bg-error/25 text-white font-semibold' : 'hover:bg-white/5'
                  }`}
                >
                  <span className="w-6 shrink-0 text-right opacity-75">{lineNo}</span>
                  <span className="whitespace-pre-wrap break-all">{ln || ' '}</span>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* Root Cause Options */}
      <div className="p-4 rounded-xl bg-surface-container-low border border-outline-variant/60 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-on-surface">
            Phương án Nguyên nhân gốc (tích chọn đáp án đúng)
          </span>
          <button
            type="button"
            onClick={() =>
              patchCfg({
                root_cause_options: [
                  ...rootCauseOptions,
                  { id: `cause_${rootCauseOptions.length + 1}`, label: '' },
                ],
              })
            }
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-outline-variant text-xs font-bold text-primary cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Thêm phương án</span>
          </button>
        </div>
        <div className="space-y-2">
          {rootCauseOptions.map((opt, idx) => (
            <div key={idx} className="flex flex-wrap sm:flex-nowrap items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={correctCauses.includes(opt.id)}
                onChange={() => toggleCorrectCause(opt.id)}
                title="Đánh dấu nguyên nhân đúng"
                className="accent-primary"
              />
              <input
                value={opt.id}
                onChange={(e) => {
                  const nextOpts = rootCauseOptions.map((o, i) =>
                    i === idx ? { ...o, id: e.target.value } : o,
                  )
                  patchCfg({ root_cause_options: nextOpts })
                }}
                placeholder="cause_id"
                className="w-36 rounded-lg border border-outline-variant bg-white px-2.5 py-1.5 font-mono"
              />
              <input
                value={opt.label}
                onChange={(e) => {
                  const nextOpts = rootCauseOptions.map((o, i) =>
                    i === idx ? { ...o, label: e.target.value } : o,
                  )
                  patchCfg({ root_cause_options: nextOpts })
                }}
                placeholder="Mô tả nguyên nhân gốc..."
                className="flex-1 rounded-lg border border-outline-variant bg-white px-2.5 py-1.5"
              />
              <button
                type="button"
                disabled={rootCauseOptions.length <= 2}
                onClick={() => {
                  const nextOpts = rootCauseOptions.filter((_, i) => i !== idx)
                  patchCfg({
                    root_cause_options: nextOpts,
                    correct_causes: correctCauses.filter((c) => c !== opt.id),
                  })
                }}
                className="p-1.5 rounded-lg text-error hover:bg-error/10 disabled:opacity-30 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Rubric Criteria + Reference Explanation */}
      <div className="p-4 rounded-xl bg-surface-container-low border border-outline-variant/60 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-on-surface">Tiêu chí chấm Giải thích Review (Tổng trọng số = 1.0)</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (!rubricCriteria.length) return
                const base = Math.floor(100 / rubricCriteria.length) / 100
                const rem = Math.round((1 - base * rubricCriteria.length) * 100) / 100
                patchCfg({
                  rubric_criteria: rubricCriteria.map((c, idx) => ({
                    ...c,
                    weight: idx === 0 ? Number((base + rem).toFixed(2)) : base,
                  })),
                })
              }}
              className="px-2.5 py-1 rounded-lg bg-primary-container text-on-primary-container text-[11px] font-bold cursor-pointer"
            >
              Tự cân bằng = 1.0
            </button>
            <button
              type="button"
              onClick={() =>
                patchCfg({
                  rubric_criteria: [
                    ...rubricCriteria,
                    { name: `Tiêu chí ${rubricCriteria.length + 1}`, weight: 0.5, required_keywords: [], socratic_hint: '' },
                  ],
                })
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-outline-variant text-xs font-bold text-primary cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Thêm tiêu chí</span>
            </button>
          </div>
        </div>
        {rubricCriteria.map((c, idx) => (
          <div key={idx} className="p-3 rounded-lg bg-white border border-outline-variant space-y-2 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                value={c.name}
                onChange={(e) =>
                  patchCfg({
                    rubric_criteria: rubricCriteria.map((item, i) =>
                      i === idx ? { ...item, name: e.target.value } : item,
                    ),
                  })
                }
                placeholder="Tên tiêu chí"
                className="sm:col-span-7 rounded border border-outline-variant px-2.5 py-1"
              />
              <input
                type="number"
                step="0.05"
                min="0"
                max="1"
                value={c.weight}
                onChange={(e) =>
                  patchCfg({
                    rubric_criteria: rubricCriteria.map((item, i) =>
                      i === idx ? { ...item, weight: Number(e.target.value) } : item,
                    ),
                  })
                }
                className="sm:col-span-3 rounded border border-outline-variant px-2.5 py-1 font-mono"
              />
              <div className="sm:col-span-2 flex justify-end">
                <button
                  type="button"
                  disabled={rubricCriteria.length <= 1}
                  onClick={() =>
                    patchCfg({ rubric_criteria: rubricCriteria.filter((_, i) => i !== idx) })
                  }
                  className="p-1 text-error disabled:opacity-30 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
            <input
              value={c.required_keywords.join(', ')}
              onChange={(e) =>
                patchCfg({
                  rubric_criteria: rubricCriteria.map((item, i) =>
                    i === idx
                      ? {
                          ...item,
                          required_keywords: e.target.value
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        }
                      : item,
                  ),
                })
              }
              placeholder="Từ khóa bắt buộc (phân tách bằng dấu phẩy)"
              className="w-full rounded border border-outline-variant px-2.5 py-1 font-mono text-[11px]"
            />
          </div>
        ))}
        <div>
          <label htmlFor="lab-ref-exp" className="block text-xs font-bold text-on-surface mb-1">
            Đáp án mẫu chuẩn (Reference Answer — dùng để kiểm định Rubric)
          </label>
          <textarea
            id="lab-ref-exp"
            rows={2}
            value={refExplanation}
            onChange={(e) => patchCfg({ reference_explanation: e.target.value })}
            className="w-full rounded-lg border border-outline-variant bg-white p-2.5 text-xs"
          />
        </div>
      </div>

      {!hideActionFooter && (
        <>
          {errorMsg && (
            <div role="alert" className="p-3 rounded-xl bg-error/10 border border-error/40 text-xs font-bold text-error flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}
          {statusMsg && (
            <div className="p-3 rounded-xl bg-primary-container/50 border border-primary/40 text-xs font-bold text-on-primary-container flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
              <span>{statusMsg}</span>
            </div>
          )}
          {verificationResults.length > 0 && (
            <div className="space-y-1 text-xs">
              {verificationResults.map((vr, idx) => (
                <div key={idx} className="px-3 py-1.5 rounded bg-surface-container-low flex justify-between">
                  <span>{vr.name}</span>
                  <strong className={vr.passed ? 'text-primary' : 'text-error'}>
                    {vr.passed ? 'PASS' : vr.error || 'FAIL'}
                  </strong>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-2.5 pt-2 border-t border-outline-variant/50">
            <button
              type="button"
              disabled={dryRunning || submitting}
              onClick={onDryRun}
              data-testid="review-lab-dry-run-btn"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-primary text-primary text-xs font-bold hover:bg-primary-container/40 cursor-pointer disabled:opacity-45"
            >
              {dryRunning ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <Play className="w-3.5 h-3.5" aria-hidden="true" />}
              <span>Chạy thử Kiểm định</span>
            </button>
            <button
              type="button"
              disabled={submitting || dryRunning}
              onClick={onPublish}
              data-testid="review-lab-publish-btn"
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-primary text-on-primary text-xs font-bold hover:bg-primary-dim cursor-pointer disabled:opacity-45"
            >
              {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <Send className="w-3.5 h-3.5" aria-hidden="true" />}
              <span>Xuất bản Engineering Lab</span>
            </button>
          </div>
        </>
      )}
    </div>
  )
}
