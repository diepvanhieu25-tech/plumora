import { useEffect, useState } from 'react'
import { ArrowRight, ChevronDown, ChevronUp, GitMerge, Plus, Search, X } from 'lucide-react'
import { useDelayedFlag } from '../../hooks/useDelayedFlag'
import type {
  DagCycleAnalysis,
  DagEdgeItem,
  EditableGraphNode,
} from '../../hooks/useDagTopologyEditor'

const TIER_TITLES: Record<number, string> = {
  1: 'Tầng 1 · Nền tảng & Khái niệm Gốc',
  2: 'Tầng 2 · Cơ chế Cốt lõi & Giao thức',
  3: 'Tầng 3 · Kiến trúc Ứng dụng & Tích hợp',
  4: 'Tầng 4 · Chuyên sâu, Bảo mật & Vận hành',
}

export interface ExpertDagCanvasProps {
  selectedDomain?: string
  nodes: EditableGraphNode[]
  selectedNodeSlug: string | null
  allEdges: DagEdgeItem[]
  outDegreeMap: Record<string, number>
  cycleAnalysis: DagCycleAnalysis
  sharedNodesCount: number
  loadingGraph: boolean
  onSelectNode: (slug: string) => void
  onOpenStudio?: (slug: string) => void
  onOpenCreateConcept: () => void
  onTogglePrereq: (targetSlug: string, prereqSlug: string) => void
}

