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

interface CounterfactualDualInspectorProps {
  availableDomains: string[]
}

export function CounterfactualDualInspector({
  availableDomains,
}: CounterfactualDualInspectorProps) {
  const domains = availableDomains.length > 0 ? availableDomains : ['backend', 'frontend', 'devops', 'data_engineering', 'testing_qa']
  const [domainSlug, setDomainSlug] = useState(domains[0] ?? 'backend')
  const [learners, setLearners] = useState<AdminPilotLearnerCase[]>([])
  const [learnerA, setLearnerA] = useState('')
  const [learnerB, setLearnerB] = useState('')
  const [offsetDays, setOffsetDays] = useState(0)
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
        if (res.learners[1]) setLearnerB(res.learners[1].id)
      })
      .catch(() => undefined)
  }, [])

  const runComparison = async () => {
    setRunning(true)
    setError(null)
    try {
      const [resA, resB] = await Promise.all([
        apiAdminInspectPolicy({
          domain_slug: domainSlug,
          user_id: learnerA || undefined,
          simulated_time_offset_days: offsetDays,
        }),
        learnerB
          ? apiAdminInspectPolicy({
              domain_slug: domainSlug,
              user_id: learnerB,
              simulated_time_offset_days: offsetDays,
            })
          : apiAdminInspectPolicy({
              domain_slug: domainSlug,
              user_id: learnerA || undefined,
              simulated_time_offset_days: Math.max(30, offsetDays + 30),
            }),
      ])
      setResultA(resA)
      setResultB(resB)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi chạy Thanh tra Suy luận')
    } finally {
      setRunning(false)
    }
  }

  const handleSanityChecks = async () => {
    setRunningSanity(true)
    setError(null)
    try {
      const res = await apiAdminRunSanityChecks({ domain_slug: domainSlug })
      setSanity(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi chạy Sanity Checks')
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
          <SlidersHorizontal className="h-5 w-5 text-secondary" />
          <div>
            <h3 className="text-base font-semibold text-on-surface">
              Thanh tra suy luận song song &amp; 3 kiểm thử đơn điệu sư phạm
            </h3>
            <p className="text-xs text-outline">
              So sánh trực tiếp quyết định GNN-PPO giữa 2 học viên thật hoặc mô phỏng quên What-If (+Ngày).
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
            {runningSanity ? 'Đang kiểm thử...' : 'Chạy 3 Sanity Checks'}
          </button>
          <button
            type="button"
            onClick={runComparison}
            disabled={running}
            data-testid="admin-run-dual-inspect-btn"
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-1.5 text-xs font-semibold text-on-primary hover:bg-primary-dim disabled:opacity-50 cursor-pointer"
          >
            <Play className="h-3.5 w-3.5" />
            {running ? 'Đang suy luận...' : 'So sánh Policy'}
          </button>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-4">
        <label className="text-xs font-medium text-on-surface-variant">
          Lĩnh vực (động)
          <select
            value={domainSlug}
            onChange={(e) => setDomainSlug(e.target.value)}
            className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-bright px-2.5 py-1.5 text-xs text-on-surface"
          >
            {domains.map((d) => (
              <option key={d} value={d}>
                {d}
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
          Học viên B (hoặc What-If +30d)
          <select
            value={learnerB}
            onChange={(e) => setLearnerB(e.target.value)}
            className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-bright px-2.5 py-1.5 text-xs text-on-surface"
          >
            <option value="">Cùng Học viên A ở +30 ngày</option>
            {learners.map((l) => (
              <option key={l.id} value={l.id}>
                {l.username} ({l.cohort_type})
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-on-surface-variant">
          What-If +Ngày: <strong className="text-on-surface">+{offsetDays}d</strong>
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
        <div className="mt-4 rounded-xl border border-outline-variant bg-background p-4" data-testid="admin-sanity-results">
          <div className="mb-2 flex items-center justify-between text-xs font-semibold text-on-surface">
            <span>
              Kết quả 3 Bài Kiểm thử Đơn điệu ({sanity.passed_count}/{sanity.total_checks} PASS)
            </span>
            <span className="font-mono text-[11px] text-outline">{sanity.model_version}</span>
          </div>
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
            {sanity.checks.map((c) => (
              <div
                key={c.id}
                className={`rounded-lg border p-3 text-xs ${
                  c.passed
                    ? 'border-primary/25 bg-primary-container/50 text-on-primary-container'
                    : 'border-ai-sunlit-border bg-ai-sunlit-bg text-ai-sunlit-text'
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold">
                  {c.passed ? (
                    <CheckCircle2 className="h-4 w-4 text-primary" />
                  ) : (
                    <ShieldAlert className="h-4 w-4 text-tertiary" />
                  )}
                  {c.title}
                </div>
                <pre className="mt-1.5 overflow-x-auto font-mono text-[10px] text-on-surface-variant">
                  {JSON.stringify(c.evidence)}
                </pre>
              </div>
            ))}
          </div>
        </div>
      )}

      {(resultA || resultB) && (
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          {[
            { label: 'Kịch bản A', data: resultA },
            { label: learnerB ? 'Kịch bản B' : 'Kịch bản B (What-If +30d)', data: resultB },
          ].map(({ label, data }) =>
            data ? (
              <div key={label} className="rounded-xl border border-outline-variant bg-background p-4 text-xs">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-on-surface">
                    <Users className="h-3.5 w-3.5 text-primary" />
                    {label} (+{data.simulated_time_offset_days}d)
                  </span>
                  <span className="rounded bg-surface-bright px-2 py-0.5 font-mono text-[11px] border border-outline-variant">
                    V(s) = {data.value_estimate_v ?? 0}
                  </span>
                </div>
                <div className="mt-2 rounded-lg bg-surface-bright p-3 border border-outline-variant">
                  <div className="text-[11px] text-outline">Hành động được chọn</div>
                  <div className="mt-0.5 text-sm font-semibold text-primary">
                    {data.selected_action.concept_slug} · {data.selected_action.learning_mode}
                  </div>
                  <div className="mt-1 text-[11px] text-on-surface-variant">
                    Nguồn: <strong>{data.selected_action.policy_source}</strong> · Guardrail:{' '}
                    {data.selected_action.guardrail_applied ? 'Có can thiệp' : 'Thuần GNN-PPO'} ·
                    Unmasked: {data.unmasked_valid ? 'Hợp lệ' : 'Cần mask'}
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
