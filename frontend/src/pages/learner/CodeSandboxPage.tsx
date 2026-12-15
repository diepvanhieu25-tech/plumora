import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, BookOpen, Clock } from 'lucide-react'
import { apiGetCodeChallenge, apiRunCodeSandbox, apiSubmitCodeSandbox } from '../../api'
import { CodeExecutionConsole } from '../../components/assessment/CodeExecutionConsole'
import { formatTestInputCall, formatTestValue } from '../../utils/labFormatting'
import { CodeSyntaxEditor } from '../../components/assessment/CodeSyntaxEditor'
import { EngineeringLabWorkspace } from '../../components/assessment/EngineeringLabWorkspace'
import { InteractiveReviewLabPanel } from '../../components/assessment/InteractiveReviewLabPanel'
import { LabOutcomeView } from '../../components/assessment/LabOutcomeView'
import { ConceptWorkspaceBar } from '../../components/learner/ConceptWorkspaceBar'
import { ConceptModeBanner } from '../../components/learner/ConceptModeBanner'
import { PlaybookQuickDrawer } from '../../components/learner/PlaybookQuickDrawer'
import { StatusAlertBanner } from '../../components/ui/StatusAlertBanner'
import { useAsyncQuery } from '../../hooks/useAsyncQuery'
import { useDraftStorage } from '../../hooks/useDraftStorage'
import { useStaggerGrid } from '../../hooks/useMotion'
import { useStagedTestRunner } from '../../hooks/useStagedTestRunner'
import type {
  CodeSandboxRunResponse,
  CodeSandboxSubmitResponse,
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
}

