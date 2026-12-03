import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
} from 'lucide-react'
import {
  apiAdminActivateModel,
  apiAdminGetOnlineRlStatus,
  apiAdminRollbackModel,
} from '../../api'
import { SafetyGateScorecard } from '../../components/admin/SafetyGateScorecard'
import { Benchmark4TierTable } from '../../components/admin/Benchmark4TierTable'
import { RlLearningCurveChart } from '../../components/admin/RlLearningCurveChart'
import { SubTabBar } from '../../components/ui/SubTabBar'
import type { ModelRegistryItem, OnlineRlStatusResponse } from '../../types/admin'

const PAGE_SIZE = 8
type RegistryTab = 'gate' | 'benchmarks'

export function AdminModelRegistryPage() {
  const [status, setStatus] = useState<OnlineRlStatusResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [busyAction, setBusyAction] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [verdictFilter, setVerdictFilter] = useState<'ALL' | 'PASSED' | 'BLOCKED'>('ALL')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [activeTab, setActiveTab] = useState<RegistryTab>('gate')
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null)

  const [confirmAction, setConfirmAction] = useState<
    | { kind: 'activate'; model: ModelRegistryItem }
    | { kind: 'rollback' }
    | null
  >(null)
  const [auditReason, setAuditReason] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setErr(null)
    try {
      const data = await apiAdminGetOnlineRlStatus()
      setStatus(data)
      setSelectedCandidateId((prev) => {
        if (prev && data.models.some((m) => m.model_id === prev)) return prev
        const firstNonActive = data.models.find((m) => !m.is_active)
        return firstNonActive?.model_id ?? data.models[0]?.model_id ?? null
      })
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Lỗi tải Model Registry')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const filteredModels = useMemo(() => {
    const models = status?.models ?? []
    const q = query.trim().toLowerCase()
    return models.filter((m) => {
      if (verdictFilter !== 'ALL' && m.gate_verdict !== verdictFilter) return false
      if (
        q &&
        !m.version_tag.toLowerCase().includes(q) &&
        !m.checkpoint_sha256.toLowerCase().includes(q)
      ) {
        return false
      }
      return true
    })
  }, [status, verdictFilter, query])

  const totalPages = Math.max(1, Math.ceil(filteredModels.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const pagedModels = filteredModels.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  const activeModel = status?.active_model ?? null
  const selectedCandidate =
    status?.models.find((m) => m.model_id === selectedCandidateId) ??
    status?.models.find((m) => !m.is_active) ??
    activeModel
  const klMax = status?.kl_target_max ?? 0.02

  async function executeConfirmedAction() {
    if (!confirmAction || !auditReason.trim()) return
    setErr(null)
    setMsg(null)
    if (confirmAction.kind === 'activate') {
      setBusyAction(confirmAction.model.model_id)
      try {
        const res = await apiAdminActivateModel(confirmAction.model.model_id, auditReason.trim())
        setMsg(
          `Đã kích hoạt '${confirmAction.model.version_tag}' vào Production (${res.switch_latency_ms}ms).`,
        )
        setConfirmAction(null)
        setAuditReason('')
        await load()
      } catch (e) {
        setErr(e instanceof Error ? e.message : 'Không thể kích hoạt Checkpoint')
      } finally {
        setBusyAction(null)
      }
    } else {
      setBusyAction('rollback')
      try {
        const res = await apiAdminRollbackModel(auditReason.trim())
        setMsg(`Đã Rollback 1-Click thành công trong ${res.switch_latency_ms}ms.`)
        setConfirmAction(null)
        setAuditReason('')
        await load()
      } catch (e) {
        setErr(e instanceof Error ? e.message : 'Lỗi khôi phục phiên bản trước')
      } finally {
        setBusyAction(null)
      }
    }
  }

  return (
    <section
      className="w-full space-y-5 text-on-surface"
      data-testid="scr19-admin-registry"
    >
      {/* Flat Page Header */}
      <div className="pb-4 border-b border-outline-variant flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-on-surface tracking-tight">
            Safety Gate &amp; Model Registry
          </h1>
          <p className="text-xs text-on-surface-variant mt-1">
            Đối sánh chỉ số an toàn giữa Candidate và Production, kích hoạt hoặc 1-Click Rollback kèm Audit Log.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busyAction !== null || loading || (status?.models.length ?? 0) < 2}
            onClick={() => {
              setAuditReason('Khôi phục khẩn cấp về phiên bản Production ổn định trước đó')
              setConfirmAction({ kind: 'rollback' })
            }}
            data-testid="open-rollback-modal-btn"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl pl-btn-tactile-amber disabled:opacity-45 text-xs font-bold cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>1-Click Rollback</span>
          </button>

          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-background border border-outline-variant hover:bg-primary-container/50 text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {msg && (
        <div
          role="status"
          className="p-3.5 rounded-xl bg-primary-container/50 border border-primary/40 text-xs font-bold text-on-primary-container flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{msg}</span>
        </div>
      )}
      {err && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-error-container border border-error/35 text-xs font-bold text-error flex items-center gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{err}</span>
        </div>
      )}

      <SubTabBar<RegistryTab>
        ariaLabel="Khu vực Safety Gate & Registry"
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          {
            id: 'gate',
            label: 'Safety Gate & Checkpoints',
            badge: filteredModels.length,
            testId: 'bo-registry-tab-gate',
          },
          {
            id: 'benchmarks',
            label: 'Đường cong Học & Benchmark 4 Tầng',
            testId: 'bo-registry-tab-benchmarks',
          },
        ]}
      />

      {activeTab === 'gate' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <SafetyGateScorecard
          activeModel={activeModel}
          selectedCandidate={selectedCandidate}
          klMax={klMax}
          busyAction={busyAction}
          onRequestActivate={(model) => {
            setAuditReason(
              `Kích hoạt ${model.version_tag} sau khi đạt 100% tiêu chí Safety Gate`,
            )
            setConfirmAction({ kind: 'activate', model })
          }}
        />

        {/* Right: Immutable Model Registry List */}
        <div className="lg:col-span-5 bg-surface-bright rounded-2xl border-2 border-outline-variant p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-on-surface flex items-center gap-1.5">
              <Cpu className="w-4 h-4 text-secondary" aria-hidden="true" />
              <span>Kho Checkpoints ({filteredModels.length})</span>
            </h2>
          </div>

          <div className="space-y-2">
            <div className="relative">
              <Search
                className="w-4 h-4 text-outline absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setPage(1)
                }}
                placeholder="Tìm version_tag hoặc SHA-256..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-outline-variant bg-background text-xs font-mono focus:bg-surface-bright focus:border-primary focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1 p-1 rounded-lg bg-background text-xs">
              {(['ALL', 'PASSED', 'BLOCKED'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => {
                    setVerdictFilter(f)
                    setPage(1)
                  }}
                  className={`flex-1 py-1.5 rounded font-semibold cursor-pointer ${
                    verdictFilter === f ? 'bg-surface-bright text-on-surface shadow-2xs' : 'text-outline'
                  }`}
                >
                  {f === 'ALL' ? 'Tất cả' : f}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            {pagedModels.map((m) => {
              const isSelected = selectedCandidate?.model_id === m.model_id
              return (
                <button
                  key={m.model_id}
                  type="button"
                  onClick={() => setSelectedCandidateId(m.model_id)}
                  className={`w-full text-left p-3.5 rounded-xl border transition-colors duration-150 cursor-pointer space-y-1.5 ${
                    isSelected
                      ? 'border-2 border-primary bg-primary-container/35'
                      : 'border-outline-variant bg-background hover:bg-surface-bright'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-on-surface truncate">
                      {m.version_tag}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      {m.is_active && (
                        <span className="px-1.5 py-0.5 rounded bg-primary-container text-on-primary-container font-mono text-[10px] font-bold">
                          PROD
                        </span>
                      )}
                      <span
                        className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-bold ${
                          m.gate_verdict === 'PASSED'
                            ? 'bg-primary-container text-on-primary-container'
                            : 'bg-error-container text-error'
                        }`}
                      >
                        {m.gate_verdict}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-mono text-outline">
                    <span>SHA: {m.checkpoint_sha256.slice(0, 14)}...</span>
                    <span>KL: {m.kl_divergence.toFixed(4)}</span>
                  </div>
                </button>
              )
            })}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs font-mono text-outline">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-background disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                Trước
              </button>
              <span>
                Trang {currentPage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-background disabled:opacity-40 cursor-pointer"
              >
                Sau
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
        </div>
      )}

      {activeTab === 'benchmarks' && status && (
        <div className="space-y-4">
          {status.active_model && (
            <RlLearningCurveChart
              versionTag={status.active_model.version_tag}
              trainingHistory={status.active_model.training_history}
            />
          )}
          <Benchmark4TierTable report={status.benchmark_report} />
        </div>
      )}

      {/* Confirmation Modal for Activate & Rollback with Mandatory Audit Reason */}
      {confirmAction && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setConfirmAction(null)}
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-surface-bright max-w-md w-full rounded-xl border border-outline-variant p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center gap-3">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  confirmAction.kind === 'rollback'
                    ? 'bg-ai-sunlit-bg text-tertiary border border-ai-sunlit-border'
                    : 'bg-primary-container text-primary'
                }`}
              >
                {confirmAction.kind === 'rollback' ? (
                  <RotateCcw className="w-5 h-5" aria-hidden="true" />
                ) : (
                  <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                )}
              </div>
              <div>
                <h3 className="text-sm font-semibold text-on-surface">
                  {confirmAction.kind === 'rollback'
                    ? 'Xác nhận Khôi phục Khẩn cấp (1-Click Rollback)'
                    : `Xác nhận Kích hoạt ${confirmAction.model.version_tag}`}
                </h3>
                <p className="text-xs text-outline">
                  Thao tác sẽ chuyển đổi con trỏ Serving Production và ghi nhận lý do kiểm toán.
                </p>
              </div>
            </div>

            <div>
              <label
                htmlFor="model-audit-reason"
                className="block text-xs font-bold text-on-surface mb-1"
              >
                Lý do thực hiện (Bắt buộc cho Audit Log)
              </label>
              <textarea
                id="model-audit-reason"
                rows={2}
                value={auditReason}
                onChange={(e) => setAuditReason(e.target.value)}
                placeholder="Nhập lý do kích hoạt hoặc rollback..."
                className="w-full rounded-lg border border-outline-variant bg-background p-2.5 text-xs focus:bg-surface-bright focus:border-primary focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="px-4 py-2 rounded-lg bg-background border border-outline-variant text-xs font-semibold cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                disabled={busyAction !== null || !auditReason.trim()}
                onClick={() => void executeConfirmedAction()}
                className={`px-4 py-2 rounded-lg text-xs font-bold text-white inline-flex items-center gap-1.5 disabled:opacity-45 cursor-pointer ${
                  confirmAction.kind === 'rollback'
                    ? 'bg-[#D97706] hover:bg-[#B45309]'
                    : 'bg-primary hover:bg-primary-dim'
                }`}
              >
                {busyAction !== null && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                <span>
                  {confirmAction.kind === 'rollback' ? 'Xác nhận Rollback' : 'Xác nhận Kích hoạt'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
