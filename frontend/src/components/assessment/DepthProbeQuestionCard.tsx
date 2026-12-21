import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FileText,
  Loader2,
  LogOut,
  Target,
  XCircle,
} from 'lucide-react'
import type { DepthStepItem, PriorCriterionStatus, TutorFeedbackOut } from '../../types'
import { validateExplanation } from '../../utils/explanationValidation'
import { InlineMarkdownText, MarkdownRenderer } from '../ui/MarkdownRenderer'

const TIER_LABELS: Record<number, string> = {
  1: 'Tầng 1: Khái niệm Cốt lõi',
  2: 'Tầng 2: Cơ chế Vận hành',
  3: 'Tầng 3: Xử lý Sự cố & Cạm bẫy',
  4: 'Tầng 4: Đánh đổi Kiến trúc',
  5: 'Tầng 5: Giải thích Bản chất Sâu',
}

const TASK_TYPE_LABELS: Record<string, string> = {
  mcq: 'Trắc nghiệm Kiến thức',
  troubleshooting: 'Tình huống Xử lý Sự cố',
  code_review: 'Đọc hiểu & Đánh giá Mã nguồn',
  constraint_shifting: 'Phân tích Thay đổi Ràng buộc',
  teach_back: 'Giải thích Bản chất (Feynman)',
}

function stripRedundantTierPrefix(prompt: string): string {
  return prompt.replace(/^\[(?:Tầng|Chẩn đoán)[^\]]*\]\s*/i, '').trim()
}

export interface DepthProbeQuestionCardProps {
  stepItem: DepthStepItem
  isSpacedReview: boolean
  isMcq: boolean
  selectedOption: string
  onSelectOption: (key: string) => void
  writtenExplanation: string
  onWrittenExplanationChange: (val: string) => void
  mcqFeedback: {
    passed: boolean
    score: number
    nextStep: DepthStepItem | null
    explanation?: string | null
  } | null
  canSubmit: boolean
  submitting: boolean
  attemptsUsed?: number
  maxAttempts?: number
  retryBannerText?: string | null
  inlineTutorFeedback?: TutorFeedbackOut | null
  priorCriteriaStatus?: Record<string, PriorCriterionStatus> | null
  showInlineRubric?: boolean
  showAbandonButton?: boolean
  onContinueAfterMcq: () => void
  onRequestAbandon: () => void
  onSubmit: () => void
}

