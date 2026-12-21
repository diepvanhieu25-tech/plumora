import { useCallback, useState } from 'react'
import {
  AlertTriangle,
  BarChart3,
  Bell,
  BookOpen,
  Cpu,
  FlaskConical,
  LogOut,
  Users,
} from 'lucide-react'
import type { BackOfficeNotificationItem } from '../api/backofficeNotificationsApi'
import { BackOfficeAlertCenter } from '../components/ui/BackOfficeAlertCenter'
import { SafetyConfirmModal } from '../components/ui/SafetyConfirmModal'
import {
  type NotificationNavTarget,
  resolveNotificationTarget,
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

const ADMIN_AI_NAV_ITEMS: NavItemDef[] = [
  {
    view: 'admin_online_rl',
    matchViews: ['admin_rl_observability', 'admin_online_rl', 'admin_registry'],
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
    matchViews: ['expert_domains', 'expert_questions', 'expert_code'],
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
  {
    view: 'backoffice_notifications',
    label: 'Trung tâm Thông báo',
    icon: Bell,
    testId: 'bo-nav-notifications',
  },
]

function normalizeBackOfficeView(rawView: string, role: string): BackOfficeView {
  if (
    rawView === 'expert_domains' ||
    rawView === 'expert_questions' ||
    rawView === 'expert_code' ||
    rawView === 'expert_cohort' ||
    rawView === 'backoffice_notifications' ||
    rawView === 'admin_rl_observability' ||
    rawView === 'admin_online_rl' ||
    rawView === 'admin_registry' ||
    rawView === 'admin_users' ||
    rawView === 'admin_pilot'
  ) {
    return rawView
  }
  if (rawView === 'cohort' || rawView === 'backoffice_cohort') {
    return 'expert_cohort'
  }
  return role === 'admin' ? 'admin_online_rl' : 'expert_domains'
}

function resolveAiCenterTab(view: BackOfficeView): AiCenterTab {
  if (view === 'admin_rl_observability') return 'overview'
  if (view === 'admin_registry') return 'registry'
  return 'training'
}

function resolveCmsTab(view: BackOfficeView): StudioSubTab {
  if (view === 'expert_questions') return 'questions'
  if (view === 'expert_code') return 'code'
  return 'graph'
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
  const [cmsOverrideTab, setCmsOverrideTab] = useState<StudioSubTab | null>(null)

  const alertState = useBackOfficeAlerts({
    auditTrigger,
  })
  const { pushSessionEvent } = alertState

  const handleNotify = useCallback(
    (msg: string, tone: 'success' | 'error' | 'info' = 'info') => {
      pushSessionEvent(msg, tone)
      onNotify?.(msg, tone)
    },
    [onNotify, pushSessionEvent],
  )

  const bumpAudit = useCallback(() => {
    setAuditTrigger((n) => n + 1)
  }, [])

  const isCmsView =
    currentView === 'expert_domains' ||
    currentView === 'expert_questions' ||
    currentView === 'expert_code'
  const isAiCenterView =
    currentView === 'admin_rl_observability' ||
    currentView === 'admin_online_rl' ||
    currentView === 'admin_registry'

  function handleGuardedNavigate(
    targetView: BackOfficeView,
    params?: { domainSlug?: string; conceptSlug?: string; cmsSubTab?: StudioSubTab },
  ) {
    studio.requestGuardedAction(() => {
      if (params?.domainSlug) studio.setSelectedDomainSlug(params.domainSlug)
      if (params?.conceptSlug) studio.setSelectedConceptSlug(params.conceptSlug)
      setCmsOverrideTab(params?.cmsSubTab ?? null)
      onNavigate(targetView, {
        domainSlug: params?.domainSlug ?? studio.selectedDomainSlug,
        conceptSlug: params?.conceptSlug ?? studio.selectedConceptSlug,
      })
    })
  }

  function handleNavigateTarget(target: NotificationNavTarget) {
    handleGuardedNavigate(target.view, {
      domainSlug: target.domainSlug,
      conceptSlug: target.conceptSlug,
      cmsSubTab: target.cmsSubTab,
    })
  }

  function handleNavigateNotification(notification: BackOfficeNotificationItem) {
    if (!notification.read_at) {
      void alertState.markRead(notification.id)
    }
    handleNavigateTarget(resolveNotificationTarget(notification))
  }

  function resolveBackOfficePageTitle(view: BackOfficeView): string {
    if (view === 'admin_rl_observability' || view === 'admin_online_rl' || view === 'admin_registry') {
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
        onClick={() => handleGuardedNavigate(item.view)}
        className={`relative group w-10 h-10 rounded-xl flex items-center justify-center bo-btn-press cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
          active
            ? 'bg-accent text-on-accent'
            : 'text-on-brand-muted hover:bg-brand-soft hover:text-on-brand'
        }`}
      >
        <Icon className="w-[18px] h-[18px] shrink-0" strokeWidth={1.75} aria-hidden="true" />
        {item.view === 'backoffice_notifications' && alertState.badgeCount > 0 && (
          <span
            data-testid="bo-nav-notifications-badge"
            className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-error text-on-error text-[10px] font-mono font-bold flex items-center justify-center shrink-0"
          >
            {alertState.badgeCount > 99 ? '99+' : alertState.badgeCount}
          </span>
        )}
        <span
          role="tooltip"
          className="pointer-events-none hidden lg:block absolute left-full ml-3.5 top-1/2 -translate-y-1/2 translate-x-1 group-hover:translate-x-0 group-focus-visible:translate-x-0 px-3 py-1.5 rounded-lg bg-brand text-on-brand border border-brand-border text-xs font-medium whitespace-nowrap shadow-lg opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-[opacity,transform] duration-150 z-50"
        >
          {item.label}
        </span>
      </button>
    )
  }

  const brandTooltipLabel = isAdmin ? 'Plumora Back-Office · Quản trị viên' : 'Plumora Back-Office · Chuyên gia'

  const portalGroupKey = isCmsView ? 'cms' : isAiCenterView ? 'ai_center' : currentView

  return (
    <div
      data-portal="backoffice"
      className="min-h-screen bg-background text-on-surface flex flex-col lg:flex-row overflow-x-clip"
      data-testid="backoffice-app-shell"
    >
      {/* MSU Green Slim Icon Rail */}
      <aside
        aria-label="Thanh điều hướng Back-Office"
        className="w-full lg:w-[64px] lg:m-3 lg:h-[calc(100vh-24px)] lg:sticky lg:top-3 bg-brand text-on-brand-muted lg:rounded-2xl shadow-xl flex flex-row lg:flex-col items-center justify-between px-3 py-2.5 lg:px-0 lg:py-4 shrink-0 z-30"
      >
        <div className="flex flex-row lg:flex-col items-center gap-3 lg:gap-4">
          <div className="relative group flex items-center justify-center lg:pb-3 lg:border-b lg:border-white/10 lg:w-10">
            <span className="w-10 h-10 rounded-xl bg-white flex items-center justify-center shadow-xs">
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

          <nav aria-label="Điều hướng Back-Office" className="flex flex-row lg:flex-col items-center gap-2">
            {isAdmin && (
              <>
                {ADMIN_AI_NAV_ITEMS.map(renderRailButtonContent)}
                <div className="hidden lg:block w-7 h-px bg-white/10 my-1" aria-hidden="true" />
              </>
            )}
            {CMS_COHORT_NAV_ITEMS.map(renderRailButtonContent)}
          </nav>
        </div>

        <div className="flex flex-row lg:flex-col items-center gap-2 lg:pt-3 lg:border-t lg:border-white/10 lg:w-10">
          <button
            type="button"
            onClick={() => studio.requestGuardedAction(() => {
              void onLogout()
            })}
            data-testid="logout-btn"
            aria-label="Đăng xuất khỏi Back-Office"
            title={`Đăng xuất (${user.username})`}
            className="relative group w-10 h-10 rounded-xl hover:bg-error/90 text-on-brand-muted hover:text-on-brand flex items-center justify-center bo-btn-press cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <LogOut className="w-[18px] h-[18px] shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span
              role="tooltip"
              className="pointer-events-none hidden lg:block absolute left-full ml-3.5 top-1/2 -translate-y-1/2 translate-x-1 group-hover:translate-x-0 group-focus-visible:translate-x-0 px-3 py-1.5 rounded-lg bg-brand text-on-brand border border-brand-border text-xs font-medium whitespace-nowrap shadow-lg opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-[opacity,transform] duration-150 z-50"
            >
              Đăng xuất ({user.username})
            </span>
          </button>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-3 z-20 mx-4 sm:mx-6 lg:mx-7 mt-3 rounded-2xl bg-surface-bright/95 border border-outline-variant backdrop-blur-sm shadow-xs px-4 sm:px-5 min-h-[54px] py-2 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <h1 className="text-sm font-semibold text-on-surface tracking-tight truncate">
              {resolveBackOfficePageTitle(currentView)}
            </h1>
          </div>

          <div className="flex items-center gap-2.5 ml-auto">
            {studio.isDirty && (
              <span
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-ai-sunlit-bg border border-ai-sunlit-border/40 text-xs font-medium text-ai-sunlit-text"
                data-testid="bo-dirty-indicator"
              >
                <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Có thay đổi chưa lưu</span>
              </span>
            )}
            <BackOfficeAlertCenter
              notifications={alertState.notifications}
              sessionEvents={alertState.sessionEvents}
              scanning={alertState.scanning}
              lastScannedAt={alertState.lastScannedAt}
              badgeCount={alertState.badgeCount}
              onNavigateNotification={handleNavigateNotification}
              onMarkNotificationRead={(id) => void alertState.markRead(id)}
              onOpenAllNotifications={() => handleGuardedNavigate('backoffice_notifications')}
              onMarkEventsRead={alertState.markSessionEventsRead}
              onClearEvents={alertState.clearSessionEvents}
            />
            <div className="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-full bg-surface-container-low border border-outline-variant text-xs">
              <span className="font-mono font-medium text-on-surface" data-testid="active-username">
                {user.username}
              </span>
              <span
                className={`px-2 py-0.5 rounded-full font-mono text-[11px] font-semibold ${
                  isAdmin
                    ? 'bg-brand text-on-brand'
                    : 'bg-primary-container text-on-primary-container border border-outline-variant'
                }`}
              >
                {isAdmin ? 'Admin' : 'Expert'}
              </span>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:px-7 w-full max-w-none min-w-0 overflow-x-clip">
          <div key={portalGroupKey} className="bo-panel-enter">
            {isCmsView && (
              <ExpertDomainsPage
                initialTab={cmsOverrideTab ?? resolveCmsTab(currentView)}
                onNavigate={handleGuardedNavigate}
                onNotify={handleNotify}
                onAuditTrigger={bumpAudit}
              />
            )}
            {currentView === 'backoffice_notifications' && (
              <BackOfficeNotificationsPage
                notifications={alertState.notifications}
                unreadCount={alertState.unreadCount}
                loading={alertState.scanning}
                onRefresh={alertState.refreshNotifications}
                onMarkRead={alertState.markRead}
                onMarkAllRead={alertState.markAllRead}
                onDismiss={alertState.dismissNotification}
                onNavigateTarget={handleNavigateTarget}
              />
            )}
            {currentView === 'expert_cohort' && (
              <CohortAnalyticsPage onNavigate={handleGuardedNavigate} onNotify={handleNotify} />
            )}
            {isAdmin && isAiCenterView && (
              <AdminAiCenterPage
                initialTab={resolveAiCenterTab(currentView)}
                onNotify={handleNotify}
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
