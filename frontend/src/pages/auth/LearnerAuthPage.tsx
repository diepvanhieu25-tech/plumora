import { useEffect, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  Mail,
  MailCheck,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react'
import { apiGetAuthProviders, apiResendVerification } from '../../api'
import { StatusAlertBanner } from '../../components/ui/StatusAlertBanner'
import { GOOGLE_LOGO_PATHS } from '../../data/googleLogoPaths'
import type { AuthProvidersStatus } from '../../types'

export interface VerificationPendingInfo {
  email: string
  emailMasked: string
  cooldownS: number
  deliveryProvider?: string | null
}

interface LearnerAuthPageProps {
  authMode: 'login' | 'register'
  setAuthMode: (mode: 'login' | 'register') => void
  usernameInput: string
  setUsernameInput: (val: string) => void
  displayNameInput: string
  setDisplayNameInput: (val: string) => void
  passwordInput: string
  setPasswordInput: (val: string) => void
  pilotCodeInput?: string
  onPilotCodeChange?: (val: string) => void
  authError: string | null
  isLoading: boolean
  verificationPending?: VerificationPendingInfo | null
  onClearVerificationPending?: () => void
  onSubmit: (e: React.FormEvent) => Promise<void>
  onBackHome?: () => void
}

export function LearnerAuthPage({
  authMode,
  setAuthMode,
  usernameInput,
  setUsernameInput,
  displayNameInput,
  setDisplayNameInput,
  passwordInput,
  setPasswordInput,
  pilotCodeInput = '',
  onPilotCodeChange,
  authError,
  isLoading,
  verificationPending = null,
  onClearVerificationPending,
  onSubmit,
  onBackHome,
}: LearnerAuthPageProps) {
  const [showPassword, setShowPassword] = useState(false)
  const [providers, setProviders] = useState<AuthProvidersStatus>({
    google_enabled: false,
    github_enabled: false,
    smtp_enabled: false,
  })
  const [cooldownLeft, setCooldownLeft] = useState(0)
  const [resending, setResending] = useState(false)
  const [resendFeedback, setResendFeedback] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    void apiGetAuthProviders().then((st) => {
      if (active) setProviders(st)
    })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (verificationPending) {
      setCooldownLeft(verificationPending.cooldownS || 60)
      setResendFeedback(null)
    }
  }, [verificationPending])

  useEffect(() => {
    if (cooldownLeft <= 0) return
    const timer = window.setInterval(() => {
      setCooldownLeft((c) => Math.max(0, c - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [cooldownLeft])

  async function handleResend() {
    if (!verificationPending || cooldownLeft > 0 || resending) return
    setResending(true)
    setResendFeedback(null)
    try {
      const res = await apiResendVerification(verificationPending.email)
      setResendFeedback(res.message)
      setCooldownLeft(res.resend_cooldown_s || 60)
    } catch (err) {
      setResendFeedback(err instanceof Error ? err.message : 'Không thể gửi lại email xác thực.')
    } finally {
      setResending(false)
    }
  }

  const anyOAuthEnabled = providers.google_enabled || providers.github_enabled
  const queryPilotCode =
    typeof window !== 'undefined'
      ? (
          new URLSearchParams(window.location.search).get('pilot') ||
          new URLSearchParams(window.location.search).get('pilot_code') ||
          ''
        ).trim()
      : ''
  const effectivePilotCode = pilotCodeInput.trim() || queryPilotCode
  const pilotQuery = effectivePilotCode ? `?pilot_code=${encodeURIComponent(effectivePilotCode)}` : ''

  return (
    <main
      data-portal="learner"
      aria-label="Đăng nhập không gian học tập Plumora"
      data-testid="learner-auth-page"
      className="min-h-screen w-full bg-pub-paper text-on-surface grid grid-cols-1 lg:grid-cols-12"
    >
      {/* Left Column: Clean Full-Height Form Area */}
      <div className="lg:col-span-6 bg-surface-bright flex flex-col justify-between px-6 py-8 sm:px-12 sm:py-10 lg:px-16 lg:py-12 border-b lg:border-b-0 lg:border-r border-outline-variant">
        <div className="w-full max-w-md mx-auto">
          <div className="flex items-center justify-between gap-4 mb-8">
            <div className="flex items-center gap-2.5">
              <img
                src="/logo_main.webp"
                alt="Logo Plumora"
                className="w-9 h-9 object-contain shrink-0"
              />
              <span className="text-base font-semibold tracking-tight text-on-surface">
                Plumora Learning
              </span>
            </div>

            {onBackHome && (
              <button
                type="button"
                onClick={onBackHome}
                data-testid="auth-back-home-btn"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-pub-genever hover:text-on-surface transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Trang chủ</span>
              </button>
            )}
          </div>

          {verificationPending ? (
            <div
              className="rounded-xl border border-outline-variant bg-pub-stone p-6 space-y-4"
              data-testid="email-verification-pending-card"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-pub-zucchini text-pub-paper flex items-center justify-center shrink-0">
                  <MailCheck className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h1 className="text-xl font-semibold text-on-surface">
                    Kiểm tra hộp thư Email của bạn
                  </h1>
                  <p className="text-xs text-pub-ink-muted">
                    Đã gửi liên kết xác thực tới <strong>{verificationPending.emailMasked}</strong>
                  </p>
                </div>
              </div>
              {verificationPending.deliveryProvider === 'console_fallback' ? (
                <StatusAlertBanner
                  variant="warning"
                  title="Chế độ xác thực nội bộ (chưa bật SMTP)"
                  message="Môi trường này chưa cấu hình máy chủ gửi email (SMTP), nên liên kết kích hoạt chỉ được ghi vào server log. Vui lòng liên hệ quản trị viên để lấy liên kết hoặc quay lại đăng ký bằng Tên đăng nhập (không chứa @) để vào học ngay."
                  data-testid="console-fallback-notice"
                />
              ) : (
                <p className="text-sm text-pub-ink-muted leading-relaxed">
                  Vui lòng mở email từ <strong>Plumora Learning</strong> (kiểm tra thêm thư mục Spam nếu chưa thấy) và bấm vào liên kết trong vòng <strong>30 phút</strong> để kích hoạt tài khoản.
                </p>
              )}
              {resendFeedback && (
                <p className="text-xs font-semibold text-pub-zucchini">{resendFeedback}</p>
              )}
              <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={cooldownLeft > 0 || resending}
                  onClick={() => void handleResend()}
                  data-testid="resend-verification-btn"
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-lg bg-pub-zucchini hover:bg-pub-woods disabled:opacity-45 text-pub-paper text-xs font-semibold transition-colors cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`} aria-hidden="true" />
                  <span>
                    {cooldownLeft > 0 ? `Gửi lại sau ${cooldownLeft}s` : 'Gửi lại Email xác thực'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClearVerificationPending?.()
                    setAuthMode('login')
                  }}
                  className="py-2.5 px-4 rounded-lg bg-surface-bright border border-outline-variant text-xs font-semibold text-on-surface hover:bg-pub-stone transition-colors cursor-pointer"
                >
                  Quay về Đăng nhập
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="space-y-1.5">
                <h1 className="text-2xl sm:text-3xl font-semibold text-on-surface tracking-tight">
                  {authMode === 'login' ? 'Đăng nhập vào lộ trình học' : 'Tạo tài khoản học viên'}
                </h1>
                <p className="text-sm text-pub-ink-muted leading-relaxed">
                  {authMode === 'login'
                    ? 'Tiếp tục lộ trình kỹ thuật và các phòng Lab đang mở dở.'
                    : 'Bắt đầu miễn phí với bài định vị năng lực cá nhân hóa.'}
                </p>
              </div>

              {/* Clean Underline Mode Tabs */}
              <div className="mt-6 border-b border-outline-variant flex items-center gap-6">
                <button
                  type="button"
                  onClick={() => setAuthMode('login')}
                  data-testid="tab-login-btn"
                  className={`pb-2.5 text-sm border-b-2 transition-colors cursor-pointer ${
                    authMode === 'login'
                      ? 'border-pub-zucchini text-on-surface font-semibold'
                      : 'border-transparent text-pub-ink-muted hover:text-on-surface font-medium'
                  }`}
                >
                  Đăng nhập
                </button>
                <button
                  type="button"
                  onClick={() => setAuthMode('register')}
                  data-testid="tab-register-btn"
                  className={`pb-2.5 text-sm border-b-2 transition-colors cursor-pointer ${
                    authMode === 'register'
                      ? 'border-pub-zucchini text-on-surface font-semibold'
                      : 'border-transparent text-pub-ink-muted hover:text-on-surface font-medium'
                  }`}
                >
                  Đăng ký mới
                </button>
              </div>

              {authError && (
                <StatusAlertBanner
                  variant="error"
                  message={authError}
                  className="mt-5"
                  data-testid="auth-error-banner"
                />
              )}

              {anyOAuthEnabled && (
                <>
                  {/* OAuth-First Prominent Full-Width Stacked Options (shown only when configured) */}
                  <div className="mt-6 flex flex-col gap-3">
                    {providers.google_enabled && (
                      <a
                        href={`/api/v1/auth/oauth/google/start${pilotQuery}`}
                        title="Tiếp tục với tài khoản Google"
                        data-testid="oauth-google-btn"
                        className="w-full h-11 px-4 rounded-xl border text-sm font-semibold inline-flex items-center justify-center gap-2.5 transition-[background-color,border-color,box-shadow,transform] duration-150 bg-surface-bright border-outline-variant hover:border-pub-zucchini hover:bg-pub-stone text-on-surface shadow-2xs cursor-pointer"
                      >
                        <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                          {GOOGLE_LOGO_PATHS.map((p) => (
                            <path key={p.fill} fill={p.fill} d={p.d} />
                          ))}
                        </svg>
                        <span>Tiếp tục với Google</span>
                      </a>
                    )}

                    {providers.github_enabled && (
                      <a
                        href={`/api/v1/auth/oauth/github/start${pilotQuery}`}
                        title="Tiếp tục với tài khoản GitHub"
                        data-testid="oauth-github-btn"
                        className="w-full h-11 px-4 rounded-xl border text-sm font-semibold inline-flex items-center justify-center gap-2.5 transition-[background-color,border-color,box-shadow,transform] duration-150 bg-surface-bright border-outline-variant hover:border-pub-zucchini hover:bg-pub-stone text-on-surface shadow-2xs cursor-pointer"
                      >
                        <svg className="w-4 h-4 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M12 .5C5.65.5.5 5.65.5 12a11.5 11.5 0 0 0 7.86 10.92c.58.1.79-.25.79-.56v-2c-3.2.7-3.87-1.54-3.87-1.54-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.78 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.41-2.69 5.39-5.26 5.67.42.36.79 1.06.79 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
                        </svg>
                        <span>Tiếp tục với GitHub</span>
                      </a>
                    )}
                  </div>

                  <div className="my-5 flex items-center gap-3 text-xs text-pub-ink-muted">
                    <span className="h-px flex-1 bg-outline-variant" />
                    <span>hoặc dùng Email &amp; Mật khẩu</span>
                    <span className="h-px flex-1 bg-outline-variant" />
                  </div>
                </>
              )}

              <form onSubmit={onSubmit} className={`${anyOAuthEnabled ? '' : 'mt-6 '}space-y-4`}>
                <div>
                  <label
                    htmlFor="learner-username"
                    className="block text-xs font-semibold text-on-surface mb-1.5"
                  >
                    Email hoặc Tên đăng nhập
                  </label>
                  <div className="relative">
                    <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5">
                      <Mail className="w-4 h-4 text-pub-genever" aria-hidden="true" />
                    </div>
                    <input
                      id="learner-username"
                      name="username"
                      type="text"
                      autoComplete={authMode === 'register' ? 'email' : 'username'}
                      value={usernameInput}
                      onChange={(e) => setUsernameInput(e.target.value)}
                      placeholder={
                        authMode === 'register'
                          ? 'ten.ban@gmail.com hoặc tên đăng nhập'
                          : 'Nhập email hoặc tên đăng nhập'
                      }
                      className="block w-full rounded-lg border border-outline-variant bg-pub-stone/50 pl-10 pr-3.5 py-2.5 text-sm text-on-surface placeholder:text-outline focus:border-pub-zucchini focus:bg-surface-bright focus:outline-none focus:ring-2 focus:ring-pub-zucchini/20 transition-colors duration-150"
                      required
                      data-testid="input-username"
                    />
                  </div>
                  {authMode === 'register' && (
                    <p className="mt-1 text-[11px] text-pub-ink-muted">
                      Nhập Email (có @) để nhận liên kết xác thực, hoặc Tên đăng nhập để tạo tài khoản học ngay.
                    </p>
                  )}
                </div>

                {authMode === 'register' && (
                  <div>
                    <label
                      htmlFor="learner-display-name"
                      className="block text-xs font-semibold text-on-surface mb-1.5"
                    >
                      Họ và tên hiển thị
                    </label>
                    <input
                      id="learner-display-name"
                      name="display_name"
                      type="text"
                      autoComplete="name"
                      value={displayNameInput}
                      onChange={(e) => setDisplayNameInput(e.target.value)}
                      placeholder="Ví dụ: Nguyễn Minh Anh"
                      className="block w-full rounded-lg border border-outline-variant bg-pub-stone/50 px-3.5 py-2.5 text-sm text-on-surface placeholder:text-outline focus:border-pub-zucchini focus:bg-surface-bright focus:outline-none focus:ring-2 focus:ring-pub-zucchini/20 transition-colors duration-150"
                      required
                      data-testid="input-display-name"
                    />
                  </div>
                )}

                <div>
                  <label
                    htmlFor="learner-password"
                    className="block text-xs font-semibold text-on-surface mb-1.5"
                  >
                    Mật khẩu
                  </label>
                  <div className="relative">
                    <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5">
                      <Lock className="w-4 h-4 text-pub-genever" aria-hidden="true" />
                    </div>
                    <input
                      id="learner-password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={authMode === 'login' ? 'current-password' : 'new-password'}
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      placeholder={authMode === 'register' ? 'Tối thiểu 8 ký tự' : 'Nhập mật khẩu'}
                      className="block w-full rounded-lg border border-outline-variant bg-pub-stone/50 pl-10 pr-10 py-2.5 text-sm text-on-surface placeholder:text-outline focus:border-pub-zucchini focus:bg-surface-bright focus:outline-none focus:ring-2 focus:ring-pub-zucchini/20 transition-colors duration-150"
                      required
                      data-testid="input-password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-pub-genever hover:text-on-surface cursor-pointer"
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

                {authMode === 'register' && (
                  <div>
                    <label
                      htmlFor="learner-pilot-code"
                      className="block text-xs font-semibold text-on-surface mb-1.5"
                    >
                      Mã mời Thực nghiệm (Pilot) — tùy chọn
                    </label>
                    <input
                      id="learner-pilot-code"
                      name="pilot_code"
                      type="text"
                      value={pilotCodeInput}
                      onChange={(e) => onPilotCodeChange?.(e.target.value)}
                      placeholder="Nhập mã mời nếu tham gia khảo sát Pilot"
                      className="block w-full rounded-lg border border-outline-variant bg-pub-stone/50 px-3.5 py-2 text-xs text-on-surface placeholder:text-outline focus:border-pub-zucchini focus:bg-surface-bright focus:outline-none focus:ring-2 focus:ring-pub-zucchini/20 transition-colors duration-150"
                      data-testid="input-pilot-code"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isLoading}
                  aria-label={authMode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}
                  className="pl-btn-slide w-full mt-2 bg-pub-zucchini hover:bg-pub-woods text-pub-paper transition-colors disabled:opacity-50 font-semibold h-11 rounded-xl flex items-center justify-center gap-2 cursor-pointer"
                  data-testid="login-submit-btn"
                >
                  {isLoading ? (
                    <span>Đang xử lý...</span>
                  ) : (
                    <span className="pl-btn-slide-slot">
                      <span className="pl-btn-slide-primary">
                        <span>{authMode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}</span>
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </span>
                      <span className="pl-btn-slide-alt" aria-hidden="true">
                        <ArrowRight className="w-4 h-4" />
                      </span>
                    </span>
                  )}
                </button>
              </form>
            </>
          )}
        </div>

        <div className="w-full max-w-md mx-auto mt-8 pt-4 border-t border-outline-variant flex items-center gap-2 text-xs text-pub-ink-muted">
          <ShieldCheck className="w-4 h-4 text-pub-zucchini shrink-0" aria-hidden="true" />
          <span>Phiên đăng nhập được mã hóa và bảo vệ độc lập theo vai trò.</span>
        </div>
      </div>

      {/* Right Column: Full-Height Technical Study Scene on Nightly Woods */}
      <aside className="hidden lg:flex lg:col-span-6 bg-pub-woods text-pub-paper relative overflow-hidden flex-col justify-end">
        <img
          src="/images/auth-learner-scene.webp"
          alt="Bàn học kỹ sư phần mềm với laptop và sổ tay vẽ sơ đồ kiến trúc hệ thống"
          className="absolute inset-0 w-full h-full object-cover object-top scale-[1.12] origin-top-left"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-pub-woods via-pub-woods/70 to-transparent"
        />
        <div className="relative z-10 p-10 xl:p-14 space-y-3 max-w-lg">
          <p className="text-xs font-mono text-pub-cricket">
            33 khái niệm liên thông · 33 Engineering Lab
          </p>
          <h2 className="text-2xl xl:text-3xl font-semibold text-pub-paper leading-snug">
            Học đúng nhịp độ, kiểm chứng bằng thực hành thật
          </h2>
          <p className="text-sm text-pub-eggs/85 leading-relaxed">
            Từ sơ đồ kiến trúc động, đối thoại đào sâu 5 tầng đến phòng Lab sửa lỗi và rà soát sự cố thực tế.
          </p>
        </div>
      </aside>
    </main>
  )
}
