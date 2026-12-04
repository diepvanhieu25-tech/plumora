import { useMemo, useState } from 'react'
import { BarChart3, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Cpu, RotateCcw, Search } from 'lucide-react'
import { apiAdminActivateModel, apiAdminRollbackModel } from '../../api'
import type { ModelRegistryItem, OnlineRlStatusResponse } from '../../types/admin'
import { SafetyConfirmModal } from '../ui/SafetyConfirmModal'
import { Benchmark4TierTable } from './Benchmark4TierTable'
import { RlLearningCurveChart } from './RlLearningCurveChart'
import { SafetyAnalyticsCharts } from './SafetyAnalyticsCharts'
import { SafetyGateScorecard } from './SafetyGateScorecard'

const PAGE_SIZE = 6

interface AiRegistryTabProps {
  status: OnlineRlStatusResponse | null
  loading: boolean
  onChanged: () => Promise<void>
  onNotify?: (msg: string, tone?: 'success' | 'error' | 'info') => void
}

export function AiRegistryTab({ status, loading, onChanged, onNotify }: AiRegistryTabProps) {
  const [busyAction, setBusyAction] = useState<string | null>(null)
  const [verdictFilter, setVerdictFilter] = useState<'ALL' | 'PASSED' | 'BLOCKED'>('ALL')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null)
  const [showBenchmarks, setShowBenchmarks] = useState(false)
  const [confirmAction, setConfirmAction] = useState<
    | { kind: 'activate'; model: ModelRegistryItem; defaultReason: string }
    | { kind: 'rollback'; defaultReason: string }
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

  async function handleConfirm(reason: string) {
    if (!confirmAction || !reason) return
    setModalError(null)
    if (confirmAction.kind === 'activate') {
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
    } else {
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
    }
  }

  return (
    <div className="space-y-5" data-testid="scr19-admin-registry">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-on-surface-variant">
          Kiểm tra tiêu chí an toàn trước khi đưa phiên bản mới vào sử dụng, hoặc khôi phục khẩn cấp về phiên bản ổn định trước đó.
        </p>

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
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full pl-btn-tactile-amber disabled:opacity-45 text-xs font-bold cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>1-Click Rollback</span>
        </button>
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

        <div className="lg:col-span-5 rounded-[24px] bg-[#143C29] text-[#F1FAF5] p-5 space-y-4 shadow-[0_18px_38px_-18px_rgba(14,47,35,0.42)]">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Cpu className="w-4 h-4 text-[#4FD165]" aria-hidden="true" />
              <span>Kho phiên bản AI ({filteredModels.length})</span>
            </h2>
          </div>

          <div className="space-y-2.5">
            <div className="relative">
              <Search
                className="w-4 h-4 text-[#9AC7AE] absolute left-3.5 top-1/2 -translate-y-1/2"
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
                className="w-full pl-9 pr-4 py-2 rounded-full bg-white/10 border border-white/15 text-xs font-mono text-white placeholder:text-[#9AC7AE] focus:bg-white/15 focus:border-[#4FD165] focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1 p-1 rounded-full bg-white/10 text-xs">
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
                  className={`flex-1 py-1.5 rounded-full font-semibold transition-colors cursor-pointer ${
                    verdictFilter === f.key
                      ? 'bg-[#30BE5B] text-[#082414]'
                      : 'text-[#BCE3CB] hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            {pagedModels.length === 0 ? (
              <p className="py-4 text-center text-xs text-[#BCE3CB]">Không tìm thấy phiên bản nào khớp bộ lọc.</p>
            ) : (
              pagedModels.map((m) => {
                const isSelected = selectedCandidate?.model_id === m.model_id
                return (
                  <button
                    key={m.model_id}
                    type="button"
                    onClick={() => setSelectedCandidateId(m.model_id)}
                    className={`w-full text-left p-3.5 rounded-2xl border transition-all cursor-pointer space-y-1.5 ${
                      isSelected
                        ? 'border-[#4FD165] bg-white/14 ring-1 ring-[#4FD165]/40'
                        : 'border-white/10 bg-white/6 hover:bg-white/10'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-white truncate">
                        {m.version_tag}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {m.is_active && (
                          <span className="px-2 py-0.5 rounded-full bg-[#158AE2] text-white text-[10px] font-bold">
                            Đang chạy
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            m.gate_verdict === 'PASSED'
                              ? 'bg-[#30BE5B] text-[#082414]'
                              : 'bg-[#FFE4E8] text-[#9F1239]'
                          }`}
                        >
                          {m.gate_verdict === 'PASSED' ? 'Đạt chuẩn' : 'Bị chặn'}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono text-[#A4C9B8]">
                      <span>KL: {m.kl_divergence.toFixed(4)}</span>
                      <span>
                        {m.activated_at
                          ? `Kích hoạt: ${new Date(m.activated_at).toLocaleDateString('vi-VN')}`
                          : `Tạo: ${new Date(m.created_at).toLocaleDateString('vi-VN')}`}
                      </span>
                    </div>
                  </button>
                )
              })
            )}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs font-mono text-[#A4C9B8]">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white/10 text-white disabled:opacity-40 cursor-pointer"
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
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white/10 text-white disabled:opacity-40 cursor-pointer"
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
        variant={confirmAction?.kind === 'rollback' ? 'danger' : 'warning'}
        title={
          confirmAction?.kind === 'rollback'
            ? 'Xác nhận Khôi phục Khẩn cấp (1-Click Rollback)'
            : `Xác nhận Kích hoạt ${confirmAction?.model.version_tag ?? ''}`
        }
        description="Thao tác sẽ chuyển đổi mô hình AI đang phục vụ học viên thật và ghi nhận lý do vào nhật ký kiểm toán."
        confirmLabel={confirmAction?.kind === 'rollback' ? 'Xác nhận Rollback' : 'Xác nhận Kích hoạt'}
        requireReason
        defaultReason={confirmAction?.defaultReason ?? ''}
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
