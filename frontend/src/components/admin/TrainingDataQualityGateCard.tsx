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
      className="rounded-xl border border-stone-200 bg-white p-5 shadow-xs"
      data-testid="admin-training-quality-gate"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Database className="h-5 w-5 text-emerald-700" />
          <h3 className="text-sm font-semibold text-stone-900">
            Cổng Chất lượng Dữ liệu Huấn luyện (Training Data Quality Gate)
          </h3>
        </div>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
            isRetrain
              ? 'bg-amber-100 text-amber-900'
              : isReady
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-stone-100 text-stone-700'
          }`}
        >
          {isRetrain ? <AlertTriangle className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
          {gate.status}
        </span>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg bg-stone-50 p-3">
          <div className="text-[11px] text-stone-500">Tổng mẫu Buffer</div>
          <div className="mt-1 text-lg font-bold text-stone-900">{gate.total_buffer_samples}</div>
        </div>
        <div className="rounded-lg bg-stone-50 p-3">
          <div className="text-[11px] text-stone-500">Lô đồng nhất lớn nhất</div>
          <div className="mt-1 text-lg font-bold text-emerald-700">
            {gate.max_homogeneous_batch} / {gate.min_pilot_batch_size}
          </div>
        </div>
        <div className="rounded-lg bg-stone-50 p-3">
          <div className="text-[11px] text-stone-500">behavior_prob &gt; 0</div>
          <div className="mt-1 text-lg font-bold text-teal-700">
            {(gate.behavior_prob_valid_rate * 100).toFixed(1)}%
          </div>
        </div>
        <div className="rounded-lg bg-stone-50 p-3">
          <div className="text-[11px] text-stone-500">Mẫu Pilot thật</div>
          <div className="mt-1 text-lg font-bold text-stone-900">{gate.pilot_samples}</div>
        </div>
      </div>

      {Object.keys(gate.by_graph_version).length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
          {Object.entries(gate.by_graph_version).map(([gv, cnt]) => (
            <span
              key={gv}
              className="rounded-md bg-stone-100 px-2 py-0.5 font-mono text-stone-700"
            >
              {gv}: {cnt}
            </span>
          ))}
        </div>
      )}
    </section>
  )
}
