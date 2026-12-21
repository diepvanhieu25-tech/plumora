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
import { LearnerHeaderAccountMenu } from '../components/learner/LearnerHeaderAccountMenu'
import { NotificationPopover } from '../components/learner/NotificationPopover'
import { PlumiCompanionDock } from '../components/learner/PlumiCompanionDock'
import { PortalTransitionLoader } from '../components/learner/PortalTransitionLoader'
import { StatusAlertBanner } from '../components/ui/StatusAlertBanner'
import { parseRoute, type AssessmentSessionMode } from '../core/router'
import { useAsyncQuery } from '../hooks/useAsyncQuery'
import { AdaptivePlacementPage } from '../pages/learner/AdaptivePlacementPage'
import { CodeSandboxPage } from '../pages/learner/CodeSandboxPage'
import { DepthProbePage } from '../pages/learner/DepthProbePage'
import { LessonPlaybookPage } from '../pages/learner/LessonPlaybookPage'
import { MultiDomainHubPage } from '../pages/learner/MultiDomainHubPage'
import { MultiDomainRoadmapPage } from '../pages/learner/MultiDomainRoadmapPage'
import { OnboardingDiscoveryPage } from '../pages/learner/OnboardingDiscoveryPage'
import type {
  ActiveLearningPathResponse,
  ActiveView,
  DomainRoadmapNode,
  DomainsListResponse,
  LearnerUser,
  SeGoalBlueprint,
  ToastType,
  V2RecommendationResponse,
} from '../types'

