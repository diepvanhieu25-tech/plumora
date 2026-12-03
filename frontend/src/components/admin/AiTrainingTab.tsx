import { useState } from 'react'
import { AlertTriangle, CheckCircle2, Database, ExternalLink, Loader2, Play } from 'lucide-react'
import { apiAdminRunMicroBatch } from '../../api'
import type {
  MicroBatchTrainResponse,
  OnlineRlBufferSummaryResponse,
  OnlineRlStatusResponse,
} from '../../types/admin'
import { CircularGaugeRing } from './RlModeDonutChart'

const MODE_LABELS: Record<string, string> = {
  Learn_New: 'Học bài mới',
  Deep_Probe: 'Đào sâu 5 tầng',
  Code_Practice: 'Thực hành Code',
  Spaced_Review: 'Ôn tập định kỳ',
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
  const bufferProgressPct = validBatchSize
    ? Math.min(100, Math.round((bufferCount / batchSize) * 1000) / 10)
    : 0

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
        <div className="lg:col-span-5 bg-surface-bright rounded-2xl border-2 border-outline-variant p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <CircularGaugeRing
                ratio={bufferProgressPct / 100}
                label={`${Math.round(bufferProgressPct)}%`}
                color="#146C43"
              />
              <div>
                <h2 className="text-sm font-bold text-on-surface">Tinh chỉnh AI từ dữ liệu thật</h2>
                <p className="text-xs font-mono text-outline">
                  Sẵn sàng: <strong>{bufferCount}</strong> / {validBatchSize ? batchSize : 128} mẫu
                </p>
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
                className="w-full rounded-lg border border-outline-variant bg-background px-3 py-2 text-xs font-mono focus:bg-surface-bright focus:border-primary focus:outline-none"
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
                className="w-full rounded-lg border border-outline-variant bg-background px-3 py-2 text-xs font-mono focus:bg-surface-bright focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          {validationError && (
            <div className="p-2.5 rounded-lg bg-ai-sunlit-bg border border-ai-sunlit-border/50 text-xs font-medium text-ai-sunlit-text flex items-center gap-2">
              <AlertTriangle className="w-3.5 h-3.5 text-tertiary shrink-0" aria-hidden="true" />
              <span>{validationError}</span>
            </div>
          )}

          {err && (
            <div
              role="alert"
              className="p-2.5 rounded-lg bg-error-container border border-error/35 text-xs font-semibold text-error"
            >
              {err}
            </div>
          )}

          <button
            type="button"
            disabled={running || loading || !status || Boolean(validationError)}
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
          className="lg:col-span-7 bg-surface-bright rounded-2xl border-2 border-outline-variant p-5 space-y-4"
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
                <div className="p-3 rounded-xl bg-background border border-outline-variant">
                  <div className="text-[11px] text-outline">Tổng mẫu đã thu thập</div>
                  <div className="mt-1 text-xl font-bold font-mono text-primary">
                    {bufferSummary.total_transitions}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-background border border-outline-variant">
                  <div className="text-[11px] text-outline">Khoảng điểm phản hồi</div>
                  <div className="mt-1 text-base font-bold font-mono text-on-surface">
                    {bufferSummary.reward_stats.min.toFixed(2)} .. {bufferSummary.reward_stats.max.toFixed(2)}
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-background border border-outline-variant space-y-1.5">
                <span className="font-medium text-xs text-outline block">Phân bố theo chuyên ngành</span>
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(bufferSummary.by_domain).map(([dom, cnt]) => (
                    <span
                      key={dom}
                      className="px-2.5 py-1 rounded-lg bg-surface-bright border border-outline-variant font-mono text-[11px]"
                    >
                      {dom}: <strong>{cnt}</strong>
                    </span>
                  ))}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-background border border-outline-variant space-y-1.5">
                <span className="font-medium text-xs text-outline block">Phân bố theo chế độ học</span>
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(bufferSummary.by_mode).map(([mode, cnt]) => (
                    <span
                      key={mode}
                      className="px-2.5 py-1 rounded-lg bg-surface-bright border border-outline-variant text-[11px]"
                    >
                      {MODE_LABELS[mode] ?? mode}: <strong className="font-mono">{cnt}</strong>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
