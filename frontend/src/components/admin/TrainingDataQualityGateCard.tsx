import { AlertTriangle, CheckCircle2, Database } from 'lucide-react'
import type { AdminRlAnalyticsResponse } from '../../types/admin'

interface TrainingDataQualityGateCardProps {
  gate: AdminRlAnalyticsResponse['training_data_quality_gate_status']
}

export function TrainingDataQualityGateCard({ gate }: TrainingDataQualityGateCardProps) {
  if (!gate) return null
  const isReady = gate.status === 'READY'
  const isRetrain = gate.status === 'RETRAIN_RECOMMENDED'

  return (
    <section
      className="rounded-xl border border-outline-variant bg-surface-bright p-5"
      data-testid="admin-training-quality-gate"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Database className="h-4 w-4 text-primary" aria-hidden="true" />
          <h3 className="text-sm font-bold text-on-surface">
            Cổng Chất lượng Dữ liệu Huấn luyện (Training Data Quality Gate)
          </h3>
        </div>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
            isRetrain
              ? 'bg-ai-sunlit-bg text-ai-sunlit-text border border-ai-sunlit-border/40'
              : isReady
                ? 'bg-primary-container text-on-primary-container'
                : 'bg-surface-container-low text-on-surface-variant'
          }`}
        >
          {isRetrain ? (
            <AlertTriangle className="h-3.5 w-3.5 text-tertiary" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {gate.status}
        </span>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg bg-background border border-outline-variant/60 p-3">
          <div className="text-[11px] text-outline">Tổng mẫu Buffer</div>
          <div className="mt-1 text-lg font-bold font-mono text-on-surface">
            {gate.total_buffer_samples}
          </div>
        </div>
        <div className="rounded-lg bg-background border border-outline-variant/60 p-3">
          <div className="text-[11px] text-outline">Lô đồng nhất lớn nhất</div>
          <div className="mt-1 text-lg font-bold font-mono text-primary">
            {gate.max_homogeneous_batch} / {gate.min_pilot_batch_size}
          </div>
        </div>
        <div className="rounded-lg bg-background border border-outline-variant/60 p-3">
          <div className="text-[11px] text-outline">behavior_prob &gt; 0</div>
          <div className="mt-1 text-lg font-bold font-mono text-secondary">
            {(gate.behavior_prob_valid_rate * 100).toFixed(1)}%
          </div>
        </div>
        <div className="rounded-lg bg-background border border-outline-variant/60 p-3">
          <div className="text-[11px] text-outline">Mẫu Pilot thật</div>
          <div className="mt-1 text-lg font-bold font-mono text-on-surface">
            {gate.pilot_samples}
          </div>
        </div>
      </div>

      {Object.keys(gate.by_graph_version).length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
          {Object.entries(gate.by_graph_version).map(([gv, cnt]) => (
            <span
              key={gv}
              className="rounded-md bg-surface-container-low border border-outline-variant/60 px-2 py-0.5 font-mono text-on-surface-variant"
            >
              {gv}: {cnt}
            </span>
          ))}
        </div>
      )}
    </section>
  )
}
