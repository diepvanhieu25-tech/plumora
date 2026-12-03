import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  History,
  Layers,
  Search,
  ShieldAlert,
  Users,
} from 'lucide-react'
import { apiExpertGetCohortAnalytics, apiGetDomains } from '../../api'
import { AnimatedCounter } from '../../components/ui/AnimatedCounter'
import { useAutoRefresh } from '../../hooks/useAutoRefresh'
import { useOptionalBackOfficeStudio } from '../../shells/BackOfficeStudioContext'
import type { BackOfficeView, CohortAnalyticsResponse } from '../../types/expert'
import type { DomainListItem } from '../../types/learnerV2'

export interface CohortAnalyticsPageProps {
  onNavigate?: (view: BackOfficeView, params?: { domainSlug?: string; conceptSlug?: string }) => void
  onNotify?: (msg: string, tone?: 'success' | 'error' | 'info') => void
}

export function CohortAnalyticsPage({ onNavigate, onNotify }: CohortAnalyticsPageProps) {
  const studio = useOptionalBackOfficeStudio()
  const [localDomains, setLocalDomains] = useState<DomainListItem[]>([])
  const [localDomainSlug, setLocalDomainSlug] = useState('backend')

  const domains = studio ? studio.domains : localDomains
  const selectedDomain = studio ? studio.selectedDomainSlug : localDomainSlug
  const setSelectedDomain = studio ? studio.setSelectedDomainSlug : setLocalDomainSlug

  const [analytics, setAnalytics] = useState<CohortAnalyticsResponse | null>(null)
  const [conceptQuery, setConceptQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (studio) return
    void (async () => {
      try {
        const res = await apiGetDomains()
        setLocalDomains(res.domains)
        if (res.domains.length > 0) setLocalDomainSlug(res.domains[0].slug)
      } catch {
        // handled on cohort load
      }
    })()
  }, [studio])

  const loadAnalytics = useCallback(async (domainSlug: string, silent = false) => {
    if (!silent) {
      setLoading(true)
      setError(null)
    }
    try {
      const data = await apiExpertGetCohortAnalytics(domainSlug)
      setAnalytics(data)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể tải dữ liệu phân tích đoàn hệ'
      if (!silent) {
        setError(msg)
        onNotify?.(msg, 'error')
        setAnalytics(null)
      }
    } finally {
      if (!silent) setLoading(false)
    }
  }, [onNotify])

  const filteredConcepts = useMemo(() => {
    const list = analytics?.concepts ?? []
    const q = conceptQuery.trim().toLowerCase()
    if (!q) return list
    return list.filter(
      (c) => c.title.toLowerCase().includes(q) || c.concept_slug.toLowerCase().includes(q),
    )
  }, [analytics, conceptQuery])

  useEffect(() => {
    if (!selectedDomain) return
    void loadAnalytics(selectedDomain, false)
  }, [selectedDomain, loadAnalytics])

  useAutoRefresh(
    () => {
      if (selectedDomain) void loadAnalytics(selectedDomain, true)
    },
    { intervalMs: 30_000, enabled: Boolean(selectedDomain) },
  )

  const bottlenecks = useMemo(() => {
    if (!analytics) return []
    return [...analytics.concepts]
      .filter((c) => c.bottleneck_events > 0)
      .sort((a, b) => b.bottleneck_events - a.bottleneck_events)
  }, [analytics])

  const totalDeepOrMastery = useMemo(() => {
    if (!analytics) return 0
    return analytics.concepts.reduce((sum, c) => sum + c.deep_count + c.mastery_count, 0)
  }, [analytics])

  function jumpToConceptStudio(conceptSlug: string, targetView: BackOfficeView) {
    if (studio) {
      studio.setSelectedDomainSlug(selectedDomain)
      studio.setSelectedConceptSlug(conceptSlug)
    }
    onNavigate?.(targetView, { domainSlug: selectedDomain, conceptSlug })
  }

  return (
    <section
      className="w-full space-y-6 text-on-surface"
      data-testid="backoffice-cohort-analytics"
    >
      {/* Flat Header & Domain Switcher */}
      <div className="pb-4 border-b border-outline-variant flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-on-surface tracking-tight">
            Phân tích Đoàn hệ Học viên &amp; Suy giảm Trí nhớ
          </h1>
          <p className="text-xs text-on-surface-variant mt-1">
            Theo dõi phân bố năng lực 4 bậc, phát hiện điểm nghẽn sư phạm và cảnh báo ôn tập theo thời gian thực.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto min-w-0">
          <select
            aria-label="Chọn lĩnh vực phân tích đoàn hệ"
            value={selectedDomain}
            onChange={(e) => setSelectedDomain(e.target.value)}
            className="w-full sm:w-auto max-w-full min-w-0 rounded-lg border border-outline-variant bg-surface-bright px-3 py-2 text-xs font-semibold text-on-surface focus:border-primary focus:outline-none cursor-pointer"
          >
            {domains.map((d) => (
              <option key={d.slug} value={d.slug}>
                {d.title} ({d.slug})
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && !loading && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-error-container border border-error/35 text-xs font-semibold text-error flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadAnalytics(selectedDomain)}
            className="px-3 py-1 rounded-lg bg-surface-bright border border-error/35 text-error cursor-pointer"
          >
            Thử lại
          </button>
        </div>
      )}

      {/* Summary Metric Cards */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-28 rounded-xl bg-surface-bright border border-outline-variant animate-pulse" />
          ))}
        </div>
      ) : (
        analytics && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-surface-bright rounded-xl border border-outline-variant p-4 space-y-1">
                <div className="flex items-center justify-between text-xs text-outline">
                  <span className="font-semibold">Học viên đang hoạt động</span>
                  <Users className="w-4 h-4 text-primary" aria-hidden="true" />
                </div>
                <div className="text-2xl font-bold font-mono text-on-surface">
                  <AnimatedCounter value={analytics.total_active_learners} />
                </div>
                <p className="text-xs text-outline">Có dữ liệu năng lực trong lĩnh vực này</p>
              </div>

              <div className="bg-surface-bright rounded-xl border border-outline-variant p-4 space-y-1">
                <div className="flex items-center justify-between text-xs text-outline">
                  <span className="font-semibold">Lượt đạt Hiểu bản chất / Làm chủ</span>
                  <Layers className="w-4 h-4 text-secondary" aria-hidden="true" />
                </div>
                <div className="text-2xl font-bold font-mono text-primary">
                  <AnimatedCounter value={totalDeepOrMastery} />
                </div>
                <p className="text-xs text-outline">Tổng hồ sơ node đạt ngưỡng &ge; 75%</p>
              </div>

              <div className="bg-surface-bright rounded-xl border border-outline-variant p-4 space-y-1">
                <div className="flex items-center justify-between text-xs text-outline">
                  <span className="font-semibold">Điểm nghẽn Sư phạm</span>
                  <ShieldAlert className="w-4 h-4 text-error" aria-hidden="true" />
                </div>
                <div className="text-2xl font-bold font-mono text-error">
                  <AnimatedCounter value={bottlenecks.length} />
                </div>
                <p className="text-xs text-outline">Khái niệm có học viên chạm trần hiểu biết</p>
              </div>

              <div className="bg-surface-bright rounded-xl border border-outline-variant p-4 space-y-1">
                <div className="flex items-center justify-between text-xs text-outline">
                  <span className="font-semibold">Cảnh báo Suy giảm Trí nhớ</span>
                  <History className="w-4 h-4 text-tertiary" aria-hidden="true" />
                </div>
                <div className="text-2xl font-bold font-mono text-tertiary">
                  <AnimatedCounter value={analytics.total_needs_review_nodes} />
                </div>
                <p className="text-xs text-outline">Lượt node có R(t) &lt; 60% cần ôn tập</p>
              </div>
            </div>

            {/* Bottleneck Tier Detector */}
            <div className="bg-surface-bright rounded-xl border border-outline-variant p-5 space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-error" aria-hidden="true" />
                  <h2 className="text-sm font-bold text-on-surface">
                    Bộ Phát hiện Điểm nghẽn Sư phạm (Bottleneck Tier Detector)
                  </h2>
                </div>
                <span className="text-[11px] font-mono text-outline">
                  Nguồn: phiên đánh giá ceiling_reached / insufficient_evidence
                </span>
              </div>

              {bottlenecks.length === 0 ? (
                <div className="p-4 rounded-xl bg-primary-container/50 border border-primary/30 text-xs text-on-primary-container">
                  Chưa ghi nhận khái niệm nào có tỷ lệ chạm trần hiểu biết bất thường trong lĩnh vực này.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {bottlenecks.slice(0, 6).map((b) => (
                    <div
                      key={b.concept_slug}
                      className="p-4 rounded-xl bg-error-container/60 border border-error/35 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-bold text-error">
                            {b.concept_slug}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-error text-white text-[10px] font-bold">
                            {b.bottleneck_events} lượt nghẽn
                          </span>
                        </div>
                        <p className="text-xs font-bold text-on-surface">{b.title}</p>
                        <p className="text-[11px] text-on-surface-variant">
                          Tầng nghẽn phổ biến nhất:{' '}
                          <strong className="font-mono text-error">
                            Tầng {b.bottleneck_tier ?? 1}
                          </strong>
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => jumpToConceptStudio(b.concept_slug, 'expert_domains')}
                          className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-surface-bright border border-outline-variant hover:border-primary text-[11px] font-semibold text-on-surface cursor-pointer"
                        >
                          <span>Sửa Bài giảng</span>
                          <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => jumpToConceptStudio(b.concept_slug, 'expert_questions')}
                          className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-primary hover:bg-primary-dim text-[11px] font-semibold text-white cursor-pointer"
                        >
                          <span>Mở Đề 5 Tầng</span>
                          <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 4-Level Competency & Retention Heatmap Table */}
            <div className="bg-surface-bright rounded-xl border border-outline-variant p-5 space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-primary" aria-hidden="true" />
                  <h2 className="text-sm font-bold text-on-surface">
                    Bản đồ Nhiệt Năng lực 4 Bậc &amp; Độ nhớ Ebbinghaus ({filteredConcepts.length}/{analytics.concepts.length} khái niệm)
                  </h2>
                </div>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-outline absolute left-2.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    type="search"
                    value={conceptQuery}
                    onChange={(e) => setConceptQuery(e.target.value)}
                    data-testid="cohort-concept-search"
                    placeholder="Tìm chủ đề..."
                    aria-label="Tìm chủ đề trong bảng"
                    className="rounded-lg border border-outline-variant bg-background pl-8 pr-3 py-1.5 text-xs w-48 focus:bg-surface-bright focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse tabular-nums">
                  <thead>
                    <tr className="text-outline font-mono text-xs border-b border-outline-variant">
                      <th className="py-2.5 px-3">Khái niệm</th>
                      <th className="py-2.5 px-2 text-center">Tầng</th>
                      <th className="py-2.5 px-2 text-center">Surface (25%)</th>
                      <th className="py-2.5 px-2 text-center">Applied (50%)</th>
                      <th className="py-2.5 px-2 text-center">Deep (75%)</th>
                      <th className="py-2.5 px-2 text-center">Mastery (100%)</th>
                      <th className="py-2.5 px-2 text-center">Cần ôn R(t)&lt;60%</th>
                      <th className="py-2.5 px-2 text-center">Điểm nghẽn</th>
                      <th className="py-2.5 px-3 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/60">
                    {filteredConcepts.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-6 px-3 text-center text-xs text-outline">
                          Không tìm thấy chủ đề nào khớp từ khóa tìm kiếm.
                        </td>
                      </tr>
                    ) : (
                      filteredConcepts.map((c) => (
                      <tr key={c.concept_slug} className="hover:bg-background/70">
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-on-surface">{c.title}</div>
                          <div className="font-mono text-[11px] text-outline">{c.concept_slug}</div>
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono">T{c.tier}</td>
                        <td className="py-2.5 px-2 text-center font-mono">
                          <span className="px-2 py-0.5 rounded bg-surface-container text-on-surface-variant font-medium">
                            {c.surface_count}
                          </span>
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono">
                          <span className="px-2 py-0.5 rounded bg-secondary-container text-secondary font-medium">
                            {c.applied_count}
                          </span>
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono">
                          <span className="px-2 py-0.5 rounded bg-primary-container/60 text-primary font-medium">
                            {c.deep_count}
                          </span>
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono">
                          <span className="px-2 py-0.5 rounded bg-primary-container text-on-primary-container font-semibold">
                            {c.mastery_count}
                          </span>
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono">
                          <span
                            className={`px-2 py-0.5 rounded font-semibold ${
                              c.needs_review_count > 0
                                ? 'bg-ai-sunlit-bg text-ai-sunlit-text border border-ai-sunlit-border/40'
                                : 'text-outline'
                            }`}
                          >
                            {c.needs_review_count}
                          </span>
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono">
                          {c.bottleneck_events > 0 ? (
                            <span className="px-2 py-0.5 rounded bg-error-container text-error font-bold">
                              Tầng {c.bottleneck_tier} ({c.bottleneck_events})
                            </span>
                          ) : (
                            <span className="text-outline">--</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => jumpToConceptStudio(c.concept_slug, 'expert_domains')}
                            className="inline-flex items-center gap-1 text-primary hover:underline font-semibold cursor-pointer"
                          >
                            <span>Studio</span>
                            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {analytics.failure_hotspots && analytics.failure_hotspots.length > 0 && (
              <div
                className="bg-surface-bright rounded-xl border border-outline-variant p-5 shadow-xs space-y-3"
                data-testid="cohort-failure-hotspots"
              >
                <h2 className="text-sm font-semibold text-on-surface">
                  Điểm nghẽn Học liệu (Item Difficulty &amp; Failure Hotspots)
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  {analytics.failure_hotspots.map((h) => (
                    <div
                      key={h.concept_slug}
                      className="flex items-center justify-between gap-3 rounded-xl border border-outline-variant/60 bg-background p-3"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-on-surface truncate">{h.title}</div>
                        <div className="text-[11px] text-outline">
                          Áp lực trượt: <strong>{(h.fail_pressure * 100).toFixed(0)}%</strong> • Suy giảm nhớ:{' '}
                          <strong>{(h.decay_rate * 100).toFixed(0)}%</strong>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => jumpToConceptStudio(h.concept_slug, 'expert_questions')}
                        className="shrink-0 rounded-lg bg-surface-bright border border-outline-variant px-2.5 py-1 font-semibold text-primary hover:bg-primary-container/50 cursor-pointer"
                      >
                        Sửa đề
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )
      )}
    </section>
  )
}
