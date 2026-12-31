import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Award,
  ClipboardCheck,
  Compass,
  Download,
  FileJson,
  UserPlus,
  Users,
} from 'lucide-react'
import { apiAdminGetPilotSummary } from '../../api/adminApi'
import { BackOfficeKpiCard } from '../../components/ui/BackOfficeKpiCard'
import { InfoTooltip } from '../../components/ui/InfoTooltip'
import { buildHeaders } from '../../api/httpClient'
import { useAutoRefresh } from '../../hooks/useAutoRefresh'
import { useDelayedFlag } from '../../hooks/useDelayedFlag'
import { getCached, isCacheFresh, setCached } from '../../utils/backofficeCache'
import type { AdminPilotSummaryResponse } from '../../types/admin'
import type { BackOfficeView } from '../../types/expert'

interface AdminPilotStudyPageProps {
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void
  onNavigate?: (view: BackOfficeView) => void
}

type PilotSortKey = 'name' | 'progress' | 'mastery' | 'decisions'

function getInitials(name: string, username: string): string {
  const src = (name || username || '?').trim()
  const parts = src.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
  }
  return src.slice(0, 2).toUpperCase()
}

export function AdminPilotStudyPage({ onNotify, onNavigate }: AdminPilotStudyPageProps) {
  const [summary, setSummary] = useState<AdminPilotSummaryResponse | null>(() =>
    getCached<AdminPilotSummaryResponse>('admin-pilot'),
  )
  const [loading, setLoading] = useState(
    () => !getCached<AdminPilotSummaryResponse>('admin-pilot'),
  )
  const [sortKey, setSortKey] = useState<PilotSortKey>('mastery')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc')
  const showSkeleton = useDelayedFlag(loading && !summary)

  const loadSummary = useCallback(
    async (silent = false) => {
      const cached = !silent ? getCached<AdminPilotSummaryResponse>('admin-pilot') : null
      if (cached) {
        setSummary(cached)
        setLoading(false)
        if (isCacheFresh('admin-pilot', 15_000)) return
      } else if (!silent) {
        setLoading(true)
      }
      try {
        const data = await apiAdminGetPilotSummary()
        setCached('admin-pilot', data)
        setSummary(data)
      } catch (err) {
        if (!silent && !cached) {
          onNotify(err instanceof Error ? err.message : 'Không thể tải báo cáo Pilot Study', 'error')
        }
      } finally {
        if (!silent) setLoading(false)
      }
    },
    [onNotify],
  )

  useEffect(() => {
    void loadSummary(false)
  }, [loadSummary])

  useAutoRefresh(() => {
    void loadSummary(true)
  }, { intervalMs: 45_000 })

  const triggerDownload = async (format: 'csv' | 'json') => {
    try {
      const hdrs: Record<string, string> = {}
      const built = buildHeaders() as Record<string, string>
      if (built.Authorization) hdrs.Authorization = built.Authorization
      const res = await fetch(`/api/v2/admin/pilot/export?format=${format}`, {
        credentials: 'include',
        headers: hdrs,
      })
      if (!res.ok) {
        onNotify(`Không thể xuất dữ liệu Pilot (${res.status}).`, 'error')
        return
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `plumora_pilot_study.${format}`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch {
      onNotify('Lỗi mạng khi xuất dữ liệu Pilot Study.', 'error')
    }
  }

  const sortedCases = useMemo(() => {
    const cases = [...(summary?.case_studies ?? [])]
    const mul = sortDir === 'asc' ? 1 : -1
    cases.sort((a, b) => {
      if (sortKey === 'name') {
        return (a.display_name || a.username).localeCompare(b.display_name || b.username, 'vi') * mul
      }
      if (sortKey === 'progress') return (a.concepts_mastered - b.concepts_mastered) * mul
      if (sortKey === 'decisions') return (a.rl_decisions_count - b.rl_decisions_count) * mul
      return (a.avg_mastery - b.avg_mastery) * mul
    })
    return cases
  }, [summary, sortKey, sortDir])

  const toggleSort = (key: PilotSortKey) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    else {
      setSortKey(key)
      setSortDir(key === 'name' ? 'asc' : 'desc')
    }
  }

  const renderSortIcon = (key: PilotSortKey) => {
    if (sortKey !== key) return <ArrowUpDown className="w-3 h-3 opacity-45" aria-hidden="true" />
    return sortDir === 'asc'
      ? <ArrowUp className="w-3 h-3 text-on-surface" aria-hidden="true" />
      : <ArrowDown className="w-3 h-3 text-on-surface" aria-hidden="true" />
  }

  return (
    <div className="space-y-5 text-on-surface" data-testid="admin-pilot-study-page">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 text-xs font-medium text-on-surface-variant">
          <span>Hồ sơ học viên thực nghiệm (Pilot)</span>
          <InfoTooltip
            mode="click"
            icon="info"
            label="Giải thích phạm vi dữ liệu Pilot"
            title="Phạm vi mẫu thực nghiệm"
            text="Chỉ tổng hợp và xuất CSV/JSON từ tài khoản gắn nhãn cohort = pilot. Toàn bộ tài khoản Demo, QA nội bộ và Standard đều bị loại khỏi chỉ số Pilot."
            testId="pilot-info-tip"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('admin_users')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-outline-variant bg-surface-bright hover:bg-surface-container-low px-3.5 py-1.5 text-xs font-semibold text-on-surface transition-colors cursor-pointer"
            >
              <UserPlus className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              Gắn nhãn thành viên Pilot
            </button>
          )}
          <button
            type="button"
            onClick={() => void triggerDownload('csv')}
            data-testid="admin-pilot-export-csv-btn"
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand hover:bg-brand-soft px-3.5 py-1.5 text-xs font-semibold text-on-brand transition-colors cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Xuất CSV
          </button>
          <button
            type="button"
            onClick={() => void triggerDownload('json')}
            data-testid="admin-pilot-export-json-btn"
            className="inline-flex items-center gap-1.5 rounded-lg border border-outline-variant bg-surface-bright hover:bg-surface-container-low px-3.5 py-1.5 text-xs font-semibold text-on-surface transition-colors cursor-pointer"
          >
            <FileJson className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            Xuất JSON
          </button>
        </div>
      </div>

      {summary && (
        <>
          {/* 4 Nature-Inspired SaaS KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 items-stretch">
            <BackOfficeKpiCard
              variant="spotlight"
              label="Người dùng Pilot thật"
              value={summary.pilot_users_count}
              helper="Tài khoản gắn nhãn thực nghiệm"
              icon={Users}
            />

            <BackOfficeKpiCard
              tone="emerald"
              label="Mastery trung bình Pilot"
              value={`${(summary.avg_pilot_mastery * 100).toFixed(1)}%`}
              helper="Điểm nắm vững TB toàn nhóm Pilot"
              icon={Award}
            />

            <BackOfficeKpiCard
              tone="water"
              label="Tổng lượt làm bài Pilot"
              value={summary.total_pilot_attempts}
              helper="Bao gồm 5 tầng & Engineering Lab"
              icon={ClipboardCheck}
            />

            <BackOfficeKpiCard
              tone="earth"
              label="Tổng gợi ý AI (Pilot)"
              value={summary.total_pilot_rl_decisions}
              helper="Lượt gợi ý GNN-PPO đã ghi nhận"
              icon={Compass}
            />
          </div>

          {/* Floating Row-Card Pilot Case Studies Table */}
          <div className="pl-surface-card p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-on-surface">
                  Hồ sơ Học viên Thực nghiệm
                </h2>
                <span className="px-2.5 py-0.5 rounded-full bg-primary-container font-mono text-[11px] font-semibold text-primary">
                  {sortedCases.length} thành viên
                </span>
                <span
                  data-testid="pilot-cohort-exclusion-badge"
                  className="px-2.5 py-0.5 rounded-full bg-surface-container-low font-mono text-[11px] text-on-surface-variant"
                >
                  Đã loại trừ {summary.demo_users_excluded} Demo · {summary.qa_internal_users_excluded ?? 0} QA nội bộ · {summary.standard_users_count} Standard khỏi KPI &amp; CSV Pilot
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="pl-data-table min-w-[760px] text-left text-xs tabular-nums">
                <thead>
                  <tr>
                    <th>
                      <button type="button" onClick={() => toggleSort('name')} className="inline-flex items-center gap-1 hover:text-on-surface cursor-pointer">
                        <span>Thành viên Pilot</span>
                        {renderSortIcon('name')}
                      </button>
                    </th>
                    <th>Mục tiêu SE</th>
                    <th>
                      <button type="button" onClick={() => toggleSort('progress')} className="inline-flex items-center gap-1 hover:text-on-surface cursor-pointer">
                        <span>Tiến độ Chủ đề</span>
                        {renderSortIcon('progress')}
                      </button>
                    </th>
                    <th>
                      <button type="button" onClick={() => toggleSort('mastery')} className="inline-flex items-center gap-1 hover:text-on-surface cursor-pointer">
                        <span>Avg Mastery</span>
                        {renderSortIcon('mastery')}
                      </button>
                    </th>
                    <th className="text-center">
                      <button type="button" onClick={() => toggleSort('decisions')} className="inline-flex items-center gap-1 hover:text-on-surface cursor-pointer">
                        <span>Gợi ý AI</span>
                        {renderSortIcon('decisions')}
                      </button>
                    </th>
                    <th className="text-right">ZPD (Vừa / Khó / Dễ)</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedCases.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center text-outline">
                        Chưa có tài khoản nào được gắn nhãn <code>cohort_type = pilot</code>. Hãy bấm{' '}
                        <strong>Gắn nhãn thành viên Pilot</strong> ở góc trên phải để chọn người tham gia thực nghiệm.
                      </td>
                    </tr>
                  ) : (
                    sortedCases.map((c) => {
                      const masteryPct = Math.round(c.avg_mastery * 1000) / 10
                      return (
                        <tr key={c.id} className={masteryPct >= 80 ? 'pl-data-row-highlight' : ''}>
                          <td>
                            <div className="flex items-center gap-3">
                              <span className="w-9 h-9 rounded-full bg-primary-container text-primary flex items-center justify-center font-mono text-xs font-bold shrink-0">
                                {getInitials(c.display_name, c.username)}
                              </span>
                              <div className="min-w-0">
                                <div className="font-semibold text-on-surface truncate">{c.display_name}</div>
                                <div className="font-mono text-[11px] text-outline truncate">@{c.username}</div>
                              </div>
                            </div>
                          </td>
                          <td>
                            {(() => {
                              const activeGoal = c.active_goal_blueprint ?? null
                              const pausedGoals = c.goal_blueprints.filter((g) => g !== activeGoal)
                              if (!activeGoal && pausedGoals.length === 0) {
                                return <span className="text-outline">Chưa chọn</span>
                              }
                              return (
                                <div className="space-y-1">
                                  {activeGoal && (
                                    <span
                                      data-testid="pilot-active-goal-badge"
                                      className="inline-flex px-2.5 py-0.5 rounded-full bg-primary-container text-primary font-mono text-[10px] font-semibold"
                                    >
                                      Đang học: {activeGoal}
                                    </span>
                                  )}
                                  {pausedGoals.length > 0 && (
                                    <div className="font-mono text-[10px] text-outline leading-snug">
                                      Trước đó: {pausedGoals.join(', ')}
                                    </div>
                                  )}
                                </div>
                              )
                            })()}
                          </td>
                          <td className="font-mono text-on-surface-variant">
                            <div>
                              {c.concepts_mastered} / {c.concepts_touched} nắm vững (100%)
                            </div>
                            {typeof c.concepts_proficient === 'number' && (
                              <div className="text-[11px] text-outline">
                                {c.concepts_proficient} đạt &ge; 75%
                              </div>
                            )}
                          </td>
                          <td>
                            <div className="flex items-center gap-2.5">
                              <div className="w-20 h-2 rounded-full bg-surface-container overflow-hidden shrink-0">
                                <div
                                  className="h-full rounded-full bg-primary"
                                  style={{
                                    width: `${Math.max(0, Math.min(100, masteryPct))}%`,
                                  }}
                                />
                              </div>
                              <span className="font-mono font-bold text-primary">
                                {masteryPct.toFixed(1)}%
                              </span>
                            </div>
                          </td>
                          <td className="text-center font-mono font-semibold text-secondary">
                            {c.rl_decisions_count}
                          </td>
                          <td className="text-right">
                            <div className="inline-flex items-center justify-end gap-1 font-mono text-[11px] whitespace-nowrap">
                              <span className="px-2 py-0.5 rounded-full bg-primary-container text-primary font-semibold whitespace-nowrap">
                                Vừa: {c.zpd_feedback.just_right}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-error-container text-error font-semibold whitespace-nowrap">
                                Khó: {c.zpd_feedback.too_hard}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-secondary-container text-secondary font-semibold whitespace-nowrap">
                                Dễ: {c.zpd_feedback.too_easy}
                              </span>
                            </div>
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

      {loading && !summary && (
        showSkeleton ? (
        <div
          data-testid="pilot-study-skeleton"
          role="status"
          aria-busy="true"
          className="space-y-5 animate-pulse motion-reduce:animate-none"
        >
          <span className="sr-only">Đang tổng hợp số liệu Pilot Study...</span>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-[154px] rounded-[18px] bg-surface-container border border-outline-variant" />
            ))}
          </div>
          <div className="h-72 rounded-2xl bg-surface-container border border-outline-variant" />
        </div>
        ) : <div className="min-h-[320px]" aria-hidden="true" />
      )}
    </div>
  )
}
