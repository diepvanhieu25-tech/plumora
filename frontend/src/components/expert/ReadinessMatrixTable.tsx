import { useState } from 'react'
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, Rocket, ShieldCheck, XCircle } from 'lucide-react'
import type { ExpertDomainReadinessResponse } from '../../types/expert'

interface ReadinessMatrixTableProps {
  readiness: ExpertDomainReadinessResponse | null
  loading: boolean
  publishing: boolean
  onPublish: () => void
  onSelectConcept?: (conceptSlug: string) => void
  onPublishConcept?: (conceptSlug: string) => void
}

function StatusCell({ ok, label }: { ok: boolean; label?: string }) {
  return ok ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-primary-container px-2.5 py-0.5 text-xs font-medium text-primary">
      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
      {label ?? 'Đủ'}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-ai-sunlit-bg px-2.5 py-0.5 text-xs font-medium text-ai-sunlit-text">
      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
      {label ?? 'Thiếu'}
    </span>
  )
}

export function ReadinessMatrixTable({
  readiness,
  loading,
  publishing,
  onPublish,
  onSelectConcept,
  onPublishConcept,
}: ReadinessMatrixTableProps) {
  const [showReadyRows, setShowReadyRows] = useState(false)

  if (loading && !readiness) {
    return (
      <div className="pl-surface-card p-6 text-sm text-outline">
        Đang kiểm duyệt Readiness Matrix 5 cột...
      </div>
    )
  }

  if (!readiness) return null

  const attentionRows = readiness.matrix.filter(
    (r) => !r.is_ready || r.lifecycle_status !== 'published',
  )
  const publishedReadyRows = readiness.matrix.filter(
    (r) => r.is_ready && r.lifecycle_status === 'published',
  )
  const displayedRows = showReadyRows ? readiness.matrix : attentionRows

  return (
    <section
      className="pl-surface-card p-6 space-y-4"
      data-testid="expert-readiness-matrix"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-outline-variant">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="w-8 h-8 rounded-full bg-primary-container text-primary flex items-center justify-center shrink-0">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            </span>
            <h3 className="text-base font-bold text-on-surface">
              Cổng kiểm duyệt xuất bản (Exceptions-First)
            </h3>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                readiness.is_published
                  ? 'bg-primary-container text-primary'
                  : 'bg-ai-sunlit-bg text-ai-sunlit-text'
              }`}
            >
              {readiness.is_published ? 'Lĩnh vực đang mở trên Learn' : 'Lĩnh vực Nháp (ẩn trên Learn)'}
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
          {publishedReadyRows.length > 0 && (
            <button
              type="button"
              data-testid="toggle-ready-rows-btn"
              onClick={() => setShowReadyRows((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border border-outline-variant bg-background hover:bg-surface-container-low px-3 py-1.5 text-xs font-semibold text-on-surface-variant transition-colors cursor-pointer"
            >
              {showReadyRows ? (
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>
                {showReadyRows
                  ? `Ẩn ${publishedReadyRows.length} chủ đề đã mở (Learn)`
                  : `Hiện ${publishedReadyRows.length} chủ đề đã mở (Learn)`}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={onPublish}
            disabled={!readiness.can_publish || publishing}
            data-testid="expert-publish-domain-btn"
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary hover:bg-primary-dim px-4 py-1.5 text-xs font-bold text-on-primary disabled:cursor-not-allowed disabled:opacity-45 transition-colors cursor-pointer"
          >
            <Rocket className="h-3.5 w-3.5" aria-hidden="true" />
            {publishing
              ? 'Đang xuất bản...'
              : readiness.is_published
                ? 'Cập nhật bản phát hành'
                : 'Xuất bản lĩnh vực'}
          </button>
        </div>
      </div>

      {!readiness.can_publish && readiness.missing_items.length > 0 && (
        <div className="rounded-xl border border-ai-sunlit-border/60 bg-ai-sunlit-bg p-3.5 text-xs text-ai-sunlit-text">
          <div className="flex items-center gap-1.5 font-semibold">
            <AlertTriangle className="h-4 w-4 text-tertiary" aria-hidden="true" />
            Còn thiếu học liệu trước khi mở cổng xuất bản lĩnh vực:
          </div>
          <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
            {readiness.missing_items.slice(0, 6).map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      )}

      {!showReadyRows && attentionRows.length > 0 && publishedReadyRows.length > 0 && (
        <div
          data-testid="readiness-exceptions-hint"
          className="rounded-xl border border-outline-variant bg-surface-container-low/60 px-3.5 py-2 text-xs text-on-surface-variant"
        >
          Đang ưu tiên hiển thị <strong>{attentionRows.length} chủ đề Nháp / thiếu trụ cột</strong> cần xử lý. Bấm nút bên phải để xem thêm <strong>{publishedReadyRows.length} chủ đề đã mở trên Learn</strong>.
        </div>
      )}

      {displayedRows.length === 0 ? (
        readiness.total_active_nodes === 0 ? (
          <div
            data-testid="readiness-empty-draft-banner"
            className="rounded-xl border border-ai-sunlit-border/60 bg-ai-sunlit-bg p-4 text-xs text-ai-sunlit-text flex items-center gap-2"
          >
            <AlertTriangle className="h-4 w-4 text-tertiary shrink-0" aria-hidden="true" />
            <span>
              Lĩnh vực Nháp này chưa có chủ đề nào. Hãy thêm chủ đề đầu tiên trong Đồ thị Kiến thức.
            </span>
          </div>
        ) : readiness.is_published && publishedReadyRows.length > 0 ? (
          <div className="rounded-xl border border-primary/25 bg-primary-container/40 p-4 text-xs text-on-primary-container flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-primary shrink-0" />
            <span>
              Toàn bộ {publishedReadyRows.length} chủ đề trong lĩnh vực này đều đã đạt 5/5 trụ cột và xuất bản lên Web Learn.
            </span>
          </div>
        ) : (
          <div className="rounded-xl border border-outline-variant bg-surface-container-low/70 p-4 text-xs text-on-surface-variant flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-tertiary shrink-0" aria-hidden="true" />
            <span>
              Không có chủ đề nào đang chờ xử lý trong lĩnh vực Nháp này ({publishedReadyRows.length} chủ đề sẵn sàng).
            </span>
          </div>
        )
      ) : (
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
              {displayedRows.map((row) => (
                <tr
                  key={row.concept_slug}
                  className={!row.is_ready ? 'pl-data-row-danger' : ''}
                >
                  <td>
                    <button
                      type="button"
                      onClick={() => onSelectConcept?.(row.concept_slug)}
                      className="text-left font-bold text-on-surface hover:text-primary cursor-pointer"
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
                      <span className="inline-flex px-2.5 py-0.5 rounded-full bg-primary-container text-primary font-semibold">
                        Đang mở (Learn)
                      </span>
                    ) : row.is_ready ? (
                      <div className="inline-flex items-center gap-2 justify-end">
                        <span className="font-semibold text-secondary">Đạt chuẩn (Nháp)</span>
                        {onPublishConcept && (
                          <button
                            type="button"
                            onClick={() => onPublishConcept(row.concept_slug)}
                            className="rounded-lg bg-primary hover:bg-primary-dim px-2.5 py-0.5 text-[10px] font-bold text-on-primary cursor-pointer"
                          >
                            Đưa lên Learn
                          </button>
                        )}
                      </div>
                    ) : (
                      <span className="inline-flex px-2.5 py-0.5 rounded-full bg-surface-bright border border-ai-sunlit-border/50 text-ai-sunlit-text font-semibold">
                        Thiếu nội dung (Nháp)
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
