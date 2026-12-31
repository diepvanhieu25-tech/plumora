import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import {
  apiAdminGetBufferSummary,
  apiAdminGetLlmObservability,
  apiAdminGetOnlineRlStatus,
  apiAdminGetRlAnalytics,
} from '../../api'
import { AiLlmMonitorTab } from '../../components/admin/AiLlmMonitorTab'
import { AiOverviewTab } from '../../components/admin/AiOverviewTab'
import { AiRegistryTab } from '../../components/admin/AiRegistryTab'
import { AiTrainingTab } from '../../components/admin/AiTrainingTab'
import { SubTabBar } from '../../components/ui/SubTabBar'
import { useAutoRefresh } from '../../hooks/useAutoRefresh'
import { getCached, invalidateCache, isCacheFresh, setCached } from '../../utils/backofficeCache'
import type {
  AdminLlmObservabilityResponse,
  AdminRlAnalyticsResponse,
  OnlineRlBufferSummaryResponse,
  OnlineRlStatusResponse,
} from '../../types/admin'

export type AiCenterTab = 'overview' | 'training' | 'registry' | 'llm'

export interface AdminAiCenterPageProps {
  initialTab?: AiCenterTab
  onChangeTab?: (tab: AiCenterTab) => void
  onNotify?: (msg: string, tone?: 'success' | 'error' | 'info') => void
  onAuditTrigger?: () => void
}

type AiCenterCacheBundle = {
  analytics: AdminRlAnalyticsResponse
  status: OnlineRlStatusResponse
  bufferSummary: OnlineRlBufferSummaryResponse | null
  llmObs: AdminLlmObservabilityResponse | null
}

