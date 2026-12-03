import { Activity, BarChart3, CheckCircle2, Compass, Target } from 'lucide-react'
import type { AdminRlAnalyticsResponse } from '../../types/admin'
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

  return (
    <div className="space-y-5" data-testid="bo-ai-overview-panel">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-on-surface-variant">
          Theo dõi chất lượng gợi ý AI trên học viên thật và kiểm tra phản ứng chính sách trước các kịch bản giả lập.
        </p>
        <select
          aria-label="Lọc chuyên ngành"
          value={domainFilter}
          onChange={(e) => onDomainFilterChange(e.target.value)}
          className="px-3 py-1.5 rounded-lg border border-outline-variant bg-surface-bright text-xs font-semibold text-on-surface cursor-pointer"
        >
          <option value="">Tất cả chuyên ngành</option>
          {domains.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
      </div>

      {analytics && (
        <>
          {/* 4 Essential Plain-Vietnamese KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
            <div className="p-4 rounded-2xl bg-surface-bright border-2 border-outline-variant space-y-1.5">
              <div className="flex items-center justify-between text-xs text-on-surface-variant">
                <span className="font-semibold">Tổng lượt gợi ý AI</span>
                <span className="w-8 h-8 rounded-xl bg-primary-container text-primary flex items-center justify-center shrink-0">
                  <Activity className="w-4 h-4" aria-hidden="true" />
                </span>
              </div>
              <div className="text-2xl font-bold font-mono text-on-surface tabular-nums">
                <AnimatedCounter value={analytics.total_recommendations} />
              </div>
              <p className="text-[11px] text-outline">Số lượt AI đề xuất bước học tiếp theo</p>
            </div>

            <div className="p-4 rounded-2xl bg-surface-bright border-2 border-outline-variant space-y-1.5">
              <div className="flex items-center justify-between text-xs text-on-surface-variant">
                <span className="font-semibold">Đúng điều kiện tiên quyết</span>
                <span className="w-8 h-8 rounded-xl bg-secondary-container text-secondary flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                </span>
              </div>
              <div className="text-2xl font-bold font-mono text-secondary tabular-nums">
                <AnimatedCounter
                  value={(analytics.unmasked_policy_accuracy ?? 1) * 100}
                  decimals={1}
                  suffix="%"
                />
              </div>
              <p className="text-[11px] text-outline">AI tự chọn bài hợp lệ trước lớp bảo vệ</p>
            </div>

            <div className="p-4 rounded-2xl bg-surface-bright border-2 border-outline-variant space-y-1.5">
              <div className="flex items-center justify-between text-xs text-on-surface-variant">
                <span className="font-semibold">Học viên làm theo gợi ý</span>
                <span className="w-8 h-8 rounded-xl bg-shared-bg text-shared-text flex items-center justify-center shrink-0">
                  <Compass className="w-4 h-4" aria-hidden="true" />
                </span>
              </div>
              <div className="text-2xl font-bold font-mono text-shared-text tabular-nums">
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
              <p className="text-[11px] text-outline">Tỷ lệ chọn đúng bài AI đề xuất</p>
            </div>

            <div className="p-4 rounded-2xl bg-surface-bright border-2 border-outline-variant space-y-1.5">
              <div className="flex items-center justify-between text-xs text-on-surface-variant">
                <span className="font-semibold">Gợi ý vừa sức (ZPD)</span>
                <span className="w-8 h-8 rounded-xl bg-tertiary-container text-tertiary flex items-center justify-center shrink-0">
                  <Target className="w-4 h-4" aria-hidden="true" />
                </span>
              </div>
              <div className="text-2xl font-bold font-mono text-tertiary tabular-nums">
                {analytics.zpd_distribution ? (
                  <AnimatedCounter
                    value={analytics.zpd_distribution.from_outcomes.zpd_hit_rate * 100}
                    decimals={1}
                    suffix="%"
                  />
                ) : (
                  '--'
                )}
              </div>
              <p className="text-[11px] text-outline">Bài đạt ngưỡng vừa sức (55%–90%)</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 bg-surface-bright rounded-2xl border-2 border-outline-variant p-5 space-y-4">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-primary" aria-hidden="true" />
                <h2 className="text-sm font-bold">Phân bổ Chế độ học AI Đề xuất</h2>
              </div>
              {analytics.by_mode.length === 0 ? (
                <p className="text-xs text-outline">Chưa có dữ liệu đề xuất nào.</p>
              ) : (
                <RlModeDonutChart items={analytics.by_mode} />
              )}
            </div>

            <div className="lg:col-span-7 bg-surface-bright rounded-2xl border-2 border-outline-variant p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Target className="w-4 h-4 text-secondary" aria-hidden="true" />
                <h2 className="text-sm font-bold">Top Chủ đề được AI Ưu tiên Gợi ý</h2>
              </div>
              {topConcepts.length === 0 ? (
                <p className="text-xs text-outline">Chưa có dữ liệu chủ đề.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {topConcepts.map((c) => (
                    <div
                      key={c.concept_slug}
                      className="p-3 rounded-lg bg-background border border-outline-variant flex items-center justify-between text-xs tabular-nums"
                    >
                      <span className="font-mono font-semibold text-on-surface truncate">
                        {c.concept_slug}
                      </span>
                      <span className="font-mono text-xs font-semibold text-primary shrink-0">
                        {c.count} ({c.share_pct}%)
                      </span>
                    </div>
                  ))}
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
