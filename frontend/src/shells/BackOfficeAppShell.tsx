import { useCallback, useState } from 'react'
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Cpu,
  FlaskConical,
  LogOut,
  Shield,
  Sprout,
} from 'lucide-react'
import { BackOfficeAlertCenter } from '../components/ui/BackOfficeAlertCenter'
import { SafetyConfirmModal } from '../components/ui/SafetyConfirmModal'
import { type BackOfficeAuditAlert, useBackOfficeAlerts } from '../hooks/useBackOfficeAlerts'
import type { StudioSubTab } from '../hooks/useExpertCmsWorkspace'
import { AdminAiCenterPage, type AiCenterTab } from '../pages/admin/AdminAiCenterPage'
import { AdminPilotStudyPage } from '../pages/admin/AdminPilotStudyPage'
import { AdminUsersRbacPage } from '../pages/admin/AdminUsersRbacPage'
import { CohortAnalyticsPage } from '../pages/expert/CohortAnalyticsPage'
import { ExpertDomainsPage } from '../pages/expert/ExpertDomainsPage'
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
  matchViews?: BackOfficeView[]
  label: string
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean | 'true' | 'false' }>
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
    icon: Shield,
    testId: 'bo-nav-users',
  },
  {
    view: 'admin_pilot',
    label: 'Thực nghiệm Người dùng (Pilot)',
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
]

const VIEW_TITLES: Record<BackOfficeView, string> = {
  admin_rl_observability: 'Trung tâm AI Khuyến nghị',
  admin_online_rl: 'Trung tâm AI Khuyến nghị',
  admin_registry: 'Trung tâm AI Khuyến nghị',
  admin_users: 'Tài khoản & Phân quyền',
  admin_pilot: 'Thực nghiệm Người dùng (Pilot)',
  expert_domains: 'Quản lý Học liệu (CMS)',
  expert_questions: 'Quản lý Học liệu (CMS) — Câu hỏi 5 Tầng',
  expert_code: 'Quản lý Học liệu (CMS) — Bài tập Code Lab',
  expert_cohort: 'Phân tích Đoàn hệ & Điểm nghẽn Lớp học',
}

function normalizeBackOfficeView(rawView: string, role: string): BackOfficeView {
  if (
    rawView === 'expert_domains' ||
    rawView === 'expert_questions' ||
    rawView === 'expert_code' ||
    rawView === 'expert_cohort' ||
    rawView === 'admin_rl_observability' ||
    rawView === 'admin_online_rl' ||
    rawView === 'admin_registry' ||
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

  const alertState = useBackOfficeAlerts({
    isAdmin,
    domains: studio.domains,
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
    params?: { domainSlug?: string; conceptSlug?: string },
  ) {
    studio.requestGuardedAction(() => {
      if (params?.domainSlug) studio.setSelectedDomainSlug(params.domainSlug)
      if (params?.conceptSlug) studio.setSelectedConceptSlug(params.conceptSlug)
      onNavigate(targetView, {
        domainSlug: params?.domainSlug ?? studio.selectedDomainSlug,
        conceptSlug: params?.conceptSlug ?? studio.selectedConceptSlug,
      })
    })
  }

  function handleNavigateAlert(alert: BackOfficeAuditAlert) {
    handleGuardedNavigate(alert.targetView, {
      domainSlug: alert.domainSlug,
      conceptSlug: alert.conceptSlug,
    })
  }

  function renderNavGroup(title: string, items: NavItemDef[]) {
    return (
      <div className="space-y-1">
        <div className="px-3 text-xs font-medium text-outline">{title}</div>
        {items.map((item) => {
          const Icon = item.icon
          const active = item.matchViews
            ? item.matchViews.includes(currentView)
            : currentView === item.view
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
            {isAdmin && renderNavGroup('Vận hành AI & Hệ thống', ADMIN_AI_NAV_ITEMS)}
            {renderNavGroup('Học liệu & Lớp học', CMS_COHORT_NAV_ITEMS)}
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

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 bg-surface-bright border-b border-outline-variant px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          {isCmsView ? (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-outline">Ngữ cảnh CMS:</span>
              <span className="px-2.5 py-0.5 rounded bg-surface-container-low border border-outline-variant font-mono font-semibold text-on-surface">
                {studio.selectedDomainSlug}
              </span>
              <span className="text-outline">/</span>
              <span className="px-2.5 py-0.5 rounded bg-primary-container border border-primary/25 font-mono font-semibold text-on-primary-container">
                {studio.selectedConceptSlug}
              </span>
            </div>
          ) : (
            <div className="text-xs font-semibold text-on-surface-variant">
              {VIEW_TITLES[currentView]}
            </div>
          )}

          <div className="flex items-center gap-2.5 ml-auto">
            {studio.isDirty && (
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-ai-sunlit-bg border border-ai-sunlit-border text-xs font-semibold text-ai-sunlit-text"
                data-testid="bo-dirty-indicator"
              >
                <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Có thay đổi chưa xuất bản</span>
              </span>
            )}
            <BackOfficeAlertCenter
              alerts={alertState.alerts}
              sessionEvents={alertState.sessionEvents}
              scanning={alertState.scanning}
              lastScannedAt={alertState.lastScannedAt}
              badgeCount={alertState.badgeCount}
              onNavigateAlert={handleNavigateAlert}
              onMarkEventsRead={alertState.markSessionEventsRead}
              onClearEvents={alertState.clearSessionEvents}
            />
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1680px] w-full min-w-0 overflow-x-hidden mx-auto">
          {isCmsView && (
            <ExpertDomainsPage
              initialTab={resolveCmsTab(currentView)}
              onNavigate={handleGuardedNavigate}
              onNotify={handleNotify}
              onAuditTrigger={bumpAudit}
            />
          )}
          {currentView === 'expert_cohort' && (
            <CohortAnalyticsPage onNavigate={handleGuardedNavigate} onNotify={handleNotify} />
          )}
          {isAdmin && isAiCenterView && (
            <AdminAiCenterPage
              initialTab={resolveAiCenterTab(currentView)}
              onNavigate={handleGuardedNavigate}
              onNotify={handleNotify}
            />
          )}
          {isAdmin && currentView === 'admin_users' && <AdminUsersRbacPage onNotify={handleNotify} />}
          {isAdmin && currentView === 'admin_pilot' && (
            <AdminPilotStudyPage onNotify={handleNotify} onNavigate={handleGuardedNavigate} />
          )}
        </main>
      </div>

      <SafetyConfirmModal
        isOpen={studio.pendingNavigationPrompt.open}
        variant="danger"
        title="Bạn có thay đổi chưa được lưu"
        description="Nếu rời khỏi trang hiện tại, các chỉnh sửa chưa lưu trên đồ thị sẽ bị hủy bỏ."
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
