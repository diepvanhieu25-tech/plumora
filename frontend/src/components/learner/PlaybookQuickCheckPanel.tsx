import { AlertCircle, BookOpen, CheckCircle2, Clock, ShieldCheck } from 'lucide-react'
import type { DiagramMicroCheck } from '../../types'
import { InlineMarkdownText } from './../ui/MarkdownRenderer'

export interface QuickCheckErrorFeedback {
  message: string
  correct?: number
  total?: number
  reviewSections?: string[]
}

export interface QuickCheckSelfReviewOutcome {
  passed: boolean
  correct: number
  total: number
  correctKeys: Record<string, string>
}

interface PlaybookQuickCheckPanelProps {
  microChecks: DiagramMicroCheck[]
  selectedAnswers: Record<string, string>
  onSelectAnswer: (questionId: string, optionKey: string) => void
  isPlaybookCompleted: boolean
  placementCleared?: boolean
  depthLevelNorm?: number
  onProceedToDepthProbe?: () => void
  explanations?: Record<string, string>
  selfReviewOutcome?: QuickCheckSelfReviewOutcome | null
  onResetSelfReview?: () => void
  submitting: boolean
  cooldownSeconds: number
  errorFeedback: QuickCheckErrorFeedback | null
  onSubmit: () => void
}

