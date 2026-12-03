import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Network,
  Plus,
  RotateCcw,
  Save,
} from 'lucide-react'
import type { DagCycleAnalysis } from '../../hooks/useDagTopologyEditor'
import type { DomainListItem } from '../../types/learnerV2'

interface ExpertDomainsToolbarProps {
  domains: DomainListItem[]
  selectedDomain: string
  graphVersion: number
  nodesCount: number
  edgesCount: number
  sharedNodesCount: number
  loadingGraph: boolean
  submitting: boolean
  isDirty: boolean
  cycleAnalysis: DagCycleAnalysis
  onSelectDomain: (slug: string) => void
  onOpenCopilot: () => void
  onDiscardChanges: () => void
  onSaveGraph: () => void
  onOpenCreateDomain: () => void
}

export function ExpertDomainsToolbar({
  domains,
  selectedDomain,
  graphVersion,
  nodesCount,
  edgesCount,
  sharedNodesCount,
  loadingGraph,
  submitting,
  isDirty,
  cycleAnalysis,
  onSelectDomain,
  onOpenCopilot,
  onDiscardChanges,
  onSaveGraph,
  onOpenCreateDomain,
}: ExpertDomainsToolbarProps) {
  void loadingGraph

  return (
    <div className="pb-4 border-b border-outline-variant space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto min-w-0">
          <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-surface-bright border border-outline-variant w-full sm:w-auto max-w-full min-w-0">
            <Network className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
            <div className="flex flex-col min-w-0 flex-1">
              <span className="text-[11px] font-medium text-outline">Lĩnh vực đang biên tập</span>
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <select
                  aria-label="Chọn lĩnh vực DAG"
                  value={selectedDomain}
                  onChange={(e) => onSelectDomain(e.target.value)}
                  className="font-bold text-sm text-on-surface bg-transparent focus:outline-none cursor-pointer w-full sm:w-auto max-w-full min-w-0 truncate"
                >
                  {domains.map((d) => (
                    <option key={d.slug} value={d.slug}>
                      {d.title} ({d.slug})
                    </option>
                  ))}
                </select>
                <span className="text-[11px] font-mono text-outline bg-surface-container-low border border-outline-variant px-2 py-0.5 rounded shrink-0">
                  v{graphVersion} • {nodesCount} nodes • {edgesCount} edges
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenCreateDomain}
            data-testid="expert-open-create-domain-btn"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl pl-btn-tactile-ghost text-xs font-bold cursor-pointer"
          >
            <Plus className="w-4 h-4 text-primary" aria-hidden="true" />
            <span>Tạo Lĩnh vực Mới</span>
          </button>

          <button
            type="button"
            onClick={onOpenCopilot}
            data-testid="expert-open-copilot-btn"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl pl-btn-tactile-ghost text-xs font-bold cursor-pointer"
          >
            <Bot className="w-4 h-4 text-primary" aria-hidden="true" />
            <span>AI Copilot Draft</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isDirty && (
            <button
              type="button"
              onClick={onDiscardChanges}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl pl-btn-tactile-ghost text-xs font-semibold cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Hoàn tác</span>
            </button>
          )}
          <button
            type="button"
            disabled={submitting || nodesCount === 0 || cycleAnalysis.hasCycle}
            onClick={onSaveGraph}
            title="Lưu bản nháp đồ thị và bài giảng lên Studio (chủ đề mới vẫn giữ trạng thái Nháp, chưa đẩy lên Learn)"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl pl-btn-tactile disabled:opacity-45 disabled:cursor-not-allowed text-xs font-bold cursor-pointer"
            data-testid="expert-publish-dag-btn"
          >
            <Save className="w-4 h-4" aria-hidden="true" />
            <span>
              {submitting
                ? 'Đang lưu bản nháp...'
                : cycleAnalysis.hasCycle
                  ? 'Đang có chu trình'
                  : isDirty
                    ? 'Lưu bản nháp Đồ thị *'
                    : 'Lưu bản nháp Đồ thị'}
            </span>
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs">
        {cycleAnalysis.hasCycle ? (
          <div
            role="alert"
            data-testid="live-dag-cycle-alert"
            className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-error-container border border-error/35 text-error font-bold"
          >
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Phát hiện chu trình DAG: {cycleAnalysis.cyclePath.join(' -> ')}</span>
          </div>
        ) : (
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-primary-container/60 border border-primary/25 text-on-primary-container font-semibold">
            <CheckCircle2 className="w-4 h-4 text-primary" aria-hidden="true" />
            <span>
              Đồ thị hợp lệ (Không chu trình) • {sharedNodesCount} khái niệm liên thông đa lĩnh vực
            </span>
          </div>
        )}

        {isDirty && (
          <span className="text-[11px] font-semibold text-ai-sunlit-text">
            Có thay đổi chưa lưu lên máy chủ
          </span>
        )}
      </div>
    </div>
  )
}
