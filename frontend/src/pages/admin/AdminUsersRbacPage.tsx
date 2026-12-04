import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Search,
  Shield,
  ShieldCheck,
  UserCheck,
  Users,
  UserX,
} from 'lucide-react'
import { apiAdminListUsers, apiAdminPatchUser } from '../../api/adminApi'
import { PillSelectMenu, type PillSelectOption } from '../../components/ui/PillSelectMenu'
import { SafetyConfirmModal } from '../../components/ui/SafetyConfirmModal'
import { useAutoRefresh } from '../../hooks/useAutoRefresh'
import type { AdminUserItem } from '../../types/admin'

interface AdminUsersRbacPageProps {
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void
}

const PAGE_SIZE = 15

const ROLE_AVATAR_STYLES: Record<AdminUserItem['role'], string> = {
  admin: 'bg-[#143C29] text-white',
  expert: 'bg-[#E3F2FD] text-[#0D62AB]',
  learner: 'bg-[#E4F7EB] text-[#15803D]',
}

const ROLE_OPTIONS: ReadonlyArray<PillSelectOption> = [
  { value: 'learner', label: 'Learner', dotColor: '#28B857', pillClass: 'bg-[#EBF9F0] text-[#15803D]' },
  { value: 'expert', label: 'Expert', dotColor: '#158AE2', pillClass: 'bg-[#E3F2FD] text-[#0D62AB]' },
  { value: 'admin', label: 'Admin', dotColor: '#143C29', pillClass: 'bg-[#143C29] text-white' },
]

const COHORT_OPTIONS: ReadonlyArray<PillSelectOption> = [
  { value: 'pilot', label: 'Pilot', dotColor: '#28B857', pillClass: 'bg-[#E4F7EB] text-[#15803D]' },
  { value: 'standard', label: 'Standard', dotColor: '#0284C7', pillClass: 'bg-[#E0F2FE] text-[#0369A1]' },
  { value: 'demo', label: 'Demo', dotColor: '#64748B', pillClass: 'bg-[#F1F5F9] text-[#475569]' },
]

type UserSortKey = 'name' | 'role' | 'cohort' | 'active'

function getInitials(name: string, username: string): string {
  const src = (name || username || '?').trim()
  const parts = src.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
  }
  return src.slice(0, 2).toUpperCase()
}

