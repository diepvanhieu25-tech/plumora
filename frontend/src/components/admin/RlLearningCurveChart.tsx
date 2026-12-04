import { useState } from 'react'
import { TrendingUp } from 'lucide-react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ComposedChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { CHART_AXIS_TICK, CHART_COLORS, CHART_GRID_PROPS } from '../ui/chartTheme'
import { ChartTooltipCard } from '../ui/ChartTooltipCard'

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

interface ChartCurvePoint {
  step: number
  stepLabel: string
  reward: number
  completionPct: number | null
  completion_rate?: number
  critic_r2?: number
}

type CurveViewMode = 'reward_completion' | 'critic_r2'

export function RlLearningCurveChart({
  versionTag,
  trainingHistory,
}: RlLearningCurveChartProps) {
  const rawPoints = Array.isArray(trainingHistory?.points)
    ? (trainingHistory.points as LearningCurvePoint[])
    : []

  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null)
  const [viewMode, setViewMode] = useState<CurveViewMode>('reward_completion')

  if (rawPoints.length < 2) {
    return (
      <div
        className="pl-surface-card p-6"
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

  const chartData: ChartCurvePoint[] = rawPoints.map((p) => {
    const step = Number(p.step ?? 0)
    return {
      step,
      stepLabel: step >= 1000 ? `${Math.round(step / 1000)}k` : `${step}`,
      reward: Number(p.reward ?? 0),
      completionPct:
        p.completion_rate !== undefined
          ? Math.round(Number(p.completion_rate) * 1000) / 10
          : null,
      completion_rate: p.completion_rate,
      critic_r2: p.critic_r2,
    }
  })

  const maxR = Math.max(...chartData.map((p) => p.reward))
  const hasCompletion = chartData.some((p) => p.completionPct !== null)
  const hasR2 = chartData.some((p) => p.critic_r2 !== undefined)
  const lastCompletion = [...chartData].reverse().find((p) => p.completionPct !== null)?.completionPct
  const lastR2 = [...chartData].reverse().find((p) => p.critic_r2 !== undefined)?.critic_r2
  const activePt = hoveredIdx !== null ? chartData[hoveredIdx] ?? null : null
  const activeView = viewMode === 'critic_r2' && hasR2 ? 'critic_r2' : 'reward_completion'

  return (
    <div
      className="pl-surface-card p-6 relative space-y-4"
      data-testid="admin-rl-learning-curve"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-primary" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-on-surface">
              Đường cong Huấn luyện (Learning Curve) — {versionTag}
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono tabular-nums">
            <span className="px-2.5 py-0.5 rounded-full bg-[#E3F2FD] text-[#0D62AB] font-semibold">
              Max Reward: {maxR.toFixed(2)}
            </span>
            {lastCompletion != null && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#E4F7EB] text-[#15803D] font-semibold">
                Hoàn thành: {lastCompletion.toFixed(1)}%
              </span>
            )}
            {lastR2 !== undefined && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#F3F8F5] text-on-surface-variant font-semibold">
                Critic R²: {lastR2.toFixed(3)}
              </span>
            )}
          </div>
        </div>

        {hasR2 && (
          <div
            className="inline-flex items-center rounded-full bg-[#F1F6F3] p-1 border border-[#E4EFE9] text-[11px] font-semibold"
            role="group"
            aria-label="Chọn chỉ số đường cong huấn luyện"
          >
            <button
              type="button"
              onClick={() => setViewMode('reward_completion')}
              className={`px-3 py-1 rounded-full transition-colors cursor-pointer ${
                activeView === 'reward_completion'
                  ? 'bg-[#143C29] text-white shadow-2xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Reward &amp; Hoàn thành
            </button>
            <button
              type="button"
              onClick={() => setViewMode('critic_r2')}
              className={`px-3 py-1 rounded-full transition-colors cursor-pointer ${
                activeView === 'critic_r2'
                  ? 'bg-[#143C29] text-white shadow-2xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Critic R²
            </button>
          </div>
        )}
      </div>

      {activeView === 'reward_completion' ? (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-4 text-[11px] font-medium text-on-surface-variant">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#158AE2]" />
              <span>Reward trung bình (trục trái)</span>
            </span>
            {hasCompletion && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#28B857]" />
                <span>Tỷ lệ hoàn thành % (trục phải)</span>
              </span>
            )}
          </div>

          <div
            className="w-full h-[225px] rounded-2xl bg-[#F8FBF9] px-2 pt-3 pb-1"
            role="img"
            aria-label={`Biểu đồ Learning Curve cho ${versionTag}`}
          >
            <ResponsiveContainer width="100%" height={214} initialDimension={{ width: 520, height: 214 }}>
              <ComposedChart data={chartData} margin={{ top: 10, right: hasCompletion ? 6 : 16, left: -10, bottom: 4 }}>
                <defs>
                  <linearGradient id="curveWaterGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={CHART_COLORS.water} stopOpacity={0.28} />
                    <stop offset="95%" stopColor={CHART_COLORS.water} stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="curveSproutGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={CHART_COLORS.sprout} stopOpacity={0.24} />
                    <stop offset="95%" stopColor={CHART_COLORS.sprout} stopOpacity={0.01} />
                  </linearGradient>
                </defs>

                <CartesianGrid {...CHART_GRID_PROPS} vertical strokeOpacity={0.6} />
                <XAxis
                  dataKey="stepLabel"
                  axisLine={false}
                  tickLine={false}
                  tick={CHART_AXIS_TICK}
                />
                <YAxis
                  yAxisId="reward"
                  axisLine={false}
                  tickLine={false}
                  tick={CHART_AXIS_TICK}
                  tickFormatter={(v) => Number(v).toFixed(1)}
                />
                {hasCompletion && (
                  <YAxis
                    yAxisId="completion"
                    orientation="right"
                    domain={[0, 100]}
                    axisLine={false}
                    tickLine={false}
                    tick={CHART_AXIS_TICK}
                    tickFormatter={(v) => `${v}%`}
                    width={40}
                  />
                )}
                <Tooltip
                  wrapperStyle={{ zIndex: 30 }}
                  content={
                    <ChartTooltipCard
                      labelFormatter={(_lbl, pl) => {
                        const step = (pl[0]?.payload as ChartCurvePoint | undefined)?.step
                        return step !== undefined ? `Bước ${step.toLocaleString()} steps` : ''
                      }}
                      valueFormatter={(val, name) => {
                        if (name === 'completionPct' || name === 'Hoàn thành') {
                          return [`${Number(val ?? 0).toFixed(1)}%`, 'Hoàn thành']
                        }
                        return [`${Number(val ?? 0).toFixed(2)}`, 'Reward']
                      }}
                    />
                  }
                />
                {hasCompletion && (
                  <Area
                    yAxisId="completion"
                    type="monotone"
                    dataKey="completionPct"
                    name="Hoàn thành"
                    stroke={CHART_COLORS.sprout}
                    strokeWidth={2.25}
                    fill="url(#curveSproutGrad)"
                    dot={{ r: 3.25, fill: '#FFFFFF', stroke: CHART_COLORS.sprout, strokeWidth: 2 }}
                    activeDot={{ r: 5, fill: '#FFFFFF', stroke: CHART_COLORS.sprout, strokeWidth: 2 }}
                    isAnimationActive={false}
                  />
                )}
                <Area
                  yAxisId="reward"
                  type="monotone"
                  dataKey="reward"
                  name="Reward"
                  stroke={CHART_COLORS.water}
                  strokeWidth={2.35}
                  fill="url(#curveWaterGrad)"
                  isAnimationActive={false}
                  dot={(dotProps) => {
                    const { cx, cy, index } = dotProps
                    if (typeof cx !== 'number' || typeof cy !== 'number') {
                      return <g key={`empty-${index}`} />
                    }
                    const isHovered = hoveredIdx === index
                    return (
                      <g key={`dot-${index}`}>
                        <circle
                          data-curve-dot=""
                          cx={cx}
                          cy={cy}
                          r={isHovered ? 5 : 3.5}
                          fill="#FFFFFF"
                          stroke={isHovered ? CHART_COLORS.sprout : CHART_COLORS.water}
                          strokeWidth={2}
                        />
                        <circle
                          cx={cx}
                          cy={cy}
                          r={10}
                          fill="transparent"
                          className="cursor-pointer"
                          onMouseEnter={() => setHoveredIdx(index)}
                          onMouseLeave={() => setHoveredIdx(null)}
                        />
                      </g>
                    )
                  }}
                  activeDot={{
                    r: 5,
                    fill: '#FFFFFF',
                    stroke: CHART_COLORS.sprout,
                    strokeWidth: 2,
                  }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      ) : (
        <div
          className="w-full h-[225px] rounded-2xl bg-[#F8FBF9] px-2 pt-3 pb-1"
          role="img"
          aria-label={`Biểu đồ Critic R² cho ${versionTag}`}
        >
          <ResponsiveContainer width="100%" height={214} initialDimension={{ width: 520, height: 214 }}>
            <AreaChart data={chartData} margin={{ top: 10, right: 16, left: -10, bottom: 4 }}>
              <defs>
                <linearGradient id="rlR2RechartsFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={CHART_COLORS.sprout} stopOpacity={0.28} />
                  <stop offset="95%" stopColor={CHART_COLORS.sprout} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid {...CHART_GRID_PROPS} vertical strokeOpacity={0.6} />
              <XAxis dataKey="stepLabel" axisLine={false} tickLine={false} tick={CHART_AXIS_TICK} />
              <YAxis
                domain={[0, 1]}
                axisLine={false}
                tickLine={false}
                tick={CHART_AXIS_TICK}
                tickFormatter={(v) => Number(v).toFixed(2)}
              />
              <ReferenceLine
                y={0.9}
                stroke={CHART_COLORS.amber}
                strokeDasharray="4 4"
                strokeWidth={1.5}
                label={{
                  value: 'Ngưỡng 0.90',
                  position: 'insideTopRight',
                  fill: CHART_COLORS.amber,
                  fontSize: 10,
                  fontFamily: 'JetBrains Mono',
                }}
              />
              <Tooltip
                wrapperStyle={{ zIndex: 30 }}
                content={
                  <ChartTooltipCard
                    labelFormatter={(_lbl, pl) => {
                      const step = (pl[0]?.payload as ChartCurvePoint | undefined)?.step
                      return step !== undefined ? `Bước ${step.toLocaleString()} steps` : ''
                    }}
                    valueFormatter={(val) => [`${Number(val ?? 0).toFixed(3)}`, 'Critic R²']}
                  />
                }
              />
              <Area
                type="monotone"
                dataKey="critic_r2"
                name="Critic R²"
                stroke={CHART_COLORS.sprout}
                strokeWidth={2.35}
                fill="url(#rlR2RechartsFill)"
                dot={{ r: 3.5, fill: '#FFFFFF', stroke: CHART_COLORS.sprout, strokeWidth: 2 }}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}

      {activePt && (
        <div
          data-testid="rl-curve-tooltip"
          className="px-3.5 py-2 rounded-xl bg-obsidian text-obsidian-ink border border-obsidian-border text-xs font-mono flex flex-wrap items-center gap-4 tabular-nums"
        >
          <span>Step: <strong>{activePt.step.toLocaleString()}</strong></span>
          <span>Reward: <strong className="text-obsidian-accent">{activePt.reward.toFixed(2)}</strong></span>
          {activePt.completion_rate !== undefined && (
            <span>Completion: <strong>{(activePt.completion_rate * 100).toFixed(1)}%</strong></span>
          )}
          {activePt.critic_r2 !== undefined && (
            <span>Critic R²: <strong>{activePt.critic_r2.toFixed(3)}</strong></span>
          )}
        </div>
      )}
    </div>
  )
}
