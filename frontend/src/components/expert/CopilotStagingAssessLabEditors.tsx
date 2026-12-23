import { useState } from 'react'
import { CheckCircle2, FlaskConical, Loader2, XCircle } from 'lucide-react'
import { apiExpertDryRunCodeChallenge, apiExpertRubricDryRun } from '../../api'
import type { CodeLanguage, EngineeringLabType, ExpertRubricDryRunResponse } from '../../types/expert'

interface CopilotQuestionsInlineEditorProps {
  questions: Array<Record<string, unknown>>
  onChangeQuestions: (next: Array<Record<string, unknown>>) => void
}

export function CopilotQuestionsInlineEditor({
  questions,
  onChangeQuestions,
}: CopilotQuestionsInlineEditorProps) {
  const [openDryRunIdx, setOpenDryRunIdx] = useState<number | null>(null)
  const [sampleAnswers, setSampleAnswers] = useState<Record<number, string>>({})
  const [runningIdx, setRunningIdx] = useState<number | null>(null)
  const [dryRunResults, setDryRunResults] = useState<Record<number, ExpertRubricDryRunResponse>>({})
  const [dryRunErrors, setDryRunErrors] = useState<Record<number, string>>({})

  const updateQuestion = (idx: number, patch: Record<string, unknown>) => {
    const next = questions.map((q, i) => (i === idx ? { ...q, ...patch } : q))
    onChangeQuestions(next)
  }

  const updateCriterion = (
    qIdx: number,
    cIdx: number,
    patch: Record<string, unknown>,
  ) => {
    const q = questions[qIdx]
    const rub = (q.rubric && typeof q.rubric === 'object' ? q.rubric : {}) as Record<string, unknown>
    const criteria = Array.isArray(rub.criteria)
      ? (rub.criteria as Array<Record<string, unknown>>)
      : []
    const nextCriteria = criteria.map((c, i) => (i === cIdx ? { ...c, ...patch } : c))
    updateQuestion(qIdx, { rubric: { ...rub, criteria: nextCriteria } })
  }

  const handleRunRubricDryRun = async (idx: number) => {
    const q = questions[idx]
    const rub = (q.rubric && typeof q.rubric === 'object' ? q.rubric : null) as Record<
      string,
      unknown
    > | null
    if (!rub) return
    const sample =
      sampleAnswers[idx] ?? String(rub.reference_explanation ?? '').trim()
    if (!sample) {
      setDryRunErrors((prev) => ({ ...prev, [idx]: 'Nhập câu trả lời mẫu để chạy thử.' }))
      return
    }
    const criteria = (Array.isArray(rub.criteria) ? rub.criteria : []).map((raw) => {
      const c = (raw ?? {}) as Record<string, unknown>
      return {
        name: String(c.name ?? 'Tiêu chí'),
        weight: Number(c.weight ?? 0),
        required_keywords: Array.isArray(c.required_keywords)
          ? c.required_keywords.map((k) => String(k)).filter(Boolean)
          : [],
        socratic_hint: typeof c.socratic_hint === 'string' ? c.socratic_hint : undefined,
      }
    })
    setRunningIdx(idx)
    setDryRunErrors((prev) => {
      const copy = { ...prev }
      delete copy[idx]
      return copy
    })
    try {
      const res = await apiExpertRubricDryRun({
        prompt: String(q.prompt ?? ''),
        sample_answer: sample,
        rubric: {
          criteria,
          reference_explanation: String(rub.reference_explanation ?? sample),
        },
      })
      setDryRunResults((prev) => ({ ...prev, [idx]: res }))
    } catch (err) {
      setDryRunErrors((prev) => ({
        ...prev,
        [idx]: err instanceof Error ? err.message : 'Lỗi chạy thử Rubric Dry-Run',
      }))
    } finally {
      setRunningIdx(null)
    }
  }

  return (
    <div className="space-y-3" data-testid="copilot-panel-questions">
      {questions.map((rawQ, idx) => {
        const q = rawQ
        const opts = (q.options as Record<string, string> | null) ?? null
        const rub = (q.rubric as Record<string, unknown> | null) ?? null
        const criteria = Array.isArray(rub?.criteria)
          ? (rub.criteria as Array<Record<string, unknown>>)
          : []
        const dryRes = dryRunResults[idx]
        const dryErr = dryRunErrors[idx]
        const weightSum = criteria.reduce((acc, c) => acc + Number(c.weight ?? 0), 0)

        return (
          <div
            key={idx}
            className="rounded-xl border border-outline-variant bg-surface-bright p-3.5 text-xs space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono font-bold text-primary">
                Tầng {String(q.depth_tier ?? idx + 1)} · {String(q.task_type ?? '')}
              </span>
              {opts ? (
                <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-on-surface-variant">
                  Đáp án đúng:
                  <select
                    aria-label={`Đáp án đúng câu ${idx + 1}`}
                    value={String(q.correct_option_key ?? 'A')}
                    onChange={(e) => updateQuestion(idx, { correct_option_key: e.target.value })}
                    className="rounded border border-outline-variant bg-background px-1.5 py-0.5 font-mono text-[11px] text-primary"
                  >
                    {Object.keys(opts).map((k) => (
                      <option key={k} value={k}>{k}</option>
                    ))}
                  </select>
                </label>
              ) : (
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded px-2 py-0.5 font-mono text-[11px] font-semibold ${
                      Math.abs(weightSum - 1.0) <= 0.02
                        ? 'bg-primary-container text-on-primary-container'
                        : 'bg-error-container text-error'
                    }`}
                  >
                    Tổng trọng số: {Math.round(weightSum * 100)}%
                  </span>
                  <button
                    type="button"
                    data-testid={`copilot-toggle-rubric-dryrun-${idx}`}
                    onClick={() => setOpenDryRunIdx(openDryRunIdx === idx ? null : idx)}
                    className="inline-flex items-center gap-1 rounded-lg border border-outline-variant bg-background px-2 py-0.5 text-[11px] font-semibold text-on-surface hover:bg-surface-container-low cursor-pointer"
                  >
                    <FlaskConical className="h-3 w-3 text-primary" aria-hidden="true" />
                    <span>Chạy thử Rubric</span>
                  </button>
                </div>
              )}
            </div>

            <textarea
              rows={2}
              data-testid={`copilot-edit-question-prompt-${idx}`}
              aria-label={`Nội dung câu hỏi tầng ${String(q.depth_tier ?? idx + 1)}`}
              value={String(q.prompt ?? '')}
              onChange={(e) => updateQuestion(idx, { prompt: e.target.value })}
              className="w-full rounded-lg border border-outline-variant bg-background px-2.5 py-1.5 text-xs text-on-surface focus:border-primary focus:outline-none"
            />

            {opts && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {Object.entries(opts).map(([k, v]) => (
                  <label key={k} className="flex items-center gap-1.5 rounded bg-background px-2 py-1 text-[11px]">
                    <span className="font-mono font-bold text-primary shrink-0">{k}:</span>
                    <input
                      type="text"
                      value={v}
                      onChange={(e) =>
                        updateQuestion(idx, { options: { ...opts, [k]: e.target.value } })
                      }
                      className="w-full bg-transparent text-on-surface focus:outline-none"
                    />
                  </label>
                ))}
              </div>
            )}

            {criteria.length > 0 && rub && (
              <div className="space-y-2 pt-2 border-t border-outline-variant/60">
                {criteria.map((c, cIdx) => {
                  const kwText = Array.isArray(c.required_keywords)
                    ? c.required_keywords.join(', ')
                    : ''
                  return (
                    <div key={cIdx} className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-center text-[11px]">
                      <input
                        type="text"
                        aria-label={`Tên tiêu chí ${cIdx + 1} câu ${idx + 1}`}
                        value={String(c.name ?? '')}
                        onChange={(e) => updateCriterion(idx, cIdx, { name: e.target.value })}
                        className="sm:col-span-5 rounded border border-outline-variant bg-background px-2 py-1 text-on-surface"
                      />
                      <input
                        type="number"
                        step="0.05"
                        min="0.05"
                        max="1"
                        aria-label={`Trọng số tiêu chí ${cIdx + 1} câu ${idx + 1}`}
                        value={Number(c.weight ?? 0)}
                        onChange={(e) =>
                          updateCriterion(idx, cIdx, { weight: Number(e.target.value) })
                        }
                        className="sm:col-span-2 rounded border border-outline-variant bg-background px-2 py-1 font-mono text-primary"
                      />
                      <input
                        type="text"
                        aria-label={`Từ khóa tiêu chí ${cIdx + 1} câu ${idx + 1}`}
                        value={kwText}
                        onChange={(e) =>
                          updateCriterion(idx, cIdx, {
                            required_keywords: e.target.value
                              .split(',')
                              .map((s) => s.trim())
                              .filter(Boolean),
                          })
                        }
                        placeholder="keyword1, keyword2"
                        className="sm:col-span-5 rounded border border-outline-variant bg-background px-2 py-1 font-mono text-on-surface-variant"
                      />
                    </div>
                  )
                })}

                <label className="block text-[11px] font-medium text-on-surface-variant">
                  Đáp án chuẩn tham chiếu
                  <textarea
                    rows={2}
                    value={String(rub.reference_explanation ?? '')}
                    onChange={(e) =>
                      updateQuestion(idx, {
                        rubric: { ...rub, reference_explanation: e.target.value },
                      })
                    }
                    className="mt-1 w-full rounded border border-outline-variant bg-background px-2 py-1 text-xs text-on-surface"
                  />
                </label>

                {(openDryRunIdx === idx || dryRes || dryErr) && (
                  <div className="rounded-lg border border-outline-variant bg-surface-container-low/60 p-2.5 space-y-2">
                    <textarea
                      rows={2}
                      data-testid={`copilot-rubric-sample-input-${idx}`}
                      value={sampleAnswers[idx] ?? String(rub.reference_explanation ?? '')}
                      onChange={(e) =>
                        setSampleAnswers((prev) => ({ ...prev, [idx]: e.target.value }))
                      }
                      placeholder="Nhập câu trả lời mẫu để kiểm thử bộ chấm Rubric..."
                      className="w-full rounded border border-outline-variant bg-surface-bright px-2 py-1 text-xs text-on-surface"
                    />
                    <button
                      type="button"
                      disabled={runningIdx === idx}
                      data-testid={`copilot-dryrun-rubric-btn-${idx}`}
                      onClick={() => void handleRunRubricDryRun(idx)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-brand hover:bg-brand-soft text-on-brand px-3 py-1 text-[11px] font-semibold disabled:opacity-45 cursor-pointer"
                    >
                      {runningIdx === idx ? (
                        <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                      ) : (
                        <FlaskConical className="h-3 w-3" aria-hidden="true" />
                      )}
                      <span>Chạy Dry-Run chấm thử</span>
                    </button>

                    {dryErr && (
                      <div className="rounded border border-error/35 bg-error-container px-2.5 py-1.5 text-[11px] text-error">
                        {dryErr}
                      </div>
                    )}

                    {dryRes && (
                      <div
                        data-testid="copilot-rubric-dryrun-result"
                        className={`rounded-lg border px-3 py-2 text-[11px] space-y-1 ${
                          dryRes.passed
                            ? 'border-primary/35 bg-primary-container/40 text-on-primary-container'
                            : 'border-error/35 bg-error-container text-error'
                        }`}
                      >
                        <div className="flex items-center justify-between font-semibold">
                          <span className="inline-flex items-center gap-1">
                            {dryRes.passed ? (
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            Điểm: {Math.round(dryRes.rubric_score * 100)}% ({dryRes.passed ? 'ĐẠT' : 'CHƯA ĐẠT'})
                          </span>
                          <span className="font-mono text-[10px]">{dryRes.grader_source}</span>
                        </div>
                        <p>{dryRes.tutor_summary}</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

interface CopilotLabInlineEditorProps {
  lab: Record<string, unknown>
  onChangeLab: (next: Record<string, unknown>) => void
}

export function CopilotLabInlineEditor({ lab, onChangeLab }: CopilotLabInlineEditorProps) {
  const [running, setRunning] = useState(false)
  const [dryErr, setDryErr] = useState<string | null>(null)
  const [dryRes, setDryRes] = useState<{
    verified: boolean
    solution_passed: boolean
    starter_failed: boolean
    runtime_ms: number
    passed_tests: number
    total_tests: number
  } | null>(null)

  const labCfg = (lab.lab_config && typeof lab.lab_config === 'object'
    ? lab.lab_config
    : {}) as Record<string, unknown>
  const labType = String(lab.lab_type ?? 'code_fix') as EngineeringLabType
  const isReviewLab = labType === 'pr_review' || labType === 'incident_triage'

  const artifactLinesText = Array.isArray(labCfg.artifact_lines)
    ? (labCfg.artifact_lines as string[]).join('\n')
    : ''
  const buggyLinesText = Array.isArray(labCfg.buggy_lines)
    ? (labCfg.buggy_lines as number[]).join(', ')
    : ''
  const rootCauseOptions = Array.isArray(labCfg.root_cause_options)
    ? (labCfg.root_cause_options as Array<Record<string, unknown>>)
    : []

  const handleDryRunLab = async () => {
    setRunning(true)
    setDryErr(null)
    setDryRes(null)
    try {
      const testCases = Array.isArray(lab.test_cases)
        ? lab.test_cases.map((tc, i) => {
            const item = (tc ?? {}) as Record<string, unknown>
            return {
              name: String(item.name ?? `case_${i + 1}`),
              call: String(item.call ?? ''),
              expected: item.expected,
              is_hidden: Boolean(item.is_hidden),
            }
          })
        : []
      const res = await apiExpertDryRunCodeChallenge({
        title: String(lab.title ?? 'Engineering Lab'),
        language: (String(lab.language ?? 'python') as CodeLanguage),
        lab_type: labType,
        lab_config: isReviewLab ? labCfg : undefined,
        prompt: String(lab.prompt ?? ''),
        buggy_starter_code: String(lab.buggy_starter_code ?? ''),
        solution_code: String(lab.solution_code ?? ''),
        test_cases: testCases,
        timeout_ms: Number(lab.timeout_ms ?? 3000),
        memory_limit_mb: Number(lab.memory_limit_mb ?? 128),
        setup_sql: typeof lab.setup_sql === 'string' ? lab.setup_sql : undefined,
      })
      setDryRes(res)
    } catch (err) {
      setDryErr(err instanceof Error ? err.message : 'Lỗi chạy thử Engineering Lab')
    } finally {
      setRunning(false)
    }
  }

  return (
    <div
      className="space-y-3 rounded-xl border border-outline-variant bg-surface-bright p-4 text-xs"
      data-testid="copilot-panel-lab"
    >
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
        <label className="sm:col-span-8 block font-semibold text-on-surface-variant">
          Tiêu đề Engineering Lab
          <input
            type="text"
            data-testid="copilot-edit-lab-title"
            value={String(lab.title ?? '')}
            onChange={(e) => onChangeLab({ ...lab, title: e.target.value })}
            className="mt-1 w-full rounded-lg border border-outline-variant bg-background px-2.5 py-1.5 text-xs font-semibold text-on-surface"
          />
        </label>
        <div className="sm:col-span-4 flex items-center justify-end gap-2">
          <span className="rounded-full bg-surface-container-low border border-outline-variant px-2.5 py-1 font-mono text-[11px]">
            {labType} · {String(lab.language ?? 'python')}
          </span>
        </div>
      </div>

      <label className="block font-semibold text-on-surface-variant">
        Đề bài &amp; Bối cảnh Lab
        <textarea
          rows={3}
          data-testid="copilot-edit-lab-prompt"
          value={String(lab.prompt ?? '')}
          onChange={(e) => onChangeLab({ ...lab, prompt: e.target.value })}
          className="mt-1 w-full rounded-lg border border-outline-variant bg-background px-2.5 py-1.5 text-xs font-normal text-on-surface"
        />
      </label>

      {isReviewLab ? (
        <div className="space-y-2.5">
          <label className="block font-semibold text-on-surface-variant">
            Nội dung Artifact / PR Diff / Log (mỗi dòng 1 câu)
            <textarea
              rows={6}
              value={artifactLinesText}
              onChange={(e) =>
                onChangeLab({
                  ...lab,
                  lab_config: { ...labCfg, artifact_lines: e.target.value.split('\n') },
                })
              }
              className="mt-1 w-full rounded-lg bg-obsidian border border-obsidian-border p-2.5 font-mono text-[11px] font-normal text-obsidian-ink"
            />
          </label>
          <label className="block font-semibold text-on-surface-variant">
            Dòng chứa lỗi (1-based, cách nhau dấu phẩy)
            <input
              type="text"
              value={buggyLinesText}
              onChange={(e) =>
                onChangeLab({
                  ...lab,
                  lab_config: {
                    ...labCfg,
                    buggy_lines: e.target.value
                      .split(',')
                      .map((n) => Number(n.trim()))
                      .filter((n) => Number.isInteger(n) && n > 0),
                  },
                })
              }
              className="mt-1 w-48 rounded-lg border border-outline-variant bg-background px-2.5 py-1 font-mono text-xs text-on-surface"
            />
          </label>
          {rootCauseOptions.length > 0 && (
            <div className="rounded-lg bg-background border border-outline-variant p-2.5 space-y-1 text-[11px]">
              <span className="font-semibold text-on-surface-variant block">
                Nguyên nhân gốc ({rootCauseOptions.length} lựa chọn):
              </span>
              {rootCauseOptions.map((o, i) => (
                <div key={i} className="text-on-surface">
                  <span className="font-mono text-primary mr-1.5">{String(o.id ?? i)}</span>
                  <span>{String(o.label ?? '')}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="block font-semibold text-on-surface-variant">
            Starter Code (Có lỗi)
            <textarea
              rows={7}
              value={String(lab.buggy_starter_code ?? '')}
              onChange={(e) => onChangeLab({ ...lab, buggy_starter_code: e.target.value })}
              className="mt-1 w-full rounded-lg bg-obsidian border border-obsidian-border p-2.5 font-mono text-[11px] font-normal text-obsidian-ink"
            />
          </label>
          <label className="block font-semibold text-on-surface-variant">
            Solution Code (Chuẩn)
            <textarea
              rows={7}
              value={String(lab.solution_code ?? '')}
              onChange={(e) => onChangeLab({ ...lab, solution_code: e.target.value })}
              className="mt-1 w-full rounded-lg bg-obsidian border border-obsidian-border p-2.5 font-mono text-[11px] font-normal text-obsidian-accent"
            />
          </label>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-outline-variant/60">
        <button
          type="button"
          disabled={running}
          data-testid="copilot-dryrun-lab-btn"
          onClick={() => void handleDryRunLab()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-brand hover:bg-brand-soft text-on-brand px-3.5 py-1.5 text-xs font-semibold disabled:opacity-45 cursor-pointer"
        >
          {running ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>{running ? 'Đang kiểm chứng Lab...' : 'Chạy Dry-Run Lab ngay trong Staging'}</span>
        </button>

        {Array.isArray(lab.test_cases) && !isReviewLab && (
          <span className="font-mono text-[11px] text-outline">
            {lab.test_cases.length} test cases
          </span>
        )}
      </div>

      {dryErr && (
        <div
          data-testid="copilot-lab-dryrun-result"
          className="rounded-lg border border-error/35 bg-error-container px-3 py-2 text-[11px] text-error font-medium"
        >
          {dryErr}
        </div>
      )}

      {dryRes && (
        <div
          data-testid="copilot-lab-dryrun-result"
          className={`rounded-lg border px-3 py-2 text-[11px] flex flex-wrap items-center justify-between gap-2 ${
            dryRes.verified
              ? 'border-primary/35 bg-primary-container/40 text-on-primary-container'
              : 'border-error/35 bg-error-container text-error'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 font-semibold">
            {dryRes.verified ? (
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <XCircle className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {dryRes.verified ? 'ĐẠT kiểm chứng' : 'CHƯA ĐẠT kiểm chứng'} · Solution:{' '}
              {dryRes.solution_passed ? 'PASS' : 'FAIL'} · Starter:{' '}
              {dryRes.starter_failed ? 'FAIL (chuẩn)' : 'PASS (cần sửa)'}
            </span>
          </span>
          <span className="font-mono">
            {dryRes.passed_tests}/{dryRes.total_tests} tests · {dryRes.runtime_ms}ms
          </span>
        </div>
      )}
    </div>
  )
}
