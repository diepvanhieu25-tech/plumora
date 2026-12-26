import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft } from '@phosphor-icons/react/dist/csr/ArrowLeft'
import { ArrowRight } from '@phosphor-icons/react/dist/csr/ArrowRight'
import { CheckCircle } from '@phosphor-icons/react/dist/csr/CheckCircle'
import { Compass } from '@phosphor-icons/react/dist/csr/Compass'
import { ShieldCheck } from '@phosphor-icons/react/dist/csr/ShieldCheck'
import { SkipForward } from '@phosphor-icons/react/dist/csr/SkipForward'
import { XCircle } from '@phosphor-icons/react/dist/csr/XCircle'
import {
  ApiDomainError,
  apiSkipPlacement,
  apiStartPlacement,
  apiSubmitPlacementAnswer,
} from '../../api'
import {
  PlacementLockedCard,
  PlacementResultSummary,
} from '../../components/learner/PlacementResultSummary'
import { PlacementTierTimeline } from '../../components/learner/PlacementTierTimeline'
import { PortalTransitionLoader } from '../../components/learner/PortalTransitionLoader'
import { ProgressBar } from '../../components/ui/ProgressBar'
import { SafetyConfirmModal } from '../../components/ui/SafetyConfirmModal'
import { SlideActionButton } from '../../components/ui/SlideActionButton'
import { StatusAlertBanner } from '../../components/ui/StatusAlertBanner'
import type { PlacementInitializedNode, PlacementQuestionItem } from '../../types'
import { getDomainDisplayName } from '../../utils/learningUiFormatters'
import { generateSubmissionId } from '../../utils/submission'

interface AdaptivePlacementPageProps {
  domainSlug: string
  onFinished: (domainSlug: string) => void
  onSkipped?: (domainSlug: string) => void
  onBack: () => void
}

