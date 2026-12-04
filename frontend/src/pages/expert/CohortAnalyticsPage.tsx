import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  History,
  Layers,
  ShieldAlert,
  Users,
} from 'lucide-react'
import { apiExpertGetCohortAnalytics, apiGetDomains } from '../../api'
import { CohortCompetencyChart } from '../../components/expert/CohortCompetencyChart'
import { CohortConceptMatrixTable } from '../../components/expert/CohortConceptMatrixTable'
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
      {/* Deep Emerald-Pine Header Banner & Domain Switcher */}
      <div className="rounded-[24px] bg-[#143C29] text-[#F1FAF5] px-6 py-5 shadow-[0_14px_30px_-16px_rgba(14,47,35,0.42)] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-xl font-bold text-white tracking-tight flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-full bg-[#30BE5B]/20 text-[#4FD165] flex items-center justify-center shrink-0">
              <BarChart3 className="w-4 h-4" aria-hidden="true" />
            </span>
            <span>Phân tích Đoàn hệ Học viên &amp; Suy giảm Trí nhớ</span>
          </h1>
          <p className="text-xs text-[#BCE3CB]">
            Theo dõi phân bố năng lực 4 bậc, phát hiện điểm nghẽn sư phạm và cảnh báo ôn tập theo thời gian thực.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto min-w-0">
          <select
            aria-label="Chọn lĩnh vực phân tích đoàn hệ"
            value={selectedDomain}
            onChange={(e) => setSelectedDomain(e.target.value)}
            className="w-full sm:w-auto max-w-full min-w-0 rounded-full bg-white px-4 py-2 text-xs font-semibold text-on-surface shadow-2xs border border-black/5 focus:border-primary focus:outline-none cursor-pointer"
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
              <div className="pl-surface-card p-5 space-y-2">
                <div className="flex items-center justify-between text-xs text-on-surface-variant">
                  <span className="font-semibold">Học viên đang hoạt động</span>
                  <span className="w-9 h-9 rounded-full bg-[#E3F2FD] text-[#158AE2] flex items-center justify-center shrink-0">
                    <Users className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  </span>
                </div>
                <div className="text-2xl font-semibold font-mono text-on-surface tabular-nums">
                  <AnimatedCounter value={analytics.total_active_learners} />
                </div>
                <p className="text-[11px] text-outline">Có dữ liệu năng lực trong lĩnh vực này</p>
              </div>

              <div className="pl-surface-card p-5 space-y-2">
                <div className="flex items-center justify-between text-xs text-on-surface-variant">
                  <span className="font-semibold">Lượt đạt Hiểu bản chất / Làm chủ</span>
                  <span className="w-9 h-9 rounded-full bg-[#E4F7EB] text-[#28B857] flex items-center justify-center shrink-0">
                    <Layers className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  </span>
                </div>
                <div className="text-2xl font-semibold font-mono text-[#28B857] tabular-nums">
                  <AnimatedCounter value={totalDeepOrMastery} />
                </div>
                <p className="text-[11px] text-outline">Tổng hồ sơ node đạt ngưỡng &ge; 75%</p>
              </div>

              <div className="pl-surface-card p-5 space-y-2">
                <div className="flex items-center justify-between text-xs text-on-surface-variant">
                  <span className="font-semibold">Điểm nghẽn Sư phạm</span>
                  <span className="w-9 h-9 rounded-full bg-[#FEE2E2] text-[#DC2626] flex items-center justify-center shrink-0">
                    <ShieldAlert className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  </span>
                </div>
                <div className="text-2xl font-semibold font-mono text-[#DC2626] tabular-nums">
                  <AnimatedCounter value={bottlenecks.length} />
                </div>
                <p className="text-[11px] text-outline">Khái niệm có học viên chạm trần hiểu biết</p>
              </div>

              <div className="pl-surface-card p-5 space-y-2">
                <div className="flex items-center justify-between text-xs text-on-surface-variant">
                  <span className="font-semibold">Cảnh báo Suy giảm Trí nhớ</span>
                  <span className="w-9 h-9 rounded-full bg-[#FEF4E4] text-[#C25E08] flex items-center justify-center shrink-0">
                    <History className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  </span>
                </div>
                <div className="text-2xl font-semibold font-mono text-[#C25E08] tabular-nums">
                  <AnimatedCounter value={analytics.total_needs_review_nodes} />
                </div>
                <p className="text-[11px] text-outline">Lượt node có R(t) &lt; 60% cần ôn tập</p>
              </div>
            </div>

            <div className="pl-surface-card p-6">
              <CohortCompetencyChart concepts={filteredConcepts} />
            </div>

            {/* Bottleneck Tier Detector */}
            <div className="pl-surface-card p-6 space-y-3">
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

            <CohortConceptMatrixTable
              concepts={filteredConcepts}
              totalDomainConcepts={analytics.concepts.length}
              conceptQuery={conceptQuery}
              onConceptQueryChange={setConceptQuery}
              onJumpToConceptStudio={(slug) => jumpToConceptStudio(slug, 'expert_domains')}
            />

            {analytics.failure_hotspots && analytics.failure_hotspots.length > 0 && (
              <div
                className="pl-surface-card p-6 space-y-3"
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
