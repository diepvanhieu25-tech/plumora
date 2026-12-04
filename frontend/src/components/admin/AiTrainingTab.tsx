import { useState } from 'react'
import { AlertTriangle, CheckCircle2, Database, ExternalLink, Loader2, Play } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { apiAdminRunMicroBatch } from '../../api'
import type {
  MicroBatchTrainResponse,
  OnlineRlBufferSummaryResponse,
  OnlineRlStatusResponse,
} from '../../types/admin'
import { CHART_AXIS_TICK, CHART_COLORS, CHART_GRID_PROPS } from '../ui/chartTheme'
import { ChartTooltipCard } from '../ui/ChartTooltipCard'

const MODE_LABELS: Record<string, string> = {
  Learn_New: 'Học bài mới',
  Deep_Probe: 'Đào sâu 5 tầng',
  Code_Practice: 'Thực hành Code',
  Spaced_Review: 'Ôn tập định kỳ',
}

const MODE_COLORS: Record<string, string> = {
  Learn_New: CHART_COLORS.water,
  Deep_Probe: '#2FB5E8',
  Code_Practice: CHART_COLORS.sprout,
  Spaced_Review: '#E08A2E',
}

const CANONICAL_DOMAINS = [
  'backend',
  'frontend',
  'devops',
  'data_engineering',
  'testing_qa',
] as const

const CANONICAL_MODES = [
  'Learn_New',
  'Deep_Probe',
  'Code_Practice',
  'Spaced_Review',
] as const

const DOMAIN_LABELS: Record<string, string> = {
  backend: 'Backend',
  frontend: 'Frontend',
  devops: 'DevOps',
  data_engineering: 'Data Eng',
  testing_qa: 'QA & Test',
}

interface CapsuleShapeProps {
  x?: number
  y?: number
  width?: number
  height?: number
  background?: { x?: number; y?: number; width?: number; height?: number }
  payload?: { count?: number; gradId?: string }
}

function renderCapsuleBar(rawProps: unknown) {
  const { x = 0, width = 0, height = 0, background, payload } =
    (rawProps ?? {}) as CapsuleShapeProps
  const barW = Math.min(24, Math.max(16, width))
  const cx = x + (width - barW) / 2
  const bgY = background?.y ?? 24
  const bgH = background?.height ?? Math.max(height, 110)
  const bottomY = bgY + bgH
  const count = Number(payload?.count ?? 0)
  const capH = count === 0 ? 8 : Math.max(12, Math.min(bgH, height))
  const capY = bottomY - capH
  const gradId = payload?.gradId ?? 'capEmptyGrad'

  return (
    <g>
      <rect x={cx} y={bgY} width={barW} height={bgH} rx={barW / 2} fill="#E8F1EC" />
      <rect x={cx} y={capY} width={barW} height={capH} rx={barW / 2} fill={`url(#${gradId})`} />
      <text
        x={cx + barW / 2}
        y={bgY - 7}
        textAnchor="middle"
        fill={count > 0 ? '#0C2218' : '#748B7E'}
        fontSize={11}
        fontWeight={700}
        fontFamily="JetBrains Mono, ui-monospace, monospace"
      >
        {count}
      </text>
    </g>
  )
}

interface AiTrainingTabProps {
  status: OnlineRlStatusResponse | null
  bufferSummary: OnlineRlBufferSummaryResponse | null
  loading: boolean
  onTrained: () => Promise<void>
  onOpenRegistryTab: () => void
  onNotify?: (msg: string, tone?: 'success' | 'error' | 'info') => void
}

