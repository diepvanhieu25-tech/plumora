import { Award } from 'lucide-react'
import type { BenchmarkPolicyMetrics, BenchmarkReportData } from '../../types/admin'

interface Benchmark4TierTableProps {
  report: BenchmarkReportData | null | undefined
}

const POLICY_LABELS: Record<string, string> = {
  heuristic_b1: 'Quy tắc tuần tự cơ bản (B1)',
  heuristic_b2: 'Quy tắc ưu tiên độ khó (B2)',
  heuristic_b3: 'Heuristic B3 + Ebbinghaus',
  dqn_mlp_unmasked: 'DQN MLP (Không lớp bảo vệ)',
  dqn_mlp_masked: 'DQN MLP (Có lớp bảo vệ)',
  gnn_ppo: 'GNN-PPO (Plumora AI)',
  gnn_ppo_v5_base: 'GNN-PPO v5.0 (Plumora AI)',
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
    <div className="space-y-2">
      <h4 className="text-xs font-semibold text-on-surface-variant">{title}</h4>
      <div className="overflow-x-auto">
        <table className="pl-data-table min-w-[620px] text-left text-xs tabular-nums">
          <thead>
            <tr>
              <th>Chính sách (Policy)</th>
              <th>Mean Reward ± Std</th>
              <th>Tỷ lệ hoàn thành</th>
              <th className="text-right">Sai tiên quyết thô</th>
              <th className="text-right">Vi phạm sau bảo vệ</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([name, m]) => {
              const isGnn = name.toLowerCase().includes('gnn')
              const completionPct = Math.round(m.completion_rate * 1000) / 10
              const invalidPct = m.invalid_action_rate * 100
              const maskedPct = m.masked_violation_rate * 100
              return (
                <tr key={name} className={isGnn ? 'pl-data-row-highlight' : ''}>
                  <td>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-on-surface">
                        {POLICY_LABELS[name] ?? name}
                      </span>
                      {isGnn && (
                        <span className="px-2 py-0.5 rounded-full bg-[#28B857] text-white text-[10px] font-bold">
                          Tốt nhất
                        </span>
                      )}
                    </div>
                    <div className="font-mono text-[10px] text-outline">{name}</div>
                  </td>
                  <td className="font-mono font-semibold text-on-surface">
                    {m.mean_reward.toFixed(2)}{' '}
                    <span className="font-normal text-outline">± {m.std_reward.toFixed(2)}</span>
                  </td>
                  <td>
                    <div className="flex items-center gap-2.5">
                      <div className="w-16 h-1.5 rounded-full bg-[#E8F1EC] overflow-hidden shrink-0">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.max(0, Math.min(100, completionPct))}%`,
                            background: isGnn
                              ? 'linear-gradient(90deg, #4FD165, #1FA356)'
                              : 'linear-gradient(90deg, #53C6FF, #0D7AE0)',
                          }}
                        />
                      </div>
                      <span
                        className={`font-mono font-semibold ${
                          isGnn ? 'text-[#15803D]' : 'text-[#0D7AE0]'
                        }`}
                      >
                        {completionPct.toFixed(1)}%
                      </span>
                    </div>
                  </td>
                  <td className="text-right font-mono">
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                        invalidPct === 0
                          ? 'bg-white text-[#15803D]'
                          : invalidPct < 5
                            ? 'bg-[#FEF4E4] text-[#C25E08]'
                            : 'bg-[#FFF1F2] text-[#BE123C]'
                      }`}
                    >
                      {invalidPct.toFixed(1)}%
                    </span>
                  </td>
                  <td className="text-right font-mono">
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                        maskedPct === 0
                          ? 'bg-white text-[#15803D]'
                          : 'bg-[#FFF1F2] text-[#BE123C]'
                      }`}
                    >
                      {maskedPct.toFixed(1)}%
                    </span>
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
      className="pl-surface-card p-6 space-y-5"
      data-testid="admin-benchmark-4tier-table"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E4EFE9]">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-full bg-[#E3F2FD] text-[#158AE2] flex items-center justify-center shrink-0">
            <Award className="h-4 w-4" aria-hidden="true" />
          </span>
          <h3 className="text-sm font-bold text-on-surface">
            Bảng đối sánh khoa học 4 cấp (In-Domain &amp; Zero-Shot)
          </h3>
        </div>
        <span className="px-3 py-1 rounded-full bg-[#F3F8F5] text-xs text-outline font-mono">
          Seed {report.eval_seed} • {report.episodes} episodes • SHA-256:{' '}
          <code className="font-mono text-on-surface">{report.checkpoint_sha256.slice(0, 10)}</code>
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
