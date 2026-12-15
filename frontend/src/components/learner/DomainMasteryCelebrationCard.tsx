import { ArrowRight, CalendarClock, CheckCircle2, Compass, Sparkles } from 'lucide-react'
import type { V2RecommendedAction } from '../../types'
import { getDomainDisplayName } from '../../utils/learningUiFormatters'

interface DomainMasteryCelebrationCardProps {
  domainTitle?: string
  totalNodes?: number
  masteredCount?: number
  avgRetentionPct?: number | null
  seNextAction?: V2RecommendedAction | null
  onNavigateSeNext?: (action: V2RecommendedAction) => void
  onSelectNextGoalDomain?: (domainSlug: string) => void
  onChooseNextGoal?: () => void
  onOpenHub?: () => void
  onFreePractice?: () => void
}

export function DomainMasteryCelebrationCard({
  domainTitle,
  totalNodes,
  masteredCount,
  avgRetentionPct,
  seNextAction = null,
  onNavigateSeNext,
  onChooseNextGoal,
  onOpenHub,
  onFreePractice,
}: DomainMasteryCelebrationCardProps) {
  const resolvedTitle = getDomainDisplayName(domainTitle)
  const countLabel =
    totalNodes && totalNodes > 0
      ? `${masteredCount ?? totalNodes}/${totalNodes} chủ đề đạt chuẩn`
      : 'Toàn bộ chủ đề mục tiêu đã đạt chuẩn'

  return (
    <section
      data-testid="domain-mastery-celebration"
      aria-label="Hoàn thành mục tiêu 100% Mastery"
      className="rounded-2xl border border-primary/35 bg-primary-container/65 p-5 sm:p-6 text-on-surface overflow-hidden"
    >
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div className="space-y-2 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-primary">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-surface-bright border border-primary/30">
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>100% Mastery · Hoàn thành mục tiêu</span>
            </span>
            <span className="font-mono text-on-primary-container tabular-nums">{countLabel}</span>
            {typeof avgRetentionPct === 'number' && (
              <span className="inline-flex items-center gap-1 font-mono text-on-primary-container tabular-nums">
                · <CalendarClock className="w-3.5 h-3.5" aria-hidden="true" /> Độ bền nhớ TB{' '}
                {Math.round(avgRetentionPct)}%
              </span>
            )}
          </div>

          <h2 className="font-headline font-semibold text-lg sm:text-xl text-on-surface leading-snug break-words">
            Chúc mừng! Bạn đã làm chủ toàn bộ {resolvedTitle}
          </h2>
          <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed max-w-3xl">
            Hệ thống đã chuyển lộ trình sang chế độ <strong>Duy trì trí nhớ Ebbinghaus</strong> — tự
            động nhắc ôn khi độ bền nhớ giảm dưới 60%. Mở Plumi hoặc chọn mục tiêu tiếp theo để tiếp
            tục mở rộng năng lực.
          </p>
        </div>

        <div className="flex flex-col items-stretch gap-2 shrink-0 w-full lg:w-64 min-w-0">
          {seNextAction && onNavigateSeNext && (
            <button
              type="button"
              data-testid="celebration-se-next-btn"
              onClick={() => onNavigateSeNext(seNextAction)}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-primary hover:bg-primary-dim text-on-primary text-xs font-semibold cursor-pointer transition-colors"
            >
              <span>Tiếp tục nhánh SE tiếp theo</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </button>
          )}
          {(onChooseNextGoal || onOpenHub) && (
            <button
              type="button"
              data-testid="celebration-next-goal-btn"
              onClick={onChooseNextGoal ?? onOpenHub}
              className={`w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                seNextAction && onNavigateSeNext
                  ? 'border border-outline-variant bg-surface-bright hover:border-brand text-on-surface'
                  : 'bg-primary hover:bg-primary-dim text-on-primary'
              }`}
            >
              <Compass className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Chọn mục tiêu tiếp theo</span>
            </button>
          )}
          {onFreePractice && (
            <button
              type="button"
              data-testid="celebration-free-practice-btn"
              onClick={onFreePractice}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-outline-variant bg-surface-bright hover:border-brand text-on-surface text-xs font-medium cursor-pointer transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
              <span>Ôn tập &amp; tự luyện bên dưới</span>
            </button>
          )}
        </div>
      </div>
    </section>
  )
}
