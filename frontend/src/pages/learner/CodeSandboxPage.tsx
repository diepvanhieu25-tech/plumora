import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Cpu,
  ShieldCheck,
  XCircle,
} from 'lucide-react'
import { apiGetCodeChallenge, apiSubmitCodeSandbox } from '../../api'
import { CodeSyntaxEditor } from '../../components/assessment/CodeSyntaxEditor'
import { EngineeringLabWorkspace } from '../../components/assessment/EngineeringLabWorkspace'
import { AdaptiveNextStepCard } from '../../components/learner/AdaptiveNextStepCard'
import { ConceptWorkspaceBar } from '../../components/learner/ConceptWorkspaceBar'
import { PlaybookQuickDrawer } from '../../components/learner/PlaybookQuickDrawer'
import { QuickZpdFeedbackBar } from '../../components/learner/QuickZpdFeedbackBar'
import { TopicCompletionCard } from '../../components/learner/TopicCompletionCard'
import { AnimatedCounter } from '../../components/ui/AnimatedCounter'
import { StatusAlertBanner } from '../../components/ui/StatusAlertBanner'
import { useAsyncQuery } from '../../hooks/useAsyncQuery'
import { useDraftStorage } from '../../hooks/useDraftStorage'
import { useStaggerGrid } from '../../hooks/useMotion'
import type { CodeSandboxSubmitResponse } from '../../types'
import { generateSubmissionId } from '../../utils/submission'
import { extractErrorLineNumber } from '../../utils/syntaxTokenizer'

interface CodeSandboxPageProps {
  domainSlug: string
  conceptSlug: string
  onBackToRoadmap: () => void
  onOpenHub?: () => void
  onOpenConceptPlaybook?: (conceptSlug: string) => void
  onStartDepthProbe?: (conceptSlug: string) => void
  onNavigateNextStep?: (slug: string, mode: string) => void
  onProgressMutated?: () => void
}

