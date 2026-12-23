import { useLayoutEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  Bot,
  GitBranch,
  Layers,
  Plus,
  RotateCcw,
  Save,
  Settings2,
  ShieldCheck,
  Trash2,
} from 'lucide-react'
import type { DagCycleAnalysis } from '../../hooks/useDagTopologyEditor'
import type { StudioSubTab } from '../../hooks/useExpertCmsWorkspace'
import type { DomainListItem } from '../../types/learnerV2'
import { InfoTooltip } from '../ui/InfoTooltip'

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
  onOpenManageDomain?: () => void
  selectedDomainIsDraft?: boolean
  onRequestDeleteDraftDomain?: () => void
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
  onOpenManageDomain,
  selectedDomainIsDraft = false,
  onRequestDeleteDraftDomain,
}: ExpertDomainsToolbarProps) {
  const tabListRef = useRef<HTMLDivElement | null>(null)
  const [pillRect, setPillRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null)

  useLayoutEffect(() => {
    const container = tabListRef.current
    if (!container) return
    const measure = () => {
      const activeBtn = container.querySelector<HTMLButtonElement>('[aria-selected="true"]')
      if (!activeBtn || activeBtn.offsetWidth === 0) {
        setPillRect(null)
        return
      }
      setPillRect({
        x: activeBtn.offsetLeft,
        y: activeBtn.offsetTop,
        w: activeBtn.offsetWidth,
        h: activeBtn.offsetHeight,
      })
    }
    measure()
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    observer?.observe(container)
    window.addEventListener('resize', measure)
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [activeSubTab, nodesCount, readinessSummary])

  const domainTabs: ReadonlyArray<{
    id: 'graph' | 'governance' | 'blueprints'
    label: string
    badge?: string | number
    testId: string
    icon: typeof GitBranch
  }> = [
    { id: 'graph', label: 'Bản đồ DAG', badge: nodesCount, testId: 'expert-subtab-graph', icon: GitBranch },
    { id: 'governance', label: 'Kiểm duyệt', badge: readinessSummary, testId: 'expert-subtab-governance', icon: ShieldCheck },
    { id: 'blueprints', label: 'Lộ trình mục tiêu', testId: 'expert-subtab-blueprints', icon: Layers },
  ]

  return (
    <div className="pl-surface-card px-4 py-2.5 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Left: Compact Domain Switcher + Create Domain + Graph Meta */}
        <div className="flex flex-wrap items-center gap-2 min-w-0 w-full sm:w-auto">
          <select
            aria-label="Chọn lĩnh vực DAG"
            data-testid="expert-domain-switcher"
            value={selectedDomain}
            onChange={(e) => onSelectDomain(e.target.value)}
            className="w-full sm:w-auto max-w-full sm:max-w-[185px] min-w-0 truncate rounded-lg border border-outline-variant bg-surface-container-low px-2.5 py-1.5 text-xs font-semibold text-on-surface focus:border-primary focus:outline-none cursor-pointer"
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

          {onOpenManageDomain && (
            <button
              type="button"
              onClick={onOpenManageDomain}
              data-testid="expert-open-manage-domain-btn"
              title="Cài đặt thông tin lĩnh vực hoặc xóa lĩnh vực nháp"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-outline-variant bg-surface-bright hover:bg-surface-container-low text-xs font-medium text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Settings2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Cài đặt ngành</span>
            </button>
          )}

          {selectedDomainIsDraft && onRequestDeleteDraftDomain && (
            <button
              type="button"
              onClick={onRequestDeleteDraftDomain}
              data-testid="expert-toolbar-delete-draft-btn"
              title="Xóa vĩnh viễn lĩnh vực nháp này"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-error/35 bg-surface-bright hover:bg-error-container text-xs font-semibold text-error transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Xóa nháp</span>
            </button>
          )}

          <span
            title={`${sharedNodesCount} chủ đề Core / Shared đa lĩnh vực`}
            className="hidden 2xl:inline-flex items-center px-1.5 py-1 rounded-md font-mono text-[11px] text-outline tabular-nums whitespace-nowrap shrink-0"
          >
            v{graphVersion} · {nodesCount} nút · {edgesCount} cạnh
          </span>
        </div>

        {/* Center: 3 Domain-Level Tabs */}
        <div
          ref={tabListRef}
          role="tablist"
          aria-label="Phân khu Cấp Lĩnh vực"
          className="relative inline-flex flex-wrap items-center gap-1 rounded-xl bg-surface-container-low p-1 border border-outline-variant"
        >
          {pillRect && (
            <span
              aria-hidden="true"
              className="bo-sliding-pill pointer-events-none absolute top-0 left-0 rounded-lg bg-brand shadow-xs"
              style={{
                width: `${pillRect.w}px`,
                height: `${pillRect.h}px`,
                transform: `translate3d(${pillRect.x}px, ${pillRect.y}px, 0)`,
              }}
            />
          )}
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
                className={`relative z-10 inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? `${pillRect ? 'bg-transparent' : 'bg-brand shadow-xs'} text-on-brand font-semibold`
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
            <InfoTooltip
              mode="click"
              icon="info"
              align="right"
              label="Xem quy trình xuất bản 4 bước"
              title="Quy trình xuất bản học liệu (4 bước)"
              testId="cms-workflow-info-tip"
            >
              <ol className="space-y-1 text-on-surface-variant list-decimal list-inside">
                <li>Tạo chủ đề nháp (ẩn khỏi web Learn)</li>
                <li>Mở Studio soạn 4 trụ cột (Playbook, Sơ đồ, Đề, Lab)</li>
                <li>Kiểm duyệt đạt chuẩn 5/5</li>
                <li>Xuất bản lên cổng Learn</li>
              </ol>
            </InfoTooltip>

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
          <div className="flex justify-end shrink-0">
            <InfoTooltip
              mode="click"
              icon="info"
              align="right"
              label="Xem quy trình xuất bản 4 bước"
              title="Quy trình xuất bản học liệu (4 bước)"
              testId="cms-workflow-info-tip"
            >
              <ol className="space-y-1 text-on-surface-variant list-decimal list-inside">
                <li>Tạo chủ đề nháp (ẩn khỏi web Learn)</li>
                <li>Mở Studio soạn 4 trụ cột (Playbook, Sơ đồ, Đề, Lab)</li>
                <li>Kiểm duyệt đạt chuẩn 5/5</li>
                <li>Xuất bản lên cổng Learn</li>
              </ol>
            </InfoTooltip>
          </div>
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
