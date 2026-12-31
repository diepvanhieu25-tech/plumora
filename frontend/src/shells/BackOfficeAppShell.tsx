import { useCallback, useState } from 'react'
import {
  BarChart3,
  BookOpen,
  Cpu,
  FlaskConical,
  LogOut,
  Users,
} from 'lucide-react'
import { BackOfficeAccountMenu } from '../components/ui/BackOfficeAccountMenu'
import { BackOfficeRailBell } from '../components/ui/BackOfficeRailBell'
import { SafetyConfirmModal } from '../components/ui/SafetyConfirmModal'
import {
  type NotificationNavTarget,
  useBackOfficeAlerts,
} from '../hooks/useBackOfficeAlerts'
import type { StudioSubTab } from '../hooks/useExpertCmsWorkspace'
import { AdminAiCenterPage, type AiCenterTab } from '../pages/admin/AdminAiCenterPage'
import { AdminPilotStudyPage } from '../pages/admin/AdminPilotStudyPage'
import { AdminUsersRbacPage } from '../pages/admin/AdminUsersRbacPage'
import { BackOfficeNotificationsPage } from '../pages/backoffice/BackOfficeNotificationsPage'
import { CohortAnalyticsPage } from '../pages/expert/CohortAnalyticsPage'
import { ExpertDomainsPage } from '../pages/expert/ExpertDomainsPage'
import { useBackOfficeStudio } from '../hooks/useBackOfficeStudio'
import { prefetchBackOfficeView } from '../utils/backofficePrefetch'
import type { LearnerUser } from '../types/auth'
import type { BackOfficeView } from '../types/expert'
import { BackOfficeStudioProvider } from './BackOfficeStudioContext'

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
  matchViews?: BackOfficeView[]
  label: string
  icon: React.ComponentType<{ className?: string; strokeWidth?: number; 'aria-hidden'?: boolean | 'true' | 'false' }>
  testId: string
}

const CMS_VIEWS: BackOfficeView[] = [
  'expert_domains',
  'expert_readiness',
  'expert_blueprints',
  'expert_playbook',
  'expert_diagram',
  'expert_questions',
  'expert_code',
]

const ADMIN_AI_NAV_ITEMS: NavItemDef[] = [
  {
    view: 'admin_rl_observability',
    matchViews: ['admin_rl_observability', 'admin_online_rl', 'admin_registry', 'admin_llm_monitor'],
    label: 'Trung tâm AI Khuyến nghị',
    icon: Cpu,
    testId: 'bo-nav-ai-center',
  },
  {
    view: 'admin_users',
    label: 'Tài khoản & Phân quyền',
    icon: Users,
    testId: 'bo-nav-users',
  },
  {
    view: 'admin_pilot',
    label: 'Thực nghiệm Pilot',
    icon: FlaskConical,
    testId: 'bo-nav-pilot',
  },
]

const CMS_COHORT_NAV_ITEMS: NavItemDef[] = [
  {
    view: 'expert_domains',
    matchViews: CMS_VIEWS,
    label: 'Quản lý Học liệu (CMS)',
    icon: BookOpen,
    testId: 'bo-nav-cms',
  },
  {
    view: 'expert_cohort',
    label: 'Phân tích Lớp học',
    icon: BarChart3,
    testId: 'bo-nav-cohort',
  },
]

function normalizeBackOfficeView(rawView: string, role: string): BackOfficeView {
  if (
    CMS_VIEWS.includes(rawView as BackOfficeView) ||
    rawView === 'expert_cohort' ||
    rawView === 'backoffice_notifications' ||
    rawView === 'admin_rl_observability' ||
    rawView === 'admin_online_rl' ||
    rawView === 'admin_registry' ||
    rawView === 'admin_llm_monitor' ||
    rawView === 'admin_users' ||
    rawView === 'admin_pilot'
  ) {
    return rawView as BackOfficeView
  }
  if (rawView === 'cohort' || rawView === 'backoffice_cohort') {
    return 'expert_cohort'
  }
  return role === 'admin' ? 'admin_rl_observability' : 'expert_domains'
}

function resolveAiCenterTab(view: BackOfficeView): AiCenterTab {
  if (view === 'admin_online_rl') return 'training'
  if (view === 'admin_registry') return 'registry'
  if (view === 'admin_llm_monitor') return 'llm'
  return 'overview'
}

function viewForAiCenterTab(tab: AiCenterTab): BackOfficeView {
  if (tab === 'training') return 'admin_online_rl'
  if (tab === 'registry') return 'admin_registry'
  if (tab === 'llm') return 'admin_llm_monitor'
  return 'admin_rl_observability'
}

