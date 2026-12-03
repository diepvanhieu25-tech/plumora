import { useState } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  Sprout,
  User,
} from 'lucide-react'

export interface BackOfficeLoginPageProps {
  usernameInput: string
  setUsernameInput: (val: string) => void
  passwordInput: string
  setPasswordInput: (val: string) => void
  authError: string | null
  isLoading: boolean
  onSubmit: (e: React.FormEvent) => Promise<void>
  portalHint?: 'admin' | 'expert'
  onBackHome?: () => void
}

export function BackOfficeLoginPage({
  usernameInput,
  setUsernameInput,
  passwordInput,
  setPasswordInput,
  authError,
  isLoading,
  onSubmit,
  portalHint = 'admin',
  onBackHome,
}: BackOfficeLoginPageProps) {
  const [showPassword, setShowPassword] = useState(false)

  return (
    <div
      className="min-h-screen bg-background text-on-surface flex items-center justify-center p-4 sm:p-6"
      data-testid="backoffice-login-page"
    >
      <div className="w-full max-w-md bg-surface-bright rounded-2xl border-2 border-outline-variant overflow-hidden">
        <div className="p-7 sm:p-8 space-y-6">
          <div className="space-y-3">
            {onBackHome && (
              <button
                type="button"
                onClick={onBackHome}
                data-testid="backoffice-back-home-btn"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-on-surface-variant hover:text-primary transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Quay về Trang chủ</span>
              </button>
            )}

            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-primary to-secondary-fixed-dim text-white flex items-center justify-center shrink-0">
                <Sprout className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <span className="text-xs font-mono font-medium text-primary block">
                  Plumora Back-Office Console
                </span>
                <span className="text-xs text-outline">
                  {portalHint === 'expert'
                    ? 'Không gian Biên soạn Học liệu & Đồ thị Tri thức'
                    : 'Hệ thống Quản trị Nội dung, Học viên & MLOps'}
                </span>
              </div>
            </div>

            <div>
              <h1 className="font-headline text-2xl font-bold text-on-surface tracking-tight">
                Đăng nhập Nhân sự Nội bộ
              </h1>
              <p className="text-xs text-on-surface-variant mt-1 leading-relaxed">
                Sử dụng tài khoản Chuyên gia Nội dung hoặc Quản trị viên đã được cấp quyền để truy cập bảng điều khiển.
              </p>
            </div>
          </div>

          <div
            className="p-3 rounded-lg bg-ai-sunlit-bg border border-outline-variant border-l-[3px] border-l-ai-sunlit-border text-xs text-ai-sunlit-text flex items-start gap-2.5"
            data-testid="staff-portal-notice"
          >
            <ShieldCheck className="w-4 h-4 text-tertiary shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Khu vực nội bộ áp dụng kiểm soát vai trò nghiêm ngặt (RBAC). Mọi phiên đăng nhập và thao tác thay đổi đều được ghi nhật ký kiểm toán.
            </span>
          </div>

          {authError && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-error-container border border-error/30 text-xs font-semibold text-error flex items-start gap-2"
              data-testid="auth-error-banner"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{authError}</span>
            </div>
          )}

          <form onSubmit={onSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="backoffice-username"
                className="block text-xs font-semibold text-on-surface mb-1.5"
              >
                Tên đăng nhập nhân sự
              </label>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5">
                  <User className="w-4 h-4 text-outline" aria-hidden="true" />
                </div>
                <input
                  id="backoffice-username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  placeholder="Nhập tên đăng nhập"
                  required
                  data-testid="input-username"
                  className="block w-full rounded-lg border border-outline-variant bg-background pl-10 pr-3.5 py-2.5 text-sm text-on-surface placeholder:text-outline focus:border-primary focus:bg-surface-bright focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="backoffice-password"
                className="block text-xs font-semibold text-on-surface mb-1.5"
              >
                Mật khẩu
              </label>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5">
                  <Lock className="w-4 h-4 text-outline" aria-hidden="true" />
                </div>
                <input
                  id="backoffice-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Nhập mật khẩu"
                  required
                  data-testid="input-password"
                  className="block w-full rounded-lg border border-outline-variant bg-background pl-10 pr-10 py-2.5 text-sm text-on-surface placeholder:text-outline focus:border-primary focus:bg-surface-bright focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-outline hover:text-on-surface cursor-pointer"
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              data-testid="login-submit-btn"
              className="w-full h-11 rounded-xl pl-btn-tactile disabled:opacity-50 text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>{isLoading ? 'Đang xác thực...' : 'Đăng nhập Back-Office'}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>
        </div>

        <div className="px-7 py-3.5 bg-surface-container-low border-t border-outline-variant flex items-center justify-between text-xs text-outline">
          <span>Phiên xác thực HTTP-Only Cookie</span>
          <span className="font-mono">RBAC: Expert / Admin</span>
        </div>
      </div>
    </div>
  )
}
