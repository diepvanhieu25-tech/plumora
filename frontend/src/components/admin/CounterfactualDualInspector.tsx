import { useEffect, useState } from 'react'
import { CheckCircle2, Play, ShieldAlert, SlidersHorizontal, Users } from 'lucide-react'
import {
  apiAdminInspectPolicy,
  apiAdminListLearners,
  apiAdminRunSanityChecks,
} from '../../api/adminApi'
import type {
  AdminPilotLearnerCase,
  PolicyInspectResponse,
  PolicySanityChecksResponse,
} from '../../types/admin'
import { getDomainDisplayName } from '../../utils/learningUiFormatters'

interface CounterfactualDualInspectorProps {
  availableDomains: string[]
  onNotify?: (msg: string, tone?: 'success' | 'error' | 'info') => void
}

const MODE_VN: Record<string, string> = {
  Learn_New: 'Học bài mới',
  Deep_Probe: 'Đào sâu 5 tầng',
  Code_Practice: 'Thực hành Code Lab',
  Spaced_Review: 'Ôn tập định kỳ',
}

function summarizeCheckEvidence(id: string, evidence: Record<string, unknown>, passed: boolean): string {
  if (id === 'forgetting_monotonicity') {
    const fresh = Number(evidence.p_review_fresh ?? 0) * 100
    const after = Number(evidence.p_review_after_30d ?? 0) * 100
    return `Ưu tiên nhắc ôn tập tăng từ ${fresh.toFixed(1)}% lên ${after.toFixed(1)}% sau +30 ngày.`
  }
  if (id === 'goal_conditioned_shift') {
    const shift = Number(evidence.policy_l1_shift ?? 0)
    return `Gợi ý đổi theo mục tiêu nghề nghiệp (độ dịch chuyển ${shift.toFixed(2)}).`
  }
  if (id === 'fatigue_and_aptitude_shift') {
    const shift = Number(evidence.policy_l1_shift ?? 0)
    return `Phân phối gợi ý thích nghi theo tín hiệu mệt mỏi & năng lực cụm (độ dịch chuyển ${shift.toFixed(3)}).`
  }
  if (id === 'placement_cleared_depth50_probe_guard') {
    const mode = String(evidence.selected_mode ?? '')
    return passed
      ? `Khóa đẩy Lab/học lại Playbook (0%) trên bài đã vượt Placement 0.50; AI chuyển sang ${mode}.`
      : 'Phát hiện gợi ý vượt cấp hoặc học lại không cần thiết trên bài Placement 0.50.'
  }
  return passed
    ? 'Không gợi ý nhảy cóc bài thực hành Code khi học viên chưa vững nền tảng (0%).'
    : 'Phát hiện gợi ý vượt cấp khi học viên chưa đạt điều kiện.'
}

