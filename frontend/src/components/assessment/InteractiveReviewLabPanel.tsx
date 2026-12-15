import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Code2,
  FileCode2,
  Loader2,
  RotateCcw,
  Send,
  ShieldAlert,
  XCircle,
} from 'lucide-react'
import { apiSubmitEngineeringLabReview } from '../../api'
import type {
  CodeChallengeOut,
  EngineeringLabReviewSubmitResponse,
  ToastType,
} from '../../types'
import { validateExplanation } from '../../utils/explanationValidation'
import {
  buildRestoredReviewResult,
  getReviewLabCopy,
  REVIEW_TOKEN_COLOR_CLASS,
} from '../../utils/reviewLabCopy'
import { generateSubmissionId } from '../../utils/submission'
import { tokenizeCodeLine } from '../../utils/syntaxTokenizer'
import { InlineMarkdownText } from '../ui/MarkdownRenderer'

interface InteractiveReviewLabPanelProps {
  domainSlug: string
  conceptSlug: string
  challenge: CodeChallengeOut
  isLocked: boolean
  isPracticeMode?: boolean
  openedAtMs: number
  hasCompletionState?: boolean
  onOpenOutcomeView?: () => void
  onBackToRoadmap?: () => void
  onSubmitted: (res: EngineeringLabReviewSubmitResponse) => void
  onNotify?: (message: string, type?: ToastType) => void
  onSwitchToCodeMode?: () => void
}

