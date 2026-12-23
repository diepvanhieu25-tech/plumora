import { useEffect, useMemo, useRef, useState } from 'react'
import {
  CheckCircle2,
  Circle,
  Code2,
  FileCode2,
  Loader2,
  RotateCcw,
  Send,
  ShieldAlert,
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
  type PersistedReviewSubmission,
  REVIEW_TOKEN_COLOR_CLASS,
} from '../../utils/reviewLabCopy'
export type { PersistedReviewSubmission }
import { generateSubmissionId } from '../../utils/submission'
import { tokenizeCodeLine } from '../../utils/syntaxTokenizer'
import { InlineMarkdownText } from '../ui/MarkdownRenderer'
import { ReviewLabFeedbackCard } from './ReviewLabFeedbackCard'
import { ReviewLabModeHeader } from './ReviewLabModeHeader'

interface InteractiveReviewLabPanelProps {
  domainSlug: string
  conceptSlug: string
  challenge: CodeChallengeOut
  isLocked: boolean
  isPracticeMode?: boolean
  openedAtMs: number
  hasCompletionState?: boolean
  persistedReview?: PersistedReviewSubmission | null
  onOpenOutcomeView?: () => void
  onBackToRoadmap?: () => void
  onSubmitted: (
    res: EngineeringLabReviewSubmitResponse,
    submission?: PersistedReviewSubmission,
  ) => void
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
  persistedReview = null,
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
    !isPracticeMode && persistedReview ? [...persistedReview.selectedLines] : (!isPracticeMode && challenge.already_passed && challenge.last_passed_review ? [...(challenge.last_passed_review.selected_lines ?? [])] : []),
  )
  const [selectedCauses, setSelectedCauses] = useState<string[]>(() =>
    !isPracticeMode && persistedReview ? [...persistedReview.selectedCauses] : (!isPracticeMode && challenge.already_passed && challenge.last_passed_review ? [...(challenge.last_passed_review.selected_causes ?? [])] : []),
  )
  const [explanation, setExplanation] = useState<string>(() =>
    !isPracticeMode && persistedReview ? persistedReview.explanation : (!isPracticeMode && challenge.already_passed && challenge.last_passed_review ? challenge.last_passed_review.review_explanation ?? '' : ''),
  )
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [reviewResult, setReviewResult] = useState<EngineeringLabReviewSubmitResponse | null>(
    () => (!isPracticeMode && persistedReview ? persistedReview.reviewResult : restoredReview),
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
    if (isPracticeMode) {
      setSelectedLines([])
      setSelectedCauses([])
      setExplanation('')
      setReviewResult(null)
    } else if (persistedReview) {
      setSelectedLines([...persistedReview.selectedLines])
      setSelectedCauses([...persistedReview.selectedCauses])
      setExplanation(persistedReview.explanation)
      setReviewResult(persistedReview.reviewResult)
    } else if (challenge.already_passed && challenge.last_passed_review) {
      setSelectedLines([...(challenge.last_passed_review.selected_lines ?? [])])
      setSelectedCauses([...(challenge.last_passed_review.selected_causes ?? [])])
      setExplanation(challenge.last_passed_review.review_explanation ?? '')
      setReviewResult(buildRestoredReviewResult(challenge))
    }
    setSubmitError(null)
  }, [challenge, isPracticeMode, persistedReview])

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
      onSubmitted(res, {
        selectedLines: [...selectedLines],
        selectedCauses: [...selectedCauses],
        explanation: explanation.trim(),
        reviewResult: res,
      })
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi khi chấm bài thực hành kỹ thuật'
      setSubmitError(msg)
      onNotify?.(msg, 'error')
    } finally {
      setSubmitting(false)
    }
  }

  const isIncidentMode = challenge.lab_type === 'incident_triage'
  const diffAddedLines = useMemo(
    () =>
      new Set<number>(
        Array.isArray(cfg.diff_added_lines)
          ? cfg.diff_added_lines.filter((n): n is number => typeof n === 'number')
          : [],
      ),
    [cfg.diff_added_lines],
  )
  const mitigationSteps = useMemo(
    () =>
      Array.isArray(cfg.mitigation_steps)
        ? cfg.mitigation_steps.filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        : [],
    [cfg.mitigation_steps],
  )

  return (
    <div
      data-testid="interactive-review-lab-panel"
      className="flex-1 flex flex-col bg-surface-bright divide-y divide-outline-variant"
    >
      {/* Mode-Specific PR Diff / Production Incident Header */}
      <ReviewLabModeHeader challenge={challenge} artifactFilename={artifactFilename} />

      {/* Workspace Bar */}
      <div className="px-4 py-2 bg-surface-container-low/70 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FileCode2 className="w-4 h-4 text-on-surface-variant" aria-hidden="true" />
          <span className="font-mono text-xs font-semibold text-on-surface">{artifactFilename}</span>
          <span className="px-2 py-0.5 rounded bg-surface-bright border border-outline-variant text-on-surface-variant text-[11px] font-mono font-medium">
            {isIncidentMode ? 'Incident Triage' : 'PR Review'}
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

      {/* Step 1: Clickable numbered code lines (PR Diff vs Incident Inspector) */}
      <div className="p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-on-surface">
            {isIncidentMode
              ? `Bước 1: Khoanh vùng dòng cấu hình / sự cố nghi vấn (${selectedLines.length} dòng đã chọn)`
              : `Bước 1: Đánh dấu dòng mã cần Request Changes trong PR Diff (${selectedLines.length} dòng đã chọn)`}
          </h3>
          <div className="flex flex-wrap items-center gap-3">
            {!isIncidentMode && diffAddedLines.size > 0 && (
              <span data-testid="pr-diff-added-legend" className="inline-flex items-center gap-1 text-[11px] text-on-surface-variant">
                <span className="w-2 h-2 rounded-full bg-info-ink inline-block" aria-hidden="true" />
                <span>Dòng <strong className="font-mono text-info-ink">+</strong> là mã mới thêm trong PR</span>
              </span>
            )}
            {selectedLines.length > 0 && (
              <span className="text-[11px] font-mono text-primary font-semibold tabular-nums">
                Dòng: {selectedLines.join(', ')}
              </span>
            )}
          </div>
        </div>

        <div
          className="rounded-lg bg-obsidian border border-obsidian-border overflow-x-auto divide-y divide-obsidian-border/45"
          role="group"
          aria-label="Chọn dòng code lỗi"
        >
          {artifactLines.map((lineText, idx) => {
            const lineNo = idx + 1
            const isSelected = selectedLines.includes(lineNo)
            const isDiffAdded = !isIncidentMode && diffAddedLines.has(lineNo)
            const isMatched = reviewResult?.line_feedback.matched.includes(lineNo)
            const isExtra = reviewResult?.line_feedback.extra.includes(lineNo)
            const isMissed = reviewResult?.line_feedback.missed.includes(lineNo)

            let rowStyle = isDiffAdded
              ? 'bg-info-ink/15 hover:bg-info-ink/25 text-obsidian-ink border-l-[3px] border-l-syntax-function'
              : 'hover:bg-white/[0.04] text-obsidian-ink border-l-[3px] border-l-transparent'
            if (isSelected) {
              rowStyle = isIncidentMode
                ? 'bg-error/20 text-on-brand border-l-[3px] border-l-error'
                : 'bg-tertiary/20 text-on-brand border-l-[3px] border-l-tertiary-fixed'
            }
            if (isMatched) {
              rowStyle = 'bg-primary/30 text-on-brand border-l-[3px] border-l-obsidian-accent'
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
                className={`w-full text-left px-3 py-1.5 font-mono text-xs flex items-start gap-2.5 transition-colors cursor-pointer disabled:cursor-not-allowed ${rowStyle}`}
              >
                <span className="w-7 pr-2 border-r border-obsidian-border shrink-0 text-right select-none text-obsidian-muted tabular-nums">
                  {lineNo}
                </span>
                {!isIncidentMode ? (
                  <span
                    aria-hidden="true"
                    className={`w-3 shrink-0 text-center select-none font-bold ${
                      isDiffAdded ? 'text-syntax-function' : 'text-obsidian-muted/50'
                    }`}
                  >
                    {isDiffAdded ? '+' : ' '}
                  </span>
                ) : (
                  <span
                    aria-hidden="true"
                    className={`w-3 shrink-0 text-center select-none font-bold ${
                      isSelected ? 'text-error-container' : 'text-obsidian-muted/45'
                    }`}
                  >
                    {isSelected ? '!' : '·'}
                  </span>
                )}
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
                {isMatched ? (
                  <span
                    data-testid={`review-line-badge-${lineNo}`}
                    className="shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-primary text-on-primary"
                  >
                    Đúng
                  </span>
                ) : isExtra ? (
                  <span
                    data-testid={`review-line-badge-${lineNo}`}
                    className="shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-error text-on-error"
                  >
                    Chọn thừa
                  </span>
                ) : isMissed ? (
                  <span
                    data-testid={`review-line-badge-${lineNo}`}
                    className="shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-tertiary text-on-tertiary"
                  >
                    Bỏ sót
                  </span>
                ) : isSelected ? (
                  <span
                    className={`shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                      isIncidentMode
                        ? 'bg-error text-on-error'
                        : 'bg-tertiary text-on-tertiary'
                    }`}
                  >
                    {isIncidentMode ? 'Dấu vết lỗi' : 'Review'}
                  </span>
                ) : null}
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

        {isIncidentMode && mitigationSteps.length > 0 && (
          <div className="p-3 rounded-lg bg-ai-sunlit-bg/70 border border-ai-sunlit-border space-y-1.5">
            <p className="text-[11px] font-bold text-ai-sunlit-text">
              Quy trình Ứng cứu tức thời gợi ý (Mitigation Runbook)
            </p>
            <ul className="list-disc pl-4 space-y-1 text-[11px] text-on-surface-variant">
              {mitigationSteps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ul>
          </div>
        )}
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
          <span className={`inline-flex items-center gap-1 ${selectedLines.length > 0 ? 'text-primary font-semibold' : 'text-on-surface-variant'}`}>
            {selectedLines.length > 0 ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" /> : <Circle className="w-3 h-3 shrink-0" aria-hidden="true" />}
            <span>Bước 1: Dòng ({selectedLines.length})</span>
          </span>
          <span className={`inline-flex items-center gap-1 ${selectedCauses.length > 0 ? 'text-primary font-semibold' : 'text-on-surface-variant'}`}>
            {selectedCauses.length > 0 ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" /> : <Circle className="w-3 h-3 shrink-0" aria-hidden="true" />}
            <span>Bước 2: Nguyên nhân ({selectedCauses.length})</span>
          </span>
          <span className={`inline-flex items-center gap-1 ${expCheck.valid ? 'text-primary font-semibold' : 'text-on-surface-variant'}`}>
            {expCheck.valid ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" /> : <Circle className="w-3 h-3 shrink-0" aria-hidden="true" />}
            <span>Bước 3: Giải pháp (&ge; 25 ký tự)</span>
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
        <ReviewLabFeedbackCard
          feedbackRef={feedbackRef}
          reviewResult={reviewResult}
          feedbackHeading={copy.feedbackHeading}
          canOpenOutcome={canOpenOutcome}
          onOpenOutcomeView={onOpenOutcomeView}
          onBackToRoadmap={onBackToRoadmap}
        />
      )}
    </div>
  )
}
