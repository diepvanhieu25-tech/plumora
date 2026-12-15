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
            <p className="text-[11px] text-on-surface-variant font-mono">
              Dòng lỗi: {Math.round(reviewResult.line_score * 100)}% · Nguyên nhân:{' '}
              {Math.round(reviewResult.cause_score * 100)}% · Giải pháp:{' '}
              {Math.round(reviewResult.rubric_score * 100)}%
            </p>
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
            <span>Quay lại lộ trình</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="rounded-xl border border-outline-variant bg-surface-bright p-3.5 space-y-2.5">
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
