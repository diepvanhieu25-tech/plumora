import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Bell, CheckCircle2, History, Sparkles } from 'lucide-react'
import type { DomainListItem } from '../../types'

interface NotificationPopoverProps {
  domains: DomainListItem[]
  totalDueReviews: number
  onNavigateRoadmap: (domainSlug: string) => void
  onNavigatePlacement: (domainSlug: string) => void
}

export function NotificationPopover({
  domains,
  totalDueReviews,
  onNavigateRoadmap,
  onNavigatePlacement,
}: NotificationPopoverProps) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!open) return
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onOutside)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onOutside)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  const reviewDomains = domains.filter((d) => d.user_summary.needs_review_count > 0)
  const unplacedDomains = domains.filter(
    (d) =>
      !d.user_summary.placement_completed &&
      d.user_summary.surface_count +
        d.user_summary.applied_count +
        d.user_summary.deep_count +
        d.user_summary.mastery_count ===
        0,
  )
  const alertCount = totalDueReviews + (unplacedDomains.length > 0 && totalDueReviews === 0 ? 1 : 0)

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Thông báo học tập"
        aria-expanded={open}
        data-testid="header-notifications-btn"
        className="relative inline-flex items-center justify-center min-w-[38px] min-h-[38px] rounded-xl bg-surface-container-low hover:bg-primary-container/50 border border-outline-variant/60 text-on-surface-variant hover:text-primary transition-colors cursor-pointer"
      >
        <Bell className="w-4 h-4" aria-hidden="true" />
        {alertCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-tertiary text-on-tertiary text-[10px] font-mono font-bold flex items-center justify-center">
            {alertCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Danh sách thông báo"
          data-testid="notifications-popover"
          className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-white border border-outline-variant/70 shadow-lg z-50 overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-surface-container flex items-center justify-between">
            <span className="text-xs font-headline font-bold text-on-surface">
              Thông báo học tập
            </span>
            {totalDueReviews > 0 && (
              <span className="text-[11px] font-mono font-bold text-tertiary">
                {totalDueReviews} cần ôn tập
              </span>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-surface-container">
            {reviewDomains.map((d) => (
              <button
                key={`rev-${d.slug}`}
                type="button"
                onClick={() => {
                  setOpen(false)
                  onNavigateRoadmap(d.slug)
                }}
                className="w-full text-left px-4 py-3 hover:bg-ai-sunlit-bg/50 transition-colors flex items-start gap-3 cursor-pointer"
              >
                <div className="w-7 h-7 rounded-lg bg-ai-sunlit-bg text-tertiary flex items-center justify-center shrink-0 mt-0.5">
                  <History className="w-3.5 h-3.5" aria-hidden="true" />
                </div>
                <div className="flex-1 min-w-0 space-y-0.5">
                  <p className="text-xs font-bold text-on-surface truncate">
                    Đến hạn củng cố: {d.title}
                  </p>
                  <p className="text-[11px] text-on-surface-variant">
                    {d.user_summary.needs_review_count} chủ đề giảm độ nhớ dưới 60%.
                  </p>
                </div>
                <ArrowRight className="w-3.5 h-3.5 text-outline shrink-0 mt-1" aria-hidden="true" />
              </button>
            ))}

            {unplacedDomains.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false)
                  onNavigatePlacement(unplacedDomains[0].slug)
                }}
                className="w-full text-left px-4 py-3 hover:bg-primary-container/25 transition-colors flex items-start gap-3 cursor-pointer"
              >
                <div className="w-7 h-7 rounded-lg bg-primary-container text-primary flex items-center justify-center shrink-0 mt-0.5">
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                </div>
                <div className="flex-1 min-w-0 space-y-0.5">
                  <p className="text-xs font-bold text-on-surface">
                    Định vị đầu vào cho {unplacedDomains[0].title}
                  </p>
                  <p className="text-[11px] text-on-surface-variant">
                    Làm nhanh 6 câu chẩn đoán để AI mở khóa sẵn phần bạn đã vững.
                  </p>
                </div>
                <ArrowRight className="w-3.5 h-3.5 text-outline shrink-0 mt-1" aria-hidden="true" />
              </button>
            )}

            {reviewDomains.length === 0 && unplacedDomains.length === 0 && (
              <div className="px-4 py-6 text-center space-y-1.5">
                <CheckCircle2 className="w-5 h-5 text-primary mx-auto" aria-hidden="true" />
                <p className="text-xs font-semibold text-on-surface">
                  Mọi chủ đề đang trong vùng nhớ ổn định
                </p>
                <p className="text-[11px] text-on-surface-variant">
                  Hệ thống sẽ nhắc bạn ngay khi có chủ đề đến chu kỳ ôn tập.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
