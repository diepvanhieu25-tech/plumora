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
import { buildHeaders } from '../../api/httpClient'
import { useAutoRefresh } from '../../hooks/useAutoRefresh'
import { getCached, setCached } from '../../utils/backofficeCache'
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
  const [summary, setSummary] = useState<AdminPilotSummaryResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [sortKey, setSortKey] = useState<PilotSortKey>('mastery')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc')

  const loadSummary = useCallback(
    async (silent = false) => {
      const cached = !silent ? getCached<AdminPilotSummaryResponse>('admin-pilot') : null
      if (cached) {
        setSummary(cached)
        setLoading(false)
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
      onNotify(`Đã tải xuống dữ liệu Pilot Study (${format.toUpperCase()}).`, 'success')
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
        <div className="text-xs font-medium text-outline">
          Hồ sơ học viên thực nghiệm (`cohort = pilot`)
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
          {/* MSU Green Spotlight KPI + 3 Harmonic Brand KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="pl-bo-spotlight p-5 space-y-2.5">
              <div className="flex items-center justify-between text-xs text-on-brand-muted">
                <span className="font-medium">Người dùng Pilot thật</span>
                <span className="w-8 h-8 rounded-lg bg-brand-soft border border-brand-border text-accent flex items-center justify-center shrink-0">
                  <Users className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                </span>
              </div>
              <div className="text-2xl font-semibold font-mono text-on-brand tabular-nums">
                {summary.pilot_users_count}
              </div>
            </div>

            <div className="pl-surface-card p-5 space-y-2.5">
              <div className="flex items-center justify-between text-xs text-on-surface-variant">
                <span className="font-medium">Mastery trung bình Pilot</span>
                <span className="w-8 h-8 rounded-lg bg-surface-container-low text-brand flex items-center justify-center shrink-0">
                  <Award className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                </span>
              </div>
              <div className="text-2xl font-semibold font-mono text-brand tabular-nums">
                {(summary.avg_pilot_mastery * 100).toFixed(1)}%
              </div>
            </div>

            <div className="pl-surface-card p-5 space-y-2.5">
              <div className="flex items-center justify-between text-xs text-on-surface-variant">
                <span className="font-medium">Tổng lượt làm bài Pilot</span>
                <span className="w-8 h-8 rounded-lg bg-primary-container text-primary flex items-center justify-center shrink-0">
                  <ClipboardCheck className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                </span>
              </div>
              <div className="text-2xl font-semibold font-mono text-primary tabular-nums">
                {summary.total_pilot_attempts}
              </div>
            </div>

            <div className="pl-surface-card p-5 space-y-2.5">
              <div className="flex items-center justify-between text-xs text-on-surface-variant">
                <span className="font-medium">Tổng gợi ý AI (Pilot)</span>
                <span className="w-8 h-8 rounded-lg bg-ai-sunlit-bg text-ai-sunlit-text border border-ai-sunlit-border/50 flex items-center justify-center shrink-0">
                  <Compass className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                </span>
              </div>
              <div className="text-2xl font-semibold font-mono text-on-surface tabular-nums">
                {summary.total_pilot_rl_decisions}
              </div>
            </div>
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
                            {c.goal_blueprints.length > 0 ? (
                              <div className="flex flex-wrap gap-1">
                                {c.goal_blueprints.map((g) => (
                                  <span
                                    key={g}
                                    className="px-2.5 py-0.5 rounded-full bg-secondary-container text-secondary font-mono text-[10px] font-semibold"
                                  >
                                    {g}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span className="text-outline">Chưa chọn</span>
                            )}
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
        <div className="pl-surface-card p-6 text-center text-sm text-outline">
          Đang tổng hợp số liệu Pilot Study...
        </div>
      )}
    </div>
  )
}