function resolveCmsTab(view: BackOfficeView): StudioSubTab {
  if (view === 'expert_readiness') return 'governance'
  if (view === 'expert_blueprints') return 'blueprints'
  if (view === 'expert_playbook') return 'playbook'
  if (view === 'expert_diagram') return 'diagram'
  if (view === 'expert_questions') return 'questions'
  if (view === 'expert_code') return 'code'
  return 'graph'
}

function viewForCmsTab(tab: StudioSubTab): BackOfficeView {
  if (tab === 'governance') return 'expert_readiness'
  if (tab === 'blueprints') return 'expert_blueprints'
  if (tab === 'playbook') return 'expert_playbook'
  if (tab === 'diagram') return 'expert_diagram'
  if (tab === 'questions') return 'expert_questions'
  if (tab === 'code') return 'expert_code'
  return 'expert_domains'
}

function NotificationsRoutePanel({
  userRole,
  auditTrigger,
  onNavigateTarget,
}: {
  userRole: LearnerUser['role']
  auditTrigger: number
  onNavigateTarget: (target: NotificationNavTarget) => void
}) {
  const alertState = useBackOfficeAlerts({ auditTrigger })
  return (
    <BackOfficeNotificationsPage
      userRole={userRole}
      notifications={alertState.notifications}
      unreadCount={alertState.unreadCount}
      loading={alertState.scanning}
      onRefresh={alertState.refreshNotifications}
      onMarkRead={alertState.markRead}
      onMarkAllRead={alertState.markAllRead}
      onDismiss={alertState.dismissNotification}
      onNavigateTarget={onNavigateTarget}
    />
  )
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
  const [auditTrigger, setAuditTrigger] = useState(0)
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false)

  const handleNotify = useCallback(
    (msg: string, tone: 'success' | 'error' | 'info' = 'info') => {
      onNotify?.(msg, tone)
    },
    [onNotify],
  )

  const bumpAudit = useCallback(() => {
    setAuditTrigger((n) => n + 1)
  }, [])

  const isCmsView = CMS_VIEWS.includes(currentView)
  const isAiCenterView =
    currentView === 'admin_rl_observability' ||
    currentView === 'admin_online_rl' ||
    currentView === 'admin_registry' ||
    currentView === 'admin_llm_monitor'

  function handleGuardedNavigate(
    targetView: BackOfficeView,
    params?: { domainSlug?: string; conceptSlug?: string; cmsSubTab?: StudioSubTab },
  ) {
    studio.requestGuardedAction(() => {
      const nextView = params?.cmsSubTab ? viewForCmsTab(params.cmsSubTab) : targetView
      const hasExplicitConcept = params !== undefined && 'conceptSlug' in params
      if (params?.domainSlug) studio.setSelectedDomainSlug(params.domainSlug)
      if (hasExplicitConcept) studio.setSelectedConceptSlug(params.conceptSlug ?? '')
      onNavigate(nextView, {
        domainSlug: params?.domainSlug ?? studio.selectedDomainSlug,
        conceptSlug: hasExplicitConcept ? params.conceptSlug : studio.selectedConceptSlug,
      })
    })
  }

  const handleNavigateTarget = useCallback(
    (target: NotificationNavTarget) => {
      handleGuardedNavigate(target.view, {
        domainSlug: target.domainSlug,
        conceptSlug: target.conceptSlug,
        cmsSubTab: target.cmsSubTab,
      })
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [studio, onNavigate],
  )

  function resolveBackOfficePageTitle(view: BackOfficeView): string {
    if (
      view === 'admin_rl_observability' ||
      view === 'admin_online_rl' ||
      view === 'admin_registry' ||
      view === 'admin_llm_monitor'
    ) {
      return 'Trung tâm AI Khuyến nghị'
    }
    if (view === 'admin_users') return 'Tài khoản & Phân quyền'
    if (view === 'admin_pilot') return 'Thực nghiệm Pilot'
    if (view === 'expert_cohort') return 'Phân tích Lớp học'
    if (view === 'backoffice_notifications') return 'Trung tâm Thông báo'
    return 'Quản lý Học liệu (CMS)'
  }

  function renderRailButtonContent(item: NavItemDef) {
    const Icon = item.icon
    const active = item.matchViews
      ? item.matchViews.includes(currentView)
      : currentView === item.view
    return (
      <button
        key={item.view}
        type="button"
        data-testid={item.testId}
        aria-label={item.label}
        aria-current={active ? 'page' : undefined}
        title={item.label}
        onMouseEnter={() => prefetchBackOfficeView(item.view, studio.selectedDomainSlug)}
        onFocus={() => prefetchBackOfficeView(item.view, studio.selectedDomainSlug)}
        onClick={() => handleGuardedNavigate(item.view)}
        className={`relative group w-10 h-10 rounded-xl flex items-center justify-center bo-btn-press cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
          active
            ? 'bg-accent text-on-accent'
            : 'text-on-brand-muted hover:bg-brand-soft hover:text-on-brand'
        }`}
      >
        <Icon className="w-[18px] h-[18px] shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <span
          role="tooltip"
          className="pointer-events-none hidden lg:block absolute left-full ml-3.5 top-1/2 -translate-y-1/2 translate-x-1 group-hover:translate-x-0 group-focus-visible:translate-x-0 px-3 py-1.5 rounded-lg bg-brand text-on-brand border border-brand-border text-xs font-medium whitespace-nowrap shadow-lg opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-[opacity,transform] duration-150 z-50"
        >
          {item.label}
        </span>
      </button>
    )
  }

  const brandTooltipLabel = isAdmin
    ? 'Plumora Back-Office · Quản trị viên'
    : 'Plumora Back-Office · Chuyên gia'

  const portalGroupKey = isCmsView ? 'cms' : isAiCenterView ? 'ai_center' : currentView

  return (
    <div
      data-portal="backoffice"
      className="min-h-screen bg-background text-on-surface flex flex-col lg:flex-row overflow-x-clip"
      data-testid="backoffice-app-shell"
    >
      {/* MSU Green Slim Icon Rail (Workspaces + bottom single Bell & confirmed Logout) */}
      <aside
        aria-label="Thanh điều hướng Back-Office"
        className="w-full lg:w-[64px] lg:m-3 lg:h-[calc(100vh-24px)] lg:sticky lg:top-3 bg-brand text-on-brand-muted lg:rounded-2xl shadow-xl flex flex-row lg:flex-col items-center justify-between lg:justify-start px-3 py-2.5 lg:px-0 lg:py-4 gap-2 sm:gap-3 lg:gap-4 shrink-0 z-30"
      >
        <div className="relative group flex items-center justify-center lg:pb-3 lg:border-b lg:border-on-brand/15 lg:w-10 shrink-0">
          <span className="w-10 h-10 rounded-xl bg-surface-bright flex items-center justify-center shadow-xs">
            <img
              src="/logo_main.webp"
              alt="Logo Plumora Back-Office"
              className="w-7 h-7 object-contain shrink-0"
            />
          </span>
          <span
            role="tooltip"
            className="pointer-events-none hidden lg:block absolute left-full ml-3.5 top-1/2 -translate-y-1/2 px-3 py-1.5 rounded-lg bg-brand text-on-brand border border-brand-border text-xs font-medium whitespace-nowrap shadow-lg opacity-0 group-hover:opacity-100 transition-opacity duration-150 z-50"
          >
            {brandTooltipLabel}
          </span>
        </div>

        <nav aria-label="Điều hướng Back-Office" className="flex flex-row lg:flex-col items-center gap-1.5 sm:gap-2">
          {isAdmin && (
            <>
              {ADMIN_AI_NAV_ITEMS.map(renderRailButtonContent)}
              <div className="hidden lg:block w-7 h-px bg-on-brand/15 my-1" aria-hidden="true" />
            </>
          )}
          {CMS_COHORT_NAV_ITEMS.map(renderRailButtonContent)}
        </nav>

        <div className="lg:mt-auto flex flex-row lg:flex-col items-center gap-1.5 sm:gap-2 lg:pt-3 lg:border-t lg:border-on-brand/15 shrink-0">
          <BackOfficeRailBell
            auditTrigger={auditTrigger}
            isActivePage={currentView === 'backoffice_notifications'}
            onNavigateTarget={handleNavigateTarget}
            onOpenAllNotifications={() => handleGuardedNavigate('backoffice_notifications')}
          />
          <button
            type="button"
            data-testid="logout-btn"
            aria-label="Đăng xuất khỏi Back-Office"
            title="Đăng xuất"
            onClick={() => setLogoutConfirmOpen(true)}
            className="relative group w-10 h-10 rounded-xl flex items-center justify-center text-on-brand-muted hover:bg-brand-soft hover:text-on-brand bo-btn-press cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <LogOut className="w-[18px] h-[18px] shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span
              role="tooltip"
              className="pointer-events-none hidden lg:block absolute left-full ml-3.5 top-1/2 -translate-y-1/2 translate-x-1 group-hover:translate-x-0 group-focus-visible:translate-x-0 px-3 py-1.5 rounded-lg bg-brand text-on-brand border border-brand-border text-xs font-medium whitespace-nowrap shadow-lg opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-[opacity,transform] duration-150 z-50"
            >
              Đăng xuất
            </span>
          </button>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-3 z-20 mx-4 sm:mx-6 lg:mx-7 mt-3 rounded-2xl bg-surface-bright border border-outline-variant shadow-xs px-4 sm:px-5 min-h-[58px] py-2 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <h1 className="text-sm font-semibold text-on-surface tracking-tight truncate">
              {resolveBackOfficePageTitle(currentView)}
            </h1>
          </div>

          <div className="flex items-center gap-2.5 ml-auto min-w-0">
            <BackOfficeAccountMenu user={user} />
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:px-7 w-full max-w-none min-w-0 overflow-x-clip">
          <div key={portalGroupKey}>
            {isCmsView && (
              <ExpertDomainsPage
                initialTab={resolveCmsTab(currentView)}
                onNavigate={handleGuardedNavigate}
                onNotify={handleNotify}
                onAuditTrigger={bumpAudit}
              />
            )}
            {currentView === 'backoffice_notifications' && (
              <NotificationsRoutePanel
                userRole={user.role}
                auditTrigger={auditTrigger}
                onNavigateTarget={handleNavigateTarget}
              />
            )}
            {currentView === 'expert_cohort' && (
              <CohortAnalyticsPage onNavigate={handleGuardedNavigate} onNotify={handleNotify} />
            )}
            {isAdmin && isAiCenterView && (
              <AdminAiCenterPage
                initialTab={resolveAiCenterTab(currentView)}
                onChangeTab={(tab) => onNavigate(viewForAiCenterTab(tab))}
                onNotify={handleNotify}
                onAuditTrigger={bumpAudit}
              />
            )}
            {isAdmin && currentView === 'admin_users' && <AdminUsersRbacPage onNotify={handleNotify} />}
            {isAdmin && currentView === 'admin_pilot' && (
              <AdminPilotStudyPage onNotify={handleNotify} onNavigate={handleGuardedNavigate} />
            )}
          </div>
        </main>
      </div>

      <SafetyConfirmModal
        isOpen={studio.pendingNavigationPrompt.open}
        variant="danger"
        title="Bạn có thay đổi chưa được lưu"
        description="Nếu rời khỏi trang hoặc chuyển mục hiện tại, các chỉnh sửa chưa lưu sẽ bị hủy bỏ."
        cancelLabel="Ở lại chỉnh sửa"
        confirmLabel="Hủy thay đổi & Chuyển trang"
        onCancel={studio.pendingNavigationPrompt.cancel}
        onConfirm={studio.pendingNavigationPrompt.confirmDiscard}
      />

      <SafetyConfirmModal
        isOpen={logoutConfirmOpen}
        variant={studio.isDirty ? 'danger' : 'warning'}
        title={studio.isDirty ? 'Có thay đổi chưa lưu — Đăng xuất?' : 'Xác nhận đăng xuất?'}
        description={
          studio.isDirty
            ? 'Bạn đang có chỉnh sửa chưa lưu trong CMS. Đăng xuất bây giờ sẽ hủy bỏ các thay đổi này.'
            : 'Phiên làm việc Back-Office sẽ kết thúc và bạn sẽ quay về trang đăng nhập.'
        }
        cancelLabel="Ở lại"
        confirmLabel={studio.isDirty ? 'Hủy thay đổi & Đăng xuất' : 'Đăng xuất'}
        confirmTestId="confirm-logout-btn"
        onCancel={() => setLogoutConfirmOpen(false)}
        onConfirm={() => {
          setLogoutConfirmOpen(false)
          if (studio.isDirty) studio.setIsDirty(false)
          void onLogout()
        }}
      />
    </div>
  )
}

export function BackOfficeAppShell(props: BackOfficeAppShellProps) {
  const skipDomainsFetch =
    props.activeView === 'admin_rl_observability' ||
    props.activeView === 'admin_online_rl' ||
    props.activeView === 'admin_registry' ||
    props.activeView === 'admin_llm_monitor' ||
    props.activeView === 'admin_users' ||
    props.activeView === 'admin_pilot'
  return (
    <BackOfficeStudioProvider
      initialDomainSlug={props.initialDomainSlug}
      initialConceptSlug={props.initialConceptSlug}
      skipInitialFetch={skipDomainsFetch}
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
