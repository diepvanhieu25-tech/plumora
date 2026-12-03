import { AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react'
import type { ExpertDomainReadinessResponse } from '../../types/expert'

interface CmsAuditSummaryStripProps {
  readiness: ExpertDomainReadinessResponse | null
  onJumpToConcept: (slug: string) => void
  onOpenGovernance: () => void
}

export function CmsAuditSummaryStrip({
  readiness,
  onJumpToConcept,
  onOpenGovernance,
}: CmsAuditSummaryStripProps) {
  if (!readiness) return null

  const incompleteRows = readiness.matrix.filter((r) => !r.is_ready)
  const readyDrafts = readiness.matrix.filter(
    (r) => r.is_ready && r.lifecycle_status !== 'published',
  )

  if (readiness.dag_valid && incompleteRows.length === 0 && readyDrafts.length === 0) {
    return null
  }

  const firstIncomplete = incompleteRows[0]
  const isError = !readiness.dag_valid

  return (
    <div
      data-testid="cms-auto-audit-strip"
      className={`rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs ${
        isError
          ? 'border-error/40 bg-error-container/45 text-error'
          : incompleteRows.length > 0
            ? 'border-ai-sunlit-border/60 bg-ai-sunlit-bg text-ai-sunlit-text'
            : 'border-primary/30 bg-primary-container/40 text-on-primary-container'
      }`}
    >
      <div className="flex items-start sm:items-center gap-2.5 min-w-0">
        {isError ? (
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
        ) : incompleteRows.length > 0 ? (
          <AlertTriangle className="w-4 h-4 text-tertiary shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
        ) : (
          <CheckCircle2 className="w-4 h-4 text-primary shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
        )}
        <div className="min-w-0">
          {isError ? (
            <span>
              <strong>Kiểm duyệt tự động:</strong> {readiness.dag_error || 'Đồ thị DAG đang có lỗi cấu trúc.'}
            </span>
          ) : firstIncomplete ? (
            <span>
              <strong>Kiểm duyệt tự động:</strong> Có <strong>{incompleteRows.length}</strong> chủ đề chưa đủ 5 trụ cột (ví dụ: <strong>{firstIncomplete.title}</strong> thiếu{' '}
              {firstIncomplete.missing.join(', ')}).
            </span>
          ) : (
            <span>
              <strong>Kiểm duyệt tự động:</strong> Có <strong>{readyDrafts.length}</strong> chủ đề nháp đã đủ 5/5 trụ cột, sẵn sàng đưa lên web Learn.
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {firstIncomplete && (
          <button
            type="button"
            onClick={() => onJumpToConcept(firstIncomplete.concept_slug)}
            className="px-3 py-1 rounded-lg bg-surface-bright border border-outline-variant hover:border-primary text-[11px] font-bold text-on-surface cursor-pointer"
          >
            Mở chủ đề thiếu
          </button>
        )}
        <button
          type="button"
          onClick={onOpenGovernance}
          className="px-3 py-1 rounded-lg bg-surface-bright border border-outline-variant hover:border-primary text-[11px] font-bold text-primary cursor-pointer"
        >
          Xem bảng Kiểm duyệt
        </button>
      </div>
    </div>
  )
}
