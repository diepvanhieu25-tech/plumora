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
      <h4 className="mb-2 text-xs font-semibold text-outline">
        {title}
      </h4>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] border-collapse text-left text-xs tabular-nums">
          <thead>
            <tr className="border-b border-outline-variant text-outline">
              <th className="py-2 pr-3 font-medium">Chính sách (Policy)</th>
              <th className="px-2 py-2 font-medium">Mean Reward ± Std</th>
              <th className="px-2 py-2 font-medium">Completion</th>
              <th className="px-2 py-2 font-medium">Unmasked Invalid</th>
              <th className="pl-2 py-2 font-medium">Masked Violation</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-variant/60">
            {rows.map(([name, m]) => {
              const isGnn = name.toLowerCase().includes('gnn')
              return (
                <tr key={name} className={isGnn ? 'bg-primary-container/35 font-medium' : ''}>
                  <td className="py-2 pr-3 font-mono text-on-surface">{name}</td>
                  <td className="px-2 py-2 text-on-surface-variant">
                    {m.mean_reward.toFixed(2)} ± {m.std_reward.toFixed(2)}
                  </td>
                  <td className="px-2 py-2 text-primary">
                    {(m.completion_rate * 100).toFixed(1)}%
                  </td>
                  <td className="px-2 py-2 text-on-surface-variant">
                    {(m.invalid_action_rate * 100).toFixed(1)}%
                  </td>
                  <td className="pl-2 py-2 text-secondary">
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
      className="rounded-xl border border-outline-variant bg-surface-bright p-5"
      data-testid="admin-benchmark-4tier-table"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant/60 pb-3">
        <div className="flex items-center gap-2">
          <Award className="h-5 w-5 text-primary" />
          <h3 className="text-base font-semibold text-on-surface">
            Bảng đối sánh khoa học 4 cấp (In-Domain &amp; Zero-Shot)
          </h3>
        </div>
        <span className="text-xs text-outline font-mono">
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
