import { TrendingUp } from 'lucide-react'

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

  if (rawPoints.length < 2) {
    return (
      <div
        className="rounded-xl border border-stone-200 bg-white p-5"
        data-testid="admin-rl-learning-curve"
      >
        <div className="flex items-center gap-2">
          <TrendingUp className="h-4 w-4 text-emerald-700" />
          <h3 className="text-sm font-semibold text-stone-900">
            Đường cong Huấn luyện (Learning Curve) — {versionTag}
          </h3>
        </div>
        <p className="mt-2 text-xs text-stone-500">
          Checkpoint cơ sở hiện tại chưa đính kèm chuỗi lịch sử timesteps (`training_history.json`).
          Khi huấn luyện CleanRL Maskable PPO v5.0 (300k–500k steps), biểu đồ Reward & Completion sẽ
          hiển thị tự động tại đây.
        </p>
      </div>
    )
  }

  const rewards = rawPoints.map((p) => Number(p.reward ?? 0))
  const minR = Math.min(...rewards)
  const maxR = Math.max(...rewards)
  const span = Math.max(1e-4, maxR - minR)
  const w = 520
  const h = 150
  const pad = 20

  const coords = rawPoints
    .map((p, idx) => {
      const x = pad + (idx / (rawPoints.length - 1)) * (w - pad * 2)
      const y = h - pad - ((Number(p.reward ?? 0) - minR) / span) * (h - pad * 2)
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')

  return (
    <div
      className="rounded-xl border border-stone-200 bg-white p-5"
      data-testid="admin-rl-learning-curve"
    >
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <TrendingUp className="h-4 w-4 text-emerald-700" />
          <h3 className="text-sm font-semibold text-stone-900">
            Đường cong Huấn luyện (Learning Curve) — {versionTag}
          </h3>
        </div>
        <span className="text-xs text-stone-500">
          {rawPoints.length} mốc • Max Reward: {maxR.toFixed(2)}
        </span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="h-40 w-full rounded-lg bg-stone-50">
        <polyline
          fill="none"
          stroke="#15803D"
          strokeWidth="2.5"
          strokeLinejoin="round"
          points={coords}
        />
      </svg>
    </div>
  )
}
