import { useEffect, useRef, useState } from 'react'
import {
  apiGetActiveLearningPath,
  apiGetDiscoveryStatus,
  apiGetDomains,
  apiGetGoalBlueprints,
  apiGetV2Recommendation,
  type DiscoveryStatusResponse,
} from '../api'
import { GoalChangeModal } from '../components/learner/GoalChangeModal'
import { LearnerFloatingRail, MobileOverviewNav } from '../components/learner/LearnerFloatingRail'
import { LearnerTopHeader } from '../components/learner/LearnerTopHeader'
import { NotificationPopover } from '../components/learner/NotificationPopover'
import { PlumiCompanionDock } from '../components/learner/PlumiCompanionDock'
import { LearnerSyncProgressBar, PortalTransitionLoader } from '../components/learner/PortalTransitionLoader'
import { StatusAlertBanner } from '../components/ui/StatusAlertBanner'
import { parseLearnerInternalUrl, type AssessmentSessionMode } from '../core/router'
import { getDomainDisplayName } from '../utils/learningUiFormatters'
import { setLearnerCacheScope } from '../utils/learnerQueryCache'
import { AdaptivePlacementPage } from '../pages/learner/AdaptivePlacementPage'
import { CodeSandboxPage } from '../pages/learner/CodeSandboxPage'
import { DepthProbePage } from '../pages/learner/DepthProbePage'
import { LessonPlaybookPage } from '../pages/learner/LessonPlaybookPage'
import { MultiDomainHubPage } from '../pages/learner/MultiDomainHubPage'
import { MultiDomainRoadmapPage } from '../pages/learner/MultiDomainRoadmapPage'
import { OnboardingDiscoveryPage } from '../pages/learner/OnboardingDiscoveryPage'
import { SeAdaptiveRoadmapPage } from '../pages/learner/SeAdaptiveRoadmapPage'
import type {
  ActiveLearningPathResponse,
  ActiveView,
  DomainRoadmapNode,
  DomainsListResponse,
  LearnerUser,
  SeGoalBlueprint,
  ToastType,
  UserLearningPathResponse,
  V2RecommendationResponse,
} from '../types'

interface LearnerAppShellProps {
  user: LearnerUser
  activeView: ActiveView
  domainSlug?: string
  conceptSlug?: string
  sessionMode?: AssessmentSessionMode
  blueprintSlug?: string
  skipInitialLoader?: boolean
  onInitialReady?: () => void
  onNavigate: (
    view: ActiveView,
    params?: {
      domainSlug?: string
      conceptSlug?: string
      sessionMode?: AssessmentSessionMode
      blueprintSlug?: string
    },
  ) => void
  onLogout: () => Promise<void>
  onNotify?: (message: string, type?: ToastType) => void
}

interface PortalBootstrapBundle {
  domainsData: DomainsListResponse
  blueprints: SeGoalBlueprint[]
  activePathRes: ActiveLearningPathResponse
  initialRec: V2RecommendationResponse | null
}

