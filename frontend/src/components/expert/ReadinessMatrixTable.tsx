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
    <span className="inline-flex items-center gap-1 rounded-full bg-primary-container px-2 py-0.5 text-xs font-medium text-on-primary-container">
      <CheckCircle2 className="h-3.5 w-3.5" />
      {label ?? 'Đủ'}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-ai-sunlit-bg px-2 py-0.5 text-xs font-medium text-ai-sunlit-text">
      <XCircle className="h-3.5 w-3.5" />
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
      <div className="rounded-xl border border-outline-variant bg-surface-bright p-5 text-sm text-outline">
        Đang kiểm duyệt Readiness Matrix 5 cột...
      </div>
    )
  }

  if (!readiness) {
    return null
  }

  return (
    <section
      className="rounded-xl border border-outline-variant bg-surface-bright p-5"
      data-testid="expert-readiness-matrix"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant/60 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary" />
            <h3 className="text-base font-semibold text-on-surface">
              Cổng kiểm duyệt xuất bản (Readiness Matrix)
            </h3>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                readiness.is_published
                  ? 'bg-primary-container text-on-primary-container'
                  : 'bg-ai-sunlit-bg text-ai-sunlit-text'
              }`}
            >
              {readiness.is_published ? 'Published' : 'Draft'}
            </span>
          </div>
          <p className="mt-1 text-xs text-on-surface-variant">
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
            className="rounded-lg border border-outline-variant bg-surface-bright px-3 py-1.5 text-xs font-medium text-on-surface-variant hover:bg-surface-container-low disabled:opacity-50 cursor-pointer"
          >
            Kiểm tra lại
          </button>
          <button
            type="button"
            onClick={onPublish}
            disabled={!readiness.can_publish || publishing}
            data-testid="expert-publish-domain-btn"
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-1.5 text-xs font-semibold text-on-primary hover:bg-primary-dim disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
          >
            <Rocket className="h-3.5 w-3.5" />
            {publishing
              ? 'Đang xuất bản...'
              : readiness.is_published
                ? 'Xuất bản lại (Bump Version)'
                : 'Xuất bản lĩnh vực'}
          </button>
        </div>
      </div>

      {!readiness.can_publish && readiness.missing_items.length > 0 && (
        <div className="mt-3 rounded-lg border border-ai-sunlit-border bg-ai-sunlit-bg p-3 text-xs text-ai-sunlit-text">
          <div className="flex items-center gap-1.5 font-semibold">
            <AlertTriangle className="h-4 w-4 text-tertiary" />
            Còn thiếu học liệu trước khi mở cổng Xuất bản (422 DOMAIN_NOT_READY):
          </div>
          <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
            {readiness.missing_items.slice(0, 6).map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-4 w-full max-w-full overflow-x-auto">
        <table className="w-full min-w-[680px] border-collapse text-left text-xs tabular-nums">
          <thead>
            <tr className="border-b border-outline-variant text-outline">
              <th className="py-2 pr-3 font-medium">Chủ đề</th>
              <th className="px-2 py-2 font-medium">Playbook</th>
              <th className="px-2 py-2 font-medium">Sơ đồ DSL</th>
              <th className="px-2 py-2 font-medium">Câu hỏi</th>
              <th className="px-2 py-2 font-medium">Rubric</th>
              <th className="px-2 py-2 font-medium">Eng. Lab</th>
              <th className="pl-2 py-2 text-right font-medium">Trạng thái</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-variant/60">
            {readiness.matrix.map((row) => (
              <tr key={row.concept_slug} className="hover:bg-background/70">
                <td className="py-2.5 pr-3">
                  <button
                    type="button"
                    onClick={() => onSelectConcept?.(row.concept_slug)}
                    className="text-left font-medium text-on-surface hover:text-primary cursor-pointer"
                  >
                    {row.title}
                  </button>
                  <div className="font-mono text-[11px] text-outline">{row.concept_slug}</div>
                </td>
                <td className="px-2 py-2.5">
                  <StatusCell ok={row.has_playbook} />
                </td>
                <td className="px-2 py-2.5">
                  <StatusCell ok={row.has_diagram_dsl} label={row.has_diagram_dsl ? 'Có' : 'Chưa'} />
                </td>
                <td className="px-2 py-2.5">
                  <StatusCell ok={row.has_questions} label={`${row.question_tiers_count} tầng`} />
                </td>
                <td className="px-2 py-2.5">
                  <StatusCell ok={row.has_rubrics} />
                </td>
                <td className="px-2 py-2.5">
                  <StatusCell ok={row.has_engineering_lab} label={row.has_engineering_lab ? 'Có Lab' : 'Thiếu'} />
                </td>
                <td className="pl-2 py-2.5 text-right">
                  {row.lifecycle_status === 'published' ? (
                    <span className="font-semibold text-secondary">Đang mở (Learn)</span>
                  ) : row.is_ready ? (
                    <div className="inline-flex items-center gap-2 justify-end">
                      <span className="font-semibold text-primary">Đạt chuẩn (Nháp)</span>
                      {onPublishConcept && (
                        <button
                          type="button"
                          onClick={() => onPublishConcept(row.concept_slug)}
                          className="rounded-md bg-primary px-2 py-0.5 text-[10px] font-bold text-on-primary hover:bg-primary-dim cursor-pointer"
                        >
                          Đưa lên Learn
                        </button>
                      )}
                    </div>
                  ) : (
                    <span className="font-semibold text-tertiary">Thiếu nội dung (Nháp)</span>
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
