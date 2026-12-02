import { useCallback, useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, RefreshCw, Search, Shield, UserCheck, UserX } from 'lucide-react'
import { apiAdminListUsers, apiAdminPatchUser } from '../../api/adminApi'
import { SafetyConfirmModal } from '../../components/ui/SafetyConfirmModal'
import type { AdminUserItem } from '../../types/admin'

interface AdminUsersRbacPageProps {
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void
}

const PAGE_SIZE = 15

export function AdminUsersRbacPage({ onNotify }: AdminUsersRbacPageProps) {
  const [users, setUsers] = useState<AdminUserItem[]>([])
  const [loading, setLoading] = useState(true)
  const [roleFilter, setRoleFilter] = useState('')
  const [cohortFilter, setCohortFilter] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [page, setPage] = useState(1)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [pendingAction, setPendingAction] = useState<{
    user: AdminUserItem
    patch: { role?: string; cohort_type?: string; is_active?: boolean }
    title: string
    description: string
    variant: 'warning' | 'danger'
  } | null>(null)

  const loadUsers = useCallback(async () => {
    setLoading(true)
    try {
      const res = await apiAdminListUsers({
        role: roleFilter || undefined,
        cohort_type: cohortFilter || undefined,
      })
      setUsers(res.users)
      setPage(1)
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể tải danh sách tài khoản', 'error')
    } finally {
      setLoading(false)
    }
  }, [roleFilter, cohortFilter, onNotify])

  useEffect(() => {
    void loadUsers()
  }, [loadUsers])

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return users
    return users.filter(
      (u) =>
        u.username.toLowerCase().includes(q) ||
        u.display_name.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q),
    )
  }, [users, searchQuery])

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const pagedUsers = filteredUsers.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  const executePatch = async (
    u: AdminUserItem,
    patch: { role?: string; cohort_type?: string; is_active?: boolean },
  ) => {
    setBusyId(u.id)
    try {
      await apiAdminPatchUser(u.id, { ...patch, reason: 'Updated via Admin Users/RBAC console' })
      onNotify(`Đã cập nhật tài khoản ${u.username}.`, 'success')
      setPendingAction(null)
      await loadUsers()
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Lỗi cập nhật tài khoản', 'error')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-5" data-testid="admin-users-rbac-page">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white p-5">
        <div className="flex items-center gap-2.5">
          <Shield className="h-5 w-5 text-emerald-700" />
          <div>
            <h1 className="text-lg font-bold text-stone-900">Quản trị Tài khoản &amp; RBAC</h1>
            <p className="text-xs text-stone-500">
              Phân quyền Learner / Expert / Admin, gắn nhãn đoàn hệ Pilot / Standard / Demo và khóa tài khoản có Audit Log.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setPage(1)
              }}
              placeholder="Tìm tên / username..."
              aria-label="Tìm kiếm tài khoản"
              className="rounded-lg border border-stone-300 bg-white pl-8 pr-2.5 py-1.5 text-xs w-44 focus:border-emerald-700 focus:outline-none"
            />
          </div>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="">Tất cả vai trò</option>
            <option value="learner">Learner</option>
            <option value="expert">Expert</option>
            <option value="admin">Admin</option>
          </select>
          <select
            value={cohortFilter}
            onChange={(e) => setCohortFilter(e.target.value)}
            className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="">Tất cả đoàn hệ</option>
            <option value="pilot">Pilot (Người thật)</option>
            <option value="standard">Standard</option>
            <option value="demo">Demo / Seed</option>
          </select>
          <button
            type="button"
            onClick={() => void loadUsers()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Làm mới
          </button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white shadow-xs">
        <table className="w-full min-w-[720px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-stone-200 bg-stone-50 text-stone-500">
              <th className="px-4 py-3 font-medium">Tài khoản</th>
              <th className="px-3 py-3 font-medium">Vai trò (RBAC)</th>
              <th className="px-3 py-3 font-medium">Đoàn hệ (Cohort)</th>
              <th className="px-3 py-3 font-medium">Trạng thái</th>
              <th className="px-4 py-3 text-right font-medium">Hành động</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {loading && users.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-stone-500">
                  Đang tải danh sách tài khoản...
                </td>
              </tr>
            ) : pagedUsers.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-stone-500">
                  Không tìm thấy tài khoản nào khớp bộ lọc.
                </td>
              </tr>
            ) : (
              pagedUsers.map((u) => (
                <tr key={u.id} className="hover:bg-stone-50/70">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-stone-900">{u.display_name}</div>
                    <div className="font-mono text-[11px] text-stone-500">@{u.username}</div>
                  </td>
                  <td className="px-3 py-3">
                    <select
                      value={u.role}
                      disabled={busyId === u.id}
                      onChange={(e) => {
                        const nextRole = e.target.value
                        setPendingAction({
                          user: u,
                          patch: { role: nextRole },
                          title: `Đổi vai trò của @${u.username}?`,
                          description: `Thay đổi quyền RBAC từ "${u.role}" sang "${nextRole}". Thao tác này sẽ được ghi vào Audit Log.`,
                          variant: nextRole === 'admin' ? 'danger' : 'warning',
                        })
                      }}
                      className="rounded-md border border-stone-300 bg-white px-2 py-1 text-xs"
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
                      className="rounded-md border border-stone-300 bg-white px-2 py-1 text-xs"
                    >
                      <option value="pilot">pilot</option>
                      <option value="standard">standard</option>
                      <option value="demo">demo</option>
                    </select>
                  </td>
                  <td className="px-3 py-3">
                    {u.is_active ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 font-medium text-emerald-700">
                        <UserCheck className="h-3.5 w-3.5" />
                        Đang hoạt động
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 font-medium text-rose-700">
                        <UserX className="h-3.5 w-3.5" />
                        Đã khóa
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      disabled={busyId === u.id}
                      onClick={() =>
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
                      }
                      className={`rounded-lg px-3 py-1 text-xs font-medium cursor-pointer ${
                        u.is_active
                          ? 'border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                          : 'border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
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

        {filteredUsers.length > PAGE_SIZE && (
          <div className="px-4 py-3 border-t border-stone-200 bg-stone-50/70 flex items-center justify-between text-xs text-stone-600">
            <span>
              Hiển thị {(currentPage - 1) * PAGE_SIZE + 1}–
              {Math.min(currentPage * PAGE_SIZE, filteredUsers.length)} / {filteredUsers.length} tài khoản
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-stone-300 bg-white disabled:opacity-45 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Trước
              </button>
              <span className="font-mono font-semibold px-2">
                {currentPage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-stone-300 bg-white disabled:opacity-45 cursor-pointer"
              >
                Sau
                <ChevronRight className="w-3.5 h-3.5" />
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
        isSubmitting={Boolean(pendingAction && busyId === pendingAction.user.id)}
        onConfirm={() => {
          if (pendingAction) {
            void executePatch(pendingAction.user, pendingAction.patch)
          }
        }}
        onCancel={() => setPendingAction(null)}
      />
    </div>
  )
}
