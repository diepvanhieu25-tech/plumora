import { ArrowRight, Award, CalendarClock, CheckCircle2, Compass } from 'lucide-react'
import type { UnlockedConceptRef } from '../../types'

interface TopicCompletionCardProps {
  conceptTitle: string
  masteryNorm: number
  stabilityDays: number
  nextReviewDueAt?: string | null
  unlockedConcepts?: UnlockedConceptRef[]
  pathCompleted?: boolean
  hideBackButton?: boolean
  onOpenConcept?: (conceptSlug: string) => void
  onBackToRoadmap: () => void
  onOpenHub?: () => void
}

export function TopicCompletionCard({
  conceptTitle,
  masteryNorm,
  stabilityDays,
  nextReviewDueAt,
  unlockedConcepts = [],
  pathCompleted = false,
  hideBackButton = false,
  onOpenConcept,
  onBackToRoadmap,
  onOpenHub,
}: TopicCompletionCardProps) {
  const masteryPct = Math.round(masteryNorm * 100)

  return (
    <section
      data-testid="topic-completion-card"
      className="rounded-xl border border-primary-fixed bg-primary-container/60 p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary text-on-primary">
            <Award className="h-6 w-6" aria-hidden="true" />
          </span>
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-md bg-surface-bright border border-primary-fixed px-2.5 py-0.5 text-xs font-semibold text-on-primary-container">
              <CheckCircle2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              Hoàn thành chủ đề · Dual-Pillar Mastery {masteryPct}%
            </span>
            <h3 className="mt-1.5 text-xl font-semibold text-on-surface">{conceptTitle}</h3>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-on-surface-variant">
              <CalendarClock className="h-4 w-4 text-secondary shrink-0" aria-hidden="true" />
              <span>
                Độ bền trí nhớ Ebbinghaus hiện đạt <strong>{stabilityDays.toFixed(1)} ngày</strong>.
                Hệ thống sẽ tự động nhắc bạn ôn lại khi độ lưu giữ giảm
                {nextReviewDueAt
                  ? ` (dự kiến ${new Date(nextReviewDueAt).toLocaleDateString('vi-VN')})`
                  : ''}
                .
              </span>
            </p>
          </div>
        </div>

        {!hideBackButton && (
          <button
            type="button"
            onClick={onBackToRoadmap}
            className="rounded-lg bg-surface-bright hover:bg-surface-container-low text-on-surface border border-outline-variant transition-colors px-4 py-2 text-xs font-semibold cursor-pointer"
          >
            Về bản đồ lộ trình
          </button>
        )}
      </div>

      {unlockedConcepts.length > 0 && (
        <div className="mt-5 rounded-xl border border-outline-variant bg-surface-bright p-4">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-secondary">
            <Compass className="h-4 w-4" aria-hidden="true" />
            Các chủ đề kế tiếp vừa được mở khóa ({unlockedConcepts.length})
          </p>
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
            {unlockedConcepts.map((item) => (
              <div
                key={item.slug}
                className="flex items-center justify-between gap-3 rounded-lg border border-outline-variant bg-background px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-on-surface">{item.title}</p>
                  <p className="text-[11px] font-mono text-outline">{item.slug}</p>
                </div>
                {onOpenConcept && (
                  <button
                    type="button"
                    onClick={() => onOpenConcept(item.slug)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-primary hover:bg-primary-dim text-on-primary transition-colors px-3 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    Học ngay
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {pathCompleted && (
        <div
          data-testid="path-completion-banner"
          className="mt-4 rounded-xl border border-primary bg-primary p-4 text-on-primary"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold">
                Chúc mừng! Bạn đã đạt 100% mục tiêu lộ trình hiện tại!
              </p>
              <p className="mt-1 text-xs text-on-primary/90">
                Mục tiêu hiện tại chuyển sang chế độ Duy trì trí nhớ (Ebbinghaus Review). Bạn có
                thể giữ nhịp ôn tập định kỳ hoặc chọn mục tiêu mới để mở rộng năng lực SE.
              </p>
            </div>
            {onOpenHub && (
              <button
                type="button"
                onClick={onOpenHub}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white px-4 py-2 text-xs font-semibold text-primary hover:bg-primary-container cursor-pointer"
              >
                <Compass className="h-4 w-4" aria-hidden="true" />
                Chọn mục tiêu tiếp theo
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
