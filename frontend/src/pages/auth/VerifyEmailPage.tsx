import { useEffect, useRef, useState } from 'react'
import { ArrowRight, CheckCircle2, Loader2, MailCheck, RefreshCw, XCircle } from 'lucide-react'
import { apiResendVerification, apiVerifyEmail } from '../../api'
import { PlumoraMascot } from '../../components/ui/PlumoraMascot'
import type { LearnerUser } from '../../types'

function sanitizeNextPath(raw: unknown): string {
  return typeof raw === 'string' && raw.startsWith('/') && !raw.startsWith('//')
    ? raw
    : '/onboarding/discover'
}

interface VerifyEmailPageProps {
  token: string
  onVerified: (user: LearnerUser, nextPath: string) => void
  onBackToLogin: () => void
}

export function VerifyEmailPage({ token, onVerified, onBackToLogin }: VerifyEmailPageProps) {
  const [status, setStatus] = useState<'verifying' | 'success' | 'error'>(
    token ? 'verifying' : 'error',
  )
  const [message, setMessage] = useState<string>(
    token
      ? 'Đang kích hoạt tài khoản và chuẩn bị không gian học tập của bạn...'
      : 'Vui lòng quay về trang đăng nhập và nhập mã xác thực 6 số đã gửi tới email của bạn.',
  )
  const [verifiedData, setVerifiedData] = useState<{ user: LearnerUser; nextPath: string } | null>(
    null,
  )
  const [resendEmail, setResendEmail] = useState('')
  const [resending, setResending] = useState(false)
  const [resendNotice, setResendNotice] = useState<string | null>(null)
  const onVerifiedRef = useRef(onVerified)
  onVerifiedRef.current = onVerified
  const startedTokenRef = useRef<string | null>(null)

  useEffect(() => {
    if (!token || startedTokenRef.current === token) return
    startedTokenRef.current = token
    let active = true
    let timerId: number | undefined
    ;(async () => {
      try {
        const res = await apiVerifyEmail(token)
        if (!active) return
        const nextPath = sanitizeNextPath(res.next_path)
        setStatus('success')
        setVerifiedData({ user: res.user, nextPath })
        setMessage('Tài khoản của bạn đã được kích hoạt. Đang chuyển vào Plumora...')
        timerId = window.setTimeout(() => {
          if (active) onVerifiedRef.current(res.user, nextPath)
        }, 1200)
      } catch (err) {
        if (!active) return
        setStatus('error')
        setMessage(
          err instanceof Error
            ? err.message
            : 'Liên kết xác thực không hợp lệ hoặc đã hết hạn (quá 30 phút).',
        )
      }
    })()
    return () => {
      active = false
      if (timerId !== undefined) window.clearTimeout(timerId)
    }
  }, [token])

  async function handleResend(e: React.FormEvent) {
    e.preventDefault()
    if (!resendEmail.trim() || resending) return
    setResending(true)
    setResendNotice(null)
    try {
      const res = await apiResendVerification(resendEmail.trim())
      setResendNotice(res.message)
    } catch (err) {
      setResendNotice(err instanceof Error ? err.message : 'Không thể gửi lại email.')
    } finally {
      setResending(false)
    }
  }

  const mascotMood =
    status === 'success' ? 'celebrating' : status === 'error' ? 'guiding' : 'loading'

  return (
    <main
      data-portal="learner"
      className="min-h-screen bg-background text-on-surface flex items-center justify-center p-4 sm:p-6"
      data-testid="verify-email-page"
    >
      <div className="max-w-lg w-full rounded-3xl bg-surface-bright border border-outline-variant shadow-sm overflow-hidden">
        <div className="px-6 py-4 bg-surface-container-low border-b border-outline-variant flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <img src="/logo_main.webp" alt="Logo Plumora" className="w-8 h-8 object-contain shrink-0" />
            <span className="text-sm sm:text-base font-semibold tracking-tight text-on-surface">
              Plumora Learning
            </span>
          </div>
          <span className="px-2.5 py-0.5 rounded-full bg-primary-container text-on-primary-container text-[11px] font-semibold">
            Xác thực Email
          </span>
        </div>

        <div className="p-7 sm:p-8 flex flex-col items-center text-center space-y-5">
          <div className="w-20 h-20 rounded-3xl bg-primary-container/50 border border-primary/20 flex items-center justify-center">
            <PlumoraMascot mood={mascotMood} size="lg" className="!w-16 !h-16" />
          </div>

          <div className="space-y-2 max-w-sm">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold">
              {status === 'verifying' && (
                <span className="inline-flex items-center gap-1.5 text-primary">
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Đang xử lý</span>
                </span>
              )}
              {status === 'success' && (
                <span className="inline-flex items-center gap-1.5 text-primary">
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  <span>Hoàn tất</span>
                </span>
              )}
              {status === 'error' && (
                <span className="inline-flex items-center gap-1.5 text-error">
                  <XCircle className="w-4 h-4" aria-hidden="true" />
                  <span>Cần thử lại</span>
                </span>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-on-surface">
              {status === 'verifying'
                ? 'Đang xác thực email của bạn'
                : status === 'success'
                  ? 'Chào mừng bạn gia nhập Plumora!'
                  : token
                    ? 'Liên kết xác thực không hợp lệ'
                    : 'Cần mã xác thực 6 số'}
            </h1>
            <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">{message}</p>
          </div>

          {status === 'verifying' && (
            <div className="w-full max-w-xs h-1.5 rounded-full bg-surface-container overflow-hidden">
              <div className="h-full w-2/3 rounded-full bg-brand animate-pulse" />
            </div>
          )}

          {status === 'success' && verifiedData && (
            <button
              type="button"
              data-testid="verify-continue-now-btn"
              onClick={() => onVerified(verifiedData.user, verifiedData.nextPath)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full bg-brand hover:bg-brand-deep text-on-brand px-6 py-3 text-sm font-semibold cursor-pointer transition-colors"
            >
              <span>Tiếp tục vào Plumora ngay</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          )}

          {status === 'error' && (
            <div className="w-full text-left space-y-4 pt-4 border-t border-outline-variant">
              <form onSubmit={handleResend} className="space-y-3">
                <label
                  htmlFor="resend-email-input"
                  className="block text-xs font-semibold text-on-surface"
                >
                  Gửi lại mã xác thực 6 số mới
                </label>
                <input
                  id="resend-email-input"
                  type="email"
                  required
                  value={resendEmail}
                  onChange={(e) => setResendEmail(e.target.value)}
                  placeholder="Nhập địa chỉ email đã đăng ký"
                  className="w-full rounded-xl border border-outline-variant bg-surface-container-low/60 px-3.5 py-2.5 text-sm text-on-surface placeholder:text-outline focus:border-primary focus:bg-surface-bright focus:outline-none focus:ring-2 focus:ring-primary/20 transition-colors"
                />
                {resendNotice && (
                  <p className="text-xs font-medium text-primary flex items-center gap-1.5">
                    <MailCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{resendNotice}</span>
                  </p>
                )}
                <button
                  type="submit"
                  disabled={resending}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-full bg-brand hover:bg-brand-deep text-on-brand transition-colors text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{resending ? 'Đang gửi...' : 'Gửi lại mã xác thực mới'}</span>
                </button>
              </form>

              <button
                type="button"
                data-testid="verify-back-login-btn"
                onClick={onBackToLogin}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-full border border-outline-variant bg-surface-bright hover:bg-surface-container-low text-on-surface text-xs font-semibold transition-colors cursor-pointer"
              >
                <span>Quay về trang Đăng nhập</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </div>
    </main>
  )
}