export function AdminUsersRbacPage({ onNotify }: AdminUsersRbacPageProps) {
  const [users, setUsers] = useState<AdminUserItem[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [roleFilter, setRoleFilter] = useState('')
  const [cohortFilter, setCohortFilter] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [sortKey, setSortKey] = useState<UserSortKey>('name')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')
  const [page, setPage] = useState(1)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [modalError, setModalError] = useState<string | null>(null)
  const [pendingAction, setPendingAction] = useState<{
    user: AdminUserItem
    patch: { role?: string; cohort_type?: string; is_active?: boolean }
    title: string
    description: string
    variant: 'warning' | 'danger'
  } | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchQuery.trim())
    }, 220)
    return () => window.clearTimeout(timer)
  }, [searchQuery])

  const loadUsers = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true)
      try {
        const res = await apiAdminListUsers({
          role: roleFilter || undefined,
          cohort_type: cohortFilter || undefined,
          q: debouncedQuery || undefined,
        })
        setUsers(res.users)
        setTotalCount(res.total)
        if (!silent) setPage(1)
      } catch (err) {
        if (!silent) {
          onNotify(err instanceof Error ? err.message : 'Không thể tải danh sách tài khoản', 'error')
        }
      } finally {
        if (!silent) setLoading(false)
      }
    },
    [roleFilter, cohortFilter, debouncedQuery, onNotify],
  )

  useEffect(() => {
    void loadUsers(false)
  }, [loadUsers])

  useAutoRefresh(() => {
    void loadUsers(true)
  }, { intervalMs: 30_000, enabled: !pendingAction })

  const sortedUsers = useMemo(() => {
    const copy = [...users]
    const mul = sortDir === 'asc' ? 1 : -1
    copy.sort((a, b) => {
      if (sortKey === 'role') return a.role.localeCompare(b.role) * mul
      if (sortKey === 'cohort') return a.cohort_type.localeCompare(b.cohort_type) * mul
      if (sortKey === 'active') return (Number(a.is_active) - Number(b.is_active)) * mul
      return (a.display_name || a.username).localeCompare(b.display_name || b.username, 'vi') * mul
    })
    return copy
  }, [users, sortKey, sortDir])

  const toggleSort = (key: UserSortKey) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    else {
      setSortKey(key)
      setSortDir('asc')
    }
  }

  const renderSortIcon = (key: UserSortKey) => {
    if (sortKey !== key) return <ArrowUpDown className="w-3 h-3 opacity-45" aria-hidden="true" />
    return sortDir === 'asc'
      ? <ArrowUp className="w-3 h-3 text-[#143C29]" aria-hidden="true" />
      : <ArrowDown className="w-3 h-3 text-[#143C29]" aria-hidden="true" />
  }

  const totalPages = Math.max(1, Math.ceil(sortedUsers.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const pagedUsers = sortedUsers.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  const pilotCount = users.filter((u) => u.cohort_type === 'pilot').length
  const staffCount = users.filter((u) => u.role !== 'learner').length
  const activeCount = users.filter((u) => u.is_active).length

  const executePatch = async (
    u: AdminUserItem,
    patch: { role?: string; cohort_type?: string; is_active?: boolean },
    reason = 'Updated via Admin Users/RBAC console',
  ) => {
    setBusyId(u.id)
    setModalError(null)
    try {
      await apiAdminPatchUser(u.id, { ...patch, reason })
      onNotify(`Đã cập nhật tài khoản ${u.username}.`, 'success')
      setPendingAction(null)
      await loadUsers(false)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi cập nhật tài khoản'
      if (pendingAction) {
        setModalError(msg)
      } else {
        onNotify(msg, 'error')
      }
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-5 text-on-surface" data-testid="admin-users-rbac-page">
      {/* Deep Emerald-Pine Header Banner */}
      <div className="rounded-[24px] bg-[#143C29] text-[#F1FAF5] px-6 py-5 shadow-[0_14px_30px_-16px_rgba(14,47,35,0.42)] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-xl font-bold text-white tracking-tight flex items-center gap-2.5 flex-wrap">
            <span className="w-8 h-8 rounded-full bg-[#30BE5B]/20 text-[#4FD165] flex items-center justify-center shrink-0">
              <Shield className="w-4 h-4" aria-hidden="true" />
            </span>
            <span>Tài khoản &amp; Phân quyền</span>
            <span className="px-2.5 py-0.5 rounded-full bg-white/15 font-mono text-xs font-semibold text-white tabular-nums">
              {totalCount}
            </span>
          </h1>
          <p className="text-xs text-[#BCE3CB]">
            Phân quyền Learner / Expert / Admin, gắn nhãn đoàn hệ Pilot / Standard / Demo và khóa tài khoản có nhật ký kiểm toán.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 text-outline absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm tên / username..."
              aria-label="Tìm kiếm tài khoản"
              data-testid="admin-users-search-input"
              className="rounded-full border border-black/5 bg-white pl-8 pr-3.5 py-1.5 text-xs text-on-surface w-48 focus:outline-none focus:ring-2 focus:ring-[#4FD165]/50 shadow-2xs"
            />
          </div>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            aria-label="Lọc theo vai trò"
            className="rounded-full border border-black/5 bg-white px-3.5 py-1.5 text-xs font-semibold text-on-surface shadow-2xs cursor-pointer"
          >
            <option value="">Tất cả vai trò</option>
            <option value="learner">Learner</option>
            <option value="expert">Expert</option>
            <option value="admin">Admin</option>
          </select>
          <select
            value={cohortFilter}
            onChange={(e) => setCohortFilter(e.target.value)}
            aria-label="Lọc theo đoàn hệ"
            className="rounded-full border border-black/5 bg-white px-3.5 py-1.5 text-xs font-semibold text-on-surface shadow-2xs cursor-pointer"
          >
            <option value="">Tất cả đoàn hệ</option>
            <option value="pilot">Pilot (Người thật)</option>
            <option value="standard">Standard</option>
            <option value="demo">Demo / Seed</option>
          </select>
        </div>
      </div>

      {/* 4-Card KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="pl-surface-card p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-on-surface-variant">
            <span className="font-semibold">Tổng tài khoản</span>
            <span className="w-8 h-8 rounded-full bg-[#E3F2FD] text-[#158AE2] flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </span>
          </div>
          <div className="text-2xl font-bold font-mono text-on-surface tabular-nums">
            {totalCount}
          </div>
        </div>

        <div className="pl-surface-card p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-on-surface-variant">
            <span className="font-semibold">Thành viên Pilot</span>
            <span className="w-8 h-8 rounded-full bg-[#E4F7EB] text-[#28B857] flex items-center justify-center shrink-0">
              <UserCheck className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </span>
          </div>
          <div className="text-2xl font-bold font-mono text-[#28B857] tabular-nums">
            {pilotCount}
          </div>
        </div>

        <div className="pl-surface-card p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-on-surface-variant">
            <span className="font-semibold">Chuyên gia &amp; Quản trị</span>
            <span className="w-8 h-8 rounded-full bg-[#E0F2FE] text-[#0284C7] flex items-center justify-center shrink-0">
              <Shield className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </span>
          </div>
          <div className="text-2xl font-bold font-mono text-[#158AE2] tabular-nums">
            {staffCount}
          </div>
        </div>

        <div className="pl-surface-card p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-on-surface-variant">
            <span className="font-semibold">Đang hoạt động</span>
            <span className="w-8 h-8 rounded-full bg-[#EBF9F0] text-[#15803D] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </span>
          </div>
          <div className="text-2xl font-bold font-mono text-[#15803D] tabular-nums">
            {activeCount}
          </div>
        </div>
      </div>

      {/* Floating Row-Card Users RBAC Table */}
      <div className="pl-surface-card p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-on-surface">Danh sách tài khoản</h2>
            <span className="px-2.5 py-0.5 rounded-full bg-[#F1F6F3] font-mono text-[11px] font-semibold text-on-surface-variant">
              {sortedUsers.length} kết quả
            </span>
          </div>
          <span className="text-[11px] text-outline">
            Nhấp tiêu đề cột để sắp xếp hoặc nhấn vào pill Vai trò / Đoàn hệ để đổi nhanh
          </span>
        </div>

        <div className="overflow-x-auto lg:overflow-visible">
          <table className="pl-data-table min-w-[740px] text-left text-xs">
            <thead>
              <tr>
                <th>
                  <button
                    type="button"
                    onClick={() => toggleSort('name')}
                    className="inline-flex items-center gap-1 hover:text-on-surface cursor-pointer"
                  >
                    <span>Tài khoản</span>
                    {renderSortIcon('name')}
                  </button>
                </th>
                <th>
                  <button
                    type="button"
                    onClick={() => toggleSort('role')}
                    className="inline-flex items-center gap-1 hover:text-on-surface cursor-pointer"
                  >
                    <span>Vai trò (RBAC)</span>
                    {renderSortIcon('role')}
                  </button>
                </th>
                <th>
                  <button
                    type="button"
                    onClick={() => toggleSort('cohort')}
                    className="inline-flex items-center gap-1 hover:text-on-surface cursor-pointer"
                  >
                    <span>Đoàn hệ (Cohort)</span>
                    {renderSortIcon('cohort')}
                  </button>
                </th>
                <th>
                  <button
                    type="button"
                    onClick={() => toggleSort('active')}
                    className="inline-flex items-center gap-1 hover:text-on-surface cursor-pointer"
                  >
                    <span>Trạng thái</span>
                    {renderSortIcon('active')}
                  </button>
                </th>
                <th className="text-right">Hành động</th>
              </tr>
            </thead>
            <tbody>
              {loading && users.length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center text-outline">
                    Đang tải danh sách tài khoản...
                  </td>
                </tr>
              ) : pagedUsers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center text-outline">
                    Không tìm thấy tài khoản nào khớp bộ lọc.
                  </td>
                </tr>
              ) : (
                pagedUsers.map((u) => (
                  <tr
                    key={u.id}
                    className={
                      !u.is_active
                        ? 'pl-data-row-danger'
                        : u.cohort_type === 'pilot'
                          ? 'pl-data-row-highlight'
                          : ''
                    }
                  >
                    <td>
                      <div className="flex items-center gap-3">
                        <span
                          className={`w-9 h-9 rounded-full flex items-center justify-center font-mono text-xs font-bold shrink-0 ${ROLE_AVATAR_STYLES[u.role]}`}
                        >
                          {getInitials(u.display_name, u.username)}
                        </span>
                        <div className="min-w-0">
                          <div className="font-semibold text-on-surface truncate">
                            {u.display_name}
                          </div>
                          <div className="font-mono text-[11px] text-outline truncate">
                            @{u.username}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <PillSelectMenu
                        value={u.role}
                        options={ROLE_OPTIONS}
                        disabled={busyId === u.id}
                        ariaLabel={`Vai trò của @${u.username}`}
                        onChange={(nextRole) => {
                          setModalError(null)
                          setPendingAction({
                            user: u,
                            patch: { role: nextRole },
                            title: `Đổi vai trò của @${u.username}?`,
                            description: `Thay đổi quyền RBAC từ "${u.role}" sang "${nextRole}". Thao tác này sẽ được ghi vào Audit Log.`,
                            variant: nextRole === 'admin' ? 'danger' : 'warning',
                          })
                        }}
                      />
                    </td>
                    <td>
                      <PillSelectMenu
                        value={u.cohort_type}
                        options={COHORT_OPTIONS}
                        disabled={busyId === u.id}
                        ariaLabel={`Đoàn hệ của @${u.username}`}
                        onChange={(nextCohort) => void executePatch(u, { cohort_type: nextCohort })}
                      />
                    </td>
                    <td>
                      {u.is_active ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EBF9F0] px-2.5 py-1 font-medium text-[#15803D]">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#28B857]" />
                          <span>Đang hoạt động</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF1F2] px-2.5 py-1 font-medium text-[#BE123C]">
                          <UserX className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Đã khóa</span>
                        </span>
                      )}
                    </td>
                    <td className="text-right">
                      <button
                        type="button"
                        disabled={busyId === u.id}
                        onClick={() => {
                          setModalError(null)
                          setPendingAction({
                            user: u,
                            patch: { is_active: !u.is_active },
                            title: u.is_active
                              ? `Vô hiệu hóa tài khoản @${u.username}?`
                              : `Mở khóa tài khoản @${u.username}?`,
                            description: u.is_active
                              ? 'Tài khoản sẽ bị thu hồi phiên đăng nhập ngay lập tức và không thể truy cập hệ thống.'
                              : 'Tài khoản sẽ được khôi phục quyền đăng nhập vào hệ thống.',
                            variant: u.is_active ? 'danger' : 'warning',
                          })
                        }}
                        className={`rounded-full px-3.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                          u.is_active
                            ? 'bg-[#FFF1F2] text-[#BE123C] hover:bg-[#BE123C] hover:text-white'
                            : 'bg-[#E4F7EB] text-[#15803D] hover:bg-[#28B857] hover:text-white'
                        }`}
                      >
                        {u.is_active ? 'Vô hiệu hóa' : 'Mở khóa'}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {sortedUsers.length > PAGE_SIZE && (
          <div className="pt-2 flex items-center justify-between text-xs text-on-surface-variant">
            <span>
              Hiển thị {(currentPage - 1) * PAGE_SIZE + 1}–
              {Math.min(currentPage * PAGE_SIZE, sortedUsers.length)} / {sortedUsers.length} tài khoản
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-[#E4EFE9] bg-white hover:bg-[#EDF5F1] disabled:opacity-45 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                Trước
              </button>
              <span className="font-mono font-semibold px-2 tabular-nums">
                {currentPage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-[#E4EFE9] bg-white hover:bg-[#EDF5F1] disabled:opacity-45 cursor-pointer"
              >
                Sau
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>

      <SafetyConfirmModal
        isOpen={pendingAction !== null}
        title={pendingAction?.title ?? ''}
        description={pendingAction?.description ?? ''}
        confirmLabel="Xác nhận thay đổi"
        cancelLabel="Hủy"
        variant={pendingAction?.variant ?? 'warning'}
        errorMessage={modalError}
        isSubmitting={Boolean(pendingAction && busyId === pendingAction.user.id)}
        onConfirm={() => {
          if (pendingAction) {
            void executePatch(pendingAction.user, pendingAction.patch)
          }
        }}
        onCancel={() => {
          setModalError(null)
          setPendingAction(null)
        }}
      />
    </div>
  )
}
