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
  const masteryBadgeUrl = getLearnVisualAsset('learn-mastery-badge')

  return (
    <section
      data-testid="domain-mastery-celebration"
      aria-label="Hoàn thành mục tiêu 100% Mastery"
      className="pl-bento-dark-hero relative p-5 sm:p-6 text-on-brand overflow-hidden h-full flex flex-col justify-between gap-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="space-y-2.5 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-accent text-on-accent">
              <CheckCircle className="w-3.5 h-3.5" weight="regular" aria-hidden="true" />
              <span>100% Mastery</span>
            </span>
            <span className="font-mono text-on-brand-muted tabular-nums">{countLabel}</span>
            {typeof avgRetentionPct === 'number' && (
              <span className="inline-flex items-center gap-1 font-mono text-on-brand-muted tabular-nums">
                · <CalendarCheck className="w-3.5 h-3.5 text-accent" weight="regular" aria-hidden="true" />
                {Math.round(avgRetentionPct)}% nhớ
              </span>
            )}
          </div>

          <h2 className="font-headline font-semibold text-lg sm:text-xl text-on-brand leading-snug break-words">
            Chúc mừng! Bạn đã làm chủ toàn bộ {resolvedTitle}
          </h2>
          <p className="text-xs sm:text-sm text-on-brand-muted leading-relaxed max-w-3xl">
            Lộ trình đã chuyển sang chế độ <strong className="text-on-brand">Duy trì trí nhớ Ebbinghaus</strong> — tự động nhắc ôn khi độ bền nhớ giảm dưới 60%.
          </p>
        </div>

        <div className="shrink-0 self-center sm:self-start">
          <div className="w-24 h-24 rounded-full bg-surface-bright p-2 shadow-lg flex items-center justify-center overflow-hidden">
            {masteryBadgeUrl ? (
              <img src={masteryBadgeUrl} alt="" decoding="async" className="w-full h-full object-contain mix-blend-multiply" />
            ) : (
              <PlumoraMascot mood="celebrating" size="lg" tone="light" className="!w-20 !h-20" />
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        {seNextAction && onNavigateSeNext && (
          <SlideActionButton
            variant="lime"
            testId="celebration-se-next-btn"
            onClick={() => onNavigateSeNext(seNextAction)}
            trailingIcon={<ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />}
            className="px-4 py-2.5 text-xs"
          >
            Tiếp tục nhánh SE tiếp theo
          </SlideActionButton>
        )}
        {(onChooseNextGoal || onOpenHub) &&
          (seNextAction && onNavigateSeNext ? (
            <button
              type="button"
              data-testid="celebration-next-goal-btn"
              onClick={onChooseNextGoal ?? onOpenHub}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full border border-brand-border bg-brand-soft/85 hover:bg-brand-soft text-on-brand text-xs font-semibold cursor-pointer transition-colors"
            >
              <Compass className="w-4 h-4 shrink-0 text-accent" weight="regular" aria-hidden="true" />
              <span>Chọn mục tiêu tiếp theo</span>
            </button>
          ) : (
            <SlideActionButton
              variant="lime"
              testId="celebration-next-goal-btn"
              onClick={onChooseNextGoal ?? onOpenHub}
              leadingIcon={<Compass className="w-4 h-4 shrink-0" weight="regular" aria-hidden="true" />}
              className="px-4 py-2.5 text-xs"
            >
              Chọn mục tiêu tiếp theo
            </SlideActionButton>
          ))}
        {onFreePractice && (
          <button
            type="button"
            data-testid="celebration-free-practice-btn"
            onClick={onFreePractice}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full border border-on-brand/20 bg-on-brand/10 hover:bg-on-brand/18 text-on-brand text-xs font-medium cursor-pointer transition-colors"
          >
            <span>Ôn tập &amp; tự luyện bên dưới</span>
          </button>
        )}
      </div>
    </section>
  )
}