export function CounterfactualDualInspector({
  availableDomains,
  onNotify,
}: CounterfactualDualInspectorProps) {
  const domains =
    availableDomains.length > 0
      ? availableDomains
      : ['backend', 'frontend', 'devops', 'data_engineering', 'testing_qa']
  const [domainSlug, setDomainSlug] = useState(domains[0] ?? 'backend')
  const [domainSlugB, setDomainSlugB] = useState('')
  const [learners, setLearners] = useState<AdminPilotLearnerCase[]>([])
  const [learnerA, setLearnerA] = useState('')
  const [learnerB, setLearnerB] = useState('')
  const [offsetDays, setOffsetDays] = useState(0)
  const [offsetDaysB, setOffsetDaysB] = useState(30)
  const [resultA, setResultA] = useState<PolicyInspectResponse | null>(null)
  const [resultB, setResultB] = useState<PolicyInspectResponse | null>(null)
  const [sanity, setSanity] = useState<PolicySanityChecksResponse | null>(null)
  const [running, setRunning] = useState(false)
  const [runningSanity, setRunningSanity] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void apiAdminListLearners()
      .then((res) => {
        setLearners(res.learners)
        if (res.learners[0]) setLearnerA(res.learners[0].id)
      })
      .catch(() => undefined)
  }, [])

  const runComparisonWith = async (opts?: {
    domA?: string
    domB?: string
    uA?: string
    uB?: string
    offA?: number
    offB?: number
  }) => {
    const targetDomA = opts?.domA ?? domainSlug
    const targetDomB = (opts?.domB ?? domainSlugB) || targetDomA
    const targetUserA = opts?.uA ?? learnerA
    const targetUserB = opts?.uB ?? learnerB
    const targetOffA = opts?.offA ?? offsetDays
    const targetOffB = opts?.offB ?? (targetUserB ? targetOffA : Math.max(offsetDaysB, targetOffA + 30))
    setRunning(true)
    setError(null)
    try {
      const [resA, resB] = await Promise.all([
        apiAdminInspectPolicy({
          domain_slug: targetDomA,
          user_id: targetUserA || undefined,
          simulated_time_offset_days: targetOffA,
        }),
        apiAdminInspectPolicy({
          domain_slug: targetDomB,
          user_id: (targetUserB || targetUserA) || undefined,
          simulated_time_offset_days: targetOffB,
        }),
      ])
      setResultA(resA)
      setResultB(resB)
      onNotify?.('Đã chạy xong so sánh quyết định AI theo 2 kịch bản.', 'success')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi chạy kiểm thử suy luận AI'
      setError(msg)
      onNotify?.(msg, 'error')
    } finally {
      setRunning(false)
    }
  }

  const runComparison = () => void runComparisonWith()

  const applyPreset = (preset: 'forgetting' | 'learners' | 'goal') => {
    if (preset === 'forgetting') {
      const u = learnerA || learners[0]?.id || ''
      setLearnerB('')
      setDomainSlugB('')
      setOffsetDays(0)
      setOffsetDaysB(30)
      void runComparisonWith({ domA: domainSlug, domB: domainSlug, uA: u, uB: '', offA: 0, offB: 30 })
      return
    }
    if (preset === 'learners') {
      const sorted = [...learners].sort((a, b) => a.avg_mastery - b.avg_mastery)
      const novice = sorted[0]?.id || learnerA
      const advanced = sorted[sorted.length - 1]?.id || ''
      setLearnerA(novice)
      setLearnerB(advanced && advanced !== novice ? advanced : '')
      setDomainSlugB('')
      setOffsetDays(0)
      setOffsetDaysB(0)
      void runComparisonWith({ domA: domainSlug, domB: domainSlug, uA: novice, uB: advanced, offA: 0, offB: 0 })
      return
    }
    const altDomain = domains.find((d) => d !== domainSlug) || (domainSlug === 'backend' ? 'frontend' : 'backend')
    setLearnerB('')
    setDomainSlugB(altDomain)
    setOffsetDays(0)
    setOffsetDaysB(0)
    void runComparisonWith({ domA: domainSlug, domB: altDomain, uA: learnerA, uB: '', offA: 0, offB: 0 })
  }

  const handleSanityChecks = async () => {
    setRunningSanity(true)
    setError(null)
    try {
      const res = await apiAdminRunSanityChecks({ domain_slug: domainSlug })
      setSanity(res)
      onNotify?.(
        `Đã kiểm tra logic sư phạm: ${res.passed_count}/${res.total_checks} tiêu chí đạt.`,
        res.all_passed ? 'success' : 'info',
      )
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi chạy kiểm thử logic sư phạm'
      setError(msg)
      onNotify?.(msg, 'error')
    } finally {
      setRunningSanity(false)
    }
  }

  return (
    <section
      className="rounded-xl border border-outline-variant bg-surface-bright p-5"
      data-testid="admin-counterfactual-dual-inspector"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant/60 pb-4">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-5 w-5 text-secondary shrink-0" />
          <div>
            <h3 className="text-base font-semibold text-on-surface">
              Kiểm thử Logic Sư phạm &amp; So sánh Giả lập (What-If)
            </h3>
            <p className="text-xs text-outline">
              Kiểm tra xem AI có biết nhắc ôn bài khi học viên quên theo thời gian, hoặc đổi lộ trình khi đổi học viên/mục tiêu hay không.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleSanityChecks}
            disabled={runningSanity}
            data-testid="admin-run-sanity-checks-btn"
            className="inline-flex items-center gap-1.5 rounded-lg border border-secondary bg-secondary-container px-3 py-1.5 text-xs font-semibold text-secondary hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            {runningSanity ? 'Đang kiểm thử...' : 'Kiểm tra 5 nguyên tắc sư phạm'}
          </button>
          <button
            type="button"
            onClick={runComparison}
            disabled={running}
            data-testid="admin-run-dual-inspect-btn"
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-1.5 text-xs font-semibold text-on-primary hover:bg-primary-dim disabled:opacity-50 cursor-pointer"
          >
            <Play className="h-3.5 w-3.5" />
            {running ? 'Đang suy luận...' : 'So sánh gợi ý AI'}
          </button>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-semibold text-outline">Mẫu kiểm chứng nhanh:</span>
        <button
          type="button"
          disabled={running}
          onClick={() => applyPreset('forgetting')}
          data-testid="whatif-preset-forgetting"
          className="px-2.5 py-1 rounded-full border border-outline-variant bg-surface-container-low hover:bg-primary-container hover:text-primary text-[11px] font-medium cursor-pointer"
        >
          Quên sau +30 ngày
        </button>
        <button
          type="button"
          disabled={running || learners.length < 2}
          onClick={() => applyPreset('learners')}
          data-testid="whatif-preset-learners"
          className="px-2.5 py-1 rounded-full border border-outline-variant bg-surface-container-low hover:bg-primary-container hover:text-primary text-[11px] font-medium disabled:opacity-45 cursor-pointer"
        >
          Học viên mới vs Đã học
        </button>
        <button
          type="button"
          disabled={running}
          onClick={() => applyPreset('goal')}
          data-testid="whatif-preset-goal"
          className="px-2.5 py-1 rounded-full border border-outline-variant bg-surface-container-low hover:bg-primary-container hover:text-primary text-[11px] font-medium cursor-pointer"
        >
          Đổi mục tiêu chuyên ngành
        </button>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-4">
        <label className="text-xs font-medium text-on-surface-variant">
          Chuyên ngành
          <select
            value={domainSlug}
            onChange={(e) => setDomainSlug(e.target.value)}
            className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-bright px-2.5 py-1.5 text-xs text-on-surface"
          >
            {domains.map((d) => (
              <option key={d} value={d}>
                {getDomainDisplayName(d)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-on-surface-variant">
          Học viên A
          <select
            value={learnerA}
            onChange={(e) => setLearnerA(e.target.value)}
            className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-bright px-2.5 py-1.5 text-xs text-on-surface"
          >
            <option value="">Tài khoản hiện tại</option>
            {learners.map((l) => (
              <option key={l.id} value={l.id}>
                {l.username} ({l.cohort_type})
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-on-surface-variant">
          Học viên B (hoặc giả lập +30 ngày)
          <select
            value={learnerB}
            onChange={(e) => {
              setDomainSlugB('')
              setLearnerB(e.target.value)
            }}
            className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-bright px-2.5 py-1.5 text-xs text-on-surface"
          >
            <option value="">Cùng Học viên A sau +30 ngày</option>
            {learners.map((l) => (
              <option key={l.id} value={l.id}>
                {l.username} ({l.cohort_type})
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-on-surface-variant">
          Giả lập trôi thời gian: <strong className="text-on-surface">+{offsetDays} ngày</strong>
          <input
            type="range"
            min={0}
            max={60}
            step={5}
            value={offsetDays}
            onChange={(e) => setOffsetDays(Number(e.target.value))}
            className="mt-2 w-full accent-primary"
          />
        </label>
      </div>

      {error && (
        <div className="mt-3 rounded-lg bg-error-container p-3 text-xs text-error">{error}</div>
      )}

      {sanity && (
        <div
          className="mt-4 rounded-xl border border-outline-variant bg-background p-4"
          data-testid="admin-sanity-results"
        >
          <div className="mb-2.5 flex items-center justify-between text-xs font-semibold text-on-surface">
            <span>
              Kết quả kiểm tra nguyên tắc sư phạm ({sanity.passed_count}/{sanity.total_checks} Đạt)
            </span>
            <span className="font-mono text-[11px] text-outline">{sanity.model_version}</span>
          </div>
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {sanity.checks.map((c) => (
              <div
                key={c.id}
                className={`rounded-lg border p-3 text-xs space-y-1.5 ${
                  c.passed
                    ? 'border-primary/25 bg-primary-container/50 text-on-primary-container'
                    : 'border-ai-sunlit-border bg-ai-sunlit-bg text-ai-sunlit-text'
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold">
                  {c.passed ? (
                    <CheckCircle2 className="h-4 w-4 text-primary shrink-0" />
                  ) : (
                    <ShieldAlert className="h-4 w-4 text-tertiary shrink-0" />
                  )}
                  <span>{c.title}</span>
                </div>
                <p className="text-[11px] leading-relaxed text-on-surface-variant">
                  {summarizeCheckEvidence(c.id, c.evidence, c.passed)}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {resultA && resultB && (() => {
        const vA = Number(resultA.value_estimate_v ?? 0)
        const vB = Number(resultB.value_estimate_v ?? 0)
        const deltaV = vB - vA
        const pct = vA !== 0 ? (deltaV / Math.abs(vA)) * 100 : 0
        const modeA = MODE_VN[resultA.selected_action.learning_mode] ?? resultA.selected_action.learning_mode
        const modeB = MODE_VN[resultB.selected_action.learning_mode] ?? resultB.selected_action.learning_mode
        const actionChanged =
          resultA.selected_action.concept_slug !== resultB.selected_action.concept_slug ||
          resultA.selected_action.learning_mode !== resultB.selected_action.learning_mode
        return (
          <div
            data-testid="whatif-delta-summary"
            className="mt-4 rounded-xl border border-primary/25 bg-primary-container/40 px-4 py-3 text-xs text-on-primary-container flex flex-wrap items-center justify-between gap-2"
          >
            <span>
              <strong>Chênh lệch kỳ vọng V(s):</strong>{' '}
              <span className="font-mono font-semibold">
                {deltaV >= 0 ? '+' : ''}
                {deltaV.toFixed(2)} ({pct >= 0 ? '+' : ''}
                {pct.toFixed(1)}%)
              </span>
            </span>
            <span>
              {actionChanged
                ? `Hành động dịch chuyển: ${resultA.selected_action.concept_slug} (${modeA}) -> ${resultB.selected_action.concept_slug} (${modeB})`
                : `Giữ nguyên hành động tối ưu: ${resultA.selected_action.concept_slug} (${modeA})`}
            </span>
          </div>
        )
      })()}

      {(resultA || resultB) && (
        <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2">
          {[
            { label: 'Kịch bản A', data: resultA },
            { label: domainSlugB ? `Kịch bản B (${domainSlugB})` : learnerB ? 'Kịch bản B' : `Kịch bản B (Sau +${offsetDaysB} ngày)`, data: resultB },
          ].map(({ label, data }) =>
            data ? (
              <div key={label} className="rounded-xl border border-outline-variant bg-background p-4 text-xs">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-on-surface">
                    <Users className="h-3.5 w-3.5 text-primary" />
                    {label} (+{data.simulated_time_offset_days} ngày)
                  </span>
                  <span className="rounded bg-surface-bright px-2 py-0.5 font-mono text-[11px] border border-outline-variant">
                    Điểm kỳ vọng V(s): {Number(data.value_estimate_v ?? 0).toFixed(2)}
                  </span>
                </div>
                <div className="mt-2 rounded-lg bg-surface-bright p-3 border border-outline-variant space-y-1">
                  <div className="text-[11px] text-outline">Bài AI đề xuất tiếp theo</div>
                  <div className="text-sm font-semibold text-primary">
                    {data.selected_action.concept_slug} ·{' '}
                    {MODE_VN[data.selected_action.learning_mode] ?? data.selected_action.learning_mode}
                  </div>
                  <div className="text-[11px] text-on-surface-variant">
                    {data.selected_action.guardrail_applied
                      ? 'Lớp bảo vệ tiên quyết đã tự điều chỉnh'
                      : 'AI chọn trực tiếp hợp lệ'}{' '}
                    · Hợp lệ trước lọc: {data.unmasked_valid ? 'Có' : 'Không'}
                  </div>
                </div>
              </div>
            ) : null,
          )}
        </div>
      )}
    </section>
  )
}
