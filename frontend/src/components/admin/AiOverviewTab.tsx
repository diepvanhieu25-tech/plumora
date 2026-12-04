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
  const totalRecs = Math.max(1, analytics?.total_recommendations ?? 0)
  const maxConceptCount = Math.max(1, ...topConcepts.map((c) => c.count))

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
          className="px-4 py-1.5 rounded-full bg-white shadow-2xs border border-black/5 text-xs font-semibold text-on-surface cursor-pointer"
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
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="pl-surface-card p-5 space-y-2">
              <div className="flex items-center justify-between text-xs text-on-surface-variant">
                <span className="font-semibold">Tổng lượt gợi ý AI</span>
                <span className="w-9 h-9 rounded-full bg-[#E3F2FD] text-[#158AE2] flex items-center justify-center shrink-0">
                  <Activity className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                </span>
              </div>
              <div className="text-2xl font-semibold font-mono text-on-surface tabular-nums">
                <AnimatedCounter value={analytics.total_recommendations} />
              </div>
              <p className="text-[11px] text-outline">Số lượt AI đề xuất bước học tiếp theo</p>
            </div>

            <div className="pl-surface-card p-5 space-y-2">
              <div className="flex items-center justify-between text-xs text-on-surface-variant">
                <span className="font-semibold">Đúng điều kiện tiên quyết</span>
                <span className="w-9 h-9 rounded-full bg-[#E4F7EB] text-[#28B857] flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                </span>
              </div>
              <div className="text-2xl font-semibold font-mono text-[#28B857] tabular-nums">
                <AnimatedCounter
                  value={(analytics.unmasked_policy_accuracy ?? 1) * 100}
                  decimals={1}
                  suffix="%"
                />
              </div>
              <p className="text-[11px] text-outline">AI tự chọn bài hợp lệ trước lớp bảo vệ</p>
            </div>

            <div className="pl-surface-card p-5 space-y-2">
              <div className="flex items-center justify-between text-xs text-on-surface-variant">
                <span className="font-semibold">Học viên làm theo gợi ý</span>
                <span className="w-9 h-9 rounded-full bg-[#E3F2FD] text-[#158AE2] flex items-center justify-center shrink-0">
                  <Compass className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                </span>
              </div>
              <div className="text-2xl font-semibold font-mono text-[#158AE2] tabular-nums">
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

            <div className="pl-surface-card p-5 space-y-2">
              <div className="flex items-center justify-between text-xs text-on-surface-variant">
                <span className="font-semibold">Gợi ý vừa sức (ZPD)</span>
                <span className="w-9 h-9 rounded-full bg-[#FEF4E4] text-[#C25E08] flex items-center justify-center shrink-0">
                  <Target className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                </span>
              </div>
              <div className="text-2xl font-semibold font-mono text-[#C25E08] tabular-nums">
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
            <div className="lg:col-span-5 pl-surface-card p-6 space-y-4">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#158AE2]" aria-hidden="true" />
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
                  <Target className="w-4 h-4 text-[#28B857] shrink-0" aria-hidden="true" />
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
                        ? 'bg-[#143C29] text-white'
                        : idx === 1
                          ? 'bg-[#E3F2FD] text-[#0D62AB]'
                          : idx === 2
                            ? 'bg-[#E4F7EB] text-[#15803D]'
                            : 'bg-[#F1F6F3] text-outline'
                    return (
                      <div
                        key={c.concept_slug}
                        className="rounded-2xl bg-[#F6FAF7] hover:bg-[#EDF6F0] px-3.5 py-2.5 transition-colors space-y-1.5"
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
                            <span className="px-2 py-0.5 rounded-full bg-white text-[11px] font-semibold text-[#0D7AE0] shadow-2xs">
                              {share}%
                            </span>
                          </div>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-[#E4EFE9] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${relWidth}%`,
                              background: 'linear-gradient(90deg, #158AE2 0%, #28B857 100%)',
                            }}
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
