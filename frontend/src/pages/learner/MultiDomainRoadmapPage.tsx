import { useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  CheckCircle2,
  Compass,
  GitBranch,
  GitMerge,
  History,
  List,
  Target,
} from 'lucide-react'
import {
  apiGetActiveLearningPath,
  apiGetDomainRoadmap,
  apiGetDomains,
  apiGetGoalBlueprints,
  apiGetLearningPath,
  apiGetV2Recommendation,
} from '../../api'
import { AdaptivePlacementCtaBanner } from '../../components/learner/AdaptivePlacementCtaBanner'
import { GoalChangeModal } from '../../components/learner/GoalChangeModal'
import { MultiDomainKgNodeCard } from '../../components/learner/MultiDomainKgNodeCard'
import { PathReplanDiffCard } from '../../components/learner/PathReplanDiffCard'
import { RoadmapDagCanvas } from '../../components/learner/RoadmapDagCanvas'
import { RoadmapGoalLockBanner } from '../../components/learner/RoadmapGoalLockBanner'
import { RoadmapRecommendationBanner } from '../../components/learner/RoadmapRecommendationBanner'
import { StatusAlertBanner } from '../../components/ui/StatusAlertBanner'
import { useAsyncQuery } from '../../hooks/useAsyncQuery'
import { useStaggerGrid } from '../../hooks/useMotion'
import type {
  ActiveLearningPathResponse,
  DomainRoadmapNode,
  DomainRoadmapResponse,
  SeGoalBlueprint,
  ToastType,
  UserLearningPathResponse,
  V2RecommendationResponse,
} from '../../types'

interface MultiDomainRoadmapPageProps {
  domainSlug: string
  onBackToHub: () => void
  onOpenPlaybook: (domainSlug: string, node: DomainRoadmapNode) => void
  onStartDepthProbe: (domainSlug: string, conceptSlug: string) => void
  onStartCodeSandbox: (domainSlug: string, conceptSlug: string) => void
  onStartReview: (domainSlug: string, conceptSlug: string) => void
  onStartPlacement?: (domainSlug: string) => void
  onNotify?: (message: string, type?: ToastType) => void
}

const TIER_TITLES: Record<number, { title: string; subtitle: string }> = {
  1: { title: 'Tầng 1: Nền tảng Cốt lõi', subtitle: 'Kiến thức nền để bắt đầu' },
  2: { title: 'Tầng 2: Giao thức & Dữ liệu', subtitle: 'Cơ chế vận hành & lưu trữ' },
  3: { title: 'Tầng 3: Kiến trúc & Tích hợp', subtitle: 'Thiết kế hệ thống & tối ưu' },
  4: { title: 'Tầng 4: Bảo mật & Vận hành', subtitle: 'An toàn & độ tin cậy thực tế' },
}

