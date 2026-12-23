import { Database } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { OnlineRlBufferSummaryResponse } from '../../types/admin'
import {
  CHART_ANIMATION,
  CHART_AXIS_TICK,
  CHART_COLORS,
  CHART_GRID_PROPS,
  DOMAIN_PALETTE,
  shouldAnimateChart,
} from '../ui/chartTheme'
import { ChartTooltipCard } from '../ui/ChartTooltipCard'
import { InfoTooltip } from '../ui/InfoTooltip'

const MODE_LABELS: Record<string, string> = {
  Learn_New: 'Học bài mới',
  Deep_Probe: 'Đào sâu 5 tầng',
  Code_Practice: 'Thực hành Code',
  Spaced_Review: 'Ôn tập định kỳ',
}

const MODE_COLORS: Record<string, string> = {
  Learn_New: CHART_COLORS.water,
  Deep_Probe: CHART_COLORS.waterLight,
  Code_Practice: CHART_COLORS.sprout,
  Spaced_Review: CHART_COLORS.amber,
}

const CANONICAL_DOMAINS = [
  'backend',
  'frontend',
  'devops',
  'data_engineering',
  'testing_qa',
] as const

const CANONICAL_MODES = [
  'Learn_New',
  'Deep_Probe',
  'Code_Practice',
  'Spaced_Review',
] as const

