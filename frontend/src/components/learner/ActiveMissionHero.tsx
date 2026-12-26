import { type CSSProperties, useEffect, useState } from 'react'
import { resolveGoalProgressDisplay } from '../../utils/learningUiFormatters'
import { ArrowRight } from '@phosphor-icons/react/dist/csr/ArrowRight'
import { Compass } from '@phosphor-icons/react/dist/csr/Compass'
import { Target } from '@phosphor-icons/react/dist/csr/Target'
import { apiGetV2Recommendation, apiSkipPlacement } from '../../api'
import { resolveLearnerNextMission } from '../../utils/learnerMissionResolver'
import { SlideActionButton } from '../ui/SlideActionButton'
import { DomainMasteryCelebrationCard } from './DomainMasteryCelebrationCard'
import type {
  DomainListItem,
  DueReviewItem,
  SeGoalBlueprint,
  ToastType,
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
  sePlacementCompleted?: boolean
  onSelectDomainRoadmap: (domainSlug: string) => void
  onOpenSeRoadmap?: () => void
  onStartPlacement?: (domainSlug: string) => void
  onStartDiscovery?: () => void
  onStartReview?: (domainSlug: string, conceptSlug: string) => void
  onNavigateNextStep?: (domainSlug: string, conceptSlug: string, learningMode: string) => void
  onToggleGoals?: () => void
  onOpenGoalChange?: (preferredDomainSlug?: string) => void
  onProgressMutated?: () => void
  onNotify?: (message: string, type?: ToastType) => void
  goalsOpen?: boolean
  goalCount?: number
}

