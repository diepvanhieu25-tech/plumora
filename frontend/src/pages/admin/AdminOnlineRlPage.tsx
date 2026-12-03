import { useCallback, useEffect, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  ExternalLink,
  Loader2,
  Play,
  RefreshCw,
  ShieldCheck,
  Sliders,
} from 'lucide-react'
import {
  apiAdminGetBufferSummary,
  apiAdminGetOnlineRlStatus,
  apiAdminGetRlAnalytics,
  apiAdminRunMicroBatch,
} from '../../api'
import { PolicyInspectorPanel } from '../../components/admin/PolicyInspectorPanel'
import { CircularGaugeRing } from '../../components/admin/RlModeDonutChart'
import { TrainingDataQualityGateCard } from '../../components/admin/TrainingDataQualityGateCard'
import { AnimatedCounter } from '../../components/ui/AnimatedCounter'
import { SubTabBar } from '../../components/ui/SubTabBar'
import type {
  AdminRlAnalyticsResponse,
  MicroBatchTrainResponse,
  OnlineRlBufferSummaryResponse,
  OnlineRlStatusResponse,
} from '../../types/admin'
import type { BackOfficeView } from '../../types/expert'

export interface AdminOnlineRlPageProps {
  onNavigate: (view: BackOfficeView, params?: { domainSlug?: string; conceptSlug?: string }) => void
}

type OnlineRlTab = 'training' | 'policy'

