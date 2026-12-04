import { useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { CohortConceptMetric } from '../../types/expert'
import { CHART_AXIS_TICK, CHART_GRID_PROPS } from '../ui/chartTheme'
import { ChartTooltipCard } from '../ui/ChartTooltipCard'

interface CohortCompetencyChartProps {
  concepts: CohortConceptMetric[]
}

type ChartMode = 'heatmap' | 'risk'

function heatBg(val: number, maxVal: number, rgb: string): string {
  if (val <= 0 || maxVal <= 0) return '#F4F8F6'
  const intensity = 0.16 + 0.72 * Math.min(1, val / maxVal)
  return `rgba(${rgb}, ${intensity.toFixed(2)})`
}

function heatTextColor(val: number, maxVal: number, defaultDark: string): string {
  if (val <= 0 || maxVal <= 0) return '#94A3B8'
  return val / maxVal >= 0.58 ? '#FFFFFF' : defaultDark
}

export function CohortCompetencyChart({ concepts }: CohortCompetencyChartProps) {
  const [chartMode, setChartMode] = useState<ChartMode>('heatmap')
  const [hoveredSlug, setHoveredSlug] = useState<string | null>(null)

  const totalTierRecords = concepts.reduce(
    (sum, c) => sum + c.surface_count + c.applied_count + c.deep_count + c.mastery_count,
    0,
  )
  const deepOrMastery = concepts.reduce(
    (sum, c) => sum + c.deep_count + c.mastery_count,
    0,
  )
  const masteryRate =
    totalTierRecords > 0 ? Math.round((deepOrMastery / totalTierRecords) * 1000) / 10 : 0

  const topReviewConcept = [...concepts].sort(
    (a, b) => b.needs_review_count - a.needs_review_count,
  )[0]
  const topBottleneckConcept = [...concepts].sort(
    (a, b) => b.bottleneck_events - a.bottleneck_events,
  )[0]

  const activeConcepts = concepts.filter(
    (c) =>
      c.surface_count +
        c.applied_count +
        c.deep_count +
        c.mastery_count +
        c.needs_review_count +
        c.bottleneck_events >
      0,
  )
  const inactiveCount = Math.max(0, concepts.length - activeConcepts.length)
  const heatmapRows = (activeConcepts.length > 0 ? activeConcepts : concepts).slice(0, 10)

  const maxTierCell = Math.max(
    1,
    ...heatmapRows.flatMap((c) => [
      c.surface_count,
      c.applied_count,
      c.deep_count,
      c.mastery_count,
    ]),
  )
  const maxReviewCell = Math.max(1, ...heatmapRows.map((c) => c.needs_review_count))
  const maxBottleneckCell = Math.max(1, ...heatmapRows.map((c) => c.bottleneck_events))

  const hoveredConcept = hoveredSlug
    ? heatmapRows.find((c) => c.concept_slug === hoveredSlug) ?? null
    : heatmapRows[0] ?? null

  const riskRows = [...concepts]
    .filter((c) => c.needs_review_count > 0 || c.bottleneck_events > 0)
    .sort(
      (a, b) =>
        b.bottleneck_events * 3 +
        b.needs_review_count -
        (a.bottleneck_events * 3 + a.needs_review_count),
    )
    .slice(0, 10)
    .map((c) => ({
      shortSlug: c.concept_slug.length > 12 ? `${c.concept_slug.slice(0, 11)}…` : c.concept_slug,
      fullTitle: c.title,
      conceptSlug: c.concept_slug,
      needsReview: c.needs_review_count,
      bottleneck: c.bottleneck_events,
    }))

  return (
    <div className="space-y-4" data-testid="cohort-competency-chart">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-on-surface">
            {chartMode === 'heatmap'
              ? 'Ma trận Nhiệt Năng lực 4 Bậc & Rủi ro'
              : 'Rủi ro Quên bài & Điểm nghẽn theo Khái niệm'}
          </h2>
          <p className="text-xs text-outline mt-0.5">
            {chartMode === 'heatmap'
              ? `Mật độ học viên trên ${heatmapRows.length} khái niệm đang hoạt động${
                  inactiveCount > 0 ? ` (${inactiveCount} khái niệm chưa có lượt học)` : ''
                }.`
              : `Xếp hạng ${riskRows.length} khái niệm cần ưu tiên can thiệp theo cảnh báo Ebbinghaus và chạm trần.`}
          </p>
        </div>

        <div
          className="inline-flex items-center rounded-full bg-[#F1F6F3] p-1 border border-[#E4EFE9] text-[11px] font-semibold"
          role="group"
          aria-label="Chọn góc nhìn biểu đồ đoàn hệ"
        >
          <button
            type="button"
            onClick={() => setChartMode('heatmap')}
            className={`px-3.5 py-1 rounded-full transition-colors cursor-pointer ${
              chartMode === 'heatmap'
                ? 'bg-[#143C29] text-white shadow-2xs'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Ma trận Nhiệt 4 bậc
          </button>
          <button
            type="button"
            onClick={() => setChartMode('risk')}
            className={`px-3.5 py-1 rounded-full transition-colors cursor-pointer ${
              chartMode === 'risk'
                ? 'bg-[#143C29] text-white shadow-2xs'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Cần ôn &amp; Điểm nghẽn
          </button>
        </div>
      </div>

      {/* 3-Metric Insight Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
        <div className="rounded-2xl bg-[#F4F8F6] px-4 py-2.5 flex items-center justify-between gap-2">
          <span className="text-outline font-medium">Đạt vững (&ge; 75%)</span>
          <span className="font-mono font-bold text-[#15803D] tabular-nums">
            {masteryRate}% ({deepOrMastery}/{totalTierRecords})
          </span>
        </div>
        <div className="rounded-2xl bg-[#FEF7EC] px-4 py-2.5 flex items-center justify-between gap-2 min-w-0">
          <span className="text-[#9A5B13] font-medium shrink-0">Cần ôn nhiều nhất</span>
          <span className="font-mono font-semibold text-[#9A5B13] truncate">
            {topReviewConcept && topReviewConcept.needs_review_count > 0
              ? `${topReviewConcept.concept_slug} (${topReviewConcept.needs_review_count})`
              : 'Chưa ghi nhận'}
          </span>
        </div>
        <div className="rounded-2xl bg-[#FFF3F4] px-4 py-2.5 flex items-center justify-between gap-2 min-w-0">
          <span className="text-[#B4233C] font-medium shrink-0">Điểm nghẽn cao nhất</span>
          <span className="font-mono font-semibold text-[#B4233C] truncate">
            {topBottleneckConcept && topBottleneckConcept.bottleneck_events > 0
              ? `${topBottleneckConcept.concept_slug} (${topBottleneckConcept.bottleneck_events})`
              : 'Không có nghẽn'}
          </span>
        </div>
      </div>

      {chartMode === 'heatmap' ? (
        totalTierRecords === 0 ? (
          <div className="rounded-2xl bg-[#F4F8F6] px-4 py-8 text-center text-xs text-outline">
            Chưa có dữ liệu năng lực học viên nào trong tập khái niệm đang lọc.
          </div>
        ) : (
          <div className="space-y-3">
            <div className="rounded-2xl bg-[#F8FBF9] border border-[#E4EFE9] p-4 space-y-2 overflow-x-auto">
              <div className="min-w-[640px] space-y-1.5">
                <div className="grid grid-cols-[minmax(190px,1.5fr)_repeat(6,minmax(62px,1fr))] gap-2 px-2 pb-1 text-[11px] font-semibold text-[#567063]">
                  <span>Khái niệm</span>
                  <span className="text-center">Surface</span>
                  <span className="text-center">Applied</span>
                  <span className="text-center">Deep</span>
                  <span className="text-center">Mastery</span>
                  <span className="text-center">Cần ôn</span>
                  <span className="text-center">Nghẽn</span>
                </div>

                {heatmapRows.map((c) => {
                  const isFocused = hoveredConcept?.concept_slug === c.concept_slug
                  return (
                    <div
                      key={c.concept_slug}
                      onMouseEnter={() => setHoveredSlug(c.concept_slug)}
                      className={`grid grid-cols-[minmax(190px,1.5fr)_repeat(6,minmax(62px,1fr))] gap-2 items-center px-2 py-1 rounded-xl transition-colors ${
                        isFocused ? 'bg-white shadow-2xs' : 'hover:bg-white/70'
                      }`}
                    >
                      <div className="min-w-0 pr-2">
                        <div className="text-xs font-semibold text-on-surface truncate">
                          {c.title}
                        </div>
                        <div className="font-mono text-[10px] text-outline truncate">
                          T{c.tier} · {c.concept_slug}
                        </div>
                      </div>

                      <div
                        className="h-8 rounded-lg flex items-center justify-center font-mono text-xs font-bold tabular-nums"
                        style={{
                          backgroundColor: heatBg(c.surface_count, maxTierCell, '100, 116, 139'),
                          color: heatTextColor(c.surface_count, maxTierCell, '#334155'),
                        }}
                      >
                        {c.surface_count}
                      </div>
                      <div
                        className="h-8 rounded-lg flex items-center justify-center font-mono text-xs font-bold tabular-nums"
                        style={{
                          backgroundColor: heatBg(c.applied_count, maxTierCell, '47, 181, 232'),
                          color: heatTextColor(c.applied_count, maxTierCell, '#0369A1'),
                        }}
                      >
                        {c.applied_count}
                      </div>
                      <div
                        className="h-8 rounded-lg flex items-center justify-center font-mono text-xs font-bold tabular-nums"
                        style={{
                          backgroundColor: heatBg(c.deep_count, maxTierCell, '21, 138, 226'),
                          color: heatTextColor(c.deep_count, maxTierCell, '#0D62AB'),
                        }}
                      >
                        {c.deep_count}
                      </div>
                      <div
                        className="h-8 rounded-lg flex items-center justify-center font-mono text-xs font-bold tabular-nums"
                        style={{
                          backgroundColor: heatBg(c.mastery_count, maxTierCell, '40, 184, 87'),
                          color: heatTextColor(c.mastery_count, maxTierCell, '#15803D'),
                        }}
                      >
                        {c.mastery_count}
                      </div>
                      <div
                        className="h-8 rounded-lg flex items-center justify-center font-mono text-xs font-bold tabular-nums"
                        style={{
                          backgroundColor: heatBg(c.needs_review_count, maxReviewCell, '224, 138, 46'),
                          color: heatTextColor(c.needs_review_count, maxReviewCell, '#9A5B13'),
                        }}
                      >
                        {c.needs_review_count}
                      </div>
                      <div
                        className="h-8 rounded-lg flex items-center justify-center font-mono text-xs font-bold tabular-nums"
                        style={{
                          backgroundColor: heatBg(c.bottleneck_events, maxBottleneckCell, '225, 29, 72'),
                          color: heatTextColor(c.bottleneck_events, maxBottleneckCell, '#BE123C'),
                        }}
                      >
                        {c.bottleneck_events}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {hoveredConcept && (
              <div className="rounded-xl bg-[#143C29] text-[#F1FAF5] px-4 py-2 text-xs flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold truncate">
                  {hoveredConcept.title}{' '}
                  <code className="font-mono text-[11px] text-[#9AC7AE]">({hoveredConcept.concept_slug})</code>
                </span>
                <span className="font-mono text-[11px] text-[#BCEFD0] tabular-nums">
                  {(() => {
                    const tot =
                      hoveredConcept.surface_count +
                      hoveredConcept.applied_count +
                      hoveredConcept.deep_count +
                      hoveredConcept.mastery_count
                    const strong = hoveredConcept.deep_count + hoveredConcept.mastery_count
                    const pct = tot > 0 ? Math.round((strong / tot) * 100) : 0
                    return `Đạt vững >=75%: ${strong}/${tot} (${pct}%) · Cần ôn: ${hoveredConcept.needs_review_count} · Nghẽn: ${hoveredConcept.bottleneck_events}`
                  })()}
                </span>
              </div>
            )}
          </div>
        )
      ) : riskRows.length === 0 ? (
        <div className="rounded-2xl bg-[#F4F8F6] px-4 py-8 text-center text-xs text-outline">
          Chưa ghi nhận cảnh báo suy giảm trí nhớ hoặc điểm nghẽn sư phạm nào trong tập khái niệm đang lọc.
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-4 text-[11px] font-medium text-on-surface-variant">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#E08A2E]" />
              <span>Cần ôn Ebbinghaus R(t)&lt;60%</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#E11D48]" />
              <span>Lượt chạm trần hiểu biết</span>
            </span>
          </div>
          <div
            className="w-full h-[240px] rounded-2xl bg-[#F8FBF9] px-2 pt-3 pb-1"
            role="img"
            aria-label="Biểu đồ cột dọc so sánh số lượt cần ôn và điểm nghẽn theo từng khái niệm"
          >
            <ResponsiveContainer width="100%" height={228} initialDimension={{ width: 640, height: 228 }}>
              <BarChart data={riskRows} margin={{ top: 10, right: 12, left: -12, bottom: 4 }}>
                <defs>
                  <linearGradient id="riskAmberGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#FBBF24" />
                    <stop offset="100%" stopColor="#D97706" />
                  </linearGradient>
                  <linearGradient id="riskRoseGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#FB7185" />
                    <stop offset="100%" stopColor="#E11D48" />
                  </linearGradient>
                </defs>
                <CartesianGrid {...CHART_GRID_PROPS} />
                <XAxis
                  dataKey="shortSlug"
                  axisLine={false}
                  tickLine={false}
                  tick={CHART_AXIS_TICK}
                />
                <YAxis
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  tick={CHART_AXIS_TICK}
                />
                <Tooltip
                  wrapperStyle={{ zIndex: 30 }}
                  cursor={{ fill: 'rgba(21, 138, 226, 0.05)' }}
                  content={
                    <ChartTooltipCard
                      labelFormatter={(_lbl, pl) => {
                        const r = pl[0]?.payload as { fullTitle?: string; conceptSlug?: string } | undefined
                        return r?.fullTitle ? `${r.fullTitle} (${r.conceptSlug ?? ''})` : ''
                      }}
                    />
                  }
                />
                <Bar
                  dataKey="needsReview"
                  name="Cần ôn R(t)<60%"
                  fill="url(#riskAmberGrad)"
                  radius={[8, 8, 2, 2]}
                  barSize={16}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="bottleneck"
                  name="Điểm nghẽn chạm trần"
                  fill="url(#riskRoseGrad)"
                  radius={[8, 8, 2, 2]}
                  barSize={16}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  )
}
