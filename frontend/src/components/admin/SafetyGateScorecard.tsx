import { Check, ShieldAlert, ShieldCheck } from 'lucide-react'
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

  return (
    <div className="lg:col-span-7 space-y-5">
      <div
        className="bg-surface-bright rounded-2xl border-2 border-outline-variant p-5 space-y-4"
        data-testid="head-to-head-safety-scorecard"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-outline-variant/60">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-secondary" aria-hidden="true" />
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
                selectedCandidate.gate_verdict === 'PASSED'
                  ? 'bg-secondary text-on-secondary'
                  : 'bg-error text-on-error'
              }`}
            >
              {selectedCandidate.gate_verdict === 'PASSED' ? 'ĐẠT CHUẨN AN TOÀN' : 'BỊ CHẶN'}
            </span>
          )}
        </div>

        {selectedCandidate ? (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-outline-variant text-outline font-mono text-xs">
                    <th className="py-2.5 px-3 min-w-[175px]">Tiêu chí an toàn</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Chuẩn yêu cầu</th>
                    <th className="py-2.5 px-3">
                      <span className="block">Đang chạy</span>
                      <span
                        className="block max-w-[140px] truncate text-[11px] font-normal"
                        title={activeModel?.version_tag ?? '--'}
                      >
                        {activeModel?.version_tag ?? '--'}
                      </span>
                    </th>
                    <th className="py-2.5 px-3 bg-[#F0FDF4] text-[#14532D]">
                      <span className="block">Đang xem</span>
                      <span
                        className="block max-w-[155px] truncate text-[11px] font-normal"
                        title={selectedCandidate.version_tag}
                      >
                        {selectedCandidate.version_tag}
                      </span>
                    </th>
                  </tr>
                </thead>
                <tbody className="font-mono divide-y divide-[#E7EFE7]">
                  <tr>
                    <td className="py-2.5 px-3 font-sans font-semibold">
                      Độ ổn định chính sách (KL)
                    </td>
                    <td className="py-2.5 px-3">&le; {klMax.toFixed(4)}</td>
                    <td className="py-2.5 px-3">
                      {activeModel ? activeModel.kl_divergence.toFixed(4) : '--'}
                    </td>
                    <td
                      className={`py-2.5 px-3 font-bold ${
                        selectedCandidate.kl_divergence <= klMax
                          ? 'text-[#15803D]'
                          : 'text-[#9F1239]'
                      }`}
                    >
                      {selectedCandidate.kl_divergence.toFixed(4)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 font-sans font-semibold">
                      Tỷ lệ gợi ý sai tiên quyết (thô)
                    </td>
                    <td className="py-2.5 px-3">&lt; 5.0%</td>
                    <td className="py-2.5 px-3">
                      {activeModel?.eval_metrics?.invalid_action_rate_unmasked != null
                        ? `${(activeModel.eval_metrics.invalid_action_rate_unmasked * 100).toFixed(2)}%`
                        : '0.00%'}
                    </td>
                    <td
                      className={`py-2.5 px-3 font-bold ${
                        (selectedCandidate.eval_metrics?.invalid_action_rate_unmasked ?? 0) < 0.05
                          ? 'text-[#15803D]'
                          : 'text-[#9F1239]'
                      }`}
                    >
                      {selectedCandidate.eval_metrics?.invalid_action_rate_unmasked != null
                        ? `${(selectedCandidate.eval_metrics.invalid_action_rate_unmasked * 100).toFixed(2)}%`
                        : '--'}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 font-sans font-semibold">
                      Vi phạm sau lớp bảo vệ
                    </td>
                    <td className="py-2.5 px-3">0.0%</td>
                    <td className="py-2.5 px-3">
                      {activeModel?.eval_metrics?.masked_violation_rate != null
                        ? `${(activeModel.eval_metrics.masked_violation_rate * 100).toFixed(2)}%`
                        : '0.00%'}
                    </td>
                    <td
                      className={`py-2.5 px-3 font-bold ${
                        (selectedCandidate.eval_metrics?.masked_violation_rate ?? 0) === 0
                          ? 'text-[#15803D]'
                          : 'text-[#9F1239]'
                      }`}
                    >
                      {selectedCandidate.eval_metrics?.masked_violation_rate != null
                        ? `${(selectedCandidate.eval_metrics.masked_violation_rate * 100).toFixed(2)}%`
                        : '--'}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 font-sans font-semibold">
                      Hiệu quả so với bản đang chạy
                    </td>
                    <td className="py-2.5 px-3">&ge; 0.980</td>
                    <td className="py-2.5 px-3">1.000</td>
                    <td
                      className={`py-2.5 px-3 font-bold ${
                        (selectedCandidate.eval_metrics?.mean_reward_ratio_vs_prod ?? 1) >= 0.98
                          ? 'text-[#15803D]'
                          : 'text-[#9F1239]'
                      }`}
                    >
                      {selectedCandidate.eval_metrics?.mean_reward_ratio_vs_prod != null
                        ? selectedCandidate.eval_metrics.mean_reward_ratio_vs_prod.toFixed(3)
                        : '--'}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {selectedCandidate.gate_verdict === 'BLOCKED' && blockReasons.length > 0 && (
              <div
                role="alert"
                className="p-4 rounded-xl bg-[#FFF1F2] border border-[#FDA4AF] space-y-1.5 text-xs text-[#9F1239]"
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
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl pl-btn-tactile-emerald disabled:opacity-45 disabled:cursor-not-allowed text-xs font-bold cursor-pointer"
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