export function CodeSandboxPage({
  domainSlug,
  recDomainSlug,
  conceptSlug,
  onBackToRoadmap,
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
  )

  const draftKey = challenge ? `plumora_draft_code_${conceptSlug}_${challenge.challenge_id}` : ''
  const [code, setCode, clearCodeDraft] = useDraftStorage(
    draftKey,
    challenge?.buggy_starter_code ?? '',
  )

  const [result, setResult] = useState<CodeSandboxSubmitResponse | CodeSandboxRunResponse | null>(null)
  const [runMode, setRunMode] = useState<'try' | 'submit'>('submit')
  const [trying, setTrying] = useState(false)
  const [running, setRunning] = useState(false)
  const [runCount, setRunCount] = useState(0)
  const [runError, setRunError] = useState<string | null>(null)
  const [isPlaybookOpen, setIsPlaybookOpen] = useState(false)
  const [leftTab, setLeftTab] = useState<'spec' | 'tests'>('spec')
  const [preferCodeMode, setPreferCodeMode] = useState(false)
  const [reviewResetKey, setReviewResetKey] = useState(0)
  const [isLabPracticeMode, setIsLabPracticeMode] = useState(false)
  const [completionState, setCompletionState] = useState<LabCompletionState | null>(null)
  const [showOutcomeView, setShowOutcomeView] = useState(false)
  const { stagePhase, revealedCount, runStagedReveal, resetStaged } = useStagedTestRunner()

  const openedAtRef = useRef<number>(Date.now())
  const preloadedPassedRef = useRef<string | null>(null)
  const testRowsRef = useRef<HTMLDivElement | null>(null)
  const consoleRef = useRef<HTMLDivElement | null>(null)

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
    setShowOutcomeView(false)
    resetStaged()
    openedAtRef.current = Date.now()
  }, [conceptSlug, domainSlug, resetStaged])

  useEffect(() => {
    if (!challenge) return
    if (
      challenge.already_passed &&
      challenge.last_passed_code &&
      !isLabPracticeMode &&
      preloadedPassedRef.current !== challenge.challenge_id
    ) {
      preloadedPassedRef.current = challenge.challenge_id
      setCode(challenge.last_passed_code)
      return
    }
    if (!code) {
      setCode(challenge.buggy_starter_code)
    }
  }, [challenge, code, isLabPracticeMode, setCode])

  useStaggerGrid(
    testRowsRef,
    '[data-test-result-row]',
    [(result as CodeSandboxSubmitResponse | null)?.attempt_id, runCount],
  )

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
      await runStagedReveal(res.test_results.length)

      if (res.code_score >= 1.0) {
        onProgressMutated?.()
        setCompletionState({
          attemptId: res.attempt_id,
          competency: res.updated_competency,
          unlockedConcepts: res.unlocked_concepts ?? [],
        })
      } else {
        window.setTimeout(() => {
          consoleRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' })
        }, 60)
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi thực thi mã nguồn'
      setRunError(msg)
      onNotify?.(msg, 'error')
    } finally {
      setRunning(false)
    }
  }

  const ext =
    challenge?.language === 'sql'
      ? 'sql'
      : challenge?.language === 'javascript'
        ? 'js'
        : 'py'

  const submittedResult = result && 'updated_competency' in result ? result : null

  return (
    <section
      className="w-full pb-6 space-y-4 text-on-surface"
      data-testid="scr13-code-sandbox"
    >
      <ConceptWorkspaceBar
        backLabel={`Lộ trình (${getDomainDisplayName(domainSlug)})`}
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
          if (step === 'playbook') setIsPlaybookOpen(true)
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

      {loading && (
        <div className="grid grid-cols-1 lg:grid-cols-12 rounded-xl border border-outline-variant overflow-hidden">
          <div className="lg:col-span-5 h-96 bg-surface-bright animate-pulse border-r border-outline-variant" />
          <div className="lg:col-span-7 h-96 bg-obsidian animate-pulse" />
        </div>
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

      {!loading && challenge && (
        <>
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
                setIsLabPracticeMode(true)
                clearCodeDraft()
                setResult(null)
                setRunError(null)
                setCompletionState(null)
                setShowOutcomeView(false)
                setCode(challenge.buggy_starter_code)
                setReviewResetKey((k) => k + 1)
              }}
            />
          )}

          {challenge.is_locked && (
            <StatusAlertBanner
              variant="warning"
              title="Engineering Lab đang tạm khóa (chưa đạt mốc 75% Đào sâu 5 tầng)"
              message={
                challenge.lock_reason ??
                `Mức hiểu hiện tại của bạn là ${Math.round((challenge.current_depth_norm ?? 0) * 100)}%. Hãy hoàn thành Kiểm tra Đào sâu 5 tầng đạt >= 75% để mở khóa nộp bài Engineering Lab.`
              }
              data-testid="sandbox-locked-banner"
              actionSlot={
                onStartDepthProbe ? (
                  <button
                    type="button"
                    onClick={() => onStartDepthProbe(conceptSlug)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-primary text-on-primary text-xs font-semibold cursor-pointer"
                  >
                    <span>Sang Kiểm tra Đào sâu 5 tầng ngay</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                ) : undefined
              }
            />
          )}

          {showOutcomeView && completionState ? (
            <LabOutcomeView
              domainSlug={domainSlug}
              recDomainSlug={recDomainSlug}
              conceptTitle={challenge.title}
              attemptId={completionState.attemptId}
              competency={completionState.competency}
              unlockedConcepts={completionState.unlockedConcepts}
              onBackToWorkspace={() => setShowOutcomeView(false)}
              onOpenConcept={onOpenConceptPlaybook}
              onBackToRoadmap={onBackToRoadmap}
              onOpenHub={onOpenHub}
              onNavigateNextStep={onNavigateNextStep}
              onProgressMutated={onProgressMutated}
            />
          ) : (
            <div className="rounded-xl border border-outline-variant bg-surface-bright overflow-hidden grid grid-cols-1 lg:grid-cols-12 lg:h-[calc(100dvh-204px)] lg:min-h-[540px] lg:grid-rows-[minmax(0,1fr)]">
              {/* LEFT PANE (5 cols): Tabbed Lab Spec & Public Test Cases */}
              <aside className="min-h-0 min-w-0 lg:col-span-5 lg:h-full lg:overflow-y-auto overflow-x-clip border-b lg:border-b-0 lg:border-r border-outline-variant flex flex-col">
                <div className="flex border-b border-outline-variant bg-surface-bright px-3 pt-2 gap-1 shrink-0 lg:sticky lg:top-0 z-20">
                  <button
                    type="button"
                    onClick={() => setLeftTab('spec')}
                    className={`px-3.5 py-2 text-xs font-semibold rounded-t-lg border-b-2 transition-colors cursor-pointer ${
                      leftTab === 'spec'
                        ? 'bg-surface-bright text-on-surface border-brand'
                        : 'text-on-surface-variant border-transparent hover:text-on-surface'
                    }`}
                  >
                    Đề bài &amp; Bối cảnh
                  </button>
                  {!useInteractiveReview && (
                    <button
                      type="button"
                      onClick={() => setLeftTab('tests')}
                      className={`px-3.5 py-2 text-xs font-semibold rounded-t-lg border-b-2 transition-colors cursor-pointer ${
                        leftTab === 'tests'
                          ? 'bg-surface-bright text-on-surface border-brand'
                          : 'text-on-surface-variant border-transparent hover:text-on-surface'
                      }`}
                    >
                      Test Cases ({challenge.public_test_cases.length})
                    </button>
                  )}
                </div>

                {leftTab === 'spec' || useInteractiveReview ? (
                  <EngineeringLabWorkspace
                    challenge={challenge}
                    embedded
                    hideModeContext={useInteractiveReview}
                  />
                ) : (
                  <div className="p-5 space-y-3 flex-1 bg-surface-bright">
                    <div className="flex items-center justify-between">
                      <h2 className="text-xs font-mono font-semibold text-on-surface-variant">
                        Bộ kiểm thử công khai ({challenge.public_test_cases.length})
                      </h2>
                      <span className="text-xs text-outline font-medium">
                        + Kiểm thử biên tự động
                      </span>
                    </div>

                    <div className="divide-y divide-outline-variant border-t border-outline-variant">
                      {challenge.public_test_cases.map((tc, idx) => (
                        <div key={`${tc.name}-${idx}`} className="py-3 flex items-start gap-2.5">
                          <span className="px-1.5 py-0.5 rounded bg-surface-container-low border border-outline-variant text-on-surface-variant flex items-center justify-center text-[11px] font-mono font-semibold shrink-0 mt-0.5 tabular-nums">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <div className="text-xs min-w-0 flex-1 space-y-1.5">
                            <p className="font-semibold text-on-surface">{tc.name}</p>
                            <div className="font-mono text-[11px] text-on-surface-variant space-y-1">
                              <div>
                                <span className="text-outline">Đầu vào: </span>
                                <code className="bg-surface-container-low px-1.5 py-0.5 rounded text-on-surface font-medium border border-outline-variant break-words">
                                  {formatTestInputCall(tc.call, challenge.language) ?? tc.call}
                                </code>
                              </div>
                              <div>
                                <span className="text-outline">Kỳ vọng: </span>
                                <code className="bg-surface-container-low px-1.5 py-0.5 rounded text-primary font-medium border border-outline-variant break-words">
                                  {formatTestValue(tc.expected)}
                                </code>
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </aside>

              {/* RIGHT PANE (7 cols): Interactive Review Lab OR Dark Slate IDE + Execution Console */}
              <div className="min-h-0 min-w-0 lg:col-span-7 lg:h-full lg:overflow-y-auto flex flex-col bg-surface-bright">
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
                    onOpenOutcomeView={() => setShowOutcomeView(true)}
                    onBackToRoadmap={onBackToRoadmap}
                    onNotify={onNotify}
                    onSwitchToCodeMode={allowCodeFallback ? () => setPreferCodeMode(true) : undefined}
                    onSubmitted={(res) => {
                      if (res.passed) {
                        onProgressMutated?.()
                        setCompletionState({
                          attemptId: res.attempt_id,
                          competency: res.updated_competency,
                          unlockedConcepts: res.unlocked_concepts ?? [],
                        })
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
                          className="font-semibold text-primary hover:underline cursor-pointer"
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
        </>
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
