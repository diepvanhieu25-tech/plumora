import { useMemo, useRef, useState } from 'react'
import { apiGetActiveLearningPath, apiGetDomains, apiGetGoalBlueprints, apiPutLearningPath } from '../../api'
import { ActiveMissionHero } from '../../components/learner/ActiveMissionHero'
import { ColdStartGoalWizard } from '../../components/learner/ColdStartGoalWizard'
import { DomainHubCard } from '../../components/learner/DomainHubCard'
import { GoalChangeModal } from '../../components/learner/GoalChangeModal'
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

type DomainFilter = 'all' | 'active_goal' | 'other'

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
          : apiGetGoalBlueprints(signal).catch(() => ({ blueprints: [] })),
        useInitial && initialActivePathRes
          ? Promise.resolve(initialActivePathRes)
          : apiGetActiveLearningPath(signal).catch(() => ({ has_active_goal: false, active_path: null })),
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
          <div className="h-56 rounded-[24px] bg-white shadow-xs animate-pulse" />
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {[0, 1, 2, 3, 4].map((idx) => (
              <div
                key={idx}
                className="h-36 rounded-[24px] bg-white shadow-xs animate-pulse"
              />
            ))}
          </div>
        </div>
      )}

      {!loading && errorMessage && (
        <StatusAlertBanner variant="error" message={errorMessage} onRetry={refetch} />
      )}

      {!loading && !errorMessage && (
        <>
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
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg sm:text-xl font-semibold tracking-tight text-on-surface">
                  {domains.length} Chuyên ngành SE · {stats.totalNodes} chủ đề cốt lõi
                </h2>
                <p className="text-xs text-on-surface-variant">
                  Gồm {stats.totalMappings} lượt bài học trên {domains.length} chuyên ngành ({stats.sharedMappings} bài liên thông giữa các cụm).{' '}
                  {isSeAdaptive
                    ? 'Lộ trình SE Toàn diện đang mở: bạn có thể học liên thông cả 5 chuyên ngành SE theo gợi ý của AI.'
                    : hasActiveGoal
                      ? 'Để tránh học lan man, bạn chỉ học tập trung trong 1 mục tiêu đang chọn tại một thời điểm.'
                      : 'Chọn 1 chuyên ngành bên dưới để thiết lập mục tiêu cá nhân của bạn.'}
                </p>
              </div>

              <div className="inline-flex flex-wrap items-center gap-1 text-xs shrink-0 p-1 rounded-lg bg-surface-container-low border border-outline-variant">
                <button
                  type="button"
                  data-testid="filter-domains-all"
                  onClick={() => setFilterMode('all')}
                  className={`px-3.5 py-1.5 rounded-md font-medium transition-colors cursor-pointer ${
                    filterMode === 'all'
                      ? 'bg-brand text-on-brand font-semibold'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  Tất cả ({domains.length})
                </button>
                <button
                  type="button"
                  data-testid="filter-domains-active"
                  onClick={() => setFilterMode('active_goal')}
                  className={`px-3.5 py-1.5 rounded-md font-medium transition-colors cursor-pointer ${
                    filterMode === 'active_goal'
                      ? 'bg-brand text-on-brand font-semibold'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  Mục tiêu đang theo ({stats.activeGoalCount})
                </button>
                <button
                  type="button"
                  data-testid="filter-domains-other"
                  onClick={() => setFilterMode('other')}
                  className={`px-3.5 py-1.5 rounded-md font-medium transition-colors cursor-pointer ${
                    filterMode === 'other'
                      ? 'bg-brand text-on-brand font-semibold'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  Chuyên ngành khác ({stats.otherDomainsCount})
                </button>
              </div>
            </div>

            {visibleDomains.length === 0 ? (
              <div className="bg-surface-bright rounded-xl p-8 border border-outline-variant text-center space-y-3">
                <p className="text-sm font-semibold text-on-surface">
                  Không có chuyên ngành nào phù hợp bộ lọc hiện tại.
                </p>
                <button
                  type="button"
                  onClick={() => setFilterMode('all')}
                  className="px-4 py-2 rounded-lg bg-surface-bright hover:bg-surface-container-low text-on-surface border border-outline-variant transition-colors text-xs font-semibold cursor-pointer"
                >
                  Hiển thị tất cả
                </button>
              </div>
            ) : (
              <div ref={cardsGridRef} className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {visibleDomains.map((d) => {
                  const isCurrentGoal =
                    hasActiveGoal && (isSeAdaptive || activePath?.domain_slug === d.slug)
                  const isLockedByGoal =
                    !isSeAdaptive && hasActiveGoal && activePath?.domain_slug !== d.slug
                  return (
                    <DomainHubCard
                      key={d.slug}
                      domain={d}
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
