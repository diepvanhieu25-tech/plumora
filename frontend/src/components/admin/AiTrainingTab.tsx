import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertTriangle, Loader2, Play } from 'lucide-react'
import {
  ApiDomainError,
  apiAdminGetLatestOnlineRlJob,
  apiAdminGetOnlineRlJob,
  apiAdminStartOnlineRlJob,
} from '../../api'
import type {
  OnlineRlBufferSummaryResponse,
  OnlineRlJobResponse,
  OnlineRlStatusResponse,
} from '../../types/admin'
import { InfoTooltip } from '../ui/InfoTooltip'
import { AiTrainingBufferPanel } from './AiTrainingBufferPanel'
import { OnlineRlJobProgressCard } from './OnlineRlJobProgressCard'

function isOnlineRlJobActive(status?: OnlineRlJobResponse['status'] | null): boolean {
  return (
    status === 'queued' ||
    status === 'preparing_batch' ||
    status === 'ppo_training' ||
    status === 'evaluating_safety'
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
  const [starting, setStarting] = useState(false)
  const [job, setJob] = useState<OnlineRlJobResponse | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const presetInitializedRef = useRef(false)
  const lastNotifiedJobRef = useRef<string | null>(null)

  const bufferCount = status?.buffer_count ?? 0
  const newSamplesCount = status?.new_samples_since_last_train ?? bufferCount

  // Auto-select Pilot (16) when 16 <= newSamples < 128 so clicking from rl:online_ready alert works immediately
  useEffect(() => {
    if (!status || presetInitializedRef.current) return
    presetInitializedRef.current = true
    const recPreset = status.recommended_batch_preset
    const freshCount = status.new_samples_since_last_train ?? status.buffer_count
    if (recPreset === 16 || recPreset === 128) {
      setBatchSize(recPreset)
    } else if (freshCount >= 16 && freshCount < 128) {
      setBatchSize(16)
    }
  }, [status])

  const loadLatestJob = useCallback(async () => {
    try {
      const res = await apiAdminGetLatestOnlineRlJob()
      if (res?.job) {
        setJob(res.job)
        if (!isOnlineRlJobActive(res.job.status)) {
          lastNotifiedJobRef.current = `${res.job.id}:${res.job.status}`
        }
      }
    } catch {
      // ignore on mount if endpoint unavailable
    }
  }, [])

  useEffect(() => {
    void loadLatestJob()
  }, [loadLatestJob])

  const activeJobId = isOnlineRlJobActive(job?.status) ? (job?.id ?? null) : null

  // Poll every 2s while job is active (survives F5 and tab switches)
  useEffect(() => {
    if (!activeJobId) return
    let cancelled = false
    const timer = window.setInterval(() => {
      void apiAdminGetOnlineRlJob(activeJobId)
        .then((updated) => {
          if (cancelled) return
          setJob(updated)
          const doneKey = `${updated.id}:${updated.status}`
          if (!isOnlineRlJobActive(updated.status) && lastNotifiedJobRef.current !== doneKey) {
            lastNotifiedJobRef.current = doneKey
            if (updated.status === 'completed' && updated.result) {
              const passed = updated.result.safety_eval.gate_verdict === 'PASSED'
              onNotify?.(
                `Đã tạo phiên bản ứng viên ${updated.result.version_tag} (${passed ? 'Đạt chuẩn an toàn' : 'Chưa đạt chuẩn'}).`,
                passed ? 'success' : 'info',
              )
              void onTrained()
            } else if (updated.status === 'failed') {
              onNotify?.(updated.error_message || 'Tiến trình tinh chỉnh thất bại', 'error')
            }
          }
        })
        .catch(() => null)
    }, 2000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [activeJobId, onNotify, onTrained])

  const jobRunning = Boolean(activeJobId)
  const validBatchSize = Number.isFinite(batchSize) && batchSize >= 16 && batchSize <= 2048
  const validKlTarget = Number.isFinite(klTargetMax) && klTargetMax >= 0.005 && klTargetMax <= 0.05
  const insufficientBuffer = validBatchSize && bufferCount < batchSize
  const insufficientNewSamples = validBatchSize && !insufficientBuffer && newSamplesCount < batchSize
  const targetBatch = validBatchSize ? batchSize : 128
  const fillWidthPct = Math.min(100, Math.round((bufferCount / Math.max(targetBatch, 1)) * 1000) / 10)
  const batchDelta = Math.min(bufferCount, newSamplesCount) - targetBatch

  const validationError = !validBatchSize
    ? 'Số mẫu mỗi lô phải nằm trong khoảng 16 – 2048.'
    : !validKlTarget
      ? 'Giới hạn độ lệch chính sách (KL Max) chỉ cho phép từ 0.005 đến 0.05 để đảm bảo an toàn.'
      : insufficientBuffer
        ? `Chưa đủ dữ liệu tương tác thật đồng nhất phiên bản (${bufferCount} / ${batchSize} mẫu).`
        : insufficientNewSamples
          ? `Chỉ có ${newSamplesCount} / ${batchSize} mẫu học thật mới kể từ lần tinh chỉnh gần nhất (tránh học lặp lại lô cũ).`
          : null

  async function handleRunBatch() {
    if (validationError || jobRunning || starting) return
    setErr(null)
    setStarting(true)
    try {
      const started = await apiAdminStartOnlineRlJob(batchSize, klTargetMax)
      setJob(started)
      onNotify?.('Đã khởi chạy tiến trình tinh chỉnh Online RL chạy ngầm.', 'info')
    } catch (e) {
      if (e instanceof ApiDomainError && e.status === 409) {
        await loadLatestJob()
      }
      const msg = e instanceof Error ? e.message : 'Không đủ mẫu hoặc lỗi khi khởi chạy tinh chỉnh mô hình'
      setErr(msg)
      onNotify?.(msg, 'error')
    } finally {
      setStarting(false)
    }
  }

  return (
    <div className="space-y-5" data-testid="scr18-admin-online-rl">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-5 pl-surface-card p-6 space-y-4">
          <div className="space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-on-surface flex items-center gap-1.5">
                  <span>Tinh chỉnh AI từ dữ liệu thật</span>
                  <InfoTooltip
                    mode="click"
                    icon="info"
                    label="Nguồn dữ liệu và cách hoạt động Online RL"
                    title="Tinh chỉnh micro-batch chạy ngầm an toàn"
                    text="Dữ liệu lấy từ lượt học thật (Playbook, Đào sâu 5 tầng, Lab) của học viên standard/pilot qua Outbox → Redis Streams, lọc theo đúng phiên bản đồ thị mới nhất (loại Demo/QA/lưu trữ cũ). Chạy ngầm không khóa giao diện."
                    testId="online-rl-info-tip"
                  />
                </h2>
                <p className="text-xs font-mono text-outline mt-0.5">
                  Hợp lệ mới nhất: <strong className="text-on-surface">{bufferCount}</strong> / {targetBatch} mẫu
                  {' · '}Mới từ lần train trước: <strong className="text-primary">{newSamplesCount}</strong>
                </p>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full font-mono text-[11px] font-semibold tabular-nums ${
                  !validBatchSize || !validKlTarget
                    ? 'bg-error-container text-error'
                    : !insufficientBuffer && !insufficientNewSamples
                      ? 'bg-primary-container text-primary'
                      : 'bg-ai-sunlit-bg text-ai-sunlit-text'
                }`}
              >
                {!validBatchSize || !validKlTarget
                  ? 'Tham số không hợp lệ'
                  : insufficientBuffer || insufficientNewSamples
                    ? `Thiếu ${Math.abs(batchDelta)} mẫu${insufficientNewSamples ? ' mới' : ''}`
                    : `Đủ điều kiện (+${batchDelta} mẫu)`}
              </span>
            </div>

            {/* Preset chips aligning with rl:online_ready alert (16 Pilot vs 128 Standard) */}
            <div className="flex flex-wrap items-center gap-2" data-testid="online-rl-batch-presets">
              <span className="text-[11px] text-outline font-medium">Mức lô nhanh:</span>
              {([
                { value: 16, label: 'Pilot (16 mẫu)' },
                { value: 128, label: 'Tiêu chuẩn (128 mẫu)' },
              ] as const).map((preset) => (
                <button
                  key={preset.value}
                  type="button"
                  data-testid={`batch-preset-${preset.value}`}
                  onClick={() => setBatchSize(preset.value)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer transition-colors ${
                    batchSize === preset.value
                      ? 'bg-primary-container text-on-primary-container border-primary/40'
                      : 'bg-surface-bright text-on-surface-variant border-outline-variant hover:border-primary/40'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {/* 0 -> Threshold Progress Meter */}
            <div className="rounded-xl bg-surface-container-low p-3.5 space-y-2" data-testid="online-rl-batch-meter">
              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                <span className="text-on-surface font-semibold">
                  Đã tích lũy {bufferCount}/{targetBatch} mẫu
                </span>
                <span className={insufficientBuffer ? 'text-secondary font-semibold' : 'text-primary font-semibold'}>
                  {Math.min(100, Math.round(fillWidthPct))}%
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-surface-container overflow-hidden">
                <div
                  className={`h-full rounded-full transition-[width] duration-300 ${
                    insufficientBuffer ? 'bg-secondary' : 'bg-primary'
                  }`}
                  style={{ width: `${fillWidthPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[10px] font-mono text-outline">
                <span>0 mẫu</span>
                <span>Ngưỡng chạy lô: {targetBatch} mẫu</span>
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
              <label htmlFor="kl-target-input" className="flex items-center gap-1 text-xs font-bold mb-1">
                <span>Giới hạn độ lệch (KL Max)</span>
                <InfoTooltip text="Giới hạn mức thay đổi chiến lược AI sau mỗi lần học thêm (0.005–0.05). Mặc định 0.02 để tránh gợi ý lệch hướng đột ngột." />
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

          {validationError && !jobRunning && (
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
            disabled={starting || jobRunning || loading || !status || Boolean(validationError)}
            onClick={() => void handleRunBatch()}
            data-testid="run-micro-batch-btn"
            className="w-full py-2.5 px-5 rounded-xl bg-primary hover:bg-primary-dim text-on-primary disabled:opacity-45 disabled:cursor-not-allowed text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {starting || jobRunning ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Play className="w-4 h-4" aria-hidden="true" />
            )}
            <span>
              {starting
                ? 'Đang xếp hàng tiến trình...'
                : jobRunning
                  ? `Đang tinh chỉnh ngầm (${job?.progress_pct ?? 0}%)...`
                  : 'Chạy tinh chỉnh AI từ dữ liệu thật'}
            </span>
          </button>

          {job && (
            <OnlineRlJobProgressCard
              job={job}
              onOpenRegistryTab={onOpenRegistryTab}
              onRetry={!validationError ? () => void handleRunBatch() : undefined}
            />
          )}
        </div>

        <AiTrainingBufferPanel bufferSummary={bufferSummary} />
      </div>
    </div>
  )
}
