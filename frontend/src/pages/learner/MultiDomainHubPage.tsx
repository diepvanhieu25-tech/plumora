import { useMemo, useRef, useState } from 'react'
import { apiGetActiveLearningPath, apiGetDomains, apiGetGoalBlueprints, apiPutLearningPath } from '../../api'
import { ActiveMissionHero } from '../../components/learner/ActiveMissionHero'
import { ColdStartGoalWizard } from '../../components/learner/ColdStartGoalWizard'
import { DomainHubCard } from '../../components/learner/DomainHubCard'
import { GoalChangeModal } from '../../components/learner/GoalChangeModal'
import { HubBentoKpiStrip } from '../../components/learner/HubBentoKpiStrip'
import { HubReviewScheduleCard, type HubDomainFilter } from '../../components/learner/HubReviewScheduleCard'
import { StatusAlertBanner } from '../../components/ui/StatusAlertBanner'
import { useAsyncQuery } from '../../hooks/useAsyncQuery'
import { useStaggerGrid } from '../../hooks/useMotion'
import type {
  ActiveLearningPathResponse,
  DomainListItem,
  DomainsListResponse,
  SeGoalBlueprint,
  V2RecommendationResponse,
} from '../../types'

interface MultiDomainHubPageProps {
  discoveryCompleted?: boolean
  initialDomainsData?: DomainsListResponse | null
  initialBlueprints?: SeGoalBlueprint[] | null
  initialActivePathRes?: ActiveLearningPathResponse | null
  initialRec?: V2RecommendationResponse | null
  onSelectDomainRoadmap: (domainSlug: string) => void
  onStartPlacement: (domainSlug: string) => void
  onStartDiscovery?: () => void
  onStartReview?: (domainSlug: string, conceptSlug: string) => void
  onNavigateNextStep?: (domainSlug: string, conceptSlug: string, learningMode: string) => void
  onProgressMutated?: () => void
}

type DomainFilter = HubDomainFilter

