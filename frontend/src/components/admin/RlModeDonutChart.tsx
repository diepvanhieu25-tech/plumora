import { useId, useState } from 'react'
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { CHART_ANIMATION, CHART_COLORS, shouldAnimateChart } from '../ui/chartTheme'
import { ChartTooltipCard } from '../ui/ChartTooltipCard'

interface ModeShareItem {
  mode: string
  count: number
  share_pct?: number
  ratio?: number
}

const MODE_COLORS: Record<string, string> = {
  Learn_New: CHART_COLORS.brand,
  Spaced_Review: CHART_COLORS.amber,
  Code_Practice: CHART_COLORS.sprout,
  Deep_Probe: CHART_COLORS.water,
}

const MODE_GRADIENTS: Record<string, string> = {
  Learn_New: 'donutBrandGrad',
  Spaced_Review: 'donutAmberGrad',
  Code_Practice: 'donutSproutGrad',
  Deep_Probe: 'donutWaterGrad',
}

const MODE_LABELS: Record<string, string> = {
  Learn_New: 'Học bài mới',
  Deep_Probe: 'Đào sâu 5 tầng',
  Code_Practice: 'Thực hành Code Lab',
  Spaced_Review: 'Ôn tập định kỳ',
}

const MODE_SHORT_LABELS: Record<string, string> = {
  Learn_New: 'Học bài mới',
  Deep_Probe: 'Đào sâu',
  Code_Practice: 'Code Lab',
  Spaced_Review: 'Ôn tập',
}

