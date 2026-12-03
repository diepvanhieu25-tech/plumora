import { ArrowRight, Award, CalendarClock, CheckCircle2, Compass, Sparkles } from 'lucide-react'
import type { UnlockedConceptRef } from '../../types'

interface TopicCompletionCardProps {
  conceptTitle: string
  masteryNorm: number
  stabilityDays: number
  nextReviewDueAt?: string | null
  unlockedConcepts?: UnlockedConceptRef[]
  pathCompleted?: boolean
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
  onOpenConcept,
  onBackToRoadmap,
  onOpenHub,
}: TopicCompletionCardProps) {
  const masteryPct = Math.round(masteryNorm * 100)

  return (
    <section
      data-testid="topic-completion-card"
      className="rounded-2xl border border-emerald-300 bg-gradient-to-br from-emerald-50 via-white to-teal-50 p-5 shadow-sm sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
            <Award className="h-6 w-6" />
          </span>
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-emerald-800">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Hoàn thành chủ đề · Dual-Pillar Mastery {masteryPct}%
            </span>
            <h3 className="mt-1.5 text-xl font-bold text-slate-900">{conceptTitle}</h3>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-600">
              <CalendarClock className="h-4 w-4 text-teal-700" />
              Độ bền trí nhớ Ebbinghaus hiện đạt <strong>{stabilityDays.toFixed(1)} ngày</strong>.
              Hệ thống sẽ tự động nhắc bạn ôn lại khi độ lưu giữ giảm
              {nextReviewDueAt
                ? ` (dự kiến ${new Date(nextReviewDueAt).toLocaleDateString('vi-VN')})`
                : ''}
              .
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onBackToRoadmap}
          className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          Về bản đồ lộ trình
        </button>
      </div>

      {unlockedConcepts.length > 0 && (
        <div className="mt-5 rounded-xl border border-teal-200 bg-white p-4">
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-teal-800">
            <Sparkles className="h-4 w-4" />
            Các chủ đề kế tiếp vừa được mở khóa ({unlockedConcepts.length})
          </p>
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
            {unlockedConcepts.map((item) => (
              <div
                key={item.slug}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">{item.title}</p>
                  <p className="text-[11px] text-slate-500">{item.slug}</p>
                </div>
                {onOpenConcept && (
                  <button
                    type="button"
                    onClick={() => onOpenConcept(item.slug)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                  >
                    Học ngay
                    <ArrowRight className="h-3.5 w-3.5" />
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
          className="mt-4 rounded-xl border border-emerald-300 bg-emerald-900 p-4 text-white"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-bold">
                Chúc mừng! Bạn đã đạt 100% mục tiêu lộ trình hiện tại!
              </p>
              <p className="mt-1 text-xs text-emerald-100">
                Mục tiêu hiện tại chuyển sang chế độ Duy trì trí nhớ (Ebbinghaus Review). Bạn có
                thể giữ nhịp ôn tập định kỳ hoặc chọn mục tiêu mới để mở rộng năng lực SE.
              </p>
            </div>
            {onOpenHub && (
              <button
                type="button"
                onClick={onOpenHub}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-bold text-emerald-900 hover:bg-emerald-50"
              >
                <Compass className="h-4 w-4" />
                Chọn mục tiêu tiếp theo
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