export function AiTrainingBufferPanel({
  bufferSummary,
}: {
  bufferSummary: OnlineRlBufferSummaryResponse | null
}) {
  return (
    <div
      className="lg:col-span-7 pl-surface-card p-6 space-y-4"
      data-testid="experience-buffer-inspector"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-on-surface flex items-center gap-2">
            <Database className="w-4 h-4 text-primary" aria-hidden="true" />
            <span>Kho Dữ liệu Huấn luyện Thật</span>
          </h2>
          <p className="text-[11px] text-outline mt-0.5">
            Tổng hợp lượt tương tác thật của học viên để tinh chỉnh AI (tự động loại tài khoản Demo/QA).
          </p>
        </div>
      </div>

      {!bufferSummary || bufferSummary.total_transitions === 0 ? (
        <div className="p-5 rounded-xl bg-background border border-dashed border-outline-variant text-xs text-outline">
          Chưa có mẫu tương tác nào. Khi học viên làm bài đánh giá 5 tầng hoặc Code Lab, dữ liệu sẽ tự động tích lũy tại đây.
        </div>
      ) : (
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3.5 rounded-xl bg-surface-container-low space-y-1">
              <div className="text-[11px] text-outline">Mẫu học thật hợp lệ</div>
              <div className="text-xl font-bold font-mono text-primary tabular-nums" data-testid="buffer-non-demo-count">
                {bufferSummary.non_demo_samples ?? bufferSummary.total_transitions}
              </div>
              <div className="text-[10px] text-outline">
                Đã loại {bufferSummary.excluded_demo_samples ?? 0} mẫu Demo/QA
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-surface-container-low space-y-1">
              <div className="text-[11px] text-outline">Điểm tiến bộ (Reward)</div>
              <div className="text-base font-bold font-mono text-on-surface tabular-nums">
                TB {bufferSummary.reward_stats.mean.toFixed(2)}
              </div>
              <div className="text-[10px] text-outline font-mono tabular-nums">
                Từ {bufferSummary.reward_stats.min.toFixed(2)} đến {bufferSummary.reward_stats.max.toFixed(2)} · Âm: khó · Dương: tiến bộ
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-surface-container-low space-y-1">
              <div className="text-[11px] text-outline flex items-center gap-1">
                <span>Độ tin cậy gợi ý TB</span>
                <InfoTooltip
                  align="right"
                  text="Xác suất trung bình mà mô hình AI gán cho gợi ý ban đầu; dùng để giữ ổn định bước cập nhật Online RL."
                />
              </div>
              <div className="text-base font-bold font-mono text-on-surface tabular-nums">
                {bufferSummary.avg_behavior_prob != null
                  ? `${(bufferSummary.avg_behavior_prob * 100).toFixed(1)}%`
                  : '--'}
              </div>
              <div className="text-[10px] text-outline">
                Cơ sở kiểm soát bước học mới
              </div>
            </div>
          </div>

          {(() => {
            const domainKeys = Array.from(
              new Set([...CANONICAL_DOMAINS, ...Object.keys(bufferSummary.by_domain)]),
            )
            const totalSamples = Math.max(1, bufferSummary.total_transitions)
            const domainChartData = domainKeys.map((dom) => {
              const cnt = Number(bufferSummary.by_domain[dom] ?? 0)
              const pct = Math.round((cnt / totalSamples) * 1000) / 10
              const palette = DOMAIN_PALETTE[dom] ?? {
                color: 'var(--color-outline)',
                tint: 'var(--color-surface-container-low)',
                label: dom,
              }
              return { domain: dom, label: palette.label, count: cnt, pct, color: palette.color }
            })
            const coveredCount = CANONICAL_DOMAINS.filter(
              (d) => Number(bufferSummary.by_domain[d] ?? 0) > 0,
            ).length

            return (
              <div className="p-4 rounded-xl bg-surface-container-low space-y-3" data-testid="domain-buffer-breakdown">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold text-xs text-on-surface block">
                      Phân bố mẫu thật theo 5 chuyên ngành
                    </span>
                    <span className="text-[11px] text-outline">
                      Di chuột vào thanh để xem số mẫu và tỷ lệ phần trăm từng ngành.
                    </span>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full font-mono text-[11px] font-semibold ${
                      coveredCount >= 5
                        ? 'bg-primary-container text-primary'
                        : 'bg-ai-sunlit-bg text-ai-sunlit-text'
                    }`}
                  >
                    Độ phủ {coveredCount}/5 chuyên ngành
                  </span>
                </div>

                <div
                  className="w-full h-[184px]"
                  role="img"
                  aria-label="Biểu đồ thanh ngang phân bố mẫu huấn luyện theo 5 chuyên ngành"
                >
                  <ResponsiveContainer width="100%" height={184} initialDimension={{ width: 480, height: 184 }}>
                    <BarChart
                      data={domainChartData}
                      layout="vertical"
                      margin={{ top: 4, right: 20, left: 4, bottom: 4 }}
                      barSize={16}
                    >
                      <CartesianGrid {...CHART_GRID_PROPS} horizontal={false} vertical />
                      <XAxis type="number" allowDecimals={false} axisLine={false} tickLine={false} tick={CHART_AXIS_TICK} />
                      <YAxis
                        type="category"
                        dataKey="label"
                        axisLine={false}
                        tickLine={false}
                        width={118}
                        tick={{
                          ...CHART_AXIS_TICK,
                          fontFamily: 'Be Vietnam Pro, sans-serif',
                          fill: 'var(--color-on-surface)',
                          fontWeight: 600,
                        }}
                      />
                      <Tooltip
                        wrapperStyle={{ zIndex: 30 }}
                        cursor={{ fill: 'var(--color-primary-container)', fillOpacity: 0.45 }}
                        content={
                          <ChartTooltipCard
                            labelFormatter={(_lbl, pl) =>
                              String((pl[0]?.payload as { label?: string } | undefined)?.label ?? '')
                            }
                            valueFormatter={(val, _name, entry) => {
                              const pct = (entry.payload as { pct?: number } | undefined)?.pct ?? 0
                              const num = Number(val ?? 0)
                              return [num > 0 ? `${num} mẫu (${pct}%)` : 'Chưa có mẫu (0%)', 'Dữ liệu thật']
                            }}
                          />
                        }
                      />
                      <Bar
                        dataKey="count"
                        radius={[0, 8, 8, 0]}
                        isAnimationActive={shouldAnimateChart()}
                        animationDuration={CHART_ANIMATION.duration}
                        animationEasing={CHART_ANIMATION.easing}
                      >
                        {domainChartData.map((d) => (
                          <Cell
                            key={d.domain}
                            fill={d.count > 0 ? d.color : 'var(--color-surface-container-high)'}
                            fillOpacity={d.count > 0 ? 0.92 : 0.45}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                {coveredCount < 5 && (
                  <p className="text-[11px] text-outline">
                    Các ngành chưa có cột dữ liệu sẽ tự động được lấp đầy khi học viên hoàn thành bài 5 tầng hoặc Code Lab ở ngành đó.
                  </p>
                )}
              </div>
            )
          })()}

          {(() => {
            const modeKeys = Array.from(
              new Set([...CANONICAL_MODES, ...Object.keys(bufferSummary.by_mode)]),
            )
            const totalMode = Math.max(
              1,
              modeKeys.reduce((acc, k) => acc + Number(bufferSummary.by_mode[k] ?? 0), 0),
            )
            const modeRows = modeKeys.map((mode) => {
              const cnt = Number(bufferSummary.by_mode[mode] ?? 0)
              const pct = Math.round((cnt / totalMode) * 1000) / 10
              return {
                mode,
                label: MODE_LABELS[mode] ?? mode,
                count: cnt,
                pct,
                color: MODE_COLORS[mode] ?? 'var(--color-outline)',
              }
            })
            return (
              <div className="p-4 rounded-xl bg-surface-container-low space-y-3">
                <span className="font-semibold text-xs text-on-surface block">
                  Phân bố theo chế độ học
                </span>
                <div className="h-2.5 w-full rounded-full bg-surface-container overflow-hidden flex gap-0.5 bo-bar-grow">
                  {modeRows
                    .filter((r) => r.count > 0)
                    .map((r) => (
                      <div
                        key={r.mode}
                        style={{ width: `${r.pct}%`, backgroundColor: r.color }}
                        title={`${r.label}: ${r.count} (${r.pct}%)`}
                      />
                    ))}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {modeRows.map((r) => (
                    <div key={r.mode} className="rounded-xl bg-white px-3 py-2 shadow-2xs space-y-0.5">
                      <div className="flex items-center gap-1.5 text-[11px] text-on-surface-variant">
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: r.color }} />
                        <span className="truncate">{r.label}</span>
                      </div>
                      <div className="flex items-baseline justify-between gap-1 font-mono tabular-nums">
                        <strong className="text-xs text-on-surface">{r.count}</strong>
                        <span className="text-[10px] text-outline">{r.pct}%</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )
          })()}
        </div>
      )}
    </div>
  )
}
