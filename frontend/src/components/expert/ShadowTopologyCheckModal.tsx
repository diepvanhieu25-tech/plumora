import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { Activity, AlertTriangle, CheckCircle2, X } from 'lucide-react'
import type { ExpertShadowCheckResponse } from '../../types/expert'

interface ShadowTopologyCheckModalProps {
  open: boolean
  loading: boolean
  result: ExpertShadowCheckResponse | null
  error: string | null
  onClose: () => void
  onRunAgain: () => void
}

export function ShadowTopologyCheckModal({
  open,
  loading,
  result,
  error,
  onClose,
  onRunAgain,
}: ShadowTopologyCheckModalProps) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  const modalContent = (
    <div
      data-portal="backoffice"
      role="dialog"
      aria-modal="true"
      aria-labelledby="shadow-check-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-inverse-surface/45 p-4"
      onClick={onClose}
      data-testid="expert-shadow-check-modal"
    >
      <div
        className="w-full max-w-lg rounded-xl border border-outline-variant bg-surface-bright p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-secondary" />
            <div>
              <h3 id="shadow-check-modal-title" className="text-base font-semibold text-on-surface">
                Kiểm thử bóng đồ thị RL (Shadow Topology Check)
              </h3>
              <p className="text-xs text-outline">
                Chạy 30 lượt giả lập bằng Checkpoint RL Production trên cấu trúc DAG hiện tại.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-lg p-1 text-outline hover:bg-surface-container-low cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4">
          {loading && (
            <div className="rounded-xl border border-outline-variant bg-background p-5 text-center text-sm text-on-surface-variant">
              Đang chạy 30 episodes kiểm thử Zero-Shot với GNN-PPO...
            </div>
          )}

          {error && !loading && (
            <div className="rounded-xl border border-error/35 bg-error-container p-4 text-xs text-error">
              {error}
            </div>
          )}

          {result && !loading && (
            <div className="space-y-4">
              <div
                className={`flex items-center gap-2 rounded-xl border p-3.5 text-sm font-medium ${
                  result.retrain_recommended
                    ? 'border-ai-sunlit-border bg-ai-sunlit-bg text-ai-sunlit-text'
                    : 'border-primary/25 bg-primary-container/50 text-on-primary-container'
                }`}
              >
                {result.retrain_recommended ? (
                  <AlertTriangle className="h-5 w-5 shrink-0 text-tertiary" />
                ) : (
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-primary" />
                )}
                <span>
                  {result.retrain_recommended
                    ? 'Cảnh báo: Tụt chuẩn Zero-Shot — Đã gắn cờ Retrain Recommended gửi Admin.'
                    : 'Đạt chuẩn Zero-Shot: Đồ thị tương thích an toàn với GNN-PPO Production.'}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-3 text-center tabular-nums">
                <div className="rounded-xl border border-outline-variant bg-background p-3">
                  <div className="text-[11px] text-outline">Unmasked Validity</div>
                  <div className="mt-1 text-lg font-semibold font-mono text-on-surface">
                    {(result.unmasked_validity_rate * 100).toFixed(1)}%
                  </div>
                </div>
                <div className="rounded-xl border border-outline-variant bg-background p-3">
                  <div className="text-[11px] text-outline">Masked Violation</div>
                  <div className="mt-1 text-lg font-semibold font-mono text-primary">
                    {(result.masked_violation_rate * 100).toFixed(1)}%
                  </div>
                </div>
                <div className="rounded-xl border border-outline-variant bg-background p-3">
                  <div className="text-[11px] text-outline">Completion Rate</div>
                  <div className="mt-1 text-lg font-semibold font-mono text-secondary">
                    {(result.completion_rate * 100).toFixed(1)}%
                  </div>
                </div>
              </div>

              <div className="text-[11px] text-outline">
                Domain: <strong>{result.domain_slug}</strong> (graph v{result.graph_version}) ·{' '}
                {result.episodes_evaluated} episodes ({result.total_steps} bước) · SHA-256:{' '}
                <code className="font-mono">{result.checkpoint_sha256.slice(0, 12)}</code>
              </div>
            </div>
          )}
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onRunAgain}
            disabled={loading}
            className="rounded-lg border border-outline-variant px-3.5 py-1.5 text-xs font-medium text-on-surface-variant hover:bg-surface-container-low cursor-pointer"
          >
            Chạy lại
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-primary px-4 py-1.5 text-xs font-semibold text-on-primary hover:bg-primary-dim cursor-pointer"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  )

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent
}