interface LearnerAppShellProps {
  user: LearnerUser
  activeView: ActiveView
  domainSlug?: string
  conceptSlug?: string
  sessionMode?: AssessmentSessionMode
  blueprintSlug?: string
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
  onNavigate,
  onLogout,
  onNotify,
}: LearnerAppShellProps) {
  const [playbookNode, setPlaybookNode] = useState<DomainRoadmapNode | null>(null)
  const [discoveryStatus, setDiscoveryStatus] = useState<DiscoveryStatusResponse | null>(null)
  const [bootstrapBundle, setBootstrapBundle] = useState<PortalBootstrapBundle | null>(null)
  const [bootstrapError, setBootstrapError] = useState<string | null>(null)
  const [retryBootstrapTick, setRetryBootstrapTick] = useState(0)
  const [portalReady, setPortalReady] = useState<boolean>(activeView !== 'domains')
  const [progressVersion, setProgressVersion] = useState(0)
  const [goalSwitchOpen, setGoalSwitchOpen] = useState(false)
  const [goalSwitchTarget, setGoalSwitchTarget] = useState<string | null>(null)
  const discoveryCheckedRef = useRef<string | null>(null)

  const handleProgressMutated = () => setProgressVersion((v) => v + 1)
  const markDiscovery = (key: 'skipped' | 'completed') =>
    setDiscoveryStatus((prev) => ({
      ...(prev ?? { completed: false, skipped: false, profile: null }),
      [key]: true,
      should_prompt_discovery: false,
    }))

  const handleNavigateNextStep = (slug: string, mode: string, targetDomainSlug?: string) => {
    const dest = targetDomainSlug || domainSlug
    if (mode === 'Learn_New') return onNavigate('playbook', { domainSlug: dest, conceptSlug: slug })
    if (mode === 'Code_Practice') return onNavigate('code_sandbox', { domainSlug: dest, conceptSlug: slug })
    const sMode: AssessmentSessionMode = mode === 'Spaced_Review' ? 'spaced_review' : 'depth_probe'
    onNavigate('depth_probe', { domainSlug: dest, conceptSlug: slug, sessionMode: sMode })
  }

  const activeViewRef = useRef(activeView)
  activeViewRef.current = activeView
  const onNavigateRef = useRef(onNavigate)
  onNavigateRef.current = onNavigate

  useEffect(() => {
    let active = true
    const startedAt = Date.now()
    const isInitialEnter = discoveryCheckedRef.current !== user.id
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
    const isTestEnv = import.meta.env?.MODE === 'test'
    const minTransitionMs = isInitialEnter && activeViewRef.current === 'domains' && !isTestEnv && !prefersReducedMotion ? 320 : 0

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
            if (active) setPortalReady(true)
          }, remaining)
        } else {
          setPortalReady(true)
        }
      })

    return () => {
      active = false
    }
  }, [user.id, progressVersion, retryBootstrapTick])

  const { data: activePathFallback } = useAsyncQuery(
    (signal) => apiGetActiveLearningPath(signal),
    [user.id, progressVersion, retryBootstrapTick],
  )
  const resolvedActivePath =
    activePathFallback?.active_path ?? bootstrapBundle?.activePathRes?.active_path ?? null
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
    domains.reduce(
      (a, d) =>
        a + d.user_summary.mastery_count + d.user_summary.deep_count + d.user_summary.applied_count + d.user_summary.surface_count,
      0,
    )
  const needsReviewTotal =
    domainsData?.unique_needs_review_total ??
    domains.reduce(
      (a, d) =>
        isSeAdaptiveGoal || !resolvedActivePath?.domain_slug || d.slug === resolvedActivePath.domain_slug
          ? a + (d.user_summary.needs_review_count ?? 0)
          : a,
      0,
    )
  const isFocusView =
    activeView === 'playbook' ||
    activeView === 'depth_probe' ||
    activeView === 'code_sandbox' ||
    activeView === 'placement'
  const activeDomainObj = domains.find((d) => d.slug === effectiveDomainSlug)
  const domainSummary = activeDomainObj?.user_summary
  const domainLearnedCount = domainSummary
    ? domainSummary.surface_count +
      domainSummary.applied_count +
      domainSummary.deep_count +
      domainSummary.mastery_count
    : totalLearned
  const placementCompleted = Boolean(domainSummary?.placement_completed)
  const isLockedByOtherGoal = Boolean(
    activeView === 'domain_roadmap' &&
      !isSeAdaptiveGoal &&
      resolvedActivePath &&
      resolvedActivePath.domain_slug !== domainSlug,
  )
  const blueprints = bootstrapBundle?.blueprints ?? []

  if (!portalReady && activeView === 'domains') {
    return <PortalTransitionLoader />
  }

  return (
    <div
      data-portal="learner"
      className="min-h-screen bg-background text-on-surface font-sans antialiased flex flex-col overflow-x-clip w-full"
    >
      {/* Calm Technical Navigation Header */}
      <header className="w-full bg-white/95 backdrop-blur-md border-b border-outline-variant sticky top-0 z-30">
        <div
          className={`${
            isFocusView ? 'max-w-[1640px]' : 'max-w-[1520px]'
          } mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3`}
        >
          <div className="flex items-center gap-4 sm:gap-6 min-w-0">
            <button
              type="button"
              onClick={() => onNavigate('domains')}
              data-testid="header-home-logo-btn"
              className="flex items-center gap-2.5 text-left cursor-pointer group shrink-0"
              title="Về Trung tâm Học tập Plumora"
            >
              <img
                src="/logo_main.webp"
                alt="Plumora"
                className="w-8 h-8 rounded-lg object-contain shrink-0"
              />
              <span className="font-headline font-bold text-lg tracking-tight text-on-surface group-hover:text-primary transition-colors">
                Plumora
              </span>
              <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-md bg-primary/10 text-primary text-[11px] font-semibold">
                Learn
              </span>
            </button>

            {!discoveryStatus?.completed && (
              <nav aria-label="Điều hướng học tập" className="hidden md:flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onNavigate('onboarding_discover')}
                  className={`px-4 py-1.5 rounded-full text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                    activeView === 'onboarding_discover'
                      ? 'bg-primary-container text-on-primary-container font-semibold'
                      : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'
                  }`}
                  data-testid="nav-discovery-btn"
                >
                  Chẩn đoán
                </button>
              </nav>
            )}
          </div>

          <div className="flex items-center gap-2">
            <NotificationPopover
              hasLearnedAny={totalLearned > 0}
              refreshSignal={progressVersion}
              onNavigateRoadmap={(slug) => onNavigate('domain_roadmap', { domainSlug: slug })}
              onNavigateUrl={(url) => {
                if (!url.startsWith('/') || url.startsWith('//')) return
                const [pathname, search = ''] = url.split('?')
                const parsed = parseRoute(pathname, search ? `?${search}` : '')
                if (parsed.portal === 'learner') {
                  onNavigate(parsed.view, {
                    domainSlug: parsed.domainSlug,
                    conceptSlug: parsed.conceptSlug,
                    sessionMode: parsed.sessionMode,
                    blueprintSlug: parsed.blueprintSlug,
                  })
                }
              }}
            />

            <LearnerHeaderAccountMenu
              user={user}
              isFocusView={isFocusView}
              onNavigate={(view) => onNavigate(view)}
              onLogout={onLogout}
            />
          </div>
        </div>
      </header>

      <main
        className={`flex-1 w-full mx-auto pb-24 ${
          isFocusView ? 'max-w-[1640px] px-4 sm:px-6 lg:px-8 pt-5' : 'max-w-[1520px] px-4 sm:px-6 lg:px-8 pt-6'
        }`}
      >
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
            onSelectBlueprintForPlacement={(dSlug, bpSlug) =>
              onNavigate('placement', { domainSlug: dSlug, blueprintSlug: bpSlug })
            }
            onOpenRoadmap={(dSlug) => onNavigate('domain_roadmap', { domainSlug: dSlug })}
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

        {!(bootstrapError && activeView === 'domains') && activeView === 'domains' && (
          <MultiDomainHubPage
            discoveryCompleted={Boolean(discoveryStatus?.completed || discoveryStatus?.skipped)}
            initialDomainsData={bootstrapBundle?.domainsData ?? null}
            initialBlueprints={bootstrapBundle?.blueprints ?? null}
            initialActivePathRes={bootstrapBundle?.activePathRes ?? null}
            initialRec={bootstrapBundle?.initialRec ?? null}
            onSelectDomainRoadmap={(slug) => onNavigate('domain_roadmap', { domainSlug: slug })}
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
          />
        )}

        {activeView === 'placement' && (
          <AdaptivePlacementPage
            domainSlug={domainSlug}
            onFinished={(slug) => {
              handleProgressMutated()
              onNavigate('domain_roadmap', { domainSlug: slug })
            }}
            onBack={() => onNavigate('domains')}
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
            onStartDepthProbe={(dSlug, cSlug) =>
              onNavigate('depth_probe', {
                domainSlug: dSlug,
                conceptSlug: cSlug,
                sessionMode: 'depth_probe',
              })
            }
            onStartCodeSandbox={(dSlug, cSlug) =>
              onNavigate('code_sandbox', { domainSlug: dSlug, conceptSlug: cSlug })
            }
            onStartReview={(dSlug, cSlug) =>
              onNavigate('depth_probe', {
                domainSlug: dSlug,
                conceptSlug: cSlug,
                sessionMode: 'spaced_review',
              })
            }
          />
        )}

        {activeView === 'playbook' && (
          <LessonPlaybookPage
            domainSlug={domainSlug}
            conceptSlug={conceptSlug}
            initialNode={playbookNode?.slug === conceptSlug ? playbookNode : null}
            onBackToRoadmap={() => onNavigate('domain_roadmap', { domainSlug })}
            onStartDepthProbe={(cSlug) =>
              onNavigate('depth_probe', {
                domainSlug,
                conceptSlug: cSlug,
                sessionMode: 'depth_probe',
              })
            }
            onStartCodeSandbox={(cSlug) =>
              onNavigate('code_sandbox', { domainSlug, conceptSlug: cSlug })
            }
            onProgressMutated={handleProgressMutated}
          />
        )}

        {activeView === 'depth_probe' && (
          <DepthProbePage
            domainSlug={domainSlug}
            recDomainSlug={recDomainSlug}
            conceptSlug={conceptSlug}
            sessionMode={sessionMode}
            onBackToRoadmap={() => onNavigate('domain_roadmap', { domainSlug })}
            onOpenHub={() => onNavigate('domains')}
            onOpenConceptPlaybook={(cSlug) =>
              onNavigate('playbook', { domainSlug, conceptSlug: cSlug })
            }
            onStartCodeSandbox={(cSlug) =>
              onNavigate('code_sandbox', { domainSlug, conceptSlug: cSlug })
            }
            onNavigateNextStep={(cSlug, mode, targetDom) =>
              handleNavigateNextStep(cSlug, mode, targetDom)
            }
            onProgressMutated={handleProgressMutated}
            onNotify={onNotify}
          />
        )}

        {activeView === 'code_sandbox' && (
          <CodeSandboxPage
            domainSlug={domainSlug}
            recDomainSlug={recDomainSlug}
            conceptSlug={conceptSlug}
            onBackToRoadmap={() => onNavigate('domain_roadmap', { domainSlug })}
            onOpenHub={() => onNavigate('domains')}
            onOpenConceptPlaybook={(cSlug) =>
              onNavigate('playbook', { domainSlug, conceptSlug: cSlug })
            }
            onStartDepthProbe={(cSlug) =>
              onNavigate('depth_probe', {
                domainSlug,
                conceptSlug: cSlug,
                sessionMode: 'depth_probe',
              })
            }
            onNavigateNextStep={(cSlug, mode, targetDom) =>
              handleNavigateNextStep(cSlug, mode, targetDom)
            }
            onProgressMutated={handleProgressMutated}
            onNotify={onNotify}
          />
        )}
      </main>

      <PlumiCompanionDock
        activeView={activeView}
        domainSlug={effectiveDomainSlug}
        conceptSlug={conceptSlug}
        recDomainSlug={recDomainSlug}
        activePath={resolvedActivePath}
        discoveryCompleted={Boolean(discoveryStatus?.completed || discoveryStatus?.skipped)}
        bootstrapSettled={discoveryStatus !== null}
        placementCompleted={placementCompleted}
        learnedCount={domainLearnedCount}
        needsReviewCount={needsReviewTotal}
        isLockedByOtherGoal={isLockedByOtherGoal}
        initialRec={bootstrapBundle?.initialRec ?? null}
        progressVersion={progressVersion}
        onNavigateNextStep={(cSlug, mode, targetDom) => handleNavigateNextStep(cSlug, mode, targetDom)}
        onOpenRoadmap={(dSlug) => onNavigate('domain_roadmap', { domainSlug: dSlug })}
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
            handleProgressMutated()
            onNotify?.('Đã cập nhật mục tiêu chính thành công.', 'success')
            if (saved.domain_slug) {
              onNavigate('domain_roadmap', { domainSlug: saved.domain_slug })
            }
          }}
        />
      )}
    </div>
  )
}
