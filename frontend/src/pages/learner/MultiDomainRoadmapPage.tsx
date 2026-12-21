import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  Compass,
  GitBranch,
  GitMerge,
  History,
  List,
  Target,
} from 'lucide-react'
import { AdaptivePlacementCtaBanner } from '../../components/learner/AdaptivePlacementCtaBanner'
import { DomainMasteryCelebrationCard } from '../../components/learner/DomainMasteryCelebrationCard'
import { GoalChangeModal } from '../../components/learner/GoalChangeModal'
import { MultiDomainKgNodeCard } from '../../components/learner/MultiDomainKgNodeCard'
import { PathReplanDiffCard } from '../../components/learner/PathReplanDiffCard'
import { RoadmapDagCanvas } from '../../components/learner/RoadmapDagCanvas'
import { RoadmapGoalLockBanner } from '../../components/learner/RoadmapGoalLockBanner'
import { StatusAlertBanner } from '../../components/ui/StatusAlertBanner'
import { useAsyncQuery } from '../../hooks/useAsyncQuery'
import { useStaggerGrid } from '../../hooks/useMotion'
import type {
  DomainRoadmapNode,
  ToastType,
  UserLearningPathResponse,
  V2RecommendedAction,
} from '../../types'
import {
  computeRoadmapSummaryCounts,
  groupRoadmapNodesByTier,
  loadRoadmapBundle,
  resolveRoadmapRecommendationContext,
  TIER_TITLES,
  type RoadmapBundleData,
} from '../../utils/roadmapHelpers'

interface MultiDomainRoadmapPageProps {
  domainSlug: string
  progressVersion?: number
  onBackToHub: () => void
  onOpenPlaybook: (domainSlug: string, node: DomainRoadmapNode) => void
  onStartDepthProbe: (domainSlug: string, conceptSlug: string) => void
  onStartCodeSandbox: (domainSlug: string, conceptSlug: string) => void
  onStartReview: (domainSlug: string, conceptSlug: string) => void
  onStartPlacement?: (domainSlug: string) => void
  onSwitchDomain?: (domainSlug: string) => void
  onProgressMutated?: () => void
  onNotify?: (message: string, type?: ToastType) => void
}

