import { useEffect, useMemo, useRef, useState } from 'react'
import { Compass, GitBranch, Layers, List, ShieldCheck, ArrowLeft, ArrowRight } from 'lucide-react'
import { apiSkipPlacement } from '../../api'
import { AdaptivePlacementCtaBanner } from '../../components/learner/AdaptivePlacementCtaBanner'
import { DomainMasteryCelebrationCard } from '../../components/learner/DomainMasteryCelebrationCard'
import { MultiDomainKgNodeCard } from '../../components/learner/MultiDomainKgNodeCard'
import { PortalTransitionLoader } from '../../components/learner/PortalTransitionLoader'
import { RoadmapDagCanvas } from '../../components/learner/RoadmapDagCanvas'
import { RoadmapGoalLockBanner } from '../../components/learner/RoadmapGoalLockBanner'
import { SePhase1TransitionCard } from '../../components/learner/SePhase1TransitionCard'
import { SeRoadmapClusterTabs } from '../../components/learner/SeRoadmapClusterTabs'
import { ProgressBar } from '../../components/ui/ProgressBar'
import { SlideActionButton } from '../../components/ui/SlideActionButton'
import { StatusAlertBanner } from '../../components/ui/StatusAlertBanner'
import { useAsyncQuery } from '../../hooks/useAsyncQuery'
import type { DomainRoadmapNode, ToastType, V2RecommendedAction } from '../../types'
import {
  loadSeAdaptiveRoadmapBundle,
  SE_CLUSTER_ORDER,
  type SeClusterKey,
} from '../../utils/seAdaptiveRoadmapHelpers'

interface SeAdaptiveRoadmapPageProps {
  progressVersion?: number
  initialCluster?: string
  onBackToHub: () => void
  onOpenPlaybook: (domainSlug: string, node: DomainRoadmapNode) => void
  onStartDepthProbe: (domainSlug: string, conceptSlug: string) => void
  onStartCodeSandbox: (domainSlug: string, conceptSlug: string) => void
  onStartReview: (domainSlug: string, conceptSlug: string) => void
  onStartPlacement: (domainSlug: string) => void
  onChooseGoal?: (preferredDomainSlug?: string) => void
  onSelectFocusCluster?: (clusterSlug: string | null) => Promise<void> | void
  onProgressMutated?: () => void
  onNotify?: (message: string, type?: ToastType) => void
}

const MODE_LABELS: Record<string, string> = {
  Learn_New: 'Đọc lý thuyết Playbook',
  Deep_Probe: 'Đào sâu 5 tầng',
  Code_Practice: 'Thực hành Lab',
  Spaced_Review: 'Ôn tập chống quên',
}

