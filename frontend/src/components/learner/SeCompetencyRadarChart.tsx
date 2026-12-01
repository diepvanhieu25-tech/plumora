import { Radar } from 'lucide-react'

interface SeCompetencyRadarChartProps {
  radar: Record<string, number>
  title?: string
}

const CLUSTER_LABELS: Record<string, string> = {
  backend: 'Backend',
  frontend: 'Frontend',
  devops: 'DevOps',
  data_engineering: 'Data Eng',
  testing_qa: 'Testing/QA',
  core: 'Nền tảng SE',
}

export function SeCompetencyRadarChart({
  radar,
  title = 'Biểu đồ Năng lực Kỹ sư Phần mềm (SE Radar)',
}: SeCompetencyRadarChartProps) {
  const entries = Object.entries(radar)
  if (entries.length === 0) return null

  const axes = entries.map(([key, val]) => ({
    key,
    label: CLUSTER_LABELS[key] ?? key,
    value: Math.max(0, Math.min(1, Number(val) || 0)),
  }))

  const cx = 120
  const cy = 110
  const maxR = 72
  const n = axes.length

  function pointAt(idx: number, radius: number): [number, number] {
    const angle = (Math.PI * 2 * idx) / Math.max(1, n) - Math.PI / 2
    return [cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)]
  }

  const polygonPoints =
    n >= 3
      ? axes
          .map((a, idx) => {
            const [x, y] = pointAt(idx, Math.max(0.08, a.value) * maxR)
            return `${x.toFixed(1)},${y.toFixed(1)}`
          })
          .join(' ')
      : ''

  return (
    <div
      data-testid="se-competency-radar"
      className="bg-white rounded-2xl border border-outline-variant/50 p-5 space-y-4"
    >
      <div className="flex items-center gap-2">
        <div className="w-8 h-8 rounded-lg bg-primary-container text-primary flex items-center justify-center shrink-0">
          <Radar className="w-4 h-4" aria-hidden="true" />
        </div>
        <div>
          <h3 className="text-sm font-headline font-bold text-on-surface">{title}</h3>
          <p className="text-[11px] text-on-surface-variant">
            Phân bố năng lực ban đầu theo các cụm SDLC (khởi tạo thận trọng &le; 50% khi suy diễn).
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
        {n >= 3 && (
          <div className="sm:col-span-6 flex justify-center">
            <svg
              viewBox="0 0 240 220"
              className="w-56 h-52 overflow-visible"
              role="img"
              aria-label={title}
            >
              {[0.25, 0.5, 0.75, 1.0].map((ring) => (
                <polygon
                  key={ring}
                  points={axes
                    .map((_, idx) => {
                      const [x, y] = pointAt(idx, ring * maxR)
                      return `${x.toFixed(1)},${y.toFixed(1)}`
                    })
                    .join(' ')}
                  fill="none"
                  stroke="#E2E8F0"
                  strokeWidth="1"
                />
              ))}
              {axes.map((a, idx) => {
                const [x, y] = pointAt(idx, maxR)
                const [lx, ly] = pointAt(idx, maxR + 20)
                return (
                  <g key={a.key}>
                    <line x1={cx} y1={cy} x2={x} y2={y} stroke="#CBD5E1" strokeWidth="1" />
                    <text
                      x={lx}
                      y={ly}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      className="fill-slate-600 text-[10px] font-semibold"
                    >
                      {a.label}
                    </text>
                  </g>
                )
              })}
              <polygon
                points={polygonPoints}
                fill="rgba(22, 163, 74, 0.22)"
                stroke="#15803D"
                strokeWidth="2"
              />
              {axes.map((a, idx) => {
                const [x, y] = pointAt(idx, Math.max(0.08, a.value) * maxR)
                return <circle key={a.key} cx={x} cy={y} r="3.5" fill="#15803D" />
              })}
            </svg>
          </div>
        )}

        <div className={n >= 3 ? 'sm:col-span-6 space-y-2' : 'sm:col-span-12 space-y-2'}>
          {axes.map((a) => {
            const pct = Math.round(a.value * 100)
            return (
              <div key={a.key} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-on-surface">{a.label}</span>
                  <span className="font-mono font-bold text-primary tabular-nums">{pct}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-surface-container-high overflow-hidden">
                  <div
                    className="h-full rounded-full bg-primary transition-all duration-300"
                    style={{ width: `${Math.max(4, pct)}%` }}
                  />
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
