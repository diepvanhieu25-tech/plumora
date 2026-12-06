import {
  AlertTriangle,
  Check,
  History,
  Layers,
  Lock,
} from 'lucide-react'
import type { DepthStepItem, UpdatedCompetencyOut } from '../../types'

const TIER_META: Record<
  number,
  { short: string; desc: string; depthTarget: string }
> = {
  1: { short: 'Khái niệm', desc: 'Nhận diện định nghĩa & vai trò', depthTarget: '25%' },
  2: { short: 'Cơ chế', desc: 'Cách hệ thống hoạt động bên trong', depthTarget: '50%' },
  3: { short: 'Tình huống', desc: 'Chẩn đoán lỗi & xử lý thực tế', depthTarget: '60%' },
  4: { short: 'Đánh đổi', desc: 'Phân tích ràng buộc & lựa chọn thiết kế', depthTarget: '65%' },
  5: { short: 'Bản chất', desc: 'Truyền đạt lại theo tư duy Feynman', depthTarget: '75%' },
}

export interface DepthProbeStepperBarProps {
  isSpacedReview: boolean
  sessionStatus: string
  stepItem: DepthStepItem | null
  completedTiers: Array<{ tier: number; score: number }>
  updatedComp: UpdatedCompetencyOut | null
}

export function DepthProbeStepperBar({
  isSpacedReview,
  sessionStatus,
  stepItem,
  completedTiers,
  updatedComp,
}: DepthProbeStepperBarProps) {
  if (isSpacedReview) {
    return (
      <div
        className="bg-surface-bright px-5 py-4 rounded-xl border border-outline-variant border-l-[3px] border-l-tertiary flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        data-testid="spaced-review-header"
      >
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-ai-sunlit-bg text-tertiary flex items-center justify-center shrink-0">
            <History className="w-4 h-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-headline font-semibold text-on-surface">
              Trạm ôn tập củng cố nhanh (1 tình huống trọng tâm)
            </h2>
            <p className="text-xs text-on-surface-variant mt-0.5">
              Hoàn thành câu hỏi trọng tâm dưới đây để khôi phục độ bền ghi nhớ lên 100% và kéo dài chu kỳ ôn tập tiếp theo.
            </p>
          </div>
        </div>
        <span className="px-2.5 py-1 rounded-md bg-surface-container-low border border-outline-variant text-xs font-mono font-medium text-on-surface-variant shrink-0 self-start sm:self-auto">
          1 Bước · ~3 phút
        </span>
      </div>
    )
  }

  return (
    <div className="bg-surface-bright px-4 py-2.5 rounded-xl border border-outline-variant flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      {/* Slim Horizontal 5-Segment Progress Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 flex-1 min-w-0">
        {[1, 2, 3, 4, 5].map((t) => {
          const active = stepItem?.depth_tier === t
          const passed =
            sessionStatus === 'completed' ||
            (stepItem !== null && stepItem.depth_tier > t) ||
            completedTiers.some((c) => c.tier === t && c.score >= 0.75)
          const stoppedAtCeiling =
            !active && !passed && !stepItem && completedTiers.some((c) => c.tier === t)
          const info = TIER_META[t]

          return (
            <div
              key={t}
              className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border transition-colors ${
                active
                  ? 'bg-surface-container-low border-[#111c17]/30 border-b-2 border-b-[#111c17]'
                  : passed
                    ? 'bg-surface-bright border-outline-variant/80'
                    : stoppedAtCeiling
                      ? 'bg-error-container/35 border-error/40'
                      : 'bg-transparent border-outline-variant/50'
              }`}
            >
              <div
                className={`w-5 h-5 rounded-md flex items-center justify-center text-[11px] font-mono font-semibold shrink-0 ${
                  active
                    ? 'bg-[#111c17] text-white'
                    : passed
                      ? 'bg-primary-container text-primary'
                      : stoppedAtCeiling
                        ? 'bg-error-container text-error'
                        : 'bg-surface-container-low text-outline'
                }`}
              >
                {passed ? (
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                ) : stoppedAtCeiling ? (
                  <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                ) : !active ? (
                  <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                ) : (
                  t
                )}
              </div>

              <div className="min-w-0 leading-tight">
                <div
                  className={`text-xs truncate ${
                    active
                      ? 'font-semibold text-on-surface'
                      : passed
                        ? 'font-medium text-on-surface'
                        : stoppedAtCeiling
                          ? 'font-semibold text-error'
                          : 'text-outline'
                  }`}
                >
                  T{t} · {info.short}
                </div>
                <div className="text-[10px] font-mono text-outline tabular-nums">
                  {active ? 'Đang làm' : passed ? info.depthTarget : stoppedAtCeiling ? 'Chưa đạt' : 'Chờ mở'}
                </div>
              </div>
            </div>
          )
        })}
      </div>

      <div className="flex items-center gap-2 pl-1 lg:pl-3 lg:border-l lg:border-outline-variant text-xs shrink-0">
        <Layers className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
        <span className="font-mono font-semibold text-on-surface tabular-nums">
          {updatedComp
            ? `${updatedComp.depth_label} (${Math.round(updatedComp.depth_level_norm * 100)}%)`
            : stepItem
              ? `Đang kiểm tra Tầng ${stepItem.depth_tier}`
              : 'Đang cập nhật'}
        </span>
      </div>
    </div>
  )
}