export function AdminOnlineRlPage({ onNavigate }: AdminOnlineRlPageProps) {
  const [status, setStatus] = useState<OnlineRlStatusResponse | null>(null)
  const [bufferSummary, setBufferSummary] = useState<OnlineRlBufferSummaryResponse | null>(null)
  const [qualityGate, setQualityGate] = useState<
    AdminRlAnalyticsResponse['training_data_quality_gate_status']
  >(undefined)
  const [activeTab, setActiveTab] = useState<OnlineRlTab>('training')
  const [batchSize, setBatchSize] = useState(128)
  const [klTargetMax, setKlTargetMax] = useState(0.02)
  const [loading, setLoading] = useState(true)
  const [running, setRunning] = useState(false)
  const [batchResult, setBatchResult] = useState<MicroBatchTrainResponse | null>(null)
  const [err, setErr] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setErr(null)
    try {
      const data = await apiAdminGetOnlineRlStatus()
      setStatus(data)
      setKlTargetMax(data.kl_target_max)
      const [bufRes, analyticsRes] = await Promise.all([
        apiAdminGetBufferSummary(20).catch(() => null),
        apiAdminGetRlAnalytics({ limit: 1 }).catch(() => null),
      ])
      setBufferSummary(bufRes)
      setQualityGate(analyticsRes?.training_data_quality_gate_status)
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Lỗi tải trạng thái Online RL')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function handleRunBatch() {
    setErr(null)
    setBatchResult(null)
    setRunning(true)
    try {
      const res = await apiAdminRunMicroBatch(batchSize, klTargetMax)
      setBatchResult(res)
      await load()
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Không đủ mẫu trong Experience Buffer')
    } finally {
      setRunning(false)
    }
  }

  const bufferCount = status?.buffer_count ?? 0
  const validBatchSize = Number.isFinite(batchSize) && batchSize >= 16 && batchSize <= 2048
  const validKlTarget = Number.isFinite(klTargetMax) && klTargetMax > 0 && klTargetMax <= 0.05
  const insufficientBuffer = validBatchSize && bufferCount < batchSize
  const bufferProgressPct = validBatchSize
    ? Math.min(100, Math.round((bufferCount / batchSize) * 1000) / 10)
    : 0
  const activeModel = status?.active_model ?? null
  const passedCount = (status?.models ?? []).filter((m) => m.gate_verdict === 'PASSED').length
  const blockedCount = (status?.models ?? []).filter((m) => m.gate_verdict === 'BLOCKED').length

  return (
    <section
      className="w-full space-y-5 text-on-surface"
      data-testid="scr18-admin-online-rl"
    >
      {/* Flat Page Header */}
      <div className="pb-4 border-b border-outline-variant flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-on-surface tracking-tight">
            Online RL, Kho Kinh nghiệm &amp; Policy Inspector
          </h1>
          <p className="text-xs text-on-surface-variant mt-1">
            Kiểm tra điều kiện dữ liệu thật trong Experience Buffer, tinh chỉnh Micro-batch và thanh tra phân phối hành động GNN-PPO.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {activeModel && (
            <div className="px-3 py-1.5 rounded-lg bg-primary-container border border-primary/25 font-mono text-on-primary-container tabular-nums">
              Active: <strong>{activeModel.version_tag}</strong> ({activeModel.checkpoint_sha256.slice(0, 8)})
            </div>
          )}
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-surface-bright border border-outline-variant hover:bg-surface-container-low font-semibold cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {err && !loading && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-error-container border border-error/35 text-xs font-bold text-error flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{err}</span>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="px-3 py-1 rounded-lg bg-surface-bright border border-error/35 cursor-pointer"
          >
            Thử lại
          </button>
        </div>
      )}

      {/* 4 Unified KPI Cards */}
      {!loading && status && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
          <div className="p-4 rounded-2xl bg-surface-bright border-2 border-outline-variant flex items-center gap-3.5">
            <CircularGaugeRing ratio={bufferProgressPct / 100} label={`${Math.round(bufferProgressPct)}%`} color="#2563EB" />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-on-surface-variant">Experience Buffer</div>
              <div className="text-2xl font-bold font-mono text-on-surface tabular-nums">
                <AnimatedCounter value={status.buffer_count} />
              </div>
              <div className="text-[11px] font-mono text-outline">
                Lô: {status.buffer_count} / {validBatchSize ? batchSize : 128}
              </div>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-surface-bright border-2 border-outline-variant space-y-1.5">
            <div className="flex items-center justify-between text-xs text-on-surface-variant">
              <span className="font-semibold">Safety Gate Checkpoints</span>
              <span className="w-7 h-7 rounded-lg bg-secondary-container text-secondary flex items-center justify-center">
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              </span>
            </div>
            <div className="text-2xl font-bold font-mono text-secondary tabular-nums">
              <AnimatedCounter value={passedCount} />/{status.models.length}
            </div>
            <p className="text-[11px] text-outline">
              {blockedCount} candidate bị chặn do vi phạm an toàn
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-surface-bright border-2 border-outline-variant space-y-1.5">
            <div className="flex items-center justify-between text-xs text-on-surface-variant">
              <span className="font-semibold">Ràng buộc KL</span>
              <span className="w-7 h-7 rounded-lg bg-shared-bg text-shared-text flex items-center justify-center">
                <Sliders className="w-4 h-4" aria-hidden="true" />
              </span>
            </div>
            <div className="text-2xl font-bold font-mono text-shared-text tabular-nums">
              D_KL &le; {status.kl_target_max}
            </div>
            <p className="text-[11px] text-outline">
              Giới hạn độ lệch phân phối khi tinh chỉnh
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-surface-bright border-2 border-outline-variant space-y-1.5">
            <div className="flex items-center justify-between text-xs text-on-surface-variant">
              <span className="font-semibold">Production Model</span>
              <span className="w-7 h-7 rounded-lg bg-primary-container text-primary flex items-center justify-center">
                <Cpu className="w-4 h-4" aria-hidden="true" />
              </span>
            </div>
            <div className="text-base font-bold font-mono text-on-surface truncate">
              {activeModel?.version_tag ?? 'Chưa kích hoạt'}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('admin_registry')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline cursor-pointer"
            >
              <span>Mở Safety Gate &amp; Rollback</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      <SubTabBar<OnlineRlTab>
        ariaLabel="Khu vực Online RL"
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          {
            id: 'training',
            label: 'Buffer & Tinh chỉnh Micro-batch',
            badge: bufferCount,
            testId: 'bo-online-rl-tab-training',
          },
          {
            id: 'policy',
            label: 'Thanh tra Policy & Logits',
            testId: 'bo-online-rl-tab-policy',
          },
        ]}
      />

      {activeTab === 'training' && (
        <div className="space-y-5">
          {qualityGate && <TrainingDataQualityGateCard gate={qualityGate} />}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-5 bg-surface-bright rounded-xl border border-outline-variant p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-on-surface">
                  Kích hoạt Lô Tinh chỉnh Micro-batch Online RL
                </h2>
                {insufficientBuffer && (
                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-ai-sunlit-bg text-ai-sunlit-text border border-ai-sunlit-border">
                    Thiếu mẫu ({bufferCount} / {batchSize})
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="batch-size-input" className="block text-xs font-bold mb-1">
                    Kích thước Lô (batch_size)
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
                    className="w-full rounded-lg border border-outline-variant bg-background px-3 py-2 text-xs font-mono focus:bg-surface-bright focus:border-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="kl-target-input" className="block text-xs font-bold mb-1">
                    KL Target Max (D_KL)
                  </label>
                  <input
                    id="kl-target-input"
                    type="number"
                    step="0.005"
                    min={0.005}
                    max={0.2}
                    value={Number.isNaN(klTargetMax) ? '' : klTargetMax}
                    onChange={(e) => {
                      const raw = e.target.value
                      setKlTargetMax(raw === '' ? Number.NaN : Number(raw))
                    }}
                    className="w-full rounded-lg border border-outline-variant bg-background px-3 py-2 text-xs font-mono focus:bg-surface-bright focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={
                  running ||
                  loading ||
                  !status ||
                  insufficientBuffer ||
                  !validBatchSize ||
                  !validKlTarget
                }
                onClick={() => void handleRunBatch()}
                data-testid="run-micro-batch-btn"
                className="w-full py-2.5 px-4 rounded-xl pl-btn-tactile disabled:opacity-45 disabled:cursor-not-allowed text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {running ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Play className="w-4 h-4" aria-hidden="true" />
                )}
                <span>
                  {running
                    ? 'Đang tinh chỉnh KL-Constrained PPO & chạy Safety Gate...'
                    : 'Chạy Lô Tinh chỉnh Safe Micro-batch Online RL'}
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
                      {batchResult.safety_eval.gate_verdict}
                    </span>
                  </div>
                  <div className="font-mono text-[11px] text-on-surface-variant">
                    KL: {batchResult.kl_divergence.toFixed(4)} • Reward Ratio:{' '}
                    {batchResult.safety_eval.mean_reward_ratio_vs_prod.toFixed(3)}
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('admin_registry')}
                    className="text-primary font-bold hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>Mở Safety Gate để đối sánh &amp; kích hoạt</span>
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>

            <div
              className="lg:col-span-7 bg-surface-bright rounded-xl border border-outline-variant p-5 space-y-4"
              data-testid="experience-buffer-inspector"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-on-surface">
                  Thanh tra Kho Kinh nghiệm Thật (Experience Buffer)
                </h2>
                {bufferSummary && (
                  <span className="text-[11px] font-mono text-outline">
                    Reward TB: <strong>{bufferSummary.reward_stats.mean.toFixed(3)}</strong> (min{' '}
                    {bufferSummary.reward_stats.min.toFixed(2)}, max{' '}
                    {bufferSummary.reward_stats.max.toFixed(2)})
                  </span>
                )}
              </div>

              {!bufferSummary || bufferSummary.total_transitions === 0 ? (
                <div className="p-4 rounded-xl bg-background text-xs text-outline">
                  Chưa có mẫu tương tác nào trong Kho Kinh nghiệm. Các phiên học và đánh giá thật của học viên sẽ tự động chảy qua Outbox vào đây.
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-background border border-outline-variant space-y-1.5">
                      <span className="font-medium text-xs text-outline block">
                        Phân bố theo lĩnh vực
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {Object.entries(bufferSummary.by_domain).map(([dom, cnt]) => (
                          <span
                            key={dom}
                            className="px-2 py-0.5 rounded bg-surface-bright border border-outline-variant font-mono text-[11px]"
                          >
                            {dom}: <strong>{cnt}</strong>
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-background border border-outline-variant space-y-1.5">
                      <span className="font-medium text-xs text-outline block">
                        Phân bố theo chế độ học
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {Object.entries(bufferSummary.by_mode).map(([mode, cnt]) => (
                          <span
                            key={mode}
                            className="px-2 py-0.5 rounded bg-surface-bright border border-outline-variant font-mono text-[11px]"
                          >
                            {mode}: <strong>{cnt}</strong>
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="overflow-x-auto max-h-56 overflow-y-auto">
                    <table className="w-full text-left text-[11px] font-mono">
                      <thead>
                        <tr className="border-b border-outline-variant text-outline">
                          <th className="py-2 px-2.5">Domain / Concept</th>
                          <th className="py-2 px-2">Mode</th>
                          <th className="py-2 px-2 text-center">Depth</th>
                          <th className="py-2 px-2.5 text-right">Reward</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-outline-variant/60">
                        {bufferSummary.recent_transitions.map((tr) => (
                          <tr key={tr.id} className="hover:bg-background">
                            <td className="py-1.5 px-2.5">
                              <span className="text-outline">{tr.domain_slug}/</span>
                              <strong className="text-on-surface">{tr.concept_slug}</strong>
                            </td>
                            <td className="py-1.5 px-2">{tr.action_mode}</td>
                            <td className="py-1.5 px-2 text-center">
                              {tr.depth_before != null && tr.depth_after != null
                                ? `${Math.round(tr.depth_before * 100)}% -> ${Math.round(tr.depth_after * 100)}%`
                                : '--'}
                            </td>
                            <td
                              className={`py-1.5 px-2.5 text-right font-bold ${
                                tr.reward >= 0 ? 'text-primary' : 'text-error'
                              }`}
                            >
                              {tr.reward >= 0 ? `+${tr.reward.toFixed(3)}` : tr.reward.toFixed(3)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'policy' && <PolicyInspectorPanel models={status?.models ?? []} />}
    </section>
  )
}
