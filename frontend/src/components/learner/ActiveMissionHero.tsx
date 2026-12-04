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

const WEEK_DAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']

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
  const ringRadius = 42
  const ringCirc = 2 * Math.PI * ringRadius
  const ringRatio =
    needsReview > 0
      ? Math.max(0.2, 1 - needsReview / Math.max(4, totalLearned || 4))
      : Math.max(0.12, pctOverall / 100)
  const ringOffset = ringCirc * (1 - Math.min(1, ringRatio))
  const filledDayCount = Math.max(1, Math.min(7, Math.round(ringRatio * 7)))

  const recAction = rec?.recommended_action
  const reviewDomain = domains.find((d) => d.user_summary.needs_review_count > 0)

  return (
    <section
      data-testid="active-mission-hero"
      className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch"
    >
      {/* Left: Atmospheric Spring-Water -> Fresh-Mint Gradient Mission Banner */}
      <div className="lg:col-span-8 pl-learn-hero-banner rounded-[26px] p-6 sm:p-8 relative overflow-hidden shadow-[0_16px_36px_-18px_rgba(13,122,224,0.32)] flex flex-col justify-between gap-5">
        {/* Delicate Translucent Glass-Droplet & Botanical Sprout SVG Sculpture */}
        <svg
          viewBox="0 0 180 180"
          className="hidden xl:block pointer-events-none absolute right-5 top-1/2 -translate-y-1/2 w-40 h-40 opacity-90"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="glassPane" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.65" />
              <stop offset="100%" stopColor="#E4F7EB" stopOpacity="0.22" />
            </linearGradient>
            <linearGradient id="waterDrop" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#60BFFF" />
              <stop offset="100%" stopColor="#0D7AE0" />
            </linearGradient>
          </defs>
          <rect x="28" y="34" width="84" height="108" rx="20" fill="url(#glassPane)" stroke="rgba(255,255,255,0.75)" strokeWidth="1.5" />
          <path d="M84 42 C84 42 52 84 52 106 C52 124 66 138 84 138 C102 138 116 124 116 106 C116 84 84 42 84 42 Z" fill="url(#waterDrop)" opacity="0.88" />
          <ellipse cx="75" cy="96" rx="5" ry="12" fill="#FFFFFF" opacity="0.45" transform="rotate(-18 75 96)" />
          <path d="M112 134 C112 96 122 68 142 50" stroke="#1FA356" strokeWidth="2.8" fill="none" strokeLinecap="round" />
          <path d="M124 88 C144 82 158 68 160 52 C140 50 126 62 124 88 Z" fill="#1FA356" />
          <path d="M118 106 C98 100 88 86 90 72 C108 72 118 84 118 106 Z" fill="#38C962" />
          <circle cx="152" cy="112" r="5" fill="#0D7AE0" opacity="0.6" />
          <circle cx="40" cy="48" r="4" fill="#1FA356" opacity="0.55" />
        </svg>

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/85 backdrop-blur-sm text-[#09457E] text-xs font-semibold shadow-2xs">
              <Compass className="w-3.5 h-3.5 text-[#0D7AE0]" aria-hidden="true" />
              <span>
                {recAction
                  ? `GNN-PPO đề xuất · ${primaryDomain?.title ?? ''}`
                  : `Lộ trình Kỹ sư Phần mềm · ${domains.length} cụm`}
              </span>
            </span>
            {recAction && (
              <span className="px-3 py-1 rounded-full bg-white/70 text-[#082433] text-[11px] font-mono font-medium">
                Tầng {recAction.tier} · {recAction.learning_mode}
              </span>
            )}
          </div>

          {activePath && (
            <span
              data-testid="active-goal-badge"
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/90 text-[#0F562C] text-[11px] font-semibold shadow-2xs"
            >
              <Target className="w-3 h-3 text-[#1FA356]" aria-hidden="true" />
              <span>
                Mục tiêu: {activeBlueprint?.title ?? primaryDomain?.title ?? activePath.domain_slug} ({activePath.progress_pct}%)
              </span>
            </span>
          )}
        </div>

        <div className="relative z-10 space-y-2 xl:pr-40">
          <h1 className="text-2xl sm:text-[30px] font-bold tracking-tight text-[#082433] leading-tight">
            {recAction?.title ?? 'Hồ sơ Năng lực & Lộ trình Kỹ sư Phần mềm'}
          </h1>
          <p className="text-sm text-[#1E4254] leading-relaxed max-w-2xl">
            {recAction?.reason_vi ??
              'Các khái niệm nền tảng tự động liên thông qua đồ thị 33 nút khi bạn chuyển đổi giữa 5 chuyên ngành.'}
          </p>
        </div>

        {/* Connected 4-Node Learning Path Trail */}
        {trailNodes.length > 0 && (
          <div className="relative z-10 flex flex-wrap items-center gap-y-2 xl:pr-32">
            {trailNodes.map((n, idx) => {
              const isRec = n.slug === recAction?.concept_slug
              const isDone = n.depth_level_norm >= 0.75
              const isLocked = !n.is_eligible
              return (
                <div key={n.slug} className="inline-flex items-center">
                  <button
                    type="button"
                    onClick={() => primaryDomain && onSelectDomainRoadmap(primaryDomain.slug)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer shadow-2xs ${
                      isRec
                        ? 'bg-[#0D7AE0] text-white font-semibold'
                        : isDone
                          ? 'bg-white/95 text-[#0F562C] font-semibold'
                          : isLocked
                            ? 'bg-white/50 text-[#49697A] opacity-80'
                            : 'bg-white/85 text-[#082433] hover:bg-white'
                    }`}
                  >
                    {isRec ? (
                      <Star className="w-3.5 h-3.5 text-white shrink-0" aria-hidden="true" />
                    ) : isDone ? (
                      <Check className="w-3.5 h-3.5 text-[#1FA356] shrink-0" aria-hidden="true" />
                    ) : isLocked ? (
                      <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                    ) : null}
                    <span className="max-w-[140px] truncate">{n.title}</span>
                  </button>
                  {idx < trailNodes.length - 1 && (
                    <span
                      aria-hidden="true"
                      className={`w-4 h-[2px] mx-0.5 ${
                        isDone ? 'bg-[#1FA356]/70' : 'bg-white/60'
                      }`}
                    />
                  )}
                </div>
              )
            })}
          </div>
        )}

        <div className="relative z-10 flex flex-wrap items-center gap-2.5">
          {primaryDomain && (
            <button
              type="button"
              onClick={() => onSelectDomainRoadmap(primaryDomain.slug)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#0D7AE0] hover:bg-[#0A5EB0] text-white text-sm font-semibold shadow-[0_8px_18px_-8px_rgba(13,122,224,0.65)] transition-colors cursor-pointer"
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
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white/85 hover:bg-white text-[#082433] text-xs sm:text-sm font-semibold shadow-2xs transition-colors cursor-pointer"
            >
              <Compass className="w-4 h-4 text-[#0D7AE0]" aria-hidden="true" />
              <span>Chẩn đoán Lộ trình</span>
            </button>
          )}
          {activePath && onOpenGoalChange ? (
            <button
              type="button"
              onClick={onOpenGoalChange}
              data-testid="change-active-goal-btn"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white/80 hover:bg-white text-[#082433] text-xs sm:text-sm font-medium shadow-2xs transition-colors cursor-pointer"
            >
              <Target className="w-4 h-4 text-[#1FA356]" aria-hidden="true" />
              <span>Đổi mục tiêu</span>
            </button>
          ) : (
            onToggleGoals &&
            goalCount > 0 && (
              <button
                type="button"
                onClick={onToggleGoals}
                className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-xs sm:text-sm font-medium shadow-2xs transition-colors cursor-pointer ${
                  goalsOpen
                    ? 'bg-[#1FA356] text-white'
                    : 'bg-white/80 hover:bg-white text-[#082433]'
                }`}
              >
                <Target className="w-4 h-4" aria-hidden="true" />
                <span>{goalsOpen ? 'Đóng chọn Mục tiêu' : `Mục tiêu (${goalCount})`}</span>
              </button>
            )
          )}
        </div>
      </div>

      {/* Right: Crisp Pure-White Companion Card with Slender Ebbinghaus Memory Ring */}
      <div className="lg:col-span-4 pl-surface-card p-6 flex flex-col justify-between gap-4">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-on-surface">
            {needsReview > 0 ? 'Trí nhớ Ebbinghaus' : 'Tiến độ Đồ thị SE'}
          </span>
          <span className="font-mono text-[11px] font-semibold text-[#0D7AE0]">
            {totalLearned}/{totalNodes} nút
          </span>
        </div>

        <div className="flex items-center justify-center py-1">
          <svg viewBox="0 0 104 104" className="w-28 h-28" aria-hidden="true">
            <defs>
              <linearGradient id="learnRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor={needsReview > 0 ? '#E07A2F' : '#0D7AE0'} />
                <stop offset="100%" stopColor={needsReview > 0 ? '#F59E0B' : '#1FA356'} />
              </linearGradient>
            </defs>
            <circle cx="52" cy="52" r={ringRadius} fill="none" stroke="#E4F0FB" strokeWidth="7" />
            <circle
              cx="52"
              cy="52"
              r={ringRadius}
              fill="none"
              stroke="url(#learnRingGrad)"
              strokeWidth="7"
              strokeDasharray={ringCirc}
              strokeDashoffset={ringOffset}
              strokeLinecap="round"
              transform="rotate(-90 52 52)"
            />
            <text
              x="52"
              y="50"
              textAnchor="middle"
              fill="#0C2218"
              fontSize="20"
              fontWeight="700"
              fontFamily="JetBrains Mono"
            >
              {pctOverall}%
            </text>
            <text
              x="52"
              y="66"
              textAnchor="middle"
              fill="#567063"
              fontSize="9.5"
              fontWeight="500"
            >
              Độ bền trí nhớ
            </text>
          </svg>
        </div>

        <div className="grid grid-cols-7 gap-1.5" aria-hidden="true">
          {WEEK_DAYS.map((day, idx) => {
            const lit = idx < filledDayCount
            return (
              <div key={day} className="flex flex-col items-center gap-1">
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-bold ${
                    lit
                      ? idx >= 4
                        ? 'bg-[#1FA356] text-white'
                        : 'bg-[#0D7AE0] text-white'
                      : 'bg-[#E4F0FB] text-[#567063]'
                  }`}
                >
                  {lit && <Check className="w-3 h-3" strokeWidth={2.5} aria-hidden="true" />}
                </span>
                <span className="text-[10px] font-mono text-outline">{day}</span>
              </div>
            )
          })}
        </div>

        <div className="space-y-2.5 pt-2 border-t border-outline-variant/60">
          <div className="text-xs font-medium text-on-surface-variant leading-snug">
            {needsReview > 0
              ? `${needsReview} bài sắp chạm ngưỡng quên — ôn nhanh ~3 phút để củng cố.`
              : 'Kiến thức đã học đang ở trạng thái ghi nhớ ổn định.'}
          </div>
          {reviewDomain ? (
            <button
              type="button"
              onClick={() => onSelectDomainRoadmap(reviewDomain.slug)}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-[#FEF4E4] hover:bg-[#FDE6C4] text-[#9A4706] text-xs font-semibold transition-colors cursor-pointer"
            >
              <span>Ôn nhanh ngay</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          ) : (
            primaryDomain && (
              <button
                type="button"
                onClick={() => onSelectDomainRoadmap(primaryDomain.slug)}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-[#1FA356] hover:bg-[#168043] text-white text-xs font-semibold transition-colors cursor-pointer"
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
