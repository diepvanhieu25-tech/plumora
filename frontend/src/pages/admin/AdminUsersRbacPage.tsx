import { useCallback, useEffect, useState } from 'react'
import { RefreshCw, Shield, UserCheck, UserX } from 'lucide-react'
import { apiAdminListUsers, apiAdminPatchUser } from '../../api/adminApi'
import type { AdminUserItem } from '../../types/admin'

interface AdminUsersRbacPageProps {
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void
}

export function AdminUsersRbacPage({ onNotify }: AdminUsersRbacPageProps) {
  const [users, setUsers] = useState<AdminUserItem[]>([])
  const [loading, setLoading] = useState(true)
  const [roleFilter, setRoleFilter] = useState('')
  const [cohortFilter, setCohortFilter] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)

  const loadUsers = useCallback(async () => {
    setLoading(true)
    try {
      const res = await apiAdminListUsers({
        role: roleFilter || undefined,
        cohort_type: cohortFilter || undefined,
      })
      setUsers(res.users)
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể tải danh sách tài khoản', 'error')
    } finally {
      setLoading(false)
    }
  }, [roleFilter, cohortFilter, onNotify])

  useEffect(() => {
    void loadUsers()
  }, [loadUsers])

  const handlePatch = async (
    u: AdminUserItem,
    patch: { role?: string; cohort_type?: string; is_active?: boolean },
  ) => {
    setBusyId(u.id)
    try {
      await apiAdminPatchUser(u.id, { ...patch, reason: 'Updated via Admin Users/RBAC console' })
      onNotify(`Đã cập nhật tài khoản ${u.username}.`, 'success')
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
            <h1 className="text-lg font-bold text-stone-900">Quản trị Tài khoản & RBAC (SCR-21)</h1>
            <p className="text-xs text-stone-500">
              Phân quyền Learner / Expert / Admin, gắn nhãn đoàn hệ Pilot / Standard / Demo và khóa tài khoản có Audit Log.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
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
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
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
            ) : (
              users.map((u) => (
                <tr key={u.id} className="hover:bg-stone-50/70">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-stone-900">{u.display_name}</div>
                    <div className="font-mono text-[11px] text-stone-500">@{u.username}</div>
                  </td>
                  <td className="px-3 py-3">
                    <select
                      value={u.role}
                      disabled={busyId === u.id}
                      onChange={(e) => void handlePatch(u, { role: e.target.value })}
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
                      onChange={(e) => void handlePatch(u, { cohort_type: e.target.value })}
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
                      onClick={() => void handlePatch(u, { is_active: !u.is_active })}
                      className={`rounded-lg px-3 py-1 text-xs font-medium ${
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
      </div>
    </div>
  )
}
