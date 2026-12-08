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
    <div data-portal="learner" className="min-h-[72vh] flex items-center justify-center p-4 sm:p-6">
      <section
        className="w-full max-w-lg rounded-[24px] bg-surface-bright border border-outline-variant shadow-xl overflow-hidden text-center"
        data-testid="forbidden-403-page"
        role="alert"
      >
        <div className="h-1.5 w-full bg-gradient-to-r from-error via-tertiary to-brand" />

        <div className="p-7 sm:p-9 space-y-5">
          <div className="w-14 h-14 rounded-2xl bg-error-container border border-error/25 flex items-center justify-center mx-auto text-error">
            <ShieldAlert className="w-7 h-7" aria-hidden="true" />
          </div>

          <div className="space-y-2.5">
            <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-mono font-semibold bg-error-container text-on-error-container border border-error/25">
              HTTP 403 · FORBIDDEN_ROLE
            </span>
            <h1 className="text-2xl font-bold tracking-tight text-on-surface">
              Không có quyền truy cập khu vực này
            </h1>
            <p className="text-sm text-outline leading-relaxed">
              Tài khoản hiện tại có vai trò <strong className="text-on-surface">{roleName}</strong>{' '}
              nên không được phép truy cập <strong className="text-on-surface">{portalName}</strong>
              . Hệ thống phân tách nghiêm ngặt các cổng theo quy tắc RBAC.
            </p>
          </div>

          <button
            type="button"
            onClick={onReturnToPortal}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-accent hover:bg-accent-hover text-on-accent transition-colors text-sm font-semibold cursor-pointer"
            data-testid="return-to-own-portal-btn"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Quay về Cổng của tôi</span>
          </button>
        </div>
      </section>
    </div>
  )
}
