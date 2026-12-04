import { useState } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  BookOpen,
  Cpu,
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
  isLoading: boolean
  onSubmit: (e: React.FormEvent) => Promise<void>
  portalHint?: 'admin' | 'expert'
  onBackHome?: () => void
}

const CAPABILITY_HIGHLIGHTS = [
  {
    icon: Cpu,
    title: 'Trung tâm AI & Kiểm định An toàn',
    detail: 'GNN-PPO · KL <= 0.02 · 1-Click Rollback',
  },
  {
    icon: BookOpen,
    title: 'Studio Đồ thị Tri thức (CMS)',
    detail: '33 khái niệm · Cổng kiểm duyệt 5 trụ cột',
  },
  {
    icon: BarChart3,
    title: 'Phân tích Đoàn hệ & Pilot',
    detail: 'Độ nhớ Ebbinghaus · Phân bố ZPD thực tế',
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
  portalHint = 'admin',
  onBackHome,
}: BackOfficeLoginPageProps) {
  const [showPassword, setShowPassword] = useState(false)

  const railHeadline =
    portalHint === 'expert'
      ? 'Không gian Biên soạn Học liệu & Đồ thị Tri thức'
      : 'Điều hành Học liệu, Học viên & MLOps An toàn'

  const portalBadge = portalHint === 'expert' ? 'Cổng Chuyên gia' : 'Cổng Quản trị'

  return (
    <div
      data-portal="backoffice"
      data-testid="backoffice-login-page"
      className="min-h-screen bg-[#F4F8F5] text-on-surface flex items-center justify-center p-4 sm:p-6 lg:p-8 bg-[radial-gradient(circle_at_top_left,rgba(20,60,41,0.06),transparent_45%),radial-gradient(circle_at_bottom_right,rgba(14,165,233,0.05),transparent_45%)]"
    >
      <div className="w-full max-w-5xl rounded-[24px] bg-white border border-[#DCE7E0] shadow-[0_24px_60px_-24px_rgba(20,60,41,0.18)] overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        {/* Left Rail: Deep Emerald-Pine Command Identity */}
        <aside className="lg:col-span-5 bg-[#143C29] text-white p-7 sm:p-9 flex flex-col justify-between relative overflow-hidden">
          <svg
            aria-hidden="true"
            viewBox="0 0 360 440"
            className="pointer-events-none absolute inset-0 w-full h-full opacity-[0.07]"
            preserveAspectRatio="xMidYMid slice"
          >
            <defs>
              <pattern
                id="bo-login-grid"
                width="28"
                height="28"
                patternUnits="userSpaceOnUse"
              >
                <circle cx="2" cy="2" r="1.25" fill="currentColor" />
              </pattern>
            </defs>
            <rect width="360" height="440" fill="url(#bo-login-grid)" />
            <circle cx="310" cy="60" r="110" fill="none" stroke="currentColor" strokeWidth="1" />
            <circle cx="40" cy="390" r="130" fill="none" stroke="currentColor" strokeWidth="1" />
          </svg>

          <div className="relative z-10">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center shadow-sm shrink-0">
                  <img
                    src="/Logo_Secondary.webp"
                    alt="Logo Plumora"
                    className="w-6 h-6 object-contain"
                  />
                </div>
                <span className="text-sm font-semibold tracking-tight text-white">
                  Plumora Back-Office
                </span>
              </div>
              <span className="bg-white/10 text-emerald-100 border border-white/15 rounded-full px-2.5 py-0.5 text-[11px] font-medium shrink-0">
                Nội bộ · RBAC
              </span>
            </div>

            <div className="mt-7 lg:mt-10 space-y-2.5">
              <h2 className="text-2xl sm:text-[26px] font-bold tracking-tight leading-snug text-white">
                {railHeadline}
              </h2>
              <p className="text-xs sm:text-sm text-emerald-100/80 leading-relaxed">
                Cổng quản trị thống nhất dành cho Chuyên gia Nội dung và Quản trị viên hệ thống Plumora.
              </p>
            </div>

            <div className="hidden lg:flex flex-col gap-3 mt-7">
              {CAPABILITY_HIGHLIGHTS.map(({ icon: Icon, title, detail }) => (
                <div
                  key={title}
                  className="flex items-start gap-3 rounded-2xl bg-white/[0.06] border border-white/10 px-3.5 py-3"
                >
                  <div className="w-8 h-8 rounded-xl bg-emerald-400/15 border border-emerald-300/20 flex items-center justify-center shrink-0 mt-0.5">
                    <Icon className="w-4 h-4 text-emerald-200" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white">{title}</div>
                    <div className="text-[11px] font-mono text-emerald-100/75 mt-0.5">
                      {detail}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="relative z-10 mt-6 lg:mt-8 pt-4 border-t border-white/12 flex flex-wrap items-center justify-between gap-2 text-[11px] text-emerald-100/75">
            <span>Phiên xác thực HTTP-Only Cookie</span>
            <span className="font-mono text-emerald-200">RBAC: Expert / Admin</span>
          </div>
        </aside>

        {/* Right Column: Clean Login Workspace */}
        <section className="lg:col-span-7 bg-white p-7 sm:p-10 lg:p-11 flex flex-col justify-center">
          <div className="flex items-center justify-between gap-3 mb-6">
            {onBackHome ? (
              <button
                type="button"
                onClick={onBackHome}
                data-testid="backoffice-back-home-btn"
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-[#F2F7F4] hover:text-[#143C29] transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Quay về Trang chủ</span>
              </button>
            ) : (
              <span />
            )}

            <span className="rounded-full bg-[#F2F7F4] border border-[#DCE7E0] px-3 py-1 text-[11px] font-semibold text-[#143C29]">
              {portalBadge}
            </span>
          </div>

          <div>
            <h1 className="text-2xl sm:text-[26px] font-bold text-[#0F241A] tracking-tight">
              Đăng nhập Nhân sự Nội bộ
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1.5 leading-relaxed">
              Sử dụng tài khoản Chuyên gia Nội dung hoặc Quản trị viên đã được cấp quyền để truy cập bảng điều khiển.
            </p>
          </div>

          <div
            data-testid="staff-portal-notice"
            className="mt-5 p-3.5 rounded-xl bg-[#F2F7F4] border border-[#D4E4DA] border-l-[3px] border-l-[#143C29] text-xs text-[#1E3A2C] flex items-start gap-2.5 leading-relaxed"
          >
            <ShieldCheck className="w-4 h-4 text-[#143C29] shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Khu vực nội bộ áp dụng kiểm soát vai trò nghiêm ngặt (RBAC). Mọi phiên đăng nhập và thao tác thay đổi đều được ghi nhật ký kiểm toán.
            </span>
          </div>

          {authError && (
            <div
              role="alert"
              data-testid="auth-error-banner"
              className="mt-4 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700 flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{authError}</span>
            </div>
          )}

          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="backoffice-username"
                className="block text-xs font-semibold text-[#0F241A] mb-1.5"
              >
                Tên đăng nhập nhân sự
              </label>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5">
                  <User className="w-4 h-4 text-slate-400" aria-hidden="true" />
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
                  className="block w-full rounded-xl border border-[#D8E2DC] bg-[#F8FAF9] pl-11 pr-4 py-3 text-sm text-[#0F241A] placeholder:text-slate-400 focus:border-[#143C29] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#143C29]/10 transition-all"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="backoffice-password"
                className="block text-xs font-semibold text-[#0F241A] mb-1.5"
              >
                Mật khẩu
              </label>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5">
                  <Lock className="w-4 h-4 text-slate-400" aria-hidden="true" />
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
                  className="block w-full rounded-xl border border-[#D8E2DC] bg-[#F8FAF9] pl-11 pr-11 py-3 text-sm text-[#0F241A] placeholder:text-slate-400 focus:border-[#143C29] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#143C29]/10 transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-slate-400 hover:text-[#0F241A] cursor-pointer"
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
              className="w-full h-12 mt-2 rounded-xl pl-btn-tactile disabled:opacity-50 text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>{isLoading ? 'Đang xác thực...' : 'Đăng nhập Back-Office'}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>
        </section>
      </div>
    </div>
  )
}
