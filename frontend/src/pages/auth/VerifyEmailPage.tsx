import { useEffect, useState } from 'react'
import { ArrowRight, CheckCircle2, Loader2, MailCheck, RefreshCw, XCircle } from 'lucide-react'
import { apiResendVerification, apiVerifyEmail } from '../../api'
import type { LearnerUser } from '../../types'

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
    token ? 'Đang xác thực địa chỉ email của bạn...' : 'Thiếu mã xác thực trong liên kết.',
  )
  const [resendEmail, setResendEmail] = useState('')
  const [resending, setResending] = useState(false)
  const [resendNotice, setResendNotice] = useState<string | null>(null)

  useEffect(() => {
    if (!token) return
    let active = true
    ;(async () => {
      try {
        const res = await apiVerifyEmail(token)
        if (!active) return
        setStatus('success')
        setMessage('Xác thực email thành công! Đang chuyển sang bước Khám phá Năng lực...')
        window.setTimeout(() => {
          if (active) onVerified(res.user, res.next_path || '/onboarding/discover')
        }, 900)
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
    }
  }, [token, onVerified])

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

  return (
    <main
      className="min-h-screen bg-background text-on-surface flex items-center justify-center p-6"
      data-testid="verify-email-page"
    >
      <div className="max-w-md w-full bg-white rounded-2xl border border-outline-variant/70 shadow-sm p-7 space-y-5">
        <div className="flex items-center gap-3">
          <div
            className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
              status === 'success'
                ? 'bg-primary-container text-primary'
                : status === 'error'
                  ? 'bg-error/10 text-error'
                  : 'bg-surface-container text-primary'
            }`}
          >
            {status === 'verifying' && <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />}
            {status === 'success' && <CheckCircle2 className="w-5 h-5" aria-hidden="true" />}
            {status === 'error' && <XCircle className="w-5 h-5" aria-hidden="true" />}
          </div>
          <div>
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-primary block">
              Plumora Learning
            </span>
            <h1 className="text-lg font-headline font-extrabold text-on-surface">
              {status === 'verifying'
                ? 'Đang xác thực Email'
                : status === 'success'
                  ? 'Tài khoản đã được kích hoạt'
                  : 'Liên kết xác thực không hợp lệ'}
            </h1>
          </div>
        </div>

        <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">{message}</p>

        {status === 'error' && (
          <form onSubmit={handleResend} className="space-y-3 pt-2 border-t border-surface-container">
            <label htmlFor="resend-email-input" className="block text-xs font-bold text-on-surface">
              Gửi lại liên kết xác thực mới
            </label>
            <input
              id="resend-email-input"
              type="email"
              required
              value={resendEmail}
              onChange={(e) => setResendEmail(e.target.value)}
              placeholder="Nhập địa chỉ email đã đăng ký"
              className="w-full rounded-xl border border-outline-variant bg-surface px-3.5 py-2.5 text-sm focus:border-primary focus:bg-white focus:outline-none"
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
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-primary hover:bg-primary-dim text-on-primary text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{resending ? 'Đang gửi...' : 'Gửi lại Email xác thực'}</span>
            </button>
          </form>
        )}

        <button
          type="button"
          onClick={onBackToLogin}
          className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface text-xs font-bold cursor-pointer"
        >
          <span>Quay về trang Đăng nhập</span>
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </main>
  )
}
