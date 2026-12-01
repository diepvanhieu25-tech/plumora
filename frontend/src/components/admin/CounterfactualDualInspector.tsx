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
      className="rounded-xl border border-stone-200 bg-white p-5 shadow-xs"
      data-testid="admin-counterfactual-dual-inspector"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-4">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-5 w-5 text-teal-700" />
          <div>
            <h3 className="text-base font-semibold text-stone-900">
              Thanh tra Suy luận Song song & 3 Kiểm thử Đơn điệu Sư phạm
            </h3>
            <p className="text-xs text-stone-500">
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
            className="inline-flex items-center gap-1.5 rounded-lg border border-teal-700 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100 disabled:opacity-50"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            {runningSanity ? 'Đang kiểm thử...' : 'Chạy 3 Sanity Checks'}
          </button>
          <button
            type="button"
            onClick={runComparison}
            disabled={running}
            data-testid="admin-run-dual-inspect-btn"
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            {running ? 'Đang suy luận...' : 'So sánh Policy'}
          </button>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-4">
        <label className="text-xs font-medium text-stone-700">
          Lĩnh vực (động)
          <select
            value={domainSlug}
            onChange={(e) => setDomainSlug(e.target.value)}
            className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
          >
            {domains.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-stone-700">
          Học viên A
          <select
            value={learnerA}
            onChange={(e) => setLearnerA(e.target.value)}
            className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="">Tài khoản hiện tại</option>
            {learners.map((l) => (
              <option key={l.id} value={l.id}>
                {l.username} ({l.cohort_type})
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-stone-700">
          Học viên B (hoặc What-If +30d)
          <select
            value={learnerB}
            onChange={(e) => setLearnerB(e.target.value)}
            className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="">Cùng Học viên A ở +30 ngày</option>
            {learners.map((l) => (
              <option key={l.id} value={l.id}>
                {l.username} ({l.cohort_type})
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-stone-700">
          What-If +Ngày: <strong>+{offsetDays}d</strong>
          <input
            type="range"
            min={0}
            max={60}
            step={5}
            value={offsetDays}
            onChange={(e) => setOffsetDays(Number(e.target.value))}
            className="mt-2 w-full accent-emerald-700"
          />
        </label>
      </div>

      {error && (
        <div className="mt-3 rounded-lg bg-rose-50 p-3 text-xs text-rose-700">{error}</div>
      )}

      {sanity && (
        <div className="mt-4 rounded-xl border border-stone-200 bg-stone-50 p-4" data-testid="admin-sanity-results">
          <div className="mb-2 flex items-center justify-between text-xs font-semibold text-stone-900">
            <span>
              Kết quả 3 Bài Kiểm thử Đơn điệu ({sanity.passed_count}/{sanity.total_checks} PASS)
            </span>
            <span className="font-mono text-[11px] text-stone-500">{sanity.model_version}</span>
          </div>
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
            {sanity.checks.map((c) => (
              <div
                key={c.id}
                className={`rounded-lg border p-3 text-xs ${
                  c.passed
                    ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                    : 'border-amber-300 bg-amber-50 text-amber-900'
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold">
                  {c.passed ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                  ) : (
                    <ShieldAlert className="h-4 w-4 text-amber-700" />
                  )}
                  {c.title}
                </div>
                <pre className="mt-1.5 overflow-x-auto font-mono text-[10px] text-stone-700">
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
              <div key={label} className="rounded-xl border border-stone-200 bg-stone-50/60 p-4 text-xs">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-stone-900">
                    <Users className="h-3.5 w-3.5 text-emerald-700" />
                    {label} (+{data.simulated_time_offset_days}d)
                  </span>
                  <span className="rounded bg-white px-2 py-0.5 font-mono text-[11px] ring-1 ring-stone-200">
                    V(s) = {data.value_estimate_v ?? 0}
                  </span>
                </div>
                <div className="mt-2 rounded-lg bg-white p-3 ring-1 ring-stone-200">
                  <div className="text-[11px] text-stone-500">Hành động được chọn</div>
                  <div className="mt-0.5 text-sm font-semibold text-emerald-800">
                    {data.selected_action.concept_slug} • {data.selected_action.learning_mode}
                  </div>
                  <div className="mt-1 text-[11px] text-stone-600">
                    Nguồn: <strong>{data.selected_action.policy_source}</strong> • Guardrail:{' '}
                    {data.selected_action.guardrail_applied ? 'Có can thiệp' : 'Thuần GNN-PPO'} •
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
