import { useState, type RefObject } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Cpu,
  Loader2,
  XCircle,
} from 'lucide-react'
import type { StagedRunnerPhase } from '../../hooks/useStagedTestRunner'
import type { CodeSandboxRunResponse, CodeSandboxSubmitResponse } from '../../types'
import { formatTestInputCall, formatTestValue } from '../../utils/labFormatting'
import { QuickZpdFeedbackBar } from '../learner/QuickZpdFeedbackBar'
import { AnimatedCounter } from '../ui/AnimatedCounter'
import { StatusAlertBanner } from '../ui/StatusAlertBanner'

export interface CodeSandboxConsoleResult {
  attempt_id?: string
  passed_tests: number
  total_tests: number
  code_score?: number
  all_public_passed?: boolean
  runtime_ms: number
  memory_kb: number
  test_results: CodeSandboxSubmitResponse['test_results']
}

interface CodeExecutionConsoleProps {
  language: string
  timeoutMs: number
  running: boolean
  runCount: number
  runMode?: 'try' | 'submit'
  stagePhase?: StagedRunnerPhase
  revealedCount?: number
  runError: string | null
  result: CodeSandboxConsoleResult | CodeSandboxSubmitResponse | CodeSandboxRunResponse | null
  hasCompletionState: boolean
  onOpenCompletionModal: () => void
  consoleRef: RefObject<HTMLDivElement | null>
  testRowsRef: RefObject<HTMLDivElement | null>
}

