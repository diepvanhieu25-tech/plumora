import { useEffect, useState } from 'react'
import { Eye, EyeOff, Loader2, UserPlus } from 'lucide-react'
import { apiAdminCreateStaffUser } from '../../api'
import {
  BO_FIELD_INPUT_CLS,
  BO_FIELD_LABEL_CLS,
  BO_FIELD_SELECT_CLS,
  BackOfficeFormModal,
} from '../ui/BackOfficeFormModal'
import { InfoTooltip } from '../ui/InfoTooltip'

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
  const [showPassword, setShowPassword] = useState(false)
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
    setShowPassword(false)
    setRole('expert')
    setCohortType('qa_internal')
    setError(null)
  }, [isOpen])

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

  return (
    <BackOfficeFormModal
      isOpen={isOpen}
      onClose={onClose}
      submitting={submitting}
      testId="admin-create-staff-modal"
      titleId="admin-create-staff-title"
      title="Tạo tài khoản Nhân sự"
      subtitle="Cấp quyền truy cập Back-Office cho Chuyên gia hoặc Quản trị viên."
      icon={<UserPlus className="h-[18px] w-[18px]" aria-hidden="true" />}
      tone="emerald"
      errorMessage={error}
      errorTestId="admin-create-staff-error"
      onSubmit={(e) => void handleSubmit(e)}
      footerRight={
        <>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="h-9 px-4 rounded-xl border border-outline-variant bg-surface-bright hover:bg-surface-container-low text-xs font-semibold text-on-surface-variant disabled:opacity-45 cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={submitting}
            data-testid="staff-submit-btn"
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-primary hover:bg-primary-dim text-on-primary text-xs font-semibold disabled:opacity-45 cursor-pointer"
          >
            {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
            <span>{submitting ? 'Đang tạo...' : 'Tạo tài khoản Staff'}</span>
          </button>
        </>
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label htmlFor="staff-username-input" className={BO_FIELD_LABEL_CLS}>
            Tên đăng nhập <span className="text-error">*</span>
          </label>
          <input
            id="staff-username-input"
            type="text"
            autoFocus
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="vd: expert_reviewer"
            data-testid="staff-username-input"
            className={`${BO_FIELD_INPUT_CLS} font-mono`}
            required
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="staff-display-name-input" className={BO_FIELD_LABEL_CLS}>
            Tên hiển thị <span className="text-error">*</span>
          </label>
          <input
            id="staff-display-name-input"
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="vd: Chuyên gia Kiểm duyệt"
            data-testid="staff-display-name-input"
            className={BO_FIELD_INPUT_CLS}
            required
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="staff-email-input" className={BO_FIELD_LABEL_CLS}>
          <span>Email</span>
          <span className="text-[11px] font-normal text-outline">(tùy chọn)</span>
        </label>
        <input
          id="staff-email-input"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="expert@plumora.local"
          data-testid="staff-email-input"
          className={BO_FIELD_INPUT_CLS}
        />
      </div>

      <div className="space-y-1.5">
        <label htmlFor="staff-password-input" className={BO_FIELD_LABEL_CLS}>
          Mật khẩu khởi tạo <span className="text-error">*</span>
          <span className="text-[11px] font-normal text-outline">(tối thiểu 8 ký tự)</span>
        </label>
        <div className="relative">
          <input
            id="staff-password-input"
            type={showPassword ? 'text' : 'password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            data-testid="staff-password-input"
            className={`${BO_FIELD_INPUT_CLS} pr-10`}
            required
          />
          <button
            type="button"
            disabled={submitting}
            aria-pressed={showPassword}
            onClick={() => setShowPassword((v) => !v)}
            data-testid="staff-toggle-password-btn"
            aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
            className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg flex items-center justify-center text-outline hover:text-on-surface hover:bg-surface-container-low disabled:opacity-40 cursor-pointer"
          >
            {showPassword ? (
              <EyeOff className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Eye className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label htmlFor="staff-role-select" className={BO_FIELD_LABEL_CLS}>
            Vai trò (RBAC)
          </label>
          <select
            id="staff-role-select"
            value={role}
            onChange={(e) => setRole(e.target.value as 'expert' | 'admin')}
            data-testid="staff-role-select"
            className={BO_FIELD_SELECT_CLS}
          >
            <option value="expert">Expert (Chuyên gia)</option>
            <option value="admin">Admin (Quản trị viên)</option>
          </select>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="staff-cohort-select" className={BO_FIELD_LABEL_CLS}>
            <span>Nhóm tài khoản</span>
            <InfoTooltip
              mode="click"
              icon="info"
              align="right"
              label="Giải thích nhóm QA nội bộ"
              title="Cohort QA nội bộ"
              text="Dữ liệu kiểm thử của tài khoản gắn nhãn QA nội bộ sẽ tự động bị loại khỏi bộ đệm Online RL, báo cáo Pilot Study và phân tích lớp học."
              testId="staff-cohort-info-tip"
            />
          </label>
          <select
            id="staff-cohort-select"
            value={cohortType}
            onChange={(e) => setCohortType(e.target.value as 'qa_internal' | 'standard')}
            data-testid="staff-cohort-select"
            className={BO_FIELD_SELECT_CLS}
          >
            <option value="qa_internal">QA nội bộ (Loại khỏi RL)</option>
            <option value="standard">Standard</option>
          </select>
        </div>
      </div>
    </BackOfficeFormModal>
  )
}