export function MultiDomainRoadmapPage({
  domainSlug,
  progressVersion = 0,
  onBackToHub,
  onOpenPlaybook,
  onStartDepthProbe,
  onStartCodeSandbox,
  onStartReview,
  onStartPlacement,
  onSwitchDomain,
  onProgressMutated,
  onNotify,
}: MultiDomainRoadmapPageProps) {
  const [filterMode, setFilterMode] = useState<'all' | 'recommended' | 'review' | 'shared'>('all')
  const [viewMode, setViewMode] = useState<'cards' | 'dag'>('cards')
  const [goalPanelOpen, setGoalPanelOpen] = useState(false)
  const [switchModalOpen, setSwitchModalOpen] = useState(false)
  const [switchTargetDomain, setSwitchTargetDomain] = useState<string | null>(null)
  const [focusNodeSlug, setFocusNodeSlug] = useState<string | null>(null)
  const [pathOverride, setPathOverride] = useState<UserLearningPathResponse | null>(null)
  const nodesGridRef = useRef<HTMLDivElement | null>(null)

  const { data, loading, errorMessage, refetch } = useAsyncQuery<RoadmapBundleData>(
    (signal) => loadRoadmapBundle(domainSlug, signal),
    [domainSlug, progressVersion],
  )

  useEffect(() => {
    setPathOverride(null)
  }, [domainSlug, data?.learningPath])

  const roadmap = data?.roadmap ?? null
  const rec = data?.rec ?? null
  const seRec = data?.seRec ?? null
  const learningPath = pathOverride ?? data?.learningPath ?? null
  const activeGoalPath = data?.activeGoalRes?.active_path ?? null
  const blueprints = data?.blueprints ?? []
  const isSeAdaptive =
    activeGoalPath?.path_mode === 'se_adaptive' ||
    activeGoalPath?.goal_blueprint_slug === 'fresher-se-core'
  const isLockedByOtherGoal = Boolean(
    !isSeAdaptive &&
      data?.activeGoalRes?.has_active_goal &&
      activeGoalPath &&
      activeGoalPath.domain_slug !== domainSlug,
  )

  const summaryCounts = useMemo(
    () => computeRoadmapSummaryCounts(roadmap?.nodes ?? []),
    [roadmap],
  )
  const rlCtx = useMemo(
    () => resolveRoadmapRecommendationContext(isSeAdaptive, roadmap?.nodes ?? [], rec, seRec),
    [isSeAdaptive, roadmap?.nodes, rec, seRec],
  )
  const activeBannerRec = rlCtx.bannerRec
  const showCelebration = Boolean(
    !isLockedByOtherGoal &&
      (activeBannerRec?.status === 'completed' ||
        (learningPath &&
          learningPath.progress_pct >= 100 &&
          (learningPath.goal_type === 'target_concept' || activeBannerRec?.status !== 'active'))),
  )
  const recommendedSlug = activeBannerRec?.recommended_action?.concept_slug
  const plannedOrderMap = useMemo(() => {
    const map: Record<string, number> = {}
    for (const s of activeBannerRec?.planned_next_steps ?? []) {
      map[s.concept_slug] = s.step_order
    }
    return map
  }, [activeBannerRec?.planned_next_steps])

  const filteredNodes = useMemo(() => {
    if (!roadmap) return []
    if (filterMode === 'recommended') {
      return roadmap.nodes.filter((n) => n.slug === recommendedSlug)
    }
    if (filterMode === 'review') return roadmap.nodes.filter((n) => n.needs_review)
    if (filterMode === 'shared') return roadmap.nodes.filter((n) => n.is_shared)
    return roadmap.nodes
  }, [roadmap, filterMode, recommendedSlug])

  const groupedByTier = useMemo(() => groupRoadmapNodesByTier(filteredNodes), [filteredNodes])

  useStaggerGrid(nodesGridRef, '[data-stagger-card]', [
    domainSlug,
    loading,
    viewMode,
    filterMode,
    filteredNodes.length,
  ])

  function navigateAction(action: V2RecommendedAction | null | undefined, explicitDomain?: string) {
    if (isLockedByOtherGoal) {
      setSwitchTargetDomain(domainSlug)
      setSwitchModalOpen(true)
      return
    }
    if (!action) return
    const { concept_slug, learning_mode } = action
    const targetNode = roadmap?.nodes.find((n) => n.slug === concept_slug) ?? null
    const targetDom =
      explicitDomain || (targetNode ? domainSlug : action.target_domain_slug || domainSlug)
    if (targetDom !== domainSlug) {
      if (learning_mode === 'Code_Practice') {
        onStartCodeSandbox(targetDom, concept_slug)
      } else if (learning_mode === 'Spaced_Review') {
        onStartReview(targetDom, concept_slug)
      } else if (learning_mode === 'Deep_Probe') {
        onStartDepthProbe(targetDom, concept_slug)
      } else {
        onSwitchDomain?.(targetDom)
      }
      return
    }
    if (learning_mode === 'Learn_New') {
      if (targetNode) onOpenPlaybook(targetDom, targetNode)
      else onStartDepthProbe(targetDom, concept_slug)
      return
    }
    if (learning_mode === 'Code_Practice') {
      if (targetNode && !targetNode.has_code_challenge) onStartDepthProbe(targetDom, concept_slug)
      else onStartCodeSandbox(targetDom, concept_slug)
      return
    }
    if (learning_mode === 'Spaced_Review') {
      onStartReview(targetDom, concept_slug)
      return
    }
    onStartDepthProbe(targetDom, concept_slug)
  }

  function handleFocusNode(conceptSlug: string) {
    setFilterMode('all')
    setFocusNodeSlug(conceptSlug)
    setTimeout(() => {
      document.getElementById(`concept-card-${conceptSlug}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      })
    }, 50)
  }

  return (
    <section className="w-full pb-8 space-y-5" data-testid="scr11-multi-domain-roadmap">
      {/* Flat Domain Header */}
      <div className="pb-4 border-b border-outline-variant flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={onBackToHub}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-on-surface-variant hover:text-primary cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Tất cả chuyên ngành</span>
          </button>

          <div className="flex flex-wrap items-baseline gap-3">
            <h1 className="font-semibold text-2xl sm:text-3xl text-on-surface tracking-tight">
              {roadmap?.domain_title ?? domainSlug}
            </h1>
            {roadmap && (
              <span className="text-xs font-mono text-on-surface-variant tabular-nums">
                {summaryCounts.completed}/{roadmap.nodes.length} hoàn thành
                {summaryCounts.pendingLab > 0 ? ` · ${summaryCounts.pendingLab} chờ Lab` : ''}
                {summaryCounts.reviewNodes.length > 0
                  ? ` · ${summaryCounts.reviewNodes.length} đến hạn ôn`
                  : ''}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isLockedByOtherGoal ? (
            <button
              type="button"
              onClick={() => {
                setSwitchTargetDomain(domainSlug)
                setSwitchModalOpen(true)
              }}
              data-testid="switch-to-viewed-goal-btn"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-outline-variant bg-surface-bright hover:border-brand text-xs font-semibold text-on-surface cursor-pointer transition-colors"
            >
              <Target className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
              <span>Đổi sang nhánh này</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setGoalPanelOpen((v) => !v)}
              data-testid="toggle-goal-replan-btn"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                goalPanelOpen || learningPath?.goal_type === 'target_concept'
                  ? 'bg-primary-container text-on-primary-container border-primary/35'
                  : 'bg-surface-bright border-outline-variant text-on-surface hover:border-primary'
              }`}
            >
              <Target className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
              <span>
                {learningPath?.goal_type === 'target_concept'
                  ? `Mục tiêu (${learningPath.goal_subgraph_slugs.length} bài)`
                  : 'Đặt Mục tiêu'}
              </span>
            </button>
          )}

          <div className="inline-flex rounded-lg bg-surface-container-low p-0.5 border border-outline-variant">
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              data-testid="roadmap-view-cards-btn"
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                viewMode === 'cards' ? 'bg-surface-bright text-primary shadow-2xs' : 'text-on-surface-variant'
              }`}
            >
              <List className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Giáo trình</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('dag')}
              data-testid="roadmap-view-dag-btn"
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                viewMode === 'dag' ? 'bg-surface-bright text-primary shadow-2xs' : 'text-on-surface-variant'
              }`}
            >
              <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sơ đồ DAG</span>
            </button>
          </div>
        </div>
      </div>

      {loading && (
        <div className="space-y-4">
          <div className="h-32 rounded-xl bg-surface-bright border border-outline-variant animate-pulse" />
          <div className="h-64 rounded-xl bg-surface-bright border border-outline-variant animate-pulse" />
        </div>
      )}

      {!loading && errorMessage && (
        <StatusAlertBanner variant="error" message={errorMessage} onRetry={refetch} />
      )}

      {!loading && !errorMessage && roadmap && (
        <>
          {isLockedByOtherGoal && activeGoalPath && (
            <RoadmapGoalLockBanner
              activeDomainSlug={activeGoalPath.domain_slug}
              domainTitle={roadmap.domain_title}
              onBackToHub={onBackToHub}
              onRequestSwitchGoal={() => setSwitchModalOpen(true)}
            />
          )}

          {goalPanelOpen && !isLockedByOtherGoal && (
            <PathReplanDiffCard
              domainSlug={domainSlug}
              learningPath={learningPath}
              nodes={roadmap.nodes}
              onPathUpdated={(next) => {
                setPathOverride(next)
                onNotify?.('Đã cập nhật mục tiêu lộ trình cá nhân.', 'success')
                onProgressMutated?.()
                void refetch()
              }}
            />
          )}

          {blueprints.length > 0 && (
            <GoalChangeModal
              open={switchModalOpen}
              blueprints={blueprints}
              currentDomainSlug={activeGoalPath?.domain_slug}
              currentBlueprintSlug={activeGoalPath?.goal_blueprint_slug}
              initialDomainSlug={switchTargetDomain ?? domainSlug}
              currentWeeklyMinutes={activeGoalPath?.weekly_minutes}
              onClose={() => {
                setSwitchModalOpen(false)
                setSwitchTargetDomain(null)
              }}
              onSaved={(next) => {
                setPathOverride(next)
                onNotify?.('Đã chuyển mục tiêu chính thành công.', 'success')
                onProgressMutated?.()
                if (next.domain_slug && next.domain_slug !== domainSlug && onSwitchDomain) {
                  onSwitchDomain(next.domain_slug)
                } else {
                  void refetch()
                }
              }}
            />
          )}

          {!isLockedByOtherGoal &&
            onStartPlacement &&
            !data?.placementCompleted &&
            roadmap.nodes.every((n) => n.depth_level_norm < 0.25 && !n.playbook_completed) && (
              <AdaptivePlacementCtaBanner
                domainTitle={roadmap.domain_title}
                onStartPlacement={() => onStartPlacement(domainSlug)}
              />
            )}

          {showCelebration && (
            <DomainMasteryCelebrationCard
              domainTitle={roadmap.domain_title}
              totalNodes={roadmap.nodes.length}
              masteredCount={summaryCounts.completed}
              seNextAction={isSeAdaptive && seRec?.status === 'active' ? seRec.recommended_action : null}
              onNavigateSeNext={(act) => navigateAction(act, act.target_domain_slug ?? undefined)}
              onSelectNextGoalDomain={(slug) => {
                setSwitchTargetDomain(slug)
                setSwitchModalOpen(true)
              }}
              onChooseNextGoal={() => {
                setSwitchTargetDomain(null)
                setSwitchModalOpen(true)
              }}
              onFreePractice={() => setFilterMode('all')}
            />
          )}

          {/* Compact Neutral Segmented Filter Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
            <span className="text-xs font-mono font-medium text-outline tabular-nums">
              Giáo trình ({filteredNodes.length}/{roadmap.nodes.length})
            </span>

            <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-surface-container-low border border-outline-variant text-xs">
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                className={`px-3 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                  filterMode === 'all'
                    ? 'bg-brand text-on-brand font-semibold'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                Tất cả ({roadmap.nodes.length})
              </button>
              {recommendedSlug && !isLockedByOtherGoal && (
                <button
                  type="button"
                  onClick={() => setFilterMode('recommended')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                    filterMode === 'recommended'
                      ? 'bg-brand text-on-brand font-semibold'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <Compass className={`w-3.5 h-3.5 ${filterMode === 'recommended' ? 'text-accent' : 'text-primary'}`} aria-hidden="true" />
                  <span>Plumi đề xuất (1)</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setFilterMode('review')}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                  filterMode === 'review'
                    ? 'bg-brand text-on-brand font-semibold'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <History className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Cần ôn ({summaryCounts.reviewNodes.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('shared')}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                  filterMode === 'shared'
                    ? 'bg-brand text-on-brand font-semibold'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <GitMerge className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Liên thông ({summaryCounts.shared})</span>
              </button>
            </div>
          </div>

          {groupedByTier.length === 0 && (
            <div className="bg-surface-bright rounded-xl p-8 border border-outline-variant text-center space-y-2.5">
              <p className="text-sm font-semibold text-on-surface">
                Không có chủ đề nào phù hợp với bộ lọc hiện tại.
              </p>
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                className="px-4 py-2 rounded-lg bg-primary-container text-xs font-semibold text-on-primary-container cursor-pointer"
              >
                Hiển thị tất cả chủ đề
              </button>
            </div>
          )}

          {viewMode === 'dag' && filteredNodes.length > 0 && (
            <RoadmapDagCanvas
              nodes={filteredNodes}
              recommendedSlug={recommendedSlug}
              focusNodeSlug={focusNodeSlug}
              plannedOrderMap={plannedOrderMap}
              goalSubgraphSlugs={learningPath?.goal_subgraph_slugs}
              isGoalLocked={isLockedByOtherGoal}
              onOpenPlaybook={(n) =>
                isLockedByOtherGoal && n.depth_level_norm < 0.75
                  ? setSwitchModalOpen(true)
                  : onOpenPlaybook(domainSlug, n)
              }
              onStartDepthProbe={(slug) => (isLockedByOtherGoal ? setSwitchModalOpen(true) : onStartDepthProbe(domainSlug, slug))}
              onStartCodeSandbox={(slug) => (isLockedByOtherGoal ? setSwitchModalOpen(true) : onStartCodeSandbox(domainSlug, slug))}
              onStartReview={(slug) => {
                const targetNode = roadmap.nodes.find((item) => item.slug === slug)
                if (isLockedByOtherGoal && (targetNode?.depth_level_norm ?? 0) < 0.75) {
                  setSwitchModalOpen(true)
                } else {
                  onStartReview(domainSlug, slug)
                }
              }}
            />
          )}

          {viewMode === 'cards' && (
            <div ref={nodesGridRef} className="space-y-4">
              {groupedByTier.map(([tier, tierNodes]) => {
                const tierInfo = TIER_TITLES[tier] ?? { title: `Tầng ${tier}`, subtitle: 'Chuyên sâu' }
                const goalSlugs = learningPath?.goal_subgraph_slugs ?? []
                const showGoalBadge =
                  !isLockedByOtherGoal && goalSlugs.length > 0 && goalSlugs.length < roadmap.nodes.length
                return (
                  <div
                    key={tier}
                    className="rounded-xl border border-outline-variant bg-surface-bright overflow-hidden"
                  >
                    <div className="px-4 py-2.5 bg-surface-container-low/75 border-b border-outline-variant flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-surface-bright border border-outline-variant text-on-surface-variant font-mono font-semibold text-xs">
                          T{tier}
                        </span>
                        <h2 className="font-headline font-semibold text-sm text-on-surface">{tierInfo.title}</h2>
                        <span className="text-xs text-outline">· {tierNodes.length} chủ đề</span>
                      </div>
                    </div>

                    <div className="divide-y divide-outline-variant/70">
                      {tierNodes.map((node) => (
                        <MultiDomainKgNodeCard
                          key={node.slug}
                          node={node}
                          isRecommended={!isLockedByOtherGoal && node.slug === recommendedSlug}
                          plannedOrder={!isLockedByOtherGoal ? plannedOrderMap[node.slug] : undefined}
                          isInGoal={Boolean(goalSlugs.includes(node.slug))}
                          showGoalBadge={showGoalBadge}
                          isGoalLocked={isLockedByOtherGoal}
                          onOpenPlaybook={(n) =>
                            isLockedByOtherGoal && n.depth_level_norm < 0.75
                              ? setSwitchModalOpen(true)
                              : onOpenPlaybook(domainSlug, n)
                          }
                          onStartDepthProbe={(slug) => (isLockedByOtherGoal ? setSwitchModalOpen(true) : onStartDepthProbe(domainSlug, slug))}
                          onStartCodeSandbox={(slug) => (isLockedByOtherGoal ? setSwitchModalOpen(true) : onStartCodeSandbox(domainSlug, slug))}
                          onStartReview={(slug) =>
                            isLockedByOtherGoal && node.depth_level_norm < 0.75
                              ? setSwitchModalOpen(true)
                              : onStartReview(domainSlug, slug)
                          }
                          onFocusPrerequisite={handleFocusNode}
                          onRequestSwitchGoal={() => setSwitchModalOpen(true)}
                        />
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </>
      )}
    </section>
  )
}