function scrollToPlaybookSection(sectionLabel: string): void {
  const match = sectionLabel.trim().match(/^(\d+)\./)
  if (!match) return
  const target = document.getElementById(`playbook-sec-${match[1]}`)
  if (target && typeof target.scrollIntoView === 'function') {
    target.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
}

export function PlaybookQuickCheckPanel({
  microChecks,
  selectedAnswers,
  onSelectAnswer,
  isPlaybookCompleted,
  placementCleared = false,
  depthLevelNorm = 0,
  onProceedToDepthProbe,
  explanations = {},
  selfReviewOutcome = null,
  onResetSelfReview,
  submitting,
  cooldownSeconds,
  errorFeedback,
  onSubmit,
}: PlaybookQuickCheckPanelProps) {
  if (microChecks.length === 0) return null

  const answeredCount = microChecks.filter((mc) => Boolean(selectedAnswers[mc.id])).length
  const allAnswered = answeredCount === microChecks.length
  const isAlreadyMastered = !isPlaybookCompleted && depthLevelNorm >= 0.75
  const masteryPct = Math.round(depthLevelNorm * 100)
  const hasSelfReviewResult = Boolean(selfReviewOutcome)
  const isSelfReviewMode = depthLevelNorm >= 0.75 && hasSelfReviewResult
  const lockChoices = isPlaybookCompleted || hasSelfReviewResult

  return (
    <section
      data-testid="playbook-quick-check-panel"
      className="pt-2 space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-outline-variant pb-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-mono font-medium text-outline">
            <ShieldCheck className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            Kiểm tra nhanh cuối bài ({microChecks.length} câu · chấm điểm phía máy chủ)
          </span>
          <h3 className="mt-1.5 text-lg font-semibold text-on-surface">
            {isAlreadyMastered
              ? 'Ôn tập nhanh lý thuyết (tùy chọn)'
              : 'Xác nhận hiểu đúng bản chất trước khi mở Kiểm tra 5 Tầng'}
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-on-surface-variant">
            Chọn phương án đúng nhất cho từng tình huống rồi nhấn nút Xác nhận bên dưới. Đáp án
            chỉ được chấm và giải thích sau khi bạn nộp bài.
          </p>
        </div>
        <span
          data-testid="quick-check-score-badge"
          className={`rounded-full border px-3.5 py-1.5 text-xs font-mono font-semibold tabular-nums ${
            selfReviewOutcome
              ? selfReviewOutcome.passed
                ? 'bg-primary-container border-primary/35 text-on-primary-container'
                : 'bg-error-container border-error/35 text-on-error-container'
              : 'bg-surface-container-low border-outline-variant text-on-surface'
          }`}
        >
          {selfReviewOutcome
            ? `Tự ôn: ${selfReviewOutcome.correct}/${selfReviewOutcome.total} câu đúng`
            : isPlaybookCompleted
              ? `Đã đạt ${microChecks.length}/${microChecks.length}`
              : isAlreadyMastered
                ? `Tự ôn tập · ${answeredCount}/${microChecks.length}`
                : `Đã chọn ${answeredCount}/${microChecks.length}`}
        </span>
      </div>

      <div className="mt-5 space-y-5">
        {isAlreadyMastered && (
          <div
            data-testid="mastered-quickcheck-notice"
            className="rounded-xl border border-primary/25 bg-primary-container/40 px-4 py-3 text-xs text-on-primary-container leading-relaxed"
          >
            Bạn đã đạt mức Nắm vững (<strong>{masteryPct}%</strong>) cho chủ đề này qua Định vị và đánh giá chuyên sâu. Phần kiểm tra nhanh bên dưới là tùy chọn để bạn tự ôn tập lại lý thuyết (không ảnh hưởng điểm).
          </div>
        )}

        {placementCleared && !isPlaybookCompleted && !isAlreadyMastered && (
          <div
            data-testid="placement-quickcheck-notice"
            className="rounded-xl border border-outline-variant bg-surface-container-low/75 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
          >
            <p className="text-on-surface-variant leading-relaxed">
              Chủ đề đã được <strong>Định vị đầu vào</strong> mở khóa sẵn. Bạn có thể tự làm Kiểm tra nhanh dưới đây để ôn lại, hoặc sang thẳng Kiểm tra Đào sâu 5 tầng.
            </p>
            {onProceedToDepthProbe && (
              <button
                type="button"
                onClick={onProceedToDepthProbe}
                className="px-3 py-1.5 rounded-lg border border-outline-variant bg-surface-bright hover:border-brand font-semibold text-on-surface cursor-pointer shrink-0"
              >
                Vào Đào sâu 5 tầng
              </button>
            )}
          </div>
        )}

        {microChecks.map((mc, idx) => {
          const picked = selectedAnswers[mc.id] ?? ''
          const revealedCorrectKey =
            selfReviewOutcome?.correctKeys[mc.id] ??
            (isPlaybookCompleted ? (mc.correct_key ?? '') : '')
          const effectivePicked = picked || (isPlaybookCompleted && !hasSelfReviewResult ? (mc.correct_key ?? '') : '')
          const promptText = mc.prompt ?? mc.question ?? 'Câu hỏi kiểm tra nhanh'
          const explanationText = explanations[mc.id] || mc.explanation
          const showExplanations = (isPlaybookCompleted || hasSelfReviewResult) && Boolean(explanationText)

          return (
            <div
              key={mc.id}
              data-testid={`micro-check-${mc.id}`}
              className="rounded-2xl bg-surface-container-low/65 p-4 sm:p-5"
            >
              <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-between min-w-0">
                <p className="text-sm font-semibold text-on-surface w-full sm:w-auto sm:flex-1 min-w-0 break-words [overflow-wrap:anywhere]">
                  Câu {idx + 1}: <InlineMarkdownText text={promptText} />
                </p>
                {(isPlaybookCompleted || hasSelfReviewResult) && mc.review_section && (
                  /^(\d+)\./.test(mc.review_section.trim()) ? (
                    <button
                      type="button"
                      onClick={() => scrollToPlaybookSection(mc.review_section!)}
                      className="rounded bg-surface-bright hover:bg-surface-container-low px-2 py-0.5 text-[11px] font-medium text-on-surface-variant ring-1 ring-outline-variant max-w-full text-left sm:shrink-0 cursor-pointer transition-colors"
                    >
                      Liên quan: {mc.review_section}
                    </button>
                  ) : (
                    <span className="rounded bg-surface-bright px-2 py-0.5 text-[11px] font-medium text-on-surface-variant ring-1 ring-outline-variant shrink-0">
                      Liên quan: {mc.review_section}
                    </span>
                  )
                )}
              </div>

              <div
                className={`mt-3 grid gap-2 ${
                  Object.values(mc.options).every((opt) => opt.length <= 45 && !/\S{21,}/.test(opt))
                    ? 'sm:grid-cols-2'
                    : 'grid-cols-1'
                }`}
              >
                {Object.entries(mc.options).map(([key, label]) => {
                  const isSelected = effectivePicked === key
                  const isCorrectOpt = Boolean(
                    hasSelfReviewResult && revealedCorrectKey && key.toUpperCase() === revealedCorrectKey.toUpperCase(),
                  )
                  const isWrongSelected = Boolean(
                    hasSelfReviewResult && isSelected && revealedCorrectKey && key.toUpperCase() !== revealedCorrectKey.toUpperCase(),
                  )
                  const active = isSelected || isCorrectOpt
                  const buttonClass = isWrongSelected
                    ? 'border-error bg-error-container/50 font-medium text-on-error-container ring-1 ring-error/20'
                    : isCorrectOpt
                      ? 'border-primary bg-primary-container/60 font-medium text-on-primary-container ring-1 ring-primary/20'
                      : active
                        ? 'border-brand bg-primary-container/50 font-medium text-on-surface ring-1 ring-brand/15'
                        : 'border-outline-variant bg-surface-bright text-on-surface-variant hover:border-brand/45'
                  const badgeClass = isWrongSelected
                    ? 'bg-error text-white'
                    : isCorrectOpt
                      ? 'bg-primary text-on-primary'
                      : active
                        ? 'bg-brand text-on-brand'
                        : 'bg-surface-container-low text-on-surface-variant border border-outline-variant'
                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={lockChoices}
                      onClick={() => onSelectAnswer(mc.id, key)}
                      data-testid={`micro-check-opt-${mc.id}-${key}`}
                      className={`pl-press flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-left text-xs leading-relaxed min-w-0 transition-colors ${buttonClass} disabled:cursor-default cursor-pointer`}
                    >
                      <span
                        className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded font-mono text-[11px] font-semibold ${badgeClass}`}
                      >
                        {key}
                      </span>
                      <span className="min-w-0 flex-1 break-words [overflow-wrap:anywhere]">
                        <InlineMarkdownText text={label} />
                      </span>
                    </button>
                  )
                })}
              </div>

              {showExplanations && (
                <div className="mt-3 flex items-start gap-2 rounded-lg border border-primary-fixed bg-primary-container px-3 py-2 text-xs text-on-primary-container">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                  <span>
                    <InlineMarkdownText text={explanationText!} />
                  </span>
                </div>
              )}
            </div>
          )
        })}
      </div>

      {errorFeedback && !isPlaybookCompleted && (
        <div
          data-testid="quick-check-error-banner"
          className="pl-tab-panel-enter mt-5 rounded-xl border border-error/30 bg-error-container p-4 text-xs text-on-error-container"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-error" />
            <div className="space-y-2">
              <p className="font-semibold">
                {errorFeedback.message}
                {typeof errorFeedback.correct === 'number' &&
                typeof errorFeedback.total === 'number'
                  ? ` (${errorFeedback.correct}/${errorFeedback.total} câu đúng)`
                  : ''}
              </p>
              {errorFeedback.reviewSections && errorFeedback.reviewSections.length > 0 && (
                <div>
                  <p className="flex items-center gap-1.5 font-medium text-on-error-container">
                    <BookOpen className="h-3.5 w-3.5" />
                    Mục cần đọc kỹ lại trong Playbook trước khi thử lại:
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {errorFeedback.reviewSections.map((sec) =>
                      /^(\d+)\./.test(sec.trim()) ? (
                        <button
                          key={sec}
                          type="button"
                          data-testid="review-section-jump-btn"
                          onClick={() => scrollToPlaybookSection(sec)}
                          className="inline-flex items-center gap-1 rounded-md border border-error/30 bg-surface-bright hover:bg-error-container/40 hover:border-error/60 px-2.5 py-1 text-[11px] font-semibold text-on-error-container text-left max-w-full cursor-pointer transition-colors"
                        >
                          {sec}
                        </button>
                      ) : (
                        <span
                          key={sec}
                          className="rounded-md border border-error/30 bg-surface-bright px-2.5 py-1 text-[11px] font-semibold text-on-error-container max-w-full"
                        >
                          {sec}
                        </span>
                      ),
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {(!isPlaybookCompleted || isSelfReviewMode) && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-outline-variant pt-4">
          <div className="text-xs text-on-surface-variant">
            {hasSelfReviewResult ? (
              <span className={selfReviewOutcome?.passed ? 'font-semibold text-primary' : 'font-semibold text-error'}>
                Kết quả tự ôn: {selfReviewOutcome?.correct}/{selfReviewOutcome?.total} câu đúng
                {selfReviewOutcome?.passed ? ' — Rất tốt!' : ' — Xem lại đáp án xanh và giải thích bên trên.'}
              </span>
            ) : cooldownSeconds > 0 ? (
              <span className="inline-flex items-center gap-1.5 font-semibold text-tertiary">
                <Clock className="h-4 w-4" />
                Vui lòng đọc lại phần gợi ý trong {cooldownSeconds}s trước khi nộp lại...
              </span>
            ) : isAlreadyMastered ? (
              <span>Bài tự ôn tùy chọn — nộp bài để xem đáp án và giải thích chi tiết.</span>
            ) : (
              <span>Yêu cầu đạt tối thiểu 80% số câu để hoàn tất Playbook.</span>
            )}
          </div>
          {hasSelfReviewResult ? (
            onResetSelfReview && (
              <button
                type="button"
                onClick={onResetSelfReview}
                data-testid="retry-self-review-btn"
                className="inline-flex items-center gap-2 rounded-full border border-outline-variant bg-surface-bright hover:bg-surface-container-low text-on-surface transition-colors px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                Làm lại tự ôn
              </button>
            )
          ) : (
            <button
              type="button"
              disabled={!allAnswered || submitting || cooldownSeconds > 0}
              onClick={onSubmit}
              data-testid="complete-playbook-btn"
              className="inline-flex items-center gap-2 rounded-full bg-brand hover:bg-brand-deep text-on-brand transition-colors px-5 py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4" />
              {submitting
                ? 'Đang chấm điểm...'
                : cooldownSeconds > 0
                  ? `Đọc lại (${cooldownSeconds}s)`
                  : isAlreadyMastered
                    ? 'Chấm bài tự ôn tập'
                    : 'Nộp kiểm tra nhanh & Hoàn thành Lý thuyết'}
            </button>
          )}
        </div>
      )}
    </section>
  )
}
