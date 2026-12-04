import { ArrowRight, BookOpen, Check, Compass } from 'lucide-react'
import type { DomainRoadmapNode, V2RecommendationResponse } from '../../types'
import { formatNextReviewCountdown } from '../../utils/learningUiFormatters'

const MODE_META: Record<string, { title: string; ctaLabel: string }> = {
  Learn_New: {
    title: 'Đọc Bài giảng Lý thuyết',
    ctaLabel: 'Học Bài giảng Ngay',
  },
  Deep_Probe: {
    title: 'Kiểm tra Đào sâu 5 Tầng',
    ctaLabel: 'Vào Kiểm tra 5 Tầng',
  },
  Code_Practice: {
    title: 'Thực hành Engineering Lab',
    ctaLabel: 'Mở Phòng Code Lab',
  },
  Spaced_Review: {
    title: 'Ôn tập Củng cố Trí nhớ',
    ctaLabel: 'Ôn tập Nhanh Ngay',
  },
}

export interface RoadmapRecommendationBannerProps {
  domainSlug: string
  rec: V2RecommendationResponse
  recommendedNode: DomainRoadmapNode | null
  onCtaRecommended: () => void
  onOpenPlaybook: (domainSlug: string, node: DomainRoadmapNode) => void
}

export function RoadmapRecommendationBanner({
  domainSlug,
  rec,
  recommendedNode,
  onCtaRecommended,
  onOpenPlaybook,
}: RoadmapRecommendationBannerProps) {
  if (!rec.recommended_action) return null
  const recMode = rec.recommended_action.learning_mode ?? 'Learn_New'
  const recModeMeta = MODE_META[recMode] ?? MODE_META.Learn_New

  return (
    <div
      role="region"
      aria-live="polite"
      aria-label="Gợi ý bước học tiếp theo"
      className="rounded-xl p-4 sm:p-5 bg-surface-bright border border-secondary-fixed space-y-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
      data-testid="gnn-ppo-banner"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-secondary">
              <Compass className="w-3.5 h-3.5 text-secondary" aria-hidden="true" />
              <span>Bước tiếp theo AI Gợi ý</span>
            </span>
            <span className="px-2.5 py-0.5 rounded-md bg-secondary-container text-on-secondary-container font-semibold">
              {recModeMeta.title}
            </span>
            <span className="px-2.5 py-0.5 rounded-md bg-primary-container text-on-primary-container font-mono font-semibold">
              Tầng {rec.recommended_action.tier}
            </span>
            {recommendedNode && recommendedNode.depth_level_norm >= 0.5 && (
              <span className="text-on-surface-variant">
                {formatNextReviewCountdown(
                  recommendedNode.next_review_due_at,
                  recommendedNode.needs_review,
                )}
              </span>
            )}
          </div>

          <h2 className="font-headline font-bold text-lg sm:text-xl text-on-surface leading-snug">
            {rec.recommended_action.title}
          </h2>

          <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed max-w-3xl">
            {rec.recommended_action.reason_vi}
          </p>

          {rec.decision_factors && rec.decision_factors.length > 0 && (
            <ul className="flex flex-wrap gap-x-4 gap-y-1 pt-0.5" data-testid="rl-decision-factors">
              {rec.decision_factors.map((factor, fIdx) => (
                <li
                  key={fIdx}
                  className="text-xs text-on-surface-variant inline-flex items-center gap-1"
                >
                  <Check className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
                  <span>{factor}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex flex-wrap lg:flex-col items-stretch gap-2 shrink-0 lg:w-56">
          <button
            type="button"
            onClick={onCtaRecommended}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg pl-btn-tactile font-semibold text-xs sm:text-sm cursor-pointer"
          >
            <span>{recModeMeta.ctaLabel}</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>

          {recommendedNode && recMode !== 'Learn_New' && (
            <button
              type="button"
              onClick={() => onOpenPlaybook(domainSlug, recommendedNode)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg pl-btn-tactile-ghost font-medium text-xs cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Xem lại Bài giảng</span>
            </button>
          )}
        </div>
      </div>

      {rec.planned_next_steps && rec.planned_next_steps.length > 1 && (
        <div
          className="pt-3 border-t border-outline-variant grid grid-cols-1 md:grid-cols-3 gap-2"
          data-testid="rl-planned-path"
        >
          {rec.planned_next_steps.map((step) => (
            <div
              key={`${step.step_order}-${step.concept_slug}`}
              className={`px-3 py-2 rounded-lg border text-xs flex items-center justify-between gap-2 ${
                step.step_order === 1
                  ? 'bg-ai-sunlit-bg/50 border-ai-sunlit-border/40'
                  : 'bg-background border-outline-variant/80'
              }`}
            >
              <div className="flex items-center gap-1.5 min-w-0 flex-1">
                <span className="font-mono font-semibold text-primary shrink-0">
                  #{step.step_order}
                </span>
                <span className="font-medium text-on-surface truncate block" title={step.title}>
                  {step.title}
                </span>
              </div>
              <span className="text-[11px] font-mono text-outline shrink-0 tabular-nums">
                ~{step.estimated_minutes}p
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
