import { Compass } from '@phosphor-icons/react/dist/csr/Compass'
import { GitBranch } from '@phosphor-icons/react/dist/csr/GitBranch'
import { SignOut } from '@phosphor-icons/react/dist/csr/SignOut'
import { SquaresFour } from '@phosphor-icons/react/dist/csr/SquaresFour'
import { Target } from '@phosphor-icons/react/dist/csr/Target'
import type { ReactNode } from 'react'
import type { ActiveView } from '../../types'

export interface LearnerFloatingRailProps {
  activeView: ActiveView
  hasActiveGoal: boolean
  needsReviewTotal: number
  discoveryCompleted?: boolean
  showGoalSwitch?: boolean
  plumiSlot?: ReactNode
  notificationSlot?: ReactNode
  onNavigateHub: () => void
  onNavigateRoadmap: () => void
  onNavigateDiscovery: () => void
  onOpenGoalSwitch?: () => void
  onLogout: () => Promise<void>
}

interface RailTooltipProps {
  label: string
  testId?: string
  children: ReactNode
}

function RailTooltip({ label, testId, children }: RailTooltipProps) {
  return (
    <div className="relative group/rail flex items-center justify-center">
      {children}
      <span
        role="tooltip"
        data-testid={testId}
        className="pointer-events-none absolute left-full ml-3.5 top-1/2 -translate-y-1/2 z-40 px-3 py-1.5 rounded-xl bg-brand-deep text-on-brand text-xs font-medium whitespace-nowrap shadow-lg border border-brand-border/90 opacity-0 group-hover/rail:opacity-100 group-has-[:focus-visible]/rail:opacity-100 group-has-[[aria-expanded=true]]/rail:!opacity-0 group-has-[[data-peek-open=true]]/rail:!opacity-0 transition-opacity duration-150 ease-out"
      >
        <span
          aria-hidden="true"
          className="absolute right-full top-1/2 -translate-y-1/2 -mr-1 w-2 h-2 rotate-45 bg-brand-deep border-l border-b border-brand-border/90"
        />
        {label}
      </span>
    </div>
  )
}

interface RailIconButtonProps {
  label: string
  active?: boolean
  badgeDot?: boolean
  testId?: string
  onClick: () => void
  children: ReactNode
}

function RailIconButton({
  label,
  active = false,
  badgeDot = false,
  testId,
  onClick,
  children,
}: RailIconButtonProps) {
  return (
    <RailTooltip label={label}>
      <button
        type="button"
        onClick={onClick}
        data-testid={testId}
        aria-label={label}
        aria-current={active ? 'page' : undefined}
        className={`relative w-[42px] h-[42px] rounded-full flex items-center justify-center transition-[background-color,color] duration-200 ease-out cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-on-brand/70 ${
          active
            ? 'bg-surface-bright text-brand shadow-xs'
            : 'text-on-brand-muted hover:text-on-brand hover:bg-brand-soft'
        }`}
      >
        {children}
        {badgeDot && !active && (
          <span
            aria-hidden="true"
            className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-tertiary-fixed ring-2 ring-brand"
          />
        )}
      </button>
    </RailTooltip>
  )
}

/**
 * 3-Group Vertical Floating App Dock (Desktop Overview >= lg):
 * - Group 1 (Navigation): Hub, Roadmap, Discovery (hidden once completed/skipped/active goal)
 * - Group 2 (Utilities & AI): Goal Switch, Plumi Companion, Notifications
 * - Group 3 (Session Exit): Direct Logout button
 */
