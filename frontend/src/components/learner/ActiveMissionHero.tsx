import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, Brain, Compass, History, Target } from 'lucide-react'
import { apiGetV2Recommendation } from '../../api'
import type {
  DomainListItem,
  DueReviewItem,
  SeGoalBlueprint,
  UserLearningPathResponse,
  V2RecommendationResponse,
} from '../../types'

const MODE_META: Record<string, { label: string; ctaPrefix: string }> = {
  Learn_New: { label: 'Học Lý thuyết', ctaPrefix: 'Học bài' },
  Deep_Probe: { label: 'Kiểm tra 5 tầng', ctaPrefix: 'Kiểm tra 5 tầng' },
  Code_Practice: { label: 'Thực hành Engineering Lab', ctaPrefix: 'Mở Engineering Lab' },
  Spaced_Review: { label: 'Ôn tập Củng cố', ctaPrefix: 'Ôn tập ngay' },
}

interface ActiveMissionHeroProps {
  domains: DomainListItem[]
  totalProficient: number
  totalNodes: number
  needsReview: number
  avgRetention?: number | null
  dueReviewItems?: DueReviewItem[]
  activePath?: UserLearningPathResponse | null
  activeBlueprint?: SeGoalBlueprint | null
  discoveryCompleted?: boolean
  onSelectDomainRoadmap: (domainSlug: string) => void
  onStartPlacement?: (domainSlug: string) => void
  onStartDiscovery?: () => void
  onStartReview?: (domainSlug: string, conceptSlug: string) => void
  onNavigateNextStep?: (domainSlug: string, conceptSlug: string, learningMode: string) => void
  onToggleGoals?: () => void
  onOpenGoalChange?: () => void
  goalsOpen?: boolean
  goalCount?: number
}