export function CodeExecutionConsole({
  language,
  timeoutMs,
  running,
  runCount,
  runMode = 'submit',
  stagePhase = 'done',
  revealedCount,
  runError,
  result,
  hasCompletionState,
  onOpenCompletionModal,
  consoleRef,
  testRowsRef,
}: CodeExecutionConsoleProps) {
  const [zpdResolved, setZpdResolved] = useState(false)

  const totalTests = result?.total_tests ?? 0
  const passedTests = result?.passed_tests ?? 0
  const isAllPassed = Boolean(
    result && (totalTests > 0 ? passedTests >= totalTests : (result as CodeSandboxSubmitResponse).code_score >= 1.0),
  )
  const scorePct = totalTests > 0 ? Math.round((passedTests / totalTests) * 100) : isAllPassed ? 100 : 0
  const isAnimating = running || stagePhase === 'initializing' || stagePhase === 'revealing'
  const visibleCount =
    stagePhase === 'done' || stagePhase === 'idle' || revealedCount === undefined
      ? (result?.test_results.length ?? 0)
      : Math.min(revealedCount, result?.test_results.length ?? 0)
  const visibleTests = result ? result.test_results.slice(0, visibleCount) : []
  const submitAttemptId = (result as CodeSandboxSubmitResponse | null)?.attempt_id

  return (
    <div
      ref={consoleRef}
      className="border-t border-outline-variant min-h-[160px] flex-1 flex flex-col shrink-0"
    >
      <div className="px-4 py-2.5 bg-surface-container-low/70 border-b border-outline-variant flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-xs font-mono font-medium text-on-surface flex items-center gap-1.5">
            <Cpu className="w-3.5 h-3.5 text-on-surface-variant" aria-hidden="true" />
            <span>Kết quả kiểm thử</span>
          </h2>
          {runCount > 0 && (
            <span
              data-testid="sandbox-run-count"
              className="px-2 py-0.5 rounded bg-surface-bright border border-outline-variant font-mono text-[11px] font-semibold text-on-surface-variant tabular-nums"
            >
              Lần chạy #{runCount}
            </span>
          )}
          {result && runMode === 'try' && (
            <span className="px-2 py-0.5 rounded bg-surface-container border border-outline-variant font-mono text-[11px] font-medium text-on-surface-variant">
              Chạy thử (chưa lưu điểm)
            </span>
          )}
        </div>
        {result && (stagePhase === 'done' || stagePhase === 'idle') && (
          <span className="font-mono text-xs font-medium text-on-surface-variant tabular-nums">
            <strong className="text-on-surface">
              <AnimatedCounter value={result.runtime_ms} duration={0.35} suffix="ms" />
            </strong>{' '}
            / {timeoutMs}ms ·{' '}
            <strong className="text-on-surface">{result.memory_kb} KB</strong>
          </span>
        )}
      </div>

      <div className="p-4 space-y-3" role="status" aria-live="polite">
        {(running || stagePhase === 'initializing') && (
          <div className="p-3.5 rounded-lg bg-obsidian text-obsidian-ink text-xs font-mono flex items-center gap-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-obsidian-accent shrink-0" aria-hidden="true" />
            <span>Đang khởi tạo môi trường thực thi cô lập...</span>
          </div>
        )}

        {!isAnimating && !result && !runError && (
          <p className="text-xs text-on-surface-variant">
            Nhấn &ldquo;Chạy thử&rdquo; (hoặc{' '}
            <kbd className="px-1.5 py-0.5 rounded bg-surface-container border border-outline-variant font-mono text-xs">
              Ctrl+Enter
            </kbd>
            ) để kiểm thử nhanh, hoặc &ldquo;Nộp bài&rdquo; để chấm chính thức trên máy chủ.
          </p>
        )}

        {runError && <StatusAlertBanner variant="error" message={runError} />}

        {result && !running && stagePhase !== 'initializing' && (
          <div
            key={`${submitAttemptId ?? 'try'}-${runCount}`}
            className={`space-y-3 rounded-lg ${
              stagePhase === 'done'
                ? isAllPassed
                  ? 'pl-flash-pass'
                  : 'pl-flash-fail'
                : ''
            }`}
          >
            {(stagePhase === 'done' || stagePhase === 'idle') && (
              <div
                className={`p-3.5 rounded-lg border flex flex-wrap items-center justify-between gap-3 ${
                  isAllPassed
                    ? 'bg-primary-container/50 border-primary/35'
                    : 'bg-ai-sunlit-bg border-outline-variant border-l-[3px] border-l-ai-sunlit-border'
                }`}
              >
                <div className="flex items-center gap-2">
                  {isAllPassed ? (
                    <CheckCircle2 className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-tertiary shrink-0" aria-hidden="true" />
                  )}
                  <div>
                    <h3 className="text-xs font-semibold text-on-surface tabular-nums">
                      Vượt qua {passedTests} / {totalTests} bài kiểm thử ({scorePct}%)
                    </h3>
                    {!isAllPassed && (
                      <p className="text-xs text-ai-sunlit-text">
                        Xem bảng đối chiếu Thực tế / Kỳ vọng bên dưới để sửa đúng nguyên nhân.
                      </p>
                    )}
                    {isAllPassed && runMode === 'try' && (
                      <p className="text-xs text-primary font-medium">
                        Kiểm thử công khai đã đạt. Nhấn &ldquo;Nộp bài&rdquo; để ghi nhận Mastery 100%.
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {runMode === 'submit' && isAllPassed && hasCompletionState && (
                    <button
                      type="button"
                      data-testid="open-lab-outcome-btn"
                      onClick={onOpenCompletionModal}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-primary hover:bg-primary-dim text-on-primary text-xs font-semibold cursor-pointer transition-colors"
                    >
                      <span>Hoàn tất &amp; Xem bước tiếp theo</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                  <span
                    className={`px-2 py-0.5 rounded text-xs font-semibold font-mono ${
                      isAllPassed
                        ? 'bg-primary text-on-primary'
                        : 'bg-tertiary text-on-tertiary'
                    }`}
                  >
                    {isAllPassed ? 'PASSED (100%)' : 'CHƯA ĐẠT'}
                  </span>
                </div>
              </div>
            )}

            <div
              ref={testRowsRef}
              className="space-y-3"
            >
              {(() => {
                const publicTests = visibleTests.filter((t) => !t.is_hidden)
                const hiddenTests = visibleTests.filter((t) => Boolean(t.is_hidden))
                const pubPassed = publicTests.filter((t) => t.passed).length
                const hidPassed = hiddenTests.filter((t) => t.passed).length

                const renderTestRow = (tr: (typeof visibleTests)[number], idx: number) => {
                  const inputCall = formatTestInputCall(tr.call, language)
                  return (
                    <div
                      key={`${tr.name}-${idx}`}
                      data-test-result-row
                      className="px-3 py-2.5 bg-surface-bright space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {tr.passed ? (
                            <Check className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                          ) : (
                            <XCircle className="w-4 h-4 text-error shrink-0" aria-hidden="true" />
                          )}
                          <span className="font-mono text-xs font-semibold text-on-surface truncate">
                            {tr.name}
                          </span>
                        </div>
                        <span
                          className={`font-mono text-xs font-semibold shrink-0 ${
                            tr.passed ? 'text-primary' : 'text-error'
                          }`}
                        >
                          {tr.passed ? 'PASS' : 'FAIL'}
                        </span>
                      </div>

                      {!tr.passed && !tr.is_hidden && (
                        <div className="pl-6 space-y-1.5 font-mono text-[11px]">
                          {inputCall && (
                            <div className="text-on-surface-variant">
                              <span className="text-outline">Đầu vào: </span>
                              <code className="bg-surface-container-low px-1 py-0.5 rounded break-words">
                                {inputCall}
                              </code>
                            </div>
                          )}
                          {(tr.expected !== undefined || tr.actual !== undefined) && (
                            <div
                              data-testid="test-diff-comparison"
                              className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5"
                            >
                              {tr.expected !== undefined && (
                                <div className="rounded border border-primary/25 bg-primary-container/20 px-2.5 py-1.5 text-secondary">
                                  <span className="block text-[10px] font-semibold text-outline mb-0.5">
                                    Kỳ vọng:
                                  </span>
                                  <code className="break-words">{formatTestValue(tr.expected)}</code>
                                </div>
                              )}
                              {tr.actual !== undefined && (
                                <div className="rounded border border-error/25 bg-error-container/30 px-2.5 py-1.5 text-error">
                                  <span className="block text-[10px] font-semibold text-outline mb-0.5">
                                    Thực tế:
                                  </span>
                                  <code className="break-words">{formatTestValue(tr.actual)}</code>
                                </div>
                              )}
                            </div>
                          )}
                          {tr.stdout && (
                            <pre className="p-2 rounded bg-obsidian text-obsidian-ink overflow-x-auto whitespace-pre-wrap">
                              stdout: {tr.stdout}
                            </pre>
                          )}
                          {tr.error && <p className="text-error break-words">Lỗi: {tr.error}</p>}
                        </div>
                      )}

                      {tr.passed && tr.stdout && (
                        <pre className="ml-6 p-2 rounded bg-surface-container-low font-mono text-[11px] text-on-surface-variant overflow-x-auto whitespace-pre-wrap">
                          stdout: {tr.stdout}
                        </pre>
                      )}
                    </div>
                  )
                }

                return (
                  <>
                    {publicTests.length > 0 && (
                      <div
                        data-testid="console-public-tests-group"
                        className="divide-y divide-outline-variant border border-outline-variant rounded-lg overflow-hidden"
                      >
                        <div className="px-3 py-1.5 bg-surface-container-low text-[11px] font-mono font-semibold text-on-surface-variant flex items-center justify-between">
                          <span>Kiểm thử công khai</span>
                          <span>
                            {pubPassed}/{publicTests.length} đạt
                          </span>
                        </div>
                        {publicTests.map(renderTestRow)}
                      </div>
                    )}

                    {runMode === 'submit' && hiddenTests.length > 0 && (
                      <div
                        data-testid="console-hidden-tests-group"
                        className="divide-y divide-outline-variant border border-outline-variant rounded-lg overflow-hidden"
                      >
                        <div className="px-3 py-1.5 bg-surface-container-low text-[11px] font-mono font-semibold text-on-surface-variant flex flex-wrap items-center justify-between gap-2">
                          <span>Kiểm thử biên ẩn (bảo mật input/output)</span>
                          <span>
                            {hidPassed}/{hiddenTests.length} đạt
                          </span>
                        </div>
                        {hiddenTests.map(renderTestRow)}
                      </div>
                    )}
                  </>
                )
              })()}

              {stagePhase === 'revealing' && visibleCount < result.test_results.length && (
                <div className="px-3 py-2.5 rounded-lg border border-outline-variant bg-surface-container-low/60 flex items-center gap-2 text-xs font-mono text-on-surface-variant">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-primary shrink-0" aria-hidden="true" />
                  <span>
                    Đang chạy kiểm thử #{visibleCount + 1}/{result.test_results.length}...
                  </span>
                </div>
              )}
            </div>

            {stagePhase === 'done' &&
              runMode === 'submit' &&
              submitAttemptId &&
              !zpdResolved &&
              runCount >= 3 &&
              passedTests < totalTests && (
                <div className="pt-1">
                  <QuickZpdFeedbackBar
                    attemptId={submitAttemptId}
                    allowSkip
                    onResolved={() => setZpdResolved(true)}
                  />
                </div>
              )}
          </div>
        )}
      </div>
    </div>
  )
}
