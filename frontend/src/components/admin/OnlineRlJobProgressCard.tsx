import { useEffect, useState } from 'react'
import { AlertTriangle, Check, CheckCircle2, Circle, CircleDot, ExternalLink, Loader2 } from 'lucide-react'
import type { OnlineRlJobResponse, OnlineRlJobStatus } from '../../types/admin'

const STAGES: Array<{ key: OnlineRlJobStatus; label: string; minPct: number }> = [
  { key: 'preparing_batch', label: '1. Chuẩn hóa mẫu đồng nhất', minPct: 10 },
  { key: 'ppo_training', label: '2. Tinh chỉnh PPO (giới hạn KL)', minPct: 30 },
  { key: 'evaluating_safety', label: '3. Kiểm định an toàn 200 kịch bản', minPct: 50 },
  { key: 'completed', label: '4. Lưu ứng viên vào Registry', minPct: 100 },
]

function isOnlineRlJobActive(status?: OnlineRlJobStatus | null): boolean {
  return (
    status === 'queued' ||
    status === 'preparing_batch' ||
    status === 'ppo_training' ||
    status === 'evaluating_safety'
  )
}

interface OnlineRlJobProgressCardProps {
  job: OnlineRlJobResponse
  onOpenRegistryTab: () => void
  onRetry?: () => void
}

export function OnlineRlJobProgressCard({
  job,
  onOpenRegistryTab,
  onRetry,
}: OnlineRlJobProgressCardProps) {
  const active = isOnlineRlJobActive(job.status)
  const [elapsedSec, setElapsedSec] = useState(0)

  useEffect(() => {
    const startMs = new Date(job.started_at).getTime()
    const endMs = job.finished_at ? new Date(job.finished_at).getTime() : Date.now()
    setElapsedSec(Math.max(0, Math.round((endMs - startMs) / 1000)))
    if (!active) return
    const timer = window.setInterval(() => {
      setElapsedSec(Math.max(0, Math.round((Date.now() - startMs) / 1000)))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [active, job.finished_at, job.started_at])

  const result = job.result ?? null

  return (
    <div
      data-testid="online-rl-job-progress-card"
      data-job-status={job.status}
      className={`rounded-xl border p-4 space-y-3 text-xs ${
        job.status === 'failed'
          ? 'bg-error-container/50 border-error/40'
          : job.status === 'completed'
            ? 'bg-primary-container/45 border-primary/40'
            : 'bg-surface-container-low border-outline-variant'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-bold text-on-surface">
          {active && <Loader2 className="w-4 h-4 text-primary animate-spin shrink-0" aria-hidden="true" />}
          {job.status === 'completed' && <CheckCircle2 className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />}
          {job.status === 'failed' && <AlertTriangle className="w-4 h-4 text-error shrink-0" aria-hidden="true" />}
          <span>
            {active
              ? 'Đang chạy tiến trình tinh chỉnh ngầm'
              : job.status === 'completed'
                ? `Đã tạo ${result?.version_tag ?? 'ứng viên mới'}`
                : 'Tiến trình tinh chỉnh thất bại'}
          </span>
        </div>
        <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
          <span className="text-on-surface-variant">{elapsedSec}s</span>
          <span className="px-2 py-0.5 rounded-full bg-surface-bright border border-outline-variant font-semibold text-on-surface">
            {job.progress_pct}%
          </span>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="space-y-1">
        <div className="h-2 w-full rounded-full bg-surface-container overflow-hidden">
          <div
            className={`h-full rounded-full transition-[width] duration-300 ${
              job.status === 'failed' ? 'bg-error' : 'bg-primary'
            }`}
            style={{ width: `${Math.max(active ? 6 : 0, Math.min(100, job.progress_pct))}%` }}
          />
        </div>
        <p className="text-[11px] text-on-surface-variant leading-snug">{job.stage_detail}</p>
      </div>

      {/* 4-Stage Stepper */}
      <ol className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1" aria-label="Các chặng tinh chỉnh Online RL">
        {STAGES.map((stage) => {
          const isDone = job.status === 'completed' || (job.status !== 'failed' && job.progress_pct >= stage.minPct + 12)
          const isCurrent =
            job.status === stage.key ||
            (job.status === 'queued' && stage.key === 'preparing_batch')
          return (
            <li
              key={stage.key}
              className={`px-2.5 py-1.5 rounded-lg border text-[11px] flex items-center gap-1.5 ${
                isDone
                  ? 'bg-primary-container/55 border-primary/30 text-on-primary-container font-semibold'
                  : isCurrent && active
                    ? 'bg-surface-bright border-primary/60 text-on-surface font-semibold'
                    : 'bg-surface-bright/60 border-outline-variant text-outline'
              }`}
            >
              <span className="shrink-0" aria-hidden="true">
                {isDone ? (
                  <Check className="w-3.5 h-3.5" />
                ) : isCurrent && active ? (
                  <CircleDot className="w-3.5 h-3.5 text-primary" />
                ) : (
                  <Circle className="w-3 h-3" />
                )}
              </span>
              <span className="truncate">{stage.label}</span>
            </li>
          )
        })}
      </ol>

      {active && (
        <p className="text-[11px] text-outline">
          Bạn có thể chuyển sang tab khác hoặc tải lại trang — tiến trình vẫn chạy ngầm an toàn trên máy chủ.
        </p>
      )}

      {job.status === 'completed' && result && (
        <div className="space-y-1.5 pt-1 border-t border-primary/20">
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-on-surface-variant">
            <span>
              Độ lệch KL: {result.kl_divergence.toFixed(4)} • Hiệu quả vs Prod:{' '}
              {result.safety_eval.mean_reward_ratio_vs_prod.toFixed(3)}
            </span>
            <span
              className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                result.safety_eval.gate_verdict === 'PASSED'
                  ? 'bg-primary-container text-on-primary-container'
                  : 'bg-error-container text-error'
              }`}
            >
              {result.safety_eval.gate_verdict === 'PASSED' ? 'ĐẠT CHUẨN' : 'BỊ CHẶN'}
            </span>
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

      {job.status === 'failed' && (
        <div className="space-y-2 pt-1 border-t border-error/25">
          {job.error_message && (
            <p className="text-[11px] text-error font-mono break-words">{job.error_message}</p>
          )}
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="px-3 py-1 rounded-lg bg-surface-bright border border-error/40 text-error font-semibold hover:bg-error-container cursor-pointer"
            >
              Thử chạy lại
            </button>
          )}
        </div>
      )}
    </div>
  )
}
