import { ArrowRight, BookOpen, EyeOff, Lock, Rocket, Trash2, X } from 'lucide-react'
import type { DagCycleAnalysis, EditableGraphNode } from '../../hooks/useDagTopologyEditor'
import type { BackOfficeView, ExpertReadinessMatrixRow } from '../../types/expert'

export interface ExpertNodeInspectorPanelProps {
  selectedDomain: string
  nodes: EditableGraphNode[]
  selectedNode: EditableGraphNode | null
  isPersistedOnServer: boolean
  readinessRow?: ExpertReadinessMatrixRow | null
  publishingConcept?: boolean
  cycleAnalysis: DagCycleAnalysis
  onOpenPlaybookTab: () => void
  onOpenDiagramTab?: () => void
  onPublishConcept: (slug: string) => void
  onUnpublishConcept: (slug: string) => void
  onUpdateNode: (slug: string, patch: Partial<EditableGraphNode>) => void
  onTogglePrereq: (targetSlug: string, prereqSlug: string) => void
  onRequestRemoveNode: (slug: string) => void
  onNavigate?: (view: BackOfficeView, params?: { domainSlug?: string; conceptSlug?: string }) => void
}

function countCompletedPillars(row?: ExpertReadinessMatrixRow | null): number {
  if (!row) return 0
  return [
    row.has_playbook,
    row.has_diagram_dsl,
    row.has_questions,
    row.has_rubrics,
    row.has_engineering_lab,
  ].filter(Boolean).length
}

