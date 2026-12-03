import { useEffect } from 'react'
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Code2,
  FileQuestion,
  FlaskConical,
  GitBranch,
  LogOut,
  Server,
  Shield,
  ShieldCheck,
  Sprout,
} from 'lucide-react'
import { AdminModelRegistryPage } from '../pages/admin/AdminModelRegistryPage'
import { AdminOnlineRlPage } from '../pages/admin/AdminOnlineRlPage'
import { AdminPilotStudyPage } from '../pages/admin/AdminPilotStudyPage'
import { AdminRlObservabilityPage } from '../pages/admin/AdminRlObservabilityPage'
import { AdminSystemHealthPage } from '../pages/admin/AdminSystemHealthPage'
import { AdminUsersRbacPage } from '../pages/admin/AdminUsersRbacPage'
import { CohortAnalyticsPage } from '../pages/expert/CohortAnalyticsPage'
import { ExpertCodeChallengesPage } from '../pages/expert/ExpertCodeChallengesPage'
import { ExpertDomainsPage } from '../pages/expert/ExpertDomainsPage'
import { ExpertQuestionsPage } from '../pages/expert/ExpertQuestionsPage'
import type { LearnerUser } from '../types/auth'
import type { BackOfficeView } from '../types/expert'
import { BackOfficeStudioProvider, useBackOfficeStudio } from './BackOfficeStudioContext'

export interface BackOfficeAppShellProps {
  user: LearnerUser
  activeView: string
  initialDomainSlug?: string
  initialConceptSlug?: string
  onNavigate: (view: BackOfficeView, params?: { domainSlug?: string; conceptSlug?: string }) => void
  onLogout: () => Promise<void>
  onNotify?: (message: string, tone?: 'success' | 'error' | 'info') => void
}

interface NavItemDef {
  view: BackOfficeView
  label: string
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean | 'true' | 'false' }>
  testId: string
}

const AI_OPS_NAV_ITEMS: NavItemDef[] = [
  {
    view: 'admin_rl_observability',
    label: 'Giám sát RL Production',
    icon: BarChart3,
    testId: 'bo-nav-rl-observability',
  },
  {
    view: 'admin_online_rl',
    label: 'Online RL & Policy',
    icon: Activity,
    testId: 'bo-nav-online-rl',
  },
  {
    view: 'admin_registry',
    label: 'Safety Gate & Registry',
    icon: ShieldCheck,
    testId: 'bo-nav-registry',
  },
]

const SYSTEM_PILOT_NAV_ITEMS: NavItemDef[] = [
  {
    view: 'admin_health',
    label: 'Hạ tầng & Outbox / DLQ',
    icon: Server,
    testId: 'bo-nav-health',
  },
  {
    view: 'admin_pilot',
    label: 'Pilot Study (N=5–10)',
    icon: FlaskConical,
    testId: 'bo-nav-pilot',
  },
  {
    view: 'admin_users',
    label: 'Tài khoản & RBAC',
    icon: Shield,
    testId: 'bo-nav-users',
  },
]

const AUTHORING_COHORT_NAV_ITEMS: NavItemDef[] = [
  {
    view: 'expert_domains',
    label: 'Đồ thị & Bài giảng',
    icon: GitBranch,
    testId: 'bo-nav-domains',
  },
  {
    view: 'expert_questions',
    label: 'Câu hỏi 5 Tầng',
    icon: FileQuestion,
    testId: 'bo-nav-questions',
  },
  {
    view: 'expert_code',
    label: 'Bài tập Code Sandbox',
    icon: Code2,
    testId: 'bo-nav-code',
  },
  {
    view: 'expert_cohort',
    label: 'Phân tích Đoàn hệ',
    icon: BarChart3,
    testId: 'bo-nav-cohort',
  },
]

function normalizeBackOfficeView(rawView: string, role: string): BackOfficeView {
  if (
    rawView === 'expert_domains' ||
    rawView === 'expert_questions' ||
    rawView === 'expert_code' ||
    rawView === 'expert_cohort' ||
    rawView === 'admin_rl_observability' ||
    rawView === 'admin_online_rl' ||
    rawView === 'admin_registry' ||
    rawView === 'admin_health' ||
    rawView === 'admin_users' ||
    rawView === 'admin_pilot'
  ) {
    return rawView
  }
  if (rawView === 'cohort' || rawView === 'cohort_analytics' || rawView === 'backoffice_cohort') {
    return 'expert_cohort'
  }
  return role === 'admin' ? 'admin_online_rl' : 'expert_domains'
}