export function LearnerFloatingRail({
  activeView,
  hasActiveGoal,
  needsReviewTotal,
  discoveryCompleted = false,
  showGoalSwitch = false,
  plumiSlot,
  notificationSlot,
  onNavigateHub,
  onNavigateRoadmap,
  onNavigateDiscovery,
  onOpenGoalSwitch,
  onLogout,
}: LearnerFloatingRailProps) {
  const showDiscovery = !discoveryCompleted || activeView === 'onboarding_discover'
  const hasUtilityGroup = Boolean((showGoalSwitch && onOpenGoalSwitch) || plumiSlot || notificationSlot)

  return (
    <aside
      data-testid="learner-floating-rail"
      aria-label="Điều hướng cổng Learn"
      className="hidden lg:flex flex-col justify-center items-center gap-4 sticky top-16 h-[calc(100dvh-64px)] self-start shrink-0 z-30"
    >
      {/* Pod 1: Compact Emerald Pill Dock (auto-height, zero dead vertical space) */}
      <nav className="pl-bento-rail w-[64px] py-4 px-2 flex flex-col items-center gap-4">
        {/* Group 1: Navigation */}
        <div className="flex flex-col items-center gap-3">
          <RailIconButton
            label="Tổng quan học tập"
            active={activeView === 'domains'}
            testId="rail-nav-hub-btn"
            onClick={onNavigateHub}
          >
            <SquaresFour className="w-5 h-5" weight="regular" aria-hidden="true" />
          </RailIconButton>

          <RailIconButton
            label={hasActiveGoal ? 'Lộ trình học' : 'Khám phá lộ trình'}
            active={activeView === 'domain_roadmap' || activeView === 'se_roadmap'}
            badgeDot={needsReviewTotal > 0}
            testId="rail-nav-roadmap-btn"
            onClick={onNavigateRoadmap}
          >
            <GitBranch className="w-5 h-5" weight="regular" aria-hidden="true" />
          </RailIconButton>

          {showDiscovery && (
            <RailIconButton
              label="Khảo sát năng lực"
              active={activeView === 'onboarding_discover'}
              testId="nav-discovery-btn"
              onClick={onNavigateDiscovery}
            >
              <Compass className="w-5 h-5" weight="regular" aria-hidden="true" />
            </RailIconButton>
          )}
        </div>

        {/* Group 2: Utilities & AI Companion */}
        {hasUtilityGroup && (
          <div className="flex flex-col items-center gap-3">
            <span className="w-6 h-px bg-on-brand/20 my-0.5" aria-hidden="true" />

            {showGoalSwitch && onOpenGoalSwitch && (
              <RailIconButton
                label="Đổi mục tiêu học tập"
                testId="rail-goal-switch-btn"
                onClick={onOpenGoalSwitch}
              >
                <Target className="w-5 h-5" weight="regular" aria-hidden="true" />
              </RailIconButton>
            )}

            {plumiSlot && (
              <RailTooltip label="Trợ lý Plumi" testId="rail-tooltip-plumi">
                {plumiSlot}
              </RailTooltip>
            )}

            {notificationSlot && (
              <RailTooltip label="Thông báo" testId="rail-tooltip-notifications">
                {notificationSlot}
              </RailTooltip>
            )}
          </div>
        )}
      </nav>

      {/* Pod 2: Detached White Circular Logout Pod */}
      <div data-testid="rail-logout-pod" className="flex items-center justify-center">
        <RailTooltip label="Đăng xuất" testId="rail-tooltip-logout">
          <button
            type="button"
            data-testid="logout-btn"
            aria-label="Đăng xuất"
            onClick={() => void onLogout()}
            className="w-[52px] h-[52px] rounded-full bg-surface-bright border border-outline-variant shadow-sm flex items-center justify-center text-on-surface-variant hover:text-error hover:border-error/40 hover:bg-error-container/50 transition-[background-color,border-color,color] duration-200 ease-out cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
          >
            <SignOut className="w-5 h-5" weight="regular" aria-hidden="true" />
          </button>
        </RailTooltip>
      </div>
    </aside>
  )
}

interface MobileOverviewNavProps {
  activeView: ActiveView
  needsReviewTotal: number
  discoveryCompleted?: boolean
  showGoalSwitch?: boolean
  onNavigateHub: () => void
  onNavigateRoadmap: () => void
  onNavigateDiscovery: () => void
  onOpenGoalSwitch?: () => void
}

/** Compact single-row pill navigation for Learn Overview screens on Mobile/Tablet (< lg). */
export function MobileOverviewNav({
  activeView,
  needsReviewTotal,
  discoveryCompleted = false,
  showGoalSwitch = false,
  onNavigateHub,
  onNavigateRoadmap,
  onNavigateDiscovery,
  onOpenGoalSwitch,
}: MobileOverviewNavProps) {
  const showDiscovery = !discoveryCompleted || activeView === 'onboarding_discover'
  const items = [
    { id: 'hub', label: 'Tổng quan', active: activeView === 'domains', onClick: onNavigateHub },
    {
      id: 'roadmap',
      label: needsReviewTotal > 0 ? `Lộ trình (${needsReviewTotal} ôn)` : 'Lộ trình',
      active: activeView === 'domain_roadmap' || activeView === 'se_roadmap',
      onClick: onNavigateRoadmap,
    },
    ...(showDiscovery
      ? [
          {
            id: 'discovery',
            label: 'Khảo sát',
            active: activeView === 'onboarding_discover',
            onClick: onNavigateDiscovery,
          },
        ]
      : []),
  ]

  return (
    <nav
      aria-label="Điều hướng nhanh Learn"
      data-testid="mobile-overview-nav"
      className="flex lg:hidden items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1"
    >
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={item.onClick}
          className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            item.active
              ? 'bg-brand text-on-brand'
              : 'bg-surface-container-low border border-outline-variant text-on-surface-variant hover:text-on-surface'
          }`}
        >
          {item.label}
        </button>
      ))}
      {showGoalSwitch && onOpenGoalSwitch && (
        <button
          type="button"
          onClick={onOpenGoalSwitch}
          data-testid="mobile-goal-switch-btn"
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-surface-bright border border-outline-variant text-xs font-semibold text-on-surface whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Target className="w-3.5 h-3.5 text-primary shrink-0" weight="regular" aria-hidden="true" />
          <span>Mục tiêu</span>
        </button>
      )}
    </nav>
  )
}
