import type { RefObject } from 'react'
import { AlertTriangle, ArrowRight, Check, CheckCircle2, XCircle } from 'lucide-react'
import type { EngineeringLabReviewSubmitResponse } from '../../types'

interface ReviewLabFeedbackCardProps {
  feedbackRef: RefObject<HTMLDivElement | null>
  reviewResult: EngineeringLabReviewSubmitResponse
  feedbackHeading: string
  canOpenOutcome: boolean
  onOpenOutcomeView?: () => void
  onBackToRoadmap?: () => void
}

export function ReviewLabFeedbackCard({
  feedbackRef,
  reviewResult,
  feedbackHeading,
  canOpenOutcome,
  onOpenOutcomeView,
  onBackToRoadmap,
}: ReviewLabFeedbackCardProps) {
  return (
    <div
      ref={feedbackRef}
      data-testid="review-lab-feedback"
      className="p-4 space-y-3 bg-surface-container-low/40"
    >
      <div
        className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
          reviewResult.passed
            ? 'bg-primary-container/50 border-primary/40'
            : 'bg-ai-sunlit-bg border-ai-sunlit-border'
        }`}
      >
        <div className="flex items-center gap-2">
          {reviewResult.passed ? (
            <CheckCircle2 className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-tertiary shrink-0" aria-hidden="true" />
          )}
          <div>
            <p className="text-xs font-bold text-on-surface">
              {feedbackHeading}: {Math.round(reviewResult.total_score * 100)}%{' '}
              {reviewResult.passed ? '(ĐẠT)' : '(CHƯA ĐẠT — cần >= 75%)'}
            </p>
            <div
              data-testid="review-score-bars"
              className="mt-2 grid grid-cols-1 sm:grid-cols-3 gap-2 min-w-[260px]"
            >
              {[
                { label: 'Khoanh vùng dòng (35%)', pct: Math.round(reviewResult.line_score * 100) },
                { label: 'Nguyên nhân gốc (25%)', pct: Math.round(reviewResult.cause_score * 100) },
                { label: 'Giải pháp kỹ thuật (40%)', pct: Math.round(reviewResult.rubric_score * 100) },
              ].map((part) => (
                <div key={part.label} className="rounded-lg bg-surface-bright/85 border border-outline-variant/60 px-2.5 py-1.5 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-on-surface-variant">{part.label}</span>
                    <span className="font-mono font-bold text-on-surface tabular-nums">{part.pct}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-surface-container-highest overflow-hidden">
                    <div
                      className={`h-full rounded-full ${part.pct >= 75 ? 'bg-primary' : 'bg-tertiary'}`}
                      style={{ width: part.pct > 0 ? `${Math.max(4, part.pct)}%` : '0%' }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] text-on-surface-variant">
              <span>Chú giải dòng:</span>
              <span className="inline-flex items-center gap-1 text-primary font-semibold">
                <span className="w-2 h-2 rounded-full bg-primary inline-block" aria-hidden="true" />
                <span>Xanh lá = Chấm đúng</span>
              </span>
              <span className="inline-flex items-center gap-1 text-error font-semibold">
                <span className="w-2 h-2 rounded-full bg-error inline-block" aria-hidden="true" />
                <span>Đỏ = Chọn thừa</span>
              </span>
              {reviewResult.passed && (
                <span className="inline-flex items-center gap-1 text-tertiary font-semibold">
                  <span className="w-2 h-2 rounded-full bg-tertiary inline-block" aria-hidden="true" />
                  <span>Vàng cam = Bỏ sót</span>
                </span>
              )}
            </div>
          </div>
        </div>
        {reviewResult.passed && canOpenOutcome && onOpenOutcomeView && (
          <button
            type="button"
            data-testid="open-lab-outcome-btn"
            onClick={onOpenOutcomeView}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-primary hover:bg-primary-dim text-on-primary text-xs font-semibold cursor-pointer transition-colors"
          >
            <span>Hoàn tất &amp; Xem bước tiếp theo</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
        {reviewResult.passed && !canOpenOutcome && onBackToRoadmap && (
          <button
            type="button"
            data-testid="review-passed-back-roadmap-btn"
            onClick={onBackToRoadmap}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-outline-variant bg-surface-bright hover:border-brand text-on-surface text-xs font-semibold cursor-pointer transition-colors"
          >
            <span>Về bản đồ lộ trình</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="rounded-xl border border-outline-variant bg-surface-bright p-3.5 space-y-2.5">
        {reviewResult.grader_source && reviewResult.grader_source !== 'llm_rubric' && (
          <div
            role="note"
            data-testid="review-lab-fallback-notice"
            className="rounded-lg border border-ai-sunlit-border/60 bg-ai-sunlit-bg px-3 py-2 text-xs text-ai-sunlit-text leading-relaxed"
          >
            Hệ thống đang chấm bằng bộ tiêu chí dự phòng (AI bên ngoài tạm thời bận hoặc quá thời gian phản hồi). Điểm số và tiến trình học của bạn vẫn được lưu bình thường.
          </div>
        )}
        <p className="text-xs font-semibold text-on-surface">
          Nhận xét gia sư AI: {reviewResult.tutor_feedback.summary}
        </p>
        <div className="space-y-1.5">
          {reviewResult.tutor_feedback.criteria_results.map((cr, idx) => (
            <div
              key={`${cr.name}-${idx}`}
              className="p-2.5 rounded-lg bg-surface-container-low text-xs space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-on-surface flex items-center gap-1.5">
                  {cr.score >= 0.75 ? (
                    <Check className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                  ) : (
                    <XCircle className="w-3.5 h-3.5 text-error" aria-hidden="true" />
                  )}
                  {cr.name}
                </span>
                <span className="font-mono font-bold text-primary tabular-nums">
                  {Math.round(cr.score * 100)}%
                </span>
              </div>
              {(cr.feedback || cr.socratic_hint) && (
                <p className="text-on-surface-variant">{cr.feedback ?? cr.socratic_hint}</p>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
