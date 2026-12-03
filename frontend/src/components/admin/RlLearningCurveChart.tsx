import { useEffect, useRef, useState } from 'react'
import { TrendingUp } from 'lucide-react'
import { runGsapContext } from '../../utils/motion'

interface LearningCurvePoint {
  step: number
  reward?: number
  completion_rate?: number
  critic_r2?: number
}

interface RlLearningCurveChartProps {
  versionTag: string
  trainingHistory?: Record<string, unknown>
}

export function RlLearningCurveChart({
  versionTag,
  trainingHistory,
}: RlLearningCurveChartProps) {
  const rawPoints = Array.isArray(trainingHistory?.points)
    ? (trainingHistory.points as LearningCurvePoint[])
    : []

  const chartRef = useRef<HTMLDivElement | null>(null)
  const lineRef = useRef<SVGPolylineElement | null>(null)
  const areaRef = useRef<SVGPolygonElement | null>(null)
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null)

  useEffect(() => {
    if (rawPoints.length < 2) return
    return runGsapContext(chartRef.current, (g) => {
      const line = lineRef.current
      if (line) {
        const totalLen = typeof line.getTotalLength === 'function' ? line.getTotalLength() : 600
        g.set(line, { strokeDasharray: totalLen, strokeDashoffset: totalLen })
        g.to(line, {
          strokeDashoffset: 0,
          duration: 0.75,
          ease: 'power2.out',
        })
      }
      if (areaRef.current) {
        g.from(areaRef.current, { opacity: 0, duration: 0.6, delay: 0.15, ease: 'power1.out' })
      }
      const dots = chartRef.current?.querySelectorAll<SVGCircleElement>('[data-curve-dot]')
      if (dots && dots.length > 0) {
        g.from(dots, {
          opacity: 0,
          scale: 0,
          transformOrigin: 'center',
          duration: 0.28,
          stagger: Math.min(0.03, 0.45 / dots.length),
          delay: 0.25,
          ease: 'power2.out',
        })
      }
    })
  }, [rawPoints.length, versionTag])

  if (rawPoints.length < 2) {
    return (
      <div
        className="rounded-xl border border-outline-variant bg-surface-bright p-5"
        data-testid="admin-rl-learning-curve"
      >
        <div className="flex items-center gap-2">
          <TrendingUp className="h-4 w-4 text-primary" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-on-surface">
            Đường cong Huấn luyện (Learning Curve) — {versionTag}
          </h3>
        </div>
        <p className="mt-2 text-xs text-outline leading-relaxed">
          Checkpoint cơ sở hiện tại chưa đính kèm chuỗi lịch sử timesteps (`training_history.json`).
          Khi huấn luyện CleanRL Maskable PPO v5.0 (300k–500k steps), biểu đồ Reward &amp; Completion sẽ
          hiển thị tự động tại đây.
        </p>
      </div>
    )
  }

  const rewards = rawPoints.map((p) => Number(p.reward ?? 0))
  const minR = Math.min(...rewards)
  const maxR = Math.max(...rewards)
  const midR = (minR + maxR) / 2
  const span = Math.max(1e-4, maxR - minR)

  const w = 560
  const h = 180
  const padLeft = 44
  const padRight = 18
  const padTop = 18
  const padBottom = 26

  const pts = rawPoints.map((p, idx) => {
    const x = padLeft + (idx / (rawPoints.length - 1)) * (w - padLeft - padRight)
    const y = h - padBottom - ((Number(p.reward ?? 0) - minR) / span) * (h - padTop - padBottom)
    return { x, y, raw: p }
  })

  const coords = pts.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' ')
  const areaCoords = `${pts[0].x.toFixed(1)},${h - padBottom} ${coords} ${pts[pts.length - 1].x.toFixed(1)},${h - padBottom}`
  const activePt = hoveredIdx !== null ? pts[hoveredIdx] : null

  return (
    <div
      ref={chartRef}
      className="rounded-xl border border-outline-variant bg-surface-bright p-5 relative"
      data-testid="admin-rl-learning-curve"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <TrendingUp className="h-4 w-4 text-primary" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-on-surface">
            Đường cong Huấn luyện (Learning Curve) — {versionTag}
          </h3>
        </div>
        <span className="text-xs font-mono text-outline tabular-nums">
          {rawPoints.length} mốc · Max Reward: {maxR.toFixed(2)}
        </span>
      </div>

      <div className="relative">
        <svg
          viewBox={`0 0 ${w} ${h}`}
          className="h-44 w-full rounded-lg bg-surface-container-low border border-outline-variant/60"
          role="img"
          aria-label={`Biểu đồ Learning Curve cho ${versionTag}`}
        >
          <defs>
            <linearGradient id="rlCurveArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#146C43" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#146C43" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* Horizontal Gridlines + Y Labels */}
          {[
            { val: maxR, y: padTop },
            { val: midR, y: (padTop + h - padBottom) / 2 },
            { val: minR, y: h - padBottom },
          ].map((tick, idx) => (
            <g key={idx}>
              <line
                x1={padLeft}
                y1={tick.y}
                x2={w - padRight}
                y2={tick.y}
                stroke="#DCD8CD"
                strokeDasharray="3 3"
                strokeWidth="1"
              />
              <text
                x={padLeft - 6}
                y={tick.y + 3}
                textAnchor="end"
                className="fill-[#5C6860] text-[9px] font-mono tabular-nums"
              >
                {tick.val.toFixed(1)}
              </text>
            </g>
          ))}

          {/* X-Axis Start / End Step Labels */}
          <text
            x={padLeft}
            y={h - 7}
            textAnchor="start"
            className="fill-[#5C6860] text-[9px] font-mono tabular-nums"
          >
            {rawPoints[0].step.toLocaleString()} steps
          </text>
          <text
            x={w - padRight}
            y={h - 7}
            textAnchor="end"
            className="fill-[#5C6860] text-[9px] font-mono tabular-nums"
          >
            {rawPoints[rawPoints.length - 1].step.toLocaleString()} steps
          </text>

          <polygon ref={areaRef} fill="url(#rlCurveArea)" points={areaCoords} />

          <polyline
            ref={lineRef}
            fill="none"
            stroke="#146C43"
            strokeWidth="2.5"
            strokeLinejoin="round"
            strokeLinecap="round"
            points={coords}
          />

          {pts.map((pt, idx) => (
            <g key={pt.raw.step}>
              <circle
                data-curve-dot
                cx={pt.x}
                cy={pt.y}
                r={hoveredIdx === idx ? 5 : 3.2}
                fill={hoveredIdx === idx ? '#D97706' : '#146C43'}
                stroke="#FFFFFF"
                strokeWidth="1.5"
              />
              <circle
                cx={pt.x}
                cy={pt.y}
                r="10"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
              />
            </g>
          ))}
        </svg>

        {activePt && (
          <div
            data-testid="rl-curve-tooltip"
            className="mt-2 px-3 py-2 rounded-lg bg-obsidian text-obsidian-ink border border-obsidian-border text-xs font-mono flex flex-wrap items-center gap-4 tabular-nums"
          >
            <span>Step: <strong>{activePt.raw.step.toLocaleString()}</strong></span>
            <span>Reward: <strong className="text-obsidian-accent">{Number(activePt.raw.reward ?? 0).toFixed(2)}</strong></span>
            {activePt.raw.completion_rate !== undefined && (
              <span>Completion: <strong>{(activePt.raw.completion_rate * 100).toFixed(1)}%</strong></span>
            )}
            {activePt.raw.critic_r2 !== undefined && (
              <span>Critic R²: <strong>{activePt.raw.critic_r2.toFixed(3)}</strong></span>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
