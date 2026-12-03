import { useCallback, useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Search, Shield, UserCheck, UserX } from 'lucide-react'
import { apiAdminListUsers, apiAdminPatchUser } from '../../api/adminApi'
import { SafetyConfirmModal } from '../../components/ui/SafetyConfirmModal'
import { useAutoRefresh } from '../../hooks/useAutoRefresh'
import type { AdminUserItem } from '../../types/admin'

interface AdminUsersRbacPageProps {
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void
}

const PAGE_SIZE = 15

export function AdminUsersRbacPage({ onNotify }: AdminUsersRbacPageProps) {
  const [users, setUsers] = useState<AdminUserItem[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [roleFilter, setRoleFilter] = useState('')
  const [cohortFilter, setCohortFilter] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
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

  const totalPages = Math.max(1, Math.ceil(users.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const pagedUsers = users.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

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
      <div className="pb-4 border-b border-outline-variant flex flex-wrap items-end justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Shield className="h-5 w-5 text-primary shrink-0" aria-hidden="true" />
          <div>
            <h1 className="text-xl font-bold text-on-surface tracking-tight">
              Tài khoản &amp; Phân quyền ({totalCount})
            </h1>
            <p className="text-xs text-on-surface-variant mt-0.5">
              Phân quyền Learner / Expert / Admin, gắn nhãn đoàn hệ Pilot / Standard / Demo và khóa tài khoản có nhật ký kiểm toán.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 text-outline absolute left-2.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm tên / username..."
              aria-label="Tìm kiếm tài khoản"
              data-testid="admin-users-search-input"
              className="rounded-lg border border-outline-variant bg-surface-bright pl-8 pr-2.5 py-1.5 text-xs w-48 focus:border-primary focus:outline-none"
            />
          </div>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            aria-label="Lọc theo vai trò"
            className="rounded-lg border border-outline-variant bg-surface-bright px-2.5 py-1.5 text-xs"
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
            className="rounded-lg border border-outline-variant bg-surface-bright px-2.5 py-1.5 text-xs"
          >
            <option value="">Tất cả đoàn hệ</option>
            <option value="pilot">Pilot (Người thật)</option>
            <option value="standard">Standard</option>
            <option value="demo">Demo / Seed</option>
          </select>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-outline-variant bg-surface-bright">
        <table className="w-full min-w-[720px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-outline-variant bg-surface-container-low text-outline">
              <th className="px-4 py-3 font-medium">Tài khoản</th>
              <th className="px-3 py-3 font-medium">Vai trò (RBAC)</th>
              <th className="px-3 py-3 font-medium">Đoàn hệ (Cohort)</th>
              <th className="px-3 py-3 font-medium">Trạng thái</th>
              <th className="px-4 py-3 text-right font-medium">Hành động</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-variant/60">
            {loading && users.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-outline">
                  Đang tải danh sách tài khoản...
                </td>
              </tr>
            ) : pagedUsers.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-outline">
                  Không tìm thấy tài khoản nào khớp bộ lọc.
                </td>
              </tr>
            ) : (
              pagedUsers.map((u) => (
                <tr key={u.id} className="hover:bg-background">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-on-surface">{u.display_name}</div>
                    <div className="font-mono text-[11px] text-outline">@{u.username}</div>
                  </td>
                  <td className="px-3 py-3">
                    <select
                      value={u.role}
                      disabled={busyId === u.id}
                      onChange={(e) => {
                        const nextRole = e.target.value
                        setModalError(null)
                        setPendingAction({
                          user: u,
                          patch: { role: nextRole },
                          title: `Đổi vai trò của @${u.username}?`,
                          description: `Thay đổi quyền RBAC từ "${u.role}" sang "${nextRole}". Thao tác này sẽ được ghi vào Audit Log.`,
                          variant: nextRole === 'admin' ? 'danger' : 'warning',
                        })
                      }}
                      className="rounded-md border border-outline-variant bg-background px-2 py-1 text-xs"
                    >
                      <option value="learner">learner</option>
                      <option value="expert">expert</option>
                      <option value="admin">admin</option>
                    </select>
                  </td>
                  <td className="px-3 py-3">
                    <select
                      value={u.cohort_type}
                      disabled={busyId === u.id}
                      onChange={(e) => void executePatch(u, { cohort_type: e.target.value })}
                      className="rounded-md border border-outline-variant bg-background px-2 py-1 text-xs"
                    >
                      <option value="pilot">pilot</option>
                      <option value="standard">standard</option>
                      <option value="demo">demo</option>
                    </select>
                  </td>
                  <td className="px-3 py-3">
                    {u.is_active ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-primary-container px-2.5 py-0.5 font-medium text-on-primary-container">
                        <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        Đang hoạt động
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-error-container px-2.5 py-0.5 font-medium text-error">
                        <UserX className="h-3.5 w-3.5" aria-hidden="true" />
                        Đã khóa
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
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
                      className={`rounded-lg px-3 py-1 text-xs font-medium cursor-pointer ${
                        u.is_active
                          ? 'border border-error/30 bg-error-container text-error hover:opacity-90'
                          : 'border border-primary/30 bg-primary-container text-on-primary-container hover:opacity-90'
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

        {users.length > PAGE_SIZE && (
          <div className="px-4 py-3 border-t border-outline-variant bg-surface-container-low flex items-center justify-between text-xs text-on-surface-variant">
            <span>
              Hiển thị {(currentPage - 1) * PAGE_SIZE + 1}–
              {Math.min(currentPage * PAGE_SIZE, users.length)} / {users.length} tài khoản
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-outline-variant bg-surface-bright disabled:opacity-45 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                Trước
              </button>
              <span className="font-mono font-semibold px-2">
                {currentPage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-outline-variant bg-surface-bright disabled:opacity-45 cursor-pointer"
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
