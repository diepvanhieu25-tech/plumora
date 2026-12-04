import { AlertTriangle, CheckCircle2, Rocket, ShieldCheck, XCircle } from 'lucide-react'
import type { ExpertDomainReadinessResponse } from '../../types/expert'

interface ReadinessMatrixTableProps {
  readiness: ExpertDomainReadinessResponse | null
  loading: boolean
  publishing: boolean
  onRefresh: () => void
  onPublish: () => void
  onSelectConcept?: (conceptSlug: string) => void
  onPublishConcept?: (conceptSlug: string) => void
}

function StatusCell({ ok, label }: { ok: boolean; label?: string }) {
  return ok ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-[#E4F7EB] px-2.5 py-0.5 text-xs font-medium text-[#15803D]">
      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
      {label ?? 'Đủ'}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF4E4] px-2.5 py-0.5 text-xs font-medium text-[#9A5B13]">
      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
      {label ?? 'Thiếu'}
    </span>
  )
}

export function ReadinessMatrixTable({
  readiness,
  loading,
  publishing,
  onRefresh,
  onPublish,
  onSelectConcept,
  onPublishConcept,
}: ReadinessMatrixTableProps) {
  if (loading && !readiness) {
    return (
      <div className="pl-surface-card p-6 text-sm text-outline">
        Đang kiểm duyệt Readiness Matrix 5 cột...
      </div>
    )
  }

  if (!readiness) {
    return null
  }

  return (
    <section
      className="pl-surface-card p-6 space-y-4"
      data-testid="expert-readiness-matrix"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E4EFE9]">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="w-8 h-8 rounded-full bg-[#E4F7EB] text-[#28B857] flex items-center justify-center shrink-0">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            </span>
            <h3 className="text-base font-bold text-on-surface">
              Cổng kiểm duyệt xuất bản (Readiness Matrix)
            </h3>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                readiness.is_published
                  ? 'bg-[#E4F7EB] text-[#15803D]'
                  : 'bg-[#FEF4E4] text-[#9A5B13]'
              }`}
            >
              {readiness.is_published ? 'Published' : 'Draft'}
            </span>
          </div>
          <p className="mt-1.5 text-xs text-on-surface-variant">
            Sẵn sàng: <strong>{readiness.ready_nodes_count}/{readiness.total_active_nodes}</strong> nút (
            <strong>{readiness.readiness_pct}%</strong>) · DAG:{' '}
            <strong>{readiness.dag_valid ? 'Sạch chu trình' : 'Có chu trình'}</strong> · Graph v
            {readiness.graph_version} / Content v{readiness.content_version}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="rounded-full border border-[#E4EFE9] bg-[#F4F8F6] hover:bg-[#EDF5F1] px-4 py-1.5 text-xs font-semibold text-on-surface-variant disabled:opacity-50 transition-colors cursor-pointer"
          >
            Kiểm tra lại
          </button>
          <button
            type="button"
            onClick={onPublish}
            disabled={!readiness.can_publish || publishing}
            data-testid="expert-publish-domain-btn"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#15803D] hover:bg-[#116832] px-4 py-1.5 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-45 transition-colors cursor-pointer"
          >
            <Rocket className="h-3.5 w-3.5" aria-hidden="true" />
            {publishing
              ? 'Đang xuất bản...'
              : readiness.is_published
                ? 'Xuất bản lại (Bump Version)'
                : 'Xuất bản lĩnh vực'}
          </button>
        </div>
      </div>

      {!readiness.can_publish && readiness.missing_items.length > 0 && (
        <div className="rounded-2xl border border-ai-sunlit-border/60 bg-ai-sunlit-bg p-3.5 text-xs text-ai-sunlit-text">
          <div className="flex items-center gap-1.5 font-semibold">
            <AlertTriangle className="h-4 w-4 text-tertiary" aria-hidden="true" />
            Còn thiếu học liệu trước khi mở cổng Xuất bản (422 DOMAIN_NOT_READY):
          </div>
          <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
            {readiness.missing_items.slice(0, 6).map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="w-full max-w-full overflow-x-auto">
        <table className="pl-data-table min-w-[700px] text-left text-xs tabular-nums">
          <thead>
            <tr>
              <th>Chủ đề</th>
              <th>Playbook</th>
              <th>Sơ đồ DSL</th>
              <th>Câu hỏi</th>
              <th>Rubric</th>
              <th>Eng. Lab</th>
              <th className="text-right">Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            {readiness.matrix.map((row) => (
              <tr
                key={row.concept_slug}
                className={!row.is_ready ? 'pl-data-row-danger' : ''}
              >
                <td>
                  <button
                    type="button"
                    onClick={() => onSelectConcept?.(row.concept_slug)}
                    className="text-left font-bold text-on-surface hover:text-[#158AE2] cursor-pointer"
                  >
                    {row.title}
                  </button>
                  <div className="font-mono text-[11px] text-outline">{row.concept_slug}</div>
                </td>
                <td>
                  <StatusCell ok={row.has_playbook} />
                </td>
                <td>
                  <StatusCell ok={row.has_diagram_dsl} label={row.has_diagram_dsl ? 'Có' : 'Chưa'} />
                </td>
                <td>
                  <StatusCell ok={row.has_questions} label={`${row.question_tiers_count} tầng`} />
                </td>
                <td>
                  <StatusCell ok={row.has_rubrics} />
                </td>
                <td>
                  <StatusCell ok={row.has_engineering_lab} label={row.has_engineering_lab ? 'Có Lab' : 'Thiếu'} />
                </td>
                <td className="text-right">
                  {row.lifecycle_status === 'published' ? (
                    <span className="inline-flex px-2.5 py-0.5 rounded-full bg-[#EBF9F0] text-[#15803D] font-semibold">
                      Đang mở (Learn)
                    </span>
                  ) : row.is_ready ? (
                    <div className="inline-flex items-center gap-2 justify-end">
                      <span className="font-semibold text-[#158AE2]">Đạt chuẩn (Nháp)</span>
                      {onPublishConcept && (
                        <button
                          type="button"
                          onClick={() => onPublishConcept(row.concept_slug)}
                          className="rounded-full bg-[#15803D] hover:bg-[#116832] px-2.5 py-0.5 text-[10px] font-bold text-white cursor-pointer"
                        >
                          Đưa lên Learn
                        </button>
                      )}
                    </div>
                  ) : (
                    <span className="inline-flex px-2.5 py-0.5 rounded-full bg-white text-[#9A5B13] font-semibold">
                      Thiếu nội dung (Nháp)
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
