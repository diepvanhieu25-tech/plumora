import { useCallback, useEffect, useRef, useState } from 'react'
import { BookOpen, LogOut } from 'lucide-react'
import {
  apiAbandonAssessmentV2, apiStartAssessmentV2, apiSubmitAssessmentV2,
} from '../../api'
import { AiTutorRubricDrawer } from '../../components/learner/AiTutorRubricDrawer'
import { ConceptWorkspaceBar } from '../../components/learner/ConceptWorkspaceBar'
import { DepthProbeQuestionCard } from '../../components/assessment/DepthProbeQuestionCard'
import { DepthProbeSidebar } from '../../components/assessment/DepthProbeSidebar'
import { DepthProbeStepperBar } from '../../components/assessment/DepthProbeStepperBar'
import { DepthProbeSummaryCard } from '../../components/assessment/DepthProbeSummaryCard'
import { PlaybookQuickDrawer } from '../../components/learner/PlaybookQuickDrawer'
import { LearnPageSkeleton } from '../../components/learner/LearnPageSkeleton'
import { resolveDepthProbePlaybookMeta } from '../../utils/depthProbeMeta'
import { getLearnerCacheEpoch, notifyLearnerFetchEnd, notifyLearnerFetchStart } from '../../utils/learnerQueryCache'
import { SafetyConfirmModal } from '../../components/ui/SafetyConfirmModal'
import { StatusAlertBanner } from '../../components/ui/StatusAlertBanner'
import { useDraftStorage } from '../../hooks/useDraftStorage'
import type {
  DepthStepItem,
  PriorCriterionStatus,
  RemediationPlanOut,
  ToastType,
  TutorFeedbackOut,
  UnlockedConceptRef,
  UpdatedCompetencyOut,
} from '../../types'
import { formatAssessmentStartError, getDomainDisplayName } from '../../utils/learningUiFormatters'
import { generateSubmissionId } from '../../utils/submission'

interface DepthProbePageProps {
  domainSlug: string
  recDomainSlug?: string
  conceptSlug: string
  sessionMode: 'depth_probe' | 'spaced_review'
  onBackToRoadmap: () => void
  onOpenHub?: () => void
  onOpenConceptPlaybook?: (conceptSlug: string) => void
  onStartCodeSandbox?: (conceptSlug: string) => void
  onNavigateNextStep?: (slug: string, mode: string, targetDomainSlug?: string) => void
  onProgressMutated?: () => void
  onNotify?: (message: string, type?: ToastType) => void
}

