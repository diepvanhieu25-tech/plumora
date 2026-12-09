import { useState, type RefObject } from 'react'
import {
  AlertTriangle,
  Award,
  Check,
  CheckCircle2,
  Cpu,
  XCircle,
} from 'lucide-react'
import type { CodeSandboxSubmitResponse } from '../../types'
import { formatTestInputCall, formatTestValue } from '../../utils/labFormatting'
import { QuickZpdFeedbackBar } from '../learner/QuickZpdFeedbackBar'
import { AnimatedCounter } from '../ui/AnimatedCounter'
import { StatusAlertBanner } from '../ui/StatusAlertBanner'

interface CodeExecutionConsoleProps {
  language: string
  timeoutMs: number
  running: boolean
  runCount: number
  runError: string | null
  result: CodeSandboxSubmitResponse | null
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
  runError,
  result,
  hasCompletionState,
  onOpenCompletionModal,
  consoleRef,
  testRowsRef,
}: CodeExecutionConsoleProps) {
  const [zpdResolved, setZpdResolved] = useState(false)

  return (
    <div ref={consoleRef} className="border-t border-outline-variant flex-1 flex flex-col">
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
        </div>
        {result && (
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
                      Xem bảng đối chiếu Thực tế / Kỳ vọng bên dưới để sửa đúng nguyên nhân.
                    </p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {result.code_score >= 1.0 && hasCompletionState && (
                  <button
                    type="button"
                    data-testid="open-lab-completion-modal-btn"
                    onClick={onOpenCompletionModal}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-surface-bright border border-primary/40 text-xs font-semibold text-primary cursor-pointer"
                  >
                    <Award className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Xem tổng kết</span>
                  </button>
                )}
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
            </div>

            <div
              ref={testRowsRef}
              className="divide-y divide-outline-variant border border-outline-variant rounded-lg overflow-hidden"
            >
              {result.test_results.map((tr, idx) => {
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

                    {!tr.passed && (
                      <div className="pl-6 space-y-1 font-mono text-[11px]">
                        {inputCall && (
                          <div className="text-on-surface-variant">
                            <span className="text-outline">Đầu vào: </span>
                            <code className="bg-surface-container-low px-1 py-0.5 rounded break-words">
                              {inputCall}
                            </code>
                          </div>
                        )}
                        {tr.expected !== undefined && (
                          <div className="text-secondary">
                            <span className="text-outline">Kỳ vọng: </span>
                            <code className="bg-surface-container-low px-1 py-0.5 rounded break-words">
                              {formatTestValue(tr.expected)}
                            </code>
                          </div>
                        )}
                        {tr.actual !== undefined && (
                          <div className="text-error">
                            <span className="text-outline">Thực tế: </span>
                            <code className="bg-error-container/40 px-1 py-0.5 rounded break-words">
                              {formatTestValue(tr.actual)}
                            </code>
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
              })}
            </div>

            {!zpdResolved && runCount >= 3 && result.passed_tests < result.total_tests && (
              <div className="pt-1">
                <QuickZpdFeedbackBar
                  attemptId={result.attempt_id}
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