/** Vibrant Emerald Spotlight Hero Anchor (zero Plumi mascot per Kiểu 2). */
export function ActiveMissionHero({
  domains,
  totalProficient,
  totalNodes,
  avgRetention = null,
  activePath = null,
  activeBlueprint = null,
  initialRec = null,
  discoveryCompleted = false,
  sePlacementCompleted = true,
  onSelectDomainRoadmap,
  onOpenSeRoadmap,
  onStartPlacement,
  onStartDiscovery,
  onNavigateNextStep,
  onToggleGoals,
  onOpenGoalChange,
  onProgressMutated,
  onNotify,
}: ActiveMissionHeroProps) {
  const [rec, setRec] = useState<V2RecommendationResponse | null>(initialRec)
  const [recLoading, setRecLoading] = useState(false)
  const [dismissedPlacementSlug, setDismissedPlacementSlug] = useState<string | null>(null)
  const [skippingPlacement, setSkippingPlacement] = useState(false)

  const mission = resolveLearnerNextMission({
    activePath,
    domains,
    rec,
    discoveryCompleted,
    placementCompleted: Boolean(
      dismissedPlacementSlug &&
        dismissedPlacementSlug === (activePath?.path_mode === 'se_adaptive' ? 'se_adaptive' : activePath?.domain_slug),
    ),
    sePlacementCompleted: Boolean(
      sePlacementCompleted || dismissedPlacementSlug === 'se_adaptive',
    ),
    totalProficient,
  })
  const primaryDomain = mission.primaryDomain
  const recDomainSlug = mission.recDomainSlug

  useEffect(() => {
    if (!recDomainSlug) {
      setRec(null)
      return
    }
    if (initialRec && initialRec.domain_slug === recDomainSlug) {
      setRec(initialRec)
      return
    }
    let active = true
    setRec((prev) => (prev?.domain_slug === recDomainSlug ? prev : null))
    setRecLoading(true)
    apiGetV2Recommendation(recDomainSlug)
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
  }, [recDomainSlug, initialRec])

  const hasRetentionData = avgRetention !== null && avgRetention !== undefined
  const retentionPct = hasRetentionData ? Math.round(avgRetention * 100) : null
  const goalDisplay = activePath
    ? resolveGoalProgressDisplay(activePath, activeBlueprint?.title ?? primaryDomain?.title)
    : null
  const progressPct = goalDisplay
    ? goalDisplay.pct
    : totalNodes > 0
      ? Math.round((totalProficient / totalNodes) * 100)
      : 0

  const ringRadius = 26
  const ringCirc = 2 * Math.PI * ringRadius
  const ringOffset = ringCirc * (1 - Math.max(progressPct > 0 ? 0.05 : 0, progressPct / 100))

  const recAction = rec?.recommended_action
  const modeInfo = recAction ? MODE_META[recAction.learning_mode] ?? MODE_META.Learn_New : null

  function handlePrimaryStep() {
    const destDomain = recAction?.target_domain_slug || primaryDomain?.slug
    if (!destDomain) return
    if (recAction && onNavigateNextStep) {
      onNavigateNextStep(destDomain, recAction.concept_slug, recAction.learning_mode)
      return
    }
    onSelectDomainRoadmap(destDomain)
  }

  async function handleSkipPlacement() {
    const targetSlug = mission.isSeAdaptive ? 'se_adaptive' : primaryDomain?.slug
    if (!targetSlug || skippingPlacement) return
    setSkippingPlacement(true)
    try {
      await apiSkipPlacement(targetSlug)
      setDismissedPlacementSlug(targetSlug)
      onNotify?.('Đã bỏ qua định vị đầu vào. Bạn có thể bắt đầu học ngay từ Tầng 1.', 'info')
      onProgressMutated?.()
    } catch {
      onNotify?.('Không thể lưu lựa chọn bỏ qua định vị lúc này. Vui lòng thử lại.', 'error')
    } finally {
      setSkippingPlacement(false)
    }
  }

  const heroStage: 'discovery' | 'no_goal' | 'placement' | 'phase1_transition' | 'active' =
    mission.stage === 'discovery'
      ? 'discovery'
      : mission.stage === 'no_goal'
        ? 'no_goal'
        : mission.stage === 'phase1_transition'
          ? 'phase1_transition'
          : mission.stage === 'pre_placement' && primaryDomain && onStartPlacement
            ? 'placement'
            : 'active'

  if (mission.stage === 'completed') {
    return (
      <section data-testid="active-mission-hero" className="h-full">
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
      </section>
    )
  }

  const stageFooterLabel =
    heroStage === 'discovery'
      ? 'Định hướng cùng Plumi'
      : heroStage === 'no_goal'
        ? 'Chọn mục tiêu'
        : heroStage === 'phase1_transition'
          ? 'Chọn chuyên ngành Pha 2'
          : heroStage === 'placement'
            ? 'Định vị'
            : (modeInfo?.label ?? 'Lộ trình thích ứng')

  return (
    <section
      data-testid="active-mission-hero"
      className="pl-bento-spotlight relative p-5 sm:p-6 h-full flex flex-col justify-between gap-4 overflow-hidden text-on-brand"
    >
      {/* Top Row: Quiet Label & Goal Context Pill */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-on-brand-muted tracking-tight">
          Nhiệm vụ tiếp theo
        </span>
        {activePath ? (
          <span
            data-testid="active-goal-badge"
            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-on-brand/10 border border-on-brand/15 text-on-brand text-[11px] font-medium max-w-full"
          >
            <Target className="w-3.5 h-3.5 text-on-brand shrink-0" weight="regular" aria-hidden="true" />
            <span className="leading-snug">
              {activeBlueprint?.title ?? primaryDomain?.title ?? activePath.domain_slug}
            </span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-on-brand/10 border border-on-brand/15 text-on-brand-muted text-[11px] font-medium">
            {domains.length} chuyên ngành
          </span>
        )}
      </div>

      {/* Mission Body */}
      <div className="space-y-3 my-auto">
        {heroStage === 'active' && recLoading && !rec ? (
          <div className="space-y-2 animate-pulse" data-testid="hero-rec-loading">
            <div className="h-4 w-32 rounded-full bg-on-brand/15" />
            <div className="h-7 w-56 rounded-xl bg-on-brand/15" />
            <div className="h-4 w-full rounded-lg bg-on-brand/10" />
          </div>
        ) : (
          <div className="space-y-2.5 min-w-0" data-testid={`hero-stage-${heroStage}`}>
            {heroStage === 'discovery' ? (
              <p className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-on-brand/12 border border-on-brand/15 text-on-brand text-[11px] font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-gold-accent shrink-0" aria-hidden="true" />
                <span>Bước 1/2 · Khởi tạo lộ trình</span>
              </p>
            ) : heroStage === 'no_goal' ? (
              <p className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-on-brand/12 border border-on-brand/15 text-on-brand text-[11px] font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-gold-accent shrink-0" aria-hidden="true" />
                <span>Bước 1 · Chọn mục tiêu</span>
              </p>
            ) : heroStage === 'phase1_transition' ? (
              <p className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-on-brand/12 border border-on-brand/15 text-on-brand text-[11px] font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-gold-accent shrink-0" aria-hidden="true" />
                <span>Hoàn thành Pha 1 (6/6 Core Spine)</span>
              </p>
            ) : heroStage === 'placement' ? (
              <p className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-on-brand/12 border border-on-brand/15 text-on-brand text-[11px] font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-gold-accent shrink-0" aria-hidden="true" />
                <span>Bước 2/2 · Định vị · {mission.isSeAdaptive ? 'SE Toàn diện' : primaryDomain?.title}</span>
              </p>
            ) : (
              recAction &&
              modeInfo && (
                <p className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-on-brand/12 border border-on-brand/15 text-on-brand text-[11px] font-semibold">
                  <span className="w-1.5 h-1.5 rounded-full bg-gold-accent shrink-0" aria-hidden="true" />
                  <span>{modeInfo.label}</span>
                  {(mission.isSeAdaptive || primaryDomain) && (
                    <span className="font-normal opacity-85">
                      · {mission.isSeAdaptive ? 'SE Toàn diện' : primaryDomain?.title}
                    </span>
                  )}
                </p>
              )
            )}

            <div className="flex items-start justify-between gap-3">
              <h2 className="font-headline text-xl sm:text-[22px] font-semibold tracking-tight text-on-brand leading-snug break-words min-w-0">
                {heroStage === 'discovery'
                  ? 'Chẩn đoán sở thích & mục tiêu nghề nghiệp'
                  : heroStage === 'no_goal'
                    ? 'Chưa chọn mục tiêu học tập'
                    : heroStage === 'phase1_transition'
                      ? 'Chọn mục tiêu chuyên ngành tiếp theo'
                      : heroStage === 'placement'
                        ? 'Kiểm tra Định vị Đầu vào'
                        : (recAction?.title ?? activeBlueprint?.title ?? 'Tiếp tục lộ trình học tập')}
              </h2>

              <svg viewBox="0 0 64 64" className="w-14 h-14 shrink-0" aria-hidden="true">
                <circle
                  cx="32"
                  cy="32"
                  r={ringRadius}
                  fill="color-mix(in srgb, var(--color-on-brand) 10%, transparent)"
                  stroke="color-mix(in srgb, var(--color-on-brand) 28%, transparent)"
                  strokeWidth="5"
                />
                <circle
                  cx="32"
                  cy="32"
                  r={ringRadius}
                  fill="none"
                  stroke="var(--color-gold-accent)"
                  strokeWidth="5"
                  strokeDasharray={ringCirc}
                  strokeDashoffset={ringOffset}
                  strokeLinecap="round"
                  transform="rotate(-90 32 32)"
                  style={{ '--ring-circ': ringCirc } as CSSProperties}
                  className="pl-ring-draw transition-[stroke-dashoffset] duration-500 ease-out motion-reduce:transition-none"
                />
                <text
                  x="32"
                  y="36"
                  textAnchor="middle"
                  fill="var(--color-on-brand)"
                  fontSize="13"
                  fontWeight="700"
                  fontFamily="JetBrains Mono"
                >
                  {progressPct}%
                </text>
              </svg>
            </div>

            <p className="text-xs text-on-brand-muted leading-relaxed">
              {heroStage === 'discovery'
                ? 'Trò chuyện 4 câu ngắn cùng Plumi (chưa tới 1 phút) để chọn đúng lộ trình khởi đầu vừa sức nhất.'
                : heroStage === 'no_goal'
                  ? 'Chọn một mục tiêu nghề nghiệp phù hợp hoặc trò chuyện nhanh cùng Plumi để khởi tạo lộ trình riêng cho bạn.'
                  : heroStage === 'phase1_transition'
                    ? 'Bạn đã vững 6/6 nền tảng cốt lõi. Chọn 1 trong 5 chuyên ngành để đào sâu tiếp, hoặc mở Lộ trình SE xem Top gợi ý phù hợp nhất.'
                    : heroStage === 'placement'
                      ? 'Đo nhanh tối đa 6 câu để xác định các khái niệm đã vững và bỏ qua phần cơ bản.'
                      : 'Hoàn thành bước này để mở khóa khái niệm kế tiếp. Mở Plumi trên thanh trái để xem giải thích 3 bước.'}
            </p>
          </div>
        )}
      </div>

      {/* Primary Pure-White CTA + Quiet Hairline Footer */}
      <div className="space-y-4">
        <div className="space-y-2">
          {heroStage === 'discovery' && onStartDiscovery ? (
            <SlideActionButton
              variant="lime"
              onClick={onStartDiscovery}
              testId="hub-start-discovery-btn"
              leadingIcon={<Compass className="w-4 h-4 shrink-0" weight="regular" aria-hidden="true" />}
              className="w-full px-5 py-3 text-xs sm:text-sm"
            >
              Bắt đầu Chẩn đoán
            </SlideActionButton>
          ) : heroStage === 'no_goal' ? (
            <>
              {(onOpenGoalChange || onToggleGoals) && (
                <SlideActionButton
                  variant="lime"
                  onClick={() => (onOpenGoalChange ? onOpenGoalChange() : onToggleGoals?.())}
                  testId="hero-choose-goal-btn"
                  leadingIcon={<Target className="w-4 h-4 shrink-0" weight="regular" aria-hidden="true" />}
                  className="w-full px-5 py-3 text-xs sm:text-sm"
                >
                  Chọn mục tiêu học tập
                </SlideActionButton>
              )}
              {onStartDiscovery && (
                <div className="text-center pt-0.5">
                  <button
                    type="button"
                    onClick={onStartDiscovery}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium text-on-brand-muted hover:text-on-brand hover:bg-on-brand/10 cursor-pointer transition-colors"
                  >
                    <span>Hoặc trò chuyện cùng Plumi để tìm lộ trình phù hợp</span>
                  </button>
                </div>
              )}
            </>
          ) : heroStage === 'phase1_transition' ? (
            <>
              {(onOpenGoalChange || onToggleGoals) && (
                <SlideActionButton
                  variant="lime"
                  onClick={() => (onOpenGoalChange ? onOpenGoalChange() : onToggleGoals?.())}
                  testId="hero-phase1-choose-goal-btn"
                  leadingIcon={<Target className="w-4 h-4 shrink-0" weight="regular" aria-hidden="true" />}
                  className="w-full px-5 py-3 text-xs sm:text-sm"
                >
                  Chọn mục tiêu chuyên ngành
                </SlideActionButton>
              )}
              {(onOpenSeRoadmap || primaryDomain) && (
                <div className="text-center pt-0.5">
                  <button
                    type="button"
                    data-testid="hero-phase1-open-roadmap-btn"
                    onClick={() => {
                      if (onOpenSeRoadmap) onOpenSeRoadmap()
                      else if (primaryDomain) onSelectDomainRoadmap(primaryDomain.slug)
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium text-on-brand-muted hover:text-on-brand hover:bg-on-brand/10 cursor-pointer transition-colors"
                  >
                    <span>Xem Top gợi ý trên Lộ trình SE</span>
                  </button>
                </div>
              )}
            </>
          ) : heroStage === 'placement' && primaryDomain && onStartPlacement ? (
            <>
              <SlideActionButton
                variant="lime"
                onClick={() => onStartPlacement(mission.isSeAdaptive ? 'se_adaptive' : primaryDomain.slug)}
                testId="hero-start-placement-btn"
                leadingIcon={<Compass className="w-4 h-4 shrink-0" weight="regular" aria-hidden="true" />}
                className="w-full px-5 py-3 text-xs sm:text-sm"
              >
                Làm Định vị Đầu vào
              </SlideActionButton>
              <div className="text-center pt-0.5">
                <button
                  type="button"
                  disabled={skippingPlacement}
                  onClick={() => void handleSkipPlacement()}
                  data-testid="hero-skip-placement-start-btn"
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium text-on-brand-muted hover:text-on-brand hover:bg-on-brand/10 cursor-pointer disabled:opacity-60 transition-colors"
                >
                  <span>
                    {skippingPlacement ? 'Đang cập nhật...' : 'Bỏ qua định vị, học từ Tầng 1'}
                  </span>
                </button>
              </div>
            </>
          ) : (
            primaryDomain && (
              <SlideActionButton
                variant="lime"
                onClick={handlePrimaryStep}
                testId="hero-primary-next-btn"
                className="w-full px-5 py-3 text-xs sm:text-sm"
              >
                {modeInfo ? modeInfo.ctaPrefix : 'Tiếp tục lộ trình'}
              </SlideActionButton>
            )
          )}
        </div>

        {/* Single Hairline Footer Row */}
        <div className="pt-3 border-t border-on-brand/15 flex flex-wrap items-center justify-between gap-2 text-xs text-on-brand-muted">
          <span className="font-mono tabular-nums">
            {goalDisplay ? goalDisplay.footerLabel : `${totalProficient}/${totalNodes} hoàn thành`}
          </span>
          {(heroStage === 'active' ||
            ((heroStage === 'phase1_transition' || heroStage === 'placement') &&
              mission.isSeAdaptive &&
              onOpenSeRoadmap)) &&
          (primaryDomain || (mission.isSeAdaptive && onOpenSeRoadmap)) ? (
            <button
              type="button"
              onClick={() => {
                if (mission.isSeAdaptive && onOpenSeRoadmap) {
                  onOpenSeRoadmap()
                } else if (primaryDomain) {
                  onSelectDomainRoadmap(primaryDomain.slug)
                }
              }}
              data-testid="hero-open-roadmap-btn"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-semibold text-on-brand hover:bg-on-brand/12 transition-colors cursor-pointer"
            >
              <span>Xem bản đồ</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          ) : (
            <span className="font-medium text-on-brand">Chặng: {stageFooterLabel}</span>
          )}
        </div>
      </div>
    </section>
  )
}
