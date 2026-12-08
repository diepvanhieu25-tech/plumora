import { useMemo, useState } from 'react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  CHART_AXIS_TICK,
  CHART_COLORS,
  CHART_GRID_PROPS,
  CHART_TOOLTIP_STYLE,
} from './chartTheme'

export interface InteractiveEbbinghausCurveProps {
  theme?: 'dark' | 'light'
}

const MAX_DAYS = 21

function retentionAt(day: number, stability: number, spaced: boolean): number {
  if (!spaced) return Math.exp(-day / stability)
  const reviewDays = [3, 8, 15]
  let lastReview = 0
  let s = stability
  for (const rDay of reviewDays) {
    if (day >= rDay) {
      lastReview = rDay
      s *= 1.85
    }
  }
  return Math.exp(-(day - lastReview) / s)
}

export function InteractiveEbbinghausCurve({ theme = 'light' }: InteractiveEbbinghausCurveProps) {
  const [stabilityDays, setStabilityDays] = useState<number>(3.5)
  const [inspectDay, setInspectDay] = useState<number>(10)

  const chartData = useMemo(() => {
    const rows: Array<{ day: number; label: string; spaced: number; decay: number }> = []
    for (let d = 0; d <= MAX_DAYS; d++) {
      rows.push({
        day: d,
        label: `N${d}`,
        spaced: Math.round(retentionAt(d, stabilityDays, true) * 100),
        decay: Math.round(retentionAt(d, stabilityDays, false) * 100),
      })
    }
    return rows
  }, [stabilityDays])

  const rNoReview = Math.round(retentionAt(inspectDay, stabilityDays, false) * 100)
  const rSpaced = Math.round(retentionAt(inspectDay, stabilityDays, true) * 100)
  const isDark = theme === 'dark'

  const spacedStroke = isDark ? 'var(--color-accent)' : CHART_COLORS.sprout
  const decayStroke = isDark ? 'var(--color-on-brand-muted)' : CHART_COLORS.water

  return (
    <div
      data-testid="interactive-ebbinghaus-curve"
      className={`rounded-3xl p-5 sm:p-6 space-y-4 ${
        isDark
          ? 'bg-obsidian-surface text-obsidian-ink border border-obsidian-border'
          : 'bg-surface-container-low text-on-surface border border-outline-variant'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className={`font-semibold ${isDark ? 'text-obsidian-accent' : 'text-secondary'}`}>
          Nhịp ghi nhớ Ebbinghaus theo số ngày
        </div>
        <div className="flex items-center gap-3 font-mono tabular-nums">
          <span className={isDark ? 'text-obsidian-muted' : 'text-on-surface-variant'}>
            Ngày {inspectDay}:
          </span>
          <span className="font-semibold text-secondary">
            Không ôn {rNoReview}%
          </span>
          <span className={`font-semibold ${isDark ? 'text-accent' : 'text-primary'}`}>
            Ôn đúng hạn {rSpaced}%
          </span>
        </div>
      </div>

      <div
        className="w-full h-[220px]"
        role="img"
        aria-label="Biểu đồ tương tác đường cong suy giảm trí nhớ Ebbinghaus khi không ôn tập và khi ôn tập ngắt quãng"
      >
        <ResponsiveContainer width="100%" height={220} initialDimension={{ width: 520, height: 220 }}>
          <AreaChart data={chartData} margin={{ top: 10, right: 12, left: -16, bottom: 2 }}>
            <defs>
              <linearGradient id="ebbinghausSproutFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={spacedStroke} stopOpacity={0.28} />
                <stop offset="95%" stopColor={spacedStroke} stopOpacity={0.02} />
              </linearGradient>
              <linearGradient id="ebbinghausWaterFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={decayStroke} stopOpacity={0.14} />
                <stop offset="95%" stopColor={decayStroke} stopOpacity={0.01} />
              </linearGradient>
            </defs>

            <CartesianGrid
              {...CHART_GRID_PROPS}
              stroke={isDark ? 'var(--color-brand-border)' : CHART_COLORS.gridStroke}
            />
            <XAxis
              dataKey="day"
              ticks={[0, 3, 8, 15, 21]}
              tickFormatter={(v) => `N${v}`}
              axisLine={false}
              tickLine={false}
              tick={isDark ? { ...CHART_AXIS_TICK, fill: 'var(--color-on-brand-muted)' } : CHART_AXIS_TICK}
            />
            <YAxis
              domain={[0, 100]}
              ticks={[0, 25, 50, 75, 100]}
              tickFormatter={(v) => `${v}%`}
              axisLine={false}
              tickLine={false}
              tick={isDark ? { ...CHART_AXIS_TICK, fill: 'var(--color-on-brand-muted)' } : CHART_AXIS_TICK}
            />
            <Tooltip
              contentStyle={CHART_TOOLTIP_STYLE}
              labelFormatter={(day) => `Ngày thứ ${day}`}
              formatter={(value, name) => [
                `${value ?? 0}%`,
                name === 'spaced' ? 'Ôn đúng nhịp' : 'Không ôn tập',
              ]}
            />
            <ReferenceLine
              x={inspectDay}
              stroke={isDark ? 'var(--color-accent)' : CHART_COLORS.water}
              strokeDasharray="3 3"
              strokeWidth={1.5}
            />
            <Area
              type="monotone"
              dataKey="decay"
              stroke={decayStroke}
              strokeWidth={1.8}
              strokeDasharray="5 4"
              fill="url(#ebbinghausWaterFill)"
              isAnimationActive={false}
            />
            <Area
              type="monotone"
              dataKey="spaced"
              stroke={spacedStroke}
              strokeWidth={2.5}
              fill="url(#ebbinghausSproutFill)"
              activeDot={{ r: 5, fill: 'var(--color-surface-bright)', stroke: spacedStroke, strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-outline-variant/60 text-xs">
        <label className="flex items-center justify-between gap-3">
          <span className={isDark ? 'text-obsidian-muted' : 'text-on-surface-variant'}>
            Ngày kiểm tra: <strong className="font-mono">{inspectDay}d</strong>
          </span>
          <input
            type="range"
            aria-label="Ngày kiểm tra trí nhớ"
            min={1}
            max={21}
            step={1}
            value={inspectDay}
            onChange={(e) => setInspectDay(Number(e.target.value))}
            className="w-28 accent-primary cursor-pointer"
          />
        </label>
        <label className="flex items-center justify-between gap-3">
          <span className={isDark ? 'text-obsidian-muted' : 'text-on-surface-variant'}>
            Độ bền S₀: <strong className="font-mono">{stabilityDays.toFixed(1)}d</strong>
          </span>
          <input
            type="range"
            aria-label="Độ bền trí nhớ ban đầu"
            min={2}
            max={7}
            step={0.5}
            value={stabilityDays}
            onChange={(e) => setStabilityDays(Number(e.target.value))}
            className="w-28 accent-secondary cursor-pointer"
          />
        </label>
      </div>
    </div>
  )
}
