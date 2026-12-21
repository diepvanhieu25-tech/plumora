import { useState } from 'react'
import { CheckCircle2, ChevronDown, ChevronUp, Clock, History, RotateCcw, XCircle } from 'lucide-react'
import { apiGetConceptLabHistory } from '../../api'
import { useAsyncQuery } from '../../hooks/useAsyncQuery'
import type { LabHistoryItemOut } from '../../types'
import { StatusAlertBanner } from '../ui/StatusAlertBanner'

interface LabSubmissionHistoryTabProps {
  conceptSlug: string
  refreshTick?: number
  canLoadIntoEditor?: boolean
  onLoadCode?: (code: string) => void
}

export function LabSubmissionHistoryTab({
  conceptSlug,
  refreshTick = 0,
  canLoadIntoEditor = false,
  onLoadCode,
}: LabSubmissionHistoryTabProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const { data, loading, errorMessage, refetch } = useAsyncQuery(
    (signal) => apiGetConceptLabHistory(conceptSlug, 20, signal),
    [conceptSlug, refreshTick],
  )

  const attempts: LabHistoryItemOut[] = data?.attempts ?? []

  if (loading) {
    return (
      <div className="p-5 space-y-2.5 bg-surface-bright flex-1" data-testid="lab-history-loading">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-14 rounded-lg bg-surface-container-low animate-pulse" />
        ))}
      </div>
    )
  }

  if (errorMessage) {
    return (
      <div className="p-5 bg-surface-bright flex-1">
        <StatusAlertBanner variant="error" message={errorMessage} onRetry={refetch} />
      </div>
    )
  }

  if (attempts.length === 0) {
    return (
      <div
        data-testid="lab-history-empty"
        className="p-6 bg-surface-bright flex-1 text-center space-y-2"
      >
        <History className="w-6 h-6 text-outline mx-auto" aria-hidden="true" />
        <p className="text-xs font-semibold text-on-surface">Chưa có lượt nộp bài chính thức nào</p>
        <p className="text-xs text-on-surface-variant">
          Các lượt nhấn &ldquo;Nộp bài&rdquo; (cả đạt và chưa đạt) sẽ được lưu lại tại đây để bạn đối chiếu và xem lại bài cũ.
        </p>
      </div>
    )
  }

  return (
    <div data-testid="lab-history-list" className="p-4 space-y-2.5 bg-surface-bright flex-1">
      <p className="text-[11px] font-mono text-on-surface-variant">
        Hiển thị {attempts.length} lượt nộp bài gần nhất
      </p>
      <div className="space-y-2">
        {attempts.map((att, idx) => {
          const isOpen = expandedId === att.attempt_id
          const scorePct = Math.round(att.score * 100)
          const attemptNo = attempts.length - idx
          return (
            <div
              key={att.attempt_id}
              data-testid={`lab-history-item-${attemptNo}`}
              className={`rounded-xl border overflow-hidden ${
                att.passed
                  ? 'border-primary/35 bg-primary-container/20'
                  : 'border-outline-variant bg-surface-container-low/50'
              }`}
            >
              <button
                type="button"
                onClick={() => setExpandedId(isOpen ? null : att.attempt_id)}
                className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-surface-container-low/70 transition-colors"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {att.passed ? (
                    <CheckCircle2 className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                  ) : (
                    <XCircle className="w-4 h-4 text-error shrink-0" aria-hidden="true" />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-on-surface">
                      Lượt #{attemptNo} · {att.passed ? 'Đạt' : 'Chưa đạt'} ({scorePct}%)
                    </p>
                    <p className="text-[11px] text-on-surface-variant font-mono flex items-center gap-1.5">
                      <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>
                        {att.created_at
                          ? new Date(att.created_at).toLocaleString('vi-VN')
                          : 'Vừa xong'}
                      </span>
                      {att.total_tests ? (
                        <span>
                          · {att.passed_tests ?? 0}/{att.total_tests} test
                        </span>
                      ) : null}
                    </p>
                  </div>
                </div>
                {isOpen ? (
                  <ChevronUp className="w-4 h-4 text-outline shrink-0" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-outline shrink-0" aria-hidden="true" />
                )}
              </button>

              {isOpen && (
                <div className="px-3.5 pb-3.5 pt-2 border-t border-outline-variant/60 bg-surface-bright space-y-2.5 text-xs">
                  {att.attempt_type === 'code_sandbox' ? (
                    <>
                      {att.submitted_code ? (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-on-surface-variant">
                              Mã nguồn đã nộp:
                            </span>
                            {canLoadIntoEditor && onLoadCode && (
                              <button
                                type="button"
                                onClick={() => onLoadCode(att.submitted_code || '')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-outline-variant bg-surface-container-low hover:border-brand text-[11px] font-semibold text-on-surface cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                                <span>Nạp mã này vào trình soạn thảo</span>
                              </button>
                            )}
                          </div>
                          <pre className="p-3 rounded-lg bg-obsidian text-obsidian-ink font-mono text-[11px] leading-relaxed overflow-x-auto whitespace-pre-wrap">
                            {att.submitted_code}
                          </pre>
                        </div>
                      ) : (
                        <p className="text-[11px] text-on-surface-variant">
                          Lượt nộp cũ chưa lưu bản sao mã nguồn.
                        </p>
                      )}
                    </>
                  ) : (
                    <div className="space-y-1.5 text-xs">
                      <p className="font-mono text-[11px] text-on-surface-variant">
                        Dòng chọn: {(att.submitted_lines ?? []).join(', ') || '—'} · Khoanh vùng:{' '}
                        {Math.round((att.line_score ?? 0) * 100)}% · Nguyên nhân:{' '}
                        {Math.round((att.cause_score ?? 0) * 100)}% · Giải pháp:{' '}
                        {Math.round((att.rubric_score ?? 0) * 100)}%
                      </p>
                      {att.submitted_explanation && (
                        <div className="p-2.5 rounded-lg bg-surface-container-low text-on-surface leading-relaxed">
                          {att.submitted_explanation}
                        </div>
                      )}
                      {att.tutor_feedback?.summary && (
                        <p className="text-[11px] text-primary font-medium">
                          Gia sư AI: {att.tutor_feedback.summary}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
