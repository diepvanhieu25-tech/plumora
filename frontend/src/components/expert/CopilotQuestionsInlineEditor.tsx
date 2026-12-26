import { useEffect, useState } from 'react'
import { CheckCircle2, FlaskConical, Loader2, XCircle } from 'lucide-react'
import { apiExpertRubricDryRun } from '../../api'
import type { ExpertRubricDryRunResponse } from '../../types/expert'

interface CopilotQuestionsInlineEditorProps {
  questions: Array<Record<string, unknown>>
  draftVersionKey?: string | number
  onChangeQuestions: (next: Array<Record<string, unknown>>) => void
}

function parseKeywords(raw: string): string[] {
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}

export function CopilotQuestionsInlineEditor({
  questions,
  draftVersionKey = 0,
  onChangeQuestions,
}: CopilotQuestionsInlineEditorProps) {
  const [openDryRunIdx, setOpenDryRunIdx] = useState<number | null>(null)
  const [sampleAnswers, setSampleAnswers] = useState<Record<number, string>>({})
  const [runningIdx, setRunningIdx] = useState<number | null>(null)
  const [dryRunResults, setDryRunResults] = useState<Record<number, ExpertRubricDryRunResponse>>({})
  const [dryRunErrors, setDryRunErrors] = useState<Record<number, string>>({})
  const [rawKeywords, setRawKeywords] = useState<Record<string, string>>({})

  useEffect(() => {
    setDryRunResults({})
    setDryRunErrors({})
    setSampleAnswers({})
    setRawKeywords({})
    setOpenDryRunIdx(null)
  }, [draftVersionKey])

  const clearDryRunAt = (idx: number) => {
    setDryRunResults((prev) => {
      if (!(idx in prev)) return prev
      const copy = { ...prev }
      delete copy[idx]
      return copy
    })
    setDryRunErrors((prev) => {
      if (!(idx in prev)) return prev
      const copy = { ...prev }
      delete copy[idx]
      return copy
    })
  }

  const updateQuestion = (idx: number, patch: Record<string, unknown>) => {
    clearDryRunAt(idx)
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
    clearDryRunAt(idx)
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
                    data-testid={`copilot-rubric-weight-badge-${idx}`}
                    className={`rounded px-2 py-0.5 font-mono text-[11px] font-semibold ${
                      Math.abs(weightSum - 1.0) <= 1e-4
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
                  const kwKey = `${idx}:${cIdx}`
                  const kwText =
                    kwKey in rawKeywords
                      ? rawKeywords[kwKey]
                      : Array.isArray(c.required_keywords)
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
                        onChange={(e) => {
                          const raw = e.target.value
                          setRawKeywords((prev) => ({ ...prev, [kwKey]: raw }))
                          updateCriterion(idx, cIdx, { required_keywords: parseKeywords(raw) })
                        }}
                        onBlur={() => {
                          setRawKeywords((prev) => {
                            if (!(kwKey in prev)) return prev
                            const copy = { ...prev }
                            delete copy[kwKey]
                            return copy
                          })
                        }}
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
