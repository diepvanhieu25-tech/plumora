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
  3: { short: 'Tình huống', desc: 'Chẩn đoán lỗi & xử lý thực tế', depthTarget: '75%' },
  4: { short: 'Đánh đổi', desc: 'Phân tích ràng buộc & lựa chọn thiết kế', depthTarget: '75%' },
  5: { short: 'Bản chất', desc: 'Truyền đạt lại theo tư duy Feynman', depthTarget: '100% (với Code)' },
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
        className="bg-ai-sunlit-bg p-5 rounded-xl border border-ai-sunlit-border/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        data-testid="spaced-review-header"
      >
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-tertiary text-on-tertiary flex items-center justify-center shrink-0">
            <History className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-headline font-semibold text-ai-sunlit-text">
              Trạm ôn tập củng cố nhanh (1 tình huống trọng tâm)
            </h2>
            <p className="text-xs text-on-surface-variant mt-0.5">
              Hoàn thành câu hỏi trọng tâm dưới đây để khôi phục độ bền ghi nhớ lên 100% và kéo dài chu kỳ ôn tập tiếp theo.
            </p>
          </div>
        </div>
        <span className="px-3 py-1 rounded-full bg-white border border-ai-sunlit-border/40 text-xs font-bold text-ai-sunlit-text shrink-0 self-start sm:self-auto">
          1 Bước • ~3 phút
        </span>
      </div>
    )
  }

  return (
    <div className="bg-surface-bright px-4 sm:px-5 py-3.5 rounded-2xl border-2 border-outline-variant flex flex-col lg:flex-row lg:items-center justify-between gap-4">
      {/* Compact Connected 5-Step Trail */}
      <div className="flex items-center flex-wrap sm:flex-nowrap gap-y-2 flex-1 min-w-0">
        {[1, 2, 3, 4, 5].map((t, idx) => {
          const active = stepItem?.depth_tier === t
          const passed =
            sessionStatus === 'completed' ||
            (stepItem !== null && stepItem.depth_tier > t) ||
            completedTiers.some((c) => c.tier === t && c.score >= 0.75)
          const stoppedAtCeiling =
            !active && !passed && !stepItem && completedTiers.some((c) => c.tier === t)
          const info = TIER_META[t]

          return (
            <div key={t} className={`flex items-center ${idx < 4 ? 'flex-1 min-w-0' : ''}`}>
              <div className="flex items-center gap-2 shrink-0">
                <div
                  className={`w-8 h-8 rounded-full border-2 flex items-center justify-center text-xs font-mono font-bold transition-colors ${
                    active
                      ? 'bg-primary text-on-primary border-primary-dim ring-4 ring-primary/15'
                      : passed
                        ? 'bg-secondary-container text-on-secondary-container border-secondary-fixed-dim'
                        : stoppedAtCeiling
                          ? 'bg-error-container text-error border-error'
                          : 'bg-surface-container-low text-outline border-outline-variant'
                  }`}
                >
                  {passed ? (
                    <Check className="w-4 h-4 text-secondary" aria-hidden="true" />
                  ) : stoppedAtCeiling ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-error" aria-hidden="true" />
                  ) : !active && !passed ? (
                    <Lock className="w-3 h-3" aria-hidden="true" />
                  ) : (
                    t
                  )}
                </div>

                <div className="min-w-0 leading-tight">
                  <div
                    className={`text-xs font-bold whitespace-nowrap ${
                      active
                        ? 'text-primary'
                        : passed
                          ? 'text-secondary'
                          : stoppedAtCeiling
                            ? 'text-error'
                            : 'text-outline'
                    }`}
                  >
                    T{t} · {info.short}
                  </div>
                  <div className="text-[11px] font-mono text-outline whitespace-nowrap">
                    {active ? 'Đang làm' : passed ? info.depthTarget : stoppedAtCeiling ? 'Chưa đạt' : 'Chờ mở'}
                  </div>
                </div>
              </div>

              {idx < 4 && (
                <div
                  aria-hidden="true"
                  className={`hidden sm:block h-[3px] flex-1 mx-2 rounded-full ${
                    passed ? 'bg-secondary-fixed-dim' : 'bg-surface-container'
                  }`}
                />
              )}
            </div>
          )
        })}
      </div>

      <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-primary-container/60 border border-primary/20 shrink-0">
        <Layers className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
        <div className="leading-tight">
          <span className="text-[11px] text-on-primary-container font-medium block">
            Mức hiểu hiện tại
          </span>
          <span className="text-xs font-bold text-primary">
            {updatedComp
              ? `${updatedComp.depth_label} (${Math.round(updatedComp.depth_level_norm * 100)}%)`
              : stepItem
                ? `Đang kiểm tra Tầng ${stepItem.depth_tier}`
                : 'Đang cập nhật'}
          </span>
        </div>
      </div>
    </div>
  )
}
