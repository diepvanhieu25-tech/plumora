import {
  AlertTriangle,
  Bot,
  GitBranch,
  Layers,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
} from 'lucide-react'
import type { DagCycleAnalysis } from '../../hooks/useDagTopologyEditor'
import type { StudioSubTab } from '../../hooks/useExpertCmsWorkspace'
import type { DomainListItem } from '../../types/learnerV2'

interface ExpertDomainsToolbarProps {
  activeSubTab: StudioSubTab
  domains: DomainListItem[]
  selectedDomain: string
  graphVersion: number
  nodesCount: number
  edgesCount: number
  sharedNodesCount: number
  readinessSummary?: string
  submitting: boolean
  isDirty: boolean
  cycleAnalysis: DagCycleAnalysis
  onSelectDomain: (slug: string) => void
  onSelectSubTab: (tab: 'graph' | 'governance' | 'blueprints') => void
  onOpenCopilot: () => void
  onDiscardChanges: () => void
  onSaveGraph: () => void
  onOpenCreateDomain: () => void
}

export function ExpertDomainsToolbar({
  activeSubTab,
  domains,
  selectedDomain,
  graphVersion,
  nodesCount,
  edgesCount,
  sharedNodesCount,
  readinessSummary,
  submitting,
  isDirty,
  cycleAnalysis,
  onSelectDomain,
  onSelectSubTab,
  onOpenCopilot,
  onDiscardChanges,
  onSaveGraph,
  onOpenCreateDomain,
}: ExpertDomainsToolbarProps) {
  const domainTabs: ReadonlyArray<{
    id: 'graph' | 'governance' | 'blueprints'
    label: string
    badge?: string | number
    testId: string
    icon: typeof GitBranch
  }> = [
    { id: 'graph', label: 'Bản đồ DAG', badge: nodesCount, testId: 'expert-subtab-graph', icon: GitBranch },
    { id: 'governance', label: 'Kiểm duyệt', badge: readinessSummary, testId: 'expert-subtab-governance', icon: ShieldCheck },
    { id: 'blueprints', label: 'Khuôn mẫu Mục tiêu', testId: 'expert-subtab-blueprints', icon: Layers },
  ]

  return (
    <div className="pl-surface-card px-4 py-2.5 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Left: Compact Domain Switcher + Create Domain + Graph Meta */}
        <div className="flex flex-wrap items-center gap-2 min-w-0 w-full sm:w-auto">
          <select
            aria-label="Chọn lĩnh vực DAG"
            data-testid="expert-domain-switcher"
            value={selectedDomain}
            onChange={(e) => onSelectDomain(e.target.value)}
            className="w-full sm:w-auto max-w-full sm:max-w-[210px] min-w-0 truncate rounded-lg border border-outline-variant bg-surface-container-low px-2.5 py-1.5 text-xs font-semibold text-on-surface focus:border-primary focus:outline-none cursor-pointer"
          >
            {domains.map((d) => (
              <option key={d.slug} value={d.slug}>
                {d.title}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onOpenCreateDomain}
            data-testid="expert-open-create-domain-btn"
            title="Thêm lĩnh vực mới"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-outline-variant bg-surface-bright hover:bg-surface-container-low text-xs font-medium text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Lĩnh vực</span>
          </button>

          <span
            title={`${sharedNodesCount} chủ đề Core / Shared đa lĩnh vực`}
            className="hidden xl:inline-flex items-center px-1.5 py-1 rounded-md font-mono text-[11px] text-outline tabular-nums whitespace-nowrap shrink-0"
          >
            v{graphVersion} · {nodesCount} nút · {edgesCount} cạnh
          </span>
        </div>

        {/* Center: 3 Domain-Level Tabs */}
        <div
          role="tablist"
          aria-label="Phân khu Cấp Lĩnh vực"
          className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-surface-container-low p-1 border border-outline-variant"
        >
          {domainTabs.map((tab) => {
            const Icon = tab.icon
            const active = activeSubTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={tab.testId}
                onClick={() => onSelectSubTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-brand text-on-brand shadow-xs font-semibold'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${active ? 'text-accent' : 'text-outline'}`} aria-hidden="true" />
                <span>{tab.label}</span>
                {tab.badge !== undefined && (
                  <span className={`font-mono text-[11px] tabular-nums ${active ? 'text-on-brand-muted' : 'text-outline'}`}>
                    {tab.badge}
                  </span>
                )}
              </button>
            )
          })}
        </div>

        {/* Right: Graph Actions (strictly scoped to Bản đồ DAG) */}
        {activeSubTab === 'graph' ? (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenCopilot}
              data-testid="expert-open-copilot-btn"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-brand-border bg-brand hover:bg-brand-soft text-on-brand text-xs font-semibold transition-colors cursor-pointer"
            >
              <Bot className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
              <span>AI Copilot</span>
            </button>

            {isDirty && (
              <button
                type="button"
                onClick={onDiscardChanges}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-outline-variant bg-surface-bright hover:bg-surface-container-low text-on-surface text-xs font-medium transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Hoàn tác</span>
              </button>
            )}

            <button
              type="button"
              disabled={submitting || nodesCount === 0 || cycleAnalysis.hasCycle}
              onClick={onSaveGraph}
              title="Lưu cấu trúc đồ thị lên Studio"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-accent hover:bg-accent-hover text-on-accent disabled:opacity-45 disabled:cursor-not-allowed text-xs font-semibold transition-colors cursor-pointer"
              data-testid="expert-publish-dag-btn"
            >
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {submitting
                  ? 'Đang lưu...'
                  : cycleAnalysis.hasCycle
                    ? 'Đang có chu trình'
                    : isDirty
                      ? 'Lưu Đồ thị *'
                      : 'Lưu Đồ thị'}
              </span>
            </button>
          </div>
        ) : (
          <div aria-hidden="true" className="hidden xl:block" />
        )}
      </div>

      {(cycleAnalysis.hasCycle || (activeSubTab === 'graph' && isDirty)) && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs border-t border-outline-variant/80">
          {cycleAnalysis.hasCycle ? (
            <div
              role="alert"
              data-testid="live-dag-cycle-alert"
              className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-error-container text-error font-semibold"
            >
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Phát hiện chu trình DAG: {cycleAnalysis.cyclePath.join(' -> ')}</span>
            </div>
          ) : (
            <span className="px-2.5 py-0.5 rounded-md bg-ai-sunlit-bg text-ai-sunlit-text text-[11px] font-medium">
              Có thay đổi nháp chưa lưu lên máy chủ — bấm Lưu Đồ thị để đồng bộ.
            </span>
          )}
        </div>
      )}
    </div>
  )
}
