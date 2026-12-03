import { useEffect, useRef, useState } from 'react'
import {
  ChevronDown,
  Compass,
  History,
  LogOut,
  Sprout,
} from 'lucide-react'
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

const DOMAIN_SHORT_LABELS: Record<string, string> = {
  backend: 'Backend & Phân tán',
  frontend: 'Frontend & Web UI',
  devops: 'DevOps & Cloud',
  data_engineering: 'Data Engineering',
  testing_qa: 'Testing & QA',
}

export function LearnerAppShell({
  user,
  activeView,
  domainSlug = 'backend',
  conceptSlug = 'net-internet',
  sessionMode = 'depth_probe',
  blueprintSlug,
  onNavigate,
  onLogout,
  onNotify,
}: LearnerAppShellProps) {
  void blueprintSlug
  const [playbookNode, setPlaybookNode] = useState<DomainRoadmapNode | null>(null)
  const [domainMenuOpen, setDomainMenuOpen] = useState(false)
  const [discoveryStatus, setDiscoveryStatus] = useState<DiscoveryStatusResponse | null>(null)
  const [progressVersion, setProgressVersion] = useState(0)
  const menuRef = useRef<HTMLDivElement | null>(null)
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

  useEffect(() => {
    let active = true
    void apiGetDiscoveryStatus()
      .then((st) => {
        if (!active) return
        setDiscoveryStatus(st)
        if (
          activeView === 'domains' &&
          discoveryCheckedRef.current !== user.id &&
          st.should_prompt_discovery
        ) {
          discoveryCheckedRef.current = user.id
          onNavigate('onboarding_discover')
        } else {
          discoveryCheckedRef.current = user.id
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [activeView, user.id, onNavigate])

  const { data: domainsData } = useAsyncQuery(
    (signal) => apiGetDomains(signal),
    [user.id, progressVersion],
  )
  const domains = domainsData?.domains ?? []
  const totalDueReviews =
    domainsData?.unique_needs_review_total ??
    domains.reduce((acc, d) => acc + d.user_summary.needs_review_count, 0)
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
  const totalUniqueNodes = domainsData?.unique_concepts_total ?? 33
  const firstReviewDomain = domains.find((d) => d.user_summary.needs_review_count > 0)
  const activeDomainObj = domains.find((d) => d.slug === domainSlug)

  const isFocusView =
    activeView === 'playbook' ||
    activeView === 'depth_probe' ||
    activeView === 'code_sandbox' ||
    activeView === 'placement'

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setDomainMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', onClickOutside)
    return () => document.removeEventListener('mousedown', onClickOutside)
  }, [])

  return (
    <div className="min-h-screen bg-background text-on-surface font-sans antialiased flex flex-col overflow-x-hidden w-full">
      {/* Brilliant Airy Top Navigation Bar (NO ERP Left Sidebar) */}
      <header className="w-full bg-surface-bright border-b border-outline-variant sticky top-0 z-30">
        <div
          className={`${
            isFocusView ? 'max-w-7xl' : 'max-w-[1160px]'
          } mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-3`}
        >
          {/* Left: Brand + Airy Top Pills */}
          <div className="flex items-center gap-4 sm:gap-6 min-w-0">
            <button
              type="button"
              onClick={() => onNavigate('domains')}
              className="flex items-center gap-2.5 text-left cursor-pointer group shrink-0"
              title="Về Trung tâm Học tập Plumora"
            >
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-primary to-secondary-fixed-dim text-white flex items-center justify-center shrink-0">
                <Sprout className="w-4 h-4" aria-hidden="true" />
              </div>
              <span className="font-headline font-bold text-base sm:text-lg text-on-surface tracking-tight">
                Plumora
              </span>
            </button>

            <nav aria-label="Điều hướng học tập" className="hidden md:flex items-center gap-1">
              <button
                type="button"
                onClick={() => onNavigate('domains')}
                className={`px-3.5 py-2 rounded-full text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                  activeView === 'domains'
                    ? 'bg-primary-container text-on-primary-container'
                    : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'
                }`}
              >
                Hành trình học
              </button>
              <button
                type="button"
                onClick={() => onNavigate('onboarding_discover')}
                className={`px-3.5 py-2 rounded-full text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                  activeView === 'onboarding_discover'
                    ? 'bg-primary-container text-on-primary-container'
                    : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'
                }`}
                data-testid="nav-discovery-btn"
              >
                {discoveryStatus?.completed ? 'Hồ sơ năng lực' : 'Chẩn đoán'}
              </button>
            </nav>
          </div>

          {/* Right Controls: 5 Cụm SE Dropdown + Notifications + Amber Review Pill + Progress Pill + User */}
          <div className="flex items-center gap-2">
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setDomainMenuOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface-container-low hover:bg-primary-container/60 border border-outline-variant text-xs font-semibold text-on-surface cursor-pointer transition-colors"
                aria-expanded={domainMenuOpen}
                aria-haspopup="menu"
                data-testid="nav-multi-domain-btn"
              >
                <Compass className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline max-w-[140px] truncate">
                  {activeView === 'domains'
                    ? '5 Cụm SE'
                    : DOMAIN_SHORT_LABELS[domainSlug] ?? activeDomainObj?.title ?? domainSlug}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-outline" aria-hidden="true" />
              </button>

              {domainMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-1.5 w-64 rounded-2xl bg-surface-bright border-2 border-outline-variant shadow-lg py-1.5 z-40"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setDomainMenuOpen(false)
                      onNavigate('domains')
                    }}
                    className={`w-full text-left px-3.5 py-2 text-xs font-semibold hover:bg-surface-container-low cursor-pointer flex items-center justify-between ${
                      activeView === 'domains'
                        ? 'text-primary bg-primary-container/50'
                        : 'text-on-surface'
                    }`}
                  >
                    <span>Tất cả Chuyên ngành</span>
                    <span className="text-[11px] font-mono text-outline">{domains.length}</span>
                  </button>
                  {domains.length > 0 && <div className="my-1 border-t border-outline-variant/60" />}
                  {domains.map((d) => (
                    <button
                      key={d.slug}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setDomainMenuOpen(false)
                        onNavigate('domain_roadmap', { domainSlug: d.slug })
                      }}
                      className={`w-full text-left px-3.5 py-2 text-xs hover:bg-surface-container-low cursor-pointer flex items-center justify-between gap-2 ${
                        activeView !== 'domains' && domainSlug === d.slug
                          ? 'text-primary font-semibold bg-primary-container/40'
                          : 'text-on-surface font-medium'
                      }`}
                    >
                      <span className="truncate">{d.title}</span>
                      {d.user_summary.needs_review_count > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-tertiary-container text-on-tertiary-container text-[10px] font-mono font-bold shrink-0">
                          {d.user_summary.needs_review_count} ôn
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <NotificationPopover
              domains={domains}
              totalDueReviews={totalDueReviews}
              refreshSignal={progressVersion}
              onNavigateRoadmap={(slug) => onNavigate('domain_roadmap', { domainSlug: slug })}
              onNavigatePlacement={(slug) => onNavigate('placement', { domainSlug: slug })}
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

            {totalDueReviews > 0 && firstReviewDomain && (
              <button
                type="button"
                onClick={() => onNavigate('domain_roadmap', { domainSlug: firstReviewDomain.slug })}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-tertiary-container text-on-tertiary-container hover:bg-ai-sunlit-border/25 text-xs font-bold cursor-pointer transition-colors"
                title="Bạn có chủ đề đến hạn ôn tập củng cố trí nhớ"
                data-testid="header-due-reviews-btn"
              >
                <History className="w-3.5 h-3.5 text-tertiary shrink-0" aria-hidden="true" />
                <span className="hidden md:inline">Cần ôn</span>
                <span className="px-1.5 rounded-full bg-tertiary text-white text-[10px] font-mono">
                  {totalDueReviews}
                </span>
              </button>
            )}

            <span className="hidden xl:inline-flex items-center px-2.5 py-1.5 rounded-full bg-secondary-container text-on-secondary-container text-xs font-bold font-mono">
              {totalLearned}/{totalUniqueNodes}
            </span>

            <div className="flex items-center gap-1 pl-1.5 sm:pl-2 border-l border-outline-variant/60">
              <div className="flex items-center gap-1.5 bg-surface-container-low px-2 sm:px-2.5 py-1 rounded-full border border-outline-variant max-w-[92px] sm:max-w-[165px]">
                <span className="w-2 h-2 rounded-full bg-secondary-fixed-dim shrink-0" />
                <span
                  className="text-xs font-semibold text-on-surface truncate"
                  data-testid="active-username"
                >
                  {user.display_name || user.username}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void onLogout()}
                className="inline-flex items-center justify-center w-8 h-8 text-outline hover:text-error rounded-lg hover:bg-error-container/40 transition-colors cursor-pointer"
                title="Đăng xuất"
                data-testid="logout-btn"
                aria-label="Đăng xuất khỏi tài khoản"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </header>

      <main
        className={`flex-1 w-full mx-auto ${
          isFocusView ? 'max-w-7xl px-3 sm:px-6 py-4' : 'max-w-[1160px] px-4 sm:px-6 py-6'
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
            />
          )}
        </main>
    </div>
  )
}
