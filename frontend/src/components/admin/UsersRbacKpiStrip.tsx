import { Shield, ShieldCheck, UserCheck, Users } from 'lucide-react'
import type { AdminUserItem } from '../../types/admin'

export function UsersRbacKpiStrip({
  totalCount,
  users,
}: {
  totalCount: number
  users: AdminUserItem[]
}) {
  const pilotCount = users.filter((u) => u.cohort_type === 'pilot').length
  const excludedTestCount = users.filter(
    (u) => u.cohort_type === 'demo' || u.cohort_type === 'qa_internal',
  ).length
  const staffCount = users.filter((u) => u.role !== 'learner').length
  const activeCount = users.filter((u) => u.is_active).length

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <div className="pl-bo-spotlight p-4 space-y-2">
        <div className="flex items-center justify-between text-xs text-on-brand-muted">
          <span className="font-medium">Tổng tài khoản</span>
          <span className="w-8 h-8 rounded-lg bg-brand-soft border border-brand-border text-accent flex items-center justify-center shrink-0">
            <Users className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          </span>
        </div>
        <div className="text-2xl font-semibold font-mono text-on-brand tabular-nums">
          {totalCount}
        </div>
      </div>

      <div className="pl-surface-card p-4 space-y-2">
        <div className="flex items-center justify-between text-xs text-on-surface-variant">
          <span className="font-medium">Thành viên Pilot</span>
          <span className="w-8 h-8 rounded-lg bg-primary-container text-primary flex items-center justify-center shrink-0">
            <UserCheck className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          </span>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <div className="text-2xl font-semibold font-mono text-primary tabular-nums">
            {pilotCount}
          </div>
          {excludedTestCount > 0 && (
            <span className="text-[11px] font-mono text-tertiary font-medium">
              {excludedTestCount} Demo/QA (loại khỏi RL)
            </span>
          )}
        </div>
      </div>

      <div className="pl-surface-card p-4 space-y-2">
        <div className="flex items-center justify-between text-xs text-on-surface-variant">
          <span className="font-medium">Chuyên gia &amp; Quản trị</span>
          <span className="w-8 h-8 rounded-lg bg-surface-container-low text-brand flex items-center justify-center shrink-0">
            <Shield className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          </span>
        </div>
        <div className="text-2xl font-semibold font-mono text-brand tabular-nums">
          {staffCount}
        </div>
      </div>

      <div className="pl-surface-card p-4 space-y-2">
        <div className="flex items-center justify-between text-xs text-on-surface-variant">
          <span className="font-medium">Tài khoản Mở (Active)</span>
          <span className="w-8 h-8 rounded-lg bg-ai-sunlit-bg text-ai-sunlit-text border border-ai-sunlit-border/50 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          </span>
        </div>
        <div className="text-2xl font-semibold font-mono text-on-surface tabular-nums">
          {activeCount}
        </div>
      </div>
    </div>
  )
}
