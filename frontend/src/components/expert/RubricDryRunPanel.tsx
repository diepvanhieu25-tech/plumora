import type { ReactNode } from 'react'
import { CheckCircle2, Loader2, Play, RotateCcw, XCircle } from 'lucide-react'
import type { ExpertRubricDryRunResponse } from '../../types/expert'

export interface RubricDryRunPanelProps {
  depthTier: number
  sampleAnswer: string
  onSampleAnswerChange: (val: string) => void
  dryRunning: boolean
  canRun: boolean
  dryRunResult: ExpertRubricDryRunResponse | null
  onRun: () => void
  onClearResult?: () => void
}

function formatGraderSource(source: string): string {
  const s = (source || '').trim().toLowerCase()
  if (s === 'deterministic_fallback' || s === 'deterministic_rubric') {
    return 'Bộ chấm Từ khóa Rubric (Fallback)'
  }
  if (s.includes('llm') || s.includes('gemini')) {
    return 'AI Chấm Rubric (LLM)'
  }
  return source || 'Bộ chấm Rubric'
}

function renderInlineCode(text: string): ReactNode {
  if (!text || !text.includes('`')) return text
  const parts = text.split(/(`[^`]+`)/g)
  return parts.map((part, idx) => {
    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      return (
        <code
          key={idx}
          className="px-1 py-0.5 rounded bg-surface-container font-mono text-[11px] text-on-surface"
        >
          {part.slice(1, -1)}
        </code>
      )
    }
    return <span key={idx}>{part}</span>
  })
}

export function RubricDryRunPanel({
  depthTier,
  sampleAnswer,
  onSampleAnswerChange,
  dryRunning,
  canRun,
  dryRunResult,
  onRun,
  onClearResult,
}: RubricDryRunPanelProps) {
  const tierThresholdPct = depthTier >= 5 ? 75 : depthTier === 4 ? 65 : 60
  const scorePct = dryRunResult ? Math.round(dryRunResult.rubric_score * 100) : 0
  const passedByTier = scorePct >= tierThresholdPct

  return (
    <div
      className="p-4 rounded-xl bg-primary-container/35 border border-primary/30 space-y-3"
      data-testid="live-rubric-dry-run-panel"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-semibold text-on-primary-container">
            Kiểm thử Bộ chấm Rubric Trực tiếp (Live Rubric Dry-Run)
          </h3>
          <p className="text-[11px] text-on-surface-variant">
            Kiểm tra nhanh điểm số và mức độ khớp từ khóa trên câu trả lời mẫu theo ngưỡng Tầng {depthTier} (&ge;{tierThresholdPct}%).
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {sampleAnswer.trim() && (
            <button
              type="button"
              onClick={() => {
                onSampleAnswerChange('')
                onClearResult?.()
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-outline-variant bg-surface-bright hover:bg-surface-container-low text-[11px] font-semibold text-on-surface-variant cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              <span>Xóa</span>
            </button>
          )}
          <button
            type="button"
            disabled={dryRunning || !canRun}
            onClick={onRun}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-primary hover:bg-primary-dim disabled:opacity-45 text-on-primary text-xs font-bold cursor-pointer"
          >
            {dryRunning ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{dryRunning ? 'Đang chấm thử...' : 'Chạy thử Bộ chấm'}</span>
          </button>
        </div>
      </div>

      <div className="space-y-1">
        <textarea
          rows={4}
          aria-label="Câu trả lời mẫu để chạy thử bộ chấm Rubric"
          value={sampleAnswer}
          onChange={(e) => onSampleAnswerChange(e.target.value)}
          placeholder="Nhập thử câu trả lời mẫu của học viên để kiểm tra điểm số và từ khóa khớp..."
          className="w-full rounded-xl border border-primary/30 bg-surface-bright p-3 text-xs leading-relaxed text-on-surface focus:border-primary focus:outline-none resize-y"
        />
        <div className="flex justify-end text-[10px] font-mono text-outline tabular-nums">
          {sampleAnswer.trim().length} ký tự
        </div>
      </div>

      {dryRunResult && (
        <div
          data-testid="live-rubric-dry-run-result"
          className="p-4 rounded-xl bg-surface-bright border border-outline-variant space-y-3.5 text-xs bo-subtab-enter"
        >
          {/* Score Summary Header */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-xs font-semibold text-on-surface-variant">Điểm chấm thử</span>
                <span
                  className={`text-2xl font-bold font-mono tabular-nums ${
                    passedByTier ? 'text-primary' : 'text-error'
                  }`}
                >
                  {scorePct}%
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                    passedByTier
                      ? 'bg-primary-container text-primary'
                      : 'bg-error-container text-error'
                  }`}
                >
                  {passedByTier ? (
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {passedByTier
                      ? `ĐẠT NGƯỠNG (>= ${tierThresholdPct}%)`
                      : `CHƯA ĐẠT (< ${tierThresholdPct}%)`}
                  </span>
                </span>
              </div>

              <span className="px-2.5 py-1 rounded-lg bg-surface-container-low border border-outline-variant/80 text-[11px] font-medium text-on-surface-variant">
                {formatGraderSource(dryRunResult.grader_source)} · Ngưỡng Tầng {depthTier}: {tierThresholdPct}%
              </span>
            </div>

            {/* Visual Progress Bar + Threshold Marker */}
            <div className="relative h-2 w-full rounded-full bg-surface-container overflow-hidden">
              <div
                className={`h-full rounded-full transition-[width] duration-300 ${
                  passedByTier ? 'bg-primary' : 'bg-error'
                }`}
                style={{ width: `${Math.max(4, Math.min(100, scorePct))}%` }}
              />
              <div
                aria-hidden="true"
                title={`Ngưỡng đạt Tầng ${depthTier}: ${tierThresholdPct}%`}
                className="absolute top-0 bottom-0 w-0.5 bg-on-surface/50"
                style={{ left: `${tierThresholdPct}%` }}
              />
            </div>
          </div>

          {/* Tutor Summary Callout */}
          <div className="rounded-xl bg-surface-container-low/80 border border-outline-variant/70 px-3.5 py-2.5 text-xs leading-relaxed text-on-surface-variant break-words">
            {renderInlineCode(dryRunResult.tutor_summary)}
          </div>

          {/* Structured Criterion Result Cards */}
          <div className="space-y-2.5">
            {dryRunResult.criteria_results.map((cr, idx) => {
              const critPct = Math.round((cr.score ?? 0) * 100)
              const weightPct = Math.round((cr.weight ?? 0) * 100)
              const matched = cr.matched_keywords ?? []
              const missing = cr.missing_keywords ?? []
              const pillTone =
                critPct >= 70
                  ? 'bg-primary-container text-primary'
                  : critPct >= 40
                    ? 'bg-ai-sunlit-bg text-ai-sunlit-text border border-ai-sunlit-border/40'
                    : 'bg-error-container text-error'

              return (
                <div
                  key={idx}
                  className="p-3 rounded-xl border border-outline-variant/80 bg-surface-container-low/55 space-y-2"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="text-xs font-semibold text-on-surface leading-snug break-words flex-1 min-w-0">
                      {renderInlineCode(cr.name)}
                    </div>
                    <div className="shrink-0 flex items-center gap-1.5 font-mono text-[11px] tabular-nums">
                      <span className="px-2 py-0.5 rounded-md bg-surface-bright border border-outline-variant text-outline">
                        Trọng số {weightPct}%
                      </span>
                      <span className={`px-2 py-0.5 rounded-md font-bold ${pillTone}`}>
                        {critPct}%
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1.5 text-[11px]">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-primary shrink-0">Đã khớp:</span>
                      {matched.length > 0 ? (
                        matched.map((kw, kIdx) => (
                          <span
                            key={kIdx}
                            className="px-2 py-0.5 rounded-md bg-primary-container/80 text-on-primary-container font-mono break-all"
                          >
                            {kw}
                          </span>
                        ))
                      ) : (
                        <span className="text-outline italic">Chưa khớp từ khóa nào</span>
                      )}
                    </div>

                    {missing.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-tertiary shrink-0">Còn thiếu:</span>
                        {missing.map((kw, mIdx) => (
                          <span
                            key={mIdx}
                            className="px-2 py-0.5 rounded-md bg-ai-sunlit-bg text-ai-sunlit-text border border-ai-sunlit-border/50 font-mono break-all"
                          >
                            {kw}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {critPct < 100 && cr.socratic_hint && (
                    <p className="pt-1 border-t border-outline-variant/50 text-[11px] italic text-on-surface-variant leading-relaxed break-words">
                      Gợi ý bổ sung: {renderInlineCode(cr.socratic_hint)}
                    </p>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
