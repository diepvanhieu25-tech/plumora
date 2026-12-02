import { useEffect, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Code2,
  Compass,
  Eye,
  EyeOff,
  History,
  Layers,
  Lock,
  Mail,
  MailCheck,
  RefreshCw,
  ShieldCheck,
  Sprout,
} from 'lucide-react'
import { apiGetAuthProviders, apiResendVerification } from '../../api'
import { StatusAlertBanner } from '../../components/ui/StatusAlertBanner'
import type { AuthProvidersStatus } from '../../types'

export interface VerificationPendingInfo {
  email: string
  emailMasked: string
  cooldownS: number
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

  return (
    <main
      aria-label="Đăng nhập không gian học tập Plumora"
      className="w-full max-w-5xl mx-auto my-8 bg-white rounded-2xl border border-outline-variant/70 shadow-sm overflow-hidden"
      data-testid="learner-auth-page"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Left Column: Clean Learner Login / Register / Social Form */}
        <div className="lg:col-span-6 p-8 md:p-10 flex flex-col justify-between bg-white border-b lg:border-b-0 lg:border-r border-outline-variant/60">
          <div>
            {onBackHome && (
              <button
                type="button"
                onClick={onBackHome}
                data-testid="auth-back-home-btn"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-on-surface-variant hover:text-primary mb-5 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Quay về Trang chủ</span>
              </button>
            )}

            <div className="flex items-center gap-3 mb-5">
              <div className="w-10 h-10 rounded-xl bg-primary-container border border-primary/40 flex items-center justify-center text-primary shrink-0">
                <Sprout className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <span className="text-xs font-extrabold text-primary uppercase tracking-wider block">
                  Plumora Learning
                </span>
                <span className="text-xs text-on-surface-variant font-medium">
                  Học đúng trọng tâm, vững chắc từ nền tảng
                </span>
              </div>
            </div>

