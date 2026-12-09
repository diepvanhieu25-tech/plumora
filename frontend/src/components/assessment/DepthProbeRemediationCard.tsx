import { AlertTriangle, BookOpen, Compass, RotateCcw, Sparkles } from 'lucide-react'
import type { RemediationPlanOut } from '../../types'

interface DepthProbeRemediationCardProps {
  plan: RemediationPlanOut
  onOpenConceptPlaybook?: (slug: string) => void
  onRetryCeiling?: () => void
  onBackToRoadmap: () => void
}

export function DepthProbeRemediationCard({
  plan,
  onOpenConceptPlaybook,
  onRetryCeiling,
  onBackToRoadmap,
}: DepthProbeRemediationCardProps) {
  return (
    <div
      data-testid="depth-probe-remediation-card"
      className="rounded-xl border border-ai-sunlit-border/60 bg-ai-sunlit-bg/55 p-4 sm:p-5 space-y-4 text-xs"
    >
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="w-5 h-5 text-tertiary shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-1">
          <h3 className="text-sm font-bold text-on-surface">
            Gợi ý Ôn tập Trọng tâm trước khi thử lại Tầng {plan.failed_tier}
          </h3>
          <p className="text-on-surface-variant leading-relaxed">{plan.reason_vi}</p>
        </div>
      </div>

      {plan.weak_criteria.length > 0 && (
        <div className="rounded-lg border border-outline-variant bg-surface-bright p-3.5 space-y-2">
          <div className="font-semibold text-on-surface flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-tertiary" aria-hidden="true" />
            <span>Các tiêu chí Rubric cần bổ sung:</span>
          </div>
          <ul className="space-y-1.5">
            {plan.weak_criteria.map((c) => (
              <li
                key={c.name}
                className="flex flex-col gap-0.5 border-l-2 border-l-tertiary pl-2.5 py-0.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-on-surface">{c.name}</span>
                  <span className="font-mono text-[11px] text-tertiary">
                    {Math.round(c.score * 100)}%
                  </span>
                </div>
                {c.socratic_hint && (
                  <p className="text-[11px] text-on-surface-variant">{c.socratic_hint}</p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {plan.recommended_playbook_sections.length > 0 && (
        <div className="rounded-lg border border-outline-variant bg-surface-bright p-3.5 space-y-1.5">
          <div className="font-semibold text-on-surface flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
            <span>Mục cần đọc lại trong Playbook:</span>
          </div>
          <ul className="list-disc list-inside space-y-1 text-on-surface-variant">
            {plan.recommended_playbook_sections.map((sec) => (
              <li key={sec}>{sec}</li>
            ))}
          </ul>
        </div>
      )}

      {plan.weak_prerequisites.length > 0 && (
        <div className="rounded-lg border border-outline-variant bg-surface-bright p-3.5 space-y-2">
          <div className="font-semibold text-on-surface flex items-center gap-1.5">
            <Compass className="w-3.5 h-3.5 text-secondary" aria-hidden="true" />
            <span>Kiến thức tiên quyết liên quan cần củng cố:</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {plan.weak_prerequisites.map((wp) => (
              <button
                key={wp.concept_slug}
                type="button"
                onClick={() =>
                  onOpenConceptPlaybook
                    ? onOpenConceptPlaybook(wp.concept_slug)
                    : onBackToRoadmap()
                }
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-secondary-container text-secondary font-semibold hover:opacity-90 cursor-pointer"
              >
                <span>{wp.title}</span>
                <span className="font-mono text-[10px]">
                  ({Math.round(wp.depth_level_norm * 100)}%)
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2.5 pt-1">
        {onOpenConceptPlaybook && (
          <button
            type="button"
            data-testid="remediation-open-playbook-btn"
            onClick={() => onOpenConceptPlaybook(plan.primary_cta.href.split('/').slice(-2, -1)[0] || '')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary hover:bg-primary-dim text-on-primary font-semibold text-xs cursor-pointer transition-colors"
          >
            <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{plan.primary_cta.label}</span>
          </button>
        )}
        {onRetryCeiling && (
          <button
            type="button"
            data-testid="remediation-retry-tier-btn"
            onClick={onRetryCeiling}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-surface-bright border border-outline-variant text-on-surface hover:border-brand font-semibold text-xs cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{plan.secondary_cta.label}</span>
          </button>
        )}
      </div>
    </div>
  )
}
