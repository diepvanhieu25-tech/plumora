import { useMemo, useState } from 'react'
import { apiGetActiveLearningPath, apiGetDomains, apiGetGoalBlueprints } from '../../api'
import { ActiveMissionHero } from '../../components/learner/ActiveMissionHero'
import { DomainHubCard } from '../../components/learner/DomainHubCard'
import { GoalChangeModal } from '../../components/learner/GoalChangeModal'
import { HubBentoKpiStrip } from '../../components/learner/HubBentoKpiStrip'
import { HubReviewScheduleCard, type HubDomainFilter } from '../../components/learner/HubReviewScheduleCard'
import { PortalTransitionLoader } from '../../components/learner/PortalTransitionLoader'
import { SlideActionButton } from '../../components/ui/SlideActionButton'
import { StatusAlertBanner } from '../../components/ui/StatusAlertBanner'
import { useAsyncQuery } from '../../hooks/useAsyncQuery'
import { resolveGoalProgressDisplay } from '../../utils/learningUiFormatters'
import type {
  ActiveLearningPathResponse,
  DomainListItem,
  DomainsListResponse,
  SeGoalBlueprint,
  ToastType,
  UserLearningPathResponse,
  V2RecommendationResponse,
} from '../../types'

interface MultiDomainHubPageProps {
  discoveryCompleted?: boolean
  initialDomainsData?: DomainsListResponse | null
  initialBlueprints?: SeGoalBlueprint[] | null
  initialActivePathRes?: ActiveLearningPathResponse | null
  initialRec?: V2RecommendationResponse | null
  onSelectDomainRoadmap: (domainSlug: string) => void
  onOpenSeRoadmap?: (initialCluster?: string) => void
  onStartPlacement: (domainSlug: string) => void
  onStartDiscovery?: () => void
  onStartReview?: (domainSlug: string, conceptSlug: string) => void
  onNavigateNextStep?: (domainSlug: string, conceptSlug: string, learningMode: string) => void
  onGoalSaved?: (savedPath: UserLearningPathResponse) => void
  onProgressMutated?: () => void
  onNotify?: (message: string, type?: ToastType) => void
}

type DomainFilter = HubDomainFilter

