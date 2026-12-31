import { ArrowRight, Compass, Target } from 'lucide-react'
import type { FitAdvisorResponse } from '../../types'
import { PlumoraMascot } from '../ui/PlumoraMascot'

interface SePhase1TransitionCardProps {
  advisor?: FitAdvisorResponse | null
  onSelectGoal?: (domainSlug: string) => void
  onSelectFocusCluster?: (domainSlug: string) => void
  onInspectCluster: (domainSlug: string) => void
  onDismiss: () => void
}

/**
 * Celebrates completing Phase 1 (6/6 Core Spine) on SE Adaptive roadmap and guides learners
 * to prioritize a Phase 2 branch while staying inside the 33-topic SE Toàn diện track.
 */
export function SePhase1TransitionCard({
  advisor,
  onSelectGoal,
  onSelectFocusCluster,
  onInspectCluster,
  onDismiss,
}: SePhase1TransitionCardProps) {
  const topTracks = (advisor?.blueprints ?? [])
    .filter((b) => !b.is_completed && b.path_mode !== 'se_adaptive')
    .sort((a, b) => Number(b.is_recommended_next) - Number(a.is_recommended_next) || b.fit_score_pct - a.fit_score_pct)
    .slice(0, 3)

  return (
    <section
      data-testid="se-phase1-transition-card"
      aria-label="Hoàn thành Pha 1 và chọn hướng chuyên sâu Pha 2"
      className="rounded-3xl border border-brand/30 bg-surface-bright overflow-hidden shadow-xs"
    >
      <div className="pl-bento-spotlight p-5 sm:p-6 text-on-brand flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <span className="w-14 h-14 rounded-2xl bg-surface-bright flex items-center justify-center p-1 shrink-0 shadow-sm">
            <PlumoraMascot mood="celebrating" size="md" tone="light" className="!w-12 !h-12" />
          </span>
          <div className="min-w-0 space-y-1">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-on-brand/15 text-[11px] font-semibold">
              <span className="w-1.5 h-1.5 rounded-full bg-gold-accent shrink-0" aria-hidden="true" />
              <span>Hoàn thành Pha 1 (6/6 Core Spine) · Mở khóa Pha 2</span>
            </span>
            <h2 className="font-headline font-semibold text-lg sm:text-xl leading-snug">
              Bạn đã vững toàn bộ 6 nền tảng cốt lõi!
            </h2>
            <p className="text-xs text-on-brand-muted leading-relaxed">
              Cả 5 nhánh chuyên sâu đã mở khóa. Chọn 1 nhánh ưu tiên để đào sâu trọn vẹn trước, rồi tiếp tục học các nhánh còn lại cho tới khi hoàn thành cả 33 chủ đề SE Toàn diện.
            </p>
          </div>
        </div>
        <button
          type="button"
          data-testid="se-phase1-continue-ai-btn"
          onClick={onDismiss}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-on-brand/12 hover:bg-on-brand/20 border border-on-brand/25 text-xs font-semibold text-on-brand cursor-pointer transition-colors shrink-0"
        >
          <Compass className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Để AI tiếp tục dẫn đường</span>
        </button>
      </div>

      {topTracks.length > 0 && (
        <div className="p-5 sm:px-6 bg-surface-container-low/60 border-t border-outline-variant space-y-3">
          <p className="text-xs font-semibold text-on-surface">
            Top {topTracks.length} chuyên ngành đề xuất dựa trên năng lực thực tế
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {topTracks.map((bp) => (
              <article
                key={bp.blueprint_slug}
                className={`rounded-2xl border p-4 bg-surface-bright flex flex-col justify-between gap-3 ${
                  bp.is_recommended_next ? 'border-brand/50' : 'border-outline-variant'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
                    <span className="px-2 py-0.5 rounded-full bg-primary-container text-primary font-semibold tabular-nums">
                      Phù hợp {bp.fit_score_pct}%
                    </span>
                    {(bp.total_nodes_count ?? 0) > 0 && (
                      <span className="text-on-surface-variant tabular-nums">
                        Sẵn {bp.inherited_nodes_count ?? 0}/{bp.total_nodes_count} bài
                      </span>
                    )}
                  </div>
                  <h3 className="text-sm font-semibold text-on-surface leading-snug">
                    {bp.title}
                  </h3>
                  <p className="text-xs text-on-surface-variant leading-relaxed">
                    {bp.reason_vi}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {(onSelectFocusCluster || onSelectGoal) && (
                    <button
                      type="button"
                      data-testid={`se-phase1-select-goal-${bp.domain_slug}`}
                      onClick={() =>
                        onSelectFocusCluster
                          ? onSelectFocusCluster(bp.domain_slug)
                          : onSelectGoal?.(bp.domain_slug)
                      }
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full bg-brand hover:bg-brand-deep text-on-brand text-xs font-semibold cursor-pointer transition-colors"
                    >
                      <Target className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{onSelectFocusCluster ? 'Ưu tiên đào sâu nhánh này' : 'Chọn làm mục tiêu'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid={`se-phase1-inspect-${bp.domain_slug}`}
                    onClick={() => onInspectCluster(bp.domain_slug)}
                    className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-full border border-outline-variant bg-surface-container-low hover:border-brand text-xs font-semibold text-on-surface cursor-pointer transition-colors"
                  >
                    <span>Xem nhánh</span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
