import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Activity,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Award,
  ClipboardCheck,
  Compass,
  Download,
  FileJson,
  FlaskConical,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react'
import { apiAdminGetPilotSummary } from '../../api/adminApi'
import { useAutoRefresh } from '../../hooks/useAutoRefresh'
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
      if (!silent) setLoading(true)
      try {
        const data = await apiAdminGetPilotSummary()
        setSummary(data)
      } catch (err) {
        if (!silent) {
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
      const res = await fetch(`/api/v2/admin/pilot/export?format=${format}`, {
        credentials: 'include',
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
      ? <ArrowUp className="w-3 h-3 text-[#143C29]" aria-hidden="true" />
      : <ArrowDown className="w-3 h-3 text-[#143C29]" aria-hidden="true" />
  }

  const zpdCounts = summary?.pilot_zpd_feedback ?? { just_right: 0, too_hard: 0, too_easy: 0 }
  const totalZpd = zpdCounts.just_right + zpdCounts.too_hard + zpdCounts.too_easy
  const zpdDenom = Math.max(1, totalZpd)
  const tooEasyPct = totalZpd > 0 ? Math.round((zpdCounts.too_easy / zpdDenom) * 1000) / 10 : 0
  const justRightPct = totalZpd > 0 ? Math.round((zpdCounts.just_right / zpdDenom) * 1000) / 10 : 0
  const tooHardPct = totalZpd > 0 ? Math.round((zpdCounts.too_hard / zpdDenom) * 1000) / 10 : 0

  const zpdZones = [
    {
      key: 'too_easy',
      label: 'Quá dễ',
      hint: 'Dưới ngưỡng thử thách',
      count: zpdCounts.too_easy,
      pct: tooEasyPct,
      color: '#2FB5E8',
      cardClass: 'bg-[#F0F9FF] text-[#0369A1]',
    },
    {
      key: 'just_right',
      label: 'Vừa sức (ZPD)',
      hint: 'Vùng phát triển tối ưu',
      count: zpdCounts.just_right,
      pct: justRightPct,
      color: '#28B857',
      cardClass: 'bg-[#EBF9F0] text-[#15803D] ring-1 ring-[#A7E5BC]',
    },
    {
      key: 'too_hard',
      label: 'Quá khó',
      hint: 'Vượt mức hiện tại',
      count: zpdCounts.too_hard,
      pct: tooHardPct,
      color: '#E11D48',
      cardClass: 'bg-[#FFF1F2] text-[#BE123C]',
    },
  ]

  return (
    <div className="space-y-5 text-on-surface" data-testid="admin-pilot-study-page">
      {/* Deep Emerald-Pine Header Banner */}
      <div className="rounded-[24px] bg-[#143C29] text-[#F1FAF5] px-6 py-5 shadow-[0_14px_30px_-16px_rgba(14,47,35,0.42)] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-xl font-bold text-white tracking-tight flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-full bg-[#30BE5B]/20 text-[#4FD165] flex items-center justify-center shrink-0">
              <FlaskConical className="w-4 h-4" aria-hidden="true" />
            </span>
            <span>Thực nghiệm Người dùng Thật (Pilot Study)</span>
          </h1>
          <p className="text-xs text-[#BCE3CB]">
            Tách biệt nhóm 5–10 học viên thực nghiệm (<code>pilot</code>) khỏi tài khoản mẫu để thu thập bằng chứng cho báo cáo đồ án.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('admin_users')}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/12 hover:bg-white/20 px-4 py-1.5 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              <UserPlus className="h-3.5 w-3.5 text-[#4FD165]" aria-hidden="true" />
              Gắn nhãn thành viên Pilot
            </button>
          )}
          <button
            type="button"
            onClick={() => void triggerDownload('csv')}
            data-testid="admin-pilot-export-csv-btn"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#30BE5B] hover:bg-[#25A64C] px-4 py-1.5 text-xs font-bold text-[#082414] transition-colors cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Xuất CSV
          </button>
          <button
            type="button"
            onClick={() => void triggerDownload('json')}
            data-testid="admin-pilot-export-json-btn"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#158AE2] hover:bg-[#0E6CB5] px-4 py-1.5 text-xs font-bold text-white transition-colors cursor-pointer"
          >
            <FileJson className="h-3.5 w-3.5" aria-hidden="true" />
            Xuất JSON
          </button>
        </div>
      </div>

      {summary && (
        <>
          {/* 4 Summary KPI Tiles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="pl-surface-card p-5 space-y-2">
              <div className="flex items-center justify-between text-xs text-on-surface-variant">
                <span className="font-semibold">Người dùng Pilot thật</span>
                <span className="w-9 h-9 rounded-full bg-[#E4F7EB] text-[#28B857] flex items-center justify-center shrink-0">
                  <Users className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                </span>
              </div>
              <div className="text-2xl font-bold font-mono text-[#28B857] tabular-nums">
                {summary.pilot_users_count}
              </div>
              <p className="text-[11px] text-outline">
                Đã loại trừ {summary.demo_users_excluded} tài khoản demo
              </p>
            </div>

            <div className="pl-surface-card p-5 space-y-2">
              <div className="flex items-center justify-between text-xs text-on-surface-variant">
                <span className="font-semibold">Mastery trung bình Pilot</span>
                <span className="w-9 h-9 rounded-full bg-[#E3F2FD] text-[#158AE2] flex items-center justify-center shrink-0">
                  <Award className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                </span>
              </div>
              <div className="text-2xl font-bold font-mono text-[#158AE2] tabular-nums">
                {(summary.avg_pilot_mastery * 100).toFixed(1)}%
              </div>
              <p className="text-[11px] text-outline">Mức độ nắm vững bình quân</p>
            </div>

            <div className="pl-surface-card p-5 space-y-2">
              <div className="flex items-center justify-between text-xs text-on-surface-variant">
                <span className="font-semibold">Tổng lượt làm bài Pilot</span>
                <span className="w-9 h-9 rounded-full bg-[#EBF9F0] text-[#15803D] flex items-center justify-center shrink-0">
                  <ClipboardCheck className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                </span>
              </div>
              <div className="text-2xl font-bold font-mono text-on-surface tabular-nums">
                {summary.total_pilot_attempts}
              </div>
              <p className="text-[11px] text-outline">Phiên đánh giá 5 tầng &amp; Code Lab</p>
            </div>

            <div className="pl-surface-card p-5 space-y-2">
              <div className="flex items-center justify-between text-xs text-on-surface-variant">
                <span className="font-semibold">Tổng gợi ý AI (Pilot)</span>
                <span className="w-9 h-9 rounded-full bg-[#E0F2FE] text-[#0284C7] flex items-center justify-center shrink-0">
                  <Compass className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                </span>
              </div>
              <div className="text-2xl font-bold font-mono text-[#0284C7] tabular-nums">
                {summary.total_pilot_rl_decisions}
              </div>
              <p className="text-[11px] text-outline">Quyết định điều hướng GNN-PPO</p>
            </div>
          </div>

          {/* 2-Column ZPD Tri-Zone Balance Spectrum + 3-Goal Strip */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <div className="lg:col-span-7 pl-surface-card p-6 flex flex-col justify-between gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-[#158AE2]" aria-hidden="true" />
                  <div>
                    <h2 className="text-sm font-bold text-on-surface">
                      Cân bằng Độ vừa sức (ZPD Tri-Zone Spectrum)
                    </h2>
                    <p className="text-[11px] text-outline">
                      Tỷ lệ phân bố cảm nhận của học viên trên {totalZpd} phản hồi 1 chạm
                    </p>
                  </div>
                </div>
                <span className="px-3 py-1 rounded-full bg-[#EBF9F0] font-mono text-xs font-bold text-[#15803D] tabular-nums">
                  {totalZpd > 0 ? `${Math.round(justRightPct)}% Vừa sức` : 'Chưa có phản hồi'}
                </span>
              </div>

              {/* Tri-Zone Diverging Balance Bar */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px] font-semibold text-outline">
                  <span>Quá dễ ({tooEasyPct}%)</span>
                  <span className="text-[#15803D]">Vùng tối ưu ZPD ({justRightPct}%)</span>
                  <span>Quá khó ({tooHardPct}%)</span>
                </div>
                <div className="h-4 w-full rounded-full bg-[#E8F1EC] p-0.5 flex gap-0.5 overflow-hidden">
                  {totalZpd === 0 ? (
                    <div className="w-full h-full rounded-full bg-[#D9E6DF]" />
                  ) : (
                    <>
                      {zpdCounts.too_easy > 0 && (
                        <div
                          className="h-full rounded-l-full"
                          style={{ width: `${tooEasyPct}%`, background: 'linear-gradient(90deg, #7DD3FC, #0284C7)' }}
                        />
                      )}
                      {zpdCounts.just_right > 0 && (
                        <div
                          className={`h-full ${zpdCounts.too_easy === 0 ? 'rounded-l-full' : ''} ${zpdCounts.too_hard === 0 ? 'rounded-r-full' : ''}`}
                          style={{ width: `${justRightPct}%`, background: 'linear-gradient(90deg, #4FD165, #1FA356)' }}
                        />
                      )}
                      {zpdCounts.too_hard > 0 && (
                        <div
                          className="h-full rounded-r-full"
                          style={{ width: `${tooHardPct}%`, background: 'linear-gradient(90deg, #FB7185, #E11D48)' }}
                        />
                      )}
                    </>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                {zpdZones.map((zone) => (
                  <div key={zone.key} className={`rounded-2xl p-3 space-y-1.5 ${zone.cardClass}`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold truncate">{zone.label}</span>
                      <span className="font-mono font-bold tabular-nums">{zone.count}</span>
                    </div>
                    <div className="text-[10px] opacity-80">{zone.hint}</div>
                    <div className="h-1.5 w-full rounded-full bg-white/75 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${zone.pct}%`, backgroundColor: zone.color }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 pl-surface-card p-6 space-y-2.5 text-xs">
              <div className="rounded-2xl bg-[#F4F8F6] p-3.5 flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#28B857] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <strong className="text-on-surface block">1. Đo tiến bộ thực tế</strong>
                  <span className="text-outline">Theo dõi mức thông thạo (Mastery) và số chủ đề hoàn thành trên người học thật.</span>
                </div>
              </div>
              <div className="rounded-2xl bg-[#F4F8F6] p-3.5 flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#158AE2] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <strong className="text-on-surface block">2. Đánh giá độ vừa sức (ZPD)</strong>
                  <span className="text-outline">Thống kê tỷ lệ phản hồi Vừa sức / Quá khó / Quá dễ đối với gợi ý của AI.</span>
                </div>
              </div>
              <div className="rounded-2xl bg-[#F4F8F6] p-3.5 flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#C25E08] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <strong className="text-on-surface block">3. Xuất số liệu sạch cho luận văn</strong>
                  <span className="text-outline">Loại trừ 100% tài khoản Demo khi xuất bảng tổng hợp CSV/JSON.</span>
                </div>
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
                <span className="px-2.5 py-0.5 rounded-full bg-[#E4F7EB] font-mono text-[11px] font-semibold text-[#15803D]">
                  {sortedCases.length} thành viên
                </span>
              </div>
              <span className="text-[11px] text-outline">Nhấp tiêu đề cột để sắp xếp theo tiến độ hoặc Mastery</span>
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
                              <span className="w-9 h-9 rounded-full bg-[#E4F7EB] text-[#15803D] flex items-center justify-center font-mono text-xs font-bold shrink-0">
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
                                    className="px-2.5 py-0.5 rounded-full bg-[#E3F2FD] text-[#0D62AB] font-mono text-[10px] font-semibold"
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
                            {c.concepts_mastered} / {c.concepts_touched} chủ đề
                          </td>
                          <td>
                            <div className="flex items-center gap-2.5">
                              <div className="w-20 h-2 rounded-full bg-[#E8F1EC] overflow-hidden shrink-0">
                                <div
                                  className="h-full rounded-full"
                                  style={{
                                    width: `${Math.max(0, Math.min(100, masteryPct))}%`,
                                    background: 'linear-gradient(90deg, #158AE2 0%, #28B857 100%)',
                                  }}
                                />
                              </div>
                              <span className="font-mono font-bold text-[#15803D]">
                                {masteryPct.toFixed(1)}%
                              </span>
                            </div>
                          </td>
                          <td className="text-center font-mono font-semibold text-[#158AE2]">
                            {c.rl_decisions_count}
                          </td>
                          <td className="text-right">
                            <div className="inline-flex items-center justify-end gap-1 font-mono text-[11px]">
                              <span className="px-2 py-0.5 rounded-full bg-[#EBF9F0] text-[#15803D] font-semibold">
                                Vừa: {c.zpd_feedback.just_right}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-[#FFF1F2] text-[#BE123C] font-semibold">
                                Khó: {c.zpd_feedback.too_hard}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-[#E0F2FE] text-[#0284C7] font-semibold">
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