export function LearnerAppShell({
  user,
  activeView,
  domainSlug = 'backend',
  conceptSlug = 'net-internet',
  sessionMode = 'depth_probe',
  skipInitialLoader = false,
  onInitialReady,
  onNavigate,
  onLogout,
  onNotify,
}: LearnerAppShellProps) {
  // Scope learner SWR cache synchronously before child hooks read it on initial render.
  setLearnerCacheScope(user.id)
  const [playbookNode, setPlaybookNode] = useState<DomainRoadmapNode | null>(null)
  const [discoveryStatus, setDiscoveryStatus] = useState<DiscoveryStatusResponse | null>(null)
  const [bootstrapBundle, setBootstrapBundle] = useState<PortalBootstrapBundle | null>(null)
  const [activePathOverride, setActivePathOverride] = useState<ActiveLearningPathResponse | null>(null)
  const [bootstrapError, setBootstrapError] = useState<string | null>(null)
  const [retryBootstrapTick, setRetryBootstrapTick] = useState(0)
  const [portalReady, setPortalReady] = useState<boolean>(activeView !== 'domains' || skipInitialLoader)
  const [progressVersion, setProgressVersion] = useState(0)
  const [returnToSeRoadmap, setReturnToSeRoadmap] = useState(false)
  const [goalSwitchOpen, setGoalSwitchOpen] = useState(false)
  const [goalSwitchTarget, setGoalSwitchTarget] = useState<string | null>(null)
  const [isDesktopLg, setIsDesktopLg] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(min-width: 1024px)').matches
      : true,
  )
  const discoveryCheckedRef = useRef<string | null>(null)

  useEffect(() => {
    const mq = typeof window !== 'undefined' ? window.matchMedia?.('(min-width: 1024px)') : null
    if (!mq) return
    const onChange = (e: MediaQueryListEvent) => setIsDesktopLg(e.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  const handleProgressMutated = () => setProgressVersion((v) => v + 1)
  const markDiscovery = (key: 'skipped' | 'completed') =>
    setDiscoveryStatus((prev) => ({ ...(prev ?? { completed: false, skipped: false, profile: null }), [key]: true, should_prompt_discovery: false }))
  const applySavedGoal = (savedPath: UserLearningPathResponse, skipPlacement = false) => {
    const isSe = savedPath.path_mode === 'se_adaptive' || savedPath.goal_blueprint_slug === 'fresher-se-core'
    setReturnToSeRoadmap(isSe)
    setDiscoveryStatus((prev) => ({ ...(prev ?? { completed: false, skipped: false, profile: null }), skipped: prev?.completed ? prev.skipped : true, should_prompt_discovery: false }))
    const nextRes: ActiveLearningPathResponse = {
      has_active_goal: true,
      active_path: savedPath,
      se_placement_completed: skipPlacement && isSe ? true : Boolean(bootstrapBundle?.activePathRes?.se_placement_completed),
    }
    setActivePathOverride(nextRes)
    setBootstrapBundle((prev) => (prev ? { ...prev, activePathRes: nextRes, initialRec: null } : prev))
    handleProgressMutated()
  }

  const handleNavigateNextStep = (slug: string, mode: string, targetDomainSlug?: string) => {
    const dest = targetDomainSlug || domainSlug
    if (mode === 'Learn_New') return onNavigate('playbook', { domainSlug: dest, conceptSlug: slug })
    if (mode === 'Code_Practice') return onNavigate('code_sandbox', { domainSlug: dest, conceptSlug: slug })
    onNavigate('depth_probe', { domainSlug: dest, conceptSlug: slug, sessionMode: mode === 'Spaced_Review' ? 'spaced_review' : 'depth_probe' })
  }

  const activeViewRef = useRef(activeView)
  activeViewRef.current = activeView
  const onNavigateRef = useRef(onNavigate)
  onNavigateRef.current = onNavigate
  const skipInitialLoaderRef = useRef(skipInitialLoader)
  skipInitialLoaderRef.current = skipInitialLoader
  const onInitialReadyRef = useRef(onInitialReady)
  onInitialReadyRef.current = onInitialReady

  useEffect(() => {
    let active = true
    const startedAt = Date.now()
    const isInitialEnter = discoveryCheckedRef.current !== user.id
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
    const isTestEnv = import.meta.env?.MODE === 'test'
    const minTransitionMs = isInitialEnter && activeViewRef.current === 'domains' && !skipInitialLoaderRef.current && !isTestEnv && !prefersReducedMotion ? 320 : 0

    setBootstrapError(null)
    Promise.all([
      apiGetDiscoveryStatus(),
      apiGetDomains(),
      apiGetActiveLearningPath(),
      apiGetGoalBlueprints(),
    ])
      .then(async ([st, domainsRes, activePathRes, bpRes]) => {
        if (!active) return
        setDiscoveryStatus(st)
        const shouldRedirectDiscovery =
          activeViewRef.current === 'domains' &&
          discoveryCheckedRef.current !== user.id &&
          st.should_prompt_discovery

        discoveryCheckedRef.current = user.id

        if (shouldRedirectDiscovery) {
          setActivePathOverride(null)
          setBootstrapBundle({
            domainsData: domainsRes,
            blueprints: bpRes.blueprints,
            activePathRes,
            initialRec: null,
          })
          onNavigateRef.current('onboarding_discover')
          return
        }

        const activePath = activePathRes.active_path
        const isSeGoal =
          activePath?.path_mode === 'se_adaptive' ||
          activePath?.goal_blueprint_slug === 'fresher-se-core'
        const targetRecSlug = isSeGoal ? 'se_adaptive' : activePath?.domain_slug || null
        const initialRec = targetRecSlug
          ? await apiGetV2Recommendation(targetRecSlug).catch(() => null)
          : null
        if (!active) return
        setActivePathOverride(null)
        setBootstrapBundle({
          domainsData: domainsRes,
          blueprints: bpRes.blueprints,
          activePathRes,
          initialRec,
        })
      })
      .catch((err: unknown) => {
        if (!active) return
        setBootstrapError(
          err instanceof Error ? err.message : 'Không thể tải dữ liệu lộ trình học tập.',
        )
      })
      .finally(() => {
        if (!active) return
        const remaining = minTransitionMs - (Date.now() - startedAt)
        if (remaining > 0) {
          window.setTimeout(() => {
            if (active) { setPortalReady(true); onInitialReadyRef.current?.() }
          }, remaining)
        } else {
          setPortalReady(true)
          onInitialReadyRef.current?.()
        }
      })

    return () => {
      active = false
    }
  }, [user.id, progressVersion, retryBootstrapTick])

  const effectiveActivePathRes = activePathOverride ?? bootstrapBundle?.activePathRes ?? null
  const resolvedActivePath = effectiveActivePathRes?.active_path ?? null
  const domainsData = bootstrapBundle?.domainsData ?? null
  const domains = domainsData?.domains ?? []
  const isSeAdaptiveGoal =
    resolvedActivePath?.path_mode === 'se_adaptive' ||
    resolvedActivePath?.goal_blueprint_slug === 'fresher-se-core'
  const effectiveDomainSlug =
    activeView === 'domains' || activeView === 'onboarding_discover'
      ? (resolvedActivePath?.domain_slug ?? '')
      : domainSlug
  const recDomainSlug = isSeAdaptiveGoal ? 'se_adaptive' : effectiveDomainSlug

  const totalLearned =
    domainsData?.unique_learned_total ??
    domains.reduce((a, d) => a + d.user_summary.mastery_count + d.user_summary.deep_count + d.user_summary.applied_count + d.user_summary.surface_count, 0)
  const needsReviewTotal =
    domainsData?.unique_needs_review_total ??
    domains.reduce((a, d) => (isSeAdaptiveGoal || !resolvedActivePath?.domain_slug || d.slug === resolvedActivePath.domain_slug ? a + (d.user_summary.needs_review_count ?? 0) : a), 0)
  const isFocusView = ['playbook', 'depth_probe', 'code_sandbox', 'placement'].includes(activeView)
  const domainSummary = domains.find((d) => d.slug === effectiveDomainSlug)?.user_summary
  const domainLearnedCount = domainSummary ? domainSummary.surface_count + domainSummary.applied_count + domainSummary.deep_count + domainSummary.mastery_count : totalLearned
  const placementCompleted = Boolean(domainSummary?.placement_completed)
  const sePlacementCompleted = Boolean(effectiveActivePathRes?.se_placement_completed)
  const isLockedByOtherGoal = Boolean(activeView === 'domain_roadmap' && !isSeAdaptiveGoal && resolvedActivePath && resolvedActivePath.domain_slug !== domainSlug)
  const blueprints = bootstrapBundle?.blueprints ?? []
  const discoveryDismissed = Boolean(
    discoveryStatus?.completed || discoveryStatus?.skipped || resolvedActivePath,
  )
  const showFloatingRail = !isFocusView && isDesktopLg

  const navigateActiveRoadmap = () => {
    if (isSeAdaptiveGoal) {
      setReturnToSeRoadmap(true)
      onNavigate('se_roadmap')
      return
    }
    const dest = resolvedActivePath?.domain_slug || domains[0]?.slug
    if (dest) {
      setReturnToSeRoadmap(false)
      onNavigate('domain_roadmap', { domainSlug: dest })
    } else setGoalSwitchOpen(true)
  }
  const backToActiveRoadmap = () => (returnToSeRoadmap || isSeAdaptiveGoal ? onNavigate('se_roadmap') : onNavigate('domain_roadmap', { domainSlug }))

  const renderPlumi = (placement: 'rail' | 'topbar') => (
    <PlumiCompanionDock
      activeView={activeView}
      domainSlug={isSeAdaptiveGoal && activeView === 'se_roadmap' ? 'se_adaptive' : effectiveDomainSlug}
      conceptSlug={conceptSlug}
      recDomainSlug={recDomainSlug}
      activePath={resolvedActivePath}
      discoveryCompleted={Boolean(discoveryStatus?.completed || discoveryStatus?.skipped)}
      bootstrapSettled={discoveryStatus !== null}
      placementCompleted={placementCompleted}
      sePlacementCompleted={sePlacementCompleted}
      learnedCount={isSeAdaptiveGoal ? totalLearned : domainLearnedCount}
      needsReviewCount={needsReviewTotal}
      isLockedByOtherGoal={isLockedByOtherGoal}
      initialRec={bootstrapBundle?.initialRec ?? null}
      progressVersion={progressVersion}
      placement={placement}
      onNavigateNextStep={(cSlug, mode, targetDom) => handleNavigateNextStep(cSlug, mode, targetDom)}
      onOpenRoadmap={(dSlug) => (isSeAdaptiveGoal || dSlug === 'se_adaptive' ? onNavigate('se_roadmap') : onNavigate('domain_roadmap', { domainSlug: dSlug }))}
      onOpenHub={() => onNavigate('domains')}
      onStartDiscovery={() => onNavigate('onboarding_discover')}
      onStartPlacement={(dSlug) => onNavigate('placement', { domainSlug: dSlug })}
      onRequestSwitchGoal={(preferred) => {
        setGoalSwitchTarget(preferred ?? null)
        setGoalSwitchOpen(true)
      }}
      onProgressMutated={handleProgressMutated}
      onNotify={onNotify}
    />
  )

  if (!portalReady && activeView === 'domains') {
    return <PortalTransitionLoader />
  }

  const domainDisplay = domainSlug ? getDomainDisplayName(domainSlug) : ''
  const focusLabelMap: Partial<Record<ActiveView, string>> = {
    placement: 'Định vị Đầu vào',
    playbook: 'Lý thuyết Playbook',
    depth_probe: 'Đào sâu 5 tầng',
    code_sandbox: 'Thực hành Lab',
  }
  const focusPrefix = focusLabelMap[activeView]
  const focusContextLabel = focusPrefix ? `${focusPrefix}${domainDisplay ? ` · ${domainDisplay}` : ''}` : undefined

  const handleNotificationNavigateUrl = (url: string) => {
    const parsed = parseLearnerInternalUrl(url)
    if (parsed) onNavigate(parsed.view, { domainSlug: parsed.domainSlug, conceptSlug: parsed.conceptSlug, sessionMode: parsed.sessionMode, blueprintSlug: parsed.blueprintSlug })
  }

  const openGoalSwitch = () => {
    setGoalSwitchTarget(null)
    setGoalSwitchOpen(true)
  }

  return (
    <div data-portal="learner" className="min-h-screen bg-background text-on-surface font-sans antialiased flex flex-col overflow-x-clip w-full">
      <LearnerSyncProgressBar />
      <LearnerTopHeader
        user={user}
        isFocusView={isFocusView}
        showRailOnDesktop={showFloatingRail}
        focusContextLabel={focusContextLabel}
        needsReviewTotal={needsReviewTotal}
        totalLearned={totalLearned}
        progressVersion={progressVersion}
        plumiSlot={!showFloatingRail ? renderPlumi('topbar') : undefined}
        onNavigate={onNavigate}
        onLogout={onLogout}
      />

      <div className={`flex-1 w-full mx-auto flex gap-5 pb-12 ${isFocusView ? 'max-w-[1640px] px-4 sm:px-6 lg:px-8 pt-4' : 'max-w-[1560px] px-4 sm:px-6 lg:px-8 pt-3'}`}>
        {showFloatingRail && (
          <LearnerFloatingRail
            activeView={activeView}
            hasActiveGoal={Boolean(resolvedActivePath)}
            needsReviewTotal={needsReviewTotal}
            discoveryCompleted={discoveryDismissed}
            showGoalSwitch={blueprints.length > 0}
            plumiSlot={renderPlumi('rail')}
            notificationSlot={<NotificationPopover placement="rail" testId="rail-notifications-btn" hasLearnedAny={totalLearned > 0} refreshSignal={progressVersion} onNavigateRoadmap={(slug) => onNavigate('domain_roadmap', { domainSlug: slug })} onNavigateUrl={handleNotificationNavigateUrl} />}
            onNavigateHub={() => onNavigate('domains')}
            onNavigateRoadmap={navigateActiveRoadmap}
            onNavigateDiscovery={() => onNavigate('onboarding_discover')}
            onOpenGoalSwitch={openGoalSwitch}
            onLogout={onLogout}
          />
        )}

        <main className="flex-1 min-w-0 space-y-5">
          {!isFocusView && (
            <MobileOverviewNav activeView={activeView} needsReviewTotal={needsReviewTotal} discoveryCompleted={discoveryDismissed} showGoalSwitch={blueprints.length > 0} onNavigateHub={() => onNavigate('domains')} onNavigateRoadmap={navigateActiveRoadmap} onNavigateDiscovery={() => onNavigate('onboarding_discover')} onOpenGoalSwitch={openGoalSwitch} />
          )}
          <div key={`${activeView}:${domainSlug}:${conceptSlug}:${sessionMode}`} className="pl-view-enter space-y-5">
        {bootstrapError && activeView === 'domains' ? (
          <StatusAlertBanner
            variant="error"
            title="Không thể tải dữ liệu học tập"
            message={bootstrapError}
            onRetry={() => setRetryBootstrapTick((t) => t + 1)}
            data-testid="shell-bootstrap-error-banner"
          />
        ) : null}
        {!(bootstrapError && activeView === 'domains') && activeView === 'onboarding_discover' && (
          <OnboardingDiscoveryPage
            onSkipToHub={() => {
              markDiscovery('skipped')
              onNavigate('domains')
            }}
            onSelectBlueprintForPlacement={(dSlug, bpSlug) => {
              setReturnToSeRoadmap(dSlug === 'se_adaptive')
              onNavigate('placement', { domainSlug: dSlug, blueprintSlug: bpSlug })
            }}
            onOpenRoadmap={(dSlug) => {
              setReturnToSeRoadmap(dSlug === 'se_adaptive')
              if (dSlug === 'se_adaptive') onNavigate('se_roadmap')
              else onNavigate('domain_roadmap', { domainSlug: dSlug })
            }}
            onGoalSaved={(saved, opts) => applySavedGoal(saved, Boolean(opts?.skipPlacement))}
            onRequestSwitchGoal={(preferred) => {
              setGoalSwitchTarget(preferred ?? null)
              setGoalSwitchOpen(true)
            }}
            onDiscoveryCompleted={() => {
              markDiscovery('completed')
              handleProgressMutated()
            }}
          />
        )}

        {!(bootstrapError && activeView === 'domains') && activeView === 'domains' && (bootstrapBundle || !skipInitialLoader) && (
          <MultiDomainHubPage
            discoveryCompleted={Boolean(discoveryStatus?.completed || discoveryStatus?.skipped)}
            initialDomainsData={bootstrapBundle?.domainsData ?? null}
            initialBlueprints={bootstrapBundle?.blueprints ?? null}
            initialActivePathRes={effectiveActivePathRes}
            initialRec={bootstrapBundle?.initialRec ?? null}
            onGoalSaved={(saved) => applySavedGoal(saved)}
            onSelectDomainRoadmap={(slug) => { setReturnToSeRoadmap(false); onNavigate('domain_roadmap', { domainSlug: slug }) }}
            onOpenSeRoadmap={() => { setReturnToSeRoadmap(true); onNavigate('se_roadmap') }}
            onStartPlacement={(slug) => onNavigate('placement', { domainSlug: slug })}
            onStartDiscovery={() => onNavigate('onboarding_discover')}
            onNavigateNextStep={(dSlug, cSlug, mode) => handleNavigateNextStep(cSlug, mode, dSlug)}
            onStartReview={(dSlug, cSlug) =>
              onNavigate('depth_probe', {
                domainSlug: dSlug,
                conceptSlug: cSlug,
                sessionMode: 'spaced_review',
              })
            }
            onProgressMutated={handleProgressMutated}
            onNotify={onNotify}
          />
        )}

        {activeView === 'placement' && (
          <AdaptivePlacementPage
            domainSlug={domainSlug}
            onFinished={(slug) => {
              handleProgressMutated()
              if (slug === 'se_adaptive') { setReturnToSeRoadmap(true); onNavigate('se_roadmap') } else onNavigate('domain_roadmap', { domainSlug: slug })
            }}
            onSkipped={(slug) => {
              handleProgressMutated()
              if (slug === 'se_adaptive') { setReturnToSeRoadmap(true); onNavigate('se_roadmap') } else onNavigate('domain_roadmap', { domainSlug: slug })
            }}
            onBack={() => onNavigate('domains')}
          />
        )}

        {activeView === 'se_roadmap' && (
          <SeAdaptiveRoadmapPage
            progressVersion={progressVersion}
            onBackToHub={() => onNavigate('domains')}
            onStartPlacement={(dSlug) => onNavigate('placement', { domainSlug: dSlug })}
            onChooseGoal={(preferredDomain) => {
              setGoalSwitchTarget(preferredDomain ?? null)
              setGoalSwitchOpen(true)
            }}
            onOpenPlaybook={(dSlug, node) => { setReturnToSeRoadmap(true); setPlaybookNode(node); onNavigate('playbook', { domainSlug: dSlug, conceptSlug: node.slug }) }}
            onStartDepthProbe={(dSlug, cSlug) => { setReturnToSeRoadmap(true); onNavigate('depth_probe', { domainSlug: dSlug, conceptSlug: cSlug, sessionMode: 'depth_probe' }) }}
            onStartCodeSandbox={(dSlug, cSlug) => { setReturnToSeRoadmap(true); onNavigate('code_sandbox', { domainSlug: dSlug, conceptSlug: cSlug }) }}
            onStartReview={(dSlug, cSlug) => { setReturnToSeRoadmap(true); onNavigate('depth_probe', { domainSlug: dSlug, conceptSlug: cSlug, sessionMode: 'spaced_review' }) }}
            onProgressMutated={handleProgressMutated}
            onNotify={onNotify}
          />
        )}

        {activeView === 'domain_roadmap' && (
          <MultiDomainRoadmapPage
            domainSlug={domainSlug}
            progressVersion={progressVersion}
            onBackToHub={() => onNavigate('domains')}
            onSwitchDomain={(slug) => onNavigate('domain_roadmap', { domainSlug: slug })}
            onProgressMutated={handleProgressMutated}
            onNotify={onNotify}
            onStartPlacement={(dSlug) => onNavigate('placement', { domainSlug: dSlug })}
            onOpenPlaybook={(dSlug, node) => {
              setPlaybookNode(node)
              onNavigate('playbook', { domainSlug: dSlug, conceptSlug: node.slug })
            }}
            onStartDepthProbe={(dSlug, cSlug) => onNavigate('depth_probe', { domainSlug: dSlug, conceptSlug: cSlug, sessionMode: 'depth_probe' })}
            onStartCodeSandbox={(dSlug, cSlug) => onNavigate('code_sandbox', { domainSlug: dSlug, conceptSlug: cSlug })}
            onStartReview={(dSlug, cSlug) => onNavigate('depth_probe', { domainSlug: dSlug, conceptSlug: cSlug, sessionMode: 'spaced_review' })}
          />
        )}

        {activeView === 'playbook' && (
          <LessonPlaybookPage
            domainSlug={domainSlug}
            conceptSlug={conceptSlug}
            initialNode={playbookNode?.slug === conceptSlug ? playbookNode : null}
            onBackToRoadmap={backToActiveRoadmap}
            onStartDepthProbe={(cSlug) => onNavigate('depth_probe', { domainSlug, conceptSlug: cSlug, sessionMode: 'depth_probe' })}
            onStartCodeSandbox={(cSlug) => onNavigate('code_sandbox', { domainSlug, conceptSlug: cSlug })}
            onProgressMutated={handleProgressMutated}
          />
        )}

        {activeView === 'depth_probe' && (
          <DepthProbePage
            domainSlug={domainSlug}
            recDomainSlug={recDomainSlug}
            conceptSlug={conceptSlug}
            sessionMode={sessionMode}
            onBackToRoadmap={backToActiveRoadmap}
            onOpenHub={() => onNavigate('domains')}
            onOpenConceptPlaybook={(cSlug) => onNavigate('playbook', { domainSlug, conceptSlug: cSlug })}
            onStartCodeSandbox={(cSlug) => onNavigate('code_sandbox', { domainSlug, conceptSlug: cSlug })}
            onNavigateNextStep={(cSlug, mode, targetDom) => handleNavigateNextStep(cSlug, mode, targetDom)}
            onProgressMutated={handleProgressMutated}
            onNotify={onNotify}
          />
        )}

        {activeView === 'code_sandbox' && (
          <CodeSandboxPage
            domainSlug={domainSlug}
            recDomainSlug={recDomainSlug}
            conceptSlug={conceptSlug}
            onBackToRoadmap={backToActiveRoadmap}
            onChooseNextGoal={() => {
              setGoalSwitchTarget(null)
              setGoalSwitchOpen(true)
            }}
            onOpenHub={() => onNavigate('domains')}
            onOpenConceptPlaybook={(cSlug) => onNavigate('playbook', { domainSlug, conceptSlug: cSlug })}
            onStartDepthProbe={(cSlug) => onNavigate('depth_probe', { domainSlug, conceptSlug: cSlug, sessionMode: 'depth_probe' })}
            onNavigateNextStep={(cSlug, mode, targetDom) => handleNavigateNextStep(cSlug, mode, targetDom)}
            onProgressMutated={handleProgressMutated}
            onNotify={onNotify}
          />
        )}
          </div>
        </main>
      </div>

      {blueprints.length > 0 && (
        <GoalChangeModal
          open={goalSwitchOpen}
          blueprints={blueprints}
          currentDomainSlug={resolvedActivePath?.domain_slug}
          currentBlueprintSlug={resolvedActivePath?.goal_blueprint_slug}
          initialDomainSlug={goalSwitchTarget}
          currentWeeklyMinutes={resolvedActivePath?.weekly_minutes}
          onClose={() => {
            setGoalSwitchOpen(false)
            setGoalSwitchTarget(null)
          }}
          onSaved={(saved) => {
            setGoalSwitchOpen(false)
            setGoalSwitchTarget(null)
            applySavedGoal(saved)
            onNotify?.('Đã cập nhật mục tiêu chính thành công.', 'success')
            if (saved.path_mode === 'se_adaptive' || saved.goal_blueprint_slug === 'fresher-se-core') onNavigate('se_roadmap')
            else if (saved.domain_slug) onNavigate('domain_roadmap', { domainSlug: saved.domain_slug })
          }}
        />
      )}
    </div>
  )
}
