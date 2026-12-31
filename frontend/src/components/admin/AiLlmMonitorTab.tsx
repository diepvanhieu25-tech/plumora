import { useCallback, useEffect, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Coins,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Wifi,
} from 'lucide-react'
import {
  apiAdminGetLlmObservability,
  apiAdminPingLlmGateway,
  apiAdminResetLlmCircuit,
} from '../../api'
import { useAutoRefresh } from '../../hooks/useAutoRefresh'
import { useDelayedFlag } from '../../hooks/useDelayedFlag'
import type { AdminLlmObservabilityResponse, AdminLlmPingResponse } from '../../types/admin'
import { getCached, invalidateCache, isCacheFresh, setCached } from '../../utils/backofficeCache'
import { BackOfficeKpiCard } from '../ui/BackOfficeKpiCard'
import { InfoTooltip } from '../ui/InfoTooltip'

interface AiLlmMonitorTabProps {
  isActive?: boolean
  onNotify?: (msg: string, tone?: 'success' | 'error' | 'info') => void
  onObsChange?: (obs: AdminLlmObservabilityResponse) => void
  onLlmMutated?: () => void
}

const FEATURE_LABELS: Record<string, string> = {
  semantic_rubric_grader: 'Chấm tự luận (5-Depth)',
  engineering_lab_review: 'Đánh giá Lab (PR / Incident)',
  expert_copilot: 'AI Authoring Copilot (CMS)',
  ai_authoring_copilot: 'AI Authoring Copilot (CMS)',
  admin_llm_ping: 'Ping kiểm tra kết nối',
}

const STATUS_BADGES: Record<string, { label: string; cls: string }> = {
  llm_ok: {
    label: 'Thành công',
    cls: 'bg-primary-container text-on-primary-container border-outline-variant',
  },
  fallback: {
    label: 'Fallback',
    cls: 'bg-ai-sunlit-bg text-ai-sunlit-text border-ai-sunlit-border/50',
  },
  timeout: {
    label: 'Timeout',
    cls: 'bg-error-container text-error border-error/30',
  },
  quota_exceeded: {
    label: 'Vượt Quota',
    cls: 'bg-error-container text-error border-error/30',
  },
  circuit_open: {
    label: 'Circuit mở',
    cls: 'bg-error-container text-error border-error/30',
  },
}

function formatTimeShort(iso: string): string {
  try {
    return new Date(iso).toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      day: '2-digit',
      month: '2-digit',
    })
  } catch {
    return iso
  }
}

function formatVnd(amount: number): string {
  return `${amount.toLocaleString('vi-VN')} ₫`
}

