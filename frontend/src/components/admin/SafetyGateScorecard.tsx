import { Check, CheckCircle2, ShieldAlert, ShieldCheck, XCircle } from 'lucide-react'
import type { ModelRegistryItem } from '../../types/admin'

function translateBlockReasons(model: ModelRegistryItem, klTargetMax: number): string[] {
  const m = model.eval_metrics
  const rawReasons = m?.block_reasons ?? []
  const reasons: string[] = []
  for (const r of rawReasons) {
    if (r.toLowerCase().includes('kl')) {
      reasons.push(`Độ lệch chính sách KL (${model.kl_divergence.toFixed(4)}) vượt ngưỡng an toàn (${klTargetMax}).`)
    } else if (r.toLowerCase().includes('unmasked')) {
      reasons.push(
        `Tỷ lệ AI thô chọn bài sai tiên quyết (${((m?.invalid_action_rate_unmasked ?? 0) * 100).toFixed(1)}%) vượt mức 5.0%.`,
      )
    } else if (r.toLowerCase().includes('masked') || r.toLowerCase().includes('guardrail')) {
      reasons.push('Phát hiện gợi ý vi phạm điều kiện tiên quyết sau lớp bảo vệ (> 0%).')
    } else if (r.toLowerCase().includes('reward')) {
      reasons.push(
        `Hiệu quả so với bản đang chạy (${(m?.mean_reward_ratio_vs_prod ?? 0).toFixed(3)}) thấp hơn mức tối thiểu 0.98.`,
      )
    } else {
      reasons.push(r)
    }
  }
  if (reasons.length === 0 && model.gate_verdict === 'BLOCKED') {
    if (model.kl_divergence > klTargetMax) {
      reasons.push(`Độ lệch KL (${model.kl_divergence.toFixed(4)}) vượt ngưỡng ${klTargetMax}.`)
    }
    if ((m?.invalid_action_rate_unmasked ?? 0) >= 0.05) {
      reasons.push(
        `Tỷ lệ chọn sai tiên quyết thô (${((m?.invalid_action_rate_unmasked ?? 0) * 100).toFixed(1)}%) >= 5.0%.`,
      )
    }
    if ((m?.masked_violation_rate ?? 0) > 0) {
      reasons.push('Vi phạm điều kiện tiên quyết sau lớp bảo vệ > 0.0%.')
    }
    if (m?.mean_reward_ratio_vs_prod != null && m.mean_reward_ratio_vs_prod < 0.98) {
      reasons.push(`Hiệu quả so với bản Prod (${m.mean_reward_ratio_vs_prod.toFixed(3)}) < 0.98.`)
    }
  }
  return reasons
}

export interface SafetyGateScorecardProps {
  activeModel: ModelRegistryItem | null
  selectedCandidate: ModelRegistryItem | null
  klMax: number
  busyAction: string | null
  onRequestActivate: (model: ModelRegistryItem) => void
}

