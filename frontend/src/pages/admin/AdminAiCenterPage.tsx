import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, Cpu } from 'lucide-react'
import {
  apiAdminGetBufferSummary,
  apiAdminGetOnlineRlStatus,
  apiAdminGetRlAnalytics,
} from '../../api'
import { AiOverviewTab } from '../../components/admin/AiOverviewTab'
import { AiRegistryTab } from '../../components/admin/AiRegistryTab'
import { AiTrainingTab } from '../../components/admin/AiTrainingTab'
import { SubTabBar } from '../../components/ui/SubTabBar'
import { useAutoRefresh } from '../../hooks/useAutoRefresh'
import type {
  AdminRlAnalyticsResponse,
  OnlineRlBufferSummaryResponse,
  OnlineRlStatusResponse,
} from '../../types/admin'
import type { BackOfficeView } from '../../types/expert'

export type AiCenterTab = 'overview' | 'training' | 'registry'

export interface AdminAiCenterPageProps {
  initialTab?: AiCenterTab
  onNavigate?: (view: BackOfficeView, params?: { domainSlug?: string; conceptSlug?: string }) => void
  onNotify?: (msg: string, tone?: 'success' | 'error' | 'info') => void
}

export function AdminAiCenterPage({
  initialTab = 'overview',
  onNavigate,
  onNotify,
}: AdminAiCenterPageProps) {
  void onNavigate
  const [activeTab, setActiveTab] = useState<AiCenterTab>(initialTab)
  const [domainFilter, setDomainFilter] = useState('')
  const [analytics, setAnalytics] = useState<AdminRlAnalyticsResponse | null>(null)
  const [status, setStatus] = useState<OnlineRlStatusResponse | null>(null)
  const [bufferSummary, setBufferSummary] = useState<OnlineRlBufferSummaryResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    setActiveTab(initialTab)
  }, [initialTab])

  const loadAll = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true)
      setErr(null)
      try {
        const [analyticsRes, statusRes, bufRes] = await Promise.all([
          apiAdminGetRlAnalytics({ domainSlug: domainFilter || undefined, limit: 30 }),
          apiAdminGetOnlineRlStatus(),
          apiAdminGetBufferSummary(10).catch(() => null),
        ])
        setAnalytics(analyticsRes)
        setStatus(statusRes)
        setBufferSummary(bufRes)
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'Không thể tải dữ liệu Trung tâm AI Khuyến nghị'
        if (!silent) setErr(msg)
      } finally {
        if (!silent) setLoading(false)
      }
    },
    [domainFilter],
  )

  useEffect(() => {
    void loadAll(false)
  }, [loadAll])

  useAutoRefresh(() => {
    void loadAll(true)
  }, { intervalMs: 30_000 })

  const activeModel = status?.active_model ?? null

  return (
    <section
      className="w-full space-y-5 text-on-surface"
      data-testid="admin-ai-center-page"
    >
      <div className="rounded-[24px] bg-[#143C29] text-[#F1FAF5] px-6 py-5 shadow-[0_14px_30px_-16px_rgba(14,47,35,0.42)] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-xl font-bold text-white tracking-tight flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-full bg-[#30BE5B]/20 text-[#4FD165] flex items-center justify-center shrink-0">
              <Cpu className="w-4 h-4" aria-hidden="true" />
            </span>
            <span>Trung tâm AI Khuyến nghị</span>
          </h1>
          <p className="text-xs text-[#BCE3CB]">
            Theo dõi hiệu quả gợi ý lộ trình, cập nhật mô hình từ dữ liệu học thật và kiểm duyệt an toàn trước khi kích hoạt.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <span className="px-3 py-1.5 rounded-full bg-[#30BE5B] text-[#082414] font-semibold">
            An toàn · Đã kiểm duyệt
          </span>
          {activeModel && (
            <div className="px-3.5 py-1.5 rounded-full bg-[#158AE2] text-white font-mono tabular-nums shadow-xs">
              Đang chạy: <strong>{activeModel.version_tag}</strong>
            </div>
          )}
        </div>
      </div>

      {err && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-error-container border border-error/30 text-xs font-semibold text-error flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{err}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadAll(false)}
            className="px-3 py-1 rounded-lg bg-surface-bright border border-error/35 cursor-pointer"
          >
            Thử lại
          </button>
        </div>
      )}

      <SubTabBar<AiCenterTab>
        ariaLabel="Khu vực Trung tâm AI Khuyến nghị"
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          {
            id: 'overview',
            label: 'Hiệu quả & Kiểm thử',
            testId: 'bo-ai-tab-overview',
          },
          {
            id: 'training',
            label: 'Cập nhật AI (Online RL)',
            badge: status?.buffer_count ?? undefined,
            testId: 'bo-ai-tab-training',
          },
          {
            id: 'registry',
            label: 'Kiểm duyệt & Phiên bản',
            badge: status?.models.length ?? undefined,
            testId: 'bo-ai-tab-registry',
          },
        ]}
      />

      {activeTab === 'overview' && (
        <AiOverviewTab
          analytics={analytics}
          domainFilter={domainFilter}
          onDomainFilterChange={setDomainFilter}
          onNotify={onNotify}
        />
      )}

      {activeTab === 'training' && (
        <AiTrainingTab
          status={status}
          bufferSummary={bufferSummary}
          loading={loading}
          onTrained={() => loadAll(false)}
          onOpenRegistryTab={() => setActiveTab('registry')}
          onNotify={onNotify}
        />
      )}

      {activeTab === 'registry' && (
        <AiRegistryTab
          status={status}
          loading={loading}
          onChanged={() => loadAll(false)}
          onNotify={onNotify}
        />
      )}
    </section>
  )
}
