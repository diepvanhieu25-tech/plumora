import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, History, Layers, ShieldAlert, Users } from 'lucide-react'
import { apiExpertGetCohortAnalytics, apiGetDomains } from '../../api'
import { CohortCompetencyChart } from '../../components/expert/CohortCompetencyChart'
import { CohortConceptMatrixTable } from '../../components/expert/CohortConceptMatrixTable'
import { AnimatedCounter } from '../../components/ui/AnimatedCounter'
import { BackOfficeKpiCard } from '../../components/ui/BackOfficeKpiCard'
import { InfoTooltip } from '../../components/ui/InfoTooltip'
import { useAutoRefresh } from '../../hooks/useAutoRefresh'
import { useDelayedFlag } from '../../hooks/useDelayedFlag'
import { useOptionalBackOfficeStudio } from '../../hooks/useBackOfficeStudio'
import { getCached, isCacheFresh, setCached } from '../../utils/backofficeCache'
import type { StudioSubTab } from '../../hooks/useExpertCmsWorkspace'
import type { BackOfficeView, CohortAnalyticsResponse } from '../../types/expert'
import type { DomainListItem } from '../../types/learnerV2'

export interface CohortAnalyticsPageProps {
  onNavigate?: (
    view: BackOfficeView,
    params?: { domainSlug?: string; conceptSlug?: string; cmsSubTab?: StudioSubTab },
  ) => void
  onNotify?: (msg: string, tone?: 'success' | 'error' | 'info') => void
}