export function MultiDomainHubPage({
  discoveryCompleted = false,
  initialDomainsData = null,
  initialBlueprints = null,
  initialActivePathRes = null,
  initialRec = null,
  onSelectDomainRoadmap,
  onStartPlacement,
  onStartDiscovery,
  onStartReview,
  onNavigateNextStep,
  onProgressMutated,
}: MultiDomainHubPageProps) {
  const [filterMode, setFilterMode] = useState<DomainFilter>('all')
  const [wizardOpen, setWizardOpen] = useState(false)
  const [goalModalOpen, setGoalModalOpen] = useState(false)
  const [switchTargetDomain, setSwitchTargetDomain] = useState<string | null>(null)
  const [manualRefreshTick, setManualRefreshTick] = useState(0)
  const cardsGridRef = useRef<HTMLDivElement | null>(null)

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
    const filtered = domains.filter((d) => {
      if (filterMode === 'active_goal') {
        return Boolean(hasActiveGoal && (isSeAdaptive || activePath?.domain_slug === d.slug))
      }
      if (filterMode === 'other') {
        return !hasActiveGoal || (!isSeAdaptive && activePath?.domain_slug !== d.slug)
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

  async function handleSelectUncommittedDomain(domainSlug: string) {
    if (!hasActiveGoal) {
      const matchingBp = blueprints.find((b) => b.primary_domain_slug === domainSlug)
      try {
        await apiPutLearningPath(domainSlug, {
          goal_type: matchingBp ? 'target_concept' : 'full_domain',
          goal_blueprint_slug: matchingBp?.slug ?? null,
          target_concept_slugs: matchingBp?.goal_nodes ?? [],
          weekly_minutes: matchingBp?.default_weekly_minutes ?? 180,
        })
        onProgressMutated?.()
      } catch {
        // Navigate cleanly even if initial goal upsert fails transiently
      }
    }
    onSelectDomainRoadmap(domainSlug)
  }

  useStaggerGrid(cardsGridRef, '[data-stagger-card]', [loading, filterMode, visibleDomains.length])

  return (
    <section className="w-full space-y-7 pb-10" data-testid="scr09-multi-domain-hub">
      {loading && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 h-64 rounded-3xl bg-surface-container-low animate-pulse" />
            <div className="lg:col-span-5 h-64 rounded-3xl bg-surface-container-low animate-pulse" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4">
            {[0, 1, 2, 3, 4].map((idx) => (
              <div key={idx} className="h-44 rounded-3xl bg-surface-container-low animate-pulse" />
            ))}
          </div>
        </div>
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
                goalTotal={activePath?.goal_nodes_total}
                goalProgressPct={activePath?.progress_pct}
                activeGoalTitle={activeBlueprint?.title ?? null}
                avgRetention={stats.avgRetention}
                needsReview={stats.needsReview}
                sharedMappings={stats.sharedMappings}
                onOpenGoalSwitch={
                  blueprints.length > 0
                    ? () => {
                        setSwitchTargetDomain(null)
                        setGoalModalOpen(true)
                      }
                    : undefined
                }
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
                onSelectDomainRoadmap={onSelectDomainRoadmap}
                onStartPlacement={onStartPlacement}
                onStartDiscovery={onStartDiscovery}
                onStartReview={onStartReview}
                onNavigateNextStep={onNavigateNextStep}
                onToggleGoals={() => setWizardOpen((v) => !v)}
                onOpenGoalChange={(preferredDomainSlug) => {
                  setSwitchTargetDomain(preferredDomainSlug ?? null)
                  setGoalModalOpen(true)
                }}
                onProgressMutated={() => {
                  setManualRefreshTick((t) => t + 1)
                  onProgressMutated?.()
                }}
                goalsOpen={wizardOpen}
                goalCount={blueprints.length}
              />
            </div>
          </div>

          {!hasActiveGoal && wizardOpen && blueprints.length > 0 && (
            <ColdStartGoalWizard
              blueprints={blueprints}
              onStartDiagnostic={onStartPlacement}
              onOpenRoadmap={onSelectDomainRoadmap}
            />
          )}

          {blueprints.length > 0 && (
            <GoalChangeModal
              open={goalModalOpen}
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
                setManualRefreshTick((t) => t + 1)
                onProgressMutated?.()
                if (switchTargetDomain && savedPath.domain_slug) {
                  onSelectDomainRoadmap(savedPath.domain_slug)
                }
              }}
            />
          )}

          <div className="space-y-4">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
              <div className="space-y-1">
                <h2 className="text-lg sm:text-xl font-semibold tracking-tight text-on-surface">
                  {domains.length} Chuyên ngành SE · {stats.totalNodes} chủ đề cốt lõi
                </h2>
                <p className="text-xs text-on-surface-variant">
                  {stats.totalMappings} lượt bài học ({stats.sharedMappings} liên thông).{' '}
                  {isSeAdaptive
                    ? 'Lộ trình SE Toàn diện đang mở cho cả 5 cụm.'
                    : hasActiveGoal
                      ? 'Đang tập trung vào 1 mục tiêu chính.'
                      : 'Chọn 1 chuyên ngành bên dưới để bắt đầu.'}
                </p>
              </div>

              {/* Filter Pills Grouped Directly Above Domain Grid */}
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
                    onClick={() => setFilterMode(f.id)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      filterMode === f.id
                        ? 'bg-brand text-on-brand'
                        : 'bg-surface-container-low border border-outline-variant text-on-surface-variant hover:border-brand hover:text-on-surface'
                    }`}
                  >
                    {f.label} ({f.count})
                  </button>
                ))}
              </div>
            </div>

            {visibleDomains.length === 0 ? (
              <div className="pl-bento-card p-8 text-center space-y-3">
                <p className="text-sm font-semibold text-on-surface">
                  Không có chuyên ngành nào phù hợp bộ lọc hiện tại.
                </p>
                <button
                  type="button"
                  onClick={() => setFilterMode('all')}
                  className="px-4 py-2 rounded-full bg-surface-bright hover:bg-surface-container-low text-on-surface border border-outline-variant transition-colors text-xs font-semibold cursor-pointer"
                >
                  Hiển thị tất cả
                </button>
              </div>
            ) : (
              <div ref={cardsGridRef} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {visibleDomains.map((d) => {
                  const isCurrentGoal =
                    hasActiveGoal && (isSeAdaptive || activePath?.domain_slug === d.slug)
                  const isLockedByGoal =
                    !isSeAdaptive && hasActiveGoal && activePath?.domain_slug !== d.slug
                  return (
                    <DomainHubCard
                      key={d.slug}
                      domain={d}
                      layout="vertical"
                      isActiveGoal={isCurrentGoal}
                      isLockedByGoal={isLockedByGoal}
                      onSelectDomainRoadmap={(slug) => void handleSelectUncommittedDomain(slug)}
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
