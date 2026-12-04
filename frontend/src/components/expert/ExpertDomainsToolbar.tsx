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
    <div className="rounded-[24px] bg-[#143C29] text-[#F1FAF5] px-6 py-4 shadow-[0_14px_30px_-16px_rgba(14,47,35,0.42)] space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 w-full xl:w-auto min-w-0">
          <span className="w-8 h-8 rounded-full bg-[#30BE5B]/20 text-[#4FD165] flex items-center justify-center shrink-0">
            <Network className="w-4 h-4" aria-hidden="true" />
          </span>

          <select
            aria-label="Chọn lĩnh vực DAG"
            value={selectedDomain}
            onChange={(e) => onSelectDomain(e.target.value)}
            className="rounded-full bg-white text-on-surface px-4 py-1.5 text-xs font-bold shadow-2xs focus:outline-none cursor-pointer w-full sm:w-auto max-w-full min-w-0 truncate"
          >
            {domains.map((d) => (
              <option key={d.slug} value={d.slug}>
                {d.title} ({d.slug})
              </option>
            ))}
          </select>

          <span className="px-3 py-1 rounded-full bg-white/12 font-mono text-[11px] text-[#D7F0E0] shrink-0 tabular-nums">
            v{graphVersion} · {nodesCount} nodes · {edgesCount} edges
          </span>

          <button
            type="button"
            onClick={onOpenCreateDomain}
            data-testid="expert-open-create-domain-btn"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/12 hover:bg-white/20 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-[#4FD165]" aria-hidden="true" />
            <span>Tạo Lĩnh vực Mới</span>
          </button>

          <button
            type="button"
            onClick={onOpenCopilot}
            data-testid="expert-open-copilot-btn"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/12 hover:bg-white/20 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            <Bot className="w-3.5 h-3.5 text-[#53C6FF]" aria-hidden="true" />
            <span>AI Copilot Draft</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isDirty && (
            <button
              type="button"
              onClick={onDiscardChanges}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/12 hover:bg-white/20 text-white text-xs font-semibold transition-colors cursor-pointer"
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
            className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#158AE2] hover:bg-[#0E6CB5] active:scale-[0.98] text-white shadow-[0_8px_20px_-10px_rgba(21,138,226,0.55)] disabled:opacity-45 disabled:cursor-not-allowed text-xs font-bold transition-all cursor-pointer"
            data-testid="expert-publish-dag-btn"
          >
            <Save className="w-3.5 h-3.5" aria-hidden="true" />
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

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
        {cycleAnalysis.hasCycle ? (
          <div
            role="alert"
            data-testid="live-dag-cycle-alert"
            className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FFF1F2] text-[#BE123C] font-bold"
          >
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Phát hiện chu trình DAG: {cycleAnalysis.cyclePath.join(' -> ')}</span>
          </div>
        ) : (
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#30BE5B]/18 text-[#BCEFD0] font-semibold">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#4FD165]" aria-hidden="true" />
            <span>
              Đồ thị hợp lệ (Không chu trình) • {sharedNodesCount} khái niệm liên thông đa lĩnh vực
            </span>
          </div>
        )}

        {isDirty && (
          <span className="px-3 py-1 rounded-full bg-[#FEF4E4] text-[#9A5B13] text-[11px] font-semibold">
            Có thay đổi chưa lưu lên máy chủ
          </span>
        )}
      </div>
    </div>
  )
}
