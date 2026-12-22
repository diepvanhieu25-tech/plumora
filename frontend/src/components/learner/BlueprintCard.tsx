import type { ReactNode } from 'react'
import { CheckCircle } from '@phosphor-icons/react/dist/csr/CheckCircle'
import type { SeGoalBlueprint } from '../../types'
import {
  formatBlueprintScopeSummary,
  getClusterDisplayName,
} from '../../utils/learningUiFormatters'
import { DomainClusterArt } from './DomainClusterArt'

interface BlueprintCardProps {
  blueprint: SeGoalBlueprint
  selected?: boolean
  isCurrent?: boolean
  fitScorePct?: number | null
  subgraphSize?: number
  estimatedWeeks?: number
  rankIndex?: number
  reasons?: string[]
  guardrailNote?: string | null
  variant?: 'compact' | 'detailed'
  onSelect?: () => void
  actionsSlot?: ReactNode
  testId?: string
}

export function BlueprintCard({
  blueprint,
  selected = false,
  isCurrent = false,
  fitScorePct = null,
  subgraphSize,
  estimatedWeeks,
  rankIndex,
  reasons,
  guardrailNote = null,
  variant = 'compact',
  onSelect,
  actionsSlot,
  testId,
}: BlueprintCardProps) {
  const isSeAdaptive =
    blueprint.path_mode === 'se_adaptive' || blueprint.slug === 'fresher-se-core'
  const clusterBadge = isSeAdaptive
    ? 'SE Toàn diện · 5 cụm'
    : getClusterDisplayName(blueprint.primary_domain_slug)
  const scopeText = formatBlueprintScopeSummary({
    slug: blueprint.slug,
    path_mode: blueprint.path_mode,
    goal_nodes: blueprint.goal_nodes,
    subgraph_size: subgraphSize,
  })

  if (variant === 'detailed') {
    return (
      <article
        data-testid={testId ?? `blueprint-card-${blueprint.slug}`}
        className={`rounded-3xl p-5 border space-y-3 transition-colors ${
          rankIndex === 0 || selected
            ? 'bg-surface-bright border-2 border-ai-accent shadow-xs'
            : 'pl-bento-card'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              {rankIndex !== undefined && fitScorePct !== null && (
                <span className="px-2.5 py-0.5 pl-ai-pill text-[11px] font-semibold">
                  #{rankIndex + 1} · Phù hợp {Math.round(fitScorePct)}%
                </span>
              )}
              <span className="px-2.5 py-0.5 rounded-full bg-surface-container-low border border-outline-variant text-[11px] font-medium text-on-surface-variant">
                {clusterBadge}
              </span>
              <span className="text-xs font-mono text-on-surface-variant">
                {scopeText}
                {estimatedWeeks ? ` · ~${estimatedWeeks} tuần` : ''}
              </span>
            </div>
            <h3 className="text-base font-headline font-semibold text-on-surface">
              {blueprint.title}
            </h3>
            <p className="text-xs text-on-surface-variant leading-relaxed">
              {blueprint.description}
            </p>
          </div>
        </div>

        {reasons && reasons.length > 0 && (
          <ul className="space-y-1 text-xs text-on-surface">
            {reasons.map((r, rIdx) => (
              <li key={rIdx} className="flex items-start gap-1.5">
                <CheckCircle className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" weight="fill" aria-hidden="true" />
                <span>{r}</span>
              </li>
            ))}
          </ul>
        )}

        {guardrailNote && (
          <div className="p-2.5 rounded-xl bg-ai-sunlit-bg border border-ai-sunlit-border/40 text-xs text-ai-sunlit-text">
            {guardrailNote}
          </div>
        )}

        {actionsSlot && (
          <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-surface-container">
            {actionsSlot}
          </div>
        )}
      </article>
    )
  }

  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      data-testid={testId ?? `goal-blueprint-${blueprint.slug}`}
      className={`rounded-2xl p-3.5 text-left transition-[border-color,background-color,box-shadow,transform] duration-150 cursor-pointer flex flex-col justify-between gap-2 ${
        selected
          ? 'border-2 border-brand bg-surface-bright shadow-sm'
          : 'border border-outline-variant bg-surface-bright hover:border-brand/50 hover:bg-surface-container-low/40'
      }`}
    >
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <DomainClusterArt
              slug={isSeAdaptive ? 'unsure_core' : blueprint.primary_domain_slug}
              variant="pad"
              size="sm"
            />
            <span className="text-[11px] font-semibold text-brand leading-tight">
              {clusterBadge}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {fitScorePct !== null && (
              <span className="rounded-full bg-ai-container border border-ai-border px-2 py-0.5 text-[10px] font-semibold text-on-ai-container whitespace-nowrap">
                Phù hợp {Math.round(fitScorePct)}%
              </span>
            )}
            {isCurrent && (
              <span className="rounded-full bg-surface-container-low border border-outline-variant px-2 py-0.5 text-[10px] font-semibold text-on-surface-variant whitespace-nowrap">
                Đang chọn
              </span>
            )}
            {selected && (
              <CheckCircle
                className="w-5 h-5 text-brand shrink-0"
                weight="fill"
                aria-hidden="true"
              />
            )}
          </div>
        </div>

        <div className="space-y-1">
          <p className="text-[13px] font-headline font-semibold text-on-surface leading-snug">
            {blueprint.title}
          </p>
          <p className="text-[11px] text-on-surface-variant leading-relaxed">
            {blueprint.description}
          </p>
        </div>
      </div>

      <p className="text-[10.5px] font-medium text-outline pt-1.5 border-t border-outline-variant/45 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
        <span>{scopeText}</span>
        <span className="text-right">{blueprint.target_role}</span>
      </p>
    </button>
  )
}
