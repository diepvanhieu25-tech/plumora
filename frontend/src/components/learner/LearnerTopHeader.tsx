import type { ReactNode } from 'react'
import { Student } from '@phosphor-icons/react/dist/csr/Student'
import { parseLearnerInternalUrl, type AssessmentSessionMode } from '../../core/router'
import type { ActiveView, LearnerUser } from '../../types'
import { LearnerHeaderAccountMenu } from './LearnerHeaderAccountMenu'
import { NotificationPopover } from './NotificationPopover'

export interface LearnerTopHeaderProps {
  user: LearnerUser
  isFocusView: boolean
  showRailOnDesktop?: boolean
  focusContextLabel?: string
  needsReviewTotal: number
  totalLearned: number
  progressVersion: number
  plumiSlot?: ReactNode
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
}

/**
 * Borderless Minimal Top Header (v11.5):
 * - Always mounted on Overview (Desktop & Mobile) and Focus Mode.
 * - ZERO horizontal border-b line, ZERO vertical border-l divider, ZERO "Learn" badge.
 * - Left: Logo + Plumora + "Chào mừng, [Tên]" (Overview) or "/ [Phiên học]" (Focus Mode).
 * - Right: Universal learner SVG avatar + full display name ONLY (no @username/email).
 */
export function LearnerTopHeader({
  user,
  isFocusView,
  showRailOnDesktop = false,
  focusContextLabel,
  totalLearned,
  progressVersion,
  plumiSlot,
  onNavigate,
  onLogout,
}: LearnerTopHeaderProps) {
  const displayName = (user.display_name || user.username).trim()
  const learnerShortName = displayName.split(/\s+/).slice(-1)[0] || displayName

  return (
    <header className="w-full bg-background/90 backdrop-blur-md sticky top-0 z-30">
      <div
        className={`${
          isFocusView ? 'max-w-[1640px]' : 'max-w-[1560px]'
        } mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3`}
      >
        <div className="flex items-center gap-3 min-w-0">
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
              className="w-8 h-8 rounded-xl object-contain shrink-0"
            />
            <span className="font-headline font-bold text-base sm:text-lg tracking-tight text-on-surface group-hover:text-primary transition-colors">
              Plumora
            </span>
          </button>

          {!isFocusView && (
            <span
              data-testid="header-welcome-greeting"
              className="hidden sm:inline-flex items-center gap-1 ml-1 text-sm text-on-surface-variant truncate"
            >
              <span>Chào mừng,</span>{' '}
              <strong className="font-semibold text-on-surface">{learnerShortName}</strong>
            </span>
          )}

          {isFocusView && focusContextLabel && (
            <div
              data-testid="header-focus-context"
              className="hidden sm:flex items-center gap-2 min-w-0"
            >
              <span className="text-outline-variant font-light" aria-hidden="true">
                /
              </span>
              <span className="text-xs sm:text-sm font-medium text-on-surface-variant truncate">
                {focusContextLabel}
              </span>
            </div>
          )}
        </div>

        {showRailOnDesktop ? (
          <div
            data-testid="learner-header-profile"
            className="flex items-center gap-2.5 min-w-0 pl-1.5 pr-4 py-1.5 rounded-full bg-surface-container-low border border-outline-variant/80"
          >
            <span className="w-8 h-8 rounded-full bg-brand text-on-brand flex items-center justify-center shrink-0">
              <Student className="w-[18px] h-[18px]" weight="regular" aria-hidden="true" />
            </span>
            <span
              data-testid="active-username"
              className="text-[13px] font-semibold text-on-surface truncate max-w-[200px]"
            >
              {displayName}
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-2 shrink-0">
            <NotificationPopover
              hasLearnedAny={totalLearned > 0}
              refreshSignal={progressVersion}
              onNavigateRoadmap={(slug) => onNavigate('domain_roadmap', { domainSlug: slug })}
              onNavigateUrl={(url) => {
                const parsed = parseLearnerInternalUrl(url)
                if (parsed) {
                  onNavigate(parsed.view, {
                    domainSlug: parsed.domainSlug,
                    conceptSlug: parsed.conceptSlug,
                    sessionMode: parsed.sessionMode,
                    blueprintSlug: parsed.blueprintSlug,
                  })
                }
              }}
            />

            {plumiSlot}

            <div
              data-testid="learner-header-profile"
              className="flex items-center gap-2 p-1 sm:pr-3 rounded-full bg-surface-container-low border border-outline-variant/80 max-w-[190px]"
            >
              <span className="w-7 h-7 rounded-full bg-brand text-on-brand flex items-center justify-center shrink-0">
                <Student className="w-4 h-4" weight="regular" aria-hidden="true" />
              </span>
              <span
                data-testid="active-username"
                className="hidden sm:inline text-xs font-semibold text-on-surface truncate"
              >
                {displayName}
              </span>
            </div>

            {!isFocusView && (
              <LearnerHeaderAccountMenu isFocusView={isFocusView} onLogout={onLogout} />
            )}
          </div>
        )}
      </div>
    </header>
  )
}
