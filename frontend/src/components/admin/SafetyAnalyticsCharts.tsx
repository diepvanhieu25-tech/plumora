import { useState } from 'react'
import { CheckCircle2, ShieldCheck, TrendingDown, XCircle } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { ModelRegistryItem } from '../../types/admin'
import {
  CHART_ANIMATION,
  CHART_AXIS_TICK,
  CHART_COLORS,
  CHART_GRID_PROPS,
  shouldAnimateChart,
} from '../ui/chartTheme'
import { ChartTooltipCard } from '../ui/ChartTooltipCard'
import { SemiGaugeChart } from './RlModeDonutChart'

interface SafetyAnalyticsChartsProps {
  models: ModelRegistryItem[]
  selectedCandidate: ModelRegistryItem | null
  klMax: number
}

type LollipopMetric = 'kl' | 'reward'

interface LollipopDatum {
  modelId: string
  shortLabel: string
  versionTag: string
  kl: number
  rewardRatio: number
  verdict: 'PASSED' | 'BLOCKED'
  isActive: boolean
  isSelected: boolean
  activeMetric: LollipopMetric
}

interface LollipopShapeProps {
  x?: number
  y?: number
  width?: number
  height?: number
  payload?: LollipopDatum
}

function renderLollipopShape(rawProps: unknown) {
  const { x = 0, y = 0, width = 0, height = 0, payload } =
    (rawProps ?? {}) as LollipopShapeProps
  const cx = x + width / 2
  const bottomY = y + height
  const dotY = height < 2 ? bottomY - 2 : y
  const isActive = Boolean(payload?.isActive)
  const isSelected = Boolean(payload?.isSelected)
  const isPassed = payload?.verdict === 'PASSED'

  const strokeColor = isActive
    ? CHART_COLORS.water
    : isPassed
      ? CHART_COLORS.sprout
      : CHART_COLORS.error
  const stemColor = isActive ? CHART_COLORS.accent : isPassed ? 'var(--color-primary-fixed)' : 'var(--color-error-container)'
  const valueLabel =
    payload?.activeMetric === 'reward'
      ? Number(payload.rewardRatio ?? 1).toFixed(3)
      : Number(payload?.kl ?? 0).toFixed(4)

  return (
    <g>
      {height >= 2 && (
        <line
          x1={cx}
          y1={bottomY}
          x2={cx}
          y2={dotY}
          stroke={stemColor}
          strokeWidth={3}
          strokeLinecap="round"
        />
      )}
      {isSelected && (
        <circle
          cx={cx}
          cy={dotY}
          r={10.5}
          fill="none"
          stroke={strokeColor}
          strokeOpacity={0.28}
          strokeWidth={2}
        />
      )}
      <circle
        cx={cx}
        cy={dotY}
        r={6.5}
        fill={isActive ? CHART_COLORS.water : CHART_COLORS.surfaceBright}
        stroke={strokeColor}
        strokeWidth={2.25}
      />
      <text
        x={cx}
        y={Math.max(12, dotY - 12)}
        textAnchor="middle"
        fill={CHART_COLORS.brand}
        fontSize={9.5}
        fontWeight={600}
        fontFamily="JetBrains Mono, ui-monospace, monospace"
      >
        {valueLabel}
      </text>
    </g>
  )
}

function formatShortVersion(tag: string, idx: number): string {
  if (tag.includes('v6_1_base')) return 'v6.1'
  if (tag.includes('v6_base')) return 'v6_base'
  if (tag.includes('v5_base')) return 'v5_base'
  const parts = tag.split('_')
  const tail = parts[parts.length - 1]
  return tail && tail.length <= 6 ? `#${idx + 1} · ${tail}` : `Phiên #${idx + 1}`
}