export function InteractiveReviewLabPanel({
  domainSlug,
  conceptSlug,
  challenge,
  isLocked,
  isPracticeMode = false,
  openedAtMs,
  hasCompletionState,
  onOpenOutcomeView,
  onBackToRoadmap,
  onSubmitted,
  onNotify,
  onSwitchToCodeMode,
}: InteractiveReviewLabPanelProps) {
  const copy = getReviewLabCopy(challenge.lab_type)
  const cfg = challenge.lab_config ?? {}
  const artifactFilename =
    typeof cfg.artifact_filename === 'string'
      ? cfg.artifact_filename
      : `${conceptSlug}.${challenge.language === 'javascript' ? 'ts' : challenge.language === 'sql' ? 'sql' : 'py'}`
  const artifactLines = useMemo(
    () =>
      Array.isArray(cfg.artifact_lines)
        ? cfg.artifact_lines.filter((line): line is string => typeof line === 'string')
        : [],
    [cfg.artifact_lines],
  )
  const rootCauseOptions = useMemo(
    () =>
      Array.isArray(cfg.root_cause_options)
        ? cfg.root_cause_options.filter(
            (opt): opt is { id: string; label: string } =>
              Boolean(opt && typeof opt.id === 'string' && typeof opt.label === 'string'),
          )
        : [],
    [cfg.root_cause_options],
  )

  const restoredReview = useMemo(
    () => (isPracticeMode ? null : buildRestoredReviewResult(challenge)),
    [challenge, isPracticeMode],
  )

  const [selectedLines, setSelectedLines] = useState<number[]>(() =>
    !isPracticeMode && challenge.already_passed && challenge.last_passed_review
      ? [...(challenge.last_passed_review.selected_lines ?? [])]
      : [],
  )
  const [selectedCauses, setSelectedCauses] = useState<string[]>(() =>
    !isPracticeMode && challenge.already_passed && challenge.last_passed_review
      ? [...(challenge.last_passed_review.selected_causes ?? [])]
      : [],
  )
  const [explanation, setExplanation] = useState<string>(() =>
    !isPracticeMode && challenge.already_passed && challenge.last_passed_review
      ? challenge.last_passed_review.review_explanation ?? ''
      : '',
  )
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [reviewResult, setReviewResult] = useState<EngineeringLabReviewSubmitResponse | null>(
    restoredReview,
  )
  const feedbackRef = useRef<HTMLDivElement | null>(null)
  const shouldScrollFeedbackRef = useRef(false)

  useEffect(() => {
    if (reviewResult && shouldScrollFeedbackRef.current) {
      shouldScrollFeedbackRef.current = false
      feedbackRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' })
    }
  }, [reviewResult])

  useEffect(() => {
    if (!isPracticeMode && challenge.already_passed && challenge.last_passed_review) {
      setSelectedLines([...(challenge.last_passed_review.selected_lines ?? [])])
      setSelectedCauses([...(challenge.last_passed_review.selected_causes ?? [])])
      setExplanation(challenge.last_passed_review.review_explanation ?? '')
      setReviewResult(buildRestoredReviewResult(challenge))
    } else if (isPracticeMode) {
      setSelectedLines([])
      setSelectedCauses([])
      setExplanation('')
      setReviewResult(null)
    }
    setSubmitError(null)
  }, [challenge, isPracticeMode])

  const expCheck = useMemo(() => validateExplanation(explanation), [explanation])
  const isReviewLocked = isLocked || submitting || Boolean(reviewResult?.passed)
  const isRestoredReadOnly = Boolean(restoredReview) && reviewResult === restoredReview
  const canOpenOutcome = hasCompletionState ?? !isRestoredReadOnly

  const canSubmit =
    !isReviewLocked &&
    selectedLines.length > 0 &&
    selectedCauses.length > 0 &&
    expCheck.valid

  function handleReset() {
    if (isReviewLocked) return
    setSelectedLines([])
    setSelectedCauses([])
    setExplanation('')
    setSubmitError(null)
    setReviewResult(null)
  }

  function toggleLine(lineNo: number) {
    if (isReviewLocked) return
    setSelectedLines((prev) =>
      prev.includes(lineNo) ? prev.filter((n) => n !== lineNo) : [...prev, lineNo].sort((a, b) => a - b),
    )
  }

  function toggleCause(causeId: string) {
    if (isReviewLocked) return
    setSelectedCauses((prev) =>
      prev.includes(causeId) ? prev.filter((id) => id !== causeId) : [...prev, causeId],
    )
  }

  async function handleSubmit() {
    if (!canSubmit) return
    setSubmitting(true)
    setSubmitError(null)
    try {
      const res = await apiSubmitEngineeringLabReview(
        conceptSlug,
        {
          submission_id: generateSubmissionId(),
          challenge_id: challenge.challenge_id,
          selected_lines: selectedLines,
          selected_causes: selectedCauses,
          review_explanation: explanation.trim(),
          latency_ms: Math.max(0, Date.now() - openedAtMs),
        },
        domainSlug,
      )
      shouldScrollFeedbackRef.current = true
      setReviewResult(res)
      onSubmitted(res)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi khi chấm bài thực hành kỹ thuật'
      setSubmitError(msg)
      onNotify?.(msg, 'error')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      data-testid="interactive-review-lab-panel"
      className="flex-1 flex flex-col bg-surface-bright divide-y divide-outline-variant"
    >
      {/* Header */}
      <div className="px-4 py-2.5 bg-surface-container-low/70 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FileCode2 className="w-4 h-4 text-on-surface-variant" aria-hidden="true" />
          <span className="font-mono text-xs font-semibold text-on-surface">{artifactFilename}</span>
          <span className="px-2 py-0.5 rounded bg-surface-bright border border-outline-variant text-on-surface-variant text-[11px] font-mono font-medium">
            {challenge.lab_type === 'incident_triage' ? 'Incident Triage' : 'PR Review'}
          </span>
          <span className="text-[11px] text-on-surface-variant hidden sm:inline">
            · {copy.artifactLabel}
          </span>
        </div>
        {onSwitchToCodeMode && (
          <button
            type="button"
            data-testid="switch-to-code-sandbox-btn"
            onClick={onSwitchToCodeMode}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-on-surface-variant hover:text-on-surface cursor-pointer"
          >
            <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Mở Code Sandbox nâng cao</span>
          </button>
        )}
      </div>

      {/* Step Guide Banner */}
      <div className="px-4 py-2.5 bg-surface-container-low/40 text-[11px] text-on-surface-variant flex flex-wrap gap-x-4 gap-y-1">
        {copy.guideSteps.map((stepText) => (
          <span key={stepText}>{stepText}</span>
        ))}
      </div>

      {/* Step 1: Clickable numbered code lines (Graphite IDE) */}
      <div className="p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-on-surface">
            Bước 1: Nhấn vào các dòng chứa lỗi hoặc rủi ro vận hành ({selectedLines.length} dòng đã chọn)
          </h3>
          {selectedLines.length > 0 && (
            <span className="text-[11px] font-mono text-primary font-semibold tabular-nums">
              Dòng: {selectedLines.join(', ')}
            </span>
          )}
        </div>

        <div
          className="rounded-lg bg-obsidian border border-obsidian-border overflow-x-auto divide-y divide-obsidian-border/45"
          role="group"
          aria-label="Chọn dòng code lỗi"
        >
          {artifactLines.map((lineText, idx) => {
            const lineNo = idx + 1
            const isSelected = selectedLines.includes(lineNo)
            const isMatched = reviewResult?.line_feedback.matched.includes(lineNo)
            const isExtra = reviewResult?.line_feedback.extra.includes(lineNo)
            const isMissed = reviewResult?.line_feedback.missed.includes(lineNo)

            let rowStyle = 'hover:bg-white/[0.04] text-obsidian-ink border-l-[3px] border-l-transparent'
            if (isSelected) {
              rowStyle = 'bg-accent/15 text-on-brand border-l-[3px] border-l-accent'
            }
            if (isMatched) {
              rowStyle = 'bg-primary/25 text-on-brand border-l-[3px] border-l-accent'
            } else if (isExtra) {
              rowStyle = 'bg-error/25 text-on-brand border-l-[3px] border-l-error'
            } else if (isMissed) {
              rowStyle = 'bg-tertiary/25 text-on-brand border-l-[3px] border-l-tertiary-fixed'
            }

            return (
              <button
                key={lineNo}
                type="button"
                disabled={isReviewLocked}
                onClick={() => toggleLine(lineNo)}
                aria-pressed={isSelected}
                data-testid={`review-line-${lineNo}`}
                className={`w-full text-left px-3 py-1.5 font-mono text-xs flex items-start gap-3 transition-colors cursor-pointer disabled:cursor-not-allowed ${rowStyle}`}
              >
                <span className="w-7 pr-2 border-r border-obsidian-border shrink-0 text-right select-none text-obsidian-muted tabular-nums">
                  {lineNo}
                </span>
                <span className="whitespace-pre-wrap break-words flex-1">
                  {lineText ? (
                    tokenizeCodeLine(lineText, challenge.language).map((tok, tIdx) => (
                      <span key={tIdx} className={REVIEW_TOKEN_COLOR_CLASS[tok.type]}>
                        {tok.value}
                      </span>
                    ))
                  ) : (
                    ' '
                  )}
                </span>
                {isSelected && (
                  <span className="shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-accent text-on-accent">
                    Đã chọn
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {/* Step 2: Root cause checkboxes */}
      <div className="p-4 space-y-2.5">
        <h3 className="text-xs font-semibold text-on-surface">
          {copy.causeSectionTitle}
        </h3>
        <div className="grid grid-cols-1 gap-2">
          {rootCauseOptions.map((opt) => {
            const checked = selectedCauses.includes(opt.id)
            return (
              <label
                key={opt.id}
                data-testid={`review-cause-${opt.id}`}
                className={`flex items-start gap-2.5 p-3 rounded-lg border text-xs transition-colors cursor-pointer ${
                  checked
                    ? 'border-brand bg-primary-container/60 text-on-surface font-medium'
                    : 'border-outline-variant bg-surface-bright text-on-surface-variant hover:border-brand/45'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={isReviewLocked}
                  onChange={() => toggleCause(opt.id)}
                  className="mt-0.5 accent-brand shrink-0"
                />
                <span className="leading-relaxed">
                  <InlineMarkdownText text={opt.label} />
                </span>
              </label>
            )
          })}
        </div>
      </div>

      {/* Step 3: Technical remediation rationale */}
      <div className="p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="review-explanation-input" className="text-xs font-semibold text-on-surface">
            {copy.explanationTitle}
          </label>
          <span className="text-[11px] font-mono text-outline tabular-nums">
            {expCheck.alphaWordCount} từ hợp lệ
          </span>
        </div>
        <textarea
          id="review-explanation-input"
          data-testid="review-explanation-input"
          rows={4}
          disabled={isReviewLocked}
          value={explanation}
          onChange={(e) => setExplanation(e.target.value)}
          placeholder={copy.explanationPlaceholder}
          className="w-full rounded-lg border border-outline-variant bg-surface-bright px-3.5 py-2.5 text-xs sm:text-sm text-on-surface placeholder:text-outline focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/10 disabled:opacity-60"
        />
        {explanation.trim().length > 0 && !expCheck.valid && expCheck.reason && (
          <p data-testid="review-validation-error" className="text-xs text-error font-medium">
            {expCheck.reason}
          </p>
        )}

        {/* Live 3-step readiness checklist */}
        <div
          data-testid="review-step-checklist"
          className="flex flex-wrap items-center gap-3 text-[11px] pt-1"
        >
          <span className={selectedLines.length > 0 ? 'text-primary font-semibold' : 'text-on-surface-variant'}>
            {selectedLines.length > 0 ? '✓' : '○'} Bước 1: Dòng ({selectedLines.length})
          </span>
          <span className={selectedCauses.length > 0 ? 'text-primary font-semibold' : 'text-on-surface-variant'}>
            {selectedCauses.length > 0 ? '✓' : '○'} Bước 2: Nguyên nhân ({selectedCauses.length})
          </span>
          <span className={expCheck.valid ? 'text-primary font-semibold' : 'text-on-surface-variant'}>
            {expCheck.valid ? '✓' : '○'} Bước 3: Giải pháp (&ge; 25 ký tự)
          </span>
        </div>

        {submitError && (
          <div className="p-3 rounded-lg bg-error-container text-on-error-container text-xs flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{submitError}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-[11px] text-on-surface-variant">
            Trọng số: 35% khoanh vùng · 25% nguyên nhân · 40% giải pháp (đạt từ 75%).
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="review-reset-btn"
              disabled={isReviewLocked || (selectedLines.length === 0 && selectedCauses.length === 0 && !explanation.trim())}
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-outline-variant bg-surface-bright hover:border-brand disabled:opacity-45 disabled:cursor-not-allowed text-xs font-medium text-on-surface cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Khôi phục</span>
            </button>
            <button
              type="button"
              data-testid="run-code-sandbox-btn"
              disabled={!canSubmit}
              onClick={() => void handleSubmit()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary hover:bg-primary-dim disabled:opacity-50 disabled:cursor-not-allowed text-on-primary text-xs font-semibold cursor-pointer transition-colors"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  <span>{copy.submittingLabel}</span>
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{reviewResult?.passed ? copy.passedSubmitLabel : copy.submitLabel}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Grading Feedback */}
      {reviewResult && (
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
                  {copy.feedbackHeading}: {Math.round(reviewResult.total_score * 100)}%{' '}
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
      )}
    </div>
  )
}