export function DepthProbeQuestionCard({
  stepItem,
  isSpacedReview,
  isMcq,
  selectedOption,
  onSelectOption,
  writtenExplanation,
  onWrittenExplanationChange,
  mcqFeedback,
  canSubmit,
  submitting,
  attemptsUsed = 0,
  maxAttempts = 3,
  retryBannerText = null,
  inlineTutorFeedback = null,
  priorCriteriaStatus = null,
  showInlineRubric = true,
  showAbandonButton = true,
  onContinueAfterMcq,
  onRequestAbandon,
  onSubmit,
}: DepthProbeQuestionCardProps) {
  const cleanPrompt = stripRedundantTierPrefix(stepItem.prompt)
  const expCheck = isMcq ? { valid: true, alphaWordCount: 0 } : validateExplanation(writtenExplanation)
  const showValidationHint = !isMcq && writtenExplanation.trim().length > 0 && !expCheck.valid
  const currentAttempt = Math.min(maxAttempts, attemptsUsed + 1)

  return (
    <div className="space-y-5">
      {/* Quiet Single-Line Technical Meta Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-outline-variant text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 font-semibold text-on-surface">
            <Target className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
            <span>
              {isSpacedReview
                ? 'Câu hỏi Ôn tập Trọng tâm'
                : TIER_LABELS[stepItem.depth_tier] ?? `Tầng ${stepItem.depth_tier}`}
            </span>
          </span>
          <span className="text-outline">·</span>
          <span className="inline-flex items-center gap-1 text-on-surface-variant font-medium">
            <FileText className="w-3.5 h-3.5 text-outline" aria-hidden="true" />
            <span>{TASK_TYPE_LABELS[stepItem.task_type] ?? stepItem.task_type}</span>
          </span>
          {(!isMcq || isSpacedReview) && (
            <>
              <span className="text-outline">·</span>
              <span
                data-testid="depth-attempt-badge"
                className={`inline-flex items-center px-2 py-0.5 rounded-md font-mono text-[11px] font-semibold tabular-nums ${
                  attemptsUsed > 0
                    ? 'bg-ai-sunlit-bg text-ai-sunlit-text border border-ai-sunlit-border/50'
                    : 'bg-surface-container-low text-on-surface-variant border border-outline-variant'
                }`}
              >
                Lần thử {currentAttempt}/{maxAttempts}
              </span>
            </>
          )}
        </div>
        <span className="text-xs font-mono text-outline tabular-nums">Ngưỡng đạt: &ge; 75%</span>
      </div>

      {/* Prompt rendered cleanly on white card surface without colored box-in-box */}
      <div data-testid="depth-probe-prompt-body" className="pb-5 border-b border-outline-variant text-on-surface">
        <MarkdownRenderer markdown={cleanPrompt} />
      </div>

      {/* Input Area */}
      {isMcq && stepItem.options ? (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-on-surface">Chọn đáp án đúng nhất</span>
            <span className="text-[11px] font-mono text-outline hidden sm:inline">
              Phím 1–4 để chọn nhanh
            </span>
          </div>
          <div
            className={`grid gap-3 ${
              Object.values(stepItem.options).every((opt) => opt.length <= 45 && !/\S{21,}/.test(opt))
                ? 'grid-cols-1 md:grid-cols-2'
                : 'grid-cols-1'
            }`}
            role="radiogroup"
            aria-label="Phương án trả lời"
          >
            {Object.entries(stepItem.options).map(([k, v]) => {
              const isSelected = selectedOption === k
              return (
                <label
                  key={k}
                  className={`flex items-start gap-3 p-3.5 rounded-lg border min-w-0 transition-colors duration-150 ${
                    mcqFeedback || submitting ? 'cursor-default opacity-90' : 'cursor-pointer'
                  } ${
                    isSelected
                      ? 'border-brand bg-primary-container/50 ring-1 ring-brand/15'
                      : 'border-outline-variant bg-surface-bright hover:border-brand/45'
                  }`}
                >
                  <input
                    type="radio"
                    name="depth-mcq"
                    value={k}
                    disabled={Boolean(mcqFeedback) || submitting}
                    checked={isSelected}
                    onChange={() => onSelectOption(k)}
                    className="mt-1 accent-brand shrink-0 cursor-pointer"
                  />
                  <span
                    className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded font-mono text-[11px] font-semibold ${
                      isSelected
                        ? 'bg-brand text-on-brand'
                        : 'bg-surface-container-low text-on-surface-variant border border-outline-variant'
                    }`}
                  >
                    {k}
                  </span>
                  <div className="text-xs sm:text-[13px] text-on-surface leading-relaxed min-w-0 flex-1 break-words [overflow-wrap:anywhere]">
                    <InlineMarkdownText text={v} />
                  </div>
                </label>
              )
            })}
          </div>

          {mcqFeedback && (
            <div
              role="status"
              aria-live="polite"
              className={`mt-3 p-4 rounded-lg border border-outline-variant border-l-[3px] flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-surface-container-low/60 ${
                mcqFeedback.passed ? 'border-l-primary' : 'border-l-tertiary'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {mcqFeedback.passed ? (
                  <CheckCircle2 className="w-5 h-5 text-primary shrink-0 mt-0.5" aria-hidden="true" />
                ) : (
                  <XCircle className="w-5 h-5 text-tertiary shrink-0 mt-0.5" aria-hidden="true" />
                )}
                <div className="text-xs sm:text-sm space-y-0.5">
                  <p className="font-semibold text-on-surface">
                    {mcqFeedback.passed
                      ? `Chính xác (${Math.round(mcqFeedback.score * 100)}%). Bạn đã vượt qua Tầng ${stepItem.depth_tier}.`
                      : 'Chưa chính xác. Hãy xem lại nhanh lý thuyết hoặc thử lại.'}
                  </p>
                  <p className="text-xs text-on-surface-variant">
                    {mcqFeedback.nextStep
                      ? `Bước kế tiếp: Tầng ${mcqFeedback.nextStep.depth_tier}.`
                      : 'Phiên đánh giá đã hoàn tất.'}
                  </p>
                  {!mcqFeedback.passed && mcqFeedback.explanation && (
                    <p
                      data-testid="mcq-wrong-explanation"
                      className="mt-1.5 rounded-md border border-ai-sunlit-border/50 bg-ai-sunlit-bg/65 px-2.5 py-1.5 text-xs text-on-surface"
                    >
                      <strong>Giải thích:</strong> {mcqFeedback.explanation}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={onContinueAfterMcq}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-primary hover:bg-primary-dim text-on-primary text-xs font-semibold shrink-0 cursor-pointer transition-colors"
              >
                <span>
                  {mcqFeedback.nextStep
                    ? `Tiếp tục Tầng ${mcqFeedback.nextStep.depth_tier}`
                    : 'Xem Kết quả'}
                </span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {(inlineTutorFeedback || retryBannerText) && (
            <div
              role="status"
              data-testid={inlineTutorFeedback ? 'inline-retry-tutor-feedback' : 'retry-attempt-banner'}
              className="rounded-lg border border-outline-variant border-l-[3px] border-l-tertiary bg-ai-sunlit-bg/75 px-4 py-3 text-xs space-y-2"
            >
              <p className="font-semibold text-ai-sunlit-text">
                Gia sư AI (Chưa đạt ở lượt {Math.min(attemptsUsed, maxAttempts)}/{maxAttempts} — Còn{' '}
                {Math.max(1, maxAttempts - attemptsUsed)} lượt thử lại; tiêu chí đã đạt được bảo lưu)
              </p>
              <p className="text-on-surface leading-relaxed">
                {inlineTutorFeedback?.summary ?? retryBannerText}
              </p>
              {inlineTutorFeedback && inlineTutorFeedback.criteria_results.some((c) => c.score < 0.75 && (c.socratic_hint || c.feedback)) && (
                <ul className="space-y-1 pt-1 border-t border-ai-sunlit-border/40 text-on-surface-variant">
                  {inlineTutorFeedback.criteria_results
                    .filter((c) => c.score < 0.75 && (c.socratic_hint || c.feedback))
                    .map((c, idx) => (
                      <li key={`${c.name}-${idx}`}>
                        <strong className="text-on-surface">{c.name}:</strong>{' '}
                        {c.socratic_hint ?? c.feedback}
                      </li>
                    ))}
                </ul>
              )}
            </div>
          )}
          {showInlineRubric && stepItem.rubric_summary && stepItem.rubric_summary.length > 0 && (
            <div
              data-testid="rubric-cumulative-checklist"
              className="rounded-lg border border-outline-variant bg-surface-container-low/65 p-3 space-y-1.5 text-xs"
            >
              <span className="font-semibold text-on-surface block">
                Tiêu chí đánh giá câu này (tích lũy qua các lượt):
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {stepItem.rubric_summary.map((rc) => {
                  const st = priorCriteriaStatus?.[rc.name]
                  const sc = st?.score ?? 0
                  const passedCriterion = sc >= 1.0
                  const partialCriterion = !passedCriterion && sc >= 0.5
                  return (
                    <div
                      key={rc.name}
                      className={`flex items-start justify-between gap-2 px-2.5 py-1.5 rounded-md border ${
                        passedCriterion
                          ? 'bg-primary-container/35 border-primary/30 text-on-surface'
                          : partialCriterion
                            ? 'bg-ai-sunlit-bg/60 border-ai-sunlit-border/50 text-on-surface'
                            : 'bg-surface-bright border-outline-variant/70 text-on-surface-variant'
                      }`}
                    >
                      <span className="inline-flex items-start gap-1.5 min-w-0 font-medium leading-snug break-words">
                        {passedCriterion ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" aria-hidden="true" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5 text-outline shrink-0 mt-0.5" aria-hidden="true" />
                        )}
                        <span>{rc.name}</span>
                      </span>
                      <span className="font-mono text-[10px] font-semibold shrink-0">
                        {passedCriterion
                          ? 'Đã bảo lưu'
                          : partialCriterion
                            ? 'Đạt 50%'
                            : `${Math.round(rc.weight * 100)}%`}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
          <div className="flex items-center justify-between flex-wrap gap-2">
            <label htmlFor="depth-essay" className="text-xs font-semibold text-on-surface">
              Phân tích Kỹ thuật &amp; Câu trả lời của bạn
            </label>
            <span className="text-xs font-mono text-outline tabular-nums">
              {writtenExplanation.trim().length} ký tự · {expCheck.alphaWordCount} từ kỹ thuật (tối thiểu 25 ký tự &amp; 5 từ)
            </span>
          </div>
          <textarea
            id="depth-essay"
            rows={8}
            disabled={submitting}
            value={writtenExplanation}
            onChange={(e) => onWrittenExplanationChange(e.target.value)}
            placeholder="Gợi ý cấu trúc trả lời:&#10;1. Nguyên nhân gốc / Cơ chế hoạt động&#10;2. Tác động lên hiệu năng / bảo mật / độ tin cậy&#10;3. Phương án xử lý & đánh đổi kiến trúc..."
            className="w-full p-4 rounded-lg bg-surface-bright border border-outline-variant text-sm text-on-surface focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/10 leading-relaxed disabled:opacity-60"
          />
          {showValidationHint && (
            <p
              data-testid="explanation-validation-error"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-tertiary"
            >
              <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{expCheck.reason}</span>
            </p>
          )}
        </div>
      )}

      {/* Action Buttons */}
      {!mcqFeedback && (
        <div className="space-y-2.5 pt-2">
          <div className="flex flex-col sm:flex-row items-center justify-end gap-3">
            {showAbandonButton && !isSpacedReview && (
              <button
                type="button"
                disabled={submitting}
                onClick={onRequestAbandon}
                className="w-full sm:w-auto sm:mr-auto px-4 py-2 rounded-lg bg-surface-bright border border-outline-variant text-on-surface-variant hover:text-on-surface hover:border-brand text-xs font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45"
                data-testid="abandon-assessment-btn"
              >
                <LogOut className="w-4 h-4 text-outline" aria-hidden="true" />
                <span>Kết thúc &amp; Chốt kết quả sớm?</span>
              </button>
            )}

            <button
              type="button"
              disabled={!canSubmit || submitting || !expCheck.valid}
              onClick={onSubmit}
              data-testid="submit-depth-answer-btn"
              className="w-full sm:w-auto px-5 py-2.5 rounded-lg bg-primary hover:bg-primary-dim disabled:opacity-45 disabled:cursor-not-allowed text-on-primary text-xs sm:text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              )}
              <span>
                {submitting
                  ? isMcq
                    ? 'Đang kiểm tra đáp án...'
                    : 'Đang chấm tiêu chí Rubric...'
                  : isSpacedReview
                    ? 'Nộp bài Ôn tập'
                    : 'Nộp câu trả lời'}
              </span>
            </button>
          </div>

          {submitting && (
            <p
              role="status"
              aria-live="polite"
              data-testid="grading-in-progress-banner"
              className="flex items-center justify-end gap-1.5 text-xs font-medium text-on-surface-variant"
            >
              <span>
                {isMcq
                  ? 'Đang cập nhật tiến độ và đồng bộ lộ trình...'
                  : 'Hệ thống đang đối chiếu lập luận theo từng tiêu chí Rubric (2–6 giây)...'}
              </span>
            </p>
          )}
        </div>
      )}
    </div>
  )
}