export function CohortAnalyticsPage({ onNavigate, onNotify }: CohortAnalyticsPageProps) {
  const studio = useOptionalBackOfficeStudio()
  const [localDomains, setLocalDomains] = useState<DomainListItem[]>([])
  const [localDomainSlug, setLocalDomainSlug] = useState('backend')

  const domains = studio ? studio.domains : localDomains
  const selectedDomain = studio ? studio.selectedDomainSlug : localDomainSlug
  const setSelectedDomain = studio ? studio.setSelectedDomainSlug : setLocalDomainSlug

  const [analytics, setAnalytics] = useState<CohortAnalyticsResponse | null>(() =>
    selectedDomain ? getCached<CohortAnalyticsResponse>(`cohort:${selectedDomain}`) : null,
  )
  const [conceptQuery, setConceptQuery] = useState('')
  const [loading, setLoading] = useState(
    () => !selectedDomain || !getCached<CohortAnalyticsResponse>(`cohort:${selectedDomain}`),
  )
  const [error, setError] = useState<string | null>(null)
  const showSkeleton = useDelayedFlag(loading && !analytics)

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

  const loadAnalytics = useCallback(
    async (domainSlug: string, silent = false) => {
      const cacheKey = `cohort:${domainSlug}`
      const cached = !silent ? getCached<CohortAnalyticsResponse>(cacheKey) : null
      if (cached) {
        setAnalytics(cached)
        setLoading(false)
        setError(null)
        if (isCacheFresh(cacheKey, 15_000)) return
      } else if (!silent) {
        setLoading(true)
        setError(null)
      }
      try {
        const data = await apiExpertGetCohortAnalytics(domainSlug)
        setCached(cacheKey, data)
        setAnalytics(data)
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Không thể tải dữ liệu phân tích lớp học'
        if (!silent && !cached) {
          setError(msg)
          onNotify?.(msg, 'error')
          setAnalytics(null)
        }
      } finally {
        if (!silent) setLoading(false)
      }
    },
    [onNotify],
  )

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

  const bottlenecksCount = useMemo(
    () => (analytics?.concepts ?? []).filter((c) => c.bottleneck_events > 0).length,
    [analytics],
  )

  const totalDeepOrMastery = useMemo(
    () => (analytics?.concepts ?? []).reduce((sum, c) => sum + c.deep_count + c.mastery_count, 0),
    [analytics],
  )

  function jumpToConceptStudio(
    conceptSlug: string,
    targetView: BackOfficeView,
    cmsSubTab?: StudioSubTab,
  ) {
    if (studio) {
      studio.setSelectedDomainSlug(selectedDomain)
      studio.setSelectedConceptSlug(conceptSlug)
    }
    onNavigate?.(targetView, { domainSlug: selectedDomain, conceptSlug, cmsSubTab })
  }

  return (
    <section
      className="w-full space-y-6 text-on-surface"
      data-testid="backoffice-cohort-analytics"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 text-xs font-medium text-on-surface-variant">
          <span>Tổng quan tiến độ &amp; điểm nghẽn lớp học</span>
          <InfoTooltip
            mode="click"
            icon="info"
            label="Cách đọc dữ liệu lớp học"
            title="Mục đích & cách đọc chỉ số"
            text="Theo dõi tỷ lệ nắm vững 4 bậc (Cơ bản 25%, Áp dụng 50%, Hiểu sâu 75%, Làm chủ 100%), nguy cơ quên bài Ebbinghaus và các chủ đề gây nghẽn của học viên thật (đã lọc Demo/QA) để ưu tiên cải thiện học liệu."
            testId="cohort-info-tip"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto min-w-0">
          <select
            aria-label="Chọn lĩnh vực phân tích nhóm học viên"
            value={selectedDomain}
            onChange={(e) => setSelectedDomain(e.target.value)}
            className="w-full sm:w-auto max-w-full min-w-0 rounded-lg bg-surface-bright px-3.5 py-1.5 text-xs font-medium text-on-surface border border-outline-variant focus:border-primary focus:outline-none cursor-pointer"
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

      {/* 4 Nature-Inspired SaaS KPI Cards */}
      {loading && !analytics ? (
        showSkeleton ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-[152px] rounded-[18px] bg-surface-bright border border-kpi-border animate-pulse"
            />
          ))}
        </div>
        ) : <div className="min-h-[320px]" aria-hidden="true" />
      ) : (
        analytics && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 items-stretch">
              <BackOfficeKpiCard
                variant="spotlight"
                label="Học viên đang hoạt động"
                value={<AnimatedCounter value={analytics.total_active_learners} />}
                helper="Học viên có tiến độ học thật"
                icon={Users}
              />

              <BackOfficeKpiCard
                tone="emerald"
                label="Đạt Hiểu sâu / Làm chủ"
                value={<AnimatedCounter value={totalDeepOrMastery} />}
                helper="Lượt đạt mức nắm vững >= 75%"
                icon={Layers}
              />

              <BackOfficeKpiCard
                tone={bottlenecksCount > 0 ? 'error' : 'water'}
                label="Chủ đề đang gây nghẽn"
                value={<AnimatedCounter value={bottlenecksCount} />}
                helper="Học viên chưa đạt >= 75% (30 ngày)"
                icon={ShieldAlert}
              />

              <BackOfficeKpiCard
                tone="earth"
                label="Lượt cần ôn Ebbinghaus"
                value={<AnimatedCounter value={analytics.total_needs_review_nodes} />}
                helper="Trí nhớ giảm dưới ngưỡng ổn định"
                icon={History}
              />
            </div>

            {/* Block 1: Visual Competency Heatmap / Risk Chart */}
            <div className="pl-surface-card p-6">
              <CohortCompetencyChart concepts={filteredConcepts} />
            </div>

            {/* Block 2: Consolidated Actionable Matrix (merges Bottleneck Detector + Failure Hotspots) */}
            <CohortConceptMatrixTable
              concepts={filteredConcepts}
              failureHotspots={analytics.failure_hotspots}
              totalDomainConcepts={analytics.concepts.length}
              conceptQuery={conceptQuery}
              onConceptQueryChange={setConceptQuery}
              onEditPlaybook={(slug) => jumpToConceptStudio(slug, 'expert_playbook', 'playbook')}
              onEditQuestions={(slug) => jumpToConceptStudio(slug, 'expert_questions', 'questions')}
            />
          </>
        )
      )}
    </section>
  )
}