function BackOfficeShellInner({
  user,
  activeView,
  onNavigate,
  onLogout,
  onNotify,
}: Omit<BackOfficeAppShellProps, 'initialDomainSlug' | 'initialConceptSlug'>) {
  const role = user.role ?? 'expert'
  const isAdmin = role === 'admin'
  const currentView = normalizeBackOfficeView(activeView, role)
  const studio = useBackOfficeStudio()
  const handleNotify = onNotify ?? (() => {})
  const isStudioAuthoringView =
    currentView === 'expert_domains' ||
    currentView === 'expert_questions' ||
    currentView === 'expert_code'

  useEffect(() => {
    if (!studio.pendingNavigationPrompt.open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') studio.pendingNavigationPrompt.cancel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [studio])

  function handleGuardedNavigate(
    targetView: BackOfficeView,
    params?: { domainSlug?: string; conceptSlug?: string },
  ) {
    if (params?.domainSlug) studio.setSelectedDomainSlug(params.domainSlug)
    if (params?.conceptSlug) studio.setSelectedConceptSlug(params.conceptSlug)
    studio.requestGuardedAction(() => {
      onNavigate(targetView, {
        domainSlug: params?.domainSlug ?? studio.selectedDomainSlug,
        conceptSlug: params?.conceptSlug ?? studio.selectedConceptSlug,
      })
    })
  }

  function renderNavGroup(title: string, items: NavItemDef[]) {
    return (
      <div className="space-y-1">
        <div className="px-3 text-xs font-medium text-outline">
          {title}
        </div>
        {items.map((item) => {
          const Icon = item.icon
          const active = currentView === item.view
          return (
            <button
              key={item.view}
              type="button"
              data-testid={item.testId}
              onClick={() => handleGuardedNavigate(item.view)}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer text-left ${
                active
                  ? 'bg-primary-container text-on-primary-container border border-primary/30'
                  : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="leading-snug">{item.label}</span>
            </button>
          )
        })}
      </div>
    )
  }

  return (
    <div
      className="min-h-screen bg-background text-on-surface flex flex-col lg:flex-row overflow-x-hidden"
      data-testid="backoffice-app-shell"
    >
      {/* 264px Left Vertical Sidebar — Zero truncated labels */}
      <aside className="w-full lg:w-[264px] lg:min-h-screen bg-surface-bright border-b lg:border-b-0 lg:border-r border-outline-variant flex flex-col justify-between shrink-0">
        <div className="p-4 space-y-5">
          <div className="flex items-center gap-2.5 pb-4 border-b border-outline-variant">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-primary to-secondary-fixed-dim text-white flex items-center justify-center shrink-0">
              <Sprout className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-sm text-on-surface">Plumora Back-Office</div>
              <span className="inline-block text-[11px] font-mono font-bold text-primary">
                {isAdmin ? 'Quản trị viên (Admin)' : 'Chuyên gia (Expert)'}
              </span>
            </div>
          </div>

          <nav aria-label="Điều hướng Back-Office" className="space-y-5">
            {isAdmin && renderNavGroup('Vận hành AI (MLOps RL)', AI_OPS_NAV_ITEMS)}
            {isAdmin && renderNavGroup('Hệ thống & Thực nghiệm', SYSTEM_PILOT_NAV_ITEMS)}
            {renderNavGroup('Biên soạn & Lớp học', AUTHORING_COHORT_NAV_ITEMS)}
          </nav>
        </div>

        <div className="p-4 border-t border-outline-variant flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div
              className="text-xs font-bold text-on-surface truncate"
              data-testid="active-username"
            >
              {user.username}
            </div>
            <div className="text-xs text-outline truncate">{user.display_name}</div>
          </div>
          <button
            type="button"
            onClick={() => void onLogout()}
            data-testid="logout-btn"
            aria-label="Đăng xuất khỏi Back-Office"
            title="Đăng xuất"
            className="p-2 rounded-lg text-outline hover:text-error hover:bg-error-container/60 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Conditional Studio Context Bar: ONLY visible inside Content Studio authoring views */}
        {(isStudioAuthoringView || studio.isDirty) && (
          <header className="sticky top-0 z-20 bg-surface-bright border-b border-outline-variant px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
            {isStudioAuthoringView ? (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-semibold text-outline">Ngữ cảnh Studio:</span>
                <span className="px-2.5 py-0.5 rounded bg-surface-container-low border border-outline-variant font-mono font-semibold text-on-surface">
                  {studio.selectedDomainSlug}
                </span>
                <span className="text-outline">/</span>
                <span className="px-2.5 py-0.5 rounded bg-primary-container border border-primary/25 font-mono font-semibold text-on-primary-container">
                  {studio.selectedConceptSlug}
                </span>
              </div>
            ) : (
              <div />
            )}

            {studio.isDirty && (
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-ai-sunlit-bg border border-ai-sunlit-border text-xs font-semibold text-ai-sunlit-text"
                data-testid="bo-dirty-indicator"
              >
                <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Có thay đổi chưa xuất bản</span>
              </span>
            )}
          </header>
        )}

        <main className="flex-1 p-4 sm:p-6 max-w-[1680px] w-full min-w-0 overflow-x-hidden mx-auto">
          {currentView === 'expert_domains' && (
            <ExpertDomainsPage onNavigate={handleGuardedNavigate} />
          )}
          {currentView === 'expert_questions' && (
            <ExpertQuestionsPage onNavigate={handleGuardedNavigate} />
          )}
          {currentView === 'expert_code' && (
            <ExpertCodeChallengesPage onNavigate={handleGuardedNavigate} />
          )}
          {currentView === 'expert_cohort' && (
            <CohortAnalyticsPage onNavigate={handleGuardedNavigate} />
          )}
          {isAdmin && currentView === 'admin_rl_observability' && (
            <AdminRlObservabilityPage onNavigate={handleGuardedNavigate} />
          )}
          {isAdmin && currentView === 'admin_online_rl' && (
            <AdminOnlineRlPage onNavigate={handleGuardedNavigate} />
          )}
          {isAdmin && currentView === 'admin_registry' && <AdminModelRegistryPage />}
          {isAdmin && currentView === 'admin_health' && <AdminSystemHealthPage />}
          {isAdmin && currentView === 'admin_users' && <AdminUsersRbacPage onNotify={handleNotify} />}
          {isAdmin && currentView === 'admin_pilot' && <AdminPilotStudyPage onNotify={handleNotify} />}
        </main>
      </div>

      {studio.pendingNavigationPrompt.open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="dirty-guard-title"
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-surface-bright max-w-md w-full rounded-xl border border-outline-variant p-6 shadow-xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-ai-sunlit-bg border border-ai-sunlit-border flex items-center justify-center text-tertiary">
                <AlertTriangle className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h3 id="dirty-guard-title" className="text-sm font-semibold text-on-surface">
                  Bạn có thay đổi chưa được lưu
                </h3>
                <p className="text-xs text-on-surface-variant">
                  Nếu rời khỏi trang hiện tại, các chỉnh sửa chưa xuất bản sẽ bị hủy bỏ.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={studio.pendingNavigationPrompt.cancel}
                className="px-4 py-2 rounded-lg bg-surface-container-low border border-outline-variant text-xs font-semibold text-on-surface cursor-pointer"
              >
                Ở lại chỉnh sửa
              </button>
              <button
                type="button"
                onClick={studio.pendingNavigationPrompt.confirmDiscard}
                className="px-4 py-2 rounded-lg bg-error hover:opacity-90 text-xs font-bold text-white cursor-pointer"
              >
                Hủy thay đổi &amp; Chuyển trang
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export function BackOfficeAppShell(props: BackOfficeAppShellProps) {
  return (
    <BackOfficeStudioProvider
      initialDomainSlug={props.initialDomainSlug}
      initialConceptSlug={props.initialConceptSlug}
    >
      <BackOfficeShellInner
        user={props.user}
        activeView={props.activeView}
        onNavigate={props.onNavigate}
        onLogout={props.onLogout}
        onNotify={props.onNotify}
      />
    </BackOfficeStudioProvider>
  )
}
