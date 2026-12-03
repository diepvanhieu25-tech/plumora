import { useEffect, useState } from 'react'
import { AlertCircle, CheckCircle2, Compass, X } from 'lucide-react'
import { apiPutLearningPath } from '../../api'
import type { SeGoalBlueprint, UserLearningPathResponse } from '../../types'

interface GoalChangeModalProps {
  open: boolean
  blueprints: SeGoalBlueprint[]
  currentDomainSlug?: string | null
  currentBlueprintSlug?: string | null
  currentWeeklyMinutes?: number
  onClose: () => void
  onSaved: (path: UserLearningPathResponse) => void
}

const WEEKLY_MINUTE_OPTIONS = [120, 180, 300, 420]

export function GoalChangeModal({
  open,
  blueprints,
  currentDomainSlug,
  currentBlueprintSlug,
  currentWeeklyMinutes = 180,
  onClose,
  onSaved,
}: GoalChangeModalProps) {
  const [selectedSlug, setSelectedSlug] = useState<string>(
    currentBlueprintSlug ?? blueprints[0]?.slug ?? '',
  )
  const [weeklyMinutes, setWeeklyMinutes] = useState<number>(currentWeeklyMinutes)
  const [confirmed, setConfirmed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setSelectedSlug(currentBlueprintSlug ?? blueprints[0]?.slug ?? '')
    setWeeklyMinutes(currentWeeklyMinutes || 180)
    setConfirmed(false)
    setError(null)
  }, [open, currentBlueprintSlug, currentWeeklyMinutes, blueprints])

  if (!open) return null

  const activeBlueprint = blueprints.find((b) => b.slug === selectedSlug) ?? blueprints[0] ?? null
  const isSameGoal =
    Boolean(activeBlueprint) &&
    activeBlueprint?.slug === currentBlueprintSlug &&
    activeBlueprint?.primary_domain_slug === currentDomainSlug

  async function handleConfirm() {
    if (!activeBlueprint || !confirmed) return
    setSaving(true)
    setError(null)
    try {
      const updated = await apiPutLearningPath(activeBlueprint.primary_domain_slug, {
        goal_type: 'target_concept',
        goal_blueprint_slug: activeBlueprint.slug,
        target_concept_slugs: activeBlueprint.goal_nodes,
        weekly_minutes: weeklyMinutes,
      })
      onSaved(updated)
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thể đổi mục tiêu lộ trình lúc này')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      data-testid="goal-change-modal"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
              <Compass className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-lg font-bold text-slate-900">Đổi mục tiêu học tập</h2>
              <p className="text-xs text-slate-500">
                Hệ thống sẽ định hướng lại đồ thị ưu tiên theo mục tiêu bạn cam kết.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs leading-relaxed text-emerald-900">
          Toàn bộ mức độ thành thạo (Mastery) và lịch ôn tập Ebbinghaus bạn đã tích lũy được
          <strong> luôn được bảo toàn</strong>; việc đổi mục tiêu chỉ điều chỉnh cụm chủ đề đích
          để RL ưu tiên đề xuất tiếp theo.
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {blueprints.map((bp) => {
            const active = activeBlueprint?.slug === bp.slug
            const isCurrent = bp.slug === currentBlueprintSlug
            return (
              <button
                key={bp.slug}
                type="button"
                onClick={() => setSelectedSlug(bp.slug)}
                className={`rounded-xl border p-3.5 text-left transition ${
                  active
                    ? 'border-teal-600 bg-teal-50/60 ring-2 ring-teal-500/20'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-teal-700">
                    {bp.primary_domain_slug}
                  </span>
                  {isCurrent && (
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                      Đang chọn
                    </span>
                  )}
                </div>
                <p className="mt-1 text-sm font-bold text-slate-900">{bp.title}</p>
                <p className="mt-1 line-clamp-2 text-xs text-slate-600">{bp.description}</p>
                <p className="mt-2 text-[11px] font-medium text-slate-500">
                  {bp.goal_nodes.length} chủ đề đích · {bp.target_role}
                </p>
              </button>
            )
          })}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
          <span className="text-xs font-semibold text-slate-700">Thời lượng cam kết / tuần:</span>
          <div className="flex flex-wrap gap-2">
            {WEEKLY_MINUTE_OPTIONS.map((mins) => (
              <button
                key={mins}
                type="button"
                onClick={() => setWeeklyMinutes(mins)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  weeklyMinutes === mins
                    ? 'bg-teal-700 text-white'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                {mins} phút
              </button>
            ))}
          </div>
        </div>

        <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-xs text-slate-700">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(e) => setConfirmed(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-500"
          />
          <span>
            Tôi xác nhận chuyển mục tiêu ưu tiên sang{' '}
            <strong>{activeBlueprint?.title ?? 'lộ trình đã chọn'}</strong> và giữ nguyên lộ
            trình nhất quán trong phiên học hiện tại.
          </span>
        </label>

        {error && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="mt-5 flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Hủy bỏ
          </button>
          <button
            type="button"
            disabled={!activeBlueprint || !confirmed || saving}
            onClick={() => void handleConfirm()}
            data-testid="confirm-goal-change-btn"
            className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <CheckCircle2 className="h-4 w-4" />
            {saving
              ? 'Đang cập nhật...'
              : isSameGoal
                ? 'Cập nhật thời lượng'
                : 'Xác nhận đổi mục tiêu'}
          </button>
        </div>
      </div>
    </div>
  )
}
