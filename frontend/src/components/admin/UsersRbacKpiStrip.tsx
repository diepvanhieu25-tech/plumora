import { Shield, ShieldCheck, UserCheck, Users } from 'lucide-react'
import type { AdminUserItem } from '../../types/admin'
import { BackOfficeKpiCard } from '../ui/BackOfficeKpiCard'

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
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 items-stretch">
      <BackOfficeKpiCard
        variant="spotlight"
        label="Tổng tài khoản"
        value={totalCount}
        helper="Học viên & đội ngũ vận hành"
        icon={Users}
      />

      <BackOfficeKpiCard
        tone="emerald"
        label="Thành viên Pilot"
        value={pilotCount}
        helper={
          excludedTestCount > 0 ? (
            <span className="text-tertiary-dim font-medium">
              {excludedTestCount} Demo/QA (loại khỏi RL)
            </span>
          ) : (
            'Đóng góp dữ liệu Online RL'
          )
        }
        icon={UserCheck}
      />

      <BackOfficeKpiCard
        tone="water"
        label="Chuyên gia & Quản trị"
        value={staffCount}
        helper="Nhân sự vận hành Back-Office"
        icon={Shield}
      />

      <BackOfficeKpiCard
        tone="earth"
        label="Tài khoản đang mở"
        value={activeCount}
        helper="Đủ điều kiện đăng nhập hệ thống"
        icon={ShieldCheck}
      />
    </div>
  )
}
