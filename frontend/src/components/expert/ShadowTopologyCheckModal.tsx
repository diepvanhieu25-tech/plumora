import { useEffect } from 'react'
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/45 p-4"
      onClick={onClose}
      data-testid="expert-shadow-check-modal"
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-stone-200 bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-teal-700" />
            <div>
              <h3 className="text-base font-semibold text-stone-900">
                Kiểm thử Bóng Đồ thị RL (Shadow Topology Check)
              </h3>
              <p className="text-xs text-stone-500">
                Chạy 30 lượt giả lập bằng Checkpoint RL Production trên cấu trúc DAG hiện tại.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-lg p-1 text-stone-500 hover:bg-stone-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4">
          {loading && (
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-5 text-center text-sm text-stone-600">
              Đang chạy 30 episodes kiểm thử Zero-Shot với GNN-PPO...
            </div>
          )}

          {error && !loading && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">
              {error}
            </div>
          )}

          {result && !loading && (
            <div className="space-y-4">
              <div
                className={`flex items-center gap-2 rounded-xl border p-3.5 text-sm font-medium ${
                  result.retrain_recommended
                    ? 'border-amber-300 bg-amber-50 text-amber-900'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-900'
                }`}
              >
                {result.retrain_recommended ? (
                  <AlertTriangle className="h-5 w-5 shrink-0 text-amber-700" />
                ) : (
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700" />
                )}
                <span>
                  {result.retrain_recommended
                    ? 'Cảnh báo: Tụt chuẩn Zero-Shot — Đã gắn cờ Retrain Recommended gửi Admin.'
                    : 'Đạt chuẩn Zero-Shot: Đồ thị tương thích an toàn với GNN-PPO Production.'}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="rounded-xl border border-stone-200 bg-stone-50 p-3">
                  <div className="text-[11px] text-stone-500">Unmasked Validity</div>
                  <div className="mt-1 text-lg font-bold text-stone-900">
                    {(result.unmasked_validity_rate * 100).toFixed(1)}%
                  </div>
                </div>
                <div className="rounded-xl border border-stone-200 bg-stone-50 p-3">
                  <div className="text-[11px] text-stone-500">Masked Violation</div>
                  <div className="mt-1 text-lg font-bold text-emerald-700">
                    {(result.masked_violation_rate * 100).toFixed(1)}%
                  </div>
                </div>
                <div className="rounded-xl border border-stone-200 bg-stone-50 p-3">
                  <div className="text-[11px] text-stone-500">Completion Rate</div>
                  <div className="mt-1 text-lg font-bold text-teal-700">
                    {(result.completion_rate * 100).toFixed(1)}%
                  </div>
                </div>
              </div>

              <div className="text-[11px] text-stone-500">
                Domain: <strong>{result.domain_slug}</strong> (graph v{result.graph_version}) •{' '}
                {result.episodes_evaluated} episodes ({result.total_steps} bước) • SHA-256:{' '}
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
            className="rounded-lg border border-stone-300 px-3.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
          >
            Chạy lại
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-emerald-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  )
}
