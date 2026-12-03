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
      className="rounded-xl border border-outline-variant bg-surface-bright p-5"
      data-testid="admin-llm-monitor-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant/60 pb-3">
        <div className="flex items-center gap-2">
          <Cpu className="h-5 w-5 text-secondary" />
          <div>
            <h3 className="text-sm font-semibold text-on-surface">
              Giám sát cổng LLM (LLM Gateway, Fallback &amp; Cost Monitor)
            </h3>
            <p className="text-xs text-outline">
              Model: <strong>{monitor.runtime.model_name}</strong> · Timeout {monitor.runtime.timeout_s}s ·{' '}
              {monitor.runtime.configured ? 'Đã cấu hình API Key' : 'Chưa gắn API Key (Chạy Deterministic Fallback)'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handlePing}
          disabled={pinging}
          data-testid="admin-llm-ping-btn"
          className="inline-flex items-center gap-1.5 rounded-lg border border-outline-variant bg-surface-bright px-3 py-1.5 text-xs font-medium text-on-surface-variant hover:bg-surface-container-low disabled:opacity-50 cursor-pointer"
        >
          <Radio className="h-3.5 w-3.5 text-secondary" />
          {pinging ? 'Đang Ping...' : 'Test Ping LLM'}
        </button>
      </div>

      {pingMsg && (
        <div className="mt-3 rounded-lg bg-background px-3 py-2 text-xs text-on-surface border border-outline-variant">
          {pingMsg}
        </div>
      )}

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 tabular-nums">
        <div className="rounded-lg bg-background border border-outline-variant/60 p-3">
          <div className="text-[11px] text-outline">Tổng lượt gọi</div>
          <div className="mt-1 text-lg font-semibold font-mono text-on-surface">{monitor.telemetry.total_calls}</div>
        </div>
        <div className="rounded-lg bg-background border border-outline-variant/60 p-3">
          <div className="text-[11px] text-outline">Tỷ lệ LLM / Fallback</div>
          <div className="mt-1 text-sm font-semibold font-mono text-primary">
            {(monitor.telemetry.llm_success_rate * 100).toFixed(0)}% /{' '}
            {(monitor.telemetry.fallback_rate * 100).toFixed(0)}%
          </div>
        </div>
        <div className="rounded-lg bg-background border border-outline-variant/60 p-3">
          <div className="text-[11px] text-outline">Độ trễ p95</div>
          <div className="mt-1 text-lg font-semibold font-mono text-secondary">
            {monitor.telemetry.p95_latency_ms}ms
          </div>
        </div>
        <div className="rounded-lg bg-background border border-outline-variant/60 p-3">
          <div className="text-[11px] text-outline">Hạn mức hôm nay</div>
          <div className="mt-1 text-sm font-semibold font-mono text-on-surface">
            {monitor.runtime.daily_requests_used}/{monitor.runtime.daily_request_limit} req
          </div>
        </div>
      </div>
    </section>
  )
}
