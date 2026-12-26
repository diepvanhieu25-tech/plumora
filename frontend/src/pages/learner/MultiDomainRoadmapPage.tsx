import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Compass, GitBranch, GitMerge, History, List, Target } from 'lucide-react'
import { apiSkipPlacement } from '../../api'
import { AdaptivePlacementCtaBanner } from '../../components/learner/AdaptivePlacementCtaBanner'
import { DomainMasteryCelebrationCard } from '../../components/learner/DomainMasteryCelebrationCard'
import { GoalChangeModal } from '../../components/learner/GoalChangeModal'
import { MultiDomainKgNodeCard } from '../../components/learner/MultiDomainKgNodeCard'
import { PortalTransitionLoader } from '../../components/learner/PortalTransitionLoader'
import { RoadmapDagCanvas } from '../../components/learner/RoadmapDagCanvas'
import { RoadmapGoalLockBanner } from '../../components/learner/RoadmapGoalLockBanner'
import { StatusAlertBanner } from '../../components/ui/StatusAlertBanner'
import { useAsyncQuery } from '../../hooks/useAsyncQuery'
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
  onGoalSaved?: (saved: UserLearningPathResponse) => void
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
  onGoalSaved,
  onProgressMutated,
  onNotify,
}: MultiDomainRoadmapPageProps) {
  const [filterMode, setFilterMode] = useState<'all' | 'recommended' | 'review' | 'shared'>('all')
  const [viewMode, setViewMode] = useState<'cards' | 'dag'>('cards')
  const [panelSwitchCount, setPanelSwitchCount] = useState(0)
  const [switchModalOpen, setSwitchModalOpen] = useState(false)
  const [switchTargetDomain, setSwitchTargetDomain] = useState<string | null>(null)
  const [focusNodeSlug, setFocusNodeSlug] = useState<string | null>(null)
  const [placementDismissed, setPlacementDismissed] = useState(false)
  const [skippingPlacement, setSkippingPlacement] = useState(false)
  const [pathOverride, setPathOverride] = useState<UserLearningPathResponse | null>(null)
  const focusTimerRef = useRef<number | null>(null)
  const scrollTimerRef = useRef<number | null>(null)

  const { data, loading, errorMessage, refetch } = useAsyncQuery<RoadmapBundleData>(
    (signal) => loadRoadmapBundle(domainSlug, signal),
    [domainSlug, progressVersion],
    { cacheKey: `learner:roadmap:${domainSlug}` },
  )
  useEffect(() => {
    setPathOverride(null)
    setPlacementDismissed(false)
  }, [domainSlug, data?.learningPath])
  useEffect(() => () => {
    if (focusTimerRef.current !== null) window.clearTimeout(focusTimerRef.current)
    if (scrollTimerRef.current !== null) window.clearTimeout(scrollTimerRef.current)
  }, [])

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

  const summaryCounts = useMemo(() => computeRoadmapSummaryCounts(roadmap?.nodes ?? []), [roadmap])
  const rlCtx = useMemo(() => resolveRoadmapRecommendationContext(isSeAdaptive, roadmap?.nodes ?? [], rec, seRec), [isSeAdaptive, roadmap?.nodes, rec, seRec])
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

  function handleFocusNode(conceptSlug: string, lockedNodeTitle?: string, prereqTitles?: string[]) {
    setFilterMode('all')
    setFocusNodeSlug(conceptSlug)
    if (focusTimerRef.current !== null) window.clearTimeout(focusTimerRef.current)
    focusTimerRef.current = window.setTimeout(() => setFocusNodeSlug((prev) => (prev === conceptSlug ? null : prev)), 4000)
    const prereqLabel = prereqTitles && prereqTitles.length > 0 ? prereqTitles.join(', ') : conceptSlug
    const msg = lockedNodeTitle
      ? `Chưa thể mở "${lockedNodeTitle}" — cần đạt >= 75% (hoặc qua Định vị đầu vào) ở bài tiên quyết: ${prereqLabel}.`
      : `Cần hoàn thành bài tiên quyết "${prereqLabel}" (>= 75% hoặc qua Định vị đầu vào) để mở khóa.`
    onNotify?.(msg, 'warning')
    if (scrollTimerRef.current !== null) window.clearTimeout(scrollTimerRef.current)
    scrollTimerRef.current = window.setTimeout(() => document.getElementById(`concept-card-${conceptSlug}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50)
  }

  async function handleSkipPlacement() {
    if (skippingPlacement) return
    setSkippingPlacement(true)
    try {
      await apiSkipPlacement(domainSlug)
      setPlacementDismissed(true)
      onNotify?.('Đã bỏ qua định vị đầu vào. Bạn có thể bắt đầu học ngay từ Tầng 1.', 'info')
      onProgressMutated?.()
    } catch {
      onNotify?.('Không thể lưu lựa chọn bỏ qua định vị lúc này. Vui lòng thử lại.', 'error')
    } finally {
      setSkippingPlacement(false)
    }
  }

  return (
    <section className="w-full pb-8 space-y-5" data-testid="scr11-multi-domain-roadmap">
      {/* Soft Bento Domain Header & Toolbar */}
      <div className="pl-bento-shell p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={onBackToHub}
            aria-label="Quay lại tất cả chuyên ngành"
            title="Quay lại tất cả chuyên ngành"
            className="lg:hidden inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-container-low hover:bg-surface-container text-xs font-semibold text-on-surface-variant hover:text-on-surface cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Quay lại</span>
          </button>

          <div className="flex flex-wrap items-baseline gap-3">
            <h1 className="font-headline font-semibold text-2xl sm:text-[28px] text-on-surface tracking-tight">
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
          {isLockedByOtherGoal && (
            <button
              type="button"
              onClick={() => {
                setSwitchTargetDomain(domainSlug)
                setSwitchModalOpen(true)
              }}
              data-testid="switch-to-viewed-goal-btn"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-outline-variant bg-surface-bright hover:border-brand text-xs font-semibold text-on-surface cursor-pointer transition-colors"
            >
              <Target className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
              <span>Đổi sang nhánh này</span>
            </button>
          )}

          <div className="inline-flex rounded-full bg-surface-container-low p-1 border border-outline-variant">
            <button
              type="button"
              onClick={() => { if (viewMode !== 'cards') { setViewMode('cards'); setPanelSwitchCount((c) => c + 1) } }}
              data-testid="roadmap-view-cards-btn"
              className={`pl-press inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                viewMode === 'cards' ? 'bg-brand text-on-brand' : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <List className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Giáo trình</span>
            </button>
            <button
              type="button"
              onClick={() => { if (viewMode !== 'dag') { setViewMode('dag'); setPanelSwitchCount((c) => c + 1) } }}
              data-testid="roadmap-view-dag-btn"
              className={`pl-press inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                viewMode === 'dag' ? 'bg-brand text-on-brand' : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sơ đồ DAG</span>
            </button>
          </div>
        </div>
      </div>

      {loading && (
        <PortalTransitionLoader
          variant="inline"
          message="Plumi đang tải bản đồ kiến thức..."
          subtitle="Tổng hợp đồ thị tiên quyết DAG, mức độ nắm vững và lịch ôn tập."
        />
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
                if (onGoalSaved) {
                  onGoalSaved(next)
                  return
                }
                onProgressMutated?.()
                if (next.domain_slug && next.domain_slug !== domainSlug && onSwitchDomain) {
                  onSwitchDomain(next.domain_slug)
                } else {
                  void refetch()
                }
              }}
            />
          )}

          {!isSeAdaptive &&
            !isLockedByOtherGoal &&
            onStartPlacement &&
            !placementDismissed &&
            !data?.placementCompleted &&
            roadmap.nodes.every((n) => n.depth_level_norm < 0.25 && !n.playbook_completed) && (
              <AdaptivePlacementCtaBanner
                domainTitle={roadmap.domain_title}
                onStartPlacement={() => onStartPlacement(domainSlug)}
                onSkipPlacement={() => void handleSkipPlacement()}
                skipping={skippingPlacement}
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
              onFreePractice={() => { setFilterMode('all'); setPanelSwitchCount((c) => c + 1) }}
            />
          )}

          {/* Compact Soft Bento Pill Filter Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
            <span className="text-xs font-mono font-medium text-outline tabular-nums">
              Giáo trình ({filteredNodes.length}/{roadmap.nodes.length})
            </span>

            <div className="inline-flex flex-wrap items-center gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => { if (filterMode !== 'all') { setFilterMode('all'); setPanelSwitchCount((c) => c + 1) } }}
                className={`px-3.5 py-1.5 rounded-full font-semibold transition-colors cursor-pointer ${
                  filterMode === 'all'
                    ? 'bg-brand text-on-brand'
                    : 'bg-surface-bright border border-surface-container-high text-on-surface-variant hover:border-brand hover:text-on-surface'
                }`}
              >
                Tất cả ({roadmap.nodes.length})
              </button>
              {recommendedSlug && !isLockedByOtherGoal && (
                <button
                  type="button"
                  onClick={() => { if (filterMode !== 'recommended') { setFilterMode('recommended'); setPanelSwitchCount((c) => c + 1) } }}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full font-semibold transition-colors cursor-pointer ${
                    filterMode === 'recommended'
                      ? 'bg-ai-accent text-on-ai-accent'
                      : 'bg-surface-bright border border-brand/40 text-brand hover:bg-surface-container-low'
                  }`}
                >
                  <Compass className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Plumi đề xuất (1)</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => { if (filterMode !== 'review') { setFilterMode('review'); setPanelSwitchCount((c) => c + 1) } }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full font-semibold transition-colors cursor-pointer ${
                  filterMode === 'review'
                    ? 'bg-brand text-on-brand'
                    : 'bg-surface-bright border border-surface-container-high text-on-surface-variant hover:border-brand hover:text-on-surface'
                }`}
              >
                <History className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Cần ôn ({summaryCounts.reviewNodes.length})</span>
              </button>
              <button
                type="button"
                onClick={() => { if (filterMode !== 'shared') { setFilterMode('shared'); setPanelSwitchCount((c) => c + 1) } }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full font-semibold transition-colors cursor-pointer ${
                  filterMode === 'shared'
                    ? 'bg-brand text-on-brand'
                    : 'bg-surface-bright border border-surface-container-high text-on-surface-variant hover:border-brand hover:text-on-surface'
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
                onClick={() => { if (filterMode !== 'all') { setFilterMode('all'); setPanelSwitchCount((c) => c + 1) } }}
                className="px-4 py-2 rounded-lg bg-brand text-xs font-semibold text-on-brand cursor-pointer"
              >
                Hiển thị tất cả chủ đề
              </button>
            </div>
          )}

          {viewMode === 'dag' && filteredNodes.length > 0 && (
            <div key={`dag-${filterMode}`} className={panelSwitchCount > 0 ? 'pl-tab-panel-enter' : ''}>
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
            </div>
          )}

          {viewMode === 'cards' && (
            <div key={`cards-${filterMode}`} className={`${panelSwitchCount > 0 ? 'pl-tab-panel-enter ' : ''}space-y-6`}>
              {groupedByTier.map(([tier, tierNodes]) => {
                const tierInfo = TIER_TITLES[tier] ?? { title: `Tầng ${tier}`, subtitle: 'Chuyên sâu' }
                const cleanTierTitle = tierInfo.title.replace(/^Tầng\s+\d+:\s*/i, '')
                const tierMastered = tierNodes.filter((n) => n.depth_level_norm >= 0.75).length
                const goalSlugs = learningPath?.goal_subgraph_slugs ?? []
                const showGoalBadge =
                  !isLockedByOtherGoal && goalSlugs.length > 0 && goalSlugs.length < roadmap.nodes.length
                return (
                  <section key={tier} className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 px-1 pt-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="px-2.5 py-0.5 rounded-full bg-brand text-on-brand font-mono font-semibold text-[11px]">
                          Tầng {tier}
                        </span>
                        <h2 className="font-headline font-bold text-[15px] text-on-surface">
                          {cleanTierTitle}
                        </h2>
                      </div>
                      <div className="flex items-center gap-2">
                        {tierMastered > 0 && (
                          <span className="px-2.5 py-0.5 rounded-full bg-primary-container text-on-primary-container text-xs font-semibold tabular-nums">
                            {tierMastered}/{tierNodes.length} vững
                          </span>
                        )}
                        <span className="text-xs font-medium text-on-surface-variant tabular-nums">
                          {tierNodes.length} chủ đề
                        </span>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      {tierNodes.map((node) => (
                        <MultiDomainKgNodeCard
                          key={node.slug}
                          node={node}
                          isRecommended={!isLockedByOtherGoal && node.slug === recommendedSlug}
                          isFocused={focusNodeSlug === node.slug}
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
                  </section>
                )
              })}
            </div>
          )}
        </>
      )}
    </section>
  )
}
