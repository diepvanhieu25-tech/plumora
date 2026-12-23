import { Clock, History } from 'lucide-react'
import { formatNextReviewCountdown } from '../../utils/learningUiFormatters'
import { ProgressBar } from './ProgressBar'

interface RetentionMeterProps {
  retention: number
  needsReview: boolean
  active: boolean
  nextReviewDueAt?: string | null
  showSchedule?: boolean
  className?: string
}

export function RetentionMeter({
  retention,
  needsReview,
  active,
  nextReviewDueAt,
  showSchedule = false,
  className = '',
}: RetentionMeterProps) {
  const retentionPct = Math.round(retention * 100)
  const scheduleText = active
    ? formatNextReviewCountdown(nextReviewDueAt, needsReview)
    : 'Bắt đầu theo dõi khi đạt mức 50%'

  return (
    <div className={`space-y-1 ${className}`}>
      <div className="flex items-center justify-between text-xs">
        <span
          className={`inline-flex items-center gap-1 font-medium ${
            needsReview ? 'text-tertiary font-semibold' : 'text-on-surface-variant'
          }`}
        >
          {needsReview ? (
            <History className="w-3 h-3 text-tertiary" aria-hidden="true" />
          ) : (
            <Clock className="w-3 h-3 text-secondary" aria-hidden="true" />
          )}
          <span>Độ bền ghi nhớ</span>
        </span>
        <span
          className={`font-mono font-semibold tabular-nums ${
            !active
              ? 'text-outline'
              : needsReview
                ? 'text-tertiary'
                : 'text-secondary'
          }`}
        >
          {active ? `${retentionPct}%` : '—'}
        </span>
      </div>

      {active && (
        <div data-testid="retention-meter-bar">
          <ProgressBar
            ratio={Math.max(0.04, retention)}
            colorClass={needsReview ? 'bg-tertiary' : 'bg-secondary'}
            trackClass="bg-surface-container-highest"
            heightClass="h-1.5"
          />
        </div>
      )}

      {showSchedule && (
        <p
          className={`text-xs font-medium ${
            needsReview ? 'text-tertiary font-semibold' : 'text-outline'
          }`}
        >
          {scheduleText}
        </p>
      )}
    </div>
  )
}
