import { useCallback, useEffect, useState } from 'react'
import { Download, FileJson, RefreshCw, Users } from 'lucide-react'
import { apiAdminGetPilotSummary } from '../../api/adminApi'
import type { AdminPilotSummaryResponse } from '../../types/admin'

interface AdminPilotStudyPageProps {
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void
}

export function AdminPilotStudyPage({ onNotify }: AdminPilotStudyPageProps) {
  const [summary, setSummary] = useState<AdminPilotSummaryResponse | null>(null)
  const [loading, setLoading] = useState(true)

  const loadSummary = useCallback(async () => {
    setLoading(true)
    try {
      const data = await apiAdminGetPilotSummary()
      setSummary(data)
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể tải báo cáo Pilot Study', 'error')
    } finally {
      setLoading(false)
    }
  }, [onNotify])

  useEffect(() => {
    void loadSummary()
  }, [loadSummary])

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

  return (
    <div className="space-y-5" data-testid="admin-pilot-study-page">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white p-5">
        <div className="flex items-center gap-2.5">
          <Users className="h-5 w-5 text-teal-700" />
          <div>
            <h1 className="text-lg font-bold text-stone-900">
              Nghiên cứu Thực nghiệm Người dùng Thật (Pilot Study — SCR-22)
            </h1>
            <p className="text-xs text-stone-500">
              Tách biệt 100% tài khoản <strong>cohort_type = pilot</strong> khỏi tài khoản Demo/Seed để đưa vào chương Thực nghiệm đồ án.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void loadSummary()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Làm mới
          </button>
          <button
            type="button"
            onClick={() => triggerDownload('csv')}
            data-testid="admin-pilot-export-csv-btn"
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
          >
            <Download className="h-3.5 w-3.5" />
            Xuất CSV
          </button>
          <button
            type="button"
            onClick={() => triggerDownload('json')}
            data-testid="admin-pilot-export-json-btn"
            className="inline-flex items-center gap-1.5 rounded-lg border border-teal-700 bg-teal-50 px-3.5 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100"
          >
            <FileJson className="h-3.5 w-3.5" />
            Xuất JSON
          </button>
        </div>
      </div>

      {summary && (
        <>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <div className="rounded-xl border border-stone-200 bg-white p-4">
              <div className="text-xs text-stone-500">Người dùng Pilot thật</div>
              <div className="mt-1 text-2xl font-bold text-emerald-700">
                {summary.pilot_users_count}
              </div>
              <div className="mt-1 text-[11px] text-stone-400">
                Đã loại trừ {summary.demo_users_excluded} tài khoản demo
              </div>
            </div>
            <div className="rounded-xl border border-stone-200 bg-white p-4">
              <div className="text-xs text-stone-500">Mastery trung bình Pilot</div>
              <div className="mt-1 text-2xl font-bold text-teal-700">
                {(summary.avg_pilot_mastery * 100).toFixed(1)}%
              </div>
            </div>
            <div className="rounded-xl border border-stone-200 bg-white p-4">
              <div className="text-xs text-stone-500">Tổng lượt làm bài Pilot</div>
              <div className="mt-1 text-2xl font-bold text-stone-900">
                {summary.total_pilot_attempts}
              </div>
            </div>
            <div className="rounded-xl border border-stone-200 bg-white p-4">
              <div className="text-xs text-stone-500">Phản hồi ZPD 1 chạm</div>
              <div className="mt-1 text-sm font-semibold text-stone-900">
                Vừa sức: {summary.pilot_zpd_feedback.just_right} • Khó:{' '}
                {summary.pilot_zpd_feedback.too_hard} • Dễ: {summary.pilot_zpd_feedback.too_easy}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white shadow-xs">
            <table className="w-full min-w-[700px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-stone-200 bg-stone-50 text-stone-500">
                  <th className="px-4 py-3 font-medium">Thành viên Pilot</th>
                  <th className="px-3 py-3 font-medium">Mục tiêu SE</th>
                  <th className="px-3 py-3 font-medium">Tiến độ Chủ đề</th>
                  <th className="px-3 py-3 font-medium">Avg Mastery</th>
                  <th className="px-3 py-3 font-medium">Gợi ý RL</th>
                  <th className="px-4 py-3 font-medium">ZPD (Vừa / Khó / Dễ)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {summary.case_studies.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-stone-500">
                      Chưa có tài khoản nào được gắn nhãn <code>cohort_type = pilot</code>. Hãy vào
                      mục <strong>Tài khoản & RBAC</strong> để gắn nhãn nhóm người thật.
                    </td>
                  </tr>
                ) : (
                  summary.case_studies.map((c) => (
                    <tr key={c.id} className="hover:bg-stone-50/70">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-stone-900">{c.display_name}</div>
                        <div className="font-mono text-[11px] text-stone-500">@{c.username}</div>
                      </td>
                      <td className="px-3 py-3 text-stone-700">
                        {c.goal_blueprints.length > 0 ? c.goal_blueprints.join(', ') : 'Chưa chọn'}
                      </td>
                      <td className="px-3 py-3 text-stone-700">
                        {c.concepts_mastered} / {c.concepts_touched} chủ đề
                      </td>
                      <td className="px-3 py-3 font-semibold text-emerald-700">
                        {(c.avg_mastery * 100).toFixed(1)}%
                      </td>
                      <td className="px-3 py-3 text-stone-700">{c.rl_decisions_count}</td>
                      <td className="px-4 py-3 text-stone-700">
                        {c.zpd_feedback.just_right} / {c.zpd_feedback.too_hard} /{' '}
                        {c.zpd_feedback.too_easy}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {loading && !summary && (
        <div className="rounded-xl border border-stone-200 bg-white p-6 text-center text-sm text-stone-500">
          Đang tổng hợp số liệu Pilot Study...
        </div>
      )}
    </div>
  )
}
