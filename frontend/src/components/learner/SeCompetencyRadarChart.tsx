import { useEffect, useRef } from 'react'
import { Radar } from 'lucide-react'
import { runGsapContext } from '../../utils/motion'
import { ProgressBar } from '../ui/ProgressBar'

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
  const containerRef = useRef<HTMLDivElement | null>(null)
  const polyRef = useRef<SVGPolygonElement | null>(null)

  useEffect(() => {
    if (entries.length < 3) return
    return runGsapContext(containerRef.current, (g) => {
      if (polyRef.current) {
        g.from(polyRef.current, {
          scale: 0.25,
          opacity: 0,
          transformOrigin: '120px 110px',
          duration: 0.55,
          ease: 'power2.out',
        })
      }
      const dots = containerRef.current?.querySelectorAll<SVGCircleElement>('[data-radar-dot]')
      if (dots && dots.length > 0) {
        g.from(dots, {
          opacity: 0,
          scale: 0,
          transformOrigin: 'center',
          duration: 0.3,
          stagger: 0.04,
          delay: 0.2,
          ease: 'power2.out',
        })
      }
    })
  }, [entries.length])

  if (entries.length === 0) return null

  const axes = entries.map(([key, val]) => ({
    key,
    label: CLUSTER_LABELS[key] ?? key,
    value: Math.max(0, Math.min(1, Number(val) || 0)),
  }))

  const cx = 145
  const cy = 115
  const maxR = 68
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
      ref={containerRef}
      data-testid="se-competency-radar"
      className="bg-surface-bright rounded-xl border border-outline-variant p-5 space-y-4"
    >
      <div className="flex items-center gap-2.5">
        <Radar className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
        <div>
          <h3 className="text-sm font-headline font-semibold text-on-surface">{title}</h3>
          <p className="text-xs text-on-surface-variant">
            Phân bố năng lực ban đầu theo các cụm SDLC (khởi tạo thận trọng &le; 50% khi suy diễn).
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
        {n >= 3 && (
          <div className="sm:col-span-6 flex justify-center">
            <svg
              viewBox="0 0 290 230"
              className="w-full max-w-[260px] h-auto"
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
                  stroke="var(--color-chart-grid)"
                  strokeWidth="1"
                />
              ))}
              {axes.map((a, idx) => {
                const [x, y] = pointAt(idx, maxR)
                const [lx, ly] = pointAt(idx, maxR + 22)
                return (
                  <g key={a.key}>
                    <line x1={cx} y1={cy} x2={x} y2={y} stroke="var(--color-chart-grid)" strokeWidth="1" />
                    <text
                      x={lx}
                      y={ly}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      className="fill-outline text-[10.5px] font-semibold"
                    >
                      {a.label}
                    </text>
                  </g>
                )
              })}
              <polygon
                ref={polyRef}
                points={polygonPoints}
                fill="var(--color-primary)"
                fillOpacity={0.16}
                stroke="var(--color-primary)"
                strokeWidth="2"
              />
              {axes.map((a, idx) => {
                const [x, y] = pointAt(idx, Math.max(0.08, a.value) * maxR)
                return <circle data-radar-dot key={a.key} cx={x} cy={y} r="3.5" fill="var(--color-primary)" />
              })}
            </svg>
          </div>
        )}

        <div className={n >= 3 ? 'sm:col-span-6 space-y-2.5' : 'sm:col-span-12 space-y-2.5'}>
          {axes.map((a) => {
            const pct = Math.round(a.value * 100)
            return (
              <div key={a.key} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-on-surface">{a.label}</span>
                  <span className="font-mono font-semibold text-primary tabular-nums">{pct}%</span>
                </div>
                <ProgressBar ratio={Math.max(0.04, a.value)} heightClass="h-1.5" />
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
