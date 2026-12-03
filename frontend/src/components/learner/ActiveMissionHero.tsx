import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, Check, Compass, Lock, Star, Target } from 'lucide-react'
import { apiGetDomainRoadmap, apiGetV2Recommendation } from '../../api'
import type {
  DomainListItem,
  DomainRoadmapNode,
  SeGoalBlueprint,
  UserLearningPathResponse,
  V2RecommendationResponse,
} from '../../types'

interface ActiveMissionHeroProps {
  domains: DomainListItem[]
  totalLearned: number
  totalNodes: number
  needsReview: number
  activePath?: UserLearningPathResponse | null
  activeBlueprint?: SeGoalBlueprint | null
  discoveryCompleted?: boolean
  onSelectDomainRoadmap: (domainSlug: string) => void
  onStartDiscovery?: () => void
  onToggleGoals?: () => void
  onOpenGoalChange?: () => void
  goalsOpen?: boolean
  goalCount?: number
}

export function ActiveMissionHero({
  domains,
  totalLearned,
  totalNodes,
  needsReview,
  activePath = null,
  activeBlueprint = null,
  discoveryCompleted = false,
  onSelectDomainRoadmap,
  onStartDiscovery,
  onToggleGoals,
  onOpenGoalChange,
  goalsOpen = false,
  goalCount = 0,
}: ActiveMissionHeroProps) {
  const primaryDomain = useMemo(() => {
    if (domains.length === 0) return null
    if (activePath?.domain_slug) {
      const committed = domains.find((d) => d.slug === activePath.domain_slug)
      if (committed) return committed
    }
    return (
      domains.find((d) => d.user_summary.needs_review_count > 0) ??
      domains.find(
        (d) =>
          d.user_summary.surface_count +
            d.user_summary.applied_count +
            d.user_summary.deep_count +
            d.user_summary.mastery_count >
          0,
      ) ??
      domains[0]
    )
  }, [domains, activePath?.domain_slug])

  const [rec, setRec] = useState<V2RecommendationResponse | null>(null)
  const [nodes, setNodes] = useState<DomainRoadmapNode[]>([])

  useEffect(() => {
    if (!primaryDomain) return
    let active = true
    Promise.all([
      apiGetV2Recommendation(primaryDomain.slug).catch(() => null),
      apiGetDomainRoadmap(primaryDomain.slug).catch(() => null),
    ]).then(([recRes, roadRes]) => {
      if (!active) return
      if (recRes) setRec(recRes)
      if (roadRes?.nodes) setNodes(roadRes.nodes)
    })
    return () => {
      active = false
    }
  }, [primaryDomain])

  const trailNodes = useMemo(() => {
    if (nodes.length === 0) return []
    const recSlug = rec?.recommended_action?.concept_slug
    const recIdx = recSlug ? nodes.findIndex((n) => n.slug === recSlug) : -1
    if (recIdx <= 1) return nodes.slice(0, 4)
    const start = Math.max(0, Math.min(recIdx - 2, nodes.length - 4))
    return nodes.slice(start, start + 4)
  }, [nodes, rec])

  const pctOverall = totalNodes > 0 ? Math.round((totalLearned / totalNodes) * 100) : 0
  const ringRadius = 35
  const ringCirc = 2 * Math.PI * ringRadius
  const ringRatio = needsReview > 0 ? Math.max(0.2, 1 - needsReview / Math.max(4, totalLearned || 4)) : Math.max(0.08, pctOverall / 100)
  const ringOffset = ringCirc * (1 - Math.min(1, ringRatio))

  const recAction = rec?.recommended_action
  const reviewDomain = domains.find((d) => d.user_summary.needs_review_count > 0)

  return (
    <section
      data-testid="active-mission-hero"
      className="bg-surface-bright border-2 border-outline-variant rounded-2xl p-5 sm:p-7 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center"
    >
      {/* Left: Active Path Trail + Tactile Primary Action */}
      <div className="lg:col-span-8 space-y-4 min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary-container text-on-primary-container text-xs font-bold">
            <Compass className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
            <span>
              {recAction
                ? `GNN-PPO đề xuất · ${primaryDomain?.title ?? ''}`
                : `Lộ trình Kỹ sư Phần mềm · ${domains.length} cụm`}
            </span>
          </span>
          {recAction && (
            <span className="px-2.5 py-0.5 rounded-full bg-secondary-container text-on-secondary-container text-[11px] font-mono font-bold">
              Tầng {recAction.tier} · {recAction.learning_mode}
            </span>
          )}
          {activePath && (
            <span
              data-testid="active-goal-badge"
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold"
            >
              <Target className="w-3 h-3" aria-hidden="true" />
              <span>
                Mục tiêu: {activeBlueprint?.title ?? primaryDomain?.title ?? activePath.domain_slug} ({activePath.progress_pct}%)
              </span>
            </span>
          )}
        </div>

        <div className="space-y-1.5">
          <h1 className="font-headline text-2xl sm:text-[28px] font-bold tracking-tight text-on-surface leading-tight">
            {recAction?.title ?? 'Hồ sơ Năng lực & Lộ trình Kỹ sư Phần mềm'}
          </h1>
          <p className="text-sm text-on-surface-variant leading-relaxed max-w-2xl">
            {recAction?.reason_vi ??
              'Các khái niệm nền tảng tự động liên thông qua đồ thị 33 nút khi bạn chuyển đổi giữa 5 chuyên ngành.'}
          </p>
        </div>

        {/* Connected 4-Node Learning Path Trail */}
        {trailNodes.length > 0 && (
          <div className="flex flex-wrap items-center gap-y-2 pt-1">
            {trailNodes.map((n, idx) => {
              const isRec = n.slug === recAction?.concept_slug
              const isDone = n.depth_level_norm >= 0.75
              const isLocked = !n.is_eligible
              return (
                <div key={n.slug} className="inline-flex items-center">
                  <button
                    type="button"
                    onClick={() => primaryDomain && onSelectDomainRoadmap(primaryDomain.slug)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border-2 text-xs font-semibold transition-colors cursor-pointer ${
                      isRec
                        ? 'border-primary bg-primary-container text-on-primary-container ring-3 ring-primary/15'
                        : isDone
                          ? 'border-secondary-fixed-dim bg-secondary-container text-on-secondary-container'
                          : isLocked
                            ? 'border-outline-variant bg-surface-container-low text-outline opacity-75'
                            : 'border-outline-variant bg-surface-bright text-on-surface'
                    }`}
                  >
                    {isRec ? (
                      <Star className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
                    ) : isDone ? (
                      <Check className="w-3.5 h-3.5 text-secondary shrink-0" aria-hidden="true" />
                    ) : isLocked ? (
                      <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                    ) : null}
                    <span className="max-w-[140px] truncate">{n.title}</span>
                  </button>
                  {idx < trailNodes.length - 1 && (
                    <span
                      aria-hidden="true"
                      className={`w-5 h-[3px] mx-0.5 rounded-full ${
                        isDone ? 'bg-secondary-fixed-dim' : 'bg-surface-container'
                      }`}
                    />
                  )}
                </div>
              )
            })}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          {primaryDomain && (
            <button
              type="button"
              onClick={() => onSelectDomainRoadmap(primaryDomain.slug)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl pl-btn-tactile text-sm font-bold cursor-pointer"
            >
              <span>Tiếp tục chặng học</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
          {onStartDiscovery && !discoveryCompleted && (
            <button
              type="button"
              onClick={onStartDiscovery}
              data-testid="hub-start-discovery-btn"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl pl-btn-tactile-ghost text-xs sm:text-sm font-semibold cursor-pointer"
            >
              <Compass className="w-4 h-4 text-primary" aria-hidden="true" />
              <span>Chẩn đoán Lộ trình</span>
            </button>
          )}
          {activePath && onOpenGoalChange ? (
            <button
              type="button"
              onClick={onOpenGoalChange}
              data-testid="change-active-goal-btn"
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border-2 bg-surface-container-low border-outline-variant text-on-surface hover:border-primary/60 text-xs sm:text-sm font-semibold cursor-pointer transition-colors"
            >
              <Target className="w-4 h-4 text-primary" aria-hidden="true" />
              <span>Đổi mục tiêu</span>
            </button>
          ) : (
            onToggleGoals &&
            goalCount > 0 && (
              <button
                type="button"
                onClick={onToggleGoals}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border-2 text-xs sm:text-sm font-semibold cursor-pointer transition-colors ${
                  goalsOpen
                    ? 'bg-primary-container border-primary text-on-primary-container'
                    : 'bg-surface-container-low border-outline-variant text-on-surface hover:border-primary/60'
                }`}
              >
                <Target className="w-4 h-4 text-primary" aria-hidden="true" />
                <span>{goalsOpen ? 'Đóng chọn Mục tiêu' : `Mục tiêu (${goalCount})`}</span>
              </button>
            )
          )}
        </div>
      </div>

      {/* Right: Obsidian Navy Ebbinghaus Memory Ring Card */}
      <div className="lg:col-span-4 rounded-2xl bg-gradient-to-br from-obsidian to-obsidian-surface text-obsidian-ink p-5 border border-obsidian-border flex items-center gap-4">
        <svg viewBox="0 0 86 86" className="w-20 h-20 shrink-0" aria-hidden="true">
          <circle cx="43" cy="43" r={ringRadius} fill="none" stroke="#334155" strokeWidth="8" />
          <circle
            cx="43"
            cy="43"
            r={ringRadius}
            fill="none"
            stroke={needsReview > 0 ? '#F59E0B' : '#10B981'}
            strokeWidth="8"
            strokeDasharray={ringCirc}
            strokeDashoffset={ringOffset}
            strokeLinecap="round"
            transform="rotate(-90 43 43)"
          />
          <text
            x="43"
            y="47"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="15"
            fontWeight="700"
            fontFamily="JetBrains Mono"
          >
            {pctOverall}%
          </text>
        </svg>

        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="text-[11px] font-mono text-obsidian-muted">
            {needsReview > 0 ? 'Ebbinghaus R(t)' : 'Tiến độ SE Graph'}
          </div>
          <div className="text-sm sm:text-base font-bold leading-snug">
            {needsReview > 0
              ? `${needsReview} bài cần ôn tập`
              : `${totalLearned}/${totalNodes} khái niệm đã mở`}
          </div>
          <p className="text-xs text-obsidian-muted leading-snug">
            {needsReview > 0
              ? 'Ôn nhanh ~3 phút để khôi phục độ bền trí nhớ.'
              : 'Kiến thức đã học đang ở trạng thái ghi nhớ tốt.'}
          </p>
          {reviewDomain ? (
            <button
              type="button"
              onClick={() => onSelectDomainRoadmap(reviewDomain.slug)}
              className="mt-1 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl pl-btn-tactile-amber text-xs font-bold cursor-pointer"
            >
              <span>Ôn nhanh ngay</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          ) : (
            primaryDomain && (
              <button
                type="button"
                onClick={() => onSelectDomainRoadmap(primaryDomain.slug)}
                className="mt-1 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl pl-btn-tactile-emerald text-xs font-bold cursor-pointer"
              >
                <span>Khám phá đồ thị</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )
          )}
        </div>
      </div>
    </section>
  )
}
