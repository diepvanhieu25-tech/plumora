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
        setMessage('Xác thực email thành công. Đang chuyển sang bước khám phá năng lực...')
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
      className="min-h-screen bg-[#F4F8F5] text-on-surface flex items-center justify-center p-4 sm:p-6 bg-[radial-gradient(circle_at_top_left,rgba(20,60,41,0.06),transparent_45%),radial-gradient(circle_at_bottom_right,rgba(14,165,233,0.05),transparent_45%)]"
      data-testid="verify-email-page"
    >
      <div className="max-w-md w-full rounded-[24px] bg-white border border-[#DCE7E0] shadow-[0_24px_60px_-24px_rgba(20,60,41,0.16)] overflow-hidden">
        <div className="bg-[#143C29] px-6 py-4 flex items-center justify-between text-white">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center shrink-0">
              <img src="/Logo_Secondary.webp" alt="Logo Plumora" className="w-5 h-5 object-contain" />
            </div>
            <span className="text-sm font-semibold tracking-tight">Plumora Learning</span>
          </div>
          <span className="rounded-full bg-white/10 border border-white/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-100">
            Xác thực Email
          </span>
        </div>

        <div className="p-7 space-y-5">
          <div className="flex items-start gap-3.5">
            <div
              className={`w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0 ${
                status === 'success'
                  ? 'bg-[#E4F7EB] border-[#BDE8CC] text-[#15803D]'
                  : status === 'error'
                    ? 'bg-[#FFF1F2] border-[#FECDD3] text-[#BE123C]'
                    : 'bg-[#E6F4FE] border-[#BAE2FC] text-[#0D7AE0]'
              }`}
            >
              {status === 'verifying' && (
                <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
              )}
              {status === 'success' && <CheckCircle2 className="w-5 h-5" aria-hidden="true" />}
              {status === 'error' && <XCircle className="w-5 h-5" aria-hidden="true" />}
            </div>
            <div className="min-w-0">
              <h1 className="text-xl font-bold tracking-tight text-[#0F241A]">
                {status === 'verifying'
                  ? 'Đang xác thực Email'
                  : status === 'success'
                    ? 'Tài khoản đã được kích hoạt'
                    : 'Liên kết xác thực không hợp lệ'}
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed mt-1">{message}</p>
            </div>
          </div>

          {status === 'error' && (
            <form
              onSubmit={handleResend}
              className="space-y-3 pt-4 border-t border-[#E4EFE9]"
            >
              <label
                htmlFor="resend-email-input"
                className="block text-xs font-semibold text-[#0F241A]"
              >
                Gửi lại liên kết xác thực mới
              </label>
              <input
                id="resend-email-input"
                type="email"
                required
                value={resendEmail}
                onChange={(e) => setResendEmail(e.target.value)}
                placeholder="Nhập địa chỉ email đã đăng ký"
                className="w-full rounded-xl border border-[#D8E2DC] bg-[#F8FAF9] px-3.5 py-2.5 text-sm text-[#0F241A] placeholder:text-slate-400 focus:border-[#143C29] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#143C29]/10 transition-all"
              />
              {resendNotice && (
                <p className="text-xs font-medium text-[#15803D] flex items-center gap-1.5">
                  <MailCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{resendNotice}</span>
                </p>
              )}
              <button
                type="submit"
                disabled={resending}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl pl-btn-tactile text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{resending ? 'Đang gửi...' : 'Gửi lại Email xác thực'}</span>
              </button>
            </form>
          )}

          <button
            type="button"
            onClick={onBackToLogin}
            className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl border border-[#DCE7E0] bg-[#F4F8F5] hover:bg-[#EBF4EE] text-[#143C29] text-xs font-semibold transition-colors cursor-pointer"
          >
            <span>Quay về trang Đăng nhập</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </main>
  )
}