export function AiTrainingTab({
  status,
  bufferSummary,
  loading,
  onTrained,
  onOpenRegistryTab,
  onNotify,
}: AiTrainingTabProps) {
  const [batchSize, setBatchSize] = useState(128)
  const [klTargetMax, setKlTargetMax] = useState(0.02)
  const [running, setRunning] = useState(false)
  const [batchResult, setBatchResult] = useState<MicroBatchTrainResponse | null>(null)
  const [err, setErr] = useState<string | null>(null)

  const bufferCount = status?.buffer_count ?? 0
  const validBatchSize = Number.isFinite(batchSize) && batchSize >= 16 && batchSize <= 2048
  const validKlTarget = Number.isFinite(klTargetMax) && klTargetMax >= 0.005 && klTargetMax <= 0.05
  const insufficientBuffer = validBatchSize && bufferCount < batchSize
  const targetBatch = validBatchSize ? batchSize : 128
  const capacityMax = Math.max(targetBatch * 1.35, bufferCount, 16)
  const fillWidthPct = Math.min(100, Math.round((bufferCount / capacityMax) * 1000) / 10)
  const thresholdMarkerPct = Math.min(94, Math.max(12, Math.round((targetBatch / capacityMax) * 1000) / 10))
  const batchDelta = bufferCount - targetBatch

  const validationError = !validBatchSize
    ? 'Số mẫu mỗi lô phải nằm trong khoảng 16 – 2048.'
    : !validKlTarget
      ? 'Giới hạn độ lệch chính sách (KL Max) chỉ cho phép từ 0.005 đến 0.05 để đảm bảo an toàn.'
      : insufficientBuffer
        ? `Chưa đủ dữ liệu tương tác thật (${bufferCount} / ${batchSize} mẫu).`
        : null

  async function handleRunBatch() {
    if (validationError) return
    setErr(null)
    setBatchResult(null)
    setRunning(true)
    try {
      const res = await apiAdminRunMicroBatch(batchSize, klTargetMax)
      setBatchResult(res)
      onNotify?.(
        `Đã tạo phiên bản ứng viên ${res.version_tag} (${res.safety_eval.gate_verdict === 'PASSED' ? 'Đạt chuẩn an toàn' : 'Chưa đạt chuẩn'}).`,
        res.safety_eval.gate_verdict === 'PASSED' ? 'success' : 'info',
      )
      await onTrained()
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Không đủ mẫu hoặc lỗi khi tinh chỉnh mô hình'
      setErr(msg)
      onNotify?.(msg, 'error')
    } finally {
      setRunning(false)
    }
  }

  return (
    <div className="space-y-5" data-testid="scr18-admin-online-rl">
      <p className="text-xs text-on-surface-variant">
        Gom các lượt học và kiểm tra thật của học viên để tinh chỉnh AI tạo phiên bản mới (Candidate), sau đó chuyển sang tab <strong>Kiểm duyệt &amp; Phiên bản</strong> để duyệt đưa vào sử dụng.
      </p>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-5 pl-surface-card p-6 space-y-4">
          <div className="space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-on-surface">Tinh chỉnh AI từ dữ liệu thật</h2>
                <p className="text-xs font-mono text-outline mt-0.5">
                  Sẵn sàng: <strong className="text-on-surface">{bufferCount}</strong> / {targetBatch} mẫu
                </p>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full font-mono text-[11px] font-semibold tabular-nums ${
                  !validBatchSize || !validKlTarget
                    ? 'bg-[#FFF1F2] text-[#BE123C]'
                    : !insufficientBuffer
                      ? 'bg-[#E4F7EB] text-[#15803D]'
                      : 'bg-[#FEF4E4] text-[#9A5B13]'
                }`}
              >
                {!validBatchSize || !validKlTarget
                  ? 'Tham số không hợp lệ'
                  : batchDelta >= 0
                    ? `Đủ điều kiện (+${batchDelta} mẫu)`
                    : `Thiếu ${Math.abs(batchDelta)} mẫu`}
              </span>
            </div>

            {/* Bespoke Horizontal Threshold Capacity Meter */}
            <div className="rounded-2xl bg-[#F4F8F6] p-3.5 space-y-2">
              <div className="relative h-3 w-full rounded-full bg-[#E3EDE7] overflow-visible">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${fillWidthPct}%`,
                    background: insufficientBuffer
                      ? 'linear-gradient(90deg, #53C6FF 0%, #158AE2 100%)'
                      : 'linear-gradient(90deg, #158AE2 0%, #28B857 100%)',
                  }}
                />
                <div
                  className="absolute -top-1.5 -bottom-1.5 w-0.5 bg-[#143C29] rounded-full"
                  style={{ left: `${thresholdMarkerPct}%` }}
                  title={`Ngưỡng kích thước lô: ${targetBatch} mẫu`}
                >
                  <span className="absolute -top-4 -translate-x-1/2 whitespace-nowrap font-mono text-[9px] font-bold text-[#143C29]">
                    Ngưỡng {targetBatch}
                  </span>
                </div>
              </div>
              <div className="flex items-center justify-between text-[10px] font-mono text-outline pt-0.5">
                <span>0 mẫu</span>
                <span>Tối đa hiển thị: {Math.round(capacityMax)} mẫu</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="batch-size-input" className="block text-xs font-bold mb-1">
                Số mẫu mỗi lô (16–2048)
              </label>
              <input
                id="batch-size-input"
                type="number"
                min={16}
                max={2048}
                value={Number.isNaN(batchSize) ? '' : batchSize}
                onChange={(e) => {
                  const raw = e.target.value
                  setBatchSize(raw === '' ? Number.NaN : Number(raw))
                }}
                className="w-full rounded-xl border border-outline-variant bg-background px-3 py-2 text-xs font-mono focus:bg-surface-bright focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="kl-target-input" className="block text-xs font-bold mb-1">
                Giới hạn độ lệch (0.005–0.05)
              </label>
              <input
                id="kl-target-input"
                type="number"
                step="0.005"
                min={0.005}
                max={0.05}
                value={Number.isNaN(klTargetMax) ? '' : klTargetMax}
                onChange={(e) => {
                  const raw = e.target.value
                  setKlTargetMax(raw === '' ? Number.NaN : Number(raw))
                }}
                className="w-full rounded-xl border border-outline-variant bg-background px-3 py-2 text-xs font-mono focus:bg-surface-bright focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          {validationError && (
            <div className="p-2.5 rounded-xl bg-ai-sunlit-bg border border-ai-sunlit-border/50 text-xs font-medium text-ai-sunlit-text flex items-center gap-2">
              <AlertTriangle className="w-3.5 h-3.5 text-tertiary shrink-0" aria-hidden="true" />
              <span>{validationError}</span>
            </div>
          )}

          {err && (
            <div
              role="alert"
              className="p-2.5 rounded-xl bg-error-container border border-error/35 text-xs font-semibold text-error"
            >
              {err}
            </div>
          )}

          <button
            type="button"
            disabled={running || loading || !status || Boolean(validationError)}
            onClick={() => void handleRunBatch()}
            data-testid="run-micro-batch-btn"
            className="w-full py-2.5 px-5 rounded-full bg-[#158AE2] hover:bg-[#0E6CB5] active:scale-[0.98] text-white shadow-[0_8px_20px_-10px_rgba(21,138,226,0.55)] disabled:opacity-45 disabled:cursor-not-allowed text-xs font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            {running ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Play className="w-4 h-4" aria-hidden="true" />
            )}
            <span>
              {running
                ? 'Đang tinh chỉnh & kiểm định an toàn...'
                : 'Chạy tinh chỉnh AI từ dữ liệu thật'}
            </span>
          </button>

          {batchResult && (
            <div className="p-3.5 rounded-xl bg-primary-container/50 border border-primary/40 space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2 font-bold text-on-primary-container">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-primary" aria-hidden="true" />
                  <span>Đã tạo {batchResult.version_tag}</span>
                </span>
                <span
                  className={`px-2 py-0.5 rounded font-mono text-[10px] ${
                    batchResult.safety_eval.gate_verdict === 'PASSED'
                      ? 'bg-primary-container text-on-primary-container'
                      : 'bg-error-container text-error'
                  }`}
                >
                  {batchResult.safety_eval.gate_verdict === 'PASSED' ? 'ĐẠT CHUẨN' : 'BỊ CHẶN'}
                </span>
              </div>
              <div className="font-mono text-[11px] text-on-surface-variant">
                Độ lệch KL: {batchResult.kl_divergence.toFixed(4)} • Hiệu quả vs Prod:{' '}
                {batchResult.safety_eval.mean_reward_ratio_vs_prod.toFixed(3)}
              </div>
              <button
                type="button"
                onClick={onOpenRegistryTab}
                className="text-primary font-bold hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Sang tab Kiểm duyệt &amp; Phiên bản để kích hoạt</span>
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        <div
          className="lg:col-span-7 pl-surface-card p-6 space-y-4"
          data-testid="experience-buffer-inspector"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-on-surface flex items-center gap-2">
              <Database className="w-4 h-4 text-primary" aria-hidden="true" />
              <span>Kho Dữ liệu Huấn luyện Thật</span>
            </h2>
            {bufferSummary && (
              <span className="text-xs font-mono text-outline">
                Điểm thưởng TB: <strong className="text-on-surface">{bufferSummary.reward_stats.mean.toFixed(2)}</strong>
              </span>
            )}
          </div>

          {!bufferSummary || bufferSummary.total_transitions === 0 ? (
            <div className="p-4 rounded-xl bg-background text-xs text-outline">
              Chưa có mẫu tương tác nào. Khi học viên làm bài đánh giá 5 tầng hoặc Code Lab, dữ liệu sẽ tự động tích lũy tại đây.
            </div>
          ) : (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-2xl bg-[#F4F8F6]">
                  <div className="text-[11px] text-outline">Tổng mẫu đã thu thập</div>
                  <div className="mt-1 text-xl font-bold font-mono text-[#158AE2]">
                    {bufferSummary.total_transitions}
                  </div>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#F4F8F6]">
                  <div className="text-[11px] text-outline">Khoảng điểm phản hồi</div>
                  <div className="mt-1 text-base font-bold font-mono text-on-surface">
                    {bufferSummary.reward_stats.min.toFixed(2)} .. {bufferSummary.reward_stats.max.toFixed(2)}
                  </div>
                </div>
              </div>

              {/* 5 Vertical Gradient Capsule Columns */}
              {(() => {
                const domainKeys = Array.from(
                  new Set([
                    ...CANONICAL_DOMAINS,
                    ...Object.keys(bufferSummary.by_domain),
                  ]),
                )
                const totalSamples = Math.max(1, bufferSummary.total_transitions)
                const domainChartData = domainKeys.map((dom, idx) => {
                  const cnt = Number(bufferSummary.by_domain[dom] ?? 0)
                  const pct = Math.round((cnt / totalSamples) * 1000) / 10
                  const gradId =
                    cnt === 0
                      ? 'capEmptyGrad'
                      : idx % 2 === 0
                        ? 'capSproutGrad'
                        : 'capWaterGrad'
                  return {
                    domain: dom,
                    label: DOMAIN_LABELS[dom] ?? dom,
                    count: cnt,
                    pct,
                    gradId,
                  }
                })
                const coveredCount = CANONICAL_DOMAINS.filter(
                  (d) => Number(bufferSummary.by_domain[d] ?? 0) > 0,
                ).length

                return (
                  <div className="p-4 rounded-2xl bg-[#F4F8F6] space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium text-xs text-outline">
                        Bộ đệm Dữ liệu thật theo 5 chuyên ngành
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-mono text-[11px] font-semibold ${
                          coveredCount >= 5
                            ? 'bg-[#E4F7EB] text-[#15803D]'
                            : 'bg-[#FEF4E4] text-[#C25E08]'
                        }`}
                      >
                        Độ phủ {coveredCount}/5 chuyên ngành
                      </span>
                    </div>
                    <div
                      className="w-full h-[195px]"
                      role="img"
                      aria-label="Biểu đồ cột capsule dọc phân bố mẫu huấn luyện trên 5 chuyên ngành"
                    >
                      <ResponsiveContainer width="100%" height={195} initialDimension={{ width: 480, height: 195 }}>
                        <BarChart data={domainChartData} margin={{ top: 24, right: 8, left: -12, bottom: 4 }}>
                          <defs>
                            <linearGradient id="capSproutGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#6EE7B7" />
                              <stop offset="100%" stopColor="#1FA356" />
                            </linearGradient>
                            <linearGradient id="capWaterGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#60C7FF" />
                              <stop offset="100%" stopColor="#0D7AE0" />
                            </linearGradient>
                            <linearGradient id="capEmptyGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#DCE7E1" />
                              <stop offset="100%" stopColor="#B8CAC0" />
                            </linearGradient>
                          </defs>
                          <CartesianGrid {...CHART_GRID_PROPS} />
                          <XAxis
                            dataKey="label"
                            axisLine={false}
                            tickLine={false}
                            tick={{ ...CHART_AXIS_TICK, fontFamily: 'Be Vietnam Pro, sans-serif', fill: '#0C2218' }}
                          />
                          <YAxis
                            allowDecimals={false}
                            axisLine={false}
                            tickLine={false}
                            tick={CHART_AXIS_TICK}
                            width={36}
                          />
                          <Tooltip
                            wrapperStyle={{ zIndex: 30 }}
                            cursor={{ fill: 'rgba(21, 138, 226, 0.05)' }}
                            content={
                              <ChartTooltipCard
                                labelFormatter={(_lbl, pl) =>
                                  String((pl[0]?.payload as { label?: string } | undefined)?.label ?? '')
                                }
                                valueFormatter={(val, _name, entry) => {
                                  const pct = (entry.payload as { pct?: number } | undefined)?.pct ?? 0
                                  const num = Number(val ?? 0)
                                  return [
                                    num > 0 ? `${num} mẫu (${pct}%)` : 'Chưa có mẫu (0%)',
                                    'Dữ liệu thật',
                                  ]
                                }}
                              />
                            }
                          />
                          <Bar
                            dataKey="count"
                            background={{ fill: 'transparent' }}
                            shape={renderCapsuleBar}
                            isAnimationActive={false}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )
              })()}

              {(() => {
                const modeKeys = Array.from(
                  new Set([...CANONICAL_MODES, ...Object.keys(bufferSummary.by_mode)]),
                )
                const totalMode = Math.max(
                  1,
                  modeKeys.reduce((acc, k) => acc + Number(bufferSummary.by_mode[k] ?? 0), 0),
                )
                const modeRows = modeKeys.map((mode) => {
                  const cnt = Number(bufferSummary.by_mode[mode] ?? 0)
                  const pct = Math.round((cnt / totalMode) * 1000) / 10
                  return {
                    mode,
                    label: MODE_LABELS[mode] ?? mode,
                    count: cnt,
                    pct,
                    color: MODE_COLORS[mode] ?? '#64748B',
                  }
                })
                return (
                  <div className="p-4 rounded-2xl bg-[#F4F8F6] space-y-3">
                    <span className="font-medium text-xs text-outline block">
                      Phân bố theo chế độ học
                    </span>
                    <div className="h-2.5 w-full rounded-full bg-[#E8F1EC] overflow-hidden flex gap-0.5">
                      {modeRows
                        .filter((r) => r.count > 0)
                        .map((r) => (
                          <div
                            key={r.mode}
                            style={{ width: `${r.pct}%`, backgroundColor: r.color }}
                            title={`${r.label}: ${r.count} (${r.pct}%)`}
                          />
                        ))}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {modeRows.map((r) => (
                        <div
                          key={r.mode}
                          className="rounded-xl bg-white px-3 py-2 shadow-2xs space-y-0.5"
                        >
                          <div className="flex items-center gap-1.5 text-[11px] text-on-surface-variant">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: r.color }}
                            />
                            <span className="truncate">{r.label}</span>
                          </div>
                          <div className="flex items-baseline justify-between gap-1 font-mono tabular-nums">
                            <strong className="text-xs text-on-surface">{r.count}</strong>
                            <span className="text-[10px] text-outline">{r.pct}%</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )
              })()}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
