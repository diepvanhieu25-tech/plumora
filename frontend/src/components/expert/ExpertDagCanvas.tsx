import { useEffect, useState } from 'react'
import { ChevronDown, ChevronUp, GitBranch, GitMerge, Plus, Search, X } from 'lucide-react'
import type {
  DagCycleAnalysis,
  DagEdgeItem,
  EditableGraphNode,
} from '../../hooks/useDagTopologyEditor'

const TIER_HEADER_META: Record<number, { title: string; dotColor: string }> = {
  1: { title: 'Tầng 1: Nền tảng & Khái niệm Gốc', dotColor: 'bg-secondary' },
  2: { title: 'Tầng 2: Cơ chế Cốt lõi & Giao thức', dotColor: 'bg-primary' },
  3: { title: 'Tầng 3: Kiến trúc Ứng dụng & Tích hợp', dotColor: 'bg-tertiary' },
  4: { title: 'Tầng 4: Chuyên sâu, Bảo mật & Vận hành', dotColor: 'bg-error' },
}

export interface ExpertDagCanvasProps {
  selectedDomain: string
  nodes: EditableGraphNode[]
  selectedNodeSlug: string | null
  allEdges: DagEdgeItem[]
  outDegreeMap: Record<string, number>
  cycleAnalysis: DagCycleAnalysis
  sharedNodesCount: number
  loadingGraph: boolean
  onSelectNode: (slug: string) => void
  onOpenCreateConcept: () => void
  onTogglePrereq: (targetSlug: string, prereqSlug: string) => void
}