export function AdminAiCenterPage({
  initialTab = 'overview',
  onChangeTab,
  onNotify,
  onAuditTrigger,
}: AdminAiCenterPageProps) {
  const [activeTab, setActiveTab] = useState<AiCenterTab>(initialTab)
  const [prevInitialTab, setPrevInitialTab] = useState<AiCenterTab>(initialTab)
  const [visitedTabs, setVisitedTabs] = useState<Partial<Record<AiCenterTab, true>>>(() => ({
    [initialTab]: true,
  }))
  if (prevInitialTab !== initialTab) {
    setPrevInitialTab(initialTab)
    setActiveTab(initialTab)
  }
  if (!visitedTabs[activeTab]) {
    setVisitedTabs((prev) => ({ ...prev, [activeTab]: true }))
  }
  const [domainFilter, setDomainFilter] = useState('')
  const [initialCache] = useState<AiCenterCacheBundle | null>(() =>
    getCached<AiCenterCacheBundle>('ai-center:all'),
  )
  const [analytics, setAnalytics] = useState<AdminRlAnalyticsResponse | null>(
    () => initialCache?.analytics ?? null,
  )
  const [status, setStatus] = useState<OnlineRlStatusResponse | null>(
    () => initialCache?.status ?? null,
  )
  const [bufferSummary, setBufferSummary] = useState<OnlineRlBufferSummaryResponse | null>(
    () => initialCache?.bufferSummary ?? null,
  )
  const [llmObs, setLlmObs] = useState<AdminLlmObservabilityResponse | null>(
    () => initialCache?.llmObs ?? null,
  )
  const [loading, setLoading] = useState(() => !initialCache)
  const [err, setErr] = useState<string | null>(null)

  const handleSelectTab = useCallback(
    (next: AiCenterTab) => {
      setActiveTab(next)
      onChangeTab?.(next)
    },
    [onChangeTab],
  )

  const loadAll = useCallback(
    async (silent = false, force = false) => {
      const cacheKey = `ai-center:${domainFilter || 'all'}`
      const cached = getCached<AiCenterCacheBundle>(cacheKey)
      if (cached && !force) {
        setAnalytics(cached.analytics)
        setStatus(cached.status)
        setBufferSummary(cached.bufferSummary)
        if (cached.llmObs) setLlmObs(cached.llmObs)
        setLoading(false)
        if (!silent && isCacheFresh(cacheKey, 15_000)) {
          return
        }
      } else if (!silent && !cached) {
        setLoading(true)
      }
      setErr(null)
      try {
        const [analyticsRes, statusRes, bufRes, llmRes] = await Promise.all([
          apiAdminGetRlAnalytics({ domainSlug: domainFilter || undefined, limit: 30 }),
          apiAdminGetOnlineRlStatus(),
          apiAdminGetBufferSummary(10).catch(() => null),
          apiAdminGetLlmObservability(5).catch(() => null),
        ])
        setCached(cacheKey, {
          analytics: analyticsRes,
          status: statusRes,
          bufferSummary: bufRes,
          llmObs: llmRes,
        })
        setAnalytics(analyticsRes)
        setStatus(statusRes)
        setBufferSummary(bufRes)
        setLlmObs(llmRes)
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
    await loadAll(false, true)
    onAuditTrigger?.()
  }, [loadAll, onAuditTrigger])

  useEffect(() => {
    void loadAll(false)
  }, [loadAll])

  useAutoRefresh(() => {
    void loadAll(true)
  }, { intervalMs: 30_000 })

  const activeModel = status?.active_model ?? null
  const llmRt = llmObs?.runtime
  const llmLatest = llmObs?.recent_logs?.[0]
  const llmQuotaPct = llmRt
    ? Math.max(
        llmRt.daily_request_limit > 0 ? llmRt.daily_requests_used / llmRt.daily_request_limit : 0,
        llmRt.daily_token_limit > 0 ? llmRt.daily_tokens_used / llmRt.daily_token_limit : 0,
      )
    : 0
  const llmLatestIsFreshError = Boolean(
    llmLatest &&
      llmLatest.status !== 'llm_ok' &&
      Date.now() - new Date(llmLatest.created_at).getTime() <= 3_600_000,
  )
  const hasLlmAlert = Boolean(llmRt?.circuit_open || llmQuotaPct >= 0.85 || llmLatestIsFreshError)
  const llmAlertMessage = llmRt?.circuit_open
    ? `Circuit Breaker LLM đang mở (còn ${llmRt.circuit_cooldown_remaining_s}s). Các tính năng chấm tự luận/Copilot đang tạm chạy dự phòng.`
    : llmQuotaPct >= 0.85
      ? `Quota LLM trong ngày đã đạt ${Math.round(llmQuotaPct * 100)}% (${llmRt?.daily_requests_used ?? 0}/${llmRt?.daily_request_limit ?? 0} lượt).`
      : llmLatestIsFreshError && llmLatest
        ? `Lượt gọi LLM gần nhất (${llmLatest.caller_feature}) gặp lỗi '${llmLatest.status}': ${llmLatest.error_summary ?? 'Xem chi tiết trong tab Giám sát LLM.'}`
        : ''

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
            {
              id: 'llm',
              label: 'Giám sát LLM',
              badge: hasLlmAlert ? '!' : undefined,
              testId: 'bo-ai-tab-llm',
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

      {hasLlmAlert && activeTab !== 'llm' && (
        <div
          role="alert"
          data-testid="llm-health-warning-banner"
          className="p-3.5 rounded-xl bg-error-container border border-error/30 text-xs text-error flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="font-semibold break-words">{llmAlertMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => handleSelectTab('llm')}
            data-testid="llm-warning-open-tab-btn"
            className="px-3 py-1.5 rounded-lg bg-surface-bright border border-error/35 text-xs font-semibold text-error shrink-0 cursor-pointer"
          >
            Xem Giám sát LLM
          </button>
        </div>
      )}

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

      <div>
        {visitedTabs.overview && (
          <div hidden={activeTab !== 'overview'}>
            <AiOverviewTab
              analytics={analytics}
              loading={loading}
              domainFilter={domainFilter}
              onDomainFilterChange={setDomainFilter}
            />
          </div>
        )}

        {visitedTabs.training && (
          <div hidden={activeTab !== 'training'}>
            <AiTrainingTab
              status={status}
              bufferSummary={bufferSummary}
              loading={loading}
              onTrained={handleMutatedReload}
              onOpenRegistryTab={() => handleSelectTab('registry')}
              onNotify={onNotify}
            />
          </div>
        )}

        {visitedTabs.registry && (
          <div hidden={activeTab !== 'registry'}>
            <AiRegistryTab
              status={status}
              loading={loading}
              availableDomains={analytics?.available_domains}
              onChanged={handleMutatedReload}
              onNotify={onNotify}
            />
          </div>
        )}

        {visitedTabs.llm && (
          <div hidden={activeTab !== 'llm'}>
            <AiLlmMonitorTab
              isActive={activeTab === 'llm'}
              onNotify={onNotify}
              onObsChange={setLlmObs}
              onLlmMutated={onAuditTrigger}
            />
          </div>
        )}
      </div>
    </section>
  )
}