export function MultiDomainRoadmapPage({
  domainSlug,
  onBackToHub,
  onOpenPlaybook,
  onStartDepthProbe,
  onStartCodeSandbox,
  onStartReview,
  onStartPlacement,
  onNotify,
}: MultiDomainRoadmapPageProps) {
  const [filterMode, setFilterMode] = useState<'all' | 'recommended' | 'review' | 'shared'>('all')
  const [viewMode, setViewMode] = useState<'cards' | 'dag'>('cards')
  const [goalPanelOpen, setGoalPanelOpen] = useState(false)
  const [switchModalOpen, setSwitchModalOpen] = useState(false)
  const [pathOverride, setPathOverride] = useState<UserLearningPathResponse | null>(null)
  const nodesGridRef = useRef<HTMLDivElement | null>(null)

  const { data, loading, errorMessage, refetch } = useAsyncQuery<{
    roadmap: DomainRoadmapResponse
    rec: V2RecommendationResponse
    learningPath: UserLearningPathResponse | null
    activeGoalRes: ActiveLearningPathResponse
    blueprints: SeGoalBlueprint[]
    placementCompleted: boolean
  }>(
    async (signal) => {
      const [roadmap, rec, learningPath, activeGoalRes, bpRes, domRes] = await Promise.all([
        apiGetDomainRoadmap(domainSlug, signal),
        apiGetV2Recommendation(domainSlug, signal),
        apiGetLearningPath(domainSlug, signal).catch(() => null),
        apiGetActiveLearningPath(signal).catch(() => ({ has_active_goal: false, active_path: null })),
        apiGetGoalBlueprints(signal).catch(() => ({ blueprints: [] })),
        apiGetDomains(signal).catch(() => ({ domains: [] })),
      ])
      const thisDom = domRes.domains.find((d) => d.slug === domainSlug)
      return {
        roadmap,
        rec,
        learningPath,
        activeGoalRes,
        blueprints: bpRes.blueprints,
        placementCompleted: Boolean(thisDom?.user_summary.placement_completed),
      }
    },
    [domainSlug],
  )

  const roadmap = data?.roadmap ?? null
  const rec = data?.rec ?? null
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

  const recommendedSlug = rec?.recommended_action?.concept_slug
  const recommendedNode = useMemo(
    () => roadmap?.nodes.find((n) => n.slug === recommendedSlug) ?? null,
    [roadmap, recommendedSlug],
  )

  const summaryCounts = useMemo(() => {
    const nodes = roadmap?.nodes ?? []
    return {
      mastery: nodes.filter((n) => n.depth_level_norm >= 1.0).length,
      deep: nodes.filter((n) => n.depth_level_norm >= 0.75 && n.depth_level_norm < 1.0).length,
      applied: nodes.filter((n) => n.depth_level_norm >= 0.5 && n.depth_level_norm < 0.75).length,
      locked: nodes.filter((n) => !n.is_eligible).length,
      shared: nodes.filter((n) => n.is_shared).length,
      reviewNodes: nodes.filter((n) => n.needs_review),
    }
  }, [roadmap])

  const filteredNodes = useMemo(() => {
    if (!roadmap) return []
    if (filterMode === 'recommended') {
      return roadmap.nodes.filter((n) => n.slug === recommendedSlug)
    }
    if (filterMode === 'review') return roadmap.nodes.filter((n) => n.needs_review)
    if (filterMode === 'shared') return roadmap.nodes.filter((n) => n.is_shared)
    return roadmap.nodes
  }, [roadmap, filterMode, recommendedSlug])

  const groupedByTier = useMemo(() => {
    const map = new Map<number, DomainRoadmapNode[]>()
    for (const node of filteredNodes) {
      const list = map.get(node.tier) ?? []
      list.push(node)
      map.set(node.tier, list)
    }
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0])
  }, [filteredNodes])

  useStaggerGrid(nodesGridRef, '[data-stagger-card]', [
    domainSlug,
    loading,
    viewMode,
    filterMode,
    filteredNodes.length,
  ])

  function handleCtaRecommended() {
    if (isLockedByOtherGoal) {
      setSwitchModalOpen(true)
      return
    }
    if (!rec?.recommended_action) return
    const { concept_slug, learning_mode } = rec.recommended_action
    if (learning_mode === 'Learn_New') {
      if (recommendedNode) {
        onOpenPlaybook(domainSlug, recommendedNode)
      } else {
        onStartDepthProbe(domainSlug, concept_slug)
      }
      return
    }
    if (learning_mode === 'Code_Practice') {
      if (recommendedNode && !recommendedNode.has_code_challenge) {
        onStartDepthProbe(domainSlug, concept_slug)
      } else {
        onStartCodeSandbox(domainSlug, concept_slug)
      }
      return
    }
    if (learning_mode === 'Spaced_Review') {
      onStartReview(domainSlug, concept_slug)
      return
    }
    onStartDepthProbe(domainSlug, concept_slug)
  }

  function handleFocusPrerequisite(prereqSlug: string) {
    setFilterMode('all')
    setTimeout(() => {
      const el = document.getElementById(`concept-card-${prereqSlug}`)
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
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
                {summaryCounts.mastery + summaryCounts.deep}/{roadmap.nodes.length} vững
                {summaryCounts.reviewNodes.length > 0
                  ? ` · ${summaryCounts.reviewNodes.length} đến hạn ôn`
                  : ''}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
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
              initialDomainSlug={domainSlug}
              currentWeeklyMinutes={activeGoalPath?.weekly_minutes}
              onClose={() => setSwitchModalOpen(false)}
              onSaved={(next) => {
                setPathOverride(next)
                onNotify?.('Đã chuyển mục tiêu chính thành công.', 'success')
                void refetch()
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

          {rec && !isLockedByOtherGoal && (
            <RoadmapRecommendationBanner
              domainSlug={domainSlug}
              rec={rec}
              recommendedNode={recommendedNode}
              onCtaRecommended={handleCtaRecommended}
              onOpenPlaybook={onOpenPlaybook}
            />
          )}

          {(rec?.status === 'completed' || (learningPath && learningPath.progress_pct >= 100)) && (
            <div
              data-testid="roadmap-path-completed-banner"
              className="rounded-xl border border-primary-fixed bg-primary-container/80 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-primary shrink-0 mt-0.5" aria-hidden="true" />
                <div className="text-xs sm:text-sm space-y-1">
                  <strong className="text-on-primary-container block">
                    Chúc mừng! Bạn đã hoàn thành 100% Lộ trình {roadmap.domain_title}
                  </strong>
                  <p className="text-xs text-on-primary-container/90 leading-relaxed">
                    Mục tiêu hiện tại chuyển sang giai đoạn <strong>Duy trì trí nhớ Ebbinghaus</strong>{' '}
                    (hệ thống tự nhắc khi có khái niệm giảm độ lưu giữ). Bạn có thể ôn nhanh bất kỳ
                    chủ đề nào bên dưới hoặc chọn một mục tiêu mới tại Trung tâm Học tập.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onBackToHub}
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary hover:bg-primary-dim text-on-primary transition-colors px-4 py-2 text-xs font-semibold shrink-0 cursor-pointer"
              >
                <Compass className="w-4 h-4" aria-hidden="true" />
                <span>Chọn mục tiêu tiếp theo</span>
              </button>
            </div>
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
                  <span>AI Đề xuất (1)</span>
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
              goalSubgraphSlugs={learningPath?.goal_subgraph_slugs}
              onOpenPlaybook={(n) =>
                isLockedByOtherGoal ? setSwitchModalOpen(true) : onOpenPlaybook(domainSlug, n)
              }
              onStartDepthProbe={(slug) =>
                isLockedByOtherGoal ? setSwitchModalOpen(true) : onStartDepthProbe(domainSlug, slug)
              }
              onStartCodeSandbox={(slug) =>
                isLockedByOtherGoal ? setSwitchModalOpen(true) : onStartCodeSandbox(domainSlug, slug)
              }
              onStartReview={(slug) =>
                isLockedByOtherGoal ? setSwitchModalOpen(true) : onStartReview(domainSlug, slug)
              }
            />
          )}

          {viewMode === 'cards' && (
            <div ref={nodesGridRef} className="space-y-4">
              {groupedByTier.map(([tier, tierNodes]) => {
                const tierInfo = TIER_TITLES[tier] ?? {
                  title: `Tầng ${tier}`,
                  subtitle: 'Chuyên sâu',
                }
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
                        <h2 className="font-headline font-semibold text-sm text-on-surface">
                          {tierInfo.title}
                        </h2>
                        <span className="text-xs text-outline">
                          · {tierNodes.length} chủ đề
                        </span>
                      </div>
                    </div>

                    <div className="divide-y divide-outline-variant/70">
                      {tierNodes.map((node) => (
                        <MultiDomainKgNodeCard
                          key={node.slug}
                          node={node}
                          isRecommended={!isLockedByOtherGoal && node.slug === recommendedSlug}
                          isInGoal={Boolean(learningPath?.goal_subgraph_slugs.includes(node.slug))}
                          isGoalLocked={isLockedByOtherGoal}
                          onOpenPlaybook={(n) =>
                            isLockedByOtherGoal ? setSwitchModalOpen(true) : onOpenPlaybook(domainSlug, n)
                          }
                          onStartDepthProbe={(slug) =>
                            isLockedByOtherGoal ? setSwitchModalOpen(true) : onStartDepthProbe(domainSlug, slug)
                          }
                          onStartCodeSandbox={(slug) =>
                            isLockedByOtherGoal ? setSwitchModalOpen(true) : onStartCodeSandbox(domainSlug, slug)
                          }
                          onStartReview={(slug) =>
                isLockedByOtherGoal ? setSwitchModalOpen(true) : onStartReview(domainSlug, slug)
              }
                          onFocusPrerequisite={handleFocusPrerequisite}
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
