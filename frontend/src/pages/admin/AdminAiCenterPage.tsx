import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle } from 'lucide-react'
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
import { getCached, invalidateCache, setCached } from '../../utils/backofficeCache'
import type {
  AdminRlAnalyticsResponse,
  OnlineRlBufferSummaryResponse,
  OnlineRlStatusResponse,
} from '../../types/admin'

export type AiCenterTab = 'overview' | 'training' | 'registry'

export interface AdminAiCenterPageProps {
  initialTab?: AiCenterTab
  onChangeTab?: (tab: AiCenterTab) => void
  onNotify?: (msg: string, tone?: 'success' | 'error' | 'info') => void
}

export function AdminAiCenterPage({
  initialTab = 'overview',
  onChangeTab,
  onNotify,
}: AdminAiCenterPageProps) {
  const [activeTab, setActiveTabState] = useState<AiCenterTab>(initialTab)
  const [domainFilter, setDomainFilter] = useState('')
  const [analytics, setAnalytics] = useState<AdminRlAnalyticsResponse | null>(null)
  const [status, setStatus] = useState<OnlineRlStatusResponse | null>(null)
  const [bufferSummary, setBufferSummary] = useState<OnlineRlBufferSummaryResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    setActiveTabState(initialTab)
  }, [initialTab])

  const handleSelectTab = useCallback(
    (next: AiCenterTab) => {
      setActiveTabState(next)
      onChangeTab?.(next)
    },
    [onChangeTab],
  )

  const loadAll = useCallback(
    async (silent = false) => {
      const cacheKey = `ai-center:${domainFilter || 'all'}`
      const cached = !silent
        ? getCached<{
            analytics: AdminRlAnalyticsResponse
            status: OnlineRlStatusResponse
            bufferSummary: OnlineRlBufferSummaryResponse | null
          }>(cacheKey)
        : null
      if (cached) {
        setAnalytics(cached.analytics)
        setStatus(cached.status)
        setBufferSummary(cached.bufferSummary)
        setLoading(false)
      } else if (!silent) {
        setLoading(true)
      }
      setErr(null)
      try {
        const [analyticsRes, statusRes, bufRes] = await Promise.all([
          apiAdminGetRlAnalytics({ domainSlug: domainFilter || undefined, limit: 30 }),
          apiAdminGetOnlineRlStatus(),
          apiAdminGetBufferSummary(10).catch(() => null),
        ])
        setCached(cacheKey, {
          analytics: analyticsRes,
          status: statusRes,
          bufferSummary: bufRes,
        })
        setAnalytics(analyticsRes)
        setStatus(statusRes)
        setBufferSummary(bufRes)
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'Không thể tải dữ liệu Trung tâm AI Khuyến nghị'
        if (!silent && !cached) setErr(msg)
      } finally {
        if (!silent) setLoading(false)
      }
    },
    [domainFilter],
  )

  const handleMutatedReload = useCallback(async () => {
    invalidateCache('ai-center:')
    await loadAll(false)
  }, [loadAll])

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
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <SubTabBar<AiCenterTab>
          ariaLabel="Khu vực Trung tâm AI Khuyến nghị"
          activeTab={activeTab}
          onChange={handleSelectTab}
          tabs={[
            {
              id: 'overview',
              label: 'Hiệu quả AI',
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

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span
            data-testid="ai-center-dynamic-health-badge"
            className={`px-2.5 py-1 rounded-full font-semibold border ${
              activeModel?.retrain_recommended
                ? 'bg-ai-sunlit-bg text-ai-sunlit-text border-ai-sunlit-border/50'
                : activeModel?.gate_verdict === 'PASSED'
                  ? 'bg-primary-container text-on-primary-container border-outline-variant'
                  : 'bg-surface-container-low text-on-surface-variant border-outline-variant'
            }`}
          >
            {activeModel?.retrain_recommended
              ? 'Cảnh báo · Đề xuất Retrain'
              : activeModel
                ? `An toàn · ${activeModel.gate_verdict}`
                : 'Đang tải trạng thái...'}
          </span>
          {activeModel && (
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand text-on-brand font-mono text-xs tabular-nums shadow-xs">
              <span className="w-2 h-2 rounded-full bg-accent shrink-0" aria-hidden="true" />
              <span>
                Active: <strong>{activeModel.version_tag}</strong>
              </span>
            </div>
          )}
        </div>
      </div>

      {activeModel?.retrain_recommended && (
        <div
          role="status"
          data-testid="retrain-recommended-detail-banner"
          className="p-4 rounded-xl bg-ai-sunlit-bg border border-ai-sunlit-border/60 text-xs text-ai-sunlit-text space-y-1.5"
        >
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Vì sao cảnh báo &ldquo;Đề xuất Retrain&rdquo; đang bật trên {activeModel.version_tag}?</span>
          </div>
          <p className="text-on-surface-variant leading-relaxed">
            {activeModel.eval_metrics?.retrain_reason?.domain_slug
              ? `Shadow Topology Check tại chuyên ngành "${activeModel.eval_metrics.retrain_reason.domain_slug}" chưa đạt ngưỡng an toàn` +
                (typeof activeModel.eval_metrics.retrain_reason.unmasked_validity_rate === 'number'
                  ? ` (hợp lệ thô ${(activeModel.eval_metrics.retrain_reason.unmasked_validity_rate * 100).toFixed(1)}%`
                  : '') +
                (typeof activeModel.eval_metrics.retrain_reason.completion_rate === 'number'
                  ? `, hoàn thành ${(activeModel.eval_metrics.retrain_reason.completion_rate * 100).toFixed(1)}%).`
                  : ').')
              : 'Cảnh báo được bật từ lần Kiểm thử bóng đồ thị (Shadow Topology Check) trước đây hoặc sau thay đổi cấu trúc DAG.'}{' '}
            <strong>Cách xử lý:</strong> Chuyên gia mở Studio chạy lại <em>Shadow Topology Check</em> đạt chuẩn{' '}
            <code>PASSED_ZERO_SHOT</code> để tự động gỡ cờ, hoặc Quản trị viên kích hoạt phiên bản mô hình mới đạt Cổng Kiểm định An toàn.
          </p>
        </div>
      )}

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

      <div key={activeTab} className="bo-panel-enter">
        {activeTab === 'overview' && (
          <AiOverviewTab
            analytics={analytics}
            domainFilter={domainFilter}
            onDomainFilterChange={setDomainFilter}
          />
        )}

        {activeTab === 'training' && (
          <AiTrainingTab
            status={status}
            bufferSummary={bufferSummary}
            loading={loading}
            onTrained={handleMutatedReload}
            onOpenRegistryTab={() => handleSelectTab('registry')}
            onNotify={onNotify}
          />
        )}

        {activeTab === 'registry' && (
          <AiRegistryTab
            status={status}
            loading={loading}
            availableDomains={analytics?.available_domains}
            onChanged={handleMutatedReload}
            onNotify={onNotify}
          />
        )}
      </div>
    </section>
  )
}