export function SafetyGateScorecard({
  activeModel,
  selectedCandidate,
  klMax,
  busyAction,
  onRequestActivate,
}: SafetyGateScorecardProps) {
  const blockReasons = selectedCandidate ? translateBlockReasons(selectedCandidate, klMax) : []
  const isPassed = selectedCandidate?.gate_verdict === 'PASSED'

  const criteriaRows = selectedCandidate
    ? [
        {
          id: 'kl',
          label: 'Độ ổn định chính sách (KL)',
          threshold: `<= ${klMax.toFixed(4)}`,
          prodVal: activeModel ? activeModel.kl_divergence.toFixed(4) : '--',
          candVal: selectedCandidate.kl_divergence.toFixed(4),
          passed: selectedCandidate.kl_divergence <= klMax,
        },
        {
          id: 'unmasked',
          label: 'Tỷ lệ gợi ý sai tiên quyết (thô)',
          threshold: '< 5.0%',
          prodVal:
            activeModel?.eval_metrics?.invalid_action_rate_unmasked != null
              ? `${(activeModel.eval_metrics.invalid_action_rate_unmasked * 100).toFixed(2)}%`
              : '0.00%',
          candVal:
            selectedCandidate.eval_metrics?.invalid_action_rate_unmasked != null
              ? `${(selectedCandidate.eval_metrics.invalid_action_rate_unmasked * 100).toFixed(2)}%`
              : '--',
          passed: (selectedCandidate.eval_metrics?.invalid_action_rate_unmasked ?? 0) < 0.05,
        },
        {
          id: 'masked',
          label: 'Vi phạm sau lớp bảo vệ',
          threshold: '0.0%',
          prodVal:
            activeModel?.eval_metrics?.masked_violation_rate != null
              ? `${(activeModel.eval_metrics.masked_violation_rate * 100).toFixed(2)}%`
              : '0.00%',
          candVal:
            selectedCandidate.eval_metrics?.masked_violation_rate != null
              ? `${(selectedCandidate.eval_metrics.masked_violation_rate * 100).toFixed(2)}%`
              : '--',
          passed: (selectedCandidate.eval_metrics?.masked_violation_rate ?? 0) === 0,
        },
        {
          id: 'reward',
          label: 'Hiệu quả so với bản đang chạy',
          threshold: '>= 0.980',
          prodVal: '1.000',
          candVal:
            selectedCandidate.eval_metrics?.mean_reward_ratio_vs_prod != null
              ? selectedCandidate.eval_metrics.mean_reward_ratio_vs_prod.toFixed(3)
              : '--',
          passed: (selectedCandidate.eval_metrics?.mean_reward_ratio_vs_prod ?? 1) >= 0.98,
        },
      ]
    : []

  return (
    <div className="lg:col-span-7 space-y-5">
      <div
        className="pl-surface-card p-6 space-y-4"
        data-testid="head-to-head-safety-scorecard"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-full bg-[#E4F7EB] text-[#1FA356] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-on-surface">
                So sánh an toàn trước khi đưa vào sử dụng
              </h2>
              <p className="text-[11px] text-outline">
                Đối chiếu 4 tiêu chí kiểm định giữa phiên bản đang chọn và bản AI hiện hành trên 200 kịch bản học tập.
              </p>
            </div>
          </div>

          {selectedCandidate && (
            <span
              className={`px-3 py-1 rounded-full font-mono text-xs font-bold ${
                isPassed
                  ? 'bg-[#E4F7EB] text-[#15803D]'
                  : 'bg-[#FFF1F2] text-[#BE123C]'
              }`}
            >
              {isPassed ? 'ĐẠT CHUẨN AN TOÀN' : 'BỊ CHẶN'}
            </span>
          )}
        </div>

        {selectedCandidate ? (
          <>
            <div className="overflow-x-auto">
              <table className="pl-data-table text-left text-xs tabular-nums">
                <thead>
                  <tr>
                    <th className="min-w-[205px]">Tiêu chí an toàn</th>
                    <th className="whitespace-nowrap">
                      <span className="block">Đang chạy</span>
                      <span
                        className="block max-w-[130px] truncate font-mono text-[10px] font-normal text-outline"
                        title={activeModel?.version_tag ?? '--'}
                      >
                        {activeModel?.version_tag ?? '--'}
                      </span>
                    </th>
                    <th>
                      <span className="block">Đang xem</span>
                      <span
                        className="block max-w-[155px] truncate font-mono text-[10px] font-normal text-outline"
                        title={selectedCandidate.version_tag}
                      >
                        {selectedCandidate.version_tag}
                      </span>
                    </th>
                    <th className="text-right whitespace-nowrap">Kết quả</th>
                  </tr>
                </thead>
                <tbody>
                  {criteriaRows.map((row) => (
                    <tr
                      key={row.id}
                      className={row.passed ? 'pl-data-row-highlight' : 'pl-data-row-danger'}
                    >
                      <td>
                        <div className="flex items-start gap-2">
                          {row.passed ? (
                            <CheckCircle2
                              className="w-4 h-4 text-[#1FA356] shrink-0 mt-0.5"
                              aria-hidden="true"
                            />
                          ) : (
                            <XCircle
                              className="w-4 h-4 text-[#BE123C] shrink-0 mt-0.5"
                              aria-hidden="true"
                            />
                          )}
                          <div>
                            <div className="font-semibold text-on-surface">{row.label}</div>
                            <div className="font-mono text-[10px] text-outline">
                              Chuẩn: {row.threshold}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="font-mono text-on-surface-variant">
                        {row.prodVal}
                      </td>
                      <td
                        className={`font-mono font-bold ${
                          row.passed ? 'text-[#15803D]' : 'text-[#BE123C]'
                        }`}
                      >
                        {row.candVal}
                      </td>
                      <td className="text-right">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                            row.passed
                              ? 'bg-white text-[#15803D]'
                              : 'bg-white text-[#BE123C]'
                          }`}
                        >
                          {row.passed ? 'Đạt' : 'Không đạt'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {selectedCandidate.gate_verdict === 'BLOCKED' && blockReasons.length > 0 && (
              <div
                role="alert"
                className="p-4 rounded-2xl bg-[#FFF1F2] border border-[#FECDD3] space-y-1.5 text-xs text-[#9F1239]"
              >
                <div className="font-semibold flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Lý do phiên bản này bị chặn:</span>
                </div>
                <ul className="list-disc pl-5 space-y-0.5">
                  {blockReasons.map((reason, idx) => (
                    <li key={idx}>{reason}</li>
                  ))}
                </ul>
              </div>
            )}

            {!selectedCandidate.is_active && (
              <div className="flex items-center justify-end pt-1">
                <button
                  type="button"
                  disabled={busyAction !== null || selectedCandidate.gate_verdict !== 'PASSED'}
                  onClick={() => onRequestActivate(selectedCandidate)}
                  data-testid="activate-candidate-btn"
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#15803D] hover:bg-[#116832] active:scale-[0.98] text-white shadow-[0_8px_20px_-10px_rgba(21,128,61,0.45)] disabled:opacity-45 disabled:cursor-not-allowed text-xs font-bold transition-all cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {selectedCandidate.gate_verdict === 'PASSED'
                      ? `Kích hoạt ${selectedCandidate.version_tag}`
                      : 'Bị khóa (Chưa đạt chuẩn an toàn)'}
                  </span>
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="p-6 text-center text-xs text-[#57534E]">
            Chưa có phiên bản AI nào trong kho lưu trữ.
          </div>
        )}
      </div>
    </div>
  )
}
