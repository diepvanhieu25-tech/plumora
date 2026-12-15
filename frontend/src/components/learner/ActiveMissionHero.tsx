import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, Brain, Compass, History, Target } from 'lucide-react'
import { apiGetV2Recommendation } from '../../api'
import { DomainMasteryCelebrationCard } from './DomainMasteryCelebrationCard'
import type {
  DomainListItem,
  DueReviewItem,
  SeGoalBlueprint,
  UserLearningPathResponse,
  V2RecommendationResponse,
} from '../../types'

const MODE_META: Record<string, { label: string; ctaPrefix: string }> = {
  Learn_New: { label: 'Lý thuyết', ctaPrefix: 'Học Lý thuyết' },
  Deep_Probe: { label: 'Đào sâu 5 tầng', ctaPrefix: 'Vào Đào sâu 5 tầng' },
  Code_Practice: { label: 'Thực hành Lab', ctaPrefix: 'Mở Thực hành Lab' },
  Spaced_Review: { label: 'Ôn tập', ctaPrefix: 'Ôn tập ngay' },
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
  initialRec?: V2RecommendationResponse | null
  discoveryCompleted?: boolean
  onSelectDomainRoadmap: (domainSlug: string) => void
  onStartPlacement?: (domainSlug: string) => void
  onStartDiscovery?: () => void
  onStartReview?: (domainSlug: string, conceptSlug: string) => void
  onNavigateNextStep?: (domainSlug: string, conceptSlug: string, learningMode: string) => void
  onToggleGoals?: () => void
  onOpenGoalChange?: (preferredDomainSlug?: string) => void
  onProgressMutated?: () => void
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
  initialRec = null,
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

  const [rec, setRec] = useState<V2RecommendationResponse | null>(initialRec)
  const [recLoading, setRecLoading] = useState(false)

  const isSeAdaptive =
    activePath?.path_mode === 'se_adaptive' ||
    activePath?.goal_blueprint_slug === 'fresher-se-core'

  useEffect(() => {
    if (!primaryDomain && !isSeAdaptive) return
    const targetSlug = isSeAdaptive ? 'se_adaptive' : (primaryDomain?.slug ?? 'backend')
    if (initialRec && initialRec.domain_slug === targetSlug) {
      setRec(initialRec)
      return
    }
    let active = true
    setRecLoading(true)
    apiGetV2Recommendation(targetSlug)
      .then((recRes) => {
        if (active && recRes) setRec(recRes)
      })
      .catch(() => {})
      .finally(() => {
        if (active) setRecLoading(false)
      })
    return () => {
      active = false
    }
  }, [primaryDomain, isSeAdaptive, initialRec])

  const hasRetentionData = avgRetention !== null && avgRetention !== undefined
  const retentionPct = hasRetentionData ? Math.round(avgRetention * 100) : null
  const ringRadius = 42
  const ringCirc = 2 * Math.PI * ringRadius
  const ringRatio = hasRetentionData ? Math.max(0.08, Math.min(1, avgRetention)) : 0
  const ringOffset = ringCirc * (1 - ringRatio)

  const recAction = rec?.recommended_action
  const modeInfo = recAction ? MODE_META[recAction.learning_mode] ?? MODE_META.Learn_New : null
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
    const destDomain = recAction?.target_domain_slug || primaryDomain?.slug
    if (!destDomain) return
    if (recAction && onNavigateNextStep) {
      onNavigateNextStep(destDomain, recAction.concept_slug, recAction.learning_mode)
      return
    }
    onSelectDomainRoadmap(destDomain)
  }

  const hasStartedLearning =
    primaryLearnedCount > 0 || totalProficient > 0 || (activePath?.goal_nodes_mastered ?? 0) > 0
  const heroStage: 'discovery' | 'placement' | 'active' =
    !discoveryCompleted && !hasStartedLearning && !activePath && onStartDiscovery
      ? 'discovery'
      : canStartPlacement && !hasStartedLearning && primaryDomain && onStartPlacement
        ? 'placement'
        : 'active'
  const isCompletedState = rec?.status === 'completed'

  return (
    <section
      data-testid="active-mission-hero"
      className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch"
    >
      {/* Left: Concise Goal Mission Header OR Mastery Celebration Card */}
      {isCompletedState ? (
        <div className="lg:col-span-8 flex flex-col justify-between">
          <DomainMasteryCelebrationCard
            domainTitle={activeBlueprint?.title ?? primaryDomain?.title ?? activePath?.domain_slug}
            totalNodes={activePath?.goal_nodes_total ?? totalNodes}
            masteredCount={activePath?.goal_nodes_mastered ?? totalProficient}
            avgRetentionPct={retentionPct}
            onChooseNextGoal={() => onOpenGoalChange?.()}
            onSelectNextGoalDomain={(slug) => onOpenGoalChange?.(slug)}
            onFreePractice={
              primaryDomain ? () => onSelectDomainRoadmap(primaryDomain.slug) : undefined
            }
          />
        </div>
      ) : (
        <div className="lg:col-span-8 pl-learn-hero-banner rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-5 overflow-hidden">
          {/* Layer 1: Goal Context + Single Goal Management Trigger */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            {activePath ? (
              <span
                data-testid="active-goal-badge"
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-soft/70 border border-brand-border text-on-brand-muted text-xs font-medium"
              >
                <Target className="w-3.5 h-3.5 text-accent shrink-0" aria-hidden="true" />
                <span>
                  Mục tiêu: {activeBlueprint?.title ?? primaryDomain?.title ?? activePath.domain_slug}{' '}
                  ·{' '}
                  <strong className="font-mono text-on-brand">
                    {activePath.goal_nodes_mastered}/{activePath.goal_nodes_total} (
                    {activePath.progress_pct}%)
                  </strong>
                </span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-soft/70 border border-brand-border text-on-brand-muted text-xs font-medium">
                <Compass className="w-3.5 h-3.5 text-accent shrink-0" aria-hidden="true" />
                <span>Lộ trình Kỹ sư Phần mềm · {domains.length} chuyên ngành</span>
              </span>
            )}

            {activePath && onOpenGoalChange ? (
              <button
                type="button"
                onClick={() => onOpenGoalChange()}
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

          {/* Layer 2: Concise Mission Headline (RL explanation lives cleanly inside Plumi) */}
          <div className="space-y-3">
            {heroStage === 'active' && recLoading && !rec ? (
              <div className="space-y-2 animate-pulse" data-testid="hero-rec-loading">
                <div className="h-4 w-44 rounded bg-brand-soft/60" />
                <div className="h-7 w-72 rounded bg-brand-soft/60" />
                <div className="h-4 w-80 max-w-full rounded bg-brand-soft/45" />
              </div>
            ) : (
              <div className="space-y-1.5 min-w-0" data-testid={`hero-stage-${heroStage}`}>
                {heroStage === 'discovery' ? (
                  <p className="flex items-center gap-2 text-xs font-medium text-accent">
                    <span className="w-1.5 h-1.5 rounded-full bg-accent shrink-0" aria-hidden="true" />
                    <span>Bước 1/2 · Khởi tạo lộ trình cá nhân hóa</span>
                  </p>
                ) : heroStage === 'placement' ? (
                  <p className="flex items-center gap-2 text-xs font-medium text-accent">
                    <span className="w-1.5 h-1.5 rounded-full bg-accent shrink-0" aria-hidden="true" />
                    <span>Bước 2/2 · Định vị điểm xuất phát · {primaryDomain?.title}</span>
                  </p>
                ) : (
                  recAction &&
                  modeInfo && (
                    <p className="flex items-center gap-2 text-xs font-medium text-accent">
                      <span className="w-1.5 h-1.5 rounded-full bg-accent shrink-0" aria-hidden="true" />
                      <span>Bước hiện tại · {modeInfo.label}</span>
                      {primaryDomain && (
                        <span className="text-on-brand-muted">· {primaryDomain.title}</span>
                      )}
                    </p>
                  )
                )}
                <h1 className="text-2xl sm:text-[26px] font-semibold tracking-tight text-on-brand leading-snug break-words">
                  {heroStage === 'discovery'
                    ? 'Chẩn đoán sở thích & mục tiêu nghề nghiệp'
                    : heroStage === 'placement'
                      ? 'Kiểm tra Định vị Đầu vào (tối đa 6 câu)'
                      : (recAction?.title ?? 'Chọn mục tiêu để bắt đầu lộ trình thích ứng')}
                </h1>
                <p className="text-sm text-on-brand-muted leading-relaxed max-w-2xl">
                  {heroStage === 'discovery'
                    ? 'Trả lời nhanh 4 câu hỏi (~1 phút) để chọn đúng chuyên ngành khởi đầu và thứ tự học phù hợp.'
                    : heroStage === 'placement'
                      ? 'Đo nhanh các khái niệm đã nắm vững để bỏ qua phần cơ bản và khởi tạo đúng điểm xuất phát.'
                      : 'Hoàn thành bước này để mở khóa chủ đề tiếp theo. Nhấn Plumi ở góc phải để xem lý do điều phối và kế hoạch 3 bước.'}
                </p>
              </div>
            )}
          </div>

          {/* Layer 3: Fixed Short-Verb CTAs */}
          <div className="flex flex-wrap items-center gap-3">
            {heroStage === 'discovery' && onStartDiscovery ? (
              <button
                type="button"
                onClick={onStartDiscovery}
                data-testid="hub-start-discovery-btn"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-accent hover:bg-accent-hover text-on-accent text-sm font-semibold transition-colors cursor-pointer"
              >
                <Compass className="w-4 h-4" aria-hidden="true" />
                <span>Bước 1: Chẩn đoán Lộ trình</span>
              </button>
            ) : heroStage === 'placement' && primaryDomain && onStartPlacement ? (
              <>
                <button
                  type="button"
                  onClick={() => onStartPlacement(primaryDomain.slug)}
                  data-testid="hero-start-placement-btn"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-accent hover:bg-accent-hover text-on-accent text-sm font-semibold transition-colors cursor-pointer"
                >
                  <Compass className="w-4 h-4" aria-hidden="true" />
                  <span>Bước 2: Định vị Đầu vào</span>
                </button>
                <button
                  type="button"
                  onClick={handlePrimaryStep}
                  data-testid="hero-skip-placement-start-btn"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-brand-soft/60 hover:bg-brand-soft border border-brand-border text-on-brand text-xs sm:text-sm font-medium transition-colors cursor-pointer"
                >
                  <span>Học ngay từ Tầng 1</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </>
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
      )}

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
            <circle
              cx="52"
              cy="52"
              r={ringRadius}
              fill="none"
              stroke="var(--color-surface-container)"
              strokeWidth="7"
            />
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
            <text
              x="52"
              y="66"
              textAnchor="middle"
              fill="var(--color-outline)"
              fontSize="9"
              fontWeight="500"
            >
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
                className="w-full flex items-start justify-between gap-2 px-3 py-2 rounded-lg bg-ai-sunlit-bg hover:bg-tertiary-container border border-ai-sunlit-border/35 text-ai-sunlit-text text-xs font-semibold transition-colors cursor-pointer text-left"
              >
                <span className="flex items-start gap-1.5 min-w-0 flex-1">
                  <History className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                  <span className="break-words leading-snug">{item.title}</span>
                </span>
                <span className="font-mono text-[11px] shrink-0 pt-0.5">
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
