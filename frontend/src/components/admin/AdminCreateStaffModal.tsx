import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, UserPlus, X } from 'lucide-react'
import { apiAdminCreateStaffUser } from '../../api'

interface AdminCreateStaffModalProps {
  isOpen: boolean
  onClose: () => void
  onCreated: (username: string, role: 'expert' | 'admin') => Promise<void>
}

export function AdminCreateStaffModal({
  isOpen,
  onClose,
  onCreated,
}: AdminCreateStaffModalProps) {
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<'expert' | 'admin'>('expert')
  const [cohortType, setCohortType] = useState<'qa_internal' | 'standard'>('qa_internal')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen) return
    setUsername('')
    setDisplayName('')
    setEmail('')
    setPassword('')
    setRole('expert')
    setCohortType('qa_internal')
    setError(null)
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, submitting, onClose])

  if (!isOpen) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!/^[a-zA-Z0-9_.-]{3,64}$/.test(username.trim())) {
      setError('Tên đăng nhập 3–64 ký tự, chỉ gồm chữ, số, "_", ".", "-".')
      return
    }
    if (displayName.trim().length < 2) {
      setError('Tên hiển thị phải có ít nhất 2 ký tự.')
      return
    }
    if (password.length < 8) {
      setError('Mật khẩu phải có ít nhất 8 ký tự.')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      await apiAdminCreateStaffUser({
        username: username.trim(),
        display_name: displayName.trim(),
        email: email.trim() || undefined,
        password,
        role,
        cohort_type: cohortType,
      })
      await onCreated(username.trim(), role)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tạo tài khoản Staff')
    } finally {
      setSubmitting(false)
    }
  }

  const modalContent = (
    <div
      data-portal="backoffice"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-create-staff-title"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-inverse-surface/45 p-4 backdrop-blur-[1px]"
      onClick={() => {
        if (!submitting) onClose()
      }}
      data-testid="admin-create-staff-modal"
    >
      <div
        className="w-full max-w-md rounded-2xl border border-outline-variant bg-surface-bright shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-outline-variant px-5 py-3.5">
          <h3 id="admin-create-staff-title" className="text-sm font-bold text-on-surface flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>Tạo tài khoản Nhân sự (Expert / Admin)</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại tạo Staff"
            className="rounded-lg p-1 text-outline hover:bg-surface-container-low cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5">
          {error && (
            <div
              role="alert"
              data-testid="admin-create-staff-error"
              className="flex items-center gap-2 rounded-lg border border-error/35 bg-error-container px-3 py-2 text-xs font-semibold text-error"
            >
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block text-xs font-medium text-on-surface-variant">
              Tên đăng nhập (username)
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="vd: expert_reviewer"
                data-testid="staff-username-input"
                className="mt-1 w-full rounded-lg border border-outline-variant bg-background px-3 py-1.5 font-mono text-xs text-on-surface"
                required
              />
            </label>
            <label className="block text-xs font-medium text-on-surface-variant">
              Tên hiển thị
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="vd: Chuyên gia Kiểm duyệt"
                data-testid="staff-display-name-input"
                className="mt-1 w-full rounded-lg border border-outline-variant bg-background px-3 py-1.5 text-xs text-on-surface"
                required
              />
            </label>
          </div>

          <label className="block text-xs font-medium text-on-surface-variant">
            Email (tùy chọn)
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="expert@plumora.local"
              data-testid="staff-email-input"
              className="mt-1 w-full rounded-lg border border-outline-variant bg-background px-3 py-1.5 text-xs text-on-surface"
            />
          </label>

          <label className="block text-xs font-medium text-on-surface-variant">
            Mật khẩu khởi tạo (tối thiểu 8 ký tự)
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              data-testid="staff-password-input"
              className="mt-1 w-full rounded-lg border border-outline-variant bg-background px-3 py-1.5 text-xs text-on-surface"
              required
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block text-xs font-medium text-on-surface-variant">
              Vai trò (RBAC)
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as 'expert' | 'admin')}
                data-testid="staff-role-select"
                className="mt-1 w-full rounded-lg border border-outline-variant bg-background px-2.5 py-1.5 text-xs font-semibold text-on-surface cursor-pointer"
              >
                <option value="expert">Expert (Chuyên gia)</option>
                <option value="admin">Admin (Quản trị viên)</option>
              </select>
            </label>
            <label className="block text-xs font-medium text-on-surface-variant">
              Nhóm nội bộ (Cohort)
              <select
                value={cohortType}
                onChange={(e) => setCohortType(e.target.value as 'qa_internal' | 'standard')}
                data-testid="staff-cohort-select"
                className="mt-1 w-full rounded-lg border border-outline-variant bg-background px-2.5 py-1.5 text-xs font-semibold text-on-surface cursor-pointer"
              >
                <option value="qa_internal">QA nội bộ (Loại khỏi RL)</option>
                <option value="standard">Standard</option>
              </select>
            </label>
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-outline-variant px-3.5 py-1.5 text-xs font-semibold text-on-surface-variant cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting}
              data-testid="staff-submit-btn"
              className="rounded-xl bg-primary hover:bg-primary-dim text-on-primary px-4 py-1.5 text-xs font-bold disabled:opacity-45 cursor-pointer"
            >
              {submitting ? 'Đang tạo...' : 'Tạo tài khoản Staff'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent
}
