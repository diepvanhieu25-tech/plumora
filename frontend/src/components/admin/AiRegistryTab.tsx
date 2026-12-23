import { useMemo, useState } from 'react'
import { BarChart3, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Cpu, RotateCcw, Search, Trash2 } from 'lucide-react'
import {
  apiAdminActivateModel,
  apiAdminCleanupBlockedModels,
  apiAdminDeleteModel,
  apiAdminRollbackModel,
} from '../../api'
import type { ModelRegistryItem, OnlineRlStatusResponse } from '../../types/admin'
import { InfoTooltip } from '../ui/InfoTooltip'
import { SafetyConfirmModal } from '../ui/SafetyConfirmModal'
import { Benchmark4TierTable } from './Benchmark4TierTable'
import { PedagogicalSanityCard } from './PedagogicalSanityCard'
import { RlLearningCurveChart } from './RlLearningCurveChart'
import { SafetyAnalyticsCharts } from './SafetyAnalyticsCharts'
import { SafetyGateScorecard } from './SafetyGateScorecard'

const PAGE_SIZE = 6

interface AiRegistryTabProps {
  status: OnlineRlStatusResponse | null
  loading: boolean
  availableDomains?: string[]
  onChanged: () => Promise<void>
  onNotify?: (msg: string, tone?: 'success' | 'error' | 'info') => void
}