export function SafetyAnalyticsCharts({
  models,
  selectedCandidate,
  klMax,
}: SafetyAnalyticsChartsProps) {
  const [metric, setMetric] = useState<LollipopMetric>('kl')

  const chronological = [...models]
    .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
    .slice(-10)

  const lollipopData: LollipopDatum[] = chronological.map((m, idx) => ({
    modelId: m.model_id,
    shortLabel: formatShortVersion(m.version_tag, idx),
    versionTag: m.version_tag,
    kl: Number(m.kl_divergence.toFixed(4)),
    rewardRatio: Number((m.eval_metrics?.mean_reward_ratio_vs_prod ?? 1).toFixed(3)),
    verdict: m.gate_verdict,
    isActive: m.is_active,
    isSelected: selectedCandidate?.model_id === m.model_id,
    activeMetric: metric,
  }))

  const allZeroKl = lollipopData.length > 0 && lollipopData.every((d) => d.kl === 0)
  const maxKl = Math.max(0.0, ...lollipopData.map((d) => d.kl))
  const klDomainMax = Math.max(klMax * 1.25, maxKl * 1.2)

  const minReward = Math.min(0.95, ...lollipopData.map((d) => d.rewardRatio))
  const maxReward = Math.max(1.02, ...lollipopData.map((d) => d.rewardRatio))

  const checks = selectedCandidate
    ? [
        {
          id: 'kl',
          label: 'Ổn định KL',
          ok: selectedCandidate.kl_divergence <= klMax,
        },
        {
          id: 'unmasked',
          label: 'Tiên quyết',
          ok: (selectedCandidate.eval_metrics?.invalid_action_rate_unmasked ?? 0) < 0.05,
        },
        {
          id: 'masked',
          label: 'Lớp bảo vệ',
          ok: (selectedCandidate.eval_metrics?.masked_violation_rate ?? 0) === 0,
        },
        {
          id: 'reward',
          label: 'Hiệu quả',
          ok: (selectedCandidate.eval_metrics?.mean_reward_ratio_vs_prod ?? 1) >= 0.98,
        },
      ]
    : []

  const passedCount = checks.filter((c) => c.ok).length
  const pct = checks.length > 0 ? Math.round((passedCount / checks.length) * 100) : 0
  const gaugeTone =
    selectedCandidate?.gate_verdict === 'PASSED' && passedCount === 4 ? 'sprout' : 'rose'

  return (
    <div
      className="grid grid-cols-1 lg:grid-cols-12 gap-5"
      data-testid="safety-analytics-charts"
    >
      {/* Left: Dual-Metric Lollipop Chart */}
      <div className="lg:col-span-7 pl-surface-card p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TrendingDown className="w-4 h-4 text-secondary" aria-hidden="true" />
            <div>
              <h3 className="text-sm font-bold text-on-surface">
                {metric === 'kl'
                  ? 'Độ lệch Chính sách KL qua các Phiên bản'
                  : 'Hiệu quả So với Bản đang chạy qua các Phiên bản'}
              </h3>
              <p className="text-[11px] text-outline flex flex-wrap items-center gap-2">
                <span>
                  {metric === 'kl'
                    ? 'Độ lệch càng gần 0 càng ổn định so với chính sách gốc; vượt ngưỡng 0.020 sẽ bị chặn.'
                    : 'Mốc gốc (Base = 1.000): bản nền huấn luyện chuẩn hóa về 1.000; Online-RL so sánh trực tiếp trên 200 kịch bản.'}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-primary-container text-primary font-mono text-[10px] font-semibold">
                  {metric === 'kl' ? `Ngưỡng an toàn <= ${klMax.toFixed(3)}` : 'Ngưỡng đạt >= 0.980'}
                </span>
              </p>
            </div>
          </div>

          <div
            className="inline-flex items-center rounded-lg bg-surface-container-low p-1 border border-outline-variant text-[11px] font-semibold"
            role="group"
            aria-label="Chọn chỉ số so sánh các phiên bản AI"
          >
            <button
              type="button"
              onClick={() => setMetric('kl')}
              className={`px-3 py-1 rounded-md transition-colors cursor-pointer ${
                metric === 'kl'
                  ? 'bg-primary text-on-primary'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Độ lệch KL
            </button>
            <button
              type="button"
              onClick={() => setMetric('reward')}
              className={`px-3 py-1 rounded-md transition-colors cursor-pointer ${
                metric === 'reward'
                  ? 'bg-primary text-on-primary'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Hiệu quả vs Prod
            </button>
          </div>
        </div>

        {metric === 'kl' && allZeroKl && (
          <div
            data-testid="kl-all-base-note"
            className="rounded-xl bg-primary-container/45 border border-primary/25 px-3 py-2 text-[11px] text-on-surface-variant"
          >
            Chưa có phiên bản Online-RL tinh chỉnh — các bản nền đều có độ lệch KL ={' '}
            <strong className="font-mono text-primary">0.0000</strong> (an toàn tuyệt đối trong vùng xanh &le;{' '}
            {klMax.toFixed(3)}).
          </div>
        )}

        {lollipopData.length === 0 ? (
          <div className="rounded-xl bg-surface-container-low p-6 text-center text-xs text-outline">
            Chưa có phiên bản AI nào để vẽ biểu đồ.
          </div>
        ) : (
          <div
            className="w-full h-[200px] rounded-2xl bg-background border border-outline-variant/60 px-2 pt-3 pb-1"
            role="img"
            aria-label="Biểu đồ Lollipop kiểm định các phiên bản mô hình AI"
          >
            <ResponsiveContainer width="100%" height={190} initialDimension={{ width: 520, height: 190 }}>
              <BarChart data={lollipopData} margin={{ top: 24, right: 16, left: 2, bottom: 4 }}>
                <CartesianGrid {...CHART_GRID_PROPS} />
                <XAxis
                  dataKey="shortLabel"
                  axisLine={false}
                  tickLine={false}
                  tick={CHART_AXIS_TICK}
                />
                <YAxis
                  domain={
                    metric === 'kl'
                      ? [0, klDomainMax]
                      : [Math.floor((minReward - 0.02) * 100) / 100, Math.ceil((maxReward + 0.01) * 100) / 100]
                  }
                  axisLine={false}
                  tickLine={false}
                  tick={CHART_AXIS_TICK}
                  tickFormatter={(v) => Number(v).toFixed(metric === 'kl' ? 4 : 2)}
                  width={52}
                />
                {metric === 'kl' && (
                  <>
                    <ReferenceArea y1={0} y2={klMax} fill="var(--color-primary-container)" fillOpacity={0.22} />
                    <ReferenceArea y1={klMax} y2={klDomainMax} fill="var(--color-error-container)" fillOpacity={0.22} />
                    <ReferenceLine
                      y={klMax}
                      stroke={CHART_COLORS.amber}
                      strokeDasharray="4 4"
                      strokeWidth={1.5}
                      label={{
                        value: `Ngưỡng ${klMax.toFixed(3)}`,
                        position: 'insideTopRight',
                        fill: CHART_COLORS.amber,
                        fontSize: 10,
                        fontFamily: 'JetBrains Mono',
                      }}
                    />
                  </>
                )}
                {metric === 'reward' && (
                  <ReferenceLine
                    y={0.98}
                    stroke={CHART_COLORS.amber}
                    strokeDasharray="4 4"
                    strokeWidth={1.5}
                    label={{
                      value: 'Ngưỡng 0.980',
                      position: 'insideTopRight',
                      fill: CHART_COLORS.amber,
                      fontSize: 10,
                      fontFamily: 'JetBrains Mono',
                    }}
                  />
                )}
                <Tooltip
                  wrapperStyle={{ zIndex: 30 }}
                  cursor={{ fill: 'var(--color-primary-container)', fillOpacity: 0.45 }}
                  content={
                    <ChartTooltipCard
                      labelFormatter={(_lbl, pl) =>
                        String((pl[0]?.payload as LollipopDatum | undefined)?.versionTag ?? '')
                      }
                      valueFormatter={(_val, _name, entry) => {
                        const d = entry.payload as LollipopDatum | undefined
                        if (!d) return ['--', 'Chỉ số']
                        return [
                          `KL ${d.kl.toFixed(4)} · Hiệu quả ${d.rewardRatio.toFixed(3)}`,
                          d.verdict === 'PASSED' ? 'Đạt chuẩn' : 'Bị chặn',
                        ]
                      }}
                    />
                  }
                />
                <Bar
                  dataKey={metric === 'kl' ? 'kl' : 'rewardRatio'}
                  name={metric === 'kl' ? 'Độ lệch KL' : 'Hiệu quả vs Prod'}
                  shape={renderLollipopShape}
                  isAnimationActive={shouldAnimateChart()}
                  animationDuration={CHART_ANIMATION.duration}
                  animationEasing={CHART_ANIMATION.easing}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Right: Sole Semi-Circle Safety Gate Dial */}
      <div className="lg:col-span-5 pl-surface-card p-6 flex flex-col justify-between gap-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-primary" aria-hidden="true" />
            <h3 className="text-sm font-bold text-on-surface">
              Cổng Kiểm định An toàn
            </h3>
          </div>
          {selectedCandidate && (
            <span className="font-mono text-[11px] text-outline truncate max-w-[155px]">
              {selectedCandidate.version_tag}
            </span>
          )}
        </div>

        <SemiGaugeChart
          size="md"
          ratio={checks.length > 0 ? passedCount / checks.length : 0}
          valueText={`${pct}%`}
          sublabel={
            selectedCandidate
              ? `Đạt ${passedCount}/${checks.length} tiêu chí`
              : 'Chưa chọn phiên bản'
          }
          tone={gaugeTone}
        />

        <div className="grid grid-cols-2 gap-2 text-xs">
          {checks.map((c) => (
            <div
              key={c.id}
              className={`rounded-xl px-3 py-2 flex items-center justify-between gap-2 ${
                c.ok ? 'bg-primary-container text-primary' : 'bg-error-container text-error'
              }`}
            >
              <span className="font-semibold truncate">{c.label}</span>
              {c.ok ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
