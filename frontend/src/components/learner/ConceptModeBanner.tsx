import { CheckCircle2, RotateCcw } from 'lucide-react'

interface ConceptModeBannerProps {
  /** Data testid for the calm completed banner */
  bannerTestId?: string
  /** Optional subtitle detail such as mastery percentage or passed date */
  detail?: string
  /** Primary retry/practice CTA label */
  retryLabel?: string
  /** Testid for retry action button */
  retryTestId?: string
  /** Retry handler */
  onRetry?: () => void
}

/** Single-line calm banner displayed when revisiting a completed concept workspace. */
export function ConceptModeBanner({
  bannerTestId = 'concept-mode-banner',
  detail,
  retryLabel = 'Tự luyện lại',
  retryTestId,
  onRetry,
}: ConceptModeBannerProps) {
  return (
    <div
      data-testid={bannerTestId}
      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-outline-variant bg-surface-container-low px-3.5 py-2 text-xs text-on-surface-variant"
    >
      <div className="flex flex-wrap items-center gap-2 min-w-0">
        <span className="inline-flex items-center gap-1.5 font-semibold text-primary">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          Đã hoàn thành · Điểm được bảo lưu
        </span>
        {detail && <span className="text-outline">· {detail}</span>}
      </div>
      {onRetry && (
        <button
          type="button"
          data-testid={retryTestId}
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 rounded-md border border-outline-variant bg-surface-bright px-2.5 py-1 text-[11px] font-semibold text-on-surface hover:border-brand cursor-pointer transition-colors"
        >
          <RotateCcw className="w-3 h-3" />
          {retryLabel}
        </button>
      )}
    </div>
  )
}
