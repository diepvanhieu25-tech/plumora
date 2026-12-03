import { useCallback, useEffect, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Cpu,
  Database,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react'
import { apiAdminGetRlAnalytics } from '../../api'
import { CounterfactualDualInspector } from '../../components/admin/CounterfactualDualInspector'
import { RlModeDonutChart } from '../../components/admin/RlModeDonutChart'
import { AnimatedCounter } from '../../components/ui/AnimatedCounter'
import { SubTabBar } from '../../components/ui/SubTabBar'
import type { AdminRlAnalyticsResponse } from '../../types/admin'
import type { BackOfficeView } from '../../types/expert'

export interface AdminRlObservabilityPageProps {
  onNavigate: (view: BackOfficeView, params?: { domainSlug?: string; conceptSlug?: string }) => void
}

type ObservabilityTab = 'overview' | 'logs' | 'whatif'

const MODE_BADGE: Record<string, string> = {
  Learn_New: 'bg-primary-container text-on-primary-container border-primary/25',
  Deep_Probe: 'bg-shared-bg text-shared-text border-shared-border',
  Code_Practice: 'bg-secondary-container text-on-secondary-container border-secondary/25',
  Spaced_Review: 'bg-ai-sunlit-bg text-ai-sunlit-text border-ai-sunlit-border/40',
}

export function AdminRlObservabilityPage({ onNavigate }: AdminRlObservabilityPageProps) {
  const [data, setData] = useState<AdminRlAnalyticsResponse | null>(null)
  const [domainFilter, setDomainFilter] = useState<string>('')
  const [activeTab, setActiveTab] = useState<ObservabilityTab>('overview')
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setErr(null)
    try {
      const res = await apiAdminGetRlAnalytics({
        domainSlug: domainFilter || undefined,
        limit: 30,
      })
      setData(res)
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Lỗi tải dữ liệu giám sát RL')
    } finally {
      setLoading(false)
    }
  }, [domainFilter])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <section
      className="w-full space-y-5 text-on-surface"
      data-testid="admin-rl-observability-page"
    >
      {/* Flat Page Header */}
      <div className="pb-4 border-b border-outline-variant flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-on-surface tracking-tight">
            Giám sát RL Production
          </h1>
          <p className="text-xs text-on-surface-variant mt-1">
            Theo dõi phân bổ quyết định GNN-PPO, tần suất Policy Guardrail và nhật ký suy luận trên học viên thật.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            aria-label="Lọc chuyên ngành"
            value={domainFilter}
            onChange={(e) => setDomainFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-outline-variant bg-surface-bright text-xs font-semibold text-on-surface cursor-pointer"
          >
            <option value="">Tất cả chuyên ngành</option>
            {(data?.available_domains ?? ['backend', 'frontend', 'devops', 'data_engineering', 'testing_qa']).map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => onNavigate('admin_online_rl')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary hover:bg-primary-dim text-on-primary font-semibold cursor-pointer transition-colors"
          >
            <span>Huấn luyện Online RL</span>
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-surface-bright border border-outline-variant hover:bg-surface-container-low font-semibold cursor-pointer transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {err && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-error-container border border-error/30 text-xs font-semibold text-error flex items-center gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{err}</span>
        </div>
      )}

      {data && (
        <>
          {/* Unified 4-KPI Row + Compact Secondary Telemetry Strip */}
          <div className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
              <div className="p-4 rounded-2xl bg-surface-bright border-2 border-outline-variant space-y-2">
                <div className="flex items-center justify-between text-xs text-on-surface-variant">
                  <span className="font-semibold">Tổng lượt đề xuất RL</span>
                  <span className="w-8 h-8 rounded-xl bg-primary-container text-primary flex items-center justify-center shrink-0">
                    <Activity className="w-4 h-4" aria-hidden="true" />
                  </span>
                </div>
                <div className="text-2xl font-bold font-mono text-on-surface tabular-nums">
                  <AnimatedCounter value={data.total_recommendations} />
                </div>
                <p className="text-[11px] text-outline">Từ bảng rec_ai_svc.recommendation_logs</p>
              </div>

              <div className="p-4 rounded-2xl bg-surface-bright border-2 border-outline-variant space-y-2">
                <div className="flex items-center justify-between text-xs text-on-surface-variant">
                  <span className="font-semibold">Guardrail can thiệp</span>
                  <span className="w-8 h-8 rounded-xl bg-tertiary-container text-tertiary flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  </span>
                </div>
                <div className="text-2xl font-bold font-mono text-tertiary tabular-nums">
                  <AnimatedCounter value={data.guardrail_intervention_rate * 100} decimals={1} suffix="%" />
                </div>
                <p className="text-[11px] text-outline">Tỷ lệ điều chỉnh mặt nạ tiên quyết/tuần tự</p>
              </div>

              <div className="p-4 rounded-2xl bg-surface-bright border-2 border-outline-variant space-y-2">
                <div className="flex items-center justify-between text-xs text-on-surface-variant">
                  <span className="font-semibold">Unmasked accuracy</span>
                  <span className="w-8 h-8 rounded-xl bg-secondary-container text-secondary flex items-center justify-center shrink-0">
                    <Cpu className="w-4 h-4" aria-hidden="true" />
                  </span>
                </div>
                <div className="text-2xl font-bold font-mono text-secondary tabular-nums">
                  <AnimatedCounter
                    value={(data.unmasked_policy_accuracy ?? 1) * 100}
                    decimals={1}
                    suffix="%"
                  />
                </div>
                <p className="text-[11px] text-outline">Chính sách thô chọn hành động hợp lệ</p>
              </div>

              <div className="p-4 rounded-2xl bg-surface-bright border-2 border-outline-variant space-y-2">
                <div className="flex items-center justify-between text-xs text-on-surface-variant">
                  <span className="font-semibold">Critic variance (R²)</span>
                  <span className="w-8 h-8 rounded-xl bg-shared-bg text-shared-text flex items-center justify-center shrink-0">
                    <BarChart3 className="w-4 h-4" aria-hidden="true" />
                  </span>
                </div>
                <div className="text-2xl font-bold font-mono text-shared-text tabular-nums">
                  {data.critic_explained_variance_r2 != null ? (
                    <AnimatedCounter value={data.critic_explained_variance_r2} decimals={3} />
                  ) : (
                    '--'
                  )}
                </div>
                <p className="text-[11px] text-outline">Độ khớp ước lượng hàm giá trị V(s)</p>
              </div>
            </div>

            <div className="px-4 py-2.5 rounded-lg bg-surface-bright border border-outline-variant flex flex-wrap items-center gap-x-6 gap-y-1.5 text-xs font-mono tabular-nums">
              <span>
                <span className="text-outline">Fallback Rule: </span>
                <strong className={data.fallback_rate > 0 ? 'text-tertiary' : 'text-primary'}>
                  {(data.fallback_rate * 100).toFixed(1)}%
                </strong>
              </span>
              <span>
                <span className="text-outline">Redis State Hit: </span>
                <strong className="text-primary">{(data.redis_cache_hit_rate * 100).toFixed(1)}%</strong>
              </span>
              <span>
                <span className="text-outline">ZPD Hit Rate: </span>
                <strong className="text-on-surface">
                  {data.zpd_distribution
                    ? `${(data.zpd_distribution.from_outcomes.zpd_hit_rate * 100).toFixed(1)}%`
                    : '--'}
                </strong>
              </span>
              <span>
                <span className="text-outline">Follow-through: </span>
                <strong className="text-on-surface">
                  {data.follow_through_rate != null
                    ? `${(data.follow_through_rate * 100).toFixed(1)}%`
                    : '--'}
                </strong>
              </span>
            </div>
          </div>

          <SubTabBar<ObservabilityTab>
            ariaLabel="Khu vực Giám sát RL"
            activeTab={activeTab}
            onChange={setActiveTab}
            tabs={[
              { id: 'overview', label: 'Tổng quan phân bổ', testId: 'bo-rl-obs-tab-overview' },
              {
                id: 'logs',
                label: 'Nhật ký quyết định',
                badge: data.recent_decisions.length,
                testId: 'bo-rl-obs-tab-logs',
              },
              { id: 'whatif', label: 'Kiểm thử Suy luận What-If', testId: 'bo-rl-obs-tab-whatif' },
            ]}
          />

          {activeTab === 'overview' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-5 bg-surface-bright rounded-2xl border-2 border-outline-variant p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-primary" aria-hidden="true" />
                  <h2 className="text-sm font-bold">Phân bổ Chế độ học RL Đề xuất</h2>
                </div>
                {data.by_mode.length === 0 ? (
                  <p className="text-xs text-outline">Chưa có dữ liệu đề xuất nào.</p>
                ) : (
                  <RlModeDonutChart items={data.by_mode} />
                )}
              </div>

              <div className="lg:col-span-7 bg-surface-bright rounded-2xl border-2 border-outline-variant p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <Database className="w-4 h-4 text-secondary" aria-hidden="true" />
                  <h2 className="text-sm font-bold">Top Khái niệm được RL Ưu tiên Đề xuất</h2>
                </div>
                {data.top_concepts.length === 0 ? (
                  <p className="text-xs text-outline">Chưa có dữ liệu khái niệm.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {data.top_concepts.map((c) => (
                      <div
                        key={c.concept_slug}
                        className="p-3 rounded-lg bg-background border border-outline-variant flex items-center justify-between text-xs tabular-nums"
                      >
                        <span className="font-mono font-semibold text-on-surface truncate">
                          {c.concept_slug}
                        </span>
                        <span className="font-mono text-xs font-semibold text-primary shrink-0">
                          {c.count} ({c.share_pct}%)
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'logs' && (
            <div className="bg-surface-bright rounded-xl border border-outline-variant p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold">Lịch sử Quyết định &amp; Thích ứng RL Gần nhất</h2>
                <span className="text-xs font-mono text-outline tabular-nums">
                  {data.recent_decisions.length} bản ghi gần nhất
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse tabular-nums">
                  <thead>
                    <tr className="border-b border-outline-variant text-outline font-mono text-xs">
                      <th className="py-2.5 px-3">Ngành</th>
                      <th className="py-2.5 px-3">Khái niệm đề xuất</th>
                      <th className="py-2.5 px-3">Chế độ</th>
                      <th className="py-2.5 px-3">Policy / Guardrail</th>
                      <th className="py-2.5 px-3">Nguồn State</th>
                      <th className="py-2.5 px-3">Checkpoint</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/60">
                    {data.recent_decisions.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-6 px-3 text-center text-xs text-outline">
                          Chưa có log quyết định RL nào trong phạm vi lọc hiện tại.
                        </td>
                      </tr>
                    ) : (
                      data.recent_decisions.map((row) => (
                        <tr key={row.id} className="hover:bg-background">
                          <td className="py-2.5 px-3 font-semibold">{row.domain_slug}</td>
                          <td className="py-2.5 px-3 font-mono font-semibold text-on-surface">
                            {row.recommended_concept_slug ?? 'completed'}
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`inline-block px-2 py-0.5 rounded border text-[11px] font-semibold ${
                                MODE_BADGE[row.recommended_mode ?? ''] ??
                                'bg-background text-outline border-outline-variant'
                              }`}
                            >
                              {row.recommended_mode ?? 'completed'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-xs">
                            <span>{row.policy_source}</span>
                            {row.guardrail_applied && (
                              <span className="ml-1.5 inline-flex items-center gap-0.5 text-secondary font-semibold">
                                <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                                masked
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-xs text-on-surface-variant">
                            {row.state_source}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-xs text-outline">
                            {row.checkpoint_sha256 ? row.checkpoint_sha256.slice(0, 8) : '--'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'whatif' && (
            <div className="space-y-3">
              <p className="text-xs text-on-surface-variant">
                Công cụ kiểm chứng sư phạm: so sánh quyết định GNN-PPO song song giữa 2 học viên thật hoặc mô phỏng độ quên sau +N ngày để kiểm tra tính đơn điệu của chính sách.
              </p>
              <CounterfactualDualInspector availableDomains={data.available_domains ?? []} />
            </div>
          )}
        </>
      )}
    </section>
  )
}
