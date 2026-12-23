import { useState } from 'react'
import { AlertTriangle, CheckCircle2, ExternalLink, Loader2, Play } from 'lucide-react'
import { apiAdminRunMicroBatch } from '../../api'
import type {
  MicroBatchTrainResponse,
  OnlineRlBufferSummaryResponse,
  OnlineRlStatusResponse,
} from '../../types/admin'
import { AiTrainingBufferPanel } from './AiTrainingBufferPanel'
import { InfoTooltip } from '../ui/InfoTooltip'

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
  const fillWidthPct = Math.min(100, Math.round((bufferCount / Math.max(targetBatch, 1)) * 1000) / 10)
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
                    label="Cách hoạt động tinh chỉnh Online RL"
                    title="Tinh chỉnh micro-batch an toàn"
                    text="Gom các lượt tương tác học tập hợp lệ (đã loại trừ Demo/QA) theo từng lô để huấn luyện phiên bản Candidate mới có giới hạn độ lệch chính sách KL Max."
                    testId="online-rl-info-tip"
                  />
                </h2>
                <p className="text-xs font-mono text-outline mt-0.5">
                  Sẵn sàng: <strong className="text-on-surface">{bufferCount}</strong> / {targetBatch} mẫu
                </p>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full font-mono text-[11px] font-semibold tabular-nums ${
                  !validBatchSize || !validKlTarget
                    ? 'bg-error-container text-error'
                    : !insufficientBuffer
                      ? 'bg-primary-container text-primary'
                      : 'bg-ai-sunlit-bg text-ai-sunlit-text'
                }`}
              >
                {!validBatchSize || !validKlTarget
                  ? 'Tham số không hợp lệ'
                  : batchDelta >= 0
                    ? `Đủ điều kiện (+${batchDelta} mẫu)`
                    : `Thiếu ${Math.abs(batchDelta)} mẫu`}
              </span>
            </div>

            {/* Clear 0 -> Threshold Progress Meter (no artificial 1.35x display cap) */}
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
            className="w-full py-2.5 px-5 rounded-xl bg-primary hover:bg-primary-dim text-on-primary disabled:opacity-45 disabled:cursor-not-allowed text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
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

        <AiTrainingBufferPanel bufferSummary={bufferSummary} />
      </div>
    </div>
  )
}