export function AdaptivePlacementPage({
  domainSlug,
  onFinished,
  onSkipped,
  onBack,
}: AdaptivePlacementPageProps) {
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [maxQuestions, setMaxQuestions] = useState(6)
  const [question, setQuestion] = useState<PlacementQuestionItem | null>(null)
  const [selectedOpt, setSelectedOpt] = useState<string>('')
  const [pendingSubmissionId, setPendingSubmissionId] = useState<string>(() =>
    generateSubmissionId(),
  )
  const [stepCount, setStepCount] = useState(1)
  const [answeredCount, setAnsweredCount] = useState(0)
  const [lastStepFeedback, setLastStepFeedback] = useState<{
    passed: boolean
    isUnsure: boolean
    nextQuestion: PlacementQuestionItem | null
    isCompleted: boolean
  } | null>(null)
  const [tierOutcomes, setTierOutcomes] = useState<Record<number, 'passed' | 'failed' | 'unsure'>>({})
  const [initializedNodes, setInitializedNodes] = useState<PlacementInitializedNode[]>([])
  const [seRadar, setSeRadar] = useState<Record<string, number>>({})
  const [completed, setCompleted] = useState(false)
  const [alreadyLocked, setAlreadyLocked] = useState(false)
  const [lockMessage, setLockMessage] = useState<string>('')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [skipping, setSkipping] = useState(false)
  const [showExitWarning, setShowExitWarning] = useState(false)

  const mountedRef = useRef(true)

  const initPlacement = useCallback(async () => {
    setLoading(true)
    setError(null)
    setAlreadyLocked(false)
    setLockMessage('')
    setLastStepFeedback(null)
    try {
      const res = await apiStartPlacement(domainSlug)
      if (!mountedRef.current) return
      setSessionId(res.session_id)
      setMaxQuestions(res.max_questions)
      setQuestion(res.current_question)
      setPendingSubmissionId(generateSubmissionId())
      const resumedSteps = res.resumed && typeof res.steps_completed === 'number' ? res.steps_completed : 0
      setStepCount(resumedSteps + 1)
      setAnsweredCount(resumedSteps)
      setTierOutcomes({})
      setCompleted(false)
    } catch (err) {
      if (!mountedRef.current) return
      if (
        err instanceof ApiDomainError &&
        (err.status === 409 || err.errorCode === 'PLACEMENT_ALREADY_COMPLETED')
      ) {
        setAlreadyLocked(true)
        setLockMessage(
          err.message ||
            'Bạn đã hoàn thành chẩn đoán đầu vào hoặc đã có tiến độ thực hành trên chuyên ngành này.',
        )
      } else {
        setError(err instanceof Error ? err.message : 'Lỗi khởi tạo bài định vị đầu vào')
      }
    } finally {
      if (mountedRef.current) setLoading(false)
    }
  }, [domainSlug])

  useEffect(() => {
    mountedRef.current = true
    void initPlacement()
    return () => {
      mountedRef.current = false
    }
  }, [initPlacement])

  // Keyboard shortcuts 1-4 for MCQ options
  useEffect(() => {
    if (!question || completed || lastStepFeedback) return
    const keys = Object.keys(question.options)
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      const idx = ['1', '2', '3', '4'].indexOf(e.key)
      if (idx >= 0 && keys[idx]) {
        setSelectedOpt(keys[idx])
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [question, completed, lastStepFeedback])

  async function handleSubmitAnswer() {
    if (!sessionId || !question || !selectedOpt || submitting) return
    setSubmitting(true)
    setError(null)
    try {
      const res = await apiSubmitPlacementAnswer(
        domainSlug,
        sessionId,
        pendingSubmissionId,
        question.question_id,
        selectedOpt,
      )
      if (!mountedRef.current) return
      setInitializedNodes(res.initialized_nodes)
      if (res.se_competency_radar) {
        setSeRadar(res.se_competency_radar)
      }
      setAnsweredCount((c) => c + 1)
      setPendingSubmissionId(generateSubmissionId())
      const isUnsure = Boolean(res.is_unsure) || selectedOpt.toUpperCase() === 'UNSURE'
      setTierOutcomes((prev) => ({
        ...prev,
        [question.tier]: isUnsure ? 'unsure' : res.step_passed ? 'passed' : 'failed',
      }))
      const isDone = res.placement_status === 'completed' || !res.next_question
      setLastStepFeedback({
        passed: res.step_passed,
        isUnsure,
        nextQuestion: res.next_question,
        isCompleted: isDone,
      })
    } catch (err) {
      if (!mountedRef.current) return
      setError(err instanceof Error ? err.message : 'Không thể nộp câu trả lời')
    } finally {
      if (mountedRef.current) setSubmitting(false)
    }
  }

  function handleAdvanceAfterFeedback() {
    if (!lastStepFeedback) return
    setSelectedOpt('')
    if (lastStepFeedback.isCompleted || !lastStepFeedback.nextQuestion) {
      setCompleted(true)
      setQuestion(null)
    } else {
      setStepCount((c) => c + 1)
      setQuestion(lastStepFeedback.nextQuestion)
    }
    setLastStepFeedback(null)
  }

  async function handleSkipPlacement() {
    if (skipping || submitting) return
    setSkipping(true)
    setError(null)
    try {
      await apiSkipPlacement(domainSlug)
      if (onSkipped) onSkipped(domainSlug)
      else onFinished(domainSlug)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể bỏ qua định vị đầu vào lúc này')
    } finally {
      setSkipping(false)
    }
  }

  function handleBackRequest() {
    if (!completed && !alreadyLocked && answeredCount > 0) {
      setShowExitWarning(true)
      return
    }
    onBack()
  }

  const progressPct = completed
    ? 100
    : Math.min(100, Math.round((stepCount / Math.max(1, maxQuestions)) * 100))
  const remainingQuestions = completed ? 0 : Math.max(0, maxQuestions - stepCount + 1)

  return (
    <section className="w-full pb-8 space-y-5" data-testid="scr10-adaptive-placement">
      {/* Unified Compact Focus Top Bar (collapses 3 redundant headers into 1 row) */}
      <div className="pl-bento-card px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={handleBackRequest}
            aria-label="Quay lại Trung tâm Học tập"
            title="Quay lại Trung tâm Học tập"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-container-low hover:bg-surface-container text-xs font-semibold text-on-surface cursor-pointer shrink-0 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Quay lại</span>
          </button>
          <span className="text-xs sm:text-sm font-semibold text-on-surface truncate">
            {getDomainDisplayName(domainSlug)}
          </span>
        </div>

        <div className="flex items-center gap-3 md:flex-1 md:max-w-sm">
          <span className="text-xs font-semibold text-on-surface whitespace-nowrap shrink-0">
            {completed
              ? 'Hoàn tất'
              : question
                ? `Câu ${stepCount}/${maxQuestions} · Tầng ${question.tier}`
                : 'Đang tải...'}
          </span>
          <div className="flex-1 min-w-[90px]">
            <ProgressBar ratio={progressPct / 100} heightClass="h-2" />
          </div>
          <span className="text-xs font-mono font-semibold text-primary tabular-nums shrink-0">
            {progressPct}%
          </span>
        </div>

        <div className="hidden xl:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary-container/60 text-on-primary-container text-[11px] font-medium shrink-0">
          <ShieldCheck className="w-3.5 h-3.5 text-primary shrink-0" weight="regular" aria-hidden="true" />
          <span>Khởi tạo tối đa 50% · Mở khóa nhánh tự động</span>
        </div>
      </div>

      {/* Two-Column Focus Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8">
          <div className="pl-bento-shell p-5 sm:p-8 flex flex-col gap-5">
            {loading && (
              <PortalTransitionLoader
                variant="inline"
                message="Plumi đang khởi tạo bài Định vị Đầu vào..."
                subtitle="Chọn câu hỏi chẩn đoán thích ứng để mở khóa các nền tảng bạn đã vững."
              />
            )}

            {error && (
              <StatusAlertBanner
                variant="error"
                message={error}
                onRetry={!question && !completed ? () => void initPlacement() : () => void handleSubmitAnswer()}
                retryLabel={!question && !completed ? 'Thử lại' : 'Gửi lại an toàn'}
              />
            )}

            {!loading && alreadyLocked && (
              <PlacementLockedCard
                domainSlug={domainSlug}
                lockMessage={lockMessage}
                onFinished={onFinished}
                onBack={onBack}
              />
            )}

            {!loading && !alreadyLocked && !error && !completed && !question && (
              <div className="p-6 rounded-2xl bg-surface-container-low text-center space-y-3">
                <p className="text-sm font-semibold text-on-surface">
                  Chưa có câu hỏi định vị khả dụng cho chuyên ngành này.
                </p>
                <SlideActionButton variant="brand" onClick={onBack} className="px-5 py-2.5 text-xs">
                  Quay về Trung tâm Chuyên ngành
                </SlideActionButton>
              </div>
            )}

            {!loading && !completed && question && (
              <div key={question.question_id} className="pl-step-enter flex flex-col gap-5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand text-on-brand text-xs font-semibold">
                    <span>Tầng {question.tier}</span>
                  </span>
                  {(question.concept_title || question.concept_slug) && (
                    <span className="inline-flex items-center px-3 py-1 rounded-full bg-primary-container text-on-primary-container text-xs font-semibold">
                      {question.concept_title || question.concept_slug}
                    </span>
                  )}
                  <span className="text-[11px] text-outline ml-auto hidden sm:inline">
                    Phím tắt 1–4 để chọn nhanh
                  </span>
                </div>

                <h1 className="text-lg sm:text-xl font-headline font-semibold text-on-surface leading-snug break-words [overflow-wrap:anywhere]">
                  {question.prompt}
                </h1>

                {/* Interactive Option Cards (no raw default radio dots) */}
                <div className="flex flex-col gap-2.5" role="radiogroup" aria-label="Đáp án lựa chọn">
                  {Object.entries(question.options).map(([key, text], idx) => {
                    const isSelected = selectedOpt === key
                    return (
                      <label
                        key={key}
                        className={`relative flex items-start gap-3.5 p-4 rounded-2xl border min-w-0 transition-[background-color,border-color,transform] duration-150 focus-within:ring-2 focus-within:ring-primary/35 ${
                          lastStepFeedback ? 'cursor-default opacity-90' : 'cursor-pointer hover:-translate-y-[1px]'
                        } ${
                          isSelected
                            ? 'bg-primary-container/50 border-primary ring-2 ring-primary/20'
                            : 'bg-surface-bright border-outline-variant hover:border-brand/45'
                        }`}
                      >
                        <input
                          type="radio"
                          name="placement-opt"
                          value={key}
                          disabled={Boolean(lastStepFeedback)}
                          checked={isSelected}
                          onChange={() => setSelectedOpt(key)}
                          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-default"
                        />
                        <span
                          className={`w-7 h-7 rounded-xl font-mono text-xs font-bold flex items-center justify-center shrink-0 ${
                            isSelected
                              ? 'bg-primary text-on-primary'
                              : 'bg-surface-container-low text-on-surface'
                          }`}
                        >
                          {key}
                        </span>
                        <span className="text-sm text-on-surface leading-relaxed min-w-0 flex-1 font-medium break-words [overflow-wrap:anywhere] pt-0.5">
                          {text}
                        </span>
                        <span className="hidden sm:inline-flex items-center justify-center w-5 h-5 rounded-md bg-surface-container-low text-[10px] font-mono text-outline shrink-0 mt-1">
                          {idx + 1}
                        </span>
                      </label>
                    )
                  })}

                  <label
                    className={`relative flex items-start gap-3.5 p-3.5 rounded-2xl border border-dashed min-w-0 transition-colors duration-150 focus-within:ring-2 focus-within:ring-tertiary/35 ${
                      lastStepFeedback ? 'cursor-default opacity-90' : 'cursor-pointer'
                    } ${
                      selectedOpt === 'UNSURE'
                        ? 'bg-ai-sunlit-bg border-tertiary ring-2 ring-tertiary/20'
                        : 'bg-surface-container-low/60 hover:bg-surface-container-low border-outline-variant'
                    }`}
                  >
                    <input
                      type="radio"
                      name="placement-opt"
                      value="UNSURE"
                      disabled={Boolean(lastStepFeedback)}
                      checked={selectedOpt === 'UNSURE'}
                      onChange={() => setSelectedOpt('UNSURE')}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-default"
                    />
                    <span
                      className={`w-7 h-7 rounded-xl font-mono text-xs font-bold flex items-center justify-center shrink-0 ${
                        selectedOpt === 'UNSURE'
                          ? 'bg-tertiary text-on-tertiary'
                          : 'bg-surface-bright text-on-surface-variant border border-outline-variant'
                      }`}
                    >
                      ?
                    </span>
                    <span className="text-xs font-semibold text-on-surface-variant min-w-0 flex-1 break-words [overflow-wrap:anywhere] pt-1.5">
                      Tôi chưa chắc chắn / Chưa học phần này (tránh đoán mò để AI định vị chuẩn)
                    </span>
                  </label>
                </div>

                {/* Immediate Step Feedback */}
                {lastStepFeedback && (
                  <div
                    role="status"
                    aria-live="polite"
                    data-testid="placement-step-feedback"
                    className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                      lastStepFeedback.passed
                        ? 'bg-primary-container/50 border-primary/30 text-on-primary-container'
                        : lastStepFeedback.isUnsure
                          ? 'bg-surface-container-low border-outline-variant text-on-surface'
                          : 'bg-ai-sunlit-bg border-ai-sunlit-border text-ai-sunlit-text'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      {lastStepFeedback.passed ? (
                        <CheckCircle className="w-5 h-5 text-primary shrink-0 mt-0.5" weight="regular" aria-hidden="true" />
                      ) : lastStepFeedback.isUnsure ? (
                        <Compass className="w-5 h-5 text-secondary shrink-0 mt-0.5" weight="regular" aria-hidden="true" />
                      ) : (
                        <XCircle className="w-5 h-5 text-tertiary shrink-0 mt-0.5" weight="regular" aria-hidden="true" />
                      )}
                      <div className="text-xs sm:text-sm space-y-0.5">
                        <p className="font-semibold">
                          {lastStepFeedback.passed
                            ? 'Chính xác. Chủ đề này khởi tạo ở mức Vận dụng (50%) và mở nhánh tiếp theo.'
                            : lastStepFeedback.isUnsure
                              ? 'Đã ghi nhận bạn chưa nắm chắc chủ đề này — hệ thống xếp vào lộ trình học từ nền tảng.'
                              : 'Chưa chính xác — hệ thống sẽ giữ chủ đề này trong lộ trình học của bạn.'}
                        </p>
                        <p className="text-xs opacity-90">
                          {lastStepFeedback.isCompleted
                            ? 'Đã đủ dữ liệu để hoàn tất định vị lộ trình.'
                            : 'Tiếp tục câu hỏi kế tiếp để hoàn thiện hồ sơ đầu vào.'}
                        </p>
                      </div>
                    </div>
                    <SlideActionButton
                      variant="brand"
                      onClick={handleAdvanceAfterFeedback}
                      trailingIcon={<ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />}
                      className="px-5 py-2.5 text-xs shrink-0"
                    >
                      {lastStepFeedback.isCompleted ? 'Xem Kết quả Định vị' : 'Câu tiếp theo'}
                    </SlideActionButton>
                  </div>
                )}

                {!lastStepFeedback && (
                  <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-4 border-t border-outline-variant/75">
                    <button
                      type="button"
                      disabled={skipping || submitting}
                      onClick={() => void handleSkipPlacement()}
                      data-testid="skip-placement-btn"
                      className="inline-flex items-center justify-center sm:justify-start gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low cursor-pointer disabled:opacity-50 transition-colors"
                    >
                      <SkipForward className="w-3.5 h-3.5" weight="regular" aria-hidden="true" />
                      <span>{skipping ? 'Đang lưu...' : 'Bỏ qua, học từ đầu'}</span>
                    </button>
                    <SlideActionButton
                      variant="brand"
                      disabled={!selectedOpt || submitting || skipping}
                      onClick={() => void handleSubmitAnswer()}
                      leadingIcon={<CheckCircle className="w-4 h-4 shrink-0" weight="regular" aria-hidden="true" />}
                      className="px-6 py-3 text-xs sm:text-sm shrink-0"
                    >
                      {submitting ? 'Đang kiểm tra...' : 'Kiểm tra đáp án'}
                    </SlideActionButton>
                  </div>
                )}
              </div>
            )}

            {!loading && completed && (
              <PlacementResultSummary
                domainSlug={domainSlug}
                initializedNodes={initializedNodes}
                seRadar={seRadar}
                onFinished={onFinished}
              />
            )}
          </div>
        </div>

        <PlacementTierTimeline
          currentTier={question?.tier}
          completed={completed}
          remainingQuestions={remainingQuestions}
          tierOutcomes={tierOutcomes}
        />
      </div>

      <SafetyConfirmModal
        isOpen={showExitWarning}
        title="Rời bài Định vị Đầu vào?"
        description="Bạn mới trả lời 1 câu hỏi nên hệ thống chưa có đủ cơ sở để định vị vượt tầng. Bạn có chắc muốn quay về Trung tâm Chuyên ngành không?"
        confirmLabel="Quay về Trung tâm"
        cancelLabel="Tiếp tục làm bài"
        variant="warning"
        onConfirm={() => {
          setShowExitWarning(false)
          onBack()
        }}
        onCancel={() => setShowExitWarning(false)}
      />
    </section>
  )
}