            {verificationPending ? (
              <div
                className="mt-4 rounded-2xl border border-primary/35 bg-primary-container/25 p-6 space-y-4"
                data-testid="email-verification-pending-card"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-primary text-on-primary flex items-center justify-center shrink-0">
                    <MailCheck className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h1 className="text-lg font-headline font-extrabold text-on-surface">
                      Kiểm tra hộp thư Email của bạn
                    </h1>
                    <p className="text-xs text-on-surface-variant">
                      Đã gửi liên kết xác thực tới <strong>{verificationPending.emailMasked}</strong>
                    </p>
                  </div>
                </div>
                <p className="text-xs text-on-surface-variant leading-relaxed">
                  Vui lòng mở email từ <strong>Plumora Learning</strong> (kiểm tra thêm thư mục Spam/Quảng cáo nếu chưa thấy) và bấm vào nút xác thực trong vòng <strong>30 phút</strong> để kích hoạt tài khoản.
                </p>
                {resendFeedback && (
                  <p className="text-xs font-semibold text-primary">{resendFeedback}</p>
                )}
                <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={cooldownLeft > 0 || resending}
                    onClick={() => void handleResend()}
                    data-testid="resend-verification-btn"
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-primary hover:bg-primary-dim disabled:opacity-45 text-on-primary text-xs font-bold cursor-pointer"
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
                    className="py-2.5 px-4 rounded-xl bg-white border border-outline-variant text-xs font-bold text-on-surface cursor-pointer"
                  >
                    Quay về Đăng nhập
                  </button>
                </div>
              </div>
            ) : (
              <>
                <h1 className="text-2xl md:text-3xl font-headline font-extrabold text-on-surface tracking-tight">
                  {authMode === 'login' ? 'Chào mừng trở lại' : 'Tạo tài khoản học viên'}
                </h1>
                <p className="text-sm text-on-surface-variant mt-1 leading-relaxed">
                  {authMode === 'login'
                    ? 'Đăng nhập để tiếp tục lộ trình học tập được cá nhân hóa dành riêng cho bạn.'
                    : 'Đăng ký miễn phí bằng Google, GitHub hoặc địa chỉ email của bạn.'}
                </p>

                {/* Mode Toggle (URL-Synced /login <-> /register) */}
                <div className="mt-5 p-1 bg-surface rounded-xl border border-outline-variant/60 flex items-center">
                  <button
                    type="button"
                    onClick={() => setAuthMode('login')}
                    className={`flex-1 py-2 px-3 text-xs sm:text-sm font-semibold rounded-lg text-center transition-all cursor-pointer ${
                      authMode === 'login'
                        ? 'bg-primary text-on-primary shadow-xs'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                    data-testid="tab-login-btn"
                  >
                    Đăng nhập
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthMode('register')}
                    className={`flex-1 py-2 px-3 text-xs sm:text-sm font-semibold rounded-lg text-center transition-all cursor-pointer ${
                      authMode === 'register'
                        ? 'bg-primary text-on-primary shadow-xs'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                    data-testid="tab-register-btn"
                  >
                    Đăng ký mới
                  </button>
                </div>

                {/* Social Login Buttons (Google / GitHub OAuth2 PKCE) */}
                <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <a
                    href={providers.google_enabled ? '/api/v1/auth/oauth/google/start' : undefined}
                    onClick={(e) => {
                      if (!providers.google_enabled) e.preventDefault()
                    }}
                    aria-disabled={!providers.google_enabled}
                    title={
                      providers.google_enabled
                        ? 'Tiếp tục với tài khoản Google'
                        : 'Google OAuth chưa được cấu hình trên môi trường này'
                    }
                    data-testid="oauth-google-btn"
                    className={`inline-flex items-center justify-center gap-2 py-2.5 px-3.5 rounded-xl border text-xs font-bold transition-colors ${
                      providers.google_enabled
                        ? 'bg-white border-outline-variant hover:bg-surface text-on-surface cursor-pointer'
                        : 'bg-surface-container-low border-outline-variant/50 text-outline opacity-60 cursor-not-allowed'
                    }`}
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65Z" />
                      <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.95-2.91l-3.87-3a7.17 7.17 0 0 1-10.67-3.77H1.41v3.1A12 12 0 0 0 12 24Z" />
                      <path fill="#FBBC05" d="M5.41 14.32a7.2 7.2 0 0 1 0-4.64v-3.1H1.41a12 12 0 0 0 0 10.84l4-3.1Z" />
                      <path fill="#EA4335" d="M12 4.75c1.76 0 3.35.61 4.6 1.8l3.45-3.45C17.95 1.19 15.23 0 12 0A12 12 0 0 0 1.41 6.58l4 3.1A7.16 7.16 0 0 1 12 4.75Z" />
                    </svg>
                    <span>Continue with Google</span>
                  </a>

                  <a
                    href={providers.github_enabled ? '/api/v1/auth/oauth/github/start' : undefined}
                    onClick={(e) => {
                      if (!providers.github_enabled) e.preventDefault()
                    }}
                    aria-disabled={!providers.github_enabled}
                    title={
                      providers.github_enabled
                        ? 'Tiếp tục với tài khoản GitHub'
                        : 'GitHub OAuth chưa được cấu hình trên môi trường này'
                    }
                    data-testid="oauth-github-btn"
                    className={`inline-flex items-center justify-center gap-2 py-2.5 px-3.5 rounded-xl border text-xs font-bold transition-colors ${
                      providers.github_enabled
                        ? 'bg-white border-outline-variant hover:bg-surface text-on-surface cursor-pointer'
                        : 'bg-surface-container-low border-outline-variant/50 text-outline opacity-60 cursor-not-allowed'
                    }`}
                  >
                    <svg className="w-4 h-4 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M12 .5C5.65.5.5 5.65.5 12a11.5 11.5 0 0 0 7.86 10.92c.58.1.79-.25.79-.56v-2c-3.2.7-3.87-1.54-3.87-1.54-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.78 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.41-2.69 5.39-5.26 5.67.42.36.79 1.06.79 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
                    </svg>
                    <span>Continue with GitHub</span>
                  </a>
                </div>

                <div className="my-4 flex items-center gap-3 text-[11px] font-semibold text-outline">
                  <span className="h-px flex-1 bg-outline-variant/60" />
                  <span>hoặc sử dụng địa chỉ Email</span>
                  <span className="h-px flex-1 bg-outline-variant/60" />
                </div>

                {authError && (
                  <StatusAlertBanner
                    variant="error"
                    message={authError}
                    className="mb-4"
                    data-testid="auth-error-banner"
                  />
                )}

                <form onSubmit={onSubmit} className="space-y-4">
                  <div>
                    <label
                      htmlFor="learner-username"
                      className="block text-xs font-semibold text-on-surface mb-1.5"
                    >
                      {authMode === 'register' ? 'Địa chỉ Email' : 'Email hoặc Tên đăng nhập'}
                    </label>
                    <div className="relative">
                      <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5">
                        <Mail className="w-4 h-4 text-outline" aria-hidden="true" />
                      </div>
                      <input
                        id="learner-username"
                        name="username"
                        type={authMode === 'register' ? 'text' : 'text'}
                        autoComplete={authMode === 'register' ? 'email' : 'username'}
                        value={usernameInput}
                        onChange={(e) => setUsernameInput(e.target.value)}
                        placeholder={
                          authMode === 'register'
                            ? 'ví dụ: ten.ban@gmail.com'
                            : 'Nhập email hoặc tên đăng nhập'
                        }
                        className="block w-full rounded-xl border border-outline-variant bg-surface pl-10 pr-3.5 py-2.5 text-sm text-on-surface placeholder:text-outline/70 focus:border-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all"
                        required
                        data-testid="input-username"
                      />
                    </div>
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
                        className="block w-full rounded-xl border border-outline-variant bg-surface px-3.5 py-2.5 text-sm text-on-surface placeholder:text-outline/70 focus:border-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all"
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
                        <Lock className="w-4 h-4 text-outline" aria-hidden="true" />
                      </div>
                      <input
                        id="learner-password"
                        name="password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete={authMode === 'login' ? 'current-password' : 'new-password'}
                        value={passwordInput}
                        onChange={(e) => setPasswordInput(e.target.value)}
                        placeholder={
                          authMode === 'register' ? 'Tối thiểu 8 ký tự' : 'Nhập mật khẩu'
                        }
                        className="block w-full rounded-xl border border-outline-variant bg-surface pl-10 pr-10 py-2.5 text-sm text-on-surface placeholder:text-outline/70 focus:border-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all"
                        required
                        data-testid="input-password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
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
                    className="w-full mt-2 bg-primary hover:bg-primary-dim disabled:opacity-50 text-on-primary font-bold h-11 rounded-xl flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer"
                    data-testid="login-submit-btn"
                  >
                    <span>
                      {isLoading
                        ? 'Đang xử lý...'
                        : authMode === 'login'
                          ? 'Đăng nhập vào Lộ trình Học'
                          : 'Tạo tài khoản & Xác thực Email'}
                    </span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </form>
              </>
            )}
          </div>

          <div className="mt-7 pt-4 border-t border-surface-container flex items-center gap-2 text-xs text-on-surface-variant">
            <ShieldCheck className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
            <span>Thông tin tài khoản và tiến độ học tập của bạn được bảo vệ an toàn.</span>
          </div>
        </div>

        {/* Right Column: Pure Learner Value Proposition */}
        <div className="lg:col-span-6 bg-surface p-8 md:p-10 flex flex-col justify-between gap-6">
          <div className="space-y-5">
            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary-container text-on-primary-container text-xs font-bold">
                <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Hành trình Học tập Cá nhân hóa</span>
              </span>
              <h2 className="text-xl font-headline font-extrabold text-on-surface leading-snug">
                Phát triển năng lực Kỹ sư Phần mềm theo đúng nhịp độ của bạn
              </h2>
              <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
                Khám phá 5 cụm kỹ năng Kỹ sư Phần mềm: Backend, Frontend, DevOps, Data Engineering và Testing/QA từ nền tảng đến thực hành thực tế.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="bg-white rounded-xl p-4 border border-outline-variant/60 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-bold text-primary">
                  <Compass className="w-4 h-4" aria-hidden="true" />
                  <span>Khám phá &amp; Định vị 2 Bước</span>
                </div>
                <p className="text-xs text-on-surface-variant leading-relaxed">
                  Chẩn đoán năng lực đa mảng để chọn lộ trình phù hợp, sau đó định vị chính xác điểm bắt đầu tối ưu.
                </p>
              </div>
              <div className="bg-white rounded-xl p-4 border border-outline-variant/60 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-bold text-secondary">
                  <Layers className="w-4 h-4" aria-hidden="true" />
                  <span>Đào sâu 5 Tầng Hiểu biết</span>
                </div>
                <p className="text-xs text-on-surface-variant leading-relaxed">
                  Đi từ khái niệm cơ bản đến cơ chế vận hành, xử lý sự cố và đánh đổi kiến trúc thực tế.
                </p>
              </div>
              <div className="bg-white rounded-xl p-4 border border-outline-variant/60 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-bold text-tertiary">
                  <Code2 className="w-4 h-4" aria-hidden="true" />
                  <span>Engineering Lab Trực tiếp</span>
                </div>
                <p className="text-xs text-on-surface-variant leading-relaxed">
                  Sửa lỗi và chạy kiểm thử bài tập Python, SQL, JavaScript ngay trên trình duyệt.
                </p>
              </div>
              <div className="bg-white rounded-xl p-4 border border-outline-variant/60 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-bold text-on-primary-container">
                  <History className="w-4 h-4" aria-hidden="true" />
                  <span>Nhắc Ôn tập Đúng Thời điểm</span>
                </div>
                <p className="text-xs text-on-surface-variant leading-relaxed">
                  Tự động lên lịch ôn tập trước khi kiến thức bị lãng quên giúp ghi nhớ bền vững lâu dài.
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-primary-container/40 border border-primary/25 p-4 text-xs text-on-primary-container leading-relaxed">
            <strong className="block mb-0.5">Kiến thức liên thông giữa các chuyên ngành</strong>
            Khi bạn nắm vững một chủ đề dùng chung (như HTTP/HTTPS hay Bảo mật API), tiến độ được tự động kế thừa sang các chuyên ngành khác.
          </div>
        </div>
      </div>
    </main>
  )
}