export function MultiDomainHubPage({
  discoveryCompleted = false,
  initialDomainsData = null,
  initialBlueprints = null,
  initialActivePathRes = null,
  initialRec = null,
  onSelectDomainRoadmap,
  onOpenSeRoadmap,
  onStartPlacement,
  onStartDiscovery,
  onStartReview,
  onNavigateNextStep,
  onGoalSaved,
  onProgressMutated,
  onNotify,
}: MultiDomainHubPageProps) {
  const [filterMode, setFilterMode] = useState<DomainFilter>('all')
  const [filterSwitchCount, setFilterSwitchCount] = useState(0)
  const [goalModalOpen, setGoalModalOpen] = useState(false)
  const [switchTargetDomain, setSwitchTargetDomain] = useState<string | null>(null)
  const [manualRefreshTick, setManualRefreshTick] = useState(0)

  const { data, loading, errorMessage, refetch } = useAsyncQuery(
    async (signal) => {
      const useInitial = manualRefreshTick === 0
      const [domainsRes, bpRes, activePathRes] = await Promise.all([
        useInitial && initialDomainsData ? Promise.resolve(initialDomainsData) : apiGetDomains(signal),
        useInitial && initialBlueprints
          ? Promise.resolve({ blueprints: initialBlueprints })
          : apiGetGoalBlueprints(signal),
        useInitial && initialActivePathRes
          ? Promise.resolve(initialActivePathRes)
          : apiGetActiveLearningPath(signal),
      ])
      return { domainsRes, blueprints: bpRes.blueprints, activePathRes }
    },
    [initialDomainsData, initialBlueprints, initialActivePathRes, manualRefreshTick],
    {
      initialData:
        initialDomainsData && initialBlueprints && initialActivePathRes
          ? {
              domainsRes: initialDomainsData,
              blueprints: initialBlueprints,
              activePathRes: initialActivePathRes,
            }
          : null,
      cacheKey: 'learner:hub',
    },
  )
  const domainsData = data?.domainsRes ?? null
  const domains: DomainListItem[] = useMemo(() => domainsData?.domains ?? [], [domainsData])
  const blueprints = useMemo(() => data?.blueprints ?? [], [data])
  const activePath = data?.activePathRes?.active_path ?? null
  const hasActiveGoal = Boolean(data?.activePathRes?.has_active_goal && activePath)
  const isSeAdaptive =
    activePath?.path_mode === 'se_adaptive' ||
    activePath?.goal_blueprint_slug === 'fresher-se-core'
  const activeBlueprint = useMemo(
    () =>
      activePath?.goal_blueprint_slug
        ? blueprints.find((b) => b.slug === activePath.goal_blueprint_slug) ?? null
        : null,
    [blueprints, activePath?.goal_blueprint_slug],
  )

  const stats = useMemo(() => {
    let totalMappings = 0
    let sharedMappings = 0
    let proficientSum = 0
    let needsReview = 0

    for (const d of domains) {
      const s = d.user_summary
      totalMappings += d.total_nodes
      sharedMappings += d.shared_nodes_count
      proficientSum += s.deep_count + s.mastery_count
      needsReview += s.needs_review_count
    }

    const activeGoalCount = isSeAdaptive
      ? domains.length
      : hasActiveGoal && activePath?.domain_slug
        ? domains.filter((d) => d.slug === activePath.domain_slug).length
        : 0
    const otherDomainsCount = domains.length - activeGoalCount

    return {
      totalNodes: domainsData?.unique_concepts_total ?? totalMappings,
      totalMappings,
      sharedMappings,
      totalProficient: domainsData?.unique_proficient_total ?? proficientSum,
      needsReview: domainsData?.unique_needs_review_total ?? needsReview,
      avgRetention: domainsData?.avg_retention_ebbinghaus ?? null,
      dueReviewItems: domainsData?.due_review_items ?? [],
      activeGoalCount,
      otherDomainsCount,
    }
  }, [domains, domainsData, hasActiveGoal, isSeAdaptive, activePath?.domain_slug])

  const visibleDomains = useMemo(() => {
    const filtered = isSeAdaptive
      ? domains
      : domains.filter((d) => {
          if (filterMode === 'active_goal') {
            return Boolean(hasActiveGoal && activePath?.domain_slug === d.slug)
          }
          if (filterMode === 'other') {
            return !hasActiveGoal || activePath?.domain_slug !== d.slug
          }
          return true
        })
    if (!activePath?.domain_slug) return filtered
    return [...filtered].sort((a, b) => {
      if (a.slug === activePath.domain_slug) return -1
      if (b.slug === activePath.domain_slug) return 1
      return 0
    })
  }, [domains, filterMode, hasActiveGoal, isSeAdaptive, activePath?.domain_slug])

  function handleDomainCardClick(domainSlug: string) {
    if (!hasActiveGoal) {
      setSwitchTargetDomain(domainSlug)
      setGoalModalOpen(true)
      return
    }
    onSelectDomainRoadmap(domainSlug)
  }

  return (
    <section className="w-full space-y-7 pb-10" data-testid="scr09-multi-domain-hub">
      {loading && (
        <PortalTransitionLoader
          variant="inline"
          message="Plumi đang đồng bộ trung tâm học tập..."
          subtitle="Cập nhật tiến độ mục tiêu, lịch ôn tập Ebbinghaus và danh sách chuyên ngành."
        />
      )}

      {!loading && errorMessage && (
        <StatusAlertBanner variant="error" message={errorMessage} onRetry={refetch} />
      )}

      {!loading && !errorMessage && (
        <>
          {/* Balanced 2-Column Asymmetric Soft Bento Grid (Left 7: KPI + Review Strip, Right 5: Spotlight Hero) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <div className="lg:col-span-7 order-2 lg:order-1 flex flex-col justify-between gap-4">
              <HubBentoKpiStrip
                totalProficient={stats.totalProficient}
                totalNodes={stats.totalNodes}
                goalMastered={activePath?.goal_nodes_mastered}
                goalDeepOrMore={activePath?.goal_nodes_deep_or_more}
                goalTotal={activePath?.goal_nodes_total}
                goalProgressPct={activePath?.progress_pct}
                sePhase={activePath?.se_phase}
                phaseNodesTotal={activePath?.phase_nodes_total}
                phaseNodesDeepOrMore={activePath?.phase_nodes_deep_or_more}
                phaseProgressPct={activePath?.phase_progress_pct}
                activeGoalTitle={activeBlueprint?.title ?? null}
                avgRetention={stats.avgRetention}
                needsReview={stats.needsReview}
                sharedMappings={stats.sharedMappings}
              />

              <HubReviewScheduleCard
                weeklyMinutes={activePath?.weekly_minutes}
                dueReviewItems={stats.dueReviewItems}
                needsReview={stats.needsReview}
                onStartReview={onStartReview}
                onSelectDomainRoadmap={onSelectDomainRoadmap}
              />
            </div>

            <div className="lg:col-span-5 order-1 lg:order-2">
              <ActiveMissionHero
                domains={domains}
                totalProficient={stats.totalProficient}
                totalNodes={stats.totalNodes}
                needsReview={stats.needsReview}
                avgRetention={stats.avgRetention}
                dueReviewItems={stats.dueReviewItems}
                activePath={activePath}
                activeBlueprint={activeBlueprint}
                initialRec={initialRec}
                discoveryCompleted={discoveryCompleted}
                sePlacementCompleted={Boolean(data?.activePathRes?.se_placement_completed)}
                onSelectDomainRoadmap={onSelectDomainRoadmap}
                onOpenSeRoadmap={onOpenSeRoadmap}
                onStartPlacement={onStartPlacement}
                onStartDiscovery={onStartDiscovery}
                onStartReview={onStartReview}
                onNavigateNextStep={onNavigateNextStep}
                onOpenGoalChange={(preferredDomainSlug) => {
                  setSwitchTargetDomain(preferredDomainSlug ?? null)
                  setGoalModalOpen(true)
                }}
                onProgressMutated={() => {
                  setManualRefreshTick((t) => t + 1)
                  onProgressMutated?.()
                }}
                onNotify={onNotify}
                goalCount={blueprints.length}
              />
            </div>
          </div>

          {blueprints.length > 0 && (
            <GoalChangeModal
              open={goalModalOpen}
              mode={hasActiveGoal ? 'change' : 'select_initial'}
              blueprints={blueprints}
              currentDomainSlug={activePath?.domain_slug}
              currentBlueprintSlug={activePath?.goal_blueprint_slug}
              initialDomainSlug={switchTargetDomain}
              currentWeeklyMinutes={activePath?.weekly_minutes}
              onClose={() => {
                setGoalModalOpen(false)
                setSwitchTargetDomain(null)
              }}
              onSaved={(savedPath) => {
                onGoalSaved?.(savedPath)
                setManualRefreshTick((t) => t + 1)
                onProgressMutated?.()
                const isSavedSe =
                  savedPath.path_mode === 'se_adaptive' ||
                  savedPath.goal_blueprint_slug === 'fresher-se-core'
                if (!hasActiveGoal) {
                  onStartPlacement(isSavedSe ? 'se_adaptive' : savedPath.domain_slug)
                  return
                }
                if (isSavedSe) {
                  onOpenSeRoadmap?.()
                } else if (switchTargetDomain && savedPath.domain_slug) {
                  onSelectDomainRoadmap(savedPath.domain_slug)
                }
              }}
            />
          )}

          <div className="space-y-4">
            {isSeAdaptive && onOpenSeRoadmap && (
              <div
                data-testid="hub-se-adaptive-banner"
                className="pl-bento-spotlight text-on-brand p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-on-brand/12 border border-on-brand/20 text-on-brand">
                      <span className="w-1.5 h-1.5 rounded-full bg-gold-accent shrink-0" aria-hidden="true" />
                      <span>Mục tiêu đang theo · 2 Pha</span>
                    </span>
                    {activePath && (
                      <span className="font-mono text-on-brand-muted tabular-nums">
                        {resolveGoalProgressDisplay(activePath).bannerSummary}
                      </span>
                    )}
                  </div>
                  <h2 className="font-headline text-lg sm:text-xl font-semibold tracking-tight text-on-brand leading-snug">
                    {activeBlueprint?.title ?? 'Lộ trình Kỹ sư Phần mềm Toàn diện'}
                  </h2>
                  <p className="text-xs text-on-brand-muted leading-relaxed">
                    Tập trung học 6 nền tảng Core Spine và đào sâu 5 cụm chuyên ngành trên trang lộ trình riêng.
                  </p>
                </div>
                <SlideActionButton
                  variant="lime"
                  onClick={onOpenSeRoadmap}
                  testId="hub-open-se-roadmap-btn"
                  className="px-5 py-2.5 text-xs sm:text-sm shrink-0"
                >
                  Tiếp tục Lộ trình SE Toàn diện
                </SlideActionButton>
              </div>
            )}

            <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
              <div className="space-y-1">
                <h2 className="text-lg sm:text-xl font-semibold tracking-tight text-on-surface">
                  {isSeAdaptive
                    ? `${domains.length} Chuyên ngành chuyên sâu (đã bao gồm trong SE Toàn diện)`
                    : `${domains.length} Chuyên ngành SE · ${stats.totalNodes} chủ đề cốt lõi`}
                </h2>
                <p className="text-xs text-on-surface-variant">
                  {isSeAdaptive
                    ? 'Toàn bộ lộ trình 2 pha của bạn được điều phối tập trung ở trên. Nhấn bất kỳ thẻ nào để mở ngay nhánh đó trong lộ trình SE Toàn diện.'
                    : `${stats.totalMappings} lượt bài học (${stats.sharedMappings} liên thông). ${hasActiveGoal ? 'Đang tập trung vào 1 mục tiêu chính.' : 'Chọn 1 chuyên ngành bên dưới để bắt đầu.'}`}
                </p>
              </div>

              {/* Filter Pills Grouped Directly Above Domain Grid (hidden on SE Toàn diện to avoid misleading 5/0 counts) */}
              {!isSeAdaptive && (
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Lọc danh sách chuyên ngành">
                  {(
                    [
                      { id: 'all', label: 'Tất cả', count: domains.length, testId: 'filter-domains-all' },
                      { id: 'active_goal', label: 'Mục tiêu đang theo', count: stats.activeGoalCount, testId: 'filter-domains-active' },
                      { id: 'other', label: 'Chuyên ngành khác', count: stats.otherDomainsCount, testId: 'filter-domains-other' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      data-testid={f.testId}
                      onClick={() => {
                        if (f.id !== filterMode) {
                          setFilterMode(f.id)
                          setFilterSwitchCount((c) => c + 1)
                        }
                      }}
                      className={`pl-press px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        filterMode === f.id
                          ? 'bg-brand text-on-brand'
                          : 'bg-surface-container-low border border-outline-variant text-on-surface-variant hover:border-brand hover:text-on-surface'
                      }`}
                    >
                      {f.label} ({f.count})
                    </button>
                  ))}
                </div>
              )}
            </div>

            {visibleDomains.length === 0 ? (
              <div className="pl-bento-card p-8 text-center space-y-3">
                <p className="text-sm font-semibold text-on-surface">
                  Không có chuyên ngành nào phù hợp bộ lọc hiện tại.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setFilterMode('all')
                    setFilterSwitchCount((c) => c + 1)
                  }}
                  className="px-4 py-2 rounded-full bg-surface-bright hover:bg-surface-container-low text-on-surface border border-outline-variant transition-colors text-xs font-semibold cursor-pointer"
                >
                  Hiển thị tất cả
                </button>
              </div>
            ) : (
              <div key={filterMode} className={`${filterSwitchCount > 0 ? 'pl-tab-panel-enter ' : ''}grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5`}>
                {visibleDomains.map((d) => {
                  const isCurrentGoal =
                    hasActiveGoal && !isSeAdaptive && activePath?.domain_slug === d.slug
                  const isLockedByGoal =
                    !isSeAdaptive && hasActiveGoal && activePath?.domain_slug !== d.slug
                  const isPreferredSeCluster =
                    isSeAdaptive && activePath?.preferred_cluster_slug === d.slug
                  return (
                    <DomainHubCard
                      key={d.slug}
                      domain={d}
                      layout="vertical"
                      hasActiveGoal={hasActiveGoal}
                      isActiveGoal={isCurrentGoal}
                      isSeMember={isSeAdaptive}
                      isPreferredSeCluster={isPreferredSeCluster}
                      isLockedByGoal={isLockedByGoal}
                      onSelectDomainRoadmap={(slug) => handleDomainCardClick(slug)}
                      onSelectSeCluster={(slug) => {
                        if (onOpenSeRoadmap) onOpenSeRoadmap(slug)
                        else onSelectDomainRoadmap(slug)
                      }}
                      onRequestSwitchGoal={(slug) => {
                        setSwitchTargetDomain(slug)
                        setGoalModalOpen(true)
                      }}
                    />
                  )
                })}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  )
}