export function SeAdaptiveRoadmapPage({
  progressVersion = 0,
  initialCluster,
  onBackToHub,
  onOpenPlaybook,
  onStartDepthProbe,
  onStartCodeSandbox,
  onStartReview,
  onStartPlacement,
  onChooseGoal,
  onSelectFocusCluster,
  onProgressMutated,
  onNotify,
}: SeAdaptiveRoadmapPageProps) {
  const [activeCluster, setActiveCluster] = useState<SeClusterKey>('core')
  const [viewMode, setViewMode] = useState<'cards' | 'dag'>('cards')
  const [panelSwitchCount, setPanelSwitchCount] = useState(0)
  const [placementDismissed, setPlacementDismissed] = useState(false)
  const [phase1Dismissed, setPhase1Dismissed] = useState(false)
  const [skippingPlacement, setSkippingPlacement] = useState(false)
  const [focusNodeSlug, setFocusNodeSlug] = useState<string | null>(null)
  const [initializedCluster, setInitializedCluster] = useState(false)
  const scrollTimerRef = useRef<number | null>(null)

  useEffect(() => () => {
    if (scrollTimerRef.current !== null) {
      window.clearTimeout(scrollTimerRef.current)
      scrollTimerRef.current = null
    }
  }, [])

  const { data, loading, errorMessage, refetch } = useAsyncQuery(
    (signal) => loadSeAdaptiveRoadmapBundle(signal),
    [progressVersion],
    { cacheKey: 'learner:se_roadmap' },
  )

  useEffect(() => {
    if (!data) return
    if (data.sePhase === 'core_spine') {
      if (activeCluster !== 'core') setActiveCluster('core')
      if (!initializedCluster) setInitializedCluster(true)
      return
    }
    if (initializedCluster) return
    setInitializedCluster(true)
    const prefTarget = data.activeGoalRes?.active_path?.preferred_cluster_slug ?? data.seRec?.preferred_cluster_slug
    const recTarget = data.seRec?.recommended_action?.target_domain_slug
    const candidate = [initialCluster, prefTarget, recTarget].find(
      (s): s is string => Boolean(s && (SE_CLUSTER_ORDER as readonly string[]).includes(s)),
    )
    setActiveCluster((candidate as SeClusterKey) ?? 'backend')
  }, [data, initializedCluster, activeCluster, initialCluster])

  const currentNodes = useMemo(() => {
    if (!data) return []
    if (activeCluster === 'core') return data.coreDagNodes
    return data.clusterNodes[activeCluster] ?? []
  }, [data, activeCluster])

  const groupedByTier = useMemo(() => {
    const map = new Map<number, DomainRoadmapNode[]>()
    for (const node of currentNodes) {
      const list = map.get(node.tier) ?? []
      list.push(node)
      map.set(node.tier, list)
    }
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0])
  }, [currentNodes])

  const recAction = data?.seRec?.status === 'active' ? data.seRec.recommended_action : null
  const recommendedSlug = recAction?.concept_slug

  function resolveDomainForNode(slug: string): string {
    if (!data) return 'backend'
    if (activeCluster !== 'core') return activeCluster
    return data.domainBySlug[slug] ?? 'backend'
  }

  function handleNavigateAction(action: V2RecommendedAction) {
    const destDomain = action.target_domain_slug || resolveDomainForNode(action.concept_slug)
    const targetNode =
      data?.coreSpineEntries.find((e) => e.node.slug === action.concept_slug)?.node ??
      Object.values(data?.clusterNodes ?? {})
        .flat()
        .find((n) => n.slug === action.concept_slug) ??
      null
    if (action.learning_mode === 'Learn_New' && targetNode) {
      onOpenPlaybook(destDomain, targetNode)
    } else if (action.learning_mode === 'Code_Practice') {
      onStartCodeSandbox(destDomain, action.concept_slug)
    } else if (action.learning_mode === 'Spaced_Review') {
      onStartReview(destDomain, action.concept_slug)
    } else {
      onStartDepthProbe(destDomain, action.concept_slug)
    }
  }

  async function handleSkipPlacement() {
    if (skippingPlacement) return
    setSkippingPlacement(true)
    try {
      await apiSkipPlacement('se_adaptive')
      setPlacementDismissed(true)
      onNotify?.('Đã bỏ qua định vị nền tảng. Bạn có thể bắt đầu ngay từ bài đầu tiên.', 'info')
      onProgressMutated?.()
    } catch {
      onNotify?.('Không thể lưu lựa chọn bỏ qua định vị lúc này.', 'error')
    } finally {
      setSkippingPlacement(false)
    }
  }

  function handleFocusNode(conceptSlug: string, lockedTitle?: string, prereqTitles?: string[]) {
    setFocusNodeSlug(conceptSlug)
    const prereqLabel = prereqTitles?.length ? prereqTitles.join(', ') : conceptSlug
    onNotify?.(
      lockedTitle
        ? `Chưa thể mở "${lockedTitle}" — cần đạt >= 75% (hoặc qua Định vị) ở bài tiên quyết: ${prereqLabel}.`
        : `Cần hoàn thành bài tiên quyết "${prereqLabel}" trước.`,
      'warning',
    )
    if (scrollTimerRef.current !== null) window.clearTimeout(scrollTimerRef.current)
    scrollTimerRef.current = window.setTimeout(() => {
      scrollTimerRef.current = null
      document.getElementById(`concept-card-${conceptSlug}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 50)
  }

  const activeGoalPath = data?.activeGoalRes?.active_path ?? null
  const isLockedByOtherGoal = Boolean(
    data?.activeGoalRes?.has_active_goal &&
      activeGoalPath &&
      activeGoalPath.path_mode !== 'se_adaptive' &&
      activeGoalPath.goal_blueprint_slug !== 'fresher-se-core',
  )

  const coreTotal = data?.coreSpineEntries.length ?? 6
  const coreDone = data?.coreMasteredCount ?? 0
  const coreCompleted =
    data?.coreCompletedCount ??
    (data
      ? data.coreSpineEntries.filter(({ node }) =>
          node.has_code_challenge ? node.depth_level_norm >= 1.0 : node.depth_level_norm >= 0.75,
        ).length
      : 0)
  const specTotal = data?.specTotalCount ?? 27
  const specDone = data?.specCompletedCount ?? 0
  const specStarted = data?.specStartedCount ?? 0
  const isAllSeCompleted = Boolean(
    data &&
      (data.seRec?.status === 'completed' ||
        (coreTotal > 0 && coreCompleted >= coreTotal && specTotal > 0 && specDone >= specTotal)),
  )
  const preferredClusterSlug =
    activeGoalPath?.preferred_cluster_slug ?? data?.seRec?.preferred_cluster_slug ?? null
  const showPhase1Transition = Boolean(
    data &&
      !isAllSeCompleted &&
      data.sePhase === 'specialization' &&
      !phase1Dismissed &&
      !preferredClusterSlug &&
      (specStarted === 0 || Boolean(data.seRec?.se_phase1_transition_pending)),
  )
  const isPhase2Locked = data?.sePhase === 'core_spine'
  const coreRemaining = Math.max(0, coreTotal - coreDone)
  const activeClusterItems =
    data && activeCluster !== 'core' ? data.clusterNodes[activeCluster] ?? [] : []
  const isActiveClusterDone =
    !isAllSeCompleted &&
    activeCluster !== 'core' &&
    activeClusterItems.length > 0 &&
    activeClusterItems.every((n) => (n.has_code_challenge ? n.depth_level_norm >= 1.0 : n.depth_level_norm >= 0.75))
  const nextIncompleteCluster = data
    ? SE_CLUSTER_ORDER.find((cSlug) => {
        if (cSlug === activeCluster) return false
        const items = data.clusterNodes[cSlug]
        return items.length > 0 && items.some((n) => (n.has_code_challenge ? n.depth_level_norm < 1.0 : n.depth_level_norm < 0.75))
      }) ?? null
    : null

  return (
    <section className="w-full pb-8 space-y-5" data-testid="se-adaptive-roadmap-page">
      {/* Header */}
      <div className="pl-bento-shell p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={onBackToHub}
            className="lg:hidden inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-container-low hover:bg-surface-container text-xs font-semibold text-on-surface-variant cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Quay lại</span>
          </button>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-headline font-semibold text-2xl sm:text-[28px] text-on-surface tracking-tight">
              Lộ trình Kỹ sư Phần mềm Toàn diện
            </h1>
            <span className="px-2.5 py-0.5 rounded-full bg-primary-container text-on-primary-container text-[11px] font-semibold">
              {data?.sePhase === 'specialization' ? 'Pha 2 · Mở rộng chuyên sâu' : 'Pha 1 · Nền tảng Core Spine'}
            </span>
          </div>
          {data && (
            <p className="text-xs text-on-surface-variant">
              Tổng cộng {data.totalUniqueNodes} chủ đề trên 5 chuyên ngành · Đã vững {coreDone}/{coreTotal} nền tảng chung &amp; hoàn thành {specDone}/{specTotal} chuyên sâu.
            </p>
          )}
        </div>

        <div className="inline-flex rounded-full bg-surface-container-low p-1 border border-outline-variant shrink-0 self-start lg:self-auto">
          <button
            type="button"
            onClick={() => {
              if (viewMode !== 'cards') {
                setViewMode('cards')
                setPanelSwitchCount((c) => c + 1)
              }
            }}
            data-testid="se-view-cards-btn"
            className={`pl-press inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
              viewMode === 'cards' ? 'bg-brand text-on-brand' : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <List className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Giáo trình</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (viewMode !== 'dag') {
                setViewMode('dag')
                setPanelSwitchCount((c) => c + 1)
              }
            }}
            data-testid="se-view-dag-btn"
            className={`pl-press inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
              viewMode === 'dag' ? 'bg-brand text-on-brand' : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sơ đồ DAG</span>
          </button>
        </div>
      </div>

      {loading && (
        <PortalTransitionLoader
          variant="inline"
          message="Plumi đang tải lộ trình SE Toàn diện..."
          subtitle="Tổng hợp 6 nền tảng Core Spine và tiến độ 5 cụm chuyên sâu."
        />
      )}

      {!loading && errorMessage && (
        <StatusAlertBanner variant="error" message={errorMessage} onRetry={refetch} />
      )}

      {!loading && !errorMessage && data && (
        <>
          {isLockedByOtherGoal && activeGoalPath && (
            <RoadmapGoalLockBanner
              activeDomainSlug={activeGoalPath.domain_slug}
              domainTitle="Lộ trình Kỹ sư Phần mềm Toàn diện"
              onBackToHub={onBackToHub}
              onRequestSwitchGoal={() => onChooseGoal?.('se_adaptive')}
            />
          )}

          {/* 2-Phase Progress Card */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className={`pl-bento-card p-5 space-y-2.5 ${data.sePhase === 'core_spine' ? 'border-brand/45' : ''}`}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                  <h2 className="text-sm font-semibold text-on-surface">
                    Pha 1 · Nền tảng Dùng chung (Core Spine)
                  </h2>
                </div>
                <span className="font-mono text-xs font-semibold text-primary tabular-nums">
                  {coreDone}/{coreTotal} vững
                </span>
              </div>
              <ProgressBar
                ratio={
                  coreTotal > 0
                    ? data.sePhase === 'specialization'
                      ? 1
                      : Math.min(
                          0.999,
                          data.coreSpineEntries.reduce(
                            (sum, e) => sum + Math.min(1, Math.max(0, e.node.depth_level_norm) / 0.75),
                            0,
                          ) / coreTotal,
                        )
                    : 0
                }
                heightClass="h-2"
              />
              <p className="text-xs text-on-surface-variant">
                Gồm 6 trụ cột chung: Internet, OS, HTTP, SQL/RDBMS, Docker &amp; REST API.
              </p>
            </div>

            <div className={`pl-bento-card p-5 space-y-2.5 ${data.sePhase === 'specialization' ? 'border-brand/45' : ''}`}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-secondary shrink-0" aria-hidden="true" />
                  <h2 className="text-sm font-semibold text-on-surface">
                    Pha 2 · Mở rộng Chuyên sâu (5 Cụm)
                  </h2>
                </div>
                <span className="font-mono text-xs font-semibold text-secondary tabular-nums">
                  {specDone}/{specTotal} xong
                </span>
              </div>
              <ProgressBar ratio={specTotal > 0 ? specDone / specTotal : 0} heightClass="h-2" colorClass="bg-secondary" />
              <p className="text-xs text-on-surface-variant">
                {data.sePhase === 'core_spine'
                  ? 'Hoàn thành 6/6 Core Spine để AI tự động định hướng cụm chuyên sâu hợp nhất.'
                  : 'Hệ thống đang mở tự do 5 cụm và ưu tiên gợi ý theo năng lực thực tế.'}
              </p>
            </div>
          </div>

          {/* Core Spine Placement Banner (only shown if unplaced & untouched) */}
          {!isLockedByOtherGoal &&
            !placementDismissed &&
            !data.sePlacementCompleted &&
            data.coreSpineEntries.every((e) => e.node.depth_level_norm < 0.25 && !e.node.playbook_completed) && (
              <AdaptivePlacementCtaBanner
                domainTitle="6 nền tảng Core Spine"
                onStartPlacement={() => onStartPlacement('se_adaptive')}
                onSkipPlacement={() => void handleSkipPlacement()}
                skipping={skippingPlacement}
              />
            )}

          {/* 100% SE Celebration, Phase 1 -> Phase 2 Transition, OR Next Mission Banner */}
          {isAllSeCompleted ? (
            <DomainMasteryCelebrationCard
              domainTitle="Kỹ sư Phần mềm Toàn diện"
              totalNodes={data.totalUniqueNodes}
              masteredCount={coreCompleted + specDone}
              onChooseNextGoal={() => (onChooseGoal ? onChooseGoal() : onBackToHub())}
              onOpenHub={onBackToHub}
            />
          ) : showPhase1Transition && !isLockedByOtherGoal ? (
            <SePhase1TransitionCard
              advisor={data.advisor}
              onSelectFocusCluster={(dSlug) => {
                void onSelectFocusCluster?.(dSlug)
                if ((SE_CLUSTER_ORDER as readonly string[]).includes(dSlug)) {
                  setActiveCluster(dSlug as SeClusterKey)
                  setPanelSwitchCount((c) => c + 1)
                }
                setPhase1Dismissed(true)
              }}
              onSelectGoal={onChooseGoal}
              onInspectCluster={(dSlug) => {
                if ((SE_CLUSTER_ORDER as readonly string[]).includes(dSlug)) {
                  setActiveCluster(dSlug as SeClusterKey)
                  setPanelSwitchCount((c) => c + 1)
                }
                setPhase1Dismissed(true)
              }}
              onDismiss={() => setPhase1Dismissed(true)}
            />
          ) : recAction && !isLockedByOtherGoal ? (
            <div className="pl-bento-dark-hero p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1 min-w-0">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-gold-accent">
                  <Compass className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Gợi ý tiếp theo · {MODE_LABELS[recAction.learning_mode] ?? recAction.learning_mode}</span>
                </span>
                <h3 className="text-base font-semibold text-on-brand leading-snug">
                  {recAction.title}
                </h3>
                <p className="text-xs text-on-brand-muted leading-relaxed">
                  {recAction.reason_vi}
                </p>
              </div>
              <SlideActionButton
                variant="lime"
                onClick={() => handleNavigateAction(recAction)}
                trailingIcon={<ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />}
                className="px-5 py-2.5 text-xs shrink-0"
              >
                Bắt đầu ngay
              </SlideActionButton>
            </div>
          ) : null}

          {/* Cluster Switcher Pills (PA 3: Soft-lock Phase 2 clusters during Phase 1) */}
          <SeRoadmapClusterTabs
            activeCluster={activeCluster}
            coreDone={coreDone}
            coreTotal={coreTotal}
            coreRemaining={coreRemaining}
            isPhase2Locked={Boolean(isPhase2Locked)}
            isActiveClusterDone={isActiveClusterDone}
            preferredClusterSlug={preferredClusterSlug}
            nextIncompleteCluster={nextIncompleteCluster}
            clusterNodes={data.clusterNodes}
            onSelectCluster={(next) => {
              setActiveCluster(next)
              setPanelSwitchCount((c) => c + 1)
            }}
            onPinFocusCluster={(cSlug) => void onSelectFocusCluster?.(cSlug)}
            onNotify={onNotify}
          />

          <div key={`${activeCluster}:${viewMode}`} className={panelSwitchCount > 0 ? 'pl-tab-panel-enter' : ''}>
          {viewMode === 'dag' ? (
            <RoadmapDagCanvas
              nodes={currentNodes}
              recommendedSlug={isLockedByOtherGoal ? undefined : recommendedSlug}
              focusNodeSlug={focusNodeSlug}
              onOpenPlaybook={(node) =>
                isLockedByOtherGoal && node.depth_level_norm < 0.75
                  ? onChooseGoal?.('se_adaptive')
                  : onOpenPlaybook(resolveDomainForNode(node.slug), node)
              }
              onStartDepthProbe={(slug) =>
                isLockedByOtherGoal ? onChooseGoal?.('se_adaptive') : onStartDepthProbe(resolveDomainForNode(slug), slug)
              }
              onStartCodeSandbox={(slug) =>
                isLockedByOtherGoal ? onChooseGoal?.('se_adaptive') : onStartCodeSandbox(resolveDomainForNode(slug), slug)
              }
              onStartReview={(slug) =>
                isLockedByOtherGoal ? onChooseGoal?.('se_adaptive') : onStartReview(resolveDomainForNode(slug), slug)
              }
            />
          ) : (
            <div className="space-y-6">
              {groupedByTier.map(([tier, tierNodes]) => (
                <div key={tier} className="space-y-3">
                  <h2 className="text-sm font-semibold text-on-surface">
                    Tầng {tier} · {tierNodes.length} chủ đề
                  </h2>
                  <div className="space-y-3">
                    {tierNodes.map((node) => (
                      <MultiDomainKgNodeCard
                        key={node.slug}
                        node={node}
                        isRecommended={!isLockedByOtherGoal && node.slug === recommendedSlug}
                        isFocused={node.slug === focusNodeSlug}
                        showGoalBadge={false}
                        isGoalLocked={isLockedByOtherGoal}
                        onOpenPlaybook={(n) =>
                          isLockedByOtherGoal && n.depth_level_norm < 0.75
                            ? onChooseGoal?.('se_adaptive')
                            : onOpenPlaybook(resolveDomainForNode(n.slug), n)
                        }
                        onStartDepthProbe={(slug) =>
                          isLockedByOtherGoal ? onChooseGoal?.('se_adaptive') : onStartDepthProbe(resolveDomainForNode(slug), slug)
                        }
                        onStartCodeSandbox={(slug) =>
                          isLockedByOtherGoal ? onChooseGoal?.('se_adaptive') : onStartCodeSandbox(resolveDomainForNode(slug), slug)
                        }
                        onStartReview={(slug) =>
                          isLockedByOtherGoal && node.depth_level_norm < 0.75
                            ? onChooseGoal?.('se_adaptive')
                            : onStartReview(resolveDomainForNode(slug), slug)
                        }
                        onFocusPrerequisite={handleFocusNode}
                        onRequestSwitchGoal={() => onChooseGoal?.('se_adaptive')}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
          </div>
        </>
      )}
    </section>
  )
}
