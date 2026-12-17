import { ArrowRight, Compass } from 'lucide-react'

interface AdaptivePlacementCtaBannerProps {
  domainTitle: string
  onStartPlacement: () => void
}

export function AdaptivePlacementCtaBanner({
  domainTitle,
  onStartPlacement,
}: AdaptivePlacementCtaBannerProps) {
  return (
    <div
      data-testid="roadmap-start-placement-banner"
      className="rounded-xl border border-secondary/35 bg-secondary-container/45 px-4 py-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
    >
      <div className="flex items-start gap-3">
        <span className="w-8 h-8 rounded-lg bg-secondary text-on-secondary flex items-center justify-center shrink-0 mt-0.5">
          <Compass className="w-4 h-4" aria-hidden="true" />
        </span>
        <div className="space-y-0.5 text-xs">
          <p className="font-semibold text-on-surface text-xs sm:text-sm">
            Bước 2: Kiểm tra Định vị Đầu vào cho {domainTitle} (tối đa 6 câu)
          </p>
          <p className="text-on-surface-variant leading-relaxed">
            Đánh giá nhanh kiến thức nền bạn đã biết để hệ thống bỏ qua phần cơ bản và khởi tạo đúng điểm xuất phát trên lộ trình.
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={onStartPlacement}
        data-testid="roadmap-start-placement-btn"
        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-secondary hover:opacity-95 text-on-secondary text-xs font-semibold cursor-pointer shrink-0 transition-opacity"
      >
        <span>Làm bài Định vị Đầu vào</span>
        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
    </div>
  )
}
