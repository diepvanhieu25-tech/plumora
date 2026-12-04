import { useId, useState } from 'react'
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { CHART_COLORS } from '../ui/chartTheme'
import { ChartTooltipCard } from '../ui/ChartTooltipCard'

interface ModeShareItem {
  mode: string
  count: number
  share_pct?: number
  ratio?: number
}

const MODE_COLORS: Record<string, string> = {
  Learn_New: CHART_COLORS.water,
  Spaced_Review: '#E08A2E',
  Code_Practice: CHART_COLORS.sprout,
  Deep_Probe: '#2FB5E8',
}

const MODE_GRADIENTS: Record<string, string> = {
  Learn_New: 'donutWaterGrad',
  Spaced_Review: 'donutAmberGrad',
  Code_Practice: 'donutSproutGrad',
  Deep_Probe: 'donutSkyGrad',
}

const MODE_LABELS: Record<string, string> = {
  Learn_New: 'Học bài mới (Learn)',
  Deep_Probe: 'Đào sâu 5 tầng',
  Code_Practice: 'Thực hành Code Lab',
  Spaced_Review: 'Ôn tập định kỳ',
}

export function RlModeDonutChart({ items }: { items: ModeShareItem[] }) {
  const total = items.reduce((acc, i) => acc + i.count, 0)
  const [hoveredMode, setHoveredMode] = useState<string | null>(null)

  const segments = items.map((item) => {
    const ratio = total > 0 ? item.count / total : 0
    const pct = item.share_pct ?? Math.round((item.ratio ?? ratio) * 1000) / 10
    return {
      ...item,
      label: MODE_LABELS[item.mode] ?? item.mode,
      share_pct: pct,
      color: MODE_COLORS[item.mode] ?? '#64748B',
      fillUrl: MODE_GRADIENTS[item.mode] ? `url(#${MODE_GRADIENTS[item.mode]})` : '#64748B',
    }
  })

  const hoveredSeg = hoveredMode ? segments.find((s) => s.mode === hoveredMode) : null
  const activeCenterSeg = hoveredSeg ?? segments[0] ?? null
  const centerPct = activeCenterSeg ? Math.round(activeCenterSeg.share_pct) : 0

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6 pt-1">
      <div className="relative w-[148px] h-[148px] shrink-0">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-2 rounded-full border border-dashed border-[#DCE8E2]"
        />
        <ResponsiveContainer width={148} height={148} initialDimension={{ width: 148, height: 148 }}>
          <PieChart>
            <defs>
              <linearGradient id="donutWaterGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#38BDF8" />
                <stop offset="100%" stopColor="#0D7AE0" />
              </linearGradient>
              <linearGradient id="donutSproutGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#6EE7B7" />
                <stop offset="100%" stopColor="#1FA356" />
              </linearGradient>
              <linearGradient id="donutSkyGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#7DD3FC" />
                <stop offset="100%" stopColor="#0284C7" />
              </linearGradient>
              <linearGradient id="donutAmberGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#FBBF24" />
                <stop offset="100%" stopColor="#D97706" />
              </linearGradient>
            </defs>
            <Pie
              data={
                total > 0
                  ? segments
                  : [{ mode: 'empty', label: 'Chưa có', count: 1, share_pct: 0, fillUrl: '#E8F1EC', color: '#E8F1EC' }]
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
              isAnimationActive={false}
              onMouseEnter={(_data, idx) => {
                const seg = segments[idx]
                if (seg) setHoveredMode(seg.mode)
              }}
              onMouseLeave={() => setHoveredMode(null)}
            >
              {(total > 0 ? segments : [{ mode: 'empty', fillUrl: '#E8F1EC' }]).map((seg) => (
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
          <span className="font-mono text-lg font-bold text-[#0C2218] tabular-nums leading-none">
            {total > 0 ? `${centerPct}%` : '0%'}
          </span>
          <span className="mt-1 text-[10px] font-medium text-outline truncate max-w-[78px]">
            {hoveredSeg ? hoveredSeg.mode.replace('_', ' ') : total > 0 ? `Tổng ${total}` : 'Chưa có'}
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
                isHighlighted ? 'bg-[#ECF6F0]' : 'hover:bg-[#F4F8F6]'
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
              <div className="h-1.5 w-full rounded-full bg-[#EDF4F0] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.max(0, Math.min(100, seg.share_pct))}%`,
                    background: `linear-gradient(90deg, ${seg.color}, ${seg.color}CC)`,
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
      ? { start: '#FDA4AF', end: '#E11D48' }
      : tone === 'water'
        ? { start: '#53C6FF', end: '#0D7AE0' }
        : { start: '#6EE7B7', end: '#1FA356' }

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
            stroke={t.major ? '#9BB8AE' : '#D5E4DC'}
            strokeWidth={t.major ? 1.8 : 1.1}
            strokeLinecap="round"
          />
        ))}

        <path
          d={`M ${cx - arcR} ${cy} A ${arcR} ${arcR} 0 0 1 ${cx + arcR} ${cy}`}
          fill="none"
          stroke="#E6F0EA"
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
          />
        )}

        <text
          x={cx}
          y={cy - 18}
          textAnchor="middle"
          fill="#0C2218"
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
          fill="#567063"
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

export function CircularGaugeRing({
  ratio,
  label,
  color = '#158AE2',
}: {
  ratio: number
  label: string
  color?: string
}) {
  const clamped = Math.max(0, Math.min(1, ratio))
  const r = 24
  const circ = 2 * Math.PI * r
  const offset = circ * (1 - clamped)

  return (
    <svg viewBox="0 0 64 64" className="w-13 h-13 shrink-0" aria-hidden="true">
      <circle cx="32" cy="32" r={r} fill="none" stroke="#E3F2FD" strokeWidth="5" />
      <circle
        cx="32"
        cy="32"
        r={r}
        fill="none"
        stroke={color}
        strokeWidth="5"
        strokeDasharray={circ}
        strokeDashoffset={offset}
        strokeLinecap="round"
        transform="rotate(-90 32 32)"
      />
      <text
        x="32"
        y="36"
        textAnchor="middle"
        fill="#0C2218"
        fontSize="11"
        fontWeight="700"
        fontFamily="JetBrains Mono"
      >
        {label}
      </text>
    </svg>
  )
}
