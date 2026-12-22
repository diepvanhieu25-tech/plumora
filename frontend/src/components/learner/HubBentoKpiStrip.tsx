import { Brain } from '@phosphor-icons/react/dist/csr/Brain'
import { CheckCircle } from '@phosphor-icons/react/dist/csr/CheckCircle'
import { Target } from '@phosphor-icons/react/dist/csr/Target'

export interface HubBentoKpiStripProps {
  totalProficient: number
  totalNodes: number
  goalMastered?: number
  goalTotal?: number
  goalProgressPct?: number
  activeGoalTitle?: string | null
  avgRetention: number | null
  needsReview: number
  sharedMappings: number
  onOpenGoalSwitch?: () => void
}

/** Vibrant Emerald KPI Strip: crisp white elevated cards with flush curved corner-arc icons. */
export function HubBentoKpiStrip({
  totalProficient,
  totalNodes,
  goalMastered,
  goalTotal,
  goalProgressPct,
  activeGoalTitle,
  avgRetention,
  needsReview,
  onOpenGoalSwitch,
}: HubBentoKpiStripProps) {
  const hasGoal = typeof goalTotal === 'number' && goalTotal > 0
  const masteryPct = hasGoal
    ? Math.max(0, Math.min(100, Math.round(goalProgressPct ?? 0)))
    : totalNodes > 0
      ? Math.round((totalProficient / totalNodes) * 100)
      : 0

  const hasRetention = avgRetention !== null && avgRetention !== undefined
  const retentionPct = hasRetention ? Math.round(avgRetention * 100) : null

  return (
    <div className="flex-1 flex flex-col gap-4" data-testid="hub-bento-kpi-strip">
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="font-headline text-2xl sm:text-[28px] font-semibold tracking-tight text-on-surface leading-tight">
            Trung tâm Học tập
          </h1>

          {onOpenGoalSwitch && (
            <button
              type="button"
              data-testid="change-active-goal-btn"
              onClick={onOpenGoalSwitch}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-surface-bright hover:bg-surface-container-low border border-surface-container-high hover:border-brand text-xs font-semibold text-on-surface shadow-2xs cursor-pointer transition-colors max-w-full text-left"
            >
              <Target className="w-3.5 h-3.5 text-brand shrink-0" weight="regular" aria-hidden="true" />
              <span>{activeGoalTitle ?? 'Chọn mục tiêu'}</span>
            </button>
          )}
        </div>
        <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
          Theo dõi độ vững khái niệm, lịch ôn tập Ebbinghaus và chọn chuyên ngành tập trung.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1">
        {/* Card 1: Crisp White Mastery KPI with Flush Curved Corner-Arc Icon */}
        <article className="relative overflow-hidden pl-bento-card rounded-2xl border p-5 flex flex-col justify-between gap-3.5">
          <span
            data-testid="kpi-corner-arc-mastery"
            aria-hidden="true"
            className="absolute top-0 left-0 w-14 h-12 rounded-br-[28px] bg-brand text-on-brand flex items-center justify-center pr-1 pb-0.5"
          >
            <CheckCircle className="w-5 h-5" weight="regular" />
          </span>

          <div className="flex items-center justify-between gap-2 pl-12 min-h-[28px]">
            <span className="text-xs font-semibold text-on-surface-variant whitespace-nowrap">
              {hasGoal ? 'Tiến độ mục tiêu' : 'Độ vững tổng thể'}
            </span>
            <span className="font-mono text-xs font-semibold text-on-surface-variant tabular-nums shrink-0">
              {hasGoal ? `${goalMastered ?? 0}/${goalTotal}` : `${totalProficient}/${totalNodes}`}
            </span>
          </div>

          <p className="font-headline text-4xl font-bold tracking-tight text-on-surface tabular-nums leading-none">
            {masteryPct}
            <span className="text-xl font-medium text-outline ml-0.5">%</span>
          </p>
          <div className="w-full h-1.5 rounded-full bg-surface-container overflow-hidden" aria-hidden="true">
            <div
              className="h-full rounded-full bg-brand transition-[width] duration-300"
              style={{ width: `${Math.max(masteryPct, masteryPct > 0 ? 6 : 0)}%` }}
            />
          </div>
          <p className="text-xs text-outline leading-snug">
            {activeGoalTitle ? activeGoalTitle : 'Hoàn thành Depth >= 75% và Lab để đạt vững.'}
          </p>
        </article>

        {/* Card 2: Crisp White Memory Retention KPI with Flush Curved Corner-Arc Icon */}
        <article className="relative overflow-hidden pl-bento-card rounded-2xl border p-5 flex flex-col justify-between gap-3.5">
          <span
            data-testid="kpi-corner-arc-retention"
            aria-hidden="true"
            className={`absolute top-0 left-0 w-14 h-12 rounded-br-[28px] flex items-center justify-center pr-1 pb-0.5 ${
              needsReview > 0 ? 'bg-tertiary text-on-tertiary' : 'bg-info-ink text-on-brand'
            }`}
          >
            <Brain className="w-5 h-5" weight="regular" />
          </span>

          <div className="flex items-center justify-between gap-2 pl-12 min-h-[28px]">
            <span className="text-xs font-semibold text-on-surface-variant whitespace-nowrap">
              Độ bền trí nhớ
            </span>
            <span className="font-mono text-xs font-medium text-on-surface-variant shrink-0">
              Ebbinghaus
            </span>
          </div>

          <p
            className={`font-headline text-4xl font-bold tracking-tight tabular-nums leading-none ${
              needsReview > 0 ? 'text-tertiary' : 'text-on-surface'
            }`}
          >
            {retentionPct !== null ? (
              <>
                {retentionPct}
                <span className="text-xl font-medium text-outline ml-0.5">%</span>
              </>
            ) : (
              <span className="text-2xl font-semibold">Chưa có</span>
            )}
          </p>
          <div className="w-full h-1.5 rounded-full bg-surface-container overflow-hidden" aria-hidden="true">
            <div
              className={`h-full rounded-full transition-[width] duration-300 ${
                needsReview > 0 ? 'bg-tertiary' : 'bg-info-ink'
              }`}
              style={{ width: retentionPct !== null ? `${Math.max(retentionPct, 6)}%` : '0%' }}
            />
          </div>
          <p className="text-xs text-outline leading-snug">
            {!hasRetention
              ? 'Làm kiểm tra 5 tầng để kích hoạt đo trí nhớ.'
              : needsReview > 0
                ? `${needsReview} chủ đề dưới ngưỡng nhớ ổn định.`
                : 'Toàn bộ chủ đề đã học đang duy trì tốt.'}
          </p>
        </article>
      </div>
    </div>
  )
}
