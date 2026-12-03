import { useMemo, useState } from 'react'

export interface InteractiveEbbinghausCurveProps {
  theme?: 'dark' | 'light'
}

const W = 560
const H = 260
const PAD = { top: 24, right: 20, bottom: 38, left: 42 }
const PLOT_W = W - PAD.left - PAD.right
const PLOT_H = H - PAD.top - PAD.bottom
const MAX_DAYS = 21

function xPos(day: number): number {
  return PAD.left + (day / MAX_DAYS) * PLOT_W
}

function yPos(r: number): number {
  return PAD.top + (1 - Math.max(0, Math.min(1, r))) * PLOT_H
}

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

export function InteractiveEbbinghausCurve({ theme = 'dark' }: InteractiveEbbinghausCurveProps) {
  const [stabilityDays, setStabilityDays] = useState<number>(3.5)
  const [inspectDay, setInspectDay] = useState<number>(10)

  const { noReviewPath, spacedPath } = useMemo(() => {
    const steps = 105
    const rawPts: string[] = []
    const spacedPts: string[] = []
    for (let i = 0; i <= steps; i++) {
      const d = (i / steps) * MAX_DAYS
      rawPts.push(`${i === 0 ? 'M' : 'L'}${xPos(d).toFixed(1)},${yPos(retentionAt(d, stabilityDays, false)).toFixed(1)}`)
      spacedPts.push(`${i === 0 ? 'M' : 'L'}${xPos(d).toFixed(1)},${yPos(retentionAt(d, stabilityDays, true)).toFixed(1)}`)
    }
    return { noReviewPath: rawPts.join(' '), spacedPath: spacedPts.join(' ') }
  }, [stabilityDays])

  const rNoReview = retentionAt(inspectDay, stabilityDays, false)
  const rSpaced = retentionAt(inspectDay, stabilityDays, true)
  const isDark = theme === 'dark'

  return (
    <div
      data-testid="interactive-ebbinghaus-curve"
      className={`rounded-xl border p-4 sm:p-5 space-y-3 ${
        isDark
          ? 'bg-obsidian-surface border-obsidian-border text-obsidian-ink'
          : 'bg-surface-bright border-outline-variant text-on-surface'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="font-mono font-medium text-obsidian-accent">
          R(t) = e^(-t / S) · Mô phỏng trí nhớ
        </div>
        <div className="flex items-center gap-3 font-mono tabular-nums">
          <span className={isDark ? 'text-obsidian-muted' : 'text-on-surface-variant'}>
            Ngày {inspectDay}:
          </span>
          <span className="text-tertiary font-semibold">
            Không ôn {Math.round(rNoReview * 100)}%
          </span>
          <span className="text-obsidian-accent font-semibold">
            Ôn đúng hạn {Math.round(rSpaced * 100)}%
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto block"
        role="img"
        aria-label="Biểu đồ tương tác đường cong suy giảm trí nhớ Ebbinghaus khi không ôn tập và khi ôn tập ngắt quãng"
      >
        {[0.25, 0.5, 0.75, 1.0].map((v) => (
          <g key={v}>
            <line
              x1={PAD.left}
              y1={yPos(v)}
              x2={W - PAD.right}
              y2={yPos(v)}
              stroke={isDark ? '#24302A' : '#E2E8E2'}
              strokeDasharray={v === 0.75 ? '4 4' : undefined}
            />
            <text
              x={PAD.left - 8}
              y={yPos(v) + 4}
              textAnchor="end"
              fontSize="10"
              fill={isDark ? '#98AAA0' : '#5E6D63'}
              fontFamily="JetBrains Mono, monospace"
            >
              {Math.round(v * 100)}%
            </text>
          </g>
        ))}

        {[0, 3, 8, 15, 21].map((d) => (
          <text
            key={d}
            x={xPos(d)}
            y={H - 12}
            textAnchor="middle"
            fontSize="10"
            fill={isDark ? '#98AAA0' : '#5E6D63'}
            fontFamily="JetBrains Mono, monospace"
          >
            N{d}
          </text>
        ))}

        <path
          d={noReviewPath}
          fill="none"
          stroke="#D97706"
          strokeWidth="2"
          strokeDasharray="5 4"
        />
        <path
          d={spacedPath}
          fill="none"
          stroke="#10B981"
          strokeWidth="2.5"
        />

        {[3, 8, 15].map((rDay) => (
          <circle
            key={rDay}
            cx={xPos(rDay)}
            cy={yPos(1.0)}
            r="4"
            fill="#10B981"
            stroke={isDark ? '#0F1412' : '#FFFFFF'}
            strokeWidth="1.5"
          />
        ))}

        <line
          x1={xPos(inspectDay)}
          y1={PAD.top}
          x2={xPos(inspectDay)}
          y2={H - PAD.bottom}
          stroke={isDark ? '#4F6358' : '#94A39B'}
          strokeWidth="1"
          strokeDasharray="3 3"
        />
        <circle cx={xPos(inspectDay)} cy={yPos(rNoReview)} r="4.5" fill="#D97706" />
        <circle cx={xPos(inspectDay)} cy={yPos(rSpaced)} r="5" fill="#10B981" />
      </svg>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-outline-variant/25 text-xs">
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
            className="w-28 accent-primary cursor-pointer"
          />
        </label>
      </div>
    </div>
  )
}
