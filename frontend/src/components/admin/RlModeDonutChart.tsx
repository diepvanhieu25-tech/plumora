interface ModeShareItem {
  mode: string
  count: number
  share_pct?: number
  ratio?: number
}

const MODE_COLORS: Record<string, string> = {
  Learn_New: '#2563EB',
  Spaced_Review: '#D97706',
  Code_Practice: '#146C43',
  Deep_Probe: '#4F46E5',
}

const MODE_LABELS: Record<string, string> = {
  Learn_New: 'Học bài mới (Learn)',
  Deep_Probe: 'Đào sâu 5 tầng',
  Code_Practice: 'Thực hành Code Lab',
  Spaced_Review: 'Ôn tập định kỳ',
}

export function RlModeDonutChart({ items }: { items: ModeShareItem[] }) {
  const total = items.reduce((acc, i) => acc + i.count, 0)
  const r = 42
  const circ = 2 * Math.PI * r

  const arcs = items.reduce<{
    offset: number
    list: Array<ModeShareItem & { share_pct: number; dash: number; startDeg: number; color: string }>
  }>(
    (acc, item) => {
      const ratio = total > 0 ? item.count / total : 0
      const pct = item.share_pct ?? Math.round((item.ratio ?? ratio) * 100)
      const dash = ratio * circ
      const startDeg = -90 + (acc.offset / Math.max(1, total)) * 360
      acc.list.push({
        ...item,
        share_pct: pct,
        dash,
        startDeg,
        color: MODE_COLORS[item.mode] ?? '#64748B',
      })
      acc.offset += item.count
      return acc
    },
    { offset: 0, list: [] },
  ).list

  const topShare = arcs[0] ? Math.round(arcs[0].share_pct) : 0

  return (
    <div className="flex flex-col sm:flex-row items-center gap-5 pt-1">
      <svg viewBox="0 0 116 116" className="w-28 h-28 shrink-0" aria-hidden="true">
        <circle cx="58" cy="58" r={r} fill="none" stroke="#E2E8F0" strokeWidth="16" />
        {arcs.map((seg) => (
          <circle
            key={seg.mode}
            cx="58"
            cy="58"
            r={r}
            fill="none"
            stroke={seg.color}
            strokeWidth="16"
            strokeDasharray={`${seg.dash} ${circ}`}
            transform={`rotate(${seg.startDeg} 58 58)`}
          />
        ))}
        <text
          x="58"
          y="62"
          textAnchor="middle"
          fill="#0F172A"
          fontSize="15"
          fontWeight="700"
          fontFamily="JetBrains Mono"
        >
          {total > 0 ? `${topShare}%` : '0%'}
        </text>
      </svg>

      <div className="flex-1 w-full space-y-2 text-xs">
        {arcs.map((seg) => (
          <div key={seg.mode} className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 font-semibold text-on-surface">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: seg.color }}
              />
              <span>{MODE_LABELS[seg.mode] ?? seg.mode}</span>
            </span>
            <span className="font-mono text-on-surface-variant tabular-nums">
              {seg.count} ({seg.share_pct}%)
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

export function CircularGaugeRing({
  ratio,
  label,
  color = '#2563EB',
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
    <svg viewBox="0 0 64 64" className="w-12 h-12 shrink-0" aria-hidden="true">
      <circle cx="32" cy="32" r={r} fill="none" stroke="#E2E8F0" strokeWidth="7" />
      <circle
        cx="32"
        cy="32"
        r={r}
        fill="none"
        stroke={color}
        strokeWidth="7"
        strokeDasharray={circ}
        strokeDashoffset={offset}
        strokeLinecap="round"
        transform="rotate(-90 32 32)"
      />
      <text
        x="32"
        y="36"
        textAnchor="middle"
        fill="#0F172A"
        fontSize="11"
        fontWeight="700"
        fontFamily="JetBrains Mono"
      >
        {label}
      </text>
    </svg>
  )
}
