import { useEffect, useState } from 'react'
import { Activity, BarChart3, BookOpen, CheckCircle2, Target } from 'lucide-react'
import { apiExpertGetDomainGraph } from '../../api/expertApi'
import type { AdminRlAnalyticsResponse } from '../../types/admin'
import { getCached, setCached } from '../../utils/backofficeCache'
import { getDomainDisplayName } from '../../utils/learningUiFormatters'
import { AnimatedCounter } from '../ui/AnimatedCounter'
import { BackOfficeKpiCard } from '../ui/BackOfficeKpiCard'
import { InfoTooltip } from '../ui/InfoTooltip'
import { RlModeDonutChart } from './RlModeDonutChart'

interface AiOverviewTabProps {
  analytics: AdminRlAnalyticsResponse | null
  domainFilter: string
  onDomainFilterChange: (domainSlug: string) => void
}

export function AiOverviewTab({
  analytics,
  domainFilter,
  onDomainFilterChange,
}: AiOverviewTabProps) {
  const domains = analytics?.available_domains ?? [
    'backend',
    'frontend',
    'devops',
    'data_engineering',
    'testing_qa',
  ]
  const [titleMap, setTitleMap] = useState<Record<string, string>>({})

  useEffect(() => {
    let active = true
    const cacheKey = 'ai-overview:concept-titles'
    const cached = getCached<Record<string, string>>(cacheKey)
    if (cached) {
      setTitleMap(cached)
      return
    }
    const targetDomains = domains.filter((d) => d !== 'se_adaptive')
    void Promise.all(
      targetDomains.map((slug) =>
        apiExpertGetDomainGraph(slug)
          .then((g) => g.nodes.map((n) => [n.slug, n.title] as const))
          .catch(() => [] as ReadonlyArray<readonly [string, string]>),
      ),
    ).then((groups) => {
      if (!active) return
      const map: Record<string, string> = {}
      for (const pairs of groups) {
        for (const [slug, title] of pairs) {
          map[slug] = title
        }
      }
      if (Object.keys(map).length > 0) {
        setCached(cacheKey, map)
        setTitleMap(map)
      }
    })
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [domains.join(',')])

  const topConcepts = (analytics?.top_concepts ?? []).slice(0, 6)
  const totalRecs = Math.max(1, analytics?.total_recommendations ?? 0)
  const maxConceptCount = Math.max(1, ...topConcepts.map((c) => c.count))

  const zpdDist = analytics?.zpd_distribution
  const fb = zpdDist?.from_pilot_feedback
  const out = zpdDist?.from_outcomes
  const effectiveZpdRate =
    zpdDist?.effective_zpd_rate !== undefined
      ? zpdDist.effective_zpd_rate
      : fb && (fb.total ?? 0) > 0
        ? fb.just_right_rate
        : out && (out.total ?? 0) > 0
          ? out.zpd_hit_rate
          : (out?.zpd_hit_rate ?? null)
  const effectiveZpdSource =
    zpdDist?.effective_source ??
    (fb && (fb.total ?? 0) > 0
      ? 'pilot_feedback'
      : out && (out.total ?? 0) > 0
        ? 'outcomes'
        : out?.zpd_hit_rate != null
          ? 'outcomes'
          : 'none')
  const zpdHelper =
    effectiveZpdSource === 'pilot_feedback' && fb
      ? `Phản hồi học viên: ${fb.just_right ?? 0}/${fb.total ?? 0} vừa sức`
      : effectiveZpdSource === 'outcomes' && out && (out.total ?? 0) > 0
        ? `Theo kết quả học: ${out.just_right ?? 0}/${out.total ?? 0} cụm`
        : 'Chưa có đủ lượt đánh giá'

  return (
    <div className="space-y-5" data-testid="bo-ai-overview-panel">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 text-xs font-medium text-on-surface-variant">
          <span>Chất lượng gợi ý AI trên học viên thật</span>
          <InfoTooltip
            mode="click"
            icon="info"
            label="Cách đo chất lượng gợi ý AI"
            title="Phạm vi dữ liệu giám sát"
            text="Tổng hợp toàn bộ quyết định gợi ý GNN-PPO trên học viên thật (đã tự động loại trừ tài khoản Demo và QA nội bộ)."
            testId="ai-overview-info-tip"
          />
        </div>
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
          {/* 4 Nature-Inspired SaaS KPI Cards (Forest Green + Water Blue + Earth Brown) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 items-stretch">
            <BackOfficeKpiCard
              variant="spotlight"
              label="Tổng lượt gợi ý AI"
              value={<AnimatedCounter value={analytics.total_recommendations} />}
              helper="Lượt GNN-PPO đề xuất cho học viên"
              icon={Activity}
            />

            <BackOfficeKpiCard
              tone="emerald"
              label="Đúng điều kiện tiên quyết"
              value={
                <AnimatedCounter
                  value={(analytics.unmasked_policy_accuracy ?? 1) * 100}
                  decimals={1}
                  suffix="%"
                />
              }
              helper="Mục tiêu >= 95% · Trước lớp lọc"
              icon={CheckCircle2}
            />

            <BackOfficeKpiCard
              tone="water"
              label="Học viên làm theo gợi ý"
              value={
                analytics.follow_through_rate != null ? (
                  <AnimatedCounter
                    value={analytics.follow_through_rate * 100}
                    decimals={1}
                    suffix="%"
                  />
                ) : (
                  '--'
                )
              }
              helper={
                analytics.follow_through_rate != null
                  ? 'Tỷ lệ mở đúng bài AI đề xuất'
                  : 'Chưa đủ lượt để tính tỷ lệ'
              }
              icon={BookOpen}
            />

            <BackOfficeKpiCard
              tone="earth"
              label="Gợi ý vừa sức (ZPD)"
              valueTestId="ai-overview-zpd-value"
              value={
                effectiveZpdRate != null ? (
                  <AnimatedCounter value={effectiveZpdRate * 100} decimals={1} suffix="%" />
                ) : (
                  '--'
                )
              }
              helper={zpdHelper}
              icon={Target}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 pl-surface-card p-6 space-y-4">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-secondary" aria-hidden="true" />
                  <h2 className="text-sm font-semibold text-on-surface">
                    Phân bổ Chế độ học AI Đề xuất
                  </h2>
                </div>
                <p className="text-[11px] text-outline">
                  Di chuột vào từng phần hoặc dòng để xem tỷ trọng chi tiết.
                </p>
              </div>
              {analytics.by_mode.length === 0 ? (
                <p className="text-xs text-outline py-6 text-center">
                  Chưa có dữ liệu đề xuất nào trong phạm vi lọc.
                </p>
              ) : (
                <RlModeDonutChart items={analytics.by_mode} />
              )}
            </div>

            <div className="lg:col-span-7 pl-surface-card p-6 space-y-4">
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
              {topConcepts.length === 0 ? (
                <p className="text-xs text-outline py-6 text-center">
                  Chưa có dữ liệu chủ đề trong phạm vi lọc.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {topConcepts.map((c, idx) => {
                    const share = c.share_pct ?? Math.round((c.count / totalRecs) * 1000) / 10
                    const relWidth = Math.max(8, Math.round((c.count / maxConceptCount) * 100))
                    const displayTitle = titleMap[c.concept_slug] ?? c.concept_slug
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
                            <div className="min-w-0">
                              <div className="font-semibold text-on-surface truncate">
                                {displayTitle}
                              </div>
                              {titleMap[c.concept_slug] && (
                                <div className="font-mono text-[10px] text-outline truncate">
                                  {c.concept_slug}
                                </div>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                            <span className="font-bold text-on-surface">{c.count} lượt</span>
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
    </div>
  )
}
