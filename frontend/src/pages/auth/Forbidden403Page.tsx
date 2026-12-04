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
    <div className="min-h-[72vh] flex items-center justify-center p-4 sm:p-6">
      <section
        className="w-full max-w-lg rounded-[24px] bg-white border border-[#DCE7E0] shadow-[0_20px_50px_-24px_rgba(20,60,41,0.16)] overflow-hidden text-center"
        data-testid="forbidden-403-page"
        role="alert"
      >
        <div className="h-1.5 w-full bg-gradient-to-r from-[#E11D48] via-[#FB7185] to-[#143C29]" />

        <div className="p-7 sm:p-9 space-y-5">
          <div className="w-14 h-14 rounded-2xl bg-[#FFF1F2] border border-[#FECDD3] flex items-center justify-center mx-auto text-[#BE123C]">
            <ShieldAlert className="w-7 h-7" aria-hidden="true" />
          </div>

          <div className="space-y-2.5">
            <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-mono font-semibold bg-[#FFF1F2] text-[#BE123C] border border-[#FECDD3]">
              HTTP 403 · FORBIDDEN_ROLE
            </span>
            <h1 className="text-2xl font-bold tracking-tight text-[#0F241A]">
              Không có quyền truy cập khu vực này
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Tài khoản hiện tại có vai trò <strong className="text-[#0F241A]">{roleName}</strong>{' '}
              nên không được phép truy cập <strong className="text-[#0F241A]">{portalName}</strong>
              . Hệ thống phân tách nghiêm ngặt các cổng theo quy tắc RBAC.
            </p>
          </div>

          <button
            type="button"
            onClick={onReturnToPortal}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl pl-btn-tactile text-sm font-semibold cursor-pointer"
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
