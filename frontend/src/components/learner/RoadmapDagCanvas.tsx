import { useEffect, useMemo, useState } from 'react'
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Code2,
  Compass,
  History,
  Lock,
  ShieldCheck,
  X,
} from 'lucide-react'
import type { DomainRoadmapNode } from '../../types'
import { DepthBadge } from '../ui/DepthBadge'
import { RetentionMeter } from '../ui/RetentionMeter'

interface RoadmapDagCanvasProps {
  nodes: DomainRoadmapNode[]
  recommendedSlug?: string
  focusNodeSlug?: string | null
  plannedOrderMap?: Record<string, number>
  goalSubgraphSlugs?: string[]
  isGoalLocked?: boolean
  onOpenPlaybook: (node: DomainRoadmapNode) => void
  onStartDepthProbe: (slug: string) => void
  onStartCodeSandbox: (slug: string) => void
  onStartReview: (slug: string) => void
}

const NODE_W = 158
const NODE_H = 78
const COL_GAP = 14
const ROW_GAP = 48
const PAD_X = 16
const PAD_Y = 20

export function RoadmapDagCanvas({
  nodes,
  recommendedSlug,
  focusNodeSlug,
  plannedOrderMap,
  goalSubgraphSlugs,
  isGoalLocked = false,
  onOpenPlaybook,
  onStartDepthProbe,
  onStartCodeSandbox,
  onStartReview,
}: RoadmapDagCanvasProps) {
  const [selectedSlug, setSelectedSlug] = useState<string | null>(
    recommendedSlug ?? nodes[0]?.slug ?? null,
  )

  useEffect(() => {
    if (focusNodeSlug && nodes.some((n) => n.slug === focusNodeSlug)) {
      setSelectedSlug(focusNodeSlug)
    }
  }, [focusNodeSlug, nodes])

  const goalSet = useMemo(
    () => (goalSubgraphSlugs && goalSubgraphSlugs.length > 0 ? new Set(goalSubgraphSlugs) : null),
    [goalSubgraphSlugs],
  )

  const layout = useMemo(() => {
    const byTier = new Map<number, DomainRoadmapNode[]>()
    for (const n of nodes) {
      const arr = byTier.get(n.tier) ?? []
      arr.push(n)
      byTier.set(n.tier, arr)
    }
    const tiers = Array.from(byTier.entries()).sort((a, b) => a[0] - b[0])
    const maxCols = Math.max(1, ...tiers.map(([, list]) => list.length))
    const canvasW = Math.max(580, PAD_X * 2 + maxCols * NODE_W + (maxCols - 1) * COL_GAP)
    const canvasH = Math.max(220, PAD_Y * 2 + tiers.length * NODE_H + (tiers.length - 1) * ROW_GAP)

    const pos = new Map<string, { x: number; y: number; node: DomainRoadmapNode }>()
    tiers.forEach(([, list], rowIdx) => {
      const rowW = list.length * NODE_W + (list.length - 1) * COL_GAP
      const startX = (canvasW - rowW) / 2
      const y = PAD_Y + rowIdx * (NODE_H + ROW_GAP)
      list.forEach((n, colIdx) => {
        pos.set(n.slug, { x: startX + colIdx * (NODE_W + COL_GAP), y, node: n })
      })
    })

    const edges: Array<{ from: string; to: string; x1: number; y1: number; x2: number; y2: number; active: boolean }> = []
    for (const n of nodes) {
      const dst = pos.get(n.slug)
      if (!dst) continue
      for (const pSlug of n.prerequisites) {
        const src = pos.get(pSlug)
        if (!src) continue
        edges.push({
          from: pSlug,
          to: n.slug,
          x1: src.x + NODE_W / 2,
          y1: src.y + NODE_H,
          x2: dst.x + NODE_W / 2,
          y2: dst.y,
          active: src.node.depth_level_norm >= 0.75 || Boolean(src.node.placement_cleared),
        })
      }
    }

    return { canvasW, canvasH, pos, edges }
  }, [nodes])

  const selectedNode = nodes.find((n) => n.slug === selectedSlug) ?? null

  function renderPrimaryCta(node: DomainRoadmapNode) {
    if (isGoalLocked) {
      return (
        <div className="p-3 rounded-xl bg-surface-container-low text-xs text-on-surface-variant flex items-center gap-2">
          <Lock className="w-4 h-4 text-outline shrink-0" aria-hidden="true" />
          <span>Chuyên ngành này hiện ở chế độ Xem trước. Chuyển mục tiêu chính để học chính thức.</span>
        </div>
      )
    }
    if (!node.is_eligible) {
      return (
        <div className="p-3 rounded-xl bg-surface-container-low text-xs text-on-surface-variant flex items-center gap-2">
          <Lock className="w-4 h-4 text-outline shrink-0" aria-hidden="true" />
          <span>Hoàn thành bài tiên quyết (75% hoặc qua Định vị đầu vào) để mở khóa chủ đề này.</span>
        </div>
      )
    }
    if (node.needs_review) {
      return (
        <button
          type="button"
          onClick={() => onStartReview(node.slug)}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-tertiary hover:bg-tertiary-dim text-on-tertiary text-xs font-bold cursor-pointer"
        >
          <History className="w-4 h-4" aria-hidden="true" />
          <span>Ôn tập củng cố ngay</span>
        </button>
      )
    }
    if (!node.playbook_completed && node.depth_level_norm < 0.25) {
      return (
        <button
          type="button"
          onClick={() => onOpenPlaybook(node)}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-primary hover:bg-primary-dim text-on-primary text-xs font-bold cursor-pointer"
        >
          <BookOpen className="w-4 h-4" aria-hidden="true" />
          <span>Bước 1: Đọc Playbook &amp; Sơ đồ</span>
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      )
    }
    if (node.depth_level_norm < 0.75 || (node.has_code_challenge && node.depth_level_norm < 1.0 && (node.highest_verified_tier ?? 0) < 5)) {
      return (
        <button
          type="button"
          onClick={() => onStartDepthProbe(node.slug)}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-primary hover:bg-primary-dim text-on-primary text-xs font-bold cursor-pointer"
        >
          <ShieldCheck className="w-4 h-4" aria-hidden="true" />
          <span>Bước 2: Kiểm tra Đào sâu 5 tầng</span>
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      )
    }
    if (
      node.has_code_challenge &&
      node.depth_level_norm < 1.0 &&
      node.depth_level_norm >= 0.75 &&
      (node.highest_verified_tier ?? 0) >= 5
    ) {
      return (
        <button
          type="button"
          onClick={() => onStartCodeSandbox(node.slug)}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-primary hover:bg-primary-dim text-on-primary text-xs font-bold cursor-pointer"
        >
          <Code2 className="w-4 h-4" aria-hidden="true" />
          <span>Bước 3: Vào Engineering Lab (đạt 100%)</span>
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      )
    }
    return (
      <button
        type="button"
        onClick={() => onOpenPlaybook(node)}
        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface text-xs font-bold cursor-pointer"
      >
        <BookOpen className="w-4 h-4 text-primary" aria-hidden="true" />
        <span>Xem lại Bài giảng Lý thuyết</span>
      </button>
    )
  }

  return (
    <div
      data-testid="roadmap-dag-canvas"
      className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
    >
      {/* Interactive SVG DAG Flowchart */}
      <div className="lg:col-span-8 pl-bento-card overflow-x-auto p-3">
        <div
          className="relative mx-auto"
          style={{ width: layout.canvasW, height: layout.canvasH }}
        >
          <svg
            width={layout.canvasW}
            height={layout.canvasH}
            className="absolute inset-0 pointer-events-none"
            aria-hidden="true"
          >
            <defs>
              <marker id="dag-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--color-outline-variant)" />
              </marker>
              <marker id="dag-arrow-active" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--color-primary)" />
              </marker>
            </defs>
            {layout.edges.map((e) => {
              const midY = (e.y1 + e.y2) / 2
              const d = `M ${e.x1} ${e.y1} C ${e.x1} ${midY}, ${e.x2} ${midY}, ${e.x2} ${e.y2 - 2}`
              return (
                <path
                  key={`${e.from}-${e.to}`}
                  d={d}
                  fill="none"
                  stroke={e.active ? 'var(--color-primary)' : 'var(--color-outline-variant)'}
                  strokeWidth={e.active ? 2 : 1.5}
                  strokeDasharray={e.active ? undefined : '4 4'}
                  markerEnd={e.active ? 'url(#dag-arrow-active)' : 'url(#dag-arrow)'}
                />
              )
            })}
          </svg>

          {Array.from(layout.pos.values()).map(({ x, y, node }) => {
            const isSelected = node.slug === selectedSlug
            const isRec = node.slug === recommendedSlug
            const planOrder = plannedOrderMap?.[node.slug]
            const inGoal = !goalSet || goalSet.has(node.slug)
            const pct = Math.round(node.depth_level_norm * 100)
            return (
              <button
                key={node.slug}
                type="button"
                onClick={() => setSelectedSlug(node.slug)}
                style={{ left: x, top: y, width: NODE_W, height: NODE_H }}
                className={`absolute rounded-2xl px-3 py-2 text-left transition-colors duration-150 cursor-pointer flex flex-col justify-between shadow-2xs ${
                  isRec
                    ? `bg-surface-bright text-on-surface border-2 border-l-4 border-l-primary ${
                        isSelected ? 'border-brand ring-2 ring-brand/20' : 'border-brand'
                      }`
                    : isSelected
                      ? 'bg-surface-bright border-2 border-brand'
                      : node.depth_level_norm >= 0.75
                        ? 'bg-surface-bright border border-primary/60'
                        : node.needs_review
                          ? 'bg-surface-bright border border-tertiary/70 border-l-4 border-l-tertiary'
                          : node.is_eligible
                            ? 'bg-surface-bright border border-surface-container-high hover:border-brand'
                            : 'bg-surface-container-low border border-surface-container-high'
                } ${!inGoal && !isRec ? 'opacity-50' : ''}`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`text-[10px] font-mono font-semibold ${
                      isRec ? 'text-ai-ink' : 'text-outline'
                    }`}
                  >
                    T{node.tier}{' '}
                    {isRec
                      ? '· Plumi đề xuất'
                      : !isGoalLocked && planOrder && planOrder > 1
                        ? `· Kế hoạch #${planOrder}`
                        : ''}
                  </span>
                  {node.depth_level_norm >= 0.75 ? (
                    <CheckCircle2
                      className={`w-3.5 h-3.5 shrink-0 ${isRec ? 'text-ai-ink' : 'text-primary'}`}
                      aria-hidden="true"
                    />
                  ) : !node.is_eligible ? (
                    <Lock className="w-3 h-3 text-outline shrink-0" aria-hidden="true" />
                  ) : (
                    <span className={`text-[10px] font-mono font-semibold tabular-nums ${isRec ? 'text-on-ai-container' : 'text-on-surface-variant'}`}>
                      {pct}%
                    </span>
                  )}
                </div>
                <p className={`text-xs font-semibold line-clamp-2 leading-tight ${isRec ? 'text-on-ai-container' : 'text-on-surface'}`}>
                  {node.title}
                </p>
              </button>
            )
          })}
        </div>
      </div>

      {/* Right Node Inspector Panel */}
      <aside className="lg:col-span-4 pl-bento-card p-5 space-y-4 lg:sticky lg:top-20">
        {selectedNode ? (
          <>
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <div className="flex items-center gap-1.5">
                  <DepthBadge depthNorm={selectedNode.depth_level_norm} isEligible={selectedNode.is_eligible} />
                  {selectedNode.slug === recommendedSlug && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 pl-ai-pill text-[10px] font-semibold">
                      <Compass className="w-3 h-3" aria-hidden="true" />
                      Plumi đề xuất
                    </span>
                  )}
                </div>
                <h3 className="font-headline font-bold text-base text-on-surface leading-snug">
                  {selectedNode.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSlug(null)}
                aria-label="Đóng chi tiết"
                className="p-1 rounded-lg text-outline hover:bg-surface-container-low cursor-pointer lg:hidden"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-surface-container-low space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-on-surface-variant">Mức hiểu / Hiệu dụng</span>
                <span className="font-mono font-bold text-primary">
                  {Math.round(selectedNode.depth_level_norm * 100)}% /{' '}
                  {Math.round(
                    (selectedNode.effective_mastery ??
                      selectedNode.depth_level_norm * selectedNode.retention_ebbinghaus) * 100,
                  )}
                  %
                </span>
              </div>
              <RetentionMeter
                retention={selectedNode.retention_ebbinghaus}
                needsReview={selectedNode.needs_review}
                active={selectedNode.depth_level_norm >= 0.5}
                nextReviewDueAt={selectedNode.next_review_due_at}
                showSchedule
              />
            </div>

            <div className="space-y-2">
              {renderPrimaryCta(selectedNode)}
              {selectedNode.is_eligible && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenPlaybook(selectedNode)}
                    className="flex-1 py-2 px-3 rounded-xl bg-surface-container-low hover:bg-surface-container text-xs font-semibold text-on-surface cursor-pointer"
                  >
                    Playbook
                  </button>
                  <button
                    type="button"
                    disabled={!selectedNode.playbook_completed && selectedNode.depth_level_norm < 0.25}
                    onClick={() => onStartDepthProbe(selectedNode.slug)}
                    className="flex-1 py-2 px-3 rounded-xl bg-surface-container-low hover:bg-surface-container text-xs font-semibold text-on-surface disabled:opacity-45 cursor-pointer"
                  >
                    5 tầng
                  </button>
                  {selectedNode.has_code_challenge && (
                    <button
                      type="button"
                      disabled={
                        selectedNode.depth_level_norm < 0.75 ||
                        (selectedNode.highest_verified_tier ?? 0) < 5
                      }
                      onClick={() => onStartCodeSandbox(selectedNode.slug)}
                      className="flex-1 py-2 px-3 rounded-xl bg-surface-container-low hover:bg-surface-container text-xs font-semibold text-on-surface disabled:opacity-45 cursor-pointer"
                    >
                      Lab
                    </button>
                  )}
                </div>
              )}
            </div>
          </>
        ) : (
          <p className="text-xs text-on-surface-variant text-center py-6">
            Chọn một nút trên đồ thị DAG để xem tiến độ và bắt đầu học.
          </p>
        )}
      </aside>
    </div>
  )
}