export function ExpertDagCanvas({
  nodes,
  selectedNodeSlug,
  allEdges,
  outDegreeMap,
  cycleAnalysis,
  sharedNodesCount,
  loadingGraph,
  onSelectNode,
  onOpenStudio,
  onOpenCreateConcept,
  onTogglePrereq,
}: ExpertDagCanvasProps) {
  const [canvasFilter, setCanvasFilter] = useState<'all' | 'shared' | 'draft'>('all')
  const [topicQuery, setTopicQuery] = useState('')
  const [showEdgesList, setShowEdgesList] = useState(false)
  const showGraphSkeleton = useDelayedFlag(loadingGraph && nodes.length === 0)

  useEffect(() => {
    if (cycleAnalysis.hasCycle) setShowEdgesList(true)
  }, [cycleAnalysis.hasCycle])

  const normalizedQuery = topicQuery.trim().toLowerCase()
  const filteredNodes = nodes.filter((n) => {
    if (canvasFilter === 'shared' && !n.is_shared) return false
    if (canvasFilter === 'draft' && n.lifecycle_status === 'published') return false
    if (
      normalizedQuery &&
      !n.title.toLowerCase().includes(normalizedQuery) &&
      !n.slug.toLowerCase().includes(normalizedQuery)
    ) {
      return false
    }
    return true
  })

  const draftCount = nodes.filter((n) => n.lifecycle_status !== 'published').length

  return (
    <div className="lg:col-span-8 space-y-4">
      <div className="pl-surface-card overflow-hidden">
        {/* Single Compact Search, Filter & Add Concept Strip */}
        <div className="px-5 py-3 bg-surface-bright border-b border-outline-variant flex flex-wrap items-center justify-between gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search
              className="w-3.5 h-3.5 text-outline absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="text"
              value={topicQuery}
              onChange={(e) => setTopicQuery(e.target.value)}
              data-testid="expert-concept-search-input"
              aria-label="Tìm chủ đề"
              placeholder="Tìm chủ đề theo tên hoặc mã..."
              className="w-full rounded-lg border border-outline-variant bg-surface-container-low/60 pl-8 pr-7 py-1.5 text-xs text-on-surface focus:bg-surface-bright focus:border-primary focus:outline-none transition-colors"
            />
            {topicQuery && (
              <button
                type="button"
                onClick={() => setTopicQuery('')}
                aria-label="Xóa từ khóa tìm kiếm"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-outline hover:text-on-surface cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center bg-surface-container-low border border-outline-variant rounded-lg p-0.5 text-xs">
              {(
                [
                  { id: 'all', label: `Tất cả (${nodes.length})` },
                  { id: 'shared', label: `Dùng chung (${sharedNodesCount})` },
                  { id: 'draft', label: `Nháp (${draftCount})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setCanvasFilter(f.id)}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                    canvasFilter === f.id
                      ? 'bg-brand text-on-brand shadow-xs font-semibold'
                      : 'text-outline hover:text-on-surface'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onOpenCreateConcept}
              data-testid="expert-toggle-add-node-btn"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-accent hover:bg-accent-hover text-on-accent text-xs font-semibold transition-colors cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Thêm chủ đề</span>
            </button>
          </div>
        </div>

        {/* Minimalist 3-Line Tiered Concept Cards */}
        <div className="p-5 space-y-5">
          {loadingGraph && nodes.length === 0 ? (
            showGraphSkeleton ? (
              <div className="space-y-3">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-24 rounded-xl bg-surface-container-low animate-pulse" />
                ))}
              </div>
            ) : (
              <div className="min-h-[320px]" aria-hidden="true" />
            )
          ) : nodes.length === 0 ? (
            <div className="p-8 rounded-xl border border-dashed border-outline-variant text-center text-xs text-outline">
              Đồ thị chưa có khái niệm nào. Hãy bấm &ldquo;+ Thêm chủ đề&rdquo; hoặc dùng AI Copilot.
            </div>
          ) : filteredNodes.length === 0 ? (
            <div className="p-6 rounded-xl border border-dashed border-outline-variant text-center text-xs text-outline space-y-2">
              <p>Không tìm thấy chủ đề nào khớp bộ lọc hiện tại.</p>
              <button
                type="button"
                onClick={() => {
                  setTopicQuery('')
                  setCanvasFilter('all')
                }}
                className="px-3 py-1 rounded-lg border border-outline-variant bg-surface-bright font-medium text-on-surface hover:border-outline cursor-pointer"
              >
                Xóa bộ lọc tìm kiếm
              </button>
            </div>
          ) : (
            [1, 2, 3, 4].map((tierNum) => {
              const tierNodes = filteredNodes.filter((n) => n.tier === tierNum)
              if (tierNodes.length === 0) return null

              return (
                <div key={tierNum} className="space-y-2.5">
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-semibold text-on-surface-variant shrink-0">
                      {TIER_TITLES[tierNum]}
                    </span>
                    <div className="h-px bg-outline-variant/80 flex-1" aria-hidden="true" />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {tierNodes.map((node) => {
                      const isSelected = selectedNodeSlug === node.slug
                      const inCycle = cycleAnalysis.cycleNodeSet.has(node.slug)
                      const coveredTiers = [1, 2, 3, 4, 5].filter(
                        (t) => (node.question_counts_by_tier[String(t)] ?? 0) > 0,
                      ).length
                      const isPublished = node.lifecycle_status === 'published'

                      return (
                        <div
                          key={node.slug}
                          onClick={() => onSelectNode(node.slug)}
                          onDoubleClick={() => onOpenStudio?.(node.slug)}
                          className={`relative p-3.5 rounded-xl bg-surface-bright bo-card-interactive flex flex-col justify-between gap-2.5 select-none cursor-pointer ${
                            inCycle
                              ? 'border-2 border-error bg-error-container/30'
                              : isSelected
                                ? 'border-brand border bg-primary-container ring-1 ring-primary/25'
                                : 'border border-outline-variant hover:border-outline'
                          }`}
                        >
                          <button
                            type="button"
                            aria-pressed={isSelected}
                            aria-label={`Chọn chủ đề ${node.title}`}
                            data-testid={`dag-select-node-${node.slug}`}
                            onClick={(e) => {
                              e.stopPropagation()
                              onSelectNode(node.slug)
                            }}
                            onDoubleClick={(e) => {
                              e.stopPropagation()
                              onOpenStudio?.(node.slug)
                            }}
                            className="absolute inset-0 rounded-xl cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                          />

                          <div className="relative pointer-events-none space-y-1">
                            <div className="flex items-start justify-between gap-2">
                              <h3
                                title={node.title}
                                className="text-[13px] font-semibold text-on-surface leading-snug line-clamp-2 break-words"
                              >
                                {node.title}
                              </h3>
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-on-surface-variant shrink-0">
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    isPublished ? 'bg-primary' : 'bg-tertiary'
                                  }`}
                                />
                                <span>{isPublished ? 'Đang mở' : 'Nháp'}</span>
                              </span>
                            </div>

                            <div className="font-mono text-[11px] text-outline truncate">
                              <span>{node.slug}</span>
                              {node.is_shared && (
                                <span className="text-primary font-medium"> · Dùng chung</span>
                              )}
                            </div>
                          </div>

                          <div className="relative pointer-events-none flex items-center justify-between gap-2 text-[11px] font-mono text-outline pt-2 border-t border-outline-variant/60 tabular-nums">
                            <span>
                              {node.prerequisites.length} tiên quyết · Mở {outDegreeMap[node.slug] ?? 0} bài · {coveredTiers}/5 đề
                              {node.has_code_challenge ? ' · Lab' : ''}
                            </span>

                            {onOpenStudio && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  onOpenStudio(node.slug)
                                }}
                                onDoubleClick={(e) => e.stopPropagation()}
                                data-testid={`dag-open-studio-${node.slug}`}
                                className="relative z-10 pointer-events-auto inline-flex items-center gap-1 font-sans text-[11px] font-semibold text-primary hover:underline cursor-pointer shrink-0"
                              >
                                <span>Biên soạn</span>
                                <ArrowRight className="w-3 h-3" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )
            })
          )}
        </div>
      </div>

      {/* Collapsible Prerequisite Edges Accordion */}
      <div className="pl-surface-card overflow-hidden">
        <button
          type="button"
          onClick={() => setShowEdgesList((v) => !v)}
          data-testid="toggle-prereq-edges-btn"
          className="w-full px-5 py-3 flex items-center justify-between text-xs font-medium text-on-surface hover:bg-surface-container-low cursor-pointer"
        >
          <span className="inline-flex items-center gap-2">
            <GitMerge className="w-4 h-4 text-outline" aria-hidden="true" />
            <span>
              Xem danh sách cạnh tiên quyết ({allEdges.length})
              {cycleAnalysis.hasCycle ? ' — Có cạnh gây chu trình!' : ''}
            </span>
          </span>
          {showEdgesList ? (
            <ChevronUp className="w-4 h-4 text-outline" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-4 h-4 text-outline" aria-hidden="true" />
          )}
        </button>

        {showEdgesList && (
          <div className="p-5 pt-3 border-t border-outline-variant">
            {allEdges.length === 0 ? (
              <p className="text-xs text-outline">Chưa có cạnh tiên quyết nào trong đồ thị này.</p>
            ) : (
              <div className="rounded-xl border border-outline-variant overflow-hidden">
                <div className="overflow-x-auto max-h-56 overflow-y-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-surface-container-low text-on-surface-variant text-[11px] font-semibold border-b border-outline-variant">
                        <th className="py-2 px-3">Tiên quyết (Source)</th>
                        <th className="py-2 px-3">Khái niệm mở khóa (Target)</th>
                        <th className="py-2 px-3 text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="font-mono text-[11px] divide-y divide-outline-variant/60">
                      {allEdges.map((edge) => {
                        const edgeKey = `${edge.source}->${edge.target}`
                        const isCyclicEdge = cycleAnalysis.cycleEdgeKeys.has(edgeKey)
                        return (
                          <tr
                            key={edgeKey}
                            className={
                              isCyclicEdge
                                ? 'bg-error-container text-error font-semibold'
                                : 'hover:bg-surface-container-low/60'
                            }
                          >
                            <td className="py-2 px-3 font-medium">{edge.source}</td>
                            <td className="py-2 px-3">{edge.target}</td>
                            <td className="py-2 px-3 text-right">
                              <button
                                type="button"
                                onClick={() => onTogglePrereq(edge.target, edge.source)}
                                className="px-2 py-0.5 rounded-md border border-outline-variant bg-surface-bright text-on-surface-variant hover:border-error/40 hover:bg-error-container hover:text-error font-sans font-medium transition-colors cursor-pointer"
                              >
                                Gỡ cạnh
                              </button>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
