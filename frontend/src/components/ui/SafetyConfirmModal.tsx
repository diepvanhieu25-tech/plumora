import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { AlertCircle, AlertTriangle, ShieldAlert, X } from 'lucide-react'

interface SafetyConfirmModalProps {
  isOpen: boolean
  title: string
  description: string
  confirmLabel?: string
  cancelLabel?: string
  variant?: 'warning' | 'danger'
  requireReason?: boolean
  defaultReason?: string
  reasonLabel?: string
  reasonPlaceholder?: string
  minReasonLength?: number
  errorMessage?: string | null
  isSubmitting?: boolean
  confirmTestId?: string
  onConfirm: (reason: string) => void
  onCancel: () => void
}

export function SafetyConfirmModal({
  isOpen,
  title,
  description,
  confirmLabel = 'Xác nhận',
  cancelLabel = 'Hủy bỏ',
  variant = 'warning',
  requireReason = false,
  defaultReason = '',
  reasonLabel = 'Lý do thực hiện (lưu vào nhật ký kiểm toán)',
  reasonPlaceholder = 'Nhập lý do ngắn gọn...',
  minReasonLength = 5,
  errorMessage = null,
  isSubmitting = false,
  confirmTestId,
  onConfirm,
  onCancel,
}: SafetyConfirmModalProps) {
  const [reason, setReason] = useState(defaultReason)

  useEffect(() => {
    if (isOpen) {
      setReason(defaultReason)
    } else {
      setReason('')
    }
  }, [isOpen, defaultReason])

  useEffect(() => {
    if (!isOpen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onCancel()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [isOpen, isSubmitting, onCancel])

  if (!isOpen) return null

  const canConfirm = !requireReason || reason.trim().length >= minReasonLength
  const isDanger = variant === 'danger'
  const activePortal =
    typeof document !== 'undefined'
      ? document.querySelector('[data-portal]')?.getAttribute('data-portal') ?? undefined
      : undefined

  const modalContent = (
    <div
      data-portal={activePortal}
      className="pl-backdrop-enter fixed inset-0 z-[80] flex items-center justify-center p-4 bg-inverse-surface/55 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="safety-confirm-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onCancel()
      }}
    >
      <div className="pl-modal-enter w-full max-w-md bg-surface-bright rounded-2xl border border-outline-variant shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-outline-variant flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                isDanger
                  ? 'bg-error-container text-error'
                  : 'bg-ai-sunlit-bg text-tertiary border border-ai-sunlit-border/40'
              }`}
            >
              {isDanger ? (
                <ShieldAlert className="w-5 h-5" aria-hidden="true" />
              ) : (
                <AlertTriangle className="w-5 h-5" aria-hidden="true" />
              )}
            </div>
            <h2 id="safety-confirm-title" className="text-[15px] font-semibold text-on-surface">
              {title}
            </h2>
          </div>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={onCancel}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-outline hover:text-on-surface hover:bg-surface-container-low disabled:opacity-40 cursor-pointer"
            aria-label="Đóng hộp thoại"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-4">
          <p className="text-xs sm:text-[13px] text-on-surface-variant leading-relaxed">{description}</p>

          {errorMessage && (
            <div
              role="alert"
              data-testid="safety-modal-error"
              className="rounded-xl border border-error/35 bg-error-container/50 p-3 text-xs font-semibold text-error flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          )}

          {requireReason && (
            <div className="space-y-1.5">
              <label htmlFor="safety-confirm-reason" className="block text-xs font-semibold text-on-surface">
                {reasonLabel}
              </label>
              <textarea
                id="safety-confirm-reason"
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={reasonPlaceholder}
                className="w-full rounded-xl border border-outline-variant bg-surface-bright p-3 text-[13px] text-on-surface focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
              />
              <p className="text-[11px] text-outline">
                Tối thiểu {minReasonLength} ký tự ({reason.trim().length}/{minReasonLength})
              </p>
            </div>
          )}
        </div>

        <div className="px-6 py-3.5 bg-surface-container-low/80 border-t border-outline-variant flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onCancel}
            className="h-9 px-4 rounded-xl bg-surface-bright border border-outline-variant text-xs font-semibold text-on-surface hover:bg-surface-container-low cursor-pointer transition-colors"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            data-testid={confirmTestId}
            disabled={!canConfirm || isSubmitting}
            onClick={() => onConfirm(reason.trim())}
            className={`h-9 px-4 rounded-xl text-xs font-semibold text-on-primary shadow-sm disabled:opacity-45 cursor-pointer transition-colors ${
              isDanger ? 'bg-error hover:bg-error-dim' : 'bg-tertiary hover:bg-tertiary-dim'
            }`}
          >
            {isSubmitting ? 'Đang xử lý...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent
}
