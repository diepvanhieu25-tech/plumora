import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, BookOpen, Clock } from 'lucide-react'
import { apiGetCodeChallenge, apiRunCodeSandbox, apiSubmitCodeSandbox } from '../../api'
import { CodeExecutionConsole } from '../../components/assessment/CodeExecutionConsole'
import { CodeSyntaxEditor } from '../../components/assessment/CodeSyntaxEditor'
import { EngineeringLabWorkspace } from '../../components/assessment/EngineeringLabWorkspace'
import { InteractiveReviewLabPanel } from '../../components/assessment/InteractiveReviewLabPanel'
import type { PersistedReviewSubmission } from '../../utils/reviewLabCopy'
import { LabOutcomeView } from '../../components/assessment/LabOutcomeView'
import { LabPublicTestsList } from '../../components/assessment/LabPublicTestsList'
import { LabSubmissionHistoryTab } from '../../components/assessment/LabSubmissionHistoryTab'
import { ConceptWorkspaceBar } from '../../components/learner/ConceptWorkspaceBar'
import { ConceptModeBanner } from '../../components/learner/ConceptModeBanner'
import { PlaybookQuickDrawer } from '../../components/learner/PlaybookQuickDrawer'
import { LearnPageSkeleton } from '../../components/learner/LearnPageSkeleton'
import { StatusAlertBanner } from '../../components/ui/StatusAlertBanner'
import { useAsyncQuery } from '../../hooks/useAsyncQuery'
import { useDraftStorage } from '../../hooks/useDraftStorage'
import { useStagedTestRunner } from '../../hooks/useStagedTestRunner'
import type {
  CodeSandboxRunResponse,
  CodeSandboxSubmitResponse,
  LastPassedCodeResultOut,
  ToastType,
  UnlockedConceptRef,
  UpdatedCompetencyOut,
} from '../../types'
import { getDomainDisplayName } from '../../utils/learningUiFormatters'
import { generateSubmissionId } from '../../utils/submission'
import { extractErrorLineNumber } from '../../utils/syntaxTokenizer'

interface CodeSandboxPageProps {
  domainSlug: string
  recDomainSlug?: string
  conceptSlug: string
  onBackToRoadmap: () => void
  onChooseNextGoal?: () => void
  onOpenHub?: () => void
  onOpenConceptPlaybook?: (conceptSlug: string) => void
  onStartDepthProbe?: (conceptSlug: string) => void
  onNavigateNextStep?: (slug: string, mode: string, targetDomainSlug?: string) => void
  onProgressMutated?: () => void
  onNotify?: (message: string, type?: ToastType) => void
}

interface LabCompletionState {
  attemptId: string
  competency: UpdatedCompetencyOut
  unlockedConcepts: UnlockedConceptRef[]
  domainCompleted?: boolean
  sePhase1Completed?: boolean
}

