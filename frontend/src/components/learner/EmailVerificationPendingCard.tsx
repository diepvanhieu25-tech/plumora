import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Loader2, RefreshCw } from 'lucide-react'
import { apiVerifyEmailOtp } from '../../api'
import type { LearnerUser } from '../../types'
import { PlumoraMascot } from '../ui/PlumoraMascot'
import { StatusAlertBanner } from '../ui/StatusAlertBanner'

export interface VerificationPendingInfo {
  email: string
  emailMasked: string
  cooldownS: number
  deliveryProvider?: string | null
}

interface EmailVerificationPendingCardProps {
  verificationPending: VerificationPendingInfo
  cooldownLeft: number
  resending: boolean
  resendFeedback: string | null
  onResend: () => void
  onBackToLogin: () => void
  onEmailVerified?: (user: LearnerUser, nextPath: string) => void
}

export function EmailVerificationPendingCard({
  verificationPending,
  cooldownLeft,
  resending,
  resendFeedback,
  onResend,
  onBackToLogin,
  onEmailVerified,
}: EmailVerificationPendingCardProps) {
  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', ''])
  const [verifying, setVerifying] = useState(false)
  const [locked, setLocked] = useState(false)
  const [otpError, setOtpError] = useState<string | null>(null)
  const inputRefs = useRef<Array<HTMLInputElement | null>>([])

  useEffect(() => {
    setLocked(false)
    setDigits(['', '', '', '', '', ''])
    setOtpError(null)
    inputRefs.current[0]?.focus()
  }, [verificationPending.email])

  const code = digits.join('')
  const isComplete = code.length === 6 && /^\d{6}$/.test(code)

  async function submitOtp(targetCode: string) {
    if (verifying || locked || targetCode.length !== 6) return
    setVerifying(true)
    setOtpError(null)
    try {
      const res = await apiVerifyEmailOtp(verificationPending.email, targetCode)
      onEmailVerified?.(res.user, res.next_path || '/onboarding/discover')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Mã xác thực 6 số không đúng hoặc đã hết hạn.'
      setOtpError(msg)
      if (/quá 5 lần|429|OTP_TOO_MANY_ATTEMPTS/i.test(msg)) {
        setLocked(true)
      }
      setDigits(['', '', '', '', '', ''])
      inputRefs.current[0]?.focus()
    } finally {
      setVerifying(false)
    }
  }

  function handleDigitChange(index: number, raw: string) {
    const cleaned = raw.replace(/\D/g, '')
    setOtpError(null)
    if (!cleaned) {
      setDigits((prev) => prev.map((d, i) => (i === index ? '' : d)))
      return
    }
    if (cleaned.length > 1) {
      const next = [...digits]
      for (let i = 0; i < cleaned.length && index + i < 6; i += 1) {
        next[index + i] = cleaned[i]
      }
      setDigits(next)
      const focusIdx = Math.min(5, index + cleaned.length)
      inputRefs.current[focusIdx]?.focus()
      return
    }
    setDigits((prev) => prev.map((d, i) => (i === index ? cleaned : d)))
    if (index < 5) {
      inputRefs.current[index + 1]?.focus()
    }
  }

  function handleKeyDown(index: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus()
    }
  }

  function handlePaste(e: React.ClipboardEvent<HTMLInputElement>) {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6)
    if (!pasted) return
    e.preventDefault()
    const next = ['', '', '', '', '', '']
    for (let i = 0; i < pasted.length; i += 1) {
      next[i] = pasted[i]
    }
    setDigits(next)
    setOtpError(null)
    inputRefs.current[Math.min(5, pasted.length - 1)]?.focus()
  }

  return (
    <div
      className="rounded-3xl border border-outline-variant bg-surface-bright p-6 sm:p-7 space-y-5 shadow-xs"
      data-testid="email-verification-pending-card"
    >
      <div className="flex items-start gap-3.5">
        <span className="w-12 h-12 rounded-2xl bg-primary-container/60 border border-primary/20 flex items-center justify-center shrink-0">
          <PlumoraMascot mood={verifying ? 'loading' : 'guiding'} size="sm" className="!w-10 !h-10" />
        </span>
        <div className="min-w-0 space-y-1">
          <h1 className="text-xl font-semibold tracking-tight text-on-surface">
            Nhập mã xác thực 6 số
          </h1>
          <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
            Plumora đã gửi mã 6 số tới <strong className="text-on-surface">{verificationPending.emailMasked}</strong>. Nhập ngay tại đây để kích hoạt tài khoản và vào học.
          </p>
        </div>
      </div>

      {verificationPending.deliveryProvider === 'console_fallback' && (
        <StatusAlertBanner
          variant="warning"
          title="Chế độ xác thực nội bộ (chưa bật SMTP)"
          message="Môi trường này chưa cấu hình máy chủ gửi email (SMTP), nên mã 6 số được ghi vào server log. Vui lòng lấy mã từ quản trị viên hoặc đăng ký bằng Tên đăng nhập (không chứa @)."
          data-testid="console-fallback-notice"
        />
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault()
          void submitOtp(code)
        }}
        className="space-y-4"
      >
        <div
          className="grid grid-cols-6 gap-2 sm:gap-2.5"
          role="group"
          aria-label="Mã xác thực 6 chữ số"
        >
          {digits.map((d, idx) => (
            <input
              key={idx}
              ref={(el) => {
                inputRefs.current[idx] = el
              }}
              type="text"
              inputMode="numeric"
              autoComplete={idx === 0 ? 'one-time-code' : 'off'}
              maxLength={6}
              disabled={verifying || locked}
              data-testid={`otp-digit-${idx}`}
              aria-label={`Chữ số thứ ${idx + 1}`}
              value={d}
              onChange={(e) => handleDigitChange(idx, e.target.value)}
              onKeyDown={(e) => handleKeyDown(idx, e)}
              onPaste={handlePaste}
              className="h-12 sm:h-14 w-full rounded-xl border border-outline-variant bg-surface-container-low/60 text-center font-mono text-lg sm:text-xl font-bold text-on-surface focus:border-primary focus:bg-surface-bright focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50"
            />
          ))}
        </div>

        {otpError && (
          <p
            role="alert"
            data-testid="otp-error-msg"
            className="rounded-xl border border-error/30 bg-error-container px-3.5 py-2 text-xs font-medium text-error"
          >
            {otpError}
          </p>
        )}

        <button
          type="submit"
          disabled={!isComplete || verifying || locked}
          data-testid="verify-otp-submit-btn"
          className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-brand hover:bg-brand-deep disabled:opacity-45 disabled:cursor-not-allowed text-on-brand px-5 py-3 text-sm font-semibold cursor-pointer transition-colors"
        >
          {verifying ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              <span>Đang xác thực mã...</span>
            </>
          ) : (
            <>
              <span>Xác thực &amp; Bắt đầu học</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </>
          )}
        </button>
      </form>

      <p className="text-[11px] text-outline leading-relaxed">
        Kiểm tra hộp thư đến (hoặc mục Spam) để lấy mã 6 số có hiệu lực 30 phút.
      </p>

      {resendFeedback && (
        <p className="text-xs font-semibold text-primary">{resendFeedback}</p>
      )}

      <div className="flex flex-col sm:flex-row gap-2.5 pt-2 border-t border-outline-variant/80">
        <button
          type="button"
          disabled={cooldownLeft > 0 || resending || verifying}
          onClick={() => {
            setLocked(false)
            setDigits(['', '', '', '', '', ''])
            setOtpError(null)
            onResend()
          }}
          data-testid="resend-verification-btn"
          className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-full bg-surface-container-low hover:bg-surface-container border border-outline-variant disabled:opacity-45 text-on-surface text-xs font-semibold transition-colors cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>{cooldownLeft > 0 ? `Gửi lại mã sau ${cooldownLeft}s` : 'Gửi lại mã mới'}</span>
        </button>
        <button
          type="button"
          disabled={verifying}
          onClick={onBackToLogin}
          className="py-2.5 px-4 rounded-full bg-surface-bright border border-outline-variant text-xs font-semibold text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low transition-colors cursor-pointer"
        >
          Quay về Đăng nhập
        </button>
      </div>
    </div>
  )
}
