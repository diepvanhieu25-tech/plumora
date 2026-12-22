import { ArrowRight } from '@phosphor-icons/react/dist/csr/ArrowRight'
import { CheckCircle } from '@phosphor-icons/react/dist/csr/CheckCircle'
import { ClockCountdown } from '@phosphor-icons/react/dist/csr/ClockCountdown'
import type { DueReviewItem } from '../../types'

export type HubDomainFilter = 'all' | 'active_goal' | 'other'

export interface HubReviewScheduleCardProps {
  weeklyMinutes?: number | null
  dueReviewItems: DueReviewItem[]
  needsReview: number
  onStartReview?: (domainSlug: string, conceptSlug: string) => void
  onSelectDomainRoadmap: (domainSlug: string) => void
}

/** Compact Ebbinghaus Review strip: collapses to 1 sleek inline row when 0 items are due. */
export function HubReviewScheduleCard({
  weeklyMinutes,
  dueReviewItems,
  needsReview,
  onStartReview,
  onSelectDomainRoadmap,
}: HubReviewScheduleCardProps) {
  if (dueReviewItems.length === 0) {
    return (
      <div
        data-testid="hub-review-schedule-card"
        className="pl-bento-card rounded-2xl border border-l-4 border-l-primary px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
      >
        <div className="flex flex-wrap items-center gap-2.5 min-w-0 text-on-surface">
          <span className="w-7 h-7 rounded-lg bg-primary text-on-primary flex items-center justify-center shrink-0">
            <CheckCircle className="w-4 h-4" weight="regular" aria-hidden="true" />
          </span>
          <span className="font-semibold">Lịch ôn tập Ebbinghaus</span>
          <span className="text-on-surface-variant">· Chưa có chủ đề đến hạn</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {weeklyMinutes && weeklyMinutes > 0 && (
            <span className="font-mono text-[11px] font-medium px-2.5 py-0.5 rounded-md bg-surface-container-low border border-outline-variant text-on-surface-variant tabular-nums">
              {Math.round((weeklyMinutes / 60) * 10) / 10}h/tuần
            </span>
          )}
          <span className="font-mono text-[11px] font-semibold px-2.5 py-0.5 rounded-md bg-surface-container-low border border-outline-variant text-on-surface tabular-nums">
            {needsReview} đến hạn
          </span>
        </div>
      </div>
    )
  }

  return (
    <div
      data-testid="hub-review-schedule-card"
      className="pl-bento-card rounded-2xl border border-l-4 border-l-tertiary p-4 space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="w-7 h-7 rounded-lg bg-tertiary text-on-tertiary flex items-center justify-center shrink-0">
            <ClockCountdown className="w-4 h-4" weight="regular" aria-hidden="true" />
          </span>
          <h2 className="text-sm font-semibold text-on-surface">Lịch ôn tập Ebbinghaus</h2>
        </div>
        <div className="flex items-center gap-2">
          {weeklyMinutes && weeklyMinutes > 0 && (
            <span className="font-mono text-[11px] font-medium px-2.5 py-0.5 rounded-md bg-surface-container-low border border-outline-variant text-on-surface-variant tabular-nums">
              {Math.round((weeklyMinutes / 60) * 10) / 10}h/tuần
            </span>
          )}
          <span
            className={`font-mono text-[11px] font-semibold px-2.5 py-0.5 rounded-md tabular-nums ${
              needsReview > 0
                ? 'bg-ai-sunlit-bg text-ai-sunlit-text border border-ai-sunlit-border'
                : 'bg-surface-container-low text-on-surface border border-outline-variant'
            }`}
          >
            {needsReview} đến hạn
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {dueReviewItems.slice(0, 4).map((item, idx) => (
          <button
            key={item.concept_slug}
            type="button"
            onClick={() =>
              onStartReview
                ? onStartReview(item.domain_slug, item.concept_slug)
                : onSelectDomainRoadmap(item.domain_slug)
            }
            className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-xs font-medium transition-[background-color,border-color,transform] duration-150 hover:-translate-y-[1px] cursor-pointer text-left border ${
              idx === 0
                ? 'bg-surface-bright hover:bg-surface-container-low border-tertiary/70 text-on-surface'
                : 'bg-surface-bright hover:bg-surface-container-low border-surface-container-high text-on-surface'
            }`}
          >
            <span className="flex items-start gap-2 min-w-0 flex-1">
              <ClockCountdown className="w-4 h-4 mt-0.5 shrink-0 text-tertiary" weight="regular" aria-hidden="true" />
              <span className="font-semibold leading-snug text-left">{item.title}</span>
            </span>
            <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold shrink-0 tabular-nums text-tertiary">
              {Math.round(item.retention_ebbinghaus * 100)}%
              <ArrowRight className="w-3 h-3" aria-hidden="true" />
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}
