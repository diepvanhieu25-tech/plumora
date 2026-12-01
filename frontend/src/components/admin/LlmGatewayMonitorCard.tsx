import { useState } from 'react'
import { Cpu, Radio } from 'lucide-react'
import { apiAdminPingLlmGateway } from '../../api/adminApi'
import type { AdminLlmMonitorResponse } from '../../types/admin'

interface LlmGatewayMonitorCardProps {
  monitor: AdminLlmMonitorResponse | null
  onRefresh: () => void
}

export function LlmGatewayMonitorCard({ monitor, onRefresh }: LlmGatewayMonitorCardProps) {
  const [pinging, setPinging] = useState(false)
  const [pingMsg, setPingMsg] = useState<string | null>(null)

  const handlePing = async () => {
    setPinging(true)
    setPingMsg(null)
    try {
      const res = await apiAdminPingLlmGateway()
      setPingMsg(`${res.message} (${res.model_name}, ${res.latency_ms}ms)`)
      onRefresh()
    } catch (err) {
      setPingMsg(err instanceof Error ? err.message : 'Lỗi kiểm tra kết nối LLM')
    } finally {
      setPinging(false)
    }
  }

  if (!monitor) return null

  return (
    <section
      className="rounded-xl border border-stone-200 bg-white p-5 shadow-xs"
      data-testid="admin-llm-monitor-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-3">
        <div className="flex items-center gap-2">
          <Cpu className="h-5 w-5 text-teal-700" />
          <div>
            <h3 className="text-sm font-semibold text-stone-900">
              Giám sát Cổng LLM (LLM Gateway, Fallback & Cost Monitor)
            </h3>
            <p className="text-xs text-stone-500">
              Model: <strong>{monitor.runtime.model_name}</strong> • Timeout {monitor.runtime.timeout_s}s •{' '}
              {monitor.runtime.configured ? 'Đã cấu hình API Key' : 'Chưa gắn API Key (Chạy Deterministic Fallback)'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handlePing}
          disabled={pinging}
          data-testid="admin-llm-ping-btn"
          className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
        >
          <Radio className="h-3.5 w-3.5 text-teal-700" />
          {pinging ? 'Đang Ping...' : 'Test Ping LLM'}
        </button>
      </div>

      {pingMsg && (
        <div className="mt-3 rounded-lg bg-stone-50 px-3 py-2 text-xs text-stone-800 ring-1 ring-stone-200">
          {pingMsg}
        </div>
      )}

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg bg-stone-50 p-3">
          <div className="text-[11px] text-stone-500">Tổng lượt gọi</div>
          <div className="mt-1 text-lg font-bold text-stone-900">{monitor.telemetry.total_calls}</div>
        </div>
        <div className="rounded-lg bg-stone-50 p-3">
          <div className="text-[11px] text-stone-500">Tỷ lệ LLM / Fallback</div>
          <div className="mt-1 text-sm font-bold text-emerald-700">
            {(monitor.telemetry.llm_success_rate * 100).toFixed(0)}% /{' '}
            {(monitor.telemetry.fallback_rate * 100).toFixed(0)}%
          </div>
        </div>
        <div className="rounded-lg bg-stone-50 p-3">
          <div className="text-[11px] text-stone-500">Độ trễ p95</div>
          <div className="mt-1 text-lg font-bold text-teal-700">
            {monitor.telemetry.p95_latency_ms}ms
          </div>
        </div>
        <div className="rounded-lg bg-stone-50 p-3">
          <div className="text-[11px] text-stone-500">Hạn mức hôm nay</div>
          <div className="mt-1 text-sm font-bold text-stone-900">
            {monitor.runtime.daily_requests_used}/{monitor.runtime.daily_request_limit} req
          </div>
        </div>
      </div>
    </section>
  )
}
