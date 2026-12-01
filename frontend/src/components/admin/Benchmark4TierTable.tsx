import { Award } from 'lucide-react'
import type { BenchmarkPolicyMetrics, BenchmarkReportData } from '../../types/admin'

interface Benchmark4TierTableProps {
  report: BenchmarkReportData | null | undefined
}

function MetricRows({
  title,
  entries,
}: {
  title: string
  entries: Record<string, BenchmarkPolicyMetrics>
}) {
  const rows = Object.entries(entries)
  if (rows.length === 0) return null
  return (
    <div className="mt-4">
      <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-stone-500">
        {title}
      </h4>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-stone-200 text-stone-500">
              <th className="py-2 pr-3 font-medium">Chính sách (Policy)</th>
              <th className="px-2 py-2 font-medium">Mean Reward ± Std</th>
              <th className="px-2 py-2 font-medium">Completion</th>
              <th className="px-2 py-2 font-medium">Unmasked Invalid</th>
              <th className="pl-2 py-2 font-medium">Masked Violation</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {rows.map(([name, m]) => {
              const isGnn = name.toLowerCase().includes('gnn')
              return (
                <tr key={name} className={isGnn ? 'bg-emerald-50/60 font-medium' : ''}>
                  <td className="py-2 pr-3 font-mono text-stone-900">{name}</td>
                  <td className="px-2 py-2 text-stone-800">
                    {m.mean_reward.toFixed(2)} ± {m.std_reward.toFixed(2)}
                  </td>
                  <td className="px-2 py-2 text-emerald-700">
                    {(m.completion_rate * 100).toFixed(1)}%
                  </td>
                  <td className="px-2 py-2 text-stone-700">
                    {(m.invalid_action_rate * 100).toFixed(1)}%
                  </td>
                  <td className="pl-2 py-2 text-teal-700">
                    {(m.masked_violation_rate * 100).toFixed(1)}%
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function Benchmark4TierTable({ report }: Benchmark4TierTableProps) {
  if (!report) {
    return null
  }
  return (
    <section
      className="rounded-xl border border-stone-200 bg-white p-5"
      data-testid="admin-benchmark-4tier-table"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-3">
        <div className="flex items-center gap-2">
          <Award className="h-5 w-5 text-emerald-700" />
          <h3 className="text-base font-semibold text-stone-900">
            Bảng Đối sánh Khoa học 4 Cấp (In-Domain & Zero-Shot)
          </h3>
        </div>
        <span className="text-xs text-stone-500">
          Seed {report.eval_seed} • {report.episodes} episodes • SHA-256:{' '}
          <code className="font-mono">{report.checkpoint_sha256.slice(0, 10)}</code>
        </span>
      </div>
      <MetricRows
        title="Kịch bản A — Đồ thị đã biết (In-Domain)"
        entries={report.scenario_a_known_domains ?? {}}
      />
      <MetricRows
        title="Kịch bản B — Chuyển giao Zero-Shot (Unseen Graph)"
        entries={report.scenario_b_zero_shot_transfer ?? {}}
      />
    </section>
  )
}
