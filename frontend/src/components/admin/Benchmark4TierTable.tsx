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
  ppo_mlp_unmasked: 'PPO MLP (Không lớp bảo vệ)',
  ppo_mlp_masked: 'PPO MLP (Có lớp bảo vệ)',
  gnn_ppo_unmasked: 'GNN-PPO (Không lớp bảo vệ)',
  gnn_ppo_masked: 'GNN-PPO v6.1 (Plumora AI)',
  gnn_ppo: 'GNN-PPO (Plumora AI)',
  gnn_ppo_v5_base: 'GNN-PPO v5.0 (Plumora AI)',
  gnn_ppo_v6_base: 'GNN-PPO v6.0 (Plumora AI)',
  gnn_ppo_v6_1_base: 'GNN-PPO v6.1 (Plumora AI)',
}

const HIGHLIGHTED_GNN_POLICIES = new Set([
  'gnn_ppo_masked',
  'gnn_ppo_v6_1_base',
  'gnn_ppo_v6_base',
  'gnn_ppo_v5_base',
  'gnn_ppo',
])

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
              const isGnn = HIGHLIGHTED_GNN_POLICIES.has(name)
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
                        <span className="px-2 py-0.5 rounded-full bg-primary text-on-primary text-[10px] font-bold">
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
                      <div className="w-16 h-1.5 rounded-full bg-surface-container-low overflow-hidden shrink-0">
                        <div
                          className={`h-full rounded-full ${isGnn ? 'bg-primary' : 'bg-secondary'}`}
                          style={{
                            width: `${Math.max(0, Math.min(100, completionPct))}%`,
                          }}
                        />
                      </div>
                      <span
                        className={`font-mono font-semibold ${
                          isGnn ? 'text-primary' : 'text-secondary'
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
                          ? 'bg-primary-container text-primary'
                          : invalidPct < 5
                            ? 'bg-ai-sunlit-bg text-ai-sunlit-text'
                            : 'bg-error-container text-error'
                      }`}
                    >
                      {invalidPct.toFixed(1)}%
                    </span>
                  </td>
                  <td className="text-right font-mono">
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                        maskedPct === 0
                          ? 'bg-primary-container text-primary'
                          : 'bg-error-container text-error'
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
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-outline-variant">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-full bg-secondary-container text-secondary flex items-center justify-center shrink-0">
            <Award className="h-4 w-4" aria-hidden="true" />
          </span>
          <h3 className="text-sm font-bold text-on-surface">
            Bảng đối sánh khoa học 4 cấp (In-Domain &amp; Zero-Shot)
          </h3>
        </div>
        <span className="px-3 py-1 rounded-full bg-surface-container-low text-xs text-outline font-mono">
          Seed {report.eval_seed} • {report.episodes} episodes • SHA-256:{' '}
          <code className="font-mono text-on-surface">{report.checkpoint_sha256.slice(0, 10)}</code>
        </span>
      </div>
      {report.scenario_a_se_adaptive ? (
        <>
          <MetricRows
            title="Kịch bản A — Master Unified SE DAG (Adaptive 33 nút)"
            entries={report.scenario_a_se_adaptive}
          />
          <MetricRows
            title="Kịch bản B — 5 Lĩnh vực Chuyên sâu (Focused Domains)"
            entries={report.scenario_b_focused_domains ?? {}}
          />
          <MetricRows
            title="Kịch bản C — Chuyển giao Zero-Shot (Unseen Cloud & Security Graph)"
            entries={report.scenario_c_zero_shot_transfer ?? {}}
          />
        </>
      ) : (
        <>
          <MetricRows
            title="Kịch bản A — Đồ thị đã biết (In-Domain)"
            entries={report.scenario_a_known_domains ?? {}}
          />
          <MetricRows
            title="Kịch bản B — Chuyển giao Zero-Shot (Unseen Graph)"
            entries={report.scenario_b_zero_shot_transfer ?? {}}
          />
        </>
      )}
    </section>
  )
}
