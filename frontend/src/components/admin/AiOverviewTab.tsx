import { Activity, BarChart3, CheckCircle2, Compass, Target } from 'lucide-react'
import type { AdminRlAnalyticsResponse } from '../../types/admin'
import { getDomainDisplayName } from '../../utils/learningUiFormatters'
import { AnimatedCounter } from '../ui/AnimatedCounter'
import { CounterfactualDualInspector } from './CounterfactualDualInspector'
import { RlModeDonutChart } from './RlModeDonutChart'

interface AiOverviewTabProps {
  analytics: AdminRlAnalyticsResponse | null
  domainFilter: string
  onDomainFilterChange: (domainSlug: string) => void
  onNotify?: (msg: string, tone?: 'success' | 'error' | 'info') => void
}

export function AiOverviewTab({
  analytics,
  domainFilter,
  onDomainFilterChange,
  onNotify,
}: AiOverviewTabProps) {
  const domains = analytics?.available_domains ?? [
    'backend',
    'frontend',
    'devops',
    'data_engineering',
    'testing_qa',
  ]
  const topConcepts = (analytics?.top_concepts ?? []).slice(0, 6)
  const totalRecs = Math.max(1, analytics?.total_recommendations ?? 0)
  const maxConceptCount = Math.max(1, ...topConcepts.map((c) => c.count))

  return (
    <div className="space-y-5" data-testid="bo-ai-overview-panel">
      <div className="flex flex-wrap items-center justify-end gap-3">
        <select
          aria-label="Lọc chuyên ngành"
          value={domainFilter}
          onChange={(e) => onDomainFilterChange(e.target.value)}
          className="px-3.5 py-1.5 rounded-lg bg-surface-bright border border-outline-variant text-xs font-semibold text-on-surface cursor-pointer"
        >
          <option value="">Tất cả chuyên ngành</option>
          {domains.map((d) => (
            <option key={d} value={d}>
              {getDomainDisplayName(d)}
            </option>
          ))}
        </select>
      </div>

      {analytics && (
        <>
          {/* MSU Green Spotlight KPI + 3 Harmonic Brand KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="pl-bo-spotlight p-5 space-y-2.5 bo-card-interactive">
              <div className="flex items-center justify-between text-xs text-on-brand-muted">
                <span className="font-medium">Tổng lượt gợi ý AI</span>
                <span className="w-8 h-8 rounded-lg bg-brand-soft border border-brand-border text-accent flex items-center justify-center shrink-0">
                  <Activity className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                </span>
              </div>
              <div className="text-2xl font-semibold font-mono text-on-brand tabular-nums">
                <AnimatedCounter value={analytics.total_recommendations} />
              </div>
            </div>

            <div className="pl-surface-card p-5 space-y-2.5 bo-card-interactive">
              <div className="flex items-center justify-between text-xs text-on-surface-variant">
                <span className="font-medium">Đúng điều kiện tiên quyết</span>
                <span className="w-8 h-8 rounded-lg bg-primary-container text-primary flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                </span>
              </div>
              <div className="text-2xl font-semibold font-mono text-primary tabular-nums">
                <AnimatedCounter
                  value={(analytics.unmasked_policy_accuracy ?? 1) * 100}
                  decimals={1}
                  suffix="%"
                />
              </div>
            </div>

            <div className="pl-surface-card p-5 space-y-2.5 bo-card-interactive">
              <div className="flex items-center justify-between text-xs text-on-surface-variant">
                <span className="font-medium">Học viên làm theo gợi ý</span>
                <span className="w-8 h-8 rounded-lg bg-surface-container-low text-brand flex items-center justify-center shrink-0">
                  <Compass className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                </span>
              </div>
              <div className="text-2xl font-semibold font-mono text-brand tabular-nums">
                {analytics.follow_through_rate != null ? (
                  <AnimatedCounter
                    value={analytics.follow_through_rate * 100}
                    decimals={1}
                    suffix="%"
                  />
                ) : (
                  '--'
                )}
              </div>
            </div>

            <div className="pl-surface-card p-5 space-y-2.5 bo-card-interactive">
              <div className="flex items-center justify-between text-xs text-on-surface-variant">
                <span className="font-medium">Gợi ý vừa sức (ZPD)</span>
                <span className="w-8 h-8 rounded-lg bg-tertiary-container text-tertiary flex items-center justify-center shrink-0">
                  <Target className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                </span>
              </div>
              {(() => {
                const zpdDist = analytics.zpd_distribution
                const fb = zpdDist?.from_pilot_feedback
                const out = zpdDist?.from_outcomes
                const effectiveRate =
                  zpdDist?.effective_zpd_rate !== undefined
                    ? zpdDist.effective_zpd_rate
                    : fb && (fb.total ?? 0) > 0
                      ? fb.just_right_rate
                      : out && (out.total ?? 0) > 0
                        ? out.zpd_hit_rate
                        : (out?.zpd_hit_rate ?? null)
                const effectiveSource =
                  zpdDist?.effective_source ??
                  (fb && (fb.total ?? 0) > 0
                    ? 'pilot_feedback'
                    : out && (out.total ?? 0) > 0
                      ? 'outcomes'
                      : out?.zpd_hit_rate != null
                        ? 'outcomes'
                        : 'none')
                const subtitle =
                  effectiveSource === 'pilot_feedback' && fb
                    ? `Phản hồi học viên: ${fb.just_right ?? 0}/${fb.total ?? 0} vừa sức`
                    : effectiveSource === 'outcomes' && out && (out.total ?? 0) > 0
                      ? `Theo kết quả học: ${out.just_right ?? 0}/${out.total ?? 0} cụm`
                      : effectiveRate == null
                        ? 'Chưa có đủ lượt đánh giá'
                        : null

                return (
                  <div className="space-y-1">
                    <div
                      data-testid="ai-overview-zpd-value"
                      className="text-2xl font-semibold font-mono text-tertiary tabular-nums"
                    >
                      {effectiveRate != null ? (
                        <AnimatedCounter
                          value={effectiveRate * 100}
                          decimals={1}
                          suffix="%"
                        />
                      ) : (
                        '--'
                      )}
                    </div>
                    {subtitle && (
                      <p className="text-[11px] text-outline">{subtitle}</p>
                    )}
                  </div>
                )
              })()}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 pl-surface-card p-6 space-y-4">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-secondary" aria-hidden="true" />
                <h2 className="text-sm font-semibold">Phân bổ Chế độ học AI Đề xuất</h2>
              </div>
              {analytics.by_mode.length === 0 ? (
                <p className="text-xs text-outline">Chưa có dữ liệu đề xuất nào.</p>
              ) : (
                <RlModeDonutChart items={analytics.by_mode} />
              )}
            </div>

            <div className="lg:col-span-7 pl-surface-card p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Target className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                  <div>
                    <h2 className="text-sm font-bold text-on-surface">
                      Top Chủ đề được AI Ưu tiên Gợi ý
                    </h2>
                    <p className="text-[11px] text-outline">
                      Xếp hạng mật độ đề xuất trên {analytics.total_recommendations} lượt gần nhất
                    </p>
                  </div>
                </div>
              </div>
              {topConcepts.length === 0 ? (
                <p className="text-xs text-outline">Chưa có dữ liệu chủ đề.</p>
              ) : (
                <div className="space-y-2.5">
                  {topConcepts.map((c, idx) => {
                    const share = c.share_pct ?? Math.round((c.count / totalRecs) * 1000) / 10
                    const relWidth = Math.max(8, Math.round((c.count / maxConceptCount) * 100))
                    const rankBadgeClass =
                      idx === 0
                        ? 'bg-on-surface text-surface-bright'
                        : idx === 1
                          ? 'bg-secondary-container text-secondary'
                          : idx === 2
                            ? 'bg-primary-container text-primary'
                            : 'bg-surface-container-low text-outline'
                    return (
                      <div
                        key={c.concept_slug}
                        className="rounded-xl bg-background hover:bg-surface-container-low px-3.5 py-2.5 transition-colors space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-3 text-xs">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`w-6 h-6 rounded-full inline-flex items-center justify-center font-mono text-[10px] font-bold shrink-0 ${rankBadgeClass}`}
                            >
                              #{idx + 1}
                            </span>
                            <span className="font-mono font-semibold text-on-surface truncate">
                              {c.concept_slug}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                            <span className="font-bold text-on-surface">{c.count}</span>
                            <span className="px-2 py-0.5 rounded-full bg-surface-bright border border-outline-variant text-[11px] font-semibold text-secondary">
                              {share}%
                            </span>
                          </div>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-surface-container overflow-hidden">
                          <div
                            className="h-full rounded-full bg-primary bo-bar-grow transition-[width] duration-500"
                            style={{ width: `${relWidth}%` }}
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        </>
      )}

      <CounterfactualDualInspector availableDomains={domains} onNotify={onNotify} />
    </div>
  )
}
