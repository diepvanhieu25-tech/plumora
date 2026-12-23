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
    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      {/* Connected Linear 5-Step Progress Rail */}
      <div className="rounded-2xl bg-surface-container-low border border-outline-variant px-3 sm:px-4 py-2.5 flex-1 min-w-0">
        <ol
          data-testid="depth-probe-stepper-rail"
          aria-label="Tiến trình 5 tầng đào sâu"
          className="flex items-center justify-between gap-1 sm:gap-2"
        >
          {[1, 2, 3, 4, 5].map((t) => {
            const active = stepItem?.depth_tier === t
            const passed =
              sessionStatus === 'completed' ||
              (stepItem !== null && stepItem.depth_tier > t) ||
              completedTiers.some((c) => c.tier === t && c.score >= 0.75)
            const stoppedAtCeiling =
              !active && !passed && !stepItem && completedTiers.some((c) => c.tier === t)
            const info = TIER_META[t]
            const isLast = t === 5

            return (
              <li
                key={t}
                aria-current={active ? 'step' : undefined}
                className={`flex items-center ${isLast ? '' : 'flex-1'} min-w-0`}
              >
                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 min-w-0">
                  <div
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-mono font-bold shrink-0 transition-colors ${
                      active
                        ? 'bg-brand text-on-brand ring-4 ring-brand/15'
                        : passed
                          ? 'bg-brand text-on-brand'
                          : stoppedAtCeiling
                            ? 'bg-error text-on-error'
                            : 'bg-surface-bright border border-outline-variant text-outline'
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
                      className={`text-xs leading-snug whitespace-nowrap ${
                        active
                          ? 'font-semibold text-on-surface'
                          : passed
                            ? 'font-medium text-primary'
                            : stoppedAtCeiling
                              ? 'font-semibold text-error'
                              : 'text-outline'
                      }`}
                    >
                      <span className="sm:hidden">T{t}</span>
                      <span className="hidden sm:inline">T{t} · {info.short}</span>
                    </div>
                    <div className="hidden md:block text-[10px] font-mono text-outline whitespace-nowrap">
                      {active ? 'Đang làm' : passed ? 'Hoàn tất' : stoppedAtCeiling ? 'Chưa đạt' : 'Khóa'}
                    </div>
                  </div>
                </div>

                {!isLast && (
                  <span
                    aria-hidden="true"
                    data-testid={`depth-stepper-connector-${t}`}
                    className={`mx-1.5 sm:mx-2.5 h-0.5 flex-1 rounded-full transition-colors ${
                      passed ? 'bg-brand' : stoppedAtCeiling ? 'bg-error/50' : 'bg-outline-variant'
                    }`}
                  />
                )}
              </li>
            )
          })}
        </ol>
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