export function CodeSandboxPage({
  domainSlug,
  conceptSlug,
  onBackToRoadmap,
  onOpenHub,
  onOpenConceptPlaybook,
  onStartDepthProbe,
  onNavigateNextStep,
  onProgressMutated,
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

  const [result, setResult] = useState<CodeSandboxSubmitResponse | null>(null)
  const [running, setRunning] = useState(false)
  const [runError, setRunError] = useState<string | null>(null)
  const [isPlaybookOpen, setIsPlaybookOpen] = useState(false)
  const [leftTab, setLeftTab] = useState<'spec' | 'tests'>('spec')

  const openedAtRef = useRef<number>(Date.now())
  const preloadedPassedRef = useRef<string | null>(null)
  const testRowsRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!challenge) return
    if (
      challenge.already_passed &&
      challenge.last_passed_code &&
      preloadedPassedRef.current !== challenge.challenge_id
    ) {
      preloadedPassedRef.current = challenge.challenge_id
      setCode(challenge.last_passed_code)
      return
    }
    if (!code) {
      setCode(challenge.buggy_starter_code)
    }
  }, [challenge, code, setCode])

  useStaggerGrid(testRowsRef, '[data-test-result-row]', [result?.attempt_id])

  const firstErrorLine = useMemo(() => {
    if (!result) return null
    const firstErr = result.test_results.find((t) => !t.passed && t.error)?.error
    return extractErrorLineNumber(firstErr ?? runError)
  }, [result, runError])

  async function handleRunSandbox() {
    if (!challenge || !code.trim() || running) return
    setRunning(true)
    setRunError(null)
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
      if (res.code_score >= 1.0) {
        onProgressMutated?.()
      }
    } catch (err) {
      setRunError(err instanceof Error ? err.message : 'Lỗi thực thi mã nguồn')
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

  return (
    <section
      className="w-full pb-6 space-y-4 text-on-surface"
      data-testid="scr13-code-sandbox"
    >
      <ConceptWorkspaceBar
        backLabel={`Lộ trình (${domainSlug})`}
        onBack={onBackToRoadmap}
        domainTitle={domainSlug}
        conceptLabel={challenge?.title ?? conceptSlug}
        currentStep="engineering_lab"
        playbookCompleted
        depthNorm={result?.updated_competency.depth_level_norm ?? challenge?.current_depth_norm ?? 0}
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
            {challenge && (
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
          title="Chưa có bài tập lập trình khả dụng"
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
            <div
              data-testid="sandbox-already-passed-banner"
              className="rounded-xl border border-primary-fixed bg-primary-container/70 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-on-primary-container"
            >
              <div className="space-y-0.5">
                <p className="font-semibold">
                  Đã vượt qua Engineering Lab (Mastery 100% — bài nộp gần nhất đã được nạp sẵn)
                </p>
                <p className="text-on-primary-container/85">
                  Mọi lần chạy lại hoặc nộp lại trong chế độ Tự luyện đều giữ nguyên Mastery đã đạt
                  {challenge.passed_at
                    ? ` · Đạt ngày ${new Date(challenge.passed_at).toLocaleDateString('vi-VN')}`
                    : ''}.
                </p>
              </div>
              <button
                type="button"
                data-testid="sandbox-retry-from-scratch-btn"
                onClick={() => {
                  clearCodeDraft()
                  setResult(null)
                  setCode(challenge.buggy_starter_code)
                }}
                className="rounded-lg border border-primary-fixed bg-white px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary-container cursor-pointer"
              >
                Làm lại từ đầu (Tự luyện)
              </button>
            </div>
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

          {/* Unified IDE Split-Pane Workspace */}
          <div className="rounded-xl border border-outline-variant bg-surface-bright overflow-hidden grid grid-cols-1 lg:grid-cols-12">
            {/* LEFT PANE (5 cols): Tabbed Lab Spec & Public Test Cases */}
            <aside className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-outline-variant flex flex-col">
              <div className="flex border-b border-outline-variant bg-surface-container-low px-3 pt-2 gap-1">
                <button
                  type="button"
                  onClick={() => setLeftTab('spec')}
                  className={`px-3.5 py-2 text-xs font-bold rounded-t-xl border-b-2 transition-colors cursor-pointer ${
                    leftTab === 'spec'
                      ? 'bg-surface-bright text-primary border-primary'
                      : 'text-on-surface-variant border-transparent hover:text-on-surface'
                  }`}
                >
                  Đề bài &amp; Bối cảnh
                </button>
                <button
                  type="button"
                  onClick={() => setLeftTab('tests')}
                  className={`px-3.5 py-2 text-xs font-bold rounded-t-xl border-b-2 transition-colors cursor-pointer ${
                    leftTab === 'tests'
                      ? 'bg-surface-bright text-primary border-primary'
                      : 'text-on-surface-variant border-transparent hover:text-on-surface'
                  }`}
                >
                  Test Cases ({challenge.public_test_cases.length})
                </button>
              </div>

              {leftTab === 'spec' ? (
                <EngineeringLabWorkspace challenge={challenge} embedded />
              ) : (
                <div className="p-5 space-y-3 flex-1 bg-surface-bright">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-mono font-semibold text-on-surface-variant">
                      Bộ kiểm thử công khai ({challenge.public_test_cases.length})
                    </h2>
                    <span className="text-xs text-secondary font-semibold">
                      + Kiểm thử biên tự động
                    </span>
                  </div>

                  <div className="divide-y divide-outline-variant border-t border-outline-variant">
                    {challenge.public_test_cases.map((tc, idx) => (
                      <div key={`${tc.name}-${idx}`} className="py-3 flex items-start gap-2.5">
                        <span className="w-5 h-5 rounded-md bg-primary text-on-primary flex items-center justify-center text-xs font-mono font-semibold shrink-0 mt-0.5">
                          {idx + 1}
                        </span>
                        <div className="text-xs min-w-0 flex-1 space-y-1">
                          <p className="font-semibold text-on-surface">{tc.name}</p>
                          <div className="font-mono text-[11px] text-on-surface-variant space-y-1">
                            <div>
                              <span className="text-outline">Đầu vào: </span>
                              <code className="bg-surface-container-low px-1.5 py-0.5 rounded text-primary font-semibold border border-outline-variant break-words">
                                {tc.call}
                              </code>
                            </div>
                            <div>
                              <span className="text-outline">Kỳ vọng: </span>
                              <code className="bg-surface-container-low px-1.5 py-0.5 rounded text-secondary font-semibold border border-outline-variant break-words">
                                {JSON.stringify(tc.expected)}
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

            {/* RIGHT PANE (7 cols): Joined Obsidian Code Editor + Execution Console */}
            <div className="lg:col-span-7 flex flex-col bg-surface-bright">
              <CodeSyntaxEditor
                filename={`${conceptSlug}.${ext}`}
                language={challenge.language}
                value={code}
                onChange={setCode}
                onReset={() => {
                  clearCodeDraft()
                  setCode(challenge.buggy_starter_code)
                }}
                onRun={() => void handleRunSandbox()}
                isLocked={Boolean(challenge.is_locked)}
                running={running}
                errorLine={firstErrorLine}
                embedded
              />

              {/* Attached Execution Console */}
              <div className="border-t border-outline-variant flex-1 flex flex-col">
                <div className="px-4 py-2.5 bg-surface-container-low border-b border-outline-variant flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-xs font-mono font-medium text-on-surface flex items-center gap-1.5">
                    <Cpu className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                    <span>Kết quả kiểm thử</span>
                  </h2>
                  {result && (
                    <span className="font-mono text-xs font-semibold text-on-surface-variant tabular-nums">
                      <strong className="text-primary">
                        <AnimatedCounter value={result.runtime_ms} duration={0.35} suffix="ms" />
                      </strong>{' '}
                      / {challenge.timeout_ms}ms ·{' '}
                      <strong className="text-primary">{result.memory_kb} KB</strong>
                    </span>
                  )}
                </div>

                <div className="p-4 space-y-3" role="status" aria-live="polite">
                  {running && (
                    <div className="p-3.5 rounded-lg bg-obsidian text-obsidian-ink text-xs font-mono">
                      Đang thực thi trong sandbox cô lập và đối chiếu các bộ kiểm thử...
                    </div>
                  )}

                  {!running && !result && !runError && (
                    <p className="text-xs text-on-surface-variant">
                      Nhấn &ldquo;Chạy Kiểm thử &amp; Nộp bài&rdquo; (hoặc{' '}
                      <kbd className="px-1.5 py-0.5 rounded bg-surface-container border border-outline-variant font-mono text-xs">
                        Ctrl+Enter
                      </kbd>
                      ) để chấm bài trên máy chủ.
                    </p>
                  )}

                  {runError && <StatusAlertBanner variant="error" message={runError} />}

                  {result && !running && (
                    <div
                      key={result.attempt_id}
                      className={`space-y-3 rounded-lg ${
                        result.code_score >= 1.0 ? 'pl-flash-pass' : 'pl-flash-fail'
                      }`}
                    >
                      <div
                        className={`p-3 rounded-lg border flex flex-wrap items-center justify-between gap-3 ${
                          result.code_score >= 1.0
                            ? 'bg-primary-container/50 border-primary/35'
                            : 'bg-ai-sunlit-bg border-outline-variant border-l-[3px] border-l-ai-sunlit-border'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          {result.code_score >= 1.0 ? (
                            <CheckCircle2 className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                          ) : (
                            <AlertTriangle className="w-4 h-4 text-tertiary shrink-0" aria-hidden="true" />
                          )}
                          <div>
                            <h3 className="text-xs font-semibold text-on-surface tabular-nums">
                              Vượt qua {result.passed_tests} / {result.total_tests} bài kiểm thử (
                              {Math.round(result.code_score * 100)}%)
                            </h3>
                            {result.code_score < 1.0 && (
                              <p className="text-xs text-ai-sunlit-text">
                                Cần đạt 100% kiểm thử để hoàn thiện kỹ năng thực hành chủ đề này.
                              </p>
                            )}
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-xs font-semibold font-mono ${
                            result.code_score >= 1.0
                              ? 'bg-primary text-on-primary'
                              : 'bg-tertiary text-on-tertiary'
                          }`}
                        >
                          {result.code_score >= 1.0 ? 'PASSED (100%)' : 'CHƯA ĐẠT'}
                        </span>
                      </div>

                      <div
                        ref={testRowsRef}
                        className="divide-y divide-outline-variant border border-outline-variant rounded-lg overflow-hidden"
                      >
                        {result.test_results.map((tr, idx) => (
                          <div
                            key={`${tr.name}-${idx}`}
                            data-test-result-row
                            className="px-3 py-2.5 bg-surface-bright flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                          >
                            <div className="flex items-start gap-2 min-w-0">
                              {tr.passed ? (
                                <Check className="w-4 h-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
                              ) : (
                                <XCircle className="w-4 h-4 text-error shrink-0 mt-0.5" aria-hidden="true" />
                              )}
                              <div className="min-w-0">
                                <span className="font-mono text-xs font-semibold text-on-surface">
                                  {tr.name}
                                </span>
                                {tr.error && (
                                  <p className="font-mono text-xs text-error mt-1 break-words">
                                    {tr.error}
                                  </p>
                                )}
                              </div>
                            </div>
                            <span
                              className={`font-mono text-xs font-semibold shrink-0 ${
                                tr.passed ? 'text-primary' : 'text-error'
                              }`}
                            >
                              {tr.passed ? 'PASS' : 'FAIL'}
                            </span>
                          </div>
                        ))}
                      </div>

                      {result.code_score >= 1.0 && (
                        <div className="space-y-3">
                          <div className="p-3.5 rounded-lg bg-primary-container/40 border border-primary/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-center gap-2 text-xs font-semibold text-on-primary-container">
                              <ShieldCheck className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                              <span>
                                {result.updated_competency.depth_level_norm >= 1.0
                                  ? 'Hoàn thành bài thực hành. Bạn đã đạt Làm chủ (100% Mastery).'
                                  : `Vượt qua 100% Code Lab (${result.updated_competency.depth_label}). Hoàn thành Đào sâu 5 tầng để đạt 100%.`}
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-2 shrink-0">
                              {result.updated_competency.depth_level_norm < 1.0 && onStartDepthProbe && (
                                <button
                                  type="button"
                                  onClick={() => onStartDepthProbe(conceptSlug)}
                                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-secondary text-on-secondary text-xs font-semibold cursor-pointer"
                                >
                                  <span>Vào Đào sâu 5 tầng</span>
                                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={onBackToRoadmap}
                                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary hover:bg-primary-dim text-on-primary text-xs font-semibold cursor-pointer"
                              >
                                <span>Về Lộ trình</span>
                                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                          <TopicCompletionCard
                            conceptTitle={challenge.title}
                            masteryNorm={result.updated_competency.depth_level_norm}
                            stabilityDays={result.updated_competency.stability_s}
                            nextReviewDueAt={result.updated_competency.next_review_due_at}
                            unlockedConcepts={result.unlocked_concepts ?? []}
                            onOpenConcept={onOpenConceptPlaybook}
                            onBackToRoadmap={onBackToRoadmap}
                            onOpenHub={onOpenHub}
                          />
                          <QuickZpdFeedbackBar attemptId={result.attempt_id} />
                          <AdaptiveNextStepCard
                            domainSlug={domainSlug}
                            onAction={(slug, mode) => {
                              if (onNavigateNextStep) {
                                onNavigateNextStep(slug, mode)
                              } else {
                                onBackToRoadmap()
                              }
                            }}
                          />
                        </div>
                      )}

                      {result.code_score < 1.0 && (
                        <div className="pt-1">
                          <QuickZpdFeedbackBar attemptId={result.attempt_id} />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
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
