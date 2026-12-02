import { useEffect, useRef } from 'react'
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Info,
  X,
} from 'lucide-react'
import type { ToastNotification } from '../../types'

interface ToastProps {
  toast?: ToastNotification | null
  toasts?: ToastNotification[]
  onClose: (id?: string) => void
}

const TOAST_STYLES = {
  success: {
    container: 'bg-white border-outline-variant/70 border-l-4 border-l-primary text-on-surface',
    badgeBg: 'bg-primary-container text-primary',
    icon: CheckCircle2,
    bar: 'bg-primary',
    titleDefault: 'Thành công',
  },
  info: {
    container: 'bg-white border-outline-variant/70 border-l-4 border-l-secondary text-on-surface',
    badgeBg: 'bg-secondary-container text-secondary',
    icon: Info,
    bar: 'bg-secondary',
    titleDefault: 'Thông tin',
  },
  warning: {
    container: 'bg-ai-sunlit-bg border-ai-sunlit-border/60 border-l-4 border-l-tertiary text-ai-sunlit-text',
    badgeBg: 'bg-white/80 text-tertiary',
    icon: AlertTriangle,
    bar: 'bg-tertiary',
    titleDefault: 'Lưu ý',
  },
  error: {
    container: 'bg-white border-error/40 border-l-4 border-l-error text-on-surface',
    badgeBg: 'bg-error/10 text-error',
    icon: AlertCircle,
    bar: 'bg-error',
    titleDefault: 'Cần kiểm tra',
  },
}

function SingleToastItem({
  item,
  onClose,
}: {
  item: ToastNotification
  onClose: (id?: string) => void
}) {
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    const timer = window.setTimeout(() => {
      onCloseRef.current(item.id)
    }, 4500)
    return () => window.clearTimeout(timer)
  }, [item.id])

  const type = item.type || 'info'
  const style = TOAST_STYLES[type] || TOAST_STYLES.info
  const IconComponent = style.icon

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid={`system-toast-${type}`}
      className={`pointer-events-auto rounded-2xl border shadow-lg overflow-hidden backdrop-blur-sm transition-all ${style.container}`}
    >
      <div className="px-4 py-3 flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div
            className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${style.badgeBg}`}
          >
            <IconComponent className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <span className="text-[11px] font-headline font-extrabold uppercase tracking-wider opacity-80 block">
              {item.title ?? style.titleDefault}
            </span>
            <p className="text-xs font-semibold leading-snug break-words">{item.message}</p>
            {item.actionLabel && item.onAction && (
              <button
                type="button"
                onClick={() => {
                  item.onAction?.()
                  onClose(item.id)
                }}
                className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-primary hover:underline cursor-pointer"
              >
                <span>{item.actionLabel}</span>
                <ArrowRight className="w-3 h-3" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={() => onClose(item.id)}
          className="p-1 rounded-lg text-outline hover:text-on-surface transition-colors cursor-pointer shrink-0"
          aria-label="Đóng thông báo"
          data-testid="toast-close-btn"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
      <div className="h-0.5 w-full bg-surface-container">
        <div className={`h-full w-full ${style.bar} opacity-60`} />
      </div>
    </div>
  )
}

export function Toast({ toast = null, toasts, onClose }: ToastProps) {
  const list: ToastNotification[] = toasts && toasts.length > 0 ? toasts : toast ? [toast] : []
  if (list.length === 0) return null

  return (
    <div className="fixed bottom-5 right-5 left-5 sm:left-auto sm:w-[390px] z-[60] pointer-events-none flex flex-col gap-2.5">
      {list.slice(0, 3).map((item, idx) => (
        <SingleToastItem
          key={item.id ?? `${item.type}-${idx}-${item.message}`}
          item={item}
          onClose={onClose}
        />
      ))}
    </div>
  )
}