export function CodeSandboxPage({
  domainSlug,
  recDomainSlug,
  conceptSlug,
  onBackToRoadmap,
  onChooseNextGoal,
  onOpenHub,
  onOpenConceptPlaybook,
  onStartDepthProbe,
  onNavigateNextStep,
  onProgressMutated,
  onNotify,
}: CodeSandboxPageProps) {
  const { data: challenge, loading, errorMessage: loadError, refetch } = useAsyncQuery(
    (signal) => apiGetCodeChallenge(conceptSlug, domainSlug, signal),
    [conceptSlug, domainSlug],
    { cacheKey: `learner:lab:${domainSlug}:${conceptSlug}` },
  )

  const draftKey = challenge ? `plumora_draft_code_${conceptSlug}_${challenge.challenge_id}` : ''
  const [code, setCode, clearCodeDraft] = useDraftStorage(
    draftKey,
    challenge?.buggy_starter_code ?? '',
  )

  const [result, setResult] = useState<
    CodeSandboxSubmitResponse | CodeSandboxRunResponse | LastPassedCodeResultOut | null
  >(null)
  const [runMode, setRunMode] = useState<'try' | 'submit'>('submit')
  const [trying, setTrying] = useState(false)
  const [running, setRunning] = useState(false)
  const [runCount, setRunCount] = useState(0)
  const [runError, setRunError] = useState<string | null>(null)
  const [isPlaybookOpen, setIsPlaybookOpen] = useState(false)
  const [leftTab, setLeftTab] = useState<'spec' | 'tests' | 'history'>('spec')
  const [preferCodeMode, setPreferCodeMode] = useState(false)
  const [reviewResetKey, setReviewResetKey] = useState(0)
  const [isLabPracticeMode, setIsLabPracticeMode] = useState(false)
  const [historyRefreshTick, setHistoryRefreshTick] = useState(0)
  const [completionState, setCompletionState] = useState<LabCompletionState | null>(null)
  const [lastSubmittedReview, setLastSubmittedReview] = useState<PersistedReviewSubmission | null>(null)
  const [showOutcomeView, setShowOutcomeView] = useState(false)
  const { stagePhase, revealedCount, runStagedReveal, resetStaged } = useStagedTestRunner()

  const openedAtRef = useRef<number>(Date.now())
  const preloadedPassedRef = useRef<string | null>(null)
  const initializedChallengeIdRef = useRef<string | null>(null)
  const consoleScrollTimerRef = useRef<number | null>(null)
  const testRowsRef = useRef<HTMLDivElement | null>(null)
  const consoleRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => () => { if (consoleScrollTimerRef.current !== null) window.clearTimeout(consoleScrollTimerRef.current) }, [])

  useEffect(() => {
    setPreferCodeMode(false)
    setIsLabPracticeMode(false)
    setReviewResetKey(0)
    setResult(null)
    setRunMode('submit')
    setRunCount(0)
    setRunError(null)
    setLeftTab('spec')
    setCompletionState(null)
    setLastSubmittedReview(null)
    setShowOutcomeView(false)
    resetStaged()
    initializedChallengeIdRef.current = null
    preloadedPassedRef.current = null
    openedAtRef.current = Date.now()
  }, [conceptSlug, domainSlug, resetStaged])

  useEffect(() => {
    if (!challenge) return
    if (challenge.already_passed && !isLabPracticeMode && challenge.last_passed_result && !result) {
      setResult(challenge.last_passed_result)
      setRunMode('submit')
    }
    if (challenge.already_passed && challenge.last_passed_code && !isLabPracticeMode && preloadedPassedRef.current !== challenge.challenge_id) {
      preloadedPassedRef.current = challenge.challenge_id
      initializedChallengeIdRef.current = challenge.challenge_id
      setCode(challenge.last_passed_code)
      return
    }
    if (initializedChallengeIdRef.current !== challenge.challenge_id) {
      initializedChallengeIdRef.current = challenge.challenge_id
      if (!code) setCode(challenge.buggy_starter_code)
    }
  }, [challenge, code, isLabPracticeMode, result, setCode])

  const hasInteractiveArtifact = Boolean(
    challenge &&
      (challenge.lab_type === 'pr_review' || challenge.lab_type === 'incident_triage') &&
      Array.isArray(challenge.lab_config?.artifact_lines) &&
      challenge.lab_config.artifact_lines.length > 0,
  )
  const allowCodeFallback = challenge?.lab_config?.allow_code_sandbox_fallback === true
  const useInteractiveReview = hasInteractiveArtifact && !(allowCodeFallback && preferCodeMode)

  const firstErrorLine = useMemo(() => {
    if (!result) return null
    const firstErr = result.test_results.find((t) => !t.passed && t.error)?.error
    return extractErrorLineNumber(firstErr ?? runError)
  }, [result, runError])

  async function handleTryRunSandbox() {
    if (!challenge || !code.trim() || running || trying) return
    setTrying(true)
    setRunError(null)
    setShowOutcomeView(false)
    try {
      const res = await apiRunCodeSandbox(
        conceptSlug,
        {
          challenge_id: challenge.challenge_id,
          language: challenge.language,
          source_code: code,
        },
        domainSlug,
      )
      setResult(res)
      setRunMode('try')
      setRunCount((c) => c + 1)
      await runStagedReveal(res.test_results.length)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi chạy thử mã nguồn'
      setRunError(msg)
      onNotify?.(msg, 'error')
    } finally {
      setTrying(false)
    }
  }

  async function handleRunSandbox() {
    if (!challenge || !code.trim() || running || trying) return
    setRunning(true)
    setRunError(null)
    setShowOutcomeView(false)
    try {
      const res = await apiSubmitCodeSandbox(
        conceptSlug,
        {
          submission_id: generateSubmissionId(),
          challenge_id: challenge.challenge_id,
          language: challenge.language,
          source_code: code,
          latency_ms: Math.max(0, Date.now() - openedAtRef.current),
        },
        domainSlug,
      )
      setResult(res)
      setRunMode('submit')
      setRunCount((c) => c + 1)
      setHistoryRefreshTick((t) => t + 1)
      await runStagedReveal(res.test_results.length)

      if (res.code_score >= 1.0) {
        onProgressMutated?.()
        setCompletionState({
          attemptId: res.attempt_id,
          competency: res.updated_competency,
          unlockedConcepts: res.unlocked_concepts ?? [],
          domainCompleted: Boolean(res.domain_completed),
          sePhase1Completed: Boolean(res.se_phase1_completed),
        })
      } else {
        if (consoleScrollTimerRef.current !== null) window.clearTimeout(consoleScrollTimerRef.current)
        consoleScrollTimerRef.current = window.setTimeout(() => { consoleScrollTimerRef.current = null; consoleRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' }) }, 60)
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi thực thi mã nguồn'
      setRunError(msg)
      onNotify?.(msg, 'error')
    } finally {
      setRunning(false)
    }
  }

  const ext = challenge?.language === 'sql' ? 'sql' : challenge?.language === 'javascript' ? 'js' : 'py'

  const submittedResult = result && 'updated_competency' in result ? result : null

  return (
    <section
      className="w-full pb-6 space-y-4 text-on-surface"
      data-testid="scr13-code-sandbox"
    >
      <ConceptWorkspaceBar
        backLabel="Quay lại"
        backAriaLabel={`Quay lại lộ trình ${getDomainDisplayName(domainSlug)}`}
        onBack={onBackToRoadmap}
        domainTitle={getDomainDisplayName(domainSlug)}
        conceptLabel={challenge?.title ?? conceptSlug}
        currentStep="engineering_lab"
        playbookCompleted
        depthNorm={
          completionState?.competency.depth_level_norm ??
          submittedResult?.updated_competency.depth_level_norm ??
          challenge?.current_depth_norm ??
          0
        }
        highestVerifiedTier={
          completionState?.competency.highest_verified_tier ??
          submittedResult?.updated_competency.highest_verified_tier ??
          challenge?.highest_verified_tier ??
          0
        }
        hasCodeChallenge
        showStepper={Boolean(!loading && challenge)}
        onSelectStep={(step) => {
          if (step === 'playbook') { if (onOpenConceptPlaybook) onOpenConceptPlaybook(conceptSlug); else setIsPlaybookOpen(true) }
          if (step === 'depth_probe' && onStartDepthProbe) onStartDepthProbe(conceptSlug)
        }}
        rightSlot={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsPlaybookOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary-container text-on-primary-container hover:opacity-90 text-xs font-semibold cursor-pointer transition-opacity"
              data-testid="open-playbook-quick-drawer-btn"
            >
              <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Lý thuyết</span>
            </button>
            {challenge && !useInteractiveReview && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-surface-bright border border-outline-variant text-xs text-on-surface-variant font-mono tabular-nums">
                <Clock className="w-3.5 h-3.5 text-tertiary" aria-hidden="true" />
                &le; {challenge.timeout_ms}ms · {challenge.memory_limit_mb}MB
              </span>
            )}
          </div>
        }
      />

      {loading && !challenge && (
        <LearnPageSkeleton
          variant="code_sandbox"
          testId="code-sandbox-loading"
          label="Đang khởi tạo môi trường Engineering Lab..."
        />
      )}

      {!loading && !challenge && loadError && (
        <StatusAlertBanner
          variant="warning"
          title="Chưa có bài tập thực hành khả dụng"
          message={loadError}
          onRetry={refetch}
          actionSlot={
            <button
              type="button"
              onClick={onBackToRoadmap}
              className="px-3.5 py-1.5 rounded-lg bg-primary text-on-primary text-xs font-semibold cursor-pointer"
            >
              Quay về Lộ trình
            </button>
          }
        />
      )}

      {challenge && (
        <div className="pl-view-enter space-y-4">
          {challenge.already_passed && (
            <ConceptModeBanner
              bannerTestId="sandbox-already-passed-banner"
              detail={
                challenge.passed_at
                  ? `Thực hành Lab 100% · Đạt ${new Date(challenge.passed_at).toLocaleDateString('vi-VN')}`
                  : 'Thực hành Lab 100%'
              }
              retryLabel="Tự luyện lại"
              retryTestId="sandbox-retry-from-scratch-btn"
              onRetry={() => {
                setIsLabPracticeMode(true); clearCodeDraft(); setResult(null); setRunError(null)
                setCompletionState(null); setLastSubmittedReview(null); setShowOutcomeView(false)
                setCode(challenge.buggy_starter_code); setReviewResetKey((k) => k + 1)
              }}
            />
          )}

          {challenge.is_locked && (
            <div
              data-testid="sandbox-locked-banner"
              className="rounded-2xl border border-ai-sunlit-border bg-ai-sunlit-bg px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-ai-sunlit-text"
            >
              <span className="font-medium leading-relaxed">
                Lab tạm khóa · Đạt Tầng 5 (&ge; 75%) ở Đào sâu 5 tầng để mở khóa (hiện{' '}
                {Math.round((challenge.current_depth_norm ?? 0) * 100)}%).
              </span>
              {onStartDepthProbe && (
                <button
                  type="button"
                  onClick={() => onStartDepthProbe(conceptSlug)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-brand hover:bg-brand-deep text-on-brand text-xs font-semibold cursor-pointer shrink-0 transition-colors"
                >
                  <span>Sang Đào sâu 5 tầng</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          )}

          {showOutcomeView && completionState ? (
            <div>
              <LabOutcomeView
                domainSlug={domainSlug}
                recDomainSlug={recDomainSlug}
                conceptTitle={challenge.title}
                attemptId={completionState.attemptId}
                competency={completionState.competency}
                unlockedConcepts={completionState.unlockedConcepts}
                pathCompleted={Boolean(completionState.domainCompleted)}
                phase1Completed={Boolean(completionState.sePhase1Completed)}
                onBackToWorkspace={() => setShowOutcomeView(false)}
                onOpenConcept={onOpenConceptPlaybook}
                onBackToRoadmap={onBackToRoadmap}
                onChooseNextGoal={onChooseNextGoal}
                onOpenHub={onOpenHub}
                onNavigateNextStep={onNavigateNextStep}
                onProgressMutated={onProgressMutated}
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:h-[calc(100dvh-204px)] lg:min-h-[540px] lg:grid-rows-[minmax(0,1fr)]">
              {/* LEFT PANE (5 cols): Crisp White Problem Pane + Clean Pill Tabs */}
              <aside className="min-h-0 min-w-0 lg:col-span-5 lg:h-full lg:overflow-y-auto overflow-x-clip rounded-2xl border border-outline-variant bg-surface-bright shadow-2xs flex flex-col">
                <div className="bg-surface-bright/95 backdrop-blur-xs px-4 py-3 border-b border-outline-variant/80 shrink-0 lg:sticky lg:top-0 z-20 flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setLeftTab('spec')}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                        leftTab === 'spec'
                          ? 'bg-brand text-on-brand'
                          : 'bg-surface-container-low text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      Đề bài &amp; Bối cảnh
                    </button>
                    {!useInteractiveReview && (
                      <button
                        type="button"
                        onClick={() => setLeftTab('tests')}
                        className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                          leftTab === 'tests'
                            ? 'bg-brand text-on-brand'
                            : 'text-on-surface-variant hover:text-on-surface'
                        }`}
                      >
                        Test Cases ({challenge.public_test_cases.length})
                      </button>
                    )}
                    <button
                      type="button"
                      data-testid="lab-tab-history"
                      onClick={() => setLeftTab('history')}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                        leftTab === 'history'
                          ? 'bg-brand text-on-brand'
                          : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      Lịch sử nộp bài
                    </button>
                </div>

                {leftTab === 'history' ? (
                  <LabSubmissionHistoryTab
                    conceptSlug={conceptSlug}
                    refreshTick={historyRefreshTick}
                    canLoadIntoEditor={!useInteractiveReview && !(Boolean(challenge.already_passed) && !isLabPracticeMode)}
                    onLoadCode={(loadedCode) => {
                      if (loadedCode) setCode(loadedCode)
                    }}
                  />
                ) : leftTab === 'spec' || useInteractiveReview ? (
                  <EngineeringLabWorkspace
                    challenge={challenge}
                    embedded
                    hideModeContext={useInteractiveReview}
                  />
                ) : (
                  <LabPublicTestsList
                    language={challenge.language}
                    publicTestCases={challenge.public_test_cases}
                  />
                )}
              </aside>

              {/* RIGHT PANE (7 cols): Interactive Review Lab OR Dark Slate IDE + Execution Console */}
              <div className="min-h-0 min-w-0 lg:col-span-7 lg:h-full lg:overflow-y-auto flex flex-col rounded-2xl overflow-hidden border border-outline-variant bg-surface-bright">
                {useInteractiveReview ? (
                  <InteractiveReviewLabPanel
                    key={`${challenge.challenge_id}-${reviewResetKey}`}
                    domainSlug={domainSlug}
                    conceptSlug={conceptSlug}
                    challenge={challenge}
                    isLocked={Boolean(challenge.is_locked)}
                    isPracticeMode={isLabPracticeMode}
                    openedAtMs={openedAtRef.current}
                    hasCompletionState={Boolean(completionState)}
                    persistedReview={isLabPracticeMode ? null : lastSubmittedReview}
                    onOpenOutcomeView={() => setShowOutcomeView(true)}
                    onBackToRoadmap={onBackToRoadmap}
                    onNotify={onNotify}
                    onSwitchToCodeMode={allowCodeFallback ? () => setPreferCodeMode(true) : undefined}
                    onSubmitted={(res, submission) => {
                      if (submission) {
                        setLastSubmittedReview(submission)
                      }
                      setHistoryRefreshTick((t) => t + 1)
                      if (res.passed) {
                        setIsLabPracticeMode(false)
                        onProgressMutated?.()
                        setCompletionState({
                          attemptId: res.attempt_id,
                          competency: res.updated_competency,
                          unlockedConcepts: res.unlocked_concepts ?? [],
                          domainCompleted: Boolean(res.domain_completed),
                          sePhase1Completed: Boolean(res.se_phase1_completed),
                        })
                        void refetch()
                      }
                    }}
                  />
                ) : (
                  <>
                    {hasInteractiveArtifact && (
                      <div className="px-4 py-2 bg-surface-container-low border-b border-outline-variant flex items-center justify-between text-xs">
                        <span className="text-on-surface-variant">
                          Đang ở chế độ Code Sandbox nâng cao
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setPreferCodeMode(false)
                            setLeftTab('spec')
                          }}
                          className="font-semibold text-primary px-2.5 py-1 rounded-lg hover:bg-primary-container/50 transition-colors cursor-pointer"
                        >
                          Quay lại PR Review / Incident Triage
                        </button>
                      </div>
                    )}

                    <CodeSyntaxEditor
                      filename={`${conceptSlug}.${ext}`}
                      language={challenge.language}
                      value={code}
                      onChange={setCode}
                      onReset={() => {
                        clearCodeDraft()
                        setCode(challenge.buggy_starter_code)
                      }}
                      onTryRun={() => void handleTryRunSandbox()}
                      onRun={() => void handleRunSandbox()}
                      isLocked={Boolean(challenge.is_locked)}
                      readOnly={Boolean(challenge.already_passed) && !isLabPracticeMode}
                      running={running}
                      trying={trying}
                      errorLine={firstErrorLine}
                      embedded
                    />

                    <CodeExecutionConsole
                      language={challenge.language}
                      timeoutMs={challenge.timeout_ms}
                      running={running || trying}
                      runCount={runCount}
                      runMode={runMode}
                      stagePhase={stagePhase}
                      revealedCount={revealedCount}
                      runError={runError}
                      result={result}
                      hasCompletionState={Boolean(completionState)}
                      onOpenCompletionModal={() => setShowOutcomeView(true)}
                      consoleRef={consoleRef}
                      testRowsRef={testRowsRef}
                    />
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      <PlaybookQuickDrawer
        isOpen={isPlaybookOpen}
        onClose={() => setIsPlaybookOpen(false)}
        domainSlug={domainSlug}
        conceptSlug={conceptSlug}
      />
    </section>
  )
}
