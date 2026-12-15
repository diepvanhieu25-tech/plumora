import { useState } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Cpu,
  Eye,
  EyeOff,
  GitBranch,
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
  isLoading: boolean
  onSubmit: (e: React.FormEvent) => Promise<void>
  portalHint?: 'admin' | 'expert'
  onBackHome?: () => void
}

const CAPABILITY_HIGHLIGHTS = [
  {
    icon: GitBranch,
    title: 'Đồ thị Tri thức & Học liệu 5 trụ cột',
    desc: 'Biên soạn DAG, Playbook, Sơ đồ DSL, Ngân hàng Rubric và Engineering Lab.',
  },
  {
    icon: BarChart3,
    title: 'Phân tích Lớp học & Trí nhớ',
    desc: 'Theo dõi điểm nghẽn 4 bậc năng lực và tỷ lệ duy trì Ebbinghaus.',
  },
  {
    icon: Cpu,
    title: 'Trung tâm AI Khuyến nghị (GNN-PPO)',
    desc: 'Kiểm định Safety Gate, Online RL và phân quyền RBAC.',
  },
] as const

export function BackOfficeLoginPage({
  usernameInput,
  setUsernameInput,
  passwordInput,
  setPasswordInput,
  authError,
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
      {/* Left Rail: Architectural Plumora Back-Office Brand & Capabilities */}
      <aside className="hidden lg:flex lg:col-span-5 xl:col-span-6 bg-brand text-on-brand relative overflow-hidden flex-col justify-between p-10 xl:p-14">
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 w-full h-full text-on-brand opacity-[0.07]"
        >
          <defs>
            <pattern id="bo-login-grid" width="32" height="32" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="1.25" fill="currentColor" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#bo-login-grid)" />
        </svg>

        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <img
              src="/logo_light.webp"
              alt="Logo Plumora"
              className="w-9 h-9 object-contain shrink-0"
            />
            <span className="text-base font-semibold tracking-tight text-on-brand">
              Plumora Back-Office
            </span>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-brand-soft border border-brand-border text-[11px] font-mono text-accent">
            Nội bộ · RBAC
          </span>
        </div>

        <div className="relative z-10 space-y-6 max-w-lg my-auto py-8">
          <div className="space-y-2">
            <h2 className="text-2xl xl:text-3xl font-semibold tracking-tight leading-snug text-on-brand">
              Điều hành Đồ thị Tri thức, Học viên &amp; Trung tâm AI
            </h2>
            <p className="text-sm text-on-brand-muted leading-relaxed">
              Không gian quản trị thống nhất dành cho Chuyên gia Nội dung và Quản trị viên hệ thống Plumora.
            </p>
          </div>

          <div className="space-y-3">
            {CAPABILITY_HIGHLIGHTS.map((item) => {
              const Icon = item.icon
              return (
                <div
                  key={item.title}
                  className="bg-brand-soft/80 border border-brand-border rounded-xl p-4 flex items-start gap-3.5"
                >
                  <span className="w-9 h-9 rounded-lg bg-brand border border-brand-border text-accent flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-sm font-semibold text-on-brand leading-snug">
                      {item.title}
                    </div>
                    <p className="text-xs text-on-brand-muted leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        <div className="relative z-10 pt-4 border-t border-brand-border/70 flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-on-brand-muted">
          <span>HTTP-Only Session · Audit Log</span>
          <span className="text-accent">RBAC: Expert / Admin</span>
        </div>
      </aside>

      {/* Right Column: Vertically Balanced Internal Login Form */}
      <section className="lg:col-span-7 xl:col-span-6 bg-surface-bright flex flex-col min-h-screen px-6 py-6 sm:px-12 lg:px-14">
        <div className="w-full max-w-[400px] mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 lg:hidden shrink-0">
            <img
              src="/logo_main.webp"
              alt="Logo Plumora"
              className="w-8 h-8 object-contain shrink-0"
            />
            <span className="text-sm font-semibold text-brand whitespace-nowrap">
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

          <span className="hidden lg:inline px-2.5 py-1 rounded-full bg-surface-container-low border border-outline-variant text-[11px] font-mono font-medium text-on-surface-variant whitespace-nowrap">
            Cổng Nội bộ · Expert &amp; Admin
          </span>
        </div>

        <div className="flex-1 flex items-center justify-center py-8">
          <div className="w-full max-w-[400px] space-y-6 bo-panel-enter">
            <div className="space-y-1.5">
              <div className="text-[11px] font-mono font-medium text-primary lg:hidden">
                Cổng Nội bộ · Chuyên gia &amp; Quản trị
              </div>
              <h1 className="text-2xl sm:text-3xl font-semibold text-on-surface tracking-tight">
                Đăng nhập Back-Office
              </h1>
              <p className="text-sm text-outline leading-relaxed">
                Sử dụng tài khoản Chuyên gia Nội dung hoặc Quản trị viên đã được cấp quyền để truy cập bảng điều khiển.
              </p>
            </div>

            {authError && (
              <div
                role="alert"
                data-testid="auth-error-banner"
                className="p-3.5 rounded-xl bg-error-container border border-error/25 text-xs font-semibold text-on-error-container flex items-start gap-2"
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
                    className="block w-full rounded-xl border border-outline-variant bg-surface-bright pl-10 pr-3.5 py-2.5 text-sm text-on-surface placeholder:text-outline focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15 transition-colors"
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
                    className="block w-full rounded-xl border border-outline-variant bg-surface-bright pl-10 pr-10 py-2.5 text-sm text-on-surface placeholder:text-outline focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15 transition-colors"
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
                className="w-full h-11 mt-2 rounded-xl bg-brand hover:bg-brand-soft text-on-brand bo-btn-press disabled:opacity-50 text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>{isLoading ? 'Đang xác thực...' : 'Đăng nhập Back-Office'}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </form>
          </div>
        </div>

        <div
          data-testid="staff-portal-notice"
          className="w-full max-w-[400px] mx-auto pt-4 border-t border-outline-variant/60 flex items-start gap-2 text-xs text-outline leading-relaxed"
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
