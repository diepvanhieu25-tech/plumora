import { GraduationCap, ShieldCheck } from 'lucide-react'
import type { LearnerUser } from '../../types/auth'

export interface BackOfficeAccountMenuProps {
  user: LearnerUser
}

/**
 * Static role-icon identity badge for the Back-Office top header (Plumora v11.7 / D-80):
 * Non-interactive display showing role icon + display name + Vietnamese role title.
 * Notifications and guarded logout live on the left rail.
 */
export function BackOfficeAccountMenu({ user }: BackOfficeAccountMenuProps) {
  const isAdmin = user.role === 'admin'
  const fullName = user.display_name?.trim() || user.username
  const roleShort = isAdmin ? 'Quản trị viên' : 'Chuyên gia Học liệu'
  const RoleIcon = isAdmin ? ShieldCheck : GraduationCap

  return (
    <div
      data-testid="bo-account-badge"
      title={`${fullName} (@${user.username}) · ${roleShort}`}
      className="flex items-center gap-2.5 shrink-0 min-w-0"
    >
      <span
        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
          isAdmin
            ? 'bg-brand text-on-brand'
            : 'bg-primary-container text-primary border border-primary/20'
        }`}
      >
        <RoleIcon className="w-[18px] h-[18px]" strokeWidth={1.85} aria-hidden="true" />
      </span>

      <span className="flex flex-col text-left leading-tight min-w-0">
        <span className="text-xs font-semibold text-on-surface max-w-[130px] sm:max-w-[180px] truncate">
          {fullName}
        </span>
        <span className="text-[11px] text-outline truncate">{roleShort}</span>
      </span>
    </div>
  )
}