export function DepthProbePage({
  domainSlug,
  recDomainSlug,
  conceptSlug,
  sessionMode,
  onBackToRoadmap,
  onOpenConceptPlaybook,
  onStartCodeSandbox,
  onNavigateNextStep,
  onProgressMutated,
}: DepthProbePageProps) {
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [conceptTitle, setConceptTitle] = useState<string>(conceptSlug)
  const [hasCodeChallenge, setHasCodeChallenge] = useState<boolean>(true)
  const [stepItem, setStepItem] = useState<DepthStepItem | null>(null)
  const [selectedOption, setSelectedOption] = useState<string>('')
  const draftKey = stepItem
    ? `plumora_draft_essay_${conceptSlug}_${sessionId ?? 'active'}_${stepItem.question_id}`
    : ''
  const [writtenExplanation, setWrittenExplanation, clearEssayDraft] = useDraftStorage(draftKey, '')

  const [pendingSubmissionId, setPendingSubmissionId] = useState<string>(() =>
    generateSubmissionId(),
  )
  const [sessionStatus, setSessionStatus] = useState<string>('active')
  const [updatedComp, setUpdatedComp] = useState<UpdatedCompetencyOut | null>(null)
  const [isPracticeRetake, setIsPracticeRetake] = useState<boolean>(false)
  const [hasPausedPracticeSession, setHasPausedPracticeSession] = useState<boolean>(false)
  const [unlockedConcepts, setUnlockedConcepts] = useState<UnlockedConceptRef[]>([])
  const [conceptCompletedNow, setConceptCompletedNow] = useState(false)
  const [sePhase1Completed, setSePhase1Completed] = useState(false)
  const [domainCompleted, setDomainCompleted] = useState(false)
  const [tutorFeedback, setTutorFeedback] = useState<TutorFeedbackOut | null>(null)
  const [graderSource, setGraderSource] = useState<string>('deterministic_mcq')
  const [lastScore, setLastScore] = useState<number>(0)
  const [lastAttemptId, setLastAttemptId] = useState<string | null>(null)
  const [lastSubmittedTier, setLastSubmittedTier] = useState<number>(1)
  const [alreadyCompletedMode, setAlreadyCompletedMode] = useState<boolean>(false)
  const [attemptsUsed, setAttemptsUsed] = useState<number>(0)
  const [maxAttempts, setMaxAttempts] = useState<number>(3)
  const [stepsCompletedInSession, setStepsCompletedInSession] = useState<number>(0)
  const [priorCriteriaStatus, setPriorCriteriaStatus] = useState<Record<string, PriorCriterionStatus> | null>(null)
  const [remediationPlan, setRemediationPlan] = useState<RemediationPlanOut | null>(null)
  const [retryBannerText, setRetryBannerText] = useState<string | null>(null)
  const [inlineRetryFeedback, setInlineRetryFeedback] = useState<TutorFeedbackOut | null>(null)
  const [hintCount, setHintCount] = useState<number>(0)
  const stepStartedAtRef = useRef<number>(Date.now())
  const [completedTiers, setCompletedTiers] = useState<Array<{ tier: number; score: number }>>([])
  const [mcqFeedback, setMcqFeedback] = useState<{
    passed: boolean
    score: number
    nextStep: DepthStepItem | null
    explanation?: string | null
  } | null>(null)

  const [isDrawerOpen, setIsDrawerOpen] = useState(false)
  const [isPlaybookOpen, setIsPlaybookOpen] = useState(false)
  const [confirmModalMode, setConfirmModalMode] = useState<'abandon' | 'back_exit' | 'playbook_exit' | null>(null)
  const [abandoning, setAbandoning] = useState(false)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [needsPlaybookGate, setNeedsPlaybookGate] = useState(false)

  const mountedRef = useRef(true)

  const initSession = useCallback(async (forceRestart = false) => {
    setLoading(true); setError(null); setNeedsPlaybookGate(false); setMcqFeedback(null); setCompletedTiers([]); setSessionStatus('active')
    setTutorFeedback(null); setIsDrawerOpen(false); if (!forceRestart) setUpdatedComp(null); setIsPracticeRetake(false)
    setLastAttemptId(null); setLastSubmittedTier(1); setAlreadyCompletedMode(false); setAttemptsUsed(0)
    setMaxAttempts(3); setStepsCompletedInSession(0); setPriorCriteriaStatus(null); setRemediationPlan(null); setRetryBannerText(null); setInlineRetryFeedback(null)
    setSePhase1Completed(false); setDomainCompleted(false)
    const fetchEpoch = getLearnerCacheEpoch()
    notifyLearnerFetchStart()
    try {
      resolveDepthProbePlaybookMeta(
        domainSlug,
        conceptSlug,
        (title, hasLab) => {
          setConceptTitle(title)
          setHasCodeChallenge(hasLab)
        },
        () => mountedRef.current,
      )
      const res = await apiStartAssessmentV2(domainSlug, conceptSlug, sessionMode, forceRestart)
      if (!mountedRef.current) return
      setSessionId(res.session_id)
      setPendingSubmissionId(generateSubmissionId())
      setAttemptsUsed(res.attempts_used_at_tier ?? 0)
      setMaxAttempts(res.max_attempts_at_tier ?? 3)
      setStepsCompletedInSession(res.steps_completed_in_session ?? 0)
      setPriorCriteriaStatus(res.prior_criteria_status ?? null)
      setIsPracticeRetake(Boolean(res.is_practice_retake))
      setHasPausedPracticeSession(Boolean(res.has_paused_practice_session))
      if (res.updated_competency) {
        setUpdatedComp(res.updated_competency)
      }
      if (res.already_completed && !res.step_item) {
        setAlreadyCompletedMode(true)
        setSessionStatus(res.session_status ?? 'completed')
        setStepItem(null)
        setUpdatedComp(res.updated_competency ?? null)
        setCompletedTiers([1, 2, 3, 4, 5].map((t) => ({ tier: t, score: 1.0 })))
        return
      }
      setStepItem(res.step_item)
      if (sessionMode === 'depth_probe' && res.current_depth_tier > 1) {
        setCompletedTiers(
          Array.from({ length: res.current_depth_tier - 1 }, (_, i) => ({ tier: i + 1, score: 1.0 })),
        )
      }
    } catch (err) {
      if (!mountedRef.current) return
      const mapped = formatAssessmentStartError(err)
      setNeedsPlaybookGate(mapped.needsPlaybook)
      setError(mapped.message)
    } finally {
      notifyLearnerFetchEnd(fetchEpoch)
      if (mountedRef.current) setLoading(false)
    }
  }, [domainSlug, conceptSlug, sessionMode])

  useEffect(() => {
    mountedRef.current = true
    void initSession()
    return () => {
      mountedRef.current = false
    }
  }, [initSession])

  const isMcq = stepItem?.task_type === 'mcq'

  // Keyboard shortcuts 1-4 for Tier 1-2 MCQ
  useEffect(() => {
    if (!stepItem || !isMcq || !stepItem.options || mcqFeedback || submitting) return
    const keys = Object.keys(stepItem.options)
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      const idx = ['1', '2', '3', '4'].indexOf(e.key)
      if (idx >= 0 && keys[idx]) {
        setSelectedOption(keys[idx])
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [stepItem, isMcq, mcqFeedback, submitting])

  async function handleSubmit() {
    if (!sessionId || !stepItem || submitting) return
    setSubmitting(true)
    setError(null)
    try {
      const submittedTier = stepItem.depth_tier
      const wasMcq = stepItem.task_type === 'mcq'
      const latencyMs = Math.max(0, Date.now() - stepStartedAtRef.current)
      const res = await apiSubmitAssessmentV2(sessionId, {
        submission_id: pendingSubmissionId,
        question_id: stepItem.question_id,
        selected_option: wasMcq ? selectedOption : null,
        written_explanation: !wasMcq ? writtenExplanation : null,
        latency_ms: latencyMs,
        hint_count: hintCount,
      })
      if (!mountedRef.current) return

      setSessionStatus(res.session_status)
      setUpdatedComp(res.updated_competency)
      if (res.unlocked_concepts?.length) setUnlockedConcepts(res.unlocked_concepts)
      if (res.concept_completed_now) setConceptCompletedNow(true)
      if (res.se_phase1_completed) setSePhase1Completed(true)
      if (res.domain_completed) setDomainCompleted(true)
      const isTerminalStep = !res.next_step_item
      if (isTerminalStep || res.concept_completed_now) onProgressMutated?.()
      setGraderSource(res.grader_source)
      setLastScore(res.step_score)
      setLastAttemptId(res.attempt_id)
      setLastSubmittedTier(submittedTier)
      setAttemptsUsed(res.attempts_used_at_tier ?? 0)
      setMaxAttempts(res.max_attempts_at_tier ?? 3)
      setStepsCompletedInSession(res.steps_completed_in_session ?? stepsCompletedInSession + 1)
      setRemediationPlan(res.remediation_plan ?? null)
      setHintCount(0)
      stepStartedAtRef.current = Date.now()
      setCompletedTiers((prev) => [...prev, { tier: submittedTier, score: res.step_score }])
      setPendingSubmissionId(generateSubmissionId())

      const isSameQuestionRetry =
        res.session_status === 'active' && !res.step_passed && res.next_step_item?.question_id === stepItem.question_id

      if (isSameQuestionRetry && res.tutor_feedback?.criteria_results) {
        const nextCriteriaMap: Record<string, PriorCriterionStatus> = {}
        for (const cr of res.tutor_feedback.criteria_results) {
          nextCriteriaMap[cr.name] = { score: cr.score, weight: cr.weight ?? 0, preserved_from_prior: cr.preserved_from_prior }
        }
        setPriorCriteriaStatus(nextCriteriaMap)
      } else {
        setPriorCriteriaStatus(null)
      }

      if (!wasMcq && !isSameQuestionRetry) clearEssayDraft()
      setRetryBannerText(
        isSameQuestionRetry
          ? (res.tutor_feedback?.summary ?? 'Bạn có thể chỉnh sửa và nộp lại câu trả lời theo gợi mở Socratic — các tiêu chí đã đạt vẫn được giữ lại.')
          : null,
      )
      setInlineRetryFeedback(isSameQuestionRetry ? (res.tutor_feedback ?? null) : null)

      if (wasMcq) {
        setMcqFeedback({ passed: res.step_passed, score: res.step_score, nextStep: res.next_step_item ?? null, explanation: res.tutor_feedback?.summary ?? null })
      } else if (res.tutor_feedback) {
        setTutorFeedback(res.tutor_feedback)
        setStepItem(res.next_step_item ?? null)
        setSelectedOption('')
        if (!isTerminalStep && !isSameQuestionRetry) setIsDrawerOpen(true)
      } else {
        setStepItem(res.next_step_item ?? null)
        setSelectedOption('')
      }
    } catch (err) {
      if (!mountedRef.current) return
      setError(err instanceof Error ? err.message : 'Lỗi khi nộp câu trả lời')
    } finally {
      if (mountedRef.current) setSubmitting(false)
    }
  }

  function handleContinueAfterMcq() {
    if (!mcqFeedback) return
    setStepItem(mcqFeedback.nextStep)
    setSelectedOption('')
    setMcqFeedback(null)
  }

  async function handleConfirmAbandon() {
    if (!sessionId) {
      setConfirmModalMode(null)
      onBackToRoadmap()
      return
    }
    setAbandoning(true)
    setError(null)
    if (stepItem) {
      setLastSubmittedTier(stepItem.depth_tier)
    }
    try {
      const res = await apiAbandonAssessmentV2(sessionId)
      if (!mountedRef.current) return
      setSessionStatus(res.session_status)
      setUpdatedComp(res.updated_competency)
      onProgressMutated?.()
      setStepItem(null)
      setMcqFeedback(null)
      setConfirmModalMode(null)
    } catch (err) {
      if (!mountedRef.current) return
      setError(err instanceof Error ? err.message : 'Không thể dừng phiên đánh giá')
      setConfirmModalMode(null)
    } finally {
      if (mountedRef.current) setAbandoning(false)
    }
  }

  const canSubmit = isMcq ? Boolean(selectedOption) : writtenExplanation.trim().length >= 25
  const isSpacedReview = sessionMode === 'spaced_review'
  const isMidSession = !loading && Boolean(stepItem) && sessionStatus === 'active' && !alreadyCompletedMode
  const handleRequestBack = () => (isMidSession ? setConfirmModalMode('back_exit') : onBackToRoadmap())

  const questionCard = stepItem ? (
    <div key={stepItem.question_id} className="pl-step-enter">
      <DepthProbeQuestionCard
        stepItem={stepItem}
        isSpacedReview={isSpacedReview}
        isMcq={isMcq}
        selectedOption={selectedOption}
        onSelectOption={setSelectedOption}
        writtenExplanation={writtenExplanation}
        onWrittenExplanationChange={setWrittenExplanation}
        mcqFeedback={mcqFeedback}
        canSubmit={canSubmit}
        submitting={submitting}
        attemptsUsed={attemptsUsed}
        maxAttempts={maxAttempts}
        retryBannerText={retryBannerText}
        inlineTutorFeedback={inlineRetryFeedback}
        priorCriteriaStatus={priorCriteriaStatus}
        showInlineRubric={false}
        showAbandonButton={false}
        onContinueAfterMcq={handleContinueAfterMcq}
        onRequestAbandon={() => setConfirmModalMode('abandon')}
        onSubmit={() => void handleSubmit()}
      />
    </div>
  ) : null

  return (
    <section
      className="w-full pb-8 space-y-6 text-on-surface"
      data-testid="scr12-depth-probe"
    >
      {/* 1. UNIFIED WORKSPACE BAR */}
      <ConceptWorkspaceBar
        backLabel="Quay lại"
        backAriaLabel={`Quay lại lộ trình ${getDomainDisplayName(domainSlug)}`}
        onBack={handleRequestBack}
        domainTitle={getDomainDisplayName(domainSlug)}
        conceptLabel={conceptTitle}
        currentStep="depth_probe"
        playbookCompleted={!needsPlaybookGate}
        depthNorm={needsPlaybookGate ? 0 : (updatedComp?.depth_level_norm ?? 0.25)}
        highestVerifiedTier={updatedComp?.highest_verified_tier ?? 0}
        hasCodeChallenge={hasCodeChallenge}
        showStepper={!isSpacedReview}
        onSelectStep={(step) => {
          if (step === 'playbook') { if (isMidSession && onOpenConceptPlaybook) setConfirmModalMode('playbook_exit'); else if (onOpenConceptPlaybook) onOpenConceptPlaybook(conceptSlug); else setIsPlaybookOpen(true) }
          if (step === 'engineering_lab' && onStartCodeSandbox) onStartCodeSandbox(conceptSlug)
        }}
        rightSlot={
          <div className="flex flex-wrap items-center gap-2">
            {!loading && sessionStatus === 'active' && stepItem && !isSpacedReview && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmModalMode('abandon')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-surface-container-low border border-outline-variant text-on-surface-variant hover:text-on-surface hover:border-brand text-xs font-medium transition-colors cursor-pointer disabled:opacity-45"
                data-testid="abandon-assessment-btn"
              >
                <LogOut className="w-3.5 h-3.5 text-outline" aria-hidden="true" />
                <span>{isPracticeRetake ? 'Dừng tự luyện' : 'Kết thúc & Chốt kết quả sớm?'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setHintCount((c) => c + 1)
                setIsPlaybookOpen(true)
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-primary-container text-on-primary-container hover:opacity-90 text-xs font-semibold cursor-pointer transition-opacity"
              data-testid="open-playbook-quick-drawer-btn"
            >
              <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Xem nhanh Lý thuyết</span>
            </button>
          </div>
        }
      />

      {isPracticeRetake && stepItem && (
        <div
          data-testid="practice-retake-banner"
          className="rounded-xl border border-primary/35 bg-primary-container/50 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
        >
          <span className="font-semibold text-on-primary-container">
            Chế độ Tự luyện lại · Kết quả 5/5 tầng đã đạt được bảo lưu nguyên vẹn
          </span>
          <button
            type="button"
            onClick={() => void initSession(false)}
            className="px-3 py-1 rounded-lg bg-surface-bright border border-outline-variant text-on-surface hover:border-brand font-semibold cursor-pointer transition-colors"
          >
            Về kết quả đã đạt
          </button>
        </div>
      )}

      {/* 2. 5-DEPTH STEPPER BAR */}
      {!needsPlaybookGate && (
        <DepthProbeStepperBar isSpacedReview={isSpacedReview} sessionStatus={sessionStatus} stepItem={stepItem} completedTiers={completedTiers} updatedComp={updatedComp} />
      )}

      {/* 3. MAIN ASSESSMENT WORKSPACE: 5/7 Split-Pane for Essay, Centered Focus Studio for MCQ & Outcome */}
      {!loading && stepItem && !isMcq ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <DepthProbeSidebar
            stepItem={stepItem}
            isMcq={false}
            completedTiers={completedTiers}
            priorCriteriaStatus={priorCriteriaStatus}
            tutorFeedback={tutorFeedback}
            onOpenTutorDrawer={() => setIsDrawerOpen(true)}
          />

          <div className="lg:col-span-7">
            <div className="bg-surface-bright rounded-2xl p-6 border border-outline-variant space-y-5">
              {error && (
                <StatusAlertBanner
                  variant={needsPlaybookGate ? 'warning' : 'error'}
                  message={error}
                  actionSlot={needsPlaybookGate && onOpenConceptPlaybook ? (
                    <button type="button" data-testid="depth-probe-go-playbook-btn" onClick={() => onOpenConceptPlaybook(conceptSlug)} className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-brand hover:bg-brand-deep text-on-brand text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors">
                      <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Mở Bài học Lý thuyết</span>
                    </button>
                  ) : undefined}
                  onRetry={!needsPlaybookGate && !stepItem && !updatedComp ? () => void initSession() : undefined}
                />
              )}
              {questionCard}
            </div>
          </div>
        </div>
      ) : (
        <div className="max-w-3xl mx-auto w-full">
          {!loading && !stepItem && updatedComp ? (
            <div className="space-y-4">
              {error && <StatusAlertBanner variant="error" message={error} />}
              <DepthProbeSummaryCard
                domainSlug={domainSlug}
                recDomainSlug={recDomainSlug}
                conceptSlug={conceptSlug}
                conceptTitle={conceptTitle}
                sessionStatus={sessionStatus}
                isSpacedReview={isSpacedReview}
                alreadyCompletedMode={alreadyCompletedMode}
                hasPausedPracticeSession={hasPausedPracticeSession}
                hasCodeChallenge={hasCodeChallenge}
                lastScore={lastScore}
                lastAttemptId={lastAttemptId}
                failedTier={lastSubmittedTier}
                remediationPlan={remediationPlan}
                tutorFeedback={tutorFeedback}
                updatedComp={updatedComp}
                conceptCompletedNow={conceptCompletedNow}
                sePhase1Completed={sePhase1Completed}
                domainCompleted={domainCompleted}
                unlockedConcepts={unlockedConcepts}
                onOpenTutorDrawer={() => setIsDrawerOpen(true)}
                onRestartPractice={() => void initSession(true)}
                onRetryCeiling={() => void initSession(false)}
                onOpenConceptPlaybook={onOpenConceptPlaybook}
                onStartCodeSandbox={onStartCodeSandbox}
                onNavigateNextStep={onNavigateNextStep}
                onBackToRoadmap={onBackToRoadmap}
                onProgressMutated={onProgressMutated}
              />
            </div>
          ) : (
            <div className="bg-surface-bright rounded-2xl p-6 border border-outline-variant space-y-5">
              {loading && (
                <LearnPageSkeleton variant="depth_probe" testId="depth-probe-loading" label={isSpacedReview ? 'Đang mở phiên Ôn tập Ebbinghaus...' : 'Đang mở phiên Kiểm tra Đào sâu 5 tầng...'} />
              )}

              {error && (
                <StatusAlertBanner
                  variant={needsPlaybookGate ? 'warning' : 'error'}
                  message={error}
                  actionSlot={needsPlaybookGate && onOpenConceptPlaybook ? (
                    <button type="button" data-testid="depth-probe-go-playbook-btn" onClick={() => onOpenConceptPlaybook(conceptSlug)} className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-brand hover:bg-brand-deep text-on-brand text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors">
                      <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Mở Bài học Lý thuyết</span>
                    </button>
                  ) : undefined}
                  onRetry={!needsPlaybookGate && !stepItem && !updatedComp ? () => void initSession() : undefined}
                />
              )}

              {!loading && questionCard && <div className="pl-view-enter">{questionCard}</div>}
            </div>
          )}
        </div>
      )}

      {/* Drawers & Modals */}
      <PlaybookQuickDrawer
        isOpen={isPlaybookOpen}
        onClose={() => setIsPlaybookOpen(false)}
        domainSlug={domainSlug}
        conceptSlug={conceptSlug}
        onOpenFullPlaybook={onOpenConceptPlaybook ? () => { setIsPlaybookOpen(false); if (isMidSession) setConfirmModalMode('playbook_exit'); else onOpenConceptPlaybook(conceptSlug) } : undefined}
      />

      <AiTutorRubricDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        conceptTitle={conceptTitle}
        graderSource={graderSource}
        stepScore={lastScore}
        tutorFeedback={tutorFeedback}
        updatedCompetency={updatedComp}
        hasNextStep={Boolean(stepItem)}
        nextTierNumber={stepItem?.depth_tier ?? null}
        onCompleteAndReturn={() => setIsDrawerOpen(false)}
      />

      <SafetyConfirmModal
        isOpen={confirmModalMode !== null}
        title={confirmModalMode === 'playbook_exit' ? 'Chuyển về trang Lý thuyết Playbook?' : confirmModalMode === 'back_exit' ? (isSpacedReview ? 'Rời trạm ôn tập đang làm dở?' : 'Rời phiên Kiểm tra Đào sâu đang làm dở?') : (isPracticeRetake ? 'Dừng phiên Tự luyện lại?' : 'Kết thúc & Chốt kết quả sớm?')}
        description={confirmModalMode === 'playbook_exit' ? (isSpacedReview ? 'Bạn đang làm dở câu ôn tập. Bạn có thể dùng "Xem nhanh Lý thuyết" để tra cứu tại chỗ, hoặc chuyển về trang Playbook đầy đủ.' : `Bạn đang làm dở Tầng ${stepItem?.depth_tier ?? 1}/5. Bạn có thể dùng "Xem nhanh Lý thuyết" để tra cứu tại chỗ, hoặc chuyển về trang Playbook đầy đủ (phiên kiểm tra sẽ tạm dừng).`) : confirmModalMode === 'back_exit' ? (isPracticeRetake ? 'Phiên tự luyện chưa hoàn tất. Điểm Đào sâu 5/5 tầng bạn đã đạt trước đó vẫn được bảo lưu nguyên vẹn. Bạn có chắc muốn quay về bản đồ lộ trình?' : isSpacedReview ? 'Bạn chưa nộp câu trả lời ôn tập. Nếu rời đi ngay bây giờ, độ bền ghi nhớ của chủ đề sẽ chưa được làm mới.' : `Bạn đang làm dở Tầng ${stepItem?.depth_tier ?? 1}/5. Bài viết nháp hiện tại được giữ trên trình duyệt, nhưng phiên kiểm tra sẽ tạm dừng nếu bạn rời đi lúc này.`) : (isPracticeRetake ? 'Điểm Đào sâu 5/5 tầng và quyền mở Thực hành Lab bạn đã đạt trước đó vẫn được bảo lưu nguyên vẹn.' : stepsCompletedInSession < 2 ? `Bạn mới hoàn thành ${stepsCompletedInSession}/2 bước tối thiểu nên hệ thống sẽ ghi nhận trạng thái Chưa đủ bằng chứng và giữ nguyên mức hiểu trước đó (không trừ hay cộng điểm).` : `Bạn đã hoàn thành ${stepsCompletedInSession} bước. Nếu kết thúc ngay, hệ thống sẽ chốt mốc năng lực ở Tầng đã vượt qua cao nhất và đóng phiên hiện tại.`)}
        confirmLabel={confirmModalMode === 'playbook_exit' ? 'Về trang Playbook' : confirmModalMode === 'back_exit' ? 'Rời khỏi & Về lộ trình' : (isPracticeRetake ? 'Xác nhận dừng tự luyện' : 'Xác nhận kết thúc sớm')}
        confirmTestId={confirmModalMode === 'playbook_exit' ? 'depth-probe-confirm-playbook-btn' : confirmModalMode === 'back_exit' ? 'depth-probe-confirm-back-btn' : undefined}
        cancelLabel="Tiếp tục làm bài"
        variant="warning"
        isSubmitting={confirmModalMode === 'abandon' ? abandoning : false}
        onConfirm={() => { if (confirmModalMode === 'playbook_exit') { setConfirmModalMode(null); onOpenConceptPlaybook?.(conceptSlug) } else if (confirmModalMode === 'back_exit') { setConfirmModalMode(null); onBackToRoadmap() } else if (confirmModalMode === 'abandon') { void handleConfirmAbandon() } }}
        onCancel={() => setConfirmModalMode(null)}
      />
    </section>
  )
}
