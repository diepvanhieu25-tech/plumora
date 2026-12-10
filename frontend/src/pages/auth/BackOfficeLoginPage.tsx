import { useState } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  User,
} from 'lucide-react'

export interface BackOfficeLoginPageProps {
  usernameInput: string
  setUsernameInput: (val: string) => void
  passwordInput: string
  setPasswordInput: (val: string) => void
  authError: string | null
  logoutNotice?: string | null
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
  logoutNotice = null,
  isLoading,
  onSubmit,
  onBackHome,
}: BackOfficeLoginPageProps) {
  const [showPassword, setShowPassword] = useState(false)

  return (
    <main
      data-portal="backoffice"
      data-testid="backoffice-login-page"
      className="min-h-screen w-full bg-surface text-on-surface grid grid-cols-1 lg:grid-cols-12"
    >
      {/* Left Rail: Architectural Knowledge-Graph & Control Scene */}
      <aside className="hidden lg:flex lg:col-span-6 bg-brand text-on-brand relative overflow-hidden flex-col justify-between p-10 xl:p-14">
        <img
          src="/images/auth-backoffice-scene.webp"
          alt="Sơ đồ cấu trúc hệ thống phân tầng và điều khiển trung tâm Plumora Back-Office"
          className="absolute inset-0 w-full h-full object-cover object-center scale-[1.12] origin-top-left"
        />
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-pub-woods/95 via-pub-woods/60 to-transparent"
        />
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-72 bg-gradient-to-t from-pub-woods from-45% via-pub-woods/90 via-72% to-transparent"
        />

        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <img
              src="/Logo_Secondary.webp"
              alt="Logo Plumora"
              className="w-7 h-7 object-contain brightness-125"
            />
            <span className="text-sm font-semibold tracking-tight text-pub-paper">
              Plumora Back-Office
            </span>
          </div>
          <span className="text-xs font-mono text-pub-cricket">
            Nội bộ · RBAC
          </span>
        </div>

        <div className="relative z-10 space-y-4 max-w-lg">
          <div className="space-y-2">
            <h2 className="text-2xl xl:text-3xl font-semibold tracking-tight leading-snug text-pub-paper">
              Điều hành Đồ thị Tri thức, Học viên &amp; Trung tâm AI
            </h2>
            <p className="text-sm text-pub-eggs/85 leading-relaxed">
              Không gian quản trị thống nhất dành cho Chuyên gia Nội dung và Quản trị viên hệ thống Plumora.
            </p>
          </div>

          <div className="pt-4 border-t border-pub-genever/70 flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-pub-watercolour">
            <span>HTTP-Only Session · Audit Log</span>
            <span className="text-pub-cricket">RBAC: Expert / Admin</span>
          </div>
        </div>
      </aside>

      {/* Right Column: Clean Internal Login Form */}
      <section className="lg:col-span-6 bg-surface-bright flex flex-col justify-between px-6 py-8 sm:px-12 sm:py-10 lg:px-16 lg:py-12">
        <div className="w-full max-w-md mx-auto">
          <div className="flex items-center justify-between gap-3 mb-6 lg:mb-8">
            <div className="flex items-center gap-2 lg:hidden shrink-0">
              <img
                src="/Logo_Secondary.webp"
                alt="Logo Plumora"
                className="w-6 h-6 object-contain"
              />
              <span className="text-sm font-semibold text-pub-woods whitespace-nowrap">
                Plumora Back-Office
              </span>
            </div>

            {onBackHome ? (
              <button
                type="button"
                onClick={onBackHome}
                data-testid="backoffice-back-home-btn"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-outline hover:text-on-surface transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Trang chủ</span>
              </button>
            ) : (
              <span className="hidden lg:inline" />
            )}

            <span className="hidden lg:inline text-xs font-mono font-medium text-pub-genever whitespace-nowrap">
              Cổng Nội bộ · Chuyên gia &amp; Quản trị
            </span>
          </div>

          <div className="mb-2 text-[11px] font-mono font-medium text-pub-genever lg:hidden">
            Cổng Nội bộ · Chuyên gia &amp; Quản trị
          </div>

          <div className="space-y-1.5">
            <h1 className="text-2xl sm:text-3xl font-semibold text-on-surface tracking-tight">
              Đăng nhập Nhân sự Nội bộ
            </h1>
            <p className="text-sm text-outline leading-relaxed">
              Sử dụng tài khoản Chuyên gia Nội dung hoặc Quản trị viên đã được cấp quyền để truy cập bảng điều khiển.
            </p>
          </div>

          {logoutNotice && (
            <div
              role="status"
              data-testid="logout-notice-banner"
              className="mt-5 rounded-lg border border-pub-watercolour/80 bg-pub-eggs/75 px-3.5 py-2.5 text-xs font-medium text-pub-woods flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4 text-pub-zucchini shrink-0" aria-hidden="true" />
              <span>{logoutNotice}</span>
            </div>
          )}

          {authError && (
            <div
              role="alert"
              data-testid="auth-error-banner"
              className="mt-5 p-3.5 rounded-lg bg-error-container border border-error/25 text-xs font-semibold text-on-error-container flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{authError}</span>
            </div>
          )}

          <form onSubmit={onSubmit} className="mt-6 space-y-4">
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
                  className="block w-full rounded-lg border border-outline-variant bg-surface-container-low pl-10 pr-3.5 py-2.5 text-sm text-on-surface placeholder:text-outline focus:border-primary focus:bg-surface-bright focus:outline-none focus:ring-2 focus:ring-primary/15 transition-colors"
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
                  className="block w-full rounded-lg border border-outline-variant bg-surface-container-low pl-10 pr-10 py-2.5 text-sm text-on-surface placeholder:text-outline focus:border-primary focus:bg-surface-bright focus:outline-none focus:ring-2 focus:ring-primary/15 transition-colors"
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
              className="w-full h-11 mt-2 rounded-lg bg-pub-zucchini hover:bg-pub-woods text-pub-paper transition-colors disabled:opacity-50 text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>{isLoading ? 'Đang xác thực...' : 'Đăng nhập Back-Office'}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>
        </div>

        <div
          data-testid="staff-portal-notice"
          className="w-full max-w-md mx-auto mt-8 pt-4 border-t border-outline-variant/70 flex items-start gap-2 text-xs text-outline leading-relaxed"
        >
          <ShieldCheck className="w-4 h-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            Khu vực nội bộ áp dụng kiểm soát vai trò RBAC nghiêm ngặt và ghi nhật ký kiểm toán mọi thao tác.
          </span>
        </div>
      </section>
    </main>
  )
}