export function RlModeDonutChart({ items }: { items: ModeShareItem[] }) {
  const donutUid = useId().replace(/:/g, '')
  const total = items.reduce((acc, i) => acc + i.count, 0)
  const [hoveredMode, setHoveredMode] = useState<string | null>(null)

  const segments = items.map((item) => {
    const ratio = total > 0 ? item.count / total : 0
    const pct = item.share_pct ?? Math.round((item.ratio ?? ratio) * 1000) / 10
    const gradName = MODE_GRADIENTS[item.mode]
    return {
      ...item,
      label: MODE_LABELS[item.mode] ?? item.mode,
      share_pct: pct,
      color: MODE_COLORS[item.mode] ?? CHART_COLORS.axisInk,
      fillUrl: gradName ? `url(#${donutUid}-${gradName})` : CHART_COLORS.axisInk,
    }
  })

  const hoveredSeg = hoveredMode ? segments.find((s) => s.mode === hoveredMode) : null
  const centerPrimary = hoveredSeg ? `${Math.round(hoveredSeg.share_pct)}%` : String(total)
  const centerSecondary = hoveredSeg
    ? (MODE_SHORT_LABELS[hoveredSeg.mode] ?? hoveredSeg.label)
    : total > 0
      ? 'lượt gợi ý'
      : 'Chưa có'

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6 pt-1">
      <div className="relative w-[148px] h-[148px] shrink-0">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-2 rounded-full border border-dashed border-outline-variant"
        />
        <ResponsiveContainer width={148} height={148} initialDimension={{ width: 148, height: 148 }}>
          <PieChart>
            <defs>
              <linearGradient id={`${donutUid}-donutBrandGrad`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="var(--color-brand-soft)" />
                <stop offset="100%" stopColor="var(--color-brand)" />
              </linearGradient>
              <linearGradient id={`${donutUid}-donutSproutGrad`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="var(--color-accent)" />
                <stop offset="100%" stopColor="var(--color-primary)" />
              </linearGradient>
              <linearGradient id={`${donutUid}-donutWaterGrad`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="var(--color-chart-3)" />
                <stop offset="100%" stopColor="var(--color-chart-4)" />
              </linearGradient>
              <linearGradient id={`${donutUid}-donutAmberGrad`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="var(--color-tertiary-fixed)" />
                <stop offset="100%" stopColor="var(--color-tertiary)" />
              </linearGradient>
            </defs>
            <Pie
              data={
                total > 0
                  ? segments
                  : [
                      {
                        mode: 'empty',
                        label: 'Chưa có',
                        count: 1,
                        share_pct: 0,
                        fillUrl: 'var(--color-surface-container)',
                        color: 'var(--color-surface-container)',
                      },
                    ]
              }
              dataKey="count"
              nameKey="label"
              cx="50%"
              cy="50%"
              innerRadius={47}
              outerRadius={59}
              paddingAngle={total > 0 ? 3 : 0}
              cornerRadius={7}
              stroke="none"
              startAngle={90}
              endAngle={-270}
              isAnimationActive={shouldAnimateChart()}
              animationDuration={CHART_ANIMATION.duration}
              animationEasing={CHART_ANIMATION.easing}
              onMouseEnter={(_data, idx) => {
                const seg = segments[idx]
                if (seg) setHoveredMode(seg.mode)
              }}
              onMouseLeave={() => setHoveredMode(null)}
            >
              {(total > 0 ? segments : [{ mode: 'empty', fillUrl: 'var(--color-surface-container)' }]).map((seg) => (
                <Cell
                  key={seg.mode}
                  fill={seg.fillUrl}
                  opacity={hoveredMode && hoveredMode !== seg.mode ? 0.45 : 1}
                />
              ))}
            </Pie>
            {total > 0 && (
              <Tooltip
                wrapperStyle={{ zIndex: 30 }}
                content={
                  <ChartTooltipCard
                    labelFormatter={(_lbl, pl) =>
                      String((pl[0]?.payload as { label?: string } | undefined)?.label ?? 'Chế độ học')
                    }
                    valueFormatter={(val, _name, entry) => {
                      const pct = (entry.payload as { share_pct?: number } | undefined)?.share_pct ?? 0
                      return [`${val ?? 0} lượt (${pct}%)`, 'Tỷ trọng']
                    }}
                  />
                }
              />
            )}
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-4">
          <span
            data-testid="rl-donut-center-value"
            className="font-mono text-lg font-bold text-on-surface tabular-nums leading-none"
          >
            {centerPrimary}
          </span>
          <span
            data-testid="rl-donut-center-label"
            className="mt-1 text-[10px] font-medium text-outline truncate max-w-[82px]"
          >
            {centerSecondary}
          </span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-1.5 text-xs">
        {segments.map((seg) => {
          const isHighlighted = hoveredMode === seg.mode
          return (
            <div
              key={seg.mode}
              onMouseEnter={() => setHoveredMode(seg.mode)}
              onMouseLeave={() => setHoveredMode(null)}
              className={`rounded-xl px-2.5 py-1.5 transition-colors space-y-1 cursor-default ${
                isHighlighted ? 'bg-primary-container' : 'hover:bg-surface-container-low'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2 font-medium text-on-surface">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: seg.color }}
                  />
                  <span>{seg.label}</span>
                </span>
                <span className="font-mono text-on-surface-variant tabular-nums">
                  {seg.count} ({seg.share_pct}%)
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-surface-container overflow-hidden">
                <div
                  className="h-full rounded-full bo-bar-grow transition-[width] duration-500"
                  style={{
                    width: `${Math.max(0, Math.min(100, seg.share_pct))}%`,
                    backgroundColor: seg.color,
                  }}
                />
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function SemiGaugeChart({
  ratio,
  valueText,
  sublabel,
  tone = 'sprout',
  size = 'md',
}: {
  ratio: number
  valueText: string
  sublabel: string
  tone?: 'sprout' | 'water' | 'rose'
  size?: 'sm' | 'md'
}) {
  const gradId = useId()
  const clamped = Math.max(0, Math.min(1, ratio))
  const cx = 110
  const cy = 104
  const arcR = 72
  const arcLen = Math.PI * arcR
  const dashOffset = arcLen * (1 - clamped)
  const ticks = Array.from({ length: 25 }, (_, i) => {
    const angle = Math.PI - (i / 24) * Math.PI
    const innerR = i % 6 === 0 ? 84 : 87
    const outerR = 94
    return {
      i,
      x1: cx + innerR * Math.cos(angle),
      y1: cy - innerR * Math.sin(angle),
      x2: cx + outerR * Math.cos(angle),
      y2: cy - outerR * Math.sin(angle),
      major: i % 6 === 0,
    }
  })

  const gradColors =
    tone === 'rose'
      ? { start: 'var(--color-error-container)', end: 'var(--color-error)' }
      : tone === 'water'
        ? { start: 'var(--color-chart-3)', end: 'var(--color-chart-4)' }
        : { start: 'var(--color-accent)', end: 'var(--color-primary)' }

  return (
    <div className={`mx-auto flex flex-col items-center ${size === 'sm' ? 'w-[170px]' : 'w-[220px]'}`}>
      <svg viewBox="0 0 220 120" className="w-full h-auto overflow-visible" aria-hidden="true">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={gradColors.start} />
            <stop offset="100%" stopColor={gradColors.end} />
          </linearGradient>
        </defs>

        {ticks.map((t) => (
          <line
            key={t.i}
            x1={t.x1}
            y1={t.y1}
            x2={t.x2}
            y2={t.y2}
            stroke={t.major ? 'var(--color-chart-muted)' : 'var(--color-outline-variant)'}
            strokeWidth={t.major ? 1.8 : 1.1}
            strokeLinecap="round"
          />
        ))}

        <path
          d={`M ${cx - arcR} ${cy} A ${arcR} ${arcR} 0 0 1 ${cx + arcR} ${cy}`}
          fill="none"
          stroke="var(--color-surface-container)"
          strokeWidth="12"
          strokeLinecap="round"
        />

        {clamped > 0 && (
          <path
            d={`M ${cx - arcR} ${cy} A ${arcR} ${arcR} 0 0 1 ${cx + arcR} ${cy}`}
            fill="none"
            stroke={`url(#${gradId})`}
            strokeWidth="12"
            strokeLinecap="round"
            strokeDasharray={arcLen}
            strokeDashoffset={dashOffset}
            className="transition-[stroke-dashoffset] duration-700 ease-out"
          />
        )}

        <text
          x={cx}
          y={cy - 18}
          textAnchor="middle"
          fill="var(--color-on-surface)"
          fontSize={size === 'sm' ? '20' : '24'}
          fontWeight="700"
          fontFamily="JetBrains Mono, ui-monospace, monospace"
        >
          {valueText}
        </text>
        <text
          x={cx}
          y={cy - 1}
          textAnchor="middle"
          fill="var(--color-outline)"
          fontSize="10.5"
          fontWeight="600"
          fontFamily="Be Vietnam Pro, sans-serif"
        >
          {sublabel}
        </text>
      </svg>
    </div>
  )
}
