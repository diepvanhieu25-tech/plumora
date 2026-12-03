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
    <div className="space-y-5 text-on-surface" data-testid="admin-pilot-study-page">
      <div className="pb-4 border-b border-outline-variant flex flex-wrap items-end justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Users className="h-5 w-5 text-primary shrink-0" aria-hidden="true" />
          <div>
            <h1 className="text-xl font-bold text-on-surface tracking-tight">
              Nghiên cứu Thực nghiệm Người dùng Thật (Pilot Study)
            </h1>
            <p className="text-xs text-on-surface-variant mt-0.5">
              Tách biệt 100% tài khoản <strong>cohort_type = pilot</strong> khỏi tài khoản Demo/Seed để đưa vào chương Thực nghiệm đồ án.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void loadSummary()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-outline-variant bg-surface-bright px-3 py-1.5 text-xs font-semibold text-on-surface hover:bg-surface-container-low cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Làm mới
          </button>
          <button
            type="button"
            onClick={() => triggerDownload('csv')}
            data-testid="admin-pilot-export-csv-btn"
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-1.5 text-xs font-semibold text-on-primary hover:bg-primary-dim cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Xuất CSV
          </button>
          <button
            type="button"
            onClick={() => triggerDownload('json')}
            data-testid="admin-pilot-export-json-btn"
            className="inline-flex items-center gap-1.5 rounded-lg border border-primary/35 bg-primary-container px-3.5 py-1.5 text-xs font-semibold text-on-primary-container hover:opacity-90 cursor-pointer"
          >
            <FileJson className="h-3.5 w-3.5" aria-hidden="true" />
            Xuất JSON
          </button>
        </div>
      </div>

      {summary && (
        <>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <div className="rounded-xl border border-outline-variant bg-surface-bright p-4">
              <div className="text-xs text-outline">Người dùng Pilot thật</div>
              <div className="mt-1 text-2xl font-bold font-mono text-primary">
                {summary.pilot_users_count}
              </div>
              <div className="mt-1 text-[11px] text-outline">
                Đã loại trừ {summary.demo_users_excluded} tài khoản demo
              </div>
            </div>
            <div className="rounded-xl border border-outline-variant bg-surface-bright p-4">
              <div className="text-xs text-outline">Mastery trung bình Pilot</div>
              <div className="mt-1 text-2xl font-bold font-mono text-secondary">
                {(summary.avg_pilot_mastery * 100).toFixed(1)}%
              </div>
            </div>
            <div className="rounded-xl border border-outline-variant bg-surface-bright p-4">
              <div className="text-xs text-outline">Tổng lượt làm bài Pilot</div>
              <div className="mt-1 text-2xl font-bold font-mono text-on-surface">
                {summary.total_pilot_attempts}
              </div>
            </div>
            <div className="rounded-xl border border-outline-variant bg-surface-bright p-4">
              <div className="text-xs text-outline">Phản hồi ZPD 1 chạm</div>
              <div className="mt-1 text-sm font-semibold text-on-surface">
                Vừa sức: {summary.pilot_zpd_feedback.just_right} • Khó:{' '}
                {summary.pilot_zpd_feedback.too_hard} • Dễ: {summary.pilot_zpd_feedback.too_easy}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-outline-variant bg-surface-bright">
            <table className="w-full min-w-[700px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-outline-variant bg-surface-container-low text-outline">
                  <th className="px-4 py-3 font-medium">Thành viên Pilot</th>
                  <th className="px-3 py-3 font-medium">Mục tiêu SE</th>
                  <th className="px-3 py-3 font-medium">Tiến độ Chủ đề</th>
                  <th className="px-3 py-3 font-medium">Avg Mastery</th>
                  <th className="px-3 py-3 font-medium">Gợi ý RL</th>
                  <th className="px-4 py-3 font-medium">ZPD (Vừa / Khó / Dễ)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/60">
                {summary.case_studies.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-outline">
                      Chưa có tài khoản nào được gắn nhãn <code>cohort_type = pilot</code>. Hãy vào
                      mục <strong>Tài khoản &amp; RBAC</strong> để gắn nhãn nhóm người thật.
                    </td>
                  </tr>
                ) : (
                  summary.case_studies.map((c) => (
                    <tr key={c.id} className="hover:bg-background">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-on-surface">{c.display_name}</div>
                        <div className="font-mono text-[11px] text-outline">@{c.username}</div>
                      </td>
                      <td className="px-3 py-3 text-on-surface-variant">
                        {c.goal_blueprints.length > 0 ? c.goal_blueprints.join(', ') : 'Chưa chọn'}
                      </td>
                      <td className="px-3 py-3 text-on-surface-variant">
                        {c.concepts_mastered} / {c.concepts_touched} chủ đề
                      </td>
                      <td className="px-3 py-3 font-semibold font-mono text-primary">
                        {(c.avg_mastery * 100).toFixed(1)}%
                      </td>
                      <td className="px-3 py-3 font-mono text-on-surface-variant">{c.rl_decisions_count}</td>
                      <td className="px-4 py-3 font-mono text-on-surface-variant">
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
        <div className="rounded-xl border border-outline-variant bg-surface-bright p-6 text-center text-sm text-outline">
          Đang tổng hợp số liệu Pilot Study...
        </div>
      )}
    </div>
  )
}