export function ActiveMissionHero({
  domains,
  totalProficient,
  totalNodes,
  needsReview,
  avgRetention = null,
  dueReviewItems = [],
  activePath = null,
  activeBlueprint = null,
  discoveryCompleted = false,
  onSelectDomainRoadmap,
  onStartPlacement,
  onStartDiscovery,
  onStartReview,
  onNavigateNextStep,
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

  useEffect(() => {
    if (!primaryDomain) return
    let active = true
    apiGetV2Recommendation(primaryDomain.slug)
      .then((recRes) => {
        if (active && recRes) setRec(recRes)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [primaryDomain])

  const hasRetentionData = avgRetention !== null && avgRetention !== undefined
  const retentionPct = hasRetentionData ? Math.round(avgRetention * 100) : null
  const ringRadius = 42
  const ringCirc = 2 * Math.PI * ringRadius
  const ringRatio = hasRetentionData ? Math.max(0.08, Math.min(1, avgRetention)) : 0
  const ringOffset = ringCirc * (1 - ringRatio)

  const recAction = rec?.recommended_action
  const modeInfo = recAction
    ? MODE_META[recAction.learning_mode] ?? MODE_META.Learn_New
    : null
  const primarySummary = primaryDomain?.user_summary
  const primaryLearnedCount = primarySummary
    ? primarySummary.surface_count +
      primarySummary.applied_count +
      primarySummary.deep_count +
      primarySummary.mastery_count
    : 0
  const canStartPlacement = Boolean(
    primaryDomain &&
      onStartPlacement &&
      primarySummary &&
      !primarySummary.placement_completed &&
      primaryLearnedCount === 0,
  )

  function handlePrimaryStep() {
    if (!primaryDomain) return
    if (recAction && onNavigateNextStep) {
      onNavigateNextStep(primaryDomain.slug, recAction.concept_slug, recAction.learning_mode)
      return
    }
    onSelectDomainRoadmap(primaryDomain.slug)
  }

  return (
    <section
      data-testid="active-mission-hero"
      className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch"
    >
      {/* Left: Graphite-Pine Spotlight Mission Banner */}
      <div className="lg:col-span-8 pl-learn-hero-banner rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-5">
        {/* Layer 1: Goal Context + Single Goal Management Trigger */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {activePath ? (
            <span
              data-testid="active-goal-badge"
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-soft/70 border border-brand-border text-on-brand-muted text-xs font-medium"
            >
              <Target className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
              <span>
                Mục tiêu: {activeBlueprint?.title ?? primaryDomain?.title ?? activePath.domain_slug} ·{' '}
                <strong className="font-mono text-on-brand">
                  {activePath.goal_nodes_mastered}/{activePath.goal_nodes_total} ({activePath.progress_pct}%)
                </strong>
              </span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-soft/70 border border-brand-border text-on-brand-muted text-xs font-medium">
              <Compass className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
              <span>Lộ trình Kỹ sư Phần mềm · {domains.length} chuyên ngành</span>
            </span>
          )}

          {activePath && onOpenGoalChange ? (
            <button
              type="button"
              onClick={onOpenGoalChange}
              data-testid="change-active-goal-btn"
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-brand-soft/60 hover:bg-brand-soft border border-brand-border text-on-brand text-xs font-medium transition-colors cursor-pointer"
            >
              <Target className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
              <span>Đổi mục tiêu</span>
            </button>
          ) : (
            onToggleGoals &&
            goalCount > 0 && (
              <button
                type="button"
                onClick={onToggleGoals}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                  goalsOpen
                    ? 'bg-accent border-accent text-on-accent font-semibold'
                    : 'bg-brand-soft/60 hover:bg-brand-soft border-brand-border text-on-brand'
                }`}
              >
                <Target className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{goalsOpen ? 'Đóng chọn Mục tiêu' : `Chọn Mục tiêu (${goalCount})`}</span>
              </button>
            )
          )}
        </div>

        {/* Layer 2: Next Concrete Learning Task */}
        <div className="space-y-2">
          {recAction && modeInfo && (
            <p className="flex items-center gap-2 text-xs font-medium text-accent">
              <span className="w-1.5 h-1.5 rounded-full bg-accent shrink-0" aria-hidden="true" />
              <span>Bước đề xuất: {modeInfo.label}</span>
              {primaryDomain && <span className="text-on-brand-muted">· {primaryDomain.title}</span>}
            </p>
          )}
          <h1 className="text-2xl sm:text-[26px] font-semibold tracking-tight text-on-brand leading-tight">
            {recAction?.title ?? 'Chọn mục tiêu để bắt đầu lộ trình thích ứng'}
          </h1>
          <p className="text-sm text-on-brand-muted leading-relaxed max-w-2xl">
            {recAction?.reason_vi ??
              `Hệ thống cá nhân hóa sẽ dẫn dắt bạn qua ${totalNodes} chủ đề cốt lõi kèm mô hình ghi nhớ Ebbinghaus.`}
          </p>
        </div>

        {/* Layer 3: At most 1 Primary CTA + 1 Secondary Roadmap Link */}
        <div className="flex flex-wrap items-center gap-3">
          {!discoveryCompleted && onStartDiscovery ? (
            <button
              type="button"
              onClick={onStartDiscovery}
              data-testid="hub-start-discovery-btn"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-accent hover:bg-accent-hover text-on-accent text-sm font-semibold transition-colors cursor-pointer"
            >
              <Compass className="w-4 h-4" aria-hidden="true" />
              <span>Bước 1: Chẩn đoán Lộ trình</span>
            </button>
          ) : canStartPlacement && primaryDomain && onStartPlacement ? (
            <button
              type="button"
              onClick={() => onStartPlacement(primaryDomain.slug)}
              data-testid="hero-start-placement-btn"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-accent hover:bg-accent-hover text-on-accent text-sm font-semibold transition-colors cursor-pointer"
            >
              <Compass className="w-4 h-4" aria-hidden="true" />
              <span>Bước 2: Định vị Đầu vào</span>
            </button>
          ) : (
            primaryDomain && (
              <button
                type="button"
                onClick={handlePrimaryStep}
                data-testid="hero-primary-next-btn"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-accent hover:bg-accent-hover text-on-accent text-sm font-semibold transition-colors cursor-pointer"
              >
                <span>{modeInfo ? modeInfo.ctaPrefix : 'Tiếp tục lộ trình'}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            )
          )}

          {primaryDomain && (
            <button
              type="button"
              onClick={() => onSelectDomainRoadmap(primaryDomain.slug)}
              data-testid="hero-open-roadmap-btn"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-brand-soft/60 hover:bg-brand-soft border border-brand-border text-on-brand text-xs sm:text-sm font-medium transition-colors cursor-pointer"
            >
              <span>Xem bản đồ lộ trình</span>
            </button>
          )}
        </div>
      </div>

      {/* Right: Real Ebbinghaus Memory Station */}
      <div className="lg:col-span-4 pl-surface-card p-6 flex flex-col justify-between gap-4">
        <div className="flex items-center justify-between text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-on-surface">
            <Brain className="w-4 h-4 text-primary" aria-hidden="true" />
            <span>Trạm Trí nhớ Ebbinghaus</span>
          </span>
          <span className="font-mono text-xs font-medium text-on-surface-variant tabular-nums">
            {totalProficient}/{totalNodes} vững
          </span>
        </div>

        <div className="flex items-center gap-4 py-1">
          <svg viewBox="0 0 104 104" className="w-24 h-24 shrink-0" aria-hidden="true">
            <circle cx="52" cy="52" r={ringRadius} fill="none" stroke="var(--color-surface-container)" strokeWidth="7" />
            {hasRetentionData && (
              <circle
                cx="52"
                cy="52"
                r={ringRadius}
                fill="none"
                stroke={needsReview > 0 ? 'var(--color-tertiary)' : 'var(--color-primary)'}
                strokeWidth="7"
                strokeDasharray={ringCirc}
                strokeDashoffset={ringOffset}
                strokeLinecap="round"
                transform="rotate(-90 52 52)"
              />
            )}
            <text
              x="52"
              y="50"
              textAnchor="middle"
              fill="var(--color-on-surface)"
              fontSize="19"
              fontWeight="600"
              fontFamily="JetBrains Mono"
            >
              {retentionPct !== null ? `${retentionPct}%` : '--'}
            </text>
            <text x="52" y="66" textAnchor="middle" fill="var(--color-outline)" fontSize="9" fontWeight="500">
              Độ nhớ TB
            </text>
          </svg>

          <div className="min-w-0 flex-1 space-y-1.5 text-xs">
            <p className="font-semibold text-on-surface">
              {!hasRetentionData
                ? 'Chưa có bài đo ghi nhớ'
                : needsReview > 0
                  ? `${needsReview} chủ đề đến hạn ôn tập`
                  : 'Trí nhớ đang ổn định'}
            </p>
            <p className="text-[11px] text-on-surface-variant leading-relaxed">
              {!hasRetentionData
                ? 'Hoàn thành Kiểm tra 5 tầng để kích hoạt lịch nhắc ôn theo đường cong quên.'
                : needsReview > 0
                  ? 'Độ lưu giữ dưới 60% — ôn nhanh ~3 phút để củng cố.'
                  : 'Tất cả chủ đề đã học đang giữ độ lưu giữ >= 60%.'}
            </p>
          </div>
        </div>

        {dueReviewItems.length > 0 ? (
          <div className="space-y-2 pt-2 border-t border-outline-variant/60">
            {dueReviewItems.slice(0, 2).map((item) => (
              <button
                key={item.concept_slug}
                type="button"
                onClick={() =>
                  onStartReview
                    ? onStartReview(item.domain_slug, item.concept_slug)
                    : onSelectDomainRoadmap(item.domain_slug)
                }
                className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-ai-sunlit-bg hover:bg-tertiary-container border border-ai-sunlit-border/35 text-ai-sunlit-text text-xs font-semibold transition-colors cursor-pointer"
              >
                <span className="truncate flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.title}</span>
                </span>
                <span className="font-mono text-[11px] shrink-0">
                  {Math.round(item.retention_ebbinghaus * 100)}%
                </span>
              </button>
            ))}
          </div>
        ) : (
          <div className="pt-2 border-t border-outline-variant/60 text-[11px] text-on-surface-variant font-medium">
            {needsReview > 0
              ? `Có ${needsReview} bài cần ôn trong lộ trình.`
              : 'Hệ thống sẽ tự động nhắc ngay khi có chủ đề đến hạn ôn.'}
          </div>
        )}
      </div>
    </section>
  )
}
