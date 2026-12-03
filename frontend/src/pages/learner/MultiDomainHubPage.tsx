import { useMemo, useRef, useState } from 'react'
import { apiGetActiveLearningPath, apiGetDomains, apiGetGoalBlueprints } from '../../api'
import { ActiveMissionHero } from '../../components/learner/ActiveMissionHero'
import { ColdStartGoalWizard } from '../../components/learner/ColdStartGoalWizard'
import { DomainHubCard } from '../../components/learner/DomainHubCard'
import { GoalChangeModal } from '../../components/learner/GoalChangeModal'
import { StatusAlertBanner } from '../../components/ui/StatusAlertBanner'
import { useAsyncQuery } from '../../hooks/useAsyncQuery'
import { useStaggerGrid } from '../../hooks/useMotion'
import type { DomainListItem } from '../../types'

interface MultiDomainHubPageProps {
  discoveryCompleted?: boolean
  onSelectDomainRoadmap: (domainSlug: string) => void
  onStartPlacement: (domainSlug: string) => void
  onStartDiscovery?: () => void
  onProgressMutated?: () => void
}

type DomainFilter = 'all' | 'active' | 'shared'

export function MultiDomainHubPage({
  discoveryCompleted = false,
  onSelectDomainRoadmap,
  onStartPlacement,
  onStartDiscovery,
  onProgressMutated,
}: MultiDomainHubPageProps) {
  const [filterMode, setFilterMode] = useState<DomainFilter>('all')
  const [wizardOpen, setWizardOpen] = useState(false)
  const [goalModalOpen, setGoalModalOpen] = useState(false)
  const cardsGridRef = useRef<HTMLDivElement | null>(null)

  const { data, loading, errorMessage, refetch } = useAsyncQuery(
    async (signal) => {
      const [domainsRes, bpRes, activePathRes] = await Promise.all([
        apiGetDomains(signal),
        apiGetGoalBlueprints(signal).catch(() => ({ blueprints: [] })),
        apiGetActiveLearningPath(signal).catch(() => ({ has_active_goal: false, active_path: null })),
      ])
      return { domainsRes, blueprints: bpRes.blueprints, activePathRes }
    },
    [],
  )
  const domainsData = data?.domainsRes ?? null
  const domains: DomainListItem[] = useMemo(() => domainsData?.domains ?? [], [domainsData])
  const blueprints = useMemo(() => data?.blueprints ?? [], [data])
  const activePath = data?.activePathRes?.active_path ?? null
  const hasActiveGoal = Boolean(data?.activePathRes?.has_active_goal && activePath)
  const activeBlueprint = useMemo(
    () =>
      activePath?.goal_blueprint_slug
        ? blueprints.find((b) => b.slug === activePath.goal_blueprint_slug) ?? null
        : null,
    [blueprints, activePath?.goal_blueprint_slug],
  )

  const stats = useMemo(() => {
    let totalNodes = 0
    let learnedSum = 0
    let needsReview = 0
    let activeDomains = 0
    let sharedDomains = 0

    for (const d of domains) {
      const s = d.user_summary
      totalNodes += d.total_nodes
      const learned = s.surface_count + s.applied_count + s.deep_count + s.mastery_count
      learnedSum += learned
      needsReview += s.needs_review_count
      if (learned > 0) activeDomains += 1
      if (d.shared_nodes_count > 0) sharedDomains += 1
    }

    return {
      totalNodes: domainsData?.unique_concepts_total ?? totalNodes,
      totalLearned: domainsData?.unique_learned_total ?? learnedSum,
      needsReview: domainsData?.unique_needs_review_total ?? needsReview,
      activeDomains,
      sharedDomains,
    }
  }, [domains, domainsData])

  const visibleDomains = useMemo(() => {
    return domains.filter((d) => {
      const s = d.user_summary
      const learned = s.surface_count + s.applied_count + s.deep_count + s.mastery_count
      if (filterMode === 'active' && learned === 0) return false
      if (filterMode === 'shared' && d.shared_nodes_count === 0) return false
      return true
    })
  }, [domains, filterMode])

  useStaggerGrid(cardsGridRef, '[data-stagger-card]', [loading, filterMode, visibleDomains.length])

  return (
    <section className="w-full space-y-7 pb-10" data-testid="scr09-multi-domain-hub">
      {loading && (
        <div className="space-y-6">
          <div className="h-56 rounded-2xl bg-surface-bright border-2 border-outline-variant animate-pulse" />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-36 rounded-2xl bg-surface-bright border-2 border-outline-variant animate-pulse"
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
            totalLearned={stats.totalLearned}
            totalNodes={stats.totalNodes}
            needsReview={stats.needsReview}
            activePath={activePath}
            activeBlueprint={activeBlueprint}
            discoveryCompleted={discoveryCompleted}
            onSelectDomainRoadmap={onSelectDomainRoadmap}
            onStartDiscovery={onStartDiscovery}
            onToggleGoals={() => setWizardOpen((v) => !v)}
            onOpenGoalChange={() => setGoalModalOpen(true)}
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
              currentWeeklyMinutes={activePath?.weekly_minutes}
              onClose={() => setGoalModalOpen(false)}
              onSaved={() => {
                void refetch()
                onProgressMutated?.()
              }}
            />
          )}

          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-headline text-lg sm:text-xl font-bold tracking-tight text-on-surface">
                  5 Lộ trình Kỹ sư Phần mềm ({stats.totalNodes} chủ đề)
                </h2>
                <p className="text-xs text-on-surface-variant">
                  Các khái niệm nền tảng tự động liên thông khi bạn chuyển giữa các chuyên ngành.
                </p>
              </div>

              <div className="flex items-center gap-1.5 text-xs shrink-0">
                <button
                  type="button"
                  onClick={() => setFilterMode('all')}
                  className={`px-3.5 py-1.5 rounded-full font-semibold transition-colors cursor-pointer ${
                    filterMode === 'all'
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface-bright border border-outline-variant text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  Tất cả ({domains.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterMode('active')}
                  className={`px-3.5 py-1.5 rounded-full font-semibold transition-colors cursor-pointer ${
                    filterMode === 'active'
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface-bright border border-outline-variant text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  Đang học ({stats.activeDomains})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterMode('shared')}
                  className={`px-3.5 py-1.5 rounded-full font-semibold transition-colors cursor-pointer ${
                    filterMode === 'shared'
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface-bright border border-outline-variant text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  Liên thông ({stats.sharedDomains})
                </button>
              </div>
            </div>

            {visibleDomains.length === 0 ? (
              <div className="bg-surface-bright rounded-2xl p-8 border-2 border-outline-variant text-center space-y-3">
                <p className="text-sm font-semibold text-on-surface">
                  Không có chuyên ngành nào phù hợp bộ lọc hiện tại.
                </p>
                <button
                  type="button"
                  onClick={() => setFilterMode('all')}
                  className="px-4 py-2 rounded-xl pl-btn-tactile-ghost text-xs font-semibold cursor-pointer"
                >
                  Hiển thị tất cả
                </button>
              </div>
            ) : (
              <div ref={cardsGridRef} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {visibleDomains.map((d) => (
                  <DomainHubCard
                    key={d.slug}
                    domain={d}
                    onSelectDomainRoadmap={onSelectDomainRoadmap}
                    onStartPlacement={onStartPlacement}
                  />
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  )
}
