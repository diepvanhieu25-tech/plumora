import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Search, Shield, ShieldCheck, Trash2, UserCheck, Users, UserX } from 'lucide-react'
import { apiAdminDeleteUser, apiAdminListUsers, apiAdminPatchUser } from '../../api/adminApi'
import { UserProvenanceBadge } from '../../components/admin/UsersRbacCohortLegend'
import { InfoTooltip } from '../../components/ui/InfoTooltip'
import {
  COHORT_OPTIONS,
  ROLE_AVATAR_STYLES,
  ROLE_OPTIONS,
  getUserInitials,
} from '../../components/admin/usersRbacOptions'
import { PillSelectMenu } from '../../components/ui/PillSelectMenu'
import { SafetyConfirmModal } from '../../components/ui/SafetyConfirmModal'
import { useAutoRefresh } from '../../hooks/useAutoRefresh'
import { getCached, invalidateCache, setCached } from '../../utils/backofficeCache'
import type { AdminUserItem } from '../../types/admin'

interface AdminUsersRbacPageProps {
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void
}

const PAGE_SIZE = 15

type UserSortKey = 'name' | 'role' | 'cohort' | 'active'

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
    actionType?: 'patch' | 'delete'
    patch: { role?: string; cohort_type?: string; is_active?: boolean }
    title: string
    description: string
    confirmLabel?: string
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
      const cacheKey = `admin-users:${roleFilter}:${cohortFilter}:${debouncedQuery}`
      const cached = !silent ? getCached<{ users: AdminUserItem[]; total: number }>(cacheKey) : null
      if (cached) {
        setUsers(cached.users)
        setTotalCount(cached.total)
        setLoading(false)
      } else if (!silent) {
        setLoading(true)
      }
      try {
        const res = await apiAdminListUsers({
          role: roleFilter || undefined,
          cohort_type: cohortFilter || undefined,
          q: debouncedQuery || undefined,
        })
        setCached(cacheKey, { users: res.users, total: res.total })
        setUsers(res.users)
        setTotalCount(res.total)
        if (!silent && !cached) setPage(1)
      } catch (err) {
        if (!silent && !cached) {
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
      ? <ArrowUp className="w-3 h-3 text-on-surface" aria-hidden="true" />
      : <ArrowDown className="w-3 h-3 text-on-surface" aria-hidden="true" />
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
      invalidateCache('admin-users:')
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

  const executeDelete = async (u: AdminUserItem) => {
    setBusyId(u.id)
    setModalError(null)
    try {
      await apiAdminDeleteUser(u.id)
      invalidateCache('admin-users:')
      onNotify(`Đã xóa vĩnh viễn tài khoản @${u.username}.`, 'success')
      setPendingAction(null)
      await loadUsers(false)
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Không thể xóa tài khoản')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-5 text-on-surface" data-testid="admin-users-rbac-page">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-outline">
          <span>Tổng cộng</span>
          <span className="px-2 py-0.5 rounded-md bg-surface-bright border border-outline-variant font-mono font-semibold text-on-surface tabular-nums">
            {totalCount}
          </span>
          <span>tài khoản</span>
        </div>

        <div className="flex flex-wrap items-center gap-2 lg:flex-nowrap lg:shrink-0">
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
              className="rounded-lg border border-outline-variant bg-surface-bright pl-8 pr-3.5 py-1.5 text-xs text-on-surface w-48 focus:outline-none focus:border-primary"
            />
          </div>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            aria-label="Lọc theo vai trò"
            className="rounded-lg border border-outline-variant bg-surface-bright px-3 py-1.5 text-xs font-medium text-on-surface cursor-pointer"
          >
            <option value="">Tất cả vai trò</option>
            <option value="learner">Learner</option>
            <option value="expert">Expert</option>
            <option value="admin">Admin</option>
          </select>
          <div className="flex items-center gap-1">
            <select
              value={cohortFilter}
              onChange={(e) => setCohortFilter(e.target.value)}
              aria-label="Lọc theo nhóm học viên"
              className="rounded-lg border border-outline-variant bg-surface-bright px-3 py-1.5 text-xs font-medium text-on-surface cursor-pointer"
            >
              <option value="">Tất cả nhóm học viên</option>
              <option value="pilot">Pilot (Thực nghiệm)</option>
              <option value="standard">Standard</option>
            </select>
            <InfoTooltip
              text="Pilot: học viên tham gia thử nghiệm đóng góp mẫu cho Online RL. Standard: học viên phổ thông và nhân sự nội bộ."
              align="right"
            />
          </div>
        </div>
      </div>

      {/* MSU Green Spotlight KPI + 3 Harmonic Brand KPIs */}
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
          <div className="text-2xl font-semibold font-mono text-primary tabular-nums">
            {pilotCount}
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

      {/* Floating Row-Card Users RBAC Table */}
      <div className="pl-surface-card p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-on-surface">Danh sách tài khoản</h2>
            <span className="px-2.5 py-0.5 rounded-full bg-surface-container-low font-mono text-[11px] font-semibold text-on-surface-variant">
              {sortedUsers.length} kết quả
            </span>
          </div>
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
                    <span>Nhóm học viên (Cohort)</span>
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
                          {getUserInitials(u.display_name, u.username)}
                        </span>
                        <div className="min-w-0 space-y-0.5">
                          <div className="font-semibold text-on-surface truncate">
                            {u.display_name}
                          </div>
                          <div className="font-mono text-[11px] text-outline truncate">
                            @{u.username}
                          </div>
                          <UserProvenanceBadge user={u} />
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
                        ariaLabel={`Nhóm học viên của @${u.username}`}
                        onChange={(nextCohort) => void executePatch(u, { cohort_type: nextCohort })}
                      />
                    </td>
                    <td>
                      {u.is_active ? (
                        <div className="space-y-0.5">
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-on-surface">
                            <span className="w-1.5 h-1.5 rounded-full bg-primary" />
                            <span>Đang hoạt động</span>
                          </span>
                          <div className="text-[11px] font-mono text-outline">
                            {u.last_login_at
                              ? `Đăng nhập: ${new Date(u.last_login_at).toLocaleDateString('vi-VN')}`
                              : 'Chưa đăng nhập'}
                          </div>
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-error">
                          <UserX className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Đã khóa</span>
                        </span>
                      )}
                    </td>
                    <td className="text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={busyId === u.id}
                          onClick={() => {
                            setModalError(null)
                            setPendingAction({
                              user: u,
                              actionType: 'patch',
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
                          className={`rounded-lg px-2.5 py-1 text-xs font-medium border transition-colors cursor-pointer ${
                            u.is_active
                              ? 'border-outline-variant bg-surface-bright text-on-surface-variant hover:border-error/40 hover:bg-error-container hover:text-error'
                              : 'border-primary/35 bg-primary-container text-primary hover:bg-primary hover:text-white'
                          }`}
                        >
                          {u.is_active ? 'Vô hiệu hóa' : 'Mở khóa'}
                        </button>
                        {u.role !== 'admin' && (
                          <button
                            type="button"
                            disabled={busyId === u.id}
                            data-testid={`admin-delete-user-${u.username}`}
                            title="Xóa vĩnh viễn tài khoản không hợp lệ"
                            onClick={() => {
                              setModalError(null)
                              setPendingAction({
                                user: u,
                                actionType: 'delete',
                                patch: {},
                                title: `Xóa vĩnh viễn @${u.username}?`,
                                description: 'Xóa hoàn toàn tài khoản này và telemetry gắn theo user khỏi CSDL.',
                                confirmLabel: 'Xóa vĩnh viễn',
                                variant: 'danger',
                              })
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-error/35 bg-surface-bright px-2 py-1 text-xs font-semibold text-error hover:bg-error hover:text-white transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Xóa</span>
                          </button>
                        )}
                      </div>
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
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-outline-variant bg-surface-bright hover:bg-surface-container-low disabled:opacity-45 cursor-pointer"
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
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-outline-variant bg-surface-bright hover:bg-surface-container-low disabled:opacity-45 cursor-pointer"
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
        confirmLabel={pendingAction?.confirmLabel ?? 'Xác nhận thay đổi'}
        cancelLabel="Hủy"
        variant={pendingAction?.variant ?? 'warning'}
        errorMessage={modalError}
        isSubmitting={Boolean(pendingAction && busyId === pendingAction.user.id)}
        onConfirm={() => {
          if (!pendingAction) return
          if (pendingAction.actionType === 'delete') {
            void executeDelete(pendingAction.user)
          } else {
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