export function AiRegistryTab({ status, loading, availableDomains, onChanged, onNotify }: AiRegistryTabProps) {
  const [busyAction, setBusyAction] = useState<string | null>(null)
  const [verdictFilter, setVerdictFilter] = useState<'ALL' | 'PASSED' | 'BLOCKED'>('ALL')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null)
  const [showBenchmarks, setShowBenchmarks] = useState(false)
  const [confirmAction, setConfirmAction] = useState<
    | { kind: 'activate'; model: ModelRegistryItem; defaultReason: string }
    | { kind: 'rollback'; defaultReason: string }
    | { kind: 'delete'; model: ModelRegistryItem }
    | { kind: 'cleanup_blocked'; count: number }
    | null
  >(null)
  const [modalError, setModalError] = useState<string | null>(null)

  const filteredModels = useMemo(() => {
    const models = status?.models ?? []
    const q = query.trim().toLowerCase()
    return models.filter((m) => {
      if (verdictFilter !== 'ALL' && m.gate_verdict !== verdictFilter) return false
      if (q && !m.version_tag.toLowerCase().includes(q)) return false
      return true
    })
  }, [status, verdictFilter, query])

  const totalPages = Math.max(1, Math.ceil(filteredModels.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const pagedModels = filteredModels.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  const activeModel = status?.active_model ?? null
  const modelsList = status?.models ?? []
  const selectedCandidate =
    modelsList.find((m) => m.model_id === selectedCandidateId) ??
    modelsList.find((m) => !m.is_active && m.gate_verdict === 'PASSED') ??
    modelsList.find((m) => !m.is_active) ??
    activeModel
  const klMax = status?.kl_target_max ?? 0.02
  const isDeletableModel = (m: ModelRegistryItem) =>
    !m.is_active &&
    m.version_tag !== 'gnn_ppo_v6_1_base' &&
    m.version_tag !== 'gnn_ppo_v6_base'
  const blockedDeletableCount = modelsList.filter(
    (m) => m.gate_verdict === 'BLOCKED' && isDeletableModel(m),
  ).length

  async function handleConfirm(reason: string) {
    if (!confirmAction) return
    setModalError(null)
    if (confirmAction.kind === 'activate') {
      if (!reason) return
      setBusyAction(confirmAction.model.model_id)
      try {
        const res = await apiAdminActivateModel(confirmAction.model.model_id, reason)
        setConfirmAction(null)
        onNotify?.(
          `Đã kích hoạt phiên bản '${confirmAction.model.version_tag}' (${res.switch_latency_ms}ms).`,
          'success',
        )
        await onChanged()
      } catch (e) {
        setModalError(e instanceof Error ? e.message : 'Không thể kích hoạt phiên bản này')
      } finally {
        setBusyAction(null)
      }
    } else if (confirmAction.kind === 'rollback') {
      if (!reason) return
      setBusyAction('rollback')
      try {
        const res = await apiAdminRollbackModel(reason)
        setConfirmAction(null)
        onNotify?.(`Đã khôi phục 1-Click Rollback thành công (${res.switch_latency_ms}ms).`, 'success')
        await onChanged()
      } catch (e) {
        setModalError(e instanceof Error ? e.message : 'Không tìm thấy phiên bản hợp lệ để hoàn tác')
      } finally {
        setBusyAction(null)
      }
    } else if (confirmAction.kind === 'delete') {
      setBusyAction(confirmAction.model.model_id)
      try {
        await apiAdminDeleteModel(confirmAction.model.model_id)
        if (selectedCandidateId === confirmAction.model.model_id) {
          setSelectedCandidateId(null)
        }
        setConfirmAction(null)
        onNotify?.(`Đã xóa phiên bản '${confirmAction.model.version_tag}'.`, 'success')
        await onChanged()
      } catch (e) {
        setModalError(e instanceof Error ? e.message : 'Không thể xóa phiên bản này')
      } finally {
        setBusyAction(null)
      }
    } else {
      setBusyAction('cleanup_blocked')
      try {
        const res = await apiAdminCleanupBlockedModels()
        setConfirmAction(null)
        onNotify?.(`Đã dọn ${res.deleted_count} bản bị chặn khỏi Registry.`, 'success')
        await onChanged()
      } catch (e) {
        setModalError(e instanceof Error ? e.message : 'Không thể dọn các bản bị chặn')
      } finally {
        setBusyAction(null)
      }
    }
  }

  return (
    <div className="space-y-5" data-testid="scr19-admin-registry">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-on-surface-variant">
          <span className="font-mono font-semibold text-on-surface">
            Ngưỡng an toàn KL &le; {klMax}
          </span>
          <InfoTooltip text="Mọi Candidate phải đạt cả 4 tiêu chí Safety Gate trên 200 kịch bản kiểm định trước khi Admin kích hoạt hoặc dùng 1-Click Rollback." />
        </div>

        <div className="flex flex-wrap items-center gap-2 ml-auto">
          {blockedDeletableCount > 0 && (
            <button
              type="button"
              disabled={busyAction !== null || loading}
              onClick={() => {
                setModalError(null)
                setConfirmAction({
                  kind: 'cleanup_blocked',
                  count: blockedDeletableCount,
                })
              }}
              data-testid="cleanup-blocked-models-btn"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-error/35 bg-surface-bright text-error hover:bg-error hover:text-white transition-colors disabled:opacity-45 text-xs font-bold cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Dọn bản bị chặn ({blockedDeletableCount})</span>
            </button>
          )}
          <button
            type="button"
            disabled={busyAction !== null || loading || modelsList.length < 2}
            onClick={() => {
              setModalError(null)
              setConfirmAction({
                kind: 'rollback',
                defaultReason: 'Khôi phục khẩn cấp về phiên bản AI ổn định trước đó',
              })
            }}
            data-testid="open-rollback-modal-btn"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-ai-sunlit-bg text-ai-sunlit-text border border-ai-sunlit-border hover:bg-tertiary hover:text-on-tertiary transition-colors disabled:opacity-45 text-xs font-bold cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>1-Click Rollback</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <SafetyGateScorecard
          activeModel={activeModel}
          selectedCandidate={selectedCandidate}
          klMax={klMax}
          busyAction={busyAction}
          onRequestActivate={(model) => {
            setModalError(null)
            setConfirmAction({
              kind: 'activate',
              model,
              defaultReason: `Kích hoạt ${model.version_tag} sau khi đạt đủ tiêu chí an toàn`,
            })
          }}
        />

        <div className="lg:col-span-5 pl-surface-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-on-surface flex items-center gap-2">
              <Cpu className="w-4 h-4 text-primary" aria-hidden="true" />
              <span>Kho phiên bản AI ({filteredModels.length})</span>
            </h2>
          </div>

          <div className="space-y-2.5">
            <div className="relative">
              <Search
                className="w-4 h-4 text-outline absolute left-3.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setPage(1)
                }}
                placeholder="Tìm tên phiên bản AI..."
                aria-label="Tìm phiên bản AI"
                className="w-full pl-9 pr-4 py-2 rounded-lg bg-background border border-outline-variant text-xs font-mono text-on-surface placeholder:text-outline focus:bg-surface-bright focus:border-primary focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1 p-1 rounded-lg bg-surface-container-low border border-outline-variant text-xs">
              {(
                [
                  { key: 'ALL', label: 'Tất cả' },
                  { key: 'PASSED', label: 'Đạt chuẩn' },
                  { key: 'BLOCKED', label: 'Bị chặn' },
                ] as const
              ).map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => {
                    setVerdictFilter(f.key)
                    setPage(1)
                  }}
                  className={`flex-1 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
                    verdictFilter === f.key
                      ? 'bg-primary text-on-primary'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            {pagedModels.length === 0 ? (
              <p className="py-4 text-center text-xs text-outline">Không tìm thấy phiên bản nào khớp bộ lọc.</p>
            ) : (
              pagedModels.map((m) => {
                const isSelected = selectedCandidate?.model_id === m.model_id
                return (
                  <div
                    key={m.model_id}
                    data-testid={`registry-model-card-${m.version_tag}`}
                    className={`relative w-full p-3.5 rounded-xl border transition-colors space-y-1.5 select-none ${
                      isSelected
                        ? 'border-brand bg-primary-container ring-1 ring-primary/25'
                        : 'border-outline-variant bg-surface-bright hover:border-outline hover:bg-surface-container-low/50'
                    }`}
                  >
                    {/* Stretched select button covers the card; Trash stays a sibling (no nested-interactive). */}
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      aria-label={`Chọn ${m.version_tag}`}
                      data-testid={`select-model-${m.version_tag}`}
                      onClick={() => setSelectedCandidateId(m.model_id)}
                      className="absolute inset-0 rounded-xl cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    />
                    <div className="relative pointer-events-none flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-on-surface truncate text-left flex-1 min-w-0">
                        {m.version_tag}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {m.is_active && (
                          <span className="px-2 py-0.5 rounded-full bg-brand text-on-brand text-[10px] font-semibold">
                            Đang chạy
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            m.gate_verdict === 'PASSED'
                              ? 'bg-primary-container text-primary'
                              : 'bg-error-container text-error'
                          }`}
                        >
                          {m.gate_verdict === 'PASSED' ? 'Đạt chuẩn' : 'Bị chặn'}
                        </span>
                        {isDeletableModel(m) && (
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            data-testid={`delete-model-${m.version_tag}`}
                            aria-label={`Xóa ${m.version_tag}`}
                            title="Xóa phiên bản này khỏi Registry"
                            onClick={() => {
                              setModalError(null)
                              setConfirmAction({ kind: 'delete', model: m })
                            }}
                            className="pointer-events-auto p-1.5 rounded-md text-outline hover:text-error hover:bg-error-container transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="relative pointer-events-none flex items-center justify-between text-[11px] font-mono text-on-surface-variant">
                      <span>KL: {m.kl_divergence.toFixed(4)}</span>
                      <span>
                        {m.activated_at
                          ? `Kích hoạt: ${new Date(m.activated_at).toLocaleDateString('vi-VN')}`
                          : `Tạo: ${new Date(m.created_at).toLocaleDateString('vi-VN')}`}
                      </span>
                    </div>
                  </div>
                )
              })
            )}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs font-mono text-outline">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-lg border border-outline-variant bg-background text-on-surface disabled:opacity-40 cursor-pointer"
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
                className="inline-flex items-center gap-1 px-3 py-1 rounded-lg border border-outline-variant bg-background text-on-surface disabled:opacity-40 cursor-pointer"
              >
                Sau
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </div>

      <SafetyAnalyticsCharts
        models={modelsList}
        selectedCandidate={selectedCandidate}
        klMax={klMax}
      />

      <PedagogicalSanityCard availableDomains={availableDomains} />

      {/* Collapsible Thesis Scientific Benchmark Section */}
      {status && (
        <div className="pl-surface-card overflow-hidden">
          <button
            type="button"
            onClick={() => setShowBenchmarks((v) => !v)}
            data-testid="toggle-ai-benchmarks-btn"
            className="w-full px-5 py-3 flex items-center justify-between text-xs font-semibold text-on-surface hover:bg-surface-container-low cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-primary" aria-hidden="true" />
              <span>Xem biểu đồ huấn luyện &amp; đối sánh khoa học 4 cấp (Phục vụ báo cáo đồ án)</span>
            </span>
            {showBenchmarks ? (
              <ChevronUp className="w-4 h-4 text-outline" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-4 h-4 text-outline" aria-hidden="true" />
            )}
          </button>

          {showBenchmarks && (
            <div className="p-5 pt-2 space-y-4 border-t border-outline-variant">
              {status.active_model && (
                <RlLearningCurveChart
                  versionTag={status.active_model.version_tag}
                  trainingHistory={status.active_model.training_history}
                />
              )}
              <Benchmark4TierTable report={status.benchmark_report} />
            </div>
          )}
        </div>
      )}

      <SafetyConfirmModal
        isOpen={confirmAction !== null}
        variant={confirmAction?.kind === 'activate' ? 'warning' : 'danger'}
        title={
          confirmAction?.kind === 'rollback'
            ? 'Xác nhận Khôi phục Khẩn cấp (1-Click Rollback)'
            : confirmAction?.kind === 'delete'
              ? `Xóa phiên bản ${confirmAction.model.version_tag}?`
              : confirmAction?.kind === 'cleanup_blocked'
                ? `Dọn ${confirmAction.count} phiên bản bị chặn?`
                : `Xác nhận Kích hoạt ${confirmAction?.model.version_tag ?? ''}`
        }
        description={
          confirmAction?.kind === 'delete'
            ? 'Xóa hoàn toàn bản ghi, lịch sử đánh giá online và tệp checkpoint .zip của phiên bản thử nghiệm này.'
            : confirmAction?.kind === 'cleanup_blocked'
              ? 'Xóa tất cả phiên bản BLOCKED không hoạt động (giữ nguyên model active và base v6/v6.1).'
              : 'Thao tác sẽ chuyển đổi mô hình AI đang phục vụ học viên thật và ghi nhận lý do vào nhật ký kiểm toán.'
        }
        confirmLabel={
          confirmAction?.kind === 'rollback'
            ? 'Xác nhận Rollback'
            : confirmAction?.kind === 'delete'
              ? 'Xóa phiên bản'
              : confirmAction?.kind === 'cleanup_blocked'
                ? 'Dọn tất cả bản bị chặn'
                : 'Xác nhận Kích hoạt'
        }
        requireReason={confirmAction?.kind === 'activate' || confirmAction?.kind === 'rollback'}
        defaultReason={
          confirmAction?.kind === 'activate' || confirmAction?.kind === 'rollback'
            ? confirmAction.defaultReason
            : ''
        }
        errorMessage={modalError}
        isSubmitting={busyAction !== null}
        onConfirm={(reason) => void handleConfirm(reason)}
        onCancel={() => {
          setModalError(null)
          setConfirmAction(null)
        }}
      />
    </div>
  )
}
