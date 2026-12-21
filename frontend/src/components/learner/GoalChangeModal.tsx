import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { AlertCircle, CheckCircle2, Compass, X } from 'lucide-react'
import { apiGetFitAdvisor, apiPutLearningPath } from '../../api'
import type { FitAdvisorResponse, SeGoalBlueprint, UserLearningPathResponse } from '../../types'
import { BlueprintCard } from './BlueprintCard'

interface GoalChangeModalProps {
  open: boolean
  blueprints: SeGoalBlueprint[]
  currentDomainSlug?: string | null
  currentBlueprintSlug?: string | null
  initialDomainSlug?: string | null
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
  initialDomainSlug = null,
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
  const [fitAdvisor, setFitAdvisor] = useState<FitAdvisorResponse | null>(null)

  useEffect(() => {
    if (!open) return
    const controller = new AbortController()
    void apiGetFitAdvisor(controller.signal)
      .then((res) => setFitAdvisor(res))
      .catch(() => {})
    return () => controller.abort()
  }, [open])

  useEffect(() => {
    if (!open) return
    const targetBp = initialDomainSlug
      ? blueprints.find((b) => b.primary_domain_slug === initialDomainSlug)
      : null
    setSelectedSlug(targetBp?.slug ?? currentBlueprintSlug ?? blueprints[0]?.slug ?? '')
    setWeeklyMinutes(currentWeeklyMinutes || 180)
    setConfirmed(false)
    setError(null)
  }, [open, initialDomainSlug, currentBlueprintSlug, currentWeeklyMinutes, blueprints])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, saving, onClose])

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

  const modalContent = (
    <div
      data-portal="learner"
      className="fixed inset-0 z-50 flex items-center justify-center bg-inverse-surface/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="goal-change-modal-title"
      data-testid="goal-change-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose()
      }}
    >
      <div className="max-h-[90vh] w-full max-w-2xl flex flex-col overflow-hidden rounded-2xl border border-outline-variant bg-surface-bright shadow-2xl">
        <div className="shrink-0 flex items-start justify-between gap-4 border-b border-outline-variant px-6 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-secondary-container text-secondary">
              <Compass className="h-5 w-5" />
            </span>
            <div>
              <h2 id="goal-change-modal-title" className="text-lg font-semibold text-on-surface">Đổi mục tiêu học tập</h2>
              <p className="text-xs text-on-surface-variant">
                Hệ thống sẽ định hướng lại lộ trình ưu tiên theo mục tiêu bạn cam kết.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="rounded-lg p-1.5 text-outline hover:bg-surface-container-low hover:text-on-surface"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4 space-y-4">
          <div className="rounded-xl border border-primary-fixed bg-primary-container/70 px-4 py-3 text-xs leading-relaxed text-on-primary-container">
            Toàn bộ mức độ thành thạo và lịch ôn tập Ebbinghaus bạn đã tích lũy được
            <strong> luôn được bảo toàn</strong>; việc đổi mục tiêu chỉ điều chỉnh cụm chủ đề đích
            để hệ thống ưu tiên đề xuất tiếp theo.
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {blueprints.map((bp) => {
              const active = activeBlueprint?.slug === bp.slug
              const isCurrent = bp.slug === currentBlueprintSlug
              const fit = fitAdvisor?.blueprints?.find((f) => f.blueprint_slug === bp.slug)
              return (
                <BlueprintCard
                  key={bp.slug}
                  variant="compact"
                  blueprint={bp}
                  selected={active}
                  isCurrent={isCurrent}
                  fitScorePct={fit?.is_recommended_next ? fit.fit_score_pct : null}
                  onSelect={() => setSelectedSlug(bp.slug)}
                />
              )
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-outline-variant bg-surface-container-low px-4 py-3">
            <span className="text-xs font-semibold text-on-surface">Thời lượng cam kết / tuần:</span>
            <div className="flex flex-wrap gap-2">
              {WEEKLY_MINUTE_OPTIONS.map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => setWeeklyMinutes(mins)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                    weeklyMinutes === mins
                      ? 'bg-primary text-on-primary'
                      : 'border border-outline-variant bg-surface-bright text-on-surface-variant hover:bg-surface-container'
                  }`}
                >
                  {mins} phút
                </button>
              ))}
            </div>
          </div>
        </div>

        <div
          data-testid="goal-modal-sticky-footer"
          className="shrink-0 sticky bottom-0 border-t border-outline-variant bg-surface-bright px-6 py-4 space-y-3"
        >
          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-outline-variant bg-surface-bright px-3.5 py-2.5 text-xs text-on-surface-variant">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-outline-variant accent-primary"
            />
            <span>
              Tôi xác nhận chuyển mục tiêu ưu tiên sang{' '}
              <strong className="text-on-surface">{activeBlueprint?.title ?? 'lộ trình đã chọn'}</strong> và giữ nguyên lộ
              trình nhất quán trong phiên học hiện tại.
            </span>
          </label>

          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-error/35 bg-error-container px-3 py-2 text-xs text-error">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-surface-bright hover:bg-surface-container-low text-on-surface border border-outline-variant transition-colors px-4 py-2 text-sm font-medium cursor-pointer"
            >
              Hủy bỏ
            </button>
            <button
              type="button"
              disabled={!activeBlueprint || !confirmed || saving}
              onClick={() => void handleConfirm()}
              data-testid="confirm-goal-change-btn"
              className="inline-flex items-center gap-2 rounded-lg bg-primary hover:bg-primary-dim text-on-primary transition-colors px-4 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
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
    </div>
  )

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent
}