export function ExpertDagCanvas({
  selectedDomain,
  nodes,
  selectedNodeSlug,
  allEdges,
  outDegreeMap,
  cycleAnalysis,
  sharedNodesCount,
  loadingGraph,
  onSelectNode,
  onOpenCreateConcept,
  onTogglePrereq,
}: ExpertDagCanvasProps) {
  const [canvasFilter, setCanvasFilter] = useState<'all' | 'shared' | 'draft'>('all')
  const [topicQuery, setTopicQuery] = useState('')
  const [showEdgesList, setShowEdgesList] = useState(false)

  useEffect(() => {
    if (cycleAnalysis.hasCycle) {
      setShowEdgesList(true)
    }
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

  return (
    <div className="lg:col-span-7 space-y-5">
      <div className="bg-surface-bright rounded-xl border border-outline-variant overflow-hidden">
        {/* Canvas Header */}
        <div className="px-5 py-3.5 bg-background border-b border-outline-variant flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-primary" aria-hidden="true" />
            <h1 className="font-semibold text-xs text-on-surface">
              Biên tập đồ thị tri thức ({selectedDomain})
            </h1>
          </div>

          <div className="flex items-center bg-surface-bright border border-outline-variant rounded-lg p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setCanvasFilter('all')}
              className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                canvasFilter === 'all'
                  ? 'bg-primary text-on-primary'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Tất cả ({nodes.length})
            </button>
            <button
              type="button"
              onClick={() => setCanvasFilter('shared')}
              className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                canvasFilter === 'shared'
                  ? 'bg-primary text-on-primary'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Liên thông ({sharedNodesCount})
            </button>
            <button
              type="button"
              onClick={() => setCanvasFilter('draft')}
              className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                canvasFilter === 'draft'
                  ? 'bg-tertiary text-on-tertiary'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Nháp ({nodes.filter((n) => n.lifecycle_status !== 'published').length})
            </button>
          </div>
        </div>

        {/* Topic Search & Toggleable Add Concept Strip */}
        <div className="px-5 py-3 bg-surface-container-low/65 border-b border-outline-variant flex flex-wrap items-center justify-between gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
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
              className="w-full rounded-lg border border-outline-variant bg-surface-bright pl-8 pr-8 py-1.5 text-xs text-on-surface focus:border-primary focus:outline-none"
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

          <button
            type="button"
            onClick={onOpenCreateConcept}
            data-testid="expert-toggle-add-node-btn"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg pl-btn-tactile-emerald text-xs font-bold cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Thêm chủ đề</span>
          </button>
        </div>

        {/* Tiered Nodes Canvas */}
        <div className="p-5 bg-background space-y-5">
          {loadingGraph ? (
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-24 rounded-xl bg-surface-container-low animate-pulse" />
              ))}
            </div>
          ) : nodes.length === 0 ? (
            <div className="p-8 rounded-xl bg-surface-bright border border-dashed border-outline-variant text-center text-xs text-outline">
              Đồ thị chưa có khái niệm nào. Hãy bấm &ldquo;+ Thêm chủ đề&rdquo; hoặc dùng AI Copilot.
            </div>
          ) : filteredNodes.length === 0 ? (
            <div className="p-6 rounded-xl bg-surface-bright border border-dashed border-outline-variant text-center text-xs text-outline space-y-2">
              <p>Không tìm thấy chủ đề nào khớp bộ lọc hiện tại.</p>
              <button
                type="button"
                onClick={() => {
                  setTopicQuery('')
                  setCanvasFilter('all')
                }}
                className="px-3 py-1 rounded-lg border border-outline-variant bg-background font-semibold text-on-surface hover:border-primary cursor-pointer"
              >
                Xóa bộ lọc tìm kiếm
              </button>
            </div>
          ) : (
            [1, 2, 3, 4].map((tierNum) => {
              const tierNodes = filteredNodes.filter((n) => n.tier === tierNum)
              if (tierNodes.length === 0) return null
              const meta = TIER_HEADER_META[tierNum]

              return (
                <div key={tierNum} className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <span className={`w-2.5 h-2.5 rounded-full ${meta.dotColor}`} />
                    <span className="font-semibold text-xs text-on-surface">{meta.title}</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                    {tierNodes.map((node) => {
                      const isSelected = selectedNodeSlug === node.slug
                      const inCycle = cycleAnalysis.cycleNodeSet.has(node.slug)
                      const coveredTiers = [1, 2, 3, 4, 5].filter(
                        (t) => (node.question_counts_by_tier[String(t)] ?? 0) > 0,
                      ).length

                      return (
                        <div
                          key={node.slug}
                          onClick={() => onSelectNode(node.slug)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault()
                              onSelectNode(node.slug)
                            }
                          }}
                          className={`relative p-3.5 rounded-xl bg-surface-bright transition-colors duration-150 cursor-pointer text-left ${
                            inCycle
                              ? 'ring-2 ring-error bg-error-container/40'
                              : isSelected
                                ? 'border-2 border-primary bg-primary-container/20'
                                : 'border border-outline-variant hover:border-primary/60'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2 mb-1.5">
                            <span className="font-mono text-xs font-bold text-secondary truncate">
                              {node.slug}
                            </span>
                            <div className="flex items-center gap-1 shrink-0">
                              <span
                                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                                  node.lifecycle_status === 'published'
                                    ? 'bg-secondary-container text-on-secondary-container'
                                    : 'bg-ai-sunlit-bg border border-ai-sunlit-border/50 text-ai-sunlit-text'
                                }`}
                              >
                                {node.lifecycle_status === 'published' ? 'Learn' : 'Nháp'}
                              </span>
                              {node.is_shared && (
                                <span className="px-1.5 py-0.5 rounded-full bg-primary-container border border-primary-fixed text-on-primary-container text-[10px] font-bold">
                                  Liên thông
                                </span>
                              )}
                            </div>
                          </div>

                          <h3 className="font-bold text-xs text-on-surface leading-snug mb-2">
                            {node.title}
                          </h3>

                          <div className="flex items-center justify-between text-[10px] font-mono text-outline pt-2 border-t border-outline-variant/60">
                            <span>
                              In: {node.prerequisites.length} | Out: {outDegreeMap[node.slug] ?? 0}
                            </span>
                            <span className="flex items-center gap-1.5">
                              <span
                                className={
                                  coveredTiers < 5
                                    ? 'text-tertiary font-bold'
                                    : 'text-secondary font-bold'
                                }
                                title="Số tầng sâu đã có câu hỏi"
                              >
                                Đề: {coveredTiers}/5
                              </span>
                              {node.has_code_challenge && (
                                <span className="px-1.5 py-0.5 rounded bg-secondary-container text-on-secondary-container font-bold">
                                  Code
                                </span>
                              )}
                            </span>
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

      {/* Collapsible Prerequisite Edges List (auto-expanded only when cycle exists) */}
      <div className="bg-surface-bright rounded-xl border border-outline-variant overflow-hidden">
        <button
          type="button"
          onClick={() => setShowEdgesList((v) => !v)}
          data-testid="toggle-prereq-edges-btn"
          className="w-full px-5 py-3 flex items-center justify-between text-xs font-semibold text-on-surface hover:bg-surface-container-low cursor-pointer"
        >
          <span className="inline-flex items-center gap-2">
            <GitMerge className="w-4 h-4 text-secondary" aria-hidden="true" />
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
          <div className="p-5 pt-2 border-t border-outline-variant">
            {allEdges.length === 0 ? (
              <p className="text-xs text-outline">Chưa có cạnh tiên quyết nào trong đồ thị này.</p>
            ) : (
              <div className="overflow-x-auto max-h-56 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-outline-variant text-outline font-mono text-xs">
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
                              ? 'bg-error-container text-error font-bold'
                              : 'hover:bg-surface-container-low/60'
                          }
                        >
                          <td className="py-2 px-3 font-bold">{edge.source}</td>
                          <td className="py-2 px-3">{edge.target}</td>
                          <td className="py-2 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => onTogglePrereq(edge.target, edge.source)}
                              className="text-error hover:underline cursor-pointer"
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
            )}
          </div>
        )}
      </div>
    </div>
  )
}
