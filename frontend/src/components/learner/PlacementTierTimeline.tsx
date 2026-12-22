import { CheckCircle } from '@phosphor-icons/react/dist/csr/CheckCircle'
import { ClockCountdown } from '@phosphor-icons/react/dist/csr/ClockCountdown'
import { Compass } from '@phosphor-icons/react/dist/csr/Compass'

const TIER_DESCRIPTIONS: Record<number, { title: string; desc: string }> = {
  1: { title: 'Nền tảng Cốt lõi', desc: 'Kiến thức gốc và mô hình hệ thống' },
  2: { title: 'Giao thức & Dữ liệu', desc: 'Cơ chế vận hành và lưu trữ' },
  3: { title: 'Kiến trúc & Tích hợp', desc: 'Thiết kế API, tối ưu và đồng bộ' },
  4: { title: 'Bảo mật & Vận hành', desc: 'An toàn hệ thống và chịu tải thực tế' },
}

interface PlacementTierTimelineProps {
  currentTier?: number
  completed: boolean
  remainingQuestions: number
  tierOutcomes: Record<number, 'passed' | 'failed' | 'unsure'>
}

/** Single-surface Vertical Timeline for 4-Tier Adaptive Placement (zero nested cards). */
export function PlacementTierTimeline({
  currentTier,
  completed,
  remainingQuestions,
  tierOutcomes,
}: PlacementTierTimelineProps) {
  return (
    <aside className="lg:col-span-4">
      <div className="pl-bento-card p-5 sm:p-6 space-y-5">
        <div className="flex items-start gap-3">
          <span className="w-10 h-10 rounded-2xl bg-primary-container text-primary flex items-center justify-center shrink-0">
            <Compass className="w-5 h-5" weight="regular" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-headline font-semibold text-sm text-on-surface leading-tight">
              Tiến trình Định vị 4 Tầng
            </h2>
            <span className="text-xs text-on-surface-variant">
              {completed ? 'Đã hoàn thành phiên định vị' : `Còn lại tối đa ${remainingQuestions} câu hỏi`}
            </span>
          </div>
        </div>

        <ol className="relative space-y-5 pl-1">
          {/* Vertical connector line */}
          <span
            aria-hidden="true"
            className="absolute left-[19px] top-4 bottom-4 w-px bg-outline-variant"
          />

          {[1, 2, 3, 4].map((t) => {
            const outcome = tierOutcomes[t]
            const isCurrent = !completed && currentTier === t
            const isDone = outcome === 'passed'
            const isMissed = outcome === 'failed' || outcome === 'unsure'
            const info = TIER_DESCRIPTIONS[t]
            const statusLabel = isCurrent
              ? 'Đang hỏi'
              : isDone
                ? 'Đã qua'
                : outcome === 'unsure'
                  ? 'Chưa chắc'
                  : isMissed
                    ? 'Cần học'
                    : completed
                      ? 'Bỏ qua'
                      : 'Chưa hỏi'

            return (
              <li key={t} className="relative flex items-start gap-3.5">
                <span
                  className={`relative z-10 w-8 h-8 rounded-full flex items-center justify-center text-xs font-mono font-bold shrink-0 ring-4 ring-surface-bright ${
                    isDone
                      ? 'bg-primary text-on-primary'
                      : isCurrent
                        ? 'bg-tertiary text-on-tertiary'
                        : isMissed
                          ? 'bg-ai-sunlit-bg text-ai-sunlit-text border border-ai-sunlit-border'
                          : 'bg-surface-container-low text-outline border border-outline-variant'
                  }`}
                >
                  {isDone ? (
                    <CheckCircle className="w-4 h-4" weight="fill" aria-hidden="true" />
                  ) : isCurrent ? (
                    <ClockCountdown className="w-4 h-4" weight="regular" aria-hidden="true" />
                  ) : (
                    t
                  )}
                </span>

                <div className="flex-1 min-w-0 pt-0.5 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-xs font-semibold truncate ${
                        isCurrent || isDone ? 'text-on-surface' : 'text-on-surface-variant'
                      }`}
                    >
                      Tầng {t}: {info.title}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0 ${
                        isCurrent
                          ? 'bg-ai-sunlit-bg text-ai-sunlit-text'
                          : isDone
                            ? 'bg-primary-container text-on-primary-container'
                            : isMissed
                              ? 'bg-surface-container text-on-surface-variant'
                              : 'text-outline'
                      }`}
                    >
                      {statusLabel}
                    </span>
                  </div>
                  <p className="text-[11px] text-on-surface-variant leading-snug">{info.desc}</p>
                </div>
              </li>
            )
          })}
        </ol>
      </div>
    </aside>
  )
}