export function AiLlmMonitorTab({ isActive = true, onNotify, onObsChange, onLlmMutated }: AiLlmMonitorTabProps) {
  const [data, setData] = useState<AdminLlmObservabilityResponse | null>(() =>
    getCached<AdminLlmObservabilityResponse>('ai-center:llm-obs'),
  )
  const [loading, setLoading] = useState(
    () => !getCached<AdminLlmObservabilityResponse>('ai-center:llm-obs'),
  )
  const [err, setErr] = useState<string | null>(null)
  const [pinging, setPinging] = useState(false)
  const [resetting, setResetting] = useState(false)
  const [pingResult, setPingResult] = useState<AdminLlmPingResponse | null>(null)

  const loadData = useCallback(async (silent = false, force = false) => {
    const cacheKey = 'ai-center:llm-obs'
    const cached = getCached<AdminLlmObservabilityResponse>(cacheKey)
    if (cached && !force) {
      setData(cached)
      onObsChange?.(cached)
      setLoading(false)
      if (!silent && isCacheFresh(cacheKey, 15_000)) return
    } else if (!silent && !cached) {
      setLoading(true)
    }
    setErr(null)
    try {
      const res = await apiAdminGetLlmObservability(40)
      setCached(cacheKey, res)
      setData(res)
      onObsChange?.(res)
    } catch (e) {
      if (!silent && !cached) {
        setErr(e instanceof Error ? e.message : 'Không thể tải dữ liệu giám sát LLM')
      }
    } finally {
      if (!silent) setLoading(false)
    }
  }, [onObsChange])

  useEffect(() => {
    void loadData(false)
  }, [loadData])

  useAutoRefresh(() => {
    void loadData(true)
  }, { intervalMs: 30_000, enabled: isActive })

  const handlePing = async () => {
    setPinging(true)
    try {
      const res = await apiAdminPingLlmGateway()
      setPingResult(res)
      if (res.ok) {
        onNotify?.(`Ping LLM thành công (${res.latency_ms}ms, ${res.tokens_total} tokens)`, 'success')
      } else {
        onNotify?.(`Ping LLM fallback: ${res.error_summary ?? res.status}`, 'error')
      }
      invalidateCache('ai-center:')
      await loadData(true, true)
      onLlmMutated?.()
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Không thể gửi Ping kiểm tra LLM'
      onNotify?.(msg, 'error')
    } finally {
      setPinging(false)
    }
  }

  const handleResetCircuit = async () => {
    setResetting(true)
    try {
      await apiAdminResetLlmCircuit()
      onNotify?.('Đã đặt lại Circuit Breaker LLM (giữ nguyên bộ đếm quota ngày).', 'success')
      invalidateCache('ai-center:')
      await loadData(true, true)
      onLlmMutated?.()
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Không thể đặt lại Circuit Breaker'
      onNotify?.(msg, 'error')
    } finally {
      setResetting(false)
    }
  }

  const showSkeleton = useDelayedFlag(loading && !data)
  const rt = data?.runtime
  const s24 = data?.summary_24h
  const reqPct =
    rt && rt.daily_request_limit > 0
      ? Math.min(100, Math.round((rt.daily_requests_used / rt.daily_request_limit) * 100))
      : 0
  const showResetBtn = Boolean(rt && (rt.circuit_open || rt.consecutive_failures > 0))

  return (
    <div className="space-y-5 min-w-0" data-testid="bo-ai-llm-monitor-panel">
      {loading && !data && (
        showSkeleton ? (
        <div
          data-testid="ai-llm-skeleton"
          role="status"
          aria-busy="true"
          className="space-y-5 animate-pulse motion-reduce:animate-none"
        >
          <span className="sr-only">Đang tải dữ liệu giám sát LLM...</span>
          <div className="h-24 rounded-2xl bg-surface-container border border-outline-variant" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-[154px] rounded-[18px] bg-surface-container border border-outline-variant" />
            ))}
          </div>
          <div className="h-64 rounded-2xl bg-surface-container border border-outline-variant" />
        </div>
        ) : <div className="min-h-[320px]" aria-hidden="true" />
      )}
      {!(loading && !data) && (
      <>
      {/* Status & Actions Header Card */}
      <div className="rounded-2xl bg-surface-bright border border-outline-variant p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold text-on-surface flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-kpi-emerald shrink-0" aria-hidden="true" />
              <span>Giám sát LLM Bên thứ 3</span>
            </h2>
            <InfoTooltip
              mode="click"
              icon="info"
              label="Ý nghĩa giám sát LLM"
              title="Theo dõi sức khỏe & chi phí LLM"
              text="Hiển thị trạng thái API Key, Circuit Breaker đồng bộ Redis giữa các microservice, quota hằng ngày, ước tính chi phí token và 40 lượt gọi gần nhất."
              testId="llm-monitor-info-tip"
            />
            {rt && (
              <span
                data-testid="llm-configured-badge"
                className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                  rt.configured
                    ? 'bg-primary-container text-on-primary-container border-outline-variant'
                    : 'bg-ai-sunlit-bg text-ai-sunlit-text border-ai-sunlit-border/50'
                }`}
              >
                {rt.configured ? 'Đã kết nối API' : 'Chưa cấu hình Key'}
              </span>
            )}
            {rt && (
              <span
                data-testid="llm-circuit-badge"
                className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border inline-flex items-center gap-1 ${
                  rt.circuit_open
                    ? 'bg-error-container text-error border-error/30'
                    : 'bg-surface-container-low text-on-surface-variant border-outline-variant'
                }`}
              >
                {rt.circuit_open ? (
                  <>
                    <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Circuit mở ({rt.circuit_cooldown_remaining_s}s)</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-kpi-emerald" aria-hidden="true" />
                    <span>Circuit ổn định</span>
                  </>
                )}
              </span>
            )}
          </div>
          {rt && (
            <p className="text-xs text-on-surface-variant break-words">
              Model: <code className="font-mono text-on-surface">{rt.model_name}</code> · Timeout:{' '}
              <span className="font-mono tabular-nums">{rt.timeout_s}s</span> · Pre-Gate:{' '}
              <strong>{rt.pregate_enabled ? 'Bật' : 'Tắt'}</strong>
              {rt.consecutive_failures > 0 && (
                <span className="text-error font-semibold">
                  {' '}
                  · Lỗi liên tiếp: {rt.consecutive_failures}
                </span>
              )}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadData(false)}
            disabled={loading}
            className="h-9 px-3 rounded-xl border border-outline-variant bg-surface-container-low hover:bg-surface-container text-xs font-semibold text-on-surface inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            data-testid="llm-refresh-btn"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Làm mới</span>
          </button>

          {showResetBtn && (
            <button
              type="button"
              onClick={() => void handleResetCircuit()}
              disabled={resetting}
              className="h-9 px-3 rounded-xl border border-error/40 bg-error-container hover:bg-error/15 text-xs font-semibold text-error inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              data-testid="llm-reset-circuit-btn"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{resetting ? 'Đang mở lại...' : 'Mở lại Circuit Breaker'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void handlePing()}
            disabled={pinging}
            className="h-9 px-3.5 rounded-xl bg-brand hover:bg-brand-soft text-on-brand text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            data-testid="llm-ping-btn"
          >
            <Wifi className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{pinging ? 'Đang Ping...' : 'Kiểm tra kết nối (Ping)'}</span>
          </button>
        </div>
      </div>

      {pingResult && (
        <div
          role="status"
          data-testid="llm-ping-result"
          className={`p-3.5 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
            pingResult.ok
              ? 'bg-primary-container border-outline-variant text-on-primary-container'
              : 'bg-error-container border-error/30 text-error'
          }`}
        >
          <span className="font-semibold">
            {pingResult.ok
              ? `Ping OK · ${pingResult.model_name} phản hồi trong ${pingResult.latency_ms}ms (${pingResult.tokens_total} tokens)`
              : `Ping thất bại (${pingResult.status}): ${pingResult.error_summary ?? 'Không rõ nguyên nhân'}`}
          </span>
        </div>
      )}

      {err && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-error-container border border-error/30 text-xs font-semibold text-error flex items-center gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{err}</span>
        </div>
      )}

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <BackOfficeKpiCard
          variant="spotlight"
          icon={CheckCircle2}
          label="Tỷ lệ thành công (24h)"
          value={s24 ? `${(s24.success_rate * 100).toFixed(0)}%` : '—'}
          helper={
            s24 ? `${s24.llm_ok_calls}/${s24.total_calls} lượt gọi llm_ok` : 'Chưa có dữ liệu'
          }
          valueTestId="llm-kpi-success-rate"
        />
        <BackOfficeKpiCard
          tone="water"
          icon={Activity}
          label="Quota Request hôm nay"
          value={rt ? `${rt.daily_requests_used}/${rt.daily_request_limit}` : '—'}
          helper={rt ? `Đã dùng ${reqPct}% giới hạn ngày` : 'Đang tải'}
          valueTestId="llm-kpi-daily-req"
        />
        <BackOfficeKpiCard
          tone="earth"
          icon={Coins}
          label="Token hôm nay & Chi phí (24h)"
          value={rt ? rt.daily_tokens_used.toLocaleString('vi-VN') : '—'}
          helper={
            s24 && rt
              ? `Trần ngày ${rt.daily_token_limit.toLocaleString('vi-VN')} · 24h: ${s24.total_tokens.toLocaleString('vi-VN')} (~${formatVnd(s24.estimated_cost_vnd)})`
              : 'Đang tải'
          }
          valueTestId="llm-kpi-tokens"
        />
        <BackOfficeKpiCard
          tone={s24 && s24.timeout_calls > 0 ? 'error' : 'emerald'}
          icon={Clock}
          label="Độ trễ LLM (24h)"
          value={s24 ? `${s24.avg_latency_ms}ms` : '—'}
          helper={s24 ? `P95: ${s24.p95_latency_ms}ms · ${s24.timeout_calls} timeout` : 'Đang tải'}
          valueTestId="llm-kpi-latency"
        />
      </div>

      {/* Per-Feature Breakdown */}
      <div className="rounded-2xl bg-surface-bright border border-outline-variant overflow-hidden">
        <div className="px-5 py-3.5 border-b border-outline-variant flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-on-surface">Phân rã theo tính năng</h3>
          <span className="text-xs text-on-surface-variant">
            Tổng tích lũy: {data?.summary_all.total_calls ?? 0} lượt · ~
            {formatVnd(data?.summary_all.estimated_cost_vnd ?? 0)}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[540px]">
            <thead className="bg-surface-container-low text-on-surface-variant border-b border-outline-variant">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Tính năng</th>
                <th className="px-4 py-2.5 font-semibold text-right">Tổng lượt</th>
                <th className="px-4 py-2.5 font-semibold text-right">OK / Lỗi</th>
                <th className="px-4 py-2.5 font-semibold text-right">Tokens</th>
                <th className="px-4 py-2.5 font-semibold text-right">Độ trễ TB</th>
                <th className="px-4 py-2.5 font-semibold text-right">Ước tính</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/60">
              {(data?.by_feature ?? []).length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-on-surface-variant">
                    Chưa có lượt gọi LLM nào được ghi nhận.
                  </td>
                </tr>
              ) : (
                (data?.by_feature ?? []).map((row) => (
                  <tr key={row.caller_feature} className="hover:bg-surface-container-low/50">
                    <td className="px-4 py-2.5 font-medium text-on-surface">
                      {FEATURE_LABELS[row.caller_feature] ?? row.caller_feature}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{row.total_calls}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      <span className="text-kpi-emerald font-semibold">{row.llm_ok_calls}</span> /{' '}
                      <span className={row.fallback_calls > 0 ? 'text-error font-semibold' : ''}>
                        {row.fallback_calls}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums font-mono">
                      {row.total_tokens.toLocaleString('vi-VN')}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{row.avg_latency_ms}ms</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      {formatVnd(row.estimated_cost_vnd)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Logs Table */}
      <div className="rounded-2xl bg-surface-bright border border-outline-variant overflow-hidden">
        <div className="px-5 py-3.5 border-b border-outline-variant flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-on-surface">40 lượt gọi LLM gần nhất</h3>
          <span className="text-[11px] text-on-surface-variant">{data?.pricing_note ?? ''}</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[680px]">
            <thead className="bg-surface-container-low text-on-surface-variant border-b border-outline-variant">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Thời gian</th>
                <th className="px-4 py-2.5 font-semibold">Tính năng</th>
                <th className="px-4 py-2.5 font-semibold">Model</th>
                <th className="px-4 py-2.5 font-semibold">Trạng thái</th>
                <th className="px-4 py-2.5 font-semibold text-right">Tokens</th>
                <th className="px-4 py-2.5 font-semibold text-right">Latency</th>
                <th className="px-4 py-2.5 font-semibold">Ghi chú lỗi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/60">
              {(data?.recent_logs ?? []).length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-on-surface-variant">
                    Chưa có bản ghi log LLM.
                  </td>
                </tr>
              ) : (
                (data?.recent_logs ?? []).map((item) => {
                  const badge = STATUS_BADGES[item.status] ?? {
                    label: item.status,
                    cls: 'bg-surface-container-low text-on-surface-variant border-outline-variant',
                  }
                  return (
                    <tr key={item.id} className="hover:bg-surface-container-low/50">
                      <td className="px-4 py-2.5 whitespace-nowrap tabular-nums text-on-surface-variant">
                        {formatTimeShort(item.created_at)}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-on-surface">
                        {FEATURE_LABELS[item.caller_feature] ?? item.caller_feature}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px]">{item.model_name}</td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums font-mono">
                        {item.tokens_total}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{item.latency_ms}ms</td>
                      <td className="px-4 py-2.5 text-on-surface-variant max-w-[260px] truncate" title={item.error_summary ?? ''}>
                        {item.error_summary || '—'}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
      </>
      )}
    </div>
  )
}
