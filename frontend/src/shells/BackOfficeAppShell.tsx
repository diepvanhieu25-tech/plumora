import { useCallback, useState } from 'react'
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Cpu,
  FlaskConical,
  LogOut,
  Users,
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

  function renderRailButton(item: NavItemDef) {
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
        className={`relative group w-10 h-10 rounded-full flex items-center justify-center transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4FD165] ${
          active
            ? 'bg-[#30BE5B] text-[#082414] shadow-[0_6px_16px_rgba(48,190,91,0.42)]'
            : 'bg-white/8 text-[#C8E9D5] hover:bg-white/18 hover:text-white'
        }`}
      >
        <Icon className="w-[18px] h-[18px] shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <span
          role="tooltip"
          className="pointer-events-none hidden lg:block absolute left-full ml-3.5 top-1/2 -translate-y-1/2 px-3.5 py-1.5 rounded-full bg-[#0E2B1E] text-white text-xs font-medium whitespace-nowrap shadow-xl opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-150 z-50"
        >
          {item.label}
        </span>
      </button>
    )
  }

  const brandRoleLabel = isAdmin ? 'Plumora Back-Office · Quản trị viên' : 'Plumora Back-Office · Chuyên gia'

  return (
    <div
      data-portal="backoffice"
      className="min-h-screen bg-background text-on-surface flex flex-col lg:flex-row overflow-x-clip"
      data-testid="backoffice-app-shell"
    >
      {/* Floating Deep Emerald-Pine Slim Icon Rail */}
      <aside
        aria-label="Thanh điều hướng thu gọn Back-Office"
        className="w-full lg:w-[68px] lg:m-3 lg:h-[calc(100vh-24px)] lg:sticky lg:top-3 bg-[#143C29] text-[#D7F0E0] lg:rounded-[26px] shadow-[0_16px_36px_-14px_rgba(14,47,35,0.42)] flex flex-row lg:flex-col items-center justify-between px-3 py-2.5 lg:px-0 lg:py-4 shrink-0 z-30"
      >
        <div className="flex flex-row lg:flex-col items-center gap-3 lg:gap-4">
          <div className="relative group flex items-center justify-center lg:pb-3 lg:border-b lg:border-white/12 lg:w-10">
            <span className="w-9 h-9 rounded-full bg-white flex items-center justify-center shadow-sm">
              <img
                src="/Logo_Secondary.webp"
                alt="Logo Plumora Back-Office"
                className="w-6 h-6 object-contain shrink-0"
              />
            </span>
            <span
              role="tooltip"
              className="pointer-events-none hidden lg:block absolute left-full ml-3.5 top-1/2 -translate-y-1/2 px-3.5 py-1.5 rounded-full bg-[#0E2B1E] text-white text-xs font-medium whitespace-nowrap shadow-xl opacity-0 group-hover:opacity-100 transition-opacity duration-150 z-50"
            >
              {brandRoleLabel}
            </span>
          </div>

          <nav aria-label="Điều hướng Back-Office" className="flex flex-row lg:flex-col items-center gap-2">
            {isAdmin && (
              <>
                {ADMIN_AI_NAV_ITEMS.map(renderRailButton)}
                <div className="hidden lg:block w-7 h-px bg-white/15 my-1" aria-hidden="true" />
              </>
            )}
            {CMS_COHORT_NAV_ITEMS.map(renderRailButton)}
          </nav>
        </div>

        <div className="flex flex-row lg:flex-col items-center gap-2 lg:pt-3 lg:border-t lg:border-white/12 lg:w-10">
          <button
            type="button"
            onClick={() => void onLogout()}
            data-testid="logout-btn"
            aria-label="Đăng xuất khỏi Back-Office"
            title="Đăng xuất"
            className="relative group w-10 h-10 rounded-full flex items-center justify-center bg-white/8 text-[#C8E9D5] hover:text-white hover:bg-[#BE123C] transition-colors cursor-pointer"
          >
            <LogOut className="w-[18px] h-[18px]" strokeWidth={1.75} aria-hidden="true" />
            <span
              role="tooltip"
              className="pointer-events-none hidden lg:block absolute left-full ml-3.5 top-1/2 -translate-y-1/2 px-3.5 py-1.5 rounded-full bg-[#0E2B1E] text-white text-xs font-medium whitespace-nowrap shadow-xl opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-150 z-50"
            >
              Đăng xuất ({user.username})
            </span>
          </button>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 bg-[#F2F6F3]/90 backdrop-blur-md px-4 sm:px-6 lg:px-7 py-3 flex flex-wrap items-center justify-between gap-3">
          {isCmsView ? (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-medium text-outline">Ngữ cảnh CMS:</span>
              <span className="px-3 py-1 rounded-full bg-white shadow-2xs font-mono font-semibold text-on-surface">
                {studio.selectedDomainSlug}
              </span>
              <span className="text-outline">/</span>
              <span className="px-3 py-1 rounded-full bg-primary-container font-mono font-semibold text-on-primary-container">
                {studio.selectedConceptSlug}
              </span>
            </div>
          ) : (
            <div className="text-xs sm:text-sm font-semibold text-on-surface">
              {VIEW_TITLES[currentView]}
            </div>
          )}

          <div className="flex items-center gap-2.5 ml-auto">
            {studio.isDirty && (
              <span
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-ai-sunlit-bg text-xs font-medium text-ai-sunlit-text shadow-2xs"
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
            <div className="hidden sm:flex items-center gap-2 px-3 py-1 rounded-full bg-white shadow-2xs text-xs">
              <span className="font-mono font-semibold text-on-surface" data-testid="active-username">
                {user.username}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-primary-container text-on-primary-container font-mono text-[11px] font-semibold">
                {isAdmin ? 'Admin' : 'Expert'}
              </span>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:px-7 w-full max-w-none min-w-0 overflow-x-hidden">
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
