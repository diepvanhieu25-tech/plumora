import { ArrowLeft, ShieldAlert } from 'lucide-react'
import type { LearnerUser, PortalKind } from '../../types'

interface Forbidden403PageProps {
  userRole: LearnerUser['role']
  attemptedPortal: PortalKind
  onReturnToPortal: () => void
}

export function Forbidden403Page({
  userRole,
  attemptedPortal,
  onReturnToPortal,
}: Forbidden403PageProps) {
  const portalName =
    attemptedPortal === 'admin'
      ? 'Cổng Quản trị (Admin)'
      : attemptedPortal === 'expert'
        ? 'Cổng Chuyên gia (Expert)'
        : 'Cổng Học viên (Learner)'

  const roleName =
    userRole === 'admin' ? 'Admin' : userRole === 'expert' ? 'Chuyên gia' : 'Học viên'

  return (
    <section
      className="max-w-xl mx-auto my-12 bg-surface-bright rounded-xl border border-error/30 p-8 text-center space-y-5"
      data-testid="forbidden-403-page"
      role="alert"
    >
      <div className="w-12 h-12 rounded-xl bg-error-container border border-error/30 flex items-center justify-center mx-auto text-error">
        <ShieldAlert className="w-6 h-6" aria-hidden="true" />
      </div>

      <div className="space-y-2">
        <span className="inline-block text-xs font-mono font-semibold px-3 py-1 rounded bg-error-container text-error border border-error/30">
          HTTP 403 · FORBIDDEN_ROLE
        </span>
        <h1 className="font-editorial text-2xl font-semibold text-on-surface">
          Không có quyền truy cập khu vực này
        </h1>
        <p className="text-sm text-on-surface-variant leading-relaxed">
          Tài khoản hiện tại có vai trò <strong>{roleName}</strong> nên không được phép truy cập{' '}
          <strong>{portalName}</strong>. Hệ thống phân tách nghiêm ngặt các cổng theo quy tắc RBAC.
        </p>
      </div>

      <button
        type="button"
        onClick={onReturnToPortal}
        className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-primary hover:bg-primary-dim text-on-primary text-sm font-semibold cursor-pointer transition-colors"
        data-testid="return-to-own-portal-btn"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        Quay về Cổng của tôi
      </button>
    </section>
  )
}
