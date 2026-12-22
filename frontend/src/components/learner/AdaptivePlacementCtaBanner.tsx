import { ArrowRight, Compass, X } from 'lucide-react'

interface AdaptivePlacementCtaBannerProps {
  domainTitle: string
  onStartPlacement: () => void
  onSkipPlacement?: () => void
  skipping?: boolean
}

export function AdaptivePlacementCtaBanner({
  domainTitle,
  onStartPlacement,
  onSkipPlacement,
  skipping = false,
}: AdaptivePlacementCtaBannerProps) {
  return (
    <div
      data-testid="roadmap-start-placement-banner"
      className="rounded-2xl border border-secondary/25 bg-secondary-container/60 px-4 py-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
    >
      <div className="flex items-start gap-3 min-w-0">
        <span className="w-8 h-8 rounded-lg bg-brand text-on-brand flex items-center justify-center shrink-0 mt-0.5">
          <Compass className="w-4 h-4" aria-hidden="true" />
        </span>
        <div className="space-y-0.5 text-xs min-w-0">
          <p className="font-semibold text-on-surface text-xs sm:text-sm">
            Định vị đầu vào cho {domainTitle} (tối đa 6 câu)
          </p>
          <p className="text-on-surface-variant leading-relaxed">
            Đánh giá nhanh kiến thức nền để bỏ qua phần cơ bản, hoặc bỏ qua nếu bạn muốn học lần lượt từ Tầng 1.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onStartPlacement}
          data-testid="roadmap-start-placement-btn"
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-brand hover:bg-brand-deep text-on-brand text-xs font-semibold cursor-pointer transition-colors"
        >
          <span>Làm bài Định vị Đầu vào</span>
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
        {onSkipPlacement && (
          <button
            type="button"
            disabled={skipping}
            onClick={onSkipPlacement}
            data-testid="roadmap-skip-placement-btn"
            aria-label="Bỏ qua định vị đầu vào"
            className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-full bg-surface-bright hover:bg-surface-container-low border border-outline-variant text-on-surface-variant hover:text-on-surface text-xs font-medium cursor-pointer disabled:opacity-60 transition-colors"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{skipping ? 'Đang lưu...' : 'Bỏ qua'}</span>
          </button>
        )}
      </div>
    </div>
  )
}