export function ExpertNodeInspectorPanel({
  nodes,
  selectedNode,
  isPersistedOnServer,
  readinessRow,
  publishingConcept = false,
  cycleAnalysis,
  onOpenPlaybookTab,
  onPublishConcept,
  onUnpublishConcept,
  onUpdateNode,
  onTogglePrereq,
  onRequestRemoveNode,
}: ExpertNodeInspectorPanelProps) {
  const isPublished = selectedNode?.lifecycle_status === 'published'
  const ready = Boolean(readinessRow?.is_ready)
  const completedPillars = countCompletedPillars(readinessRow)
  const availablePrereqs = selectedNode
    ? nodes
        .filter((n) => n.slug !== selectedNode.slug && !selectedNode.prerequisites.includes(n.slug))
        .sort((a, b) => a.tier - b.tier || a.slug.localeCompare(b.slug))
    : []

  return (
    <div className="lg:col-span-4 space-y-4">
      <div className="pl-surface-card p-5 space-y-4">
        {!selectedNode ? (
          <div className="p-6 text-center text-xs text-outline">
            Chọn một chủ đề ở Bản đồ DAG để sửa cấu trúc, tiên quyết hoặc mở Studio biên soạn.
          </div>
        ) : (
          <>
            <div className="rounded-xl bg-brand text-on-brand p-3.5 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap text-[11px] font-mono text-on-brand-muted">
                  <span className="font-semibold text-accent">{selectedNode.slug}</span>
                  <span>·</span>
                  <span>Tầng {selectedNode.tier}/4</span>
                  {!isPersistedOnServer && (
                    <span className="px-1.5 py-0.5 rounded bg-tertiary-container text-on-tertiary-container font-sans text-[10px] font-semibold">
                      Bản nháp mới
                    </span>
                  )}
                </div>
                <h2 className="font-semibold text-sm text-on-brand mt-1 leading-snug">
                  {selectedNode.title}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Xóa Node"
                title="Xóa chủ đề này"
                onClick={() => onRequestRemoveNode(selectedNode.slug)}
                className="p-1.5 rounded-lg text-on-brand-muted hover:text-error-container hover:bg-brand-soft transition-colors cursor-pointer shrink-0"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              data-testid="open-concept-studio-btn"
              onClick={onOpenPlaybookTab}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-accent hover:bg-accent-hover text-on-accent px-4 py-2.5 text-xs font-semibold transition-colors cursor-pointer"
            >
              <BookOpen className="w-4 h-4" aria-hidden="true" />
              <span>Mở Studio biên soạn</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>

            {/* Compact 1-Row Publish Status Strip (avoids duplicating 5-step Studio Rail) */}
            <div className="rounded-xl border border-outline-variant bg-surface-container-low/70 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5 min-w-0">
                <span
                  data-testid="concept-lifecycle-badge"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-on-surface"
                >
                  <span
                    className={`w-2 h-2 rounded-full ${isPublished ? 'bg-primary' : 'bg-outline/50'}`}
                  />
                  <span>{isPublished ? 'Đang mở trên Learn' : 'Bản nháp'}</span>
                </span>
                <div className="text-[11px] font-mono text-outline tabular-nums">
                  {completedPillars}/5 trụ cột hoàn thiện
                </div>
              </div>

              {isPublished ? (
                <button
                  type="button"
                  disabled={publishingConcept}
                  data-testid="unpublish-concept-btn"
                  onClick={() => onUnpublishConcept(selectedNode.slug)}
                  className="inline-flex items-center gap-1 rounded-lg border border-outline-variant bg-surface-bright hover:bg-surface-container-low px-2.5 py-1 text-[11px] font-medium text-on-surface cursor-pointer disabled:opacity-45"
                >
                  <EyeOff className="w-3 h-3" aria-hidden="true" />
                  <span>{publishingConcept ? 'Đang ẩn...' : 'Chuyển về Nháp'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!isPersistedOnServer || !ready || publishingConcept}
                  data-testid="publish-concept-btn"
                  onClick={() => onPublishConcept(selectedNode.slug)}
                  className="inline-flex items-center gap-1 rounded-lg bg-brand hover:bg-brand-soft text-on-brand px-2.5 py-1 text-[11px] font-medium disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  {isPersistedOnServer && ready ? (
                    <Rocket className="w-3 h-3" aria-hidden="true" />
                  ) : (
                    <Lock className="w-3 h-3" aria-hidden="true" />
                  )}
                  <span>{publishingConcept ? 'Đang duyệt...' : 'Xuất bản'}</span>
                </button>
              )}
            </div>

            <div className="space-y-3.5 pt-2 border-t border-outline-variant/80">
              <div className="space-y-1">
                <label htmlFor="inspector-node-title" className="text-xs font-medium text-on-surface-variant block">
                  Tên hiển thị tiếng Việt
                </label>
                <textarea
                  id="inspector-node-title"
                  rows={2}
                  value={selectedNode.title}
                  onChange={(e) => onUpdateNode(selectedNode.slug, { title: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-surface-bright text-xs font-medium text-on-surface leading-snug focus:border-primary focus:outline-none resize-y"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="inspector-node-tier" className="text-xs font-medium text-on-surface-variant block">
                    Tầng DAG (1–4)
                  </label>
                  <select
                    id="inspector-node-tier"
                    value={selectedNode.tier}
                    onChange={(e) => onUpdateNode(selectedNode.slug, { tier: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-surface-bright text-xs font-medium text-on-surface focus:border-primary focus:outline-none cursor-pointer"
                  >
                    {[1, 2, 3, 4].map((t) => (
                      <option key={t} value={t}>
                        Tầng {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <span className="text-xs font-medium text-on-surface-variant block">Phạm vi chủ đề</span>
                  <button
                    type="button"
                    onClick={() => onUpdateNode(selectedNode.slug, { is_shared: !selectedNode.is_shared })}
                    className={`w-full px-2.5 py-2 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
                      selectedNode.is_shared
                        ? 'bg-primary-container border-brand text-brand'
                        : 'bg-surface-bright border-outline-variant text-on-surface-variant hover:border-outline'
                    }`}
                  >
                    {selectedNode.is_shared ? 'Dùng chung (Bật)' : 'Thuộc ngành này'}
                  </button>
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-outline-variant/80">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-on-surface-variant">
                    Tiên quyết trực tiếp ({selectedNode.prerequisites.length})
                  </span>
                </div>

                {selectedNode.prerequisites.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedNode.prerequisites.map((prereqSlug) => {
                      const edgeKey = `${prereqSlug}->${selectedNode.slug}`
                      const cyclic = cycleAnalysis.cycleEdgeKeys.has(edgeKey)
                      return (
                        <button
                          key={prereqSlug}
                          type="button"
                          onClick={() => onTogglePrereq(selectedNode.slug, prereqSlug)}
                          title={`Gỡ tiên quyết ${prereqSlug}`}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border font-mono text-[11px] cursor-pointer transition-colors ${
                            cyclic
                              ? 'bg-error-container border-error text-error font-semibold'
                              : 'bg-surface-container-low border-outline-variant text-on-surface hover:border-error/40 hover:text-error'
                          }`}
                        >
                          <span>{prereqSlug}</span>
                          <X className="w-3 h-3" aria-hidden="true" />
                        </button>
                      )
                    })}
                  </div>
                )}

                <select
                  aria-label="Thêm chủ đề tiên quyết"
                  value=""
                  disabled={availablePrereqs.length === 0}
                  onChange={(e) => {
                    if (e.target.value) onTogglePrereq(selectedNode.slug, e.target.value)
                  }}
                  className="w-full rounded-lg border border-outline-variant bg-surface-bright px-3 py-1.5 text-xs text-on-surface-variant focus:border-primary focus:outline-none cursor-pointer disabled:opacity-50"
                >
                  <option value="">
                    {availablePrereqs.length === 0 ? 'Không còn chủ đề để thêm' : '+ Thêm tiên quyết...'}
                  </option>
                  {availablePrereqs.map((other) => (
                    <option key={other.slug} value={other.slug}>
                      [T{other.tier}] {other.slug} — {other.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
