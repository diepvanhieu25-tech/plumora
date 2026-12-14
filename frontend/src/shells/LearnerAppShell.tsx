import { useEffect, useRef, useState } from 'react'
import { LogOut } from 'lucide-react'
import { apiGetDiscoveryStatus, apiGetDomains, type DiscoveryStatusResponse } from '../api'
import { NotificationPopover } from '../components/learner/NotificationPopover'
import { useAsyncQuery } from '../hooks/useAsyncQuery'
import { AdaptivePlacementPage } from '../pages/learner/AdaptivePlacementPage'
import { CodeSandboxPage } from '../pages/learner/CodeSandboxPage'
import { DepthProbePage } from '../pages/learner/DepthProbePage'
import { LessonPlaybookPage } from '../pages/learner/LessonPlaybookPage'
import { MultiDomainHubPage } from '../pages/learner/MultiDomainHubPage'
import { MultiDomainRoadmapPage } from '../pages/learner/MultiDomainRoadmapPage'
import { OnboardingDiscoveryPage } from '../pages/learner/OnboardingDiscoveryPage'
import { parseRoute, type AssessmentSessionMode } from '../core/router'
import type { ActiveView, DomainRoadmapNode, LearnerUser, ToastType } from '../types'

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
  const [progressVersion, setProgressVersion] = useState(0)
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false)
  const discoveryCheckedRef = useRef<string | null>(null)

  const handleProgressMutated = () => setProgressVersion((v) => v + 1)

  const handleNavigateNextStep = (slug: string, mode: string) => {
    if (mode === 'Learn_New') {
      onNavigate('playbook', { domainSlug, conceptSlug: slug })
    } else if (mode === 'Code_Practice') {
      onNavigate('code_sandbox', { domainSlug, conceptSlug: slug })
    } else if (mode === 'Spaced_Review') {
      onNavigate('depth_probe', { domainSlug, conceptSlug: slug, sessionMode: 'spaced_review' })
    } else {
      onNavigate('depth_probe', { domainSlug, conceptSlug: slug, sessionMode: 'depth_probe' })
    }
  }

  const activeViewRef = useRef(activeView)
  activeViewRef.current = activeView
  const onNavigateRef = useRef(onNavigate)
  onNavigateRef.current = onNavigate

  useEffect(() => {
    let active = true
    void apiGetDiscoveryStatus()
      .then((st) => {
        if (!active) return
        setDiscoveryStatus(st)
        if (
          activeViewRef.current === 'domains' &&
          discoveryCheckedRef.current !== user.id &&
          st.should_prompt_discovery
        ) {
          discoveryCheckedRef.current = user.id
          onNavigateRef.current('onboarding_discover')
        } else {
          discoveryCheckedRef.current = user.id
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [user.id, progressVersion])

  const { data: domainsData } = useAsyncQuery(
    (signal) => apiGetDomains(signal),
    [user.id, progressVersion],
  )
  const domains = domainsData?.domains ?? []
  const totalLearned =
    domainsData?.unique_learned_total ??
    domains.reduce(
      (acc, d) =>
        acc +
        d.user_summary.mastery_count +
        d.user_summary.deep_count +
        d.user_summary.applied_count +
        d.user_summary.surface_count,
      0,
    )
  const isFocusView =
    activeView === 'playbook' ||
    activeView === 'depth_probe' ||
    activeView === 'code_sandbox' ||
    activeView === 'placement'

  return (
    <div
      data-portal="learner"
      className="min-h-screen bg-background text-on-surface font-sans antialiased flex flex-col overflow-x-hidden w-full"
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
              className="flex items-center text-left cursor-pointer group shrink-0"
              title="Về Trung tâm Học tập Plumora"
            >
              <img
                src="/logo_text.webp"
                alt="Plumora"
                className="hidden sm:block h-9 w-auto object-contain shrink-0"
              />
              <img
                src="/logo_main.webp"
                alt="Plumora"
                className="sm:hidden w-9 h-9 object-contain shrink-0"
              />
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

            <div className="relative flex items-center gap-1.5 pl-1.5 sm:pl-2 border-l border-outline-variant">
              <div className="flex items-center gap-1.5 bg-surface-container-low px-3 py-1.5 rounded-full max-w-[96px] sm:max-w-[165px]">
                <span className="w-2 h-2 rounded-full bg-primary-fixed-dim shrink-0" />
                <span
                  className="text-xs font-medium text-on-surface truncate"
                  data-testid="active-username"
                >
                  {user.display_name || user.username}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (isFocusView) {
                    setConfirmLogoutOpen((prev) => !prev)
                  } else {
                    void onLogout()
                  }
                }}
                className="inline-flex items-center justify-center gap-1.5 h-8 px-2 md:px-2.5 text-outline hover:text-error rounded-lg hover:bg-error-container/40 transition-colors cursor-pointer text-xs font-medium"
                title="Đăng xuất"
                data-testid="logout-btn"
                aria-label="Đăng xuất khỏi tài khoản"
                aria-expanded={isFocusView ? confirmLogoutOpen : undefined}
              >
                <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="hidden md:inline">Thoát</span>
              </button>

              {confirmLogoutOpen && isFocusView && (
                <div
                  role="dialog"
                  aria-label="Xác nhận đăng xuất"
                  data-testid="logout-confirm-popover"
                  className="absolute right-0 top-full mt-2 w-64 rounded-xl border border-outline-variant bg-surface-bright shadow-lg p-3.5 space-y-2.5 z-50"
                >
                  <p className="text-xs font-semibold text-on-surface">
                    Bạn đang trong phiên học tập trung
                  </p>
                  <p className="text-[11px] text-on-surface-variant leading-relaxed">
                    Xác nhận đăng xuất ngay? Các nội dung chưa bấm nộp sẽ không được lưu.
                  </p>
                  <div className="flex items-center justify-end gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => setConfirmLogoutOpen(false)}
                      className="px-2.5 py-1.5 rounded-lg border border-outline-variant bg-surface-bright text-xs font-medium text-on-surface hover:bg-surface-container-low cursor-pointer"
                    >
                      Ở lại
                    </button>
                    <button
                      type="button"
                      data-testid="confirm-logout-btn"
                      onClick={() => {
                        setConfirmLogoutOpen(false)
                        void onLogout()
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-error text-on-error text-xs font-semibold hover:opacity-90 cursor-pointer"
                    >
                      Đăng xuất ngay
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <main
        className={`flex-1 w-full mx-auto ${
          isFocusView ? 'max-w-[1640px] px-4 sm:px-6 lg:px-8 py-5' : 'max-w-[1520px] px-4 sm:px-6 lg:px-8 py-6'
        }`}
      >
          {activeView === 'onboarding_discover' && (
            <OnboardingDiscoveryPage
              onSkipToHub={() => onNavigate('domains')}
              onSelectBlueprintForPlacement={(dSlug, bpSlug) =>
                onNavigate('placement', { domainSlug: dSlug, blueprintSlug: bpSlug })
              }
              onOpenRoadmap={(dSlug) => onNavigate('domain_roadmap', { domainSlug: dSlug })}
              onDiscoveryCompleted={() => {
                setDiscoveryStatus((prev) =>
                  prev
                    ? { ...prev, completed: true, should_prompt_discovery: false }
                    : { completed: true, skipped: false, should_prompt_discovery: false, profile: null },
                )
                handleProgressMutated()
              }}
            />
          )}

          {activeView === 'domains' && (
            <MultiDomainHubPage
              discoveryCompleted={Boolean(discoveryStatus?.completed)}
              onSelectDomainRoadmap={(slug) => onNavigate('domain_roadmap', { domainSlug: slug })}
              onStartPlacement={(slug) => onNavigate('placement', { domainSlug: slug })}
              onStartDiscovery={() => onNavigate('onboarding_discover')}
              onNavigateNextStep={(dSlug, cSlug, mode) => {
                if (mode === 'Learn_New') {
                  onNavigate('playbook', { domainSlug: dSlug, conceptSlug: cSlug })
                } else if (mode === 'Code_Practice') {
                  onNavigate('code_sandbox', { domainSlug: dSlug, conceptSlug: cSlug })
                } else if (mode === 'Spaced_Review') {
                  onNavigate('depth_probe', {
                    domainSlug: dSlug,
                    conceptSlug: cSlug,
                    sessionMode: 'spaced_review',
                  })
                } else {
                  onNavigate('depth_probe', {
                    domainSlug: dSlug,
                    conceptSlug: cSlug,
                    sessionMode: 'depth_probe',
                  })
                }
              }}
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
              onBackToHub={() => onNavigate('domains')}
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
              onNavigateNextStep={handleNavigateNextStep}
              onProgressMutated={handleProgressMutated}
              onNotify={onNotify}
            />
          )}

          {activeView === 'code_sandbox' && (
            <CodeSandboxPage
              domainSlug={domainSlug}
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
              onNavigateNextStep={handleNavigateNextStep}
              onProgressMutated={handleProgressMutated}
              onNotify={onNotify}
            />
          )}
        </main>
    </div>
  )
}
