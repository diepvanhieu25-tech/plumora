import { ArrowRight } from '@phosphor-icons/react/dist/csr/ArrowRight'
import { CalendarCheck } from '@phosphor-icons/react/dist/csr/CalendarCheck'
import { CheckCircle } from '@phosphor-icons/react/dist/csr/CheckCircle'
import { Compass } from '@phosphor-icons/react/dist/csr/Compass'
import type { V2RecommendedAction } from '../../types'
import { getDomainDisplayName } from '../../utils/learningUiFormatters'
import { getLearnVisualAsset } from '../../utils/learnVisualAssets'
import { PlumoraMascot } from '../ui/PlumoraMascot'
import { SlideActionButton } from '../ui/SlideActionButton'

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

/**
 * Tier-3 Domain / Goal 100% Mastery Celebration Card.
 * Structured 3-stat milestone strip + at most 2 concise CTAs (fits Hub col-5 & full-width Roadmap).
 */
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
  const completedCount = totalNodes && totalNodes > 0 ? masteredCount ?? totalNodes : null
  const masteryBadgeUrl = getLearnVisualAsset('learn-mastery-badge')
  const hasPrimarySeNext = Boolean(seNextAction && onNavigateSeNext)
  const hasNextGoal = Boolean(onChooseNextGoal || onOpenHub)

  return (
    <section
      data-testid="domain-mastery-celebration"
      aria-label="Hoàn thành mục tiêu 100% Mastery"
      className="pl-bento-spotlight relative p-5 sm:p-6 text-on-brand overflow-hidden h-full flex flex-col justify-between gap-5"
    >
      {/* Top Row: Eyebrow + Mastery Badge */}
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-2 min-w-0 flex-1">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-on-brand/12 border border-on-brand/20 text-[11px] font-semibold text-on-brand">
            <span className="w-1.5 h-1.5 rounded-full bg-gold-accent shrink-0" aria-hidden="true" />
            <span>100% Hoàn thành mục tiêu</span>
          </span>

          <h2 className="font-headline font-semibold text-lg sm:text-xl text-on-brand leading-snug break-words">
            Đã làm chủ toàn bộ {resolvedTitle}
          </h2>
          <p className="text-xs text-on-brand-muted leading-relaxed">
            Lộ trình chuyển sang chế độ Duy trì trí nhớ Ebbinghaus — tự động nhắc ôn khi độ nhớ giảm dưới 60%.
          </p>
        </div>

        <div className="shrink-0">
          <div className="w-20 h-20 rounded-full bg-surface-bright p-1.5 shadow-lg flex items-center justify-center overflow-hidden">
            {masteryBadgeUrl ? (
              <img
                src={masteryBadgeUrl}
                alt=""
                decoding="async"
                className="w-full h-full object-contain mix-blend-multiply"
              />
            ) : (
              <PlumoraMascot mood="celebrating" size="md" tone="light" className="!w-16 !h-16" />
            )}
          </div>
        </div>
      </div>

      {/* Structured 3-Stat Milestone Strip */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-xl bg-on-brand/10 border border-on-brand/15 px-3 py-2.5 space-y-0.5">
          <span className="text-[10px] text-on-brand-muted block">Chủ đề</span>
          <span className="font-mono text-sm font-bold text-on-brand tabular-nums inline-flex items-center gap-1">
            <CheckCircle className="w-3.5 h-3.5 text-gold-accent shrink-0" weight="regular" aria-hidden="true" />
            {completedCount !== null && totalNodes ? `${completedCount}/${totalNodes}` : '100%'}
          </span>
        </div>

        <div className="rounded-xl bg-on-brand/10 border border-on-brand/15 px-3 py-2.5 space-y-0.5">
          <span className="text-[10px] text-on-brand-muted block">Trí nhớ</span>
          <span className="font-mono text-sm font-bold text-on-brand tabular-nums inline-flex items-center gap-1">
            <CalendarCheck className="w-3.5 h-3.5 text-gold-accent shrink-0" weight="regular" aria-hidden="true" />
            {typeof avgRetentionPct === 'number' ? `${Math.round(avgRetentionPct)}%` : 'Ổn định'}
          </span>
        </div>

        <div className="rounded-xl bg-on-brand/10 border border-on-brand/15 px-3 py-2.5 space-y-0.5">
          <span className="text-[10px] text-on-brand-muted block">Chế độ</span>
          <span className="text-xs font-semibold text-on-brand block leading-tight pt-0.5">
            Duy trì
          </span>
        </div>
      </div>

      {/* At Most 2 Concise Actions */}
      <div className="flex flex-wrap items-center gap-2.5 pt-1 border-t border-on-brand/15">
        {hasPrimarySeNext && seNextAction && onNavigateSeNext ? (
          <SlideActionButton
            variant="lime"
            testId="celebration-se-next-btn"
            onClick={() => onNavigateSeNext(seNextAction)}
            trailingIcon={<ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />}
            className="px-4 py-2.5 text-xs flex-1 sm:flex-none"
          >
            Tiếp tục nhánh SE kế tiếp
          </SlideActionButton>
        ) : hasNextGoal ? (
          <SlideActionButton
            variant="lime"
            testId="celebration-next-goal-btn"
            onClick={onChooseNextGoal ?? onOpenHub}
            leadingIcon={<Compass className="w-4 h-4 shrink-0" weight="regular" aria-hidden="true" />}
            className="px-4 py-2.5 text-xs flex-1 sm:flex-none"
          >
            Chọn mục tiêu tiếp theo
          </SlideActionButton>
        ) : null}

        {onFreePractice ? (
          <button
            type="button"
            data-testid="celebration-free-practice-btn"
            onClick={onFreePractice}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full border border-on-brand/25 bg-on-brand/10 hover:bg-on-brand/18 text-on-brand text-xs font-medium cursor-pointer transition-colors"
          >
            <span>Ôn tập &amp; tự luyện</span>
          </button>
        ) : hasPrimarySeNext && hasNextGoal ? (
          <button
            type="button"
            data-testid="celebration-next-goal-btn"
            onClick={onChooseNextGoal ?? onOpenHub}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full border border-on-brand/25 bg-on-brand/10 hover:bg-on-brand/18 text-on-brand text-xs font-medium cursor-pointer transition-colors"
          >
            <Compass className="w-3.5 h-3.5 shrink-0" weight="regular" aria-hidden="true" />
            <span>Chọn mục tiêu khác</span>
          </button>
        ) : null}
      </div>
    </section>
  )
}
