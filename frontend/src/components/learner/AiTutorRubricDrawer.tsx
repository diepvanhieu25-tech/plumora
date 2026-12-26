import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import {
  Brain,
  CheckCircle2,
  History,
  Lightbulb,
  ThumbsUp,
  X,
  XCircle,
} from 'lucide-react'
import { SlideActionButton } from '../ui/SlideActionButton'
import type { TutorFeedbackOut, UpdatedCompetencyOut } from '../../types'
import { formatNextReviewCountdown } from '../../utils/learningUiFormatters'

interface AiTutorRubricDrawerProps {
  isOpen: boolean
  onClose: () => void
  conceptTitle: string
  graderSource: string
  stepScore: number
  tutorFeedback: TutorFeedbackOut | null
  updatedCompetency: UpdatedCompetencyOut | null
  hasNextStep?: boolean
  nextTierNumber?: number | null
  onCompleteAndReturn: () => void
}

export function AiTutorRubricDrawer({
  isOpen,
  onClose,
  conceptTitle,
  graderSource,
  stepScore,
  tutorFeedback,
  updatedCompetency,
  hasNextStep = false,
  nextTierNumber = null,
  onCompleteAndReturn,
}: AiTutorRubricDrawerProps) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    if (!isOpen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null
    closeBtnRef.current?.focus()

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCloseRef.current()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', handleKeyDown)
      previouslyFocused?.focus()
    }
  }, [isOpen])

  if (!isOpen) return null

  const scorePct = Math.round(stepScore * 100)
  const retentionPct = updatedCompetency
    ? Math.round(updatedCompetency.retention_ebbinghaus * 100)
    : 100
  const stabilityBefore = updatedCompetency?.stability_s_before
  const stabilityAfter = updatedCompetency?.stability_s_after ?? updatedCompetency?.stability_s ?? 3.0
  const nextReviewLabel = formatNextReviewCountdown(
    updatedCompetency?.next_review_due_at,
    retentionPct < 60,
  )

  const criteriaList = tutorFeedback?.criteria_results ?? []
  const isLlm = graderSource === 'llm_rubric'
  const showFallbackNotice = !isLlm && graderSource !== 'deterministic_mcq' && graderSource !== ''

  const drawerContent = (
    <div
      className="pl-backdrop-enter fixed inset-0 z-[75] flex justify-end bg-inverse-surface/45 backdrop-blur-[1.5px]"
      role="dialog"
      aria-modal="true"
      aria-label="Nhận xét từ Gia sư AI và Biểu điểm"
      data-testid="scr14-ai-tutor-drawer"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="pl-drawer-enter w-full max-w-2xl bg-surface-bright text-on-surface h-full shadow-2xl border-l border-ai-border flex flex-col">
        {/* Top Drawer Pure Botanical Header */}
        <div className="px-6 py-4 border-b border-ai-border flex items-center justify-between bg-ai-container">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className="w-10 h-10 rounded-2xl bg-ai-accent text-on-ai-accent flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <Brain className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-headline font-semibold text-on-ai-container">
                Gia sư AI · Chấm bài &amp; Gợi mở
              </h2>
              <p className="text-xs text-ai-ink mt-0.5 truncate">
                Chủ đề: <strong className="text-on-ai-container">{conceptTitle}</strong>
              </p>
            </div>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center p-2 rounded-full text-on-ai-container hover:bg-ai-accent/10 cursor-pointer transition-colors"
            aria-label="Đóng ngăn kéo Gia sư AI"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Clean Single-Column Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* 1. Compact Score & Memory Strip */}
          <div className="pl-bento-card p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-ai-container border border-ai-border text-on-ai-container">
                  <Brain className="w-3.5 h-3.5 text-ai-ink" aria-hidden="true" />
                  <span>{isLlm ? 'Phân tích ngữ nghĩa bởi Gia sư AI' : 'Đánh giá theo Rubric chuẩn'}</span>
                </span>
                <p className="text-xs text-on-surface-variant">
                  {updatedCompetency
                    ? `Mức hiểu: ${updatedCompetency.depth_label} (${Math.round(updatedCompetency.depth_level_norm * 100)}%)`
                    : 'Kết quả bước đánh giá vừa nộp'}
                </p>
              </div>

              <div className="flex items-center gap-3 bg-chart-tint-1 px-4 py-2 rounded-2xl border border-primary/20">
                <div>
                  <span className="text-[10px] font-semibold text-on-surface-variant block">
                    Điểm bước này
                  </span>
                  <span className="text-xl font-bold text-primary font-mono tabular-nums">
                    {scorePct} / 100
                  </span>
                </div>
                <span
                  className={`text-[11px] font-semibold px-2.5 py-1 rounded-full ${
                    scorePct >= 75 ? 'bg-primary text-on-primary' : 'bg-tertiary text-on-tertiary'
                  }`}
                >
                  {scorePct >= 75 ? 'Đạt chuẩn' : 'Cần bổ sung'}
                </span>
              </div>
            </div>

            {showFallbackNotice && (
              <div
                role="note"
                data-testid="rubric-fallback-notice"
                className="rounded-xl bg-ai-sunlit-bg border border-ai-sunlit-border/50 px-3.5 py-2.5 text-xs text-ai-sunlit-text leading-relaxed"
              >
                Trợ lý AI đang bận tạm thời hoặc câu trả lời quá ngắn nên hệ thống chấm theo <strong>Rubric chuẩn</strong>. Điểm số vẫn được ghi nhận bình thường.
              </div>
            )}

            <div className="pt-2.5 border-t border-surface-container flex flex-wrap items-center justify-between gap-2 text-xs text-on-surface-variant">
              <span className="inline-flex items-center gap-1.5">
                <Brain className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                Độ nhớ: <strong className="font-mono text-on-surface">{retentionPct}%</strong>
                {stabilityBefore != null && Math.abs(stabilityAfter - stabilityBefore) >= 0.05
                  ? ` (${stabilityBefore.toFixed(1)} → ${stabilityAfter.toFixed(1)} ngày)`
                  : ` (${stabilityAfter.toFixed(1)} ngày)`}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <History className="w-3.5 h-3.5 text-secondary" aria-hidden="true" />
                Ôn tập: {nextReviewLabel}
              </span>
            </div>
          </div>

          {!tutorFeedback ? (
            <div className="p-4 rounded-xl bg-white border border-outline-variant/40 text-xs text-on-surface-variant">
              Chưa có nhận xét chi tiết cho bước này.
            </div>
          ) : (
            <>
              {/* 2. Concise Overall AI Tutor Summary */}
              <div className="rounded-2xl border border-ai-border bg-ai-container/80 p-4 flex items-start gap-3 text-xs leading-relaxed">
                <ThumbsUp className="w-4 h-4 text-ai-ink shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-1">
                  <span className="font-bold text-on-ai-container block">Nhận xét tổng quan từ Gia sư AI</span>
                  <p className="text-on-surface">{tutorFeedback.summary}</p>
                </div>
              </div>

              {/* 3. Non-Duplicated Criteria Breakdown */}
              <div className="pl-bento-card p-5 space-y-3">
                <h3 className="text-sm font-bold text-on-surface flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-primary" aria-hidden="true" />
                  <span>Bóc tách từng tiêu chí ({criteriaList.length})</span>
                </h3>

                <div className="space-y-2.5">
                  {criteriaList.map((c, idx) => {
                    const safeScore = Number.isFinite(c.score) ? c.score : 0
                    const safeWeight =
                      typeof c.weight === 'number' && Number.isFinite(c.weight)
                        ? c.weight
                        : 1 / Math.max(1, criteriaList.length)
                    const critPct = Math.round(safeScore * 100)
                    const passedCrit = safeScore >= 0.75
                    const weightPts = Math.round(safeWeight * 100)
                    const earnedPts = Math.round(safeScore * weightPts)
                    const matchedKws = c.matched_keywords ?? []
                    const missingKws = c.missing_keywords ?? []
                    const hintText = c.socratic_hint ?? c.feedback ?? null

                    return (
                      <div
                        key={`${c.name}-${idx}`}
                        className="p-3.5 rounded-xl bg-surface-container-low space-y-2"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex-1 space-y-1.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-on-surface">
                                {passedCrit ? (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
                                ) : (
                                  <XCircle className="w-3.5 h-3.5 text-tertiary shrink-0" aria-hidden="true" />
                                )}
                                <span>
                                  {idx + 1}. {c.name}
                                </span>
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  passedCrit
                                    ? 'bg-primary-container text-on-primary-container'
                                    : 'bg-ai-sunlit-bg text-tertiary border border-ai-sunlit-border/30'
                                }`}
                              >
                                {critPct}%
                              </span>
                            </div>

                            {matchedKws.length > 0 && (
                              <p className="text-xs text-primary">
                                Điểm đã nêu: <span className="font-semibold">{matchedKws.join(', ')}</span>
                              </p>
                            )}

                            {!passedCrit && hintText && (
                              <p className="text-xs text-ai-sunlit-text bg-ai-sunlit-bg border border-ai-sunlit-border/30 rounded-lg px-2.5 py-1.5 flex items-start gap-1.5">
                                <Lightbulb className="w-3.5 h-3.5 shrink-0 mt-0.5 text-tertiary" aria-hidden="true" />
                                <span>{hintText}</span>
                              </p>
                            )}

                            {!passedCrit && !hintText && missingKws.length > 0 && (
                              <p className="text-xs text-tertiary">
                                Khía cạnh cần bổ sung:{' '}
                                <span className="font-semibold">{missingKws.join(', ')}</span>
                              </p>
                            )}
                          </div>

                          <span
                            className={`text-xs font-bold font-mono shrink-0 tabular-nums ${
                              passedCrit ? 'text-primary' : 'text-tertiary'
                            }`}
                          >
                            {earnedPts}/{weightPts}
                          </span>
                        </div>

                        <div className="w-full h-1.5 bg-surface-container-highest rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              passedCrit ? 'bg-primary' : 'bg-tertiary'
                            }`}
                            style={{ width: critPct > 0 ? `${Math.max(4, critPct)}%` : '0%' }}
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Contextual Footer CTA */}
        <div className="px-6 py-4 border-t border-outline-variant bg-surface-bright flex flex-col sm:flex-row items-center justify-between gap-3">
          <span className="text-xs text-on-surface-variant">
            {hasNextStep
              ? 'Kết quả bước vừa rồi đã được ghi nhận vào tiến độ.'
              : 'Bạn có thể đóng khung này để xem tổng kết toàn phiên.'}
          </span>
          <SlideActionButton
            onClick={onCompleteAndReturn}
            className="w-full sm:w-auto py-2.5 px-6 text-xs sm:text-sm"
          >
            {hasNextStep
              ? nextTierNumber
                ? `Tiếp tục Tầng ${nextTierNumber}`
                : 'Tiếp tục bước kế tiếp'
              : 'Xem Tổng kết Phiên'}
          </SlideActionButton>
        </div>
      </div>
    </div>
  )

  return typeof document !== 'undefined'
    ? createPortal(<div data-portal="learner" className="contents">{drawerContent}</div>, document.body)
    : drawerContent
}
