import { ArrowRight, BookOpen, Check, Compass, Lightbulb } from 'lucide-react'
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
    ctaLabel: 'Mở Engineering Lab',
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
      aria-label="Gợi ý bước học tiếp theo từ AI"
      className="pl-ai-spotlight rounded-2xl p-5 sm:p-6 space-y-4 text-[#f5f8f6]"
      data-testid="gnn-ppo-banner"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-2.5 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
            <span className="inline-flex items-center gap-1.5 text-[#86efac] font-semibold">
              <span className="w-2 h-2 rounded-full bg-[#4ade80] shrink-0" aria-hidden="true" />
              <Compass className="w-3.5 h-3.5 text-[#4ade80]" aria-hidden="true" />
              <span>Đề xuất AI tiếp theo</span>
            </span>
            <span className="text-[#a8bdb2] font-mono">
              · {recModeMeta.title} · Tầng {rec.recommended_action.tier}
            </span>
            {recommendedNode && recommendedNode.depth_level_norm >= 0.5 && (
              <span className="text-[#cbdbd3] font-mono">
                ·{' '}
                {formatNextReviewCountdown(
                  recommendedNode.next_review_due_at,
                  recommendedNode.needs_review,
                )}
              </span>
            )}
          </div>

          <h2 className="font-headline font-semibold text-xl sm:text-2xl text-[#f8faf9] tracking-tight leading-snug">
            {rec.recommended_action.title}
          </h2>

          <div className="space-y-2.5 max-w-3xl">
            <p className="text-sm text-[#c6d6ce] leading-relaxed flex items-start gap-2">
              <Lightbulb className="w-4 h-4 text-[#86efac] shrink-0 mt-0.5" aria-hidden="true" />
              <span>{rec.recommended_action.reason_vi}</span>
            </p>
            {rec.decision_factors && rec.decision_factors.length > 0 && (
              <div className="flex flex-wrap gap-2" data-testid="rl-decision-factors">
                {rec.decision_factors.map((factor, fIdx) => (
                  <span
                    key={fIdx}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/[0.07] text-[#d7e6de] text-xs font-medium border border-white/12"
                  >
                    <Check className="w-3.5 h-3.5 text-[#4ade80] shrink-0" aria-hidden="true" />
                    <span>{factor}</span>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap lg:flex-col items-stretch gap-2 shrink-0 lg:w-56">
          <button
            type="button"
            onClick={onCtaRecommended}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#34d399] hover:bg-[#22c55e] text-[#072115] font-semibold text-sm transition-colors cursor-pointer"
          >
            <span>{recModeMeta.ctaLabel}</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>

          {recommendedNode && recMode !== 'Learn_New' && (
            <button
              type="button"
              onClick={() => onOpenPlaybook(domainSlug, recommendedNode)}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/8 hover:bg-white/14 border border-white/15 text-[#eef4f1] font-medium text-xs transition-colors cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Xem lại Bài giảng</span>
            </button>
          )}
        </div>
      </div>

      {rec.planned_next_steps && rec.planned_next_steps.length > 1 && (
        <div
          className="pt-3.5 border-t border-white/10 grid grid-cols-1 md:grid-cols-3 gap-2.5"
          data-testid="rl-planned-path"
        >
          {rec.planned_next_steps.map((step) => (
            <div
              key={`${step.step_order}-${step.concept_slug}`}
              className={`px-3.5 py-2.5 rounded-lg border text-xs flex items-center justify-between gap-2 ${
                step.step_order === 1
                  ? 'bg-white/[0.09] border-white/18 border-l-[3px] border-l-[#4ade80] font-semibold text-white'
                  : 'bg-white/[0.04] border-white/10 text-[#d0dfd7]'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <span
                  className={`w-5 h-5 rounded-md font-mono text-[11px] font-semibold flex items-center justify-center shrink-0 tabular-nums ${
                    step.step_order === 1
                      ? 'bg-[#34d399] text-[#072115]'
                      : 'bg-white/10 text-[#b7c9c0]'
                  }`}
                >
                  {step.step_order}
                </span>
                <span className="truncate block" title={step.title}>
                  {step.title}
                </span>
              </div>
              <span className="text-[11px] font-mono text-[#9ab0a5] shrink-0 tabular-nums">
                ~{step.estimated_minutes}p
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
