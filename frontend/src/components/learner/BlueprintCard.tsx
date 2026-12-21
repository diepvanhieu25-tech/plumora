import type { ReactNode } from 'react'
import { CheckCircle2, Target } from 'lucide-react'
import type { SeGoalBlueprint } from '../../types'
import {
  formatBlueprintScopeSummary,
  getClusterDisplayName,
} from '../../utils/learningUiFormatters'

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
        className={`bg-white rounded-xl p-5 border space-y-3 ${
          rankIndex === 0 || selected ? 'border-2 border-primary' : 'border-outline-variant'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              {rankIndex !== undefined && fitScorePct !== null && (
                <span className="px-2.5 py-0.5 rounded-full bg-primary text-on-primary text-[11px] font-bold">
                  #{rankIndex + 1} · Phù hợp {Math.round(fitScorePct)}%
                </span>
              )}
              <span className="px-2 py-0.5 rounded-md bg-surface-container-low border border-outline-variant text-[11px] font-medium text-on-surface-variant">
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
                <CheckCircle2 className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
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
      className={`rounded-xl border p-3.5 text-left transition-colors cursor-pointer flex flex-col justify-between gap-2 ${
        selected
          ? 'border-secondary bg-secondary-container/70 ring-1 ring-secondary/25'
          : 'border-outline-variant bg-surface-bright hover:border-outline'
      }`}
    >
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-secondary inline-flex items-center gap-1">
            <Target className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>{clusterBadge}</span>
          </span>
          <div className="flex items-center gap-1">
            {fitScorePct !== null && (
              <span className="rounded bg-primary-container px-2 py-0.5 text-[10px] font-semibold text-on-primary-container">
                Phù hợp {Math.round(fitScorePct)}%
              </span>
            )}
            {isCurrent && (
              <span className="rounded bg-surface-container-low px-2 py-0.5 text-[10px] font-semibold text-on-surface-variant">
                Đang chọn
              </span>
            )}
          </div>
        </div>
        <p className="text-sm font-semibold text-on-surface leading-snug">{blueprint.title}</p>
        <p className="line-clamp-2 text-xs text-on-surface-variant leading-relaxed">
          {blueprint.description}
        </p>
      </div>
      <p className="text-[11px] font-medium text-outline pt-1 border-t border-outline-variant/40">
        {scopeText} · {blueprint.target_role}
      </p>
    </button>
  )
}
