import { type FormEvent, type ReactNode, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { AlertCircle, X } from 'lucide-react'

export type BackOfficeFormModalTone = 'emerald' | 'neutral' | 'amber' | 'error'

export const BO_FIELD_LABEL_CLS = 'flex items-center gap-1.5 text-xs font-semibold text-on-surface'

export const BO_FIELD_INPUT_CLS =
  'w-full h-10 rounded-xl border border-outline-variant bg-surface-bright px-3.5 text-[13px] text-on-surface placeholder:text-outline/75 focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none transition-[border-color,box-shadow]'

export const BO_FIELD_SELECT_CLS =
  'w-full h-10 rounded-xl border border-outline-variant bg-surface-bright px-3 text-[13px] font-medium text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none cursor-pointer transition-[border-color,box-shadow]'

export const BO_FIELD_TEXTAREA_CLS =
  'w-full rounded-xl border border-outline-variant bg-surface-bright px-3.5 py-2.5 text-[13px] text-on-surface placeholder:text-outline/75 focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none resize-y transition-[border-color,box-shadow]'

const ICON_TONE_CLASSES: Record<BackOfficeFormModalTone, string> = {
  emerald: 'bg-primary-container text-primary',
  neutral: 'bg-surface-container-low text-on-surface border border-outline-variant',
  amber: 'bg-tertiary-container text-tertiary',
  error: 'bg-error-container text-error',
}

export interface BackOfficeFormModalProps {
  isOpen: boolean
  onClose: () => void
  submitting?: boolean
  testId?: string
  titleId: string
  title: ReactNode
  subtitle?: string
  infoTip?: ReactNode
  icon: ReactNode
  tone?: BackOfficeFormModalTone
  size?: 'md' | 'lg'
  errorMessage?: string | null
  errorTestId?: string
  footerLeft?: ReactNode
  footerRight?: ReactNode
  onSubmit?: (e: FormEvent<HTMLFormElement>) => void
  children: ReactNode
}

/**
 * Unified 3-tier Back-Office modal shell (Plumora v11.7 / D-80):
 * Fixed header, independently scrollable body with unified alert slot, sticky footer.
 * Locks background scroll and guards Escape/backdrop dismissal while submitting.
 */
export function BackOfficeFormModal({
  isOpen,
  onClose,
  submitting = false,
  testId,
  titleId,
  title,
  subtitle,
  infoTip,
  icon,
  tone = 'emerald',
  size = 'md',
  errorMessage = null,
  errorTestId,
  footerLeft,
  footerRight,
  onSubmit,
  children,
}: BackOfficeFormModalProps) {
  useEffect(() => {
    if (!isOpen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [isOpen, submitting, onClose])

  if (!isOpen) return null

  const bodyContent = (
    <div className="px-6 py-5 overflow-y-auto flex-1 space-y-4">
      {errorMessage && (
        <div
          role="alert"
          data-testid={errorTestId}
          className="rounded-xl border border-error/30 bg-error-container px-3.5 py-2.5 text-xs font-semibold text-error flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}
      {children}
    </div>
  )

  const footerContent = (footerLeft || footerRight) && (
    <div className="px-6 py-3.5 bg-surface-container-low/80 border-t border-outline-variant flex flex-wrap items-center justify-between gap-2.5 shrink-0">
      <div className="flex items-center gap-2 min-w-0">{footerLeft}</div>
      <div className="flex items-center gap-2 ml-auto">{footerRight}</div>
    </div>
  )

  const dialog = (
    <div
      data-portal="backoffice"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      data-testid={testId}
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-inverse-surface/50 backdrop-blur-[3px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose()
      }}
    >
      <div
        className={`w-full ${size === 'lg' ? 'max-w-xl' : 'max-w-lg'} max-h-[90vh] flex flex-col rounded-2xl border border-outline-variant bg-surface-bright shadow-2xl overflow-hidden`}
      >
        <div className="px-6 py-4 bg-surface-bright border-b border-outline-variant flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-3 min-w-0">
            <span
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${ICON_TONE_CLASSES[tone]}`}
            >
              {icon}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 id={titleId} className="text-[15px] font-semibold text-on-surface leading-snug">
                  {title}
                </h2>
                {infoTip}
              </div>
              {subtitle && (
                <p className="text-xs text-outline mt-0.5 leading-snug">{subtitle}</p>
              )}
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-outline hover:text-on-surface hover:bg-surface-container-low disabled:opacity-40 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {onSubmit ? (
          <form onSubmit={onSubmit} className="flex flex-col flex-1 min-h-0">
            {bodyContent}
            {footerContent}
          </form>
        ) : (
          <div className="flex flex-col flex-1 min-h-0">
            {bodyContent}
            {footerContent}
          </div>
        )}
      </div>
    </div>
  )

  return typeof document !== 'undefined' ? createPortal(dialog, document.body) : dialog
}
