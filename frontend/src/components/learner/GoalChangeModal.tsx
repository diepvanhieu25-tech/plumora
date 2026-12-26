import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { ShieldCheck } from '@phosphor-icons/react/dist/csr/ShieldCheck'
import { Target } from '@phosphor-icons/react/dist/csr/Target'
import { WarningCircle } from '@phosphor-icons/react/dist/csr/WarningCircle'
import { X } from '@phosphor-icons/react/dist/csr/X'
import { apiGetFitAdvisor, apiPutLearningPath } from '../../api'
import type { FitAdvisorResponse, SeGoalBlueprint, UserLearningPathResponse } from '../../types'
import { SlideActionButton } from '../ui/SlideActionButton'
import { BlueprintCard } from './BlueprintCard'

interface GoalChangeModalProps {
  open: boolean
  mode?: 'change' | 'select_initial'
  blueprints: SeGoalBlueprint[]
  currentDomainSlug?: string | null
  currentBlueprintSlug?: string | null
  initialDomainSlug?: string | null
  currentWeeklyMinutes?: number
  onClose: () => void
  onSaved: (path: UserLearningPathResponse) => void
}

const WEEKLY_COMMITMENT_OPTIONS = [
  { mins: 120, label: '2 giờ/tuần' },
  { mins: 180, label: '3 giờ/tuần' },
  { mins: 300, label: '5 giờ/tuần' },
  { mins: 420, label: '7 giờ/tuần' },
]

export function GoalChangeModal({
  open,
  mode = 'change',
  blueprints,
  currentDomainSlug,
  currentBlueprintSlug,
  initialDomainSlug = null,
  currentWeeklyMinutes = 180,
  onClose,
  onSaved,
}: GoalChangeModalProps) {
  const isInitialSelect = mode === 'select_initial'
  const [selectedSlug, setSelectedSlug] = useState<string>(
    isInitialSelect ? '' : (currentBlueprintSlug ?? blueprints[0]?.slug ?? ''),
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
    const targetBp =
      initialDomainSlug === 'se_adaptive'
        ? (blueprints.find(
            (b) => b.path_mode === 'se_adaptive' || b.slug === 'fresher-se-core',
          ) ?? null)
        : initialDomainSlug
          ? (blueprints.find(
              (b) => b.primary_domain_slug === initialDomainSlug && b.path_mode !== 'se_adaptive',
            ) ?? blueprints.find((b) => b.primary_domain_slug === initialDomainSlug))
          : null
    setSelectedSlug(
      targetBp?.slug ??
        (isInitialSelect ? '' : (currentBlueprintSlug ?? blueprints[0]?.slug ?? '')),
    )
    setWeeklyMinutes(currentWeeklyMinutes || 180)
    setConfirmed(false)
    setError(null)
  }, [open, isInitialSelect, initialDomainSlug, currentBlueprintSlug, currentWeeklyMinutes, blueprints])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, saving, onClose])

  if (!open) return null

  const activeBlueprint = isInitialSelect
    ? (blueprints.find((b) => b.slug === selectedSlug) ?? null)
    : (blueprints.find((b) => b.slug === selectedSlug) ?? blueprints[0] ?? null)
  const isSameGoal =
    !isInitialSelect &&
    Boolean(activeBlueprint) &&
    activeBlueprint?.slug === currentBlueprintSlug &&
    activeBlueprint?.primary_domain_slug === currentDomainSlug

  async function handleConfirm() {
    if (!activeBlueprint || (!isInitialSelect && !isSameGoal && !confirmed)) return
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
      className="pl-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-inverse-surface/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="goal-change-modal-title"
      data-testid="goal-change-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose()
      }}
    >
      <div className="pl-modal-enter max-h-[94vh] w-full max-w-3xl flex flex-col overflow-hidden rounded-3xl border border-outline-variant bg-surface-bright shadow-2xl">
        {/* Soft Bento Header with 1-line preservation subtitle */}
        <div className="shrink-0 flex items-start justify-between gap-4 border-b border-outline-variant/75 px-6 py-3.5">
          <div className="flex items-start gap-3 min-w-0">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-chart-tint-1 border border-primary/15 text-brand shrink-0">
              <Target className="h-5 w-5" weight="regular" aria-hidden="true" />
            </span>
            <div className="min-w-0 space-y-1">
              <h2
                id="goal-change-modal-title"
                className="font-headline text-lg font-bold text-on-surface leading-tight"
              >
                {isInitialSelect ? 'Chọn mục tiêu học tập của bạn' : 'Đổi mục tiêu học tập'}
              </h2>
              <p className="text-xs text-on-surface-variant flex items-center gap-1.5 leading-snug">
                <ShieldCheck className="w-4 h-4 text-primary shrink-0" weight="regular" aria-hidden="true" />
                <span>
                  {isInitialSelect
                    ? 'Chọn 1 lộ trình phù hợp để Plumora khởi tạo bài định vị đầu vào và đề xuất bước học tiếp theo.'
                    : 'Toàn bộ mức thành thạo & lịch ôn Ebbinghaus luôn được bảo toàn khi bạn đổi lộ trình.'}
                </span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="w-9 h-9 rounded-full inline-flex items-center justify-center text-outline hover:bg-surface-container-low hover:text-on-surface cursor-pointer transition-colors shrink-0"
          >
            <X className="h-4 w-4" weight="regular" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Blueprint Grid & Weekly Commitment Segmented Pill */}
        <div className="flex-1 min-h-0 overflow-y-auto px-6 py-3.5 space-y-3">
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

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-outline-variant bg-surface-container-low/65 px-4 py-2">
            <span className="text-xs font-semibold text-on-surface">
              Thời lượng cam kết mỗi tuần
            </span>
            <div
              role="group"
              aria-label="Thời lượng học mỗi tuần"
              className="inline-flex flex-wrap items-center gap-1 rounded-full bg-surface-container-low p-1 border border-outline-variant"
            >
              {WEEKLY_COMMITMENT_OPTIONS.map((opt) => (
                <button
                  key={opt.mins}
                  type="button"
                  aria-pressed={weeklyMinutes === opt.mins}
                  onClick={() => setWeeklyMinutes(opt.mins)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-[background-color,color,box-shadow] cursor-pointer whitespace-nowrap ${
                    weeklyMinutes === opt.mins
                      ? 'bg-brand text-on-brand shadow-xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Sticky Soft Bento Footer */}
        <div
          data-testid="goal-modal-sticky-footer"
          className="shrink-0 sticky bottom-0 border-t border-outline-variant/75 bg-surface-bright px-4 sm:px-6 py-3.5 space-y-2.5"
        >
          {isInitialSelect ? (
            !activeBlueprint && (
              <p
                data-testid="goal-modal-select-hint"
                className="rounded-2xl border border-outline-variant bg-surface-container-low/65 px-4 py-2.5 text-xs text-on-surface-variant"
              >
                Hãy bấm chọn 1 lộ trình ở trên để bắt đầu.
              </p>
            )
          ) : isSameGoal ? null : (
            <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-outline-variant bg-surface-container-low/65 px-4 py-3 text-xs text-on-surface-variant leading-relaxed">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-outline-variant accent-primary shrink-0"
              />
              <span>
                Tôi xác nhận chuyển mục tiêu ưu tiên sang{' '}
                <strong className="text-on-surface">
                  {activeBlueprint?.title ?? 'lộ trình đã chọn'}
                </strong>{' '}
                và giữ nguyên lộ trình nhất quán trong phiên học hiện tại.
              </span>
            </label>
          )}

          {error && (
            <div className="flex items-center gap-2 rounded-2xl border border-error/35 bg-error-container px-3.5 py-2.5 text-xs text-error">
              <WarningCircle className="h-4 w-4 shrink-0" weight="regular" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto whitespace-nowrap rounded-full bg-surface-bright hover:bg-surface-container-low text-on-surface border border-outline-variant transition-colors px-4 py-2.5 text-sm font-semibold cursor-pointer"
            >
              Hủy bỏ
            </button>
            <SlideActionButton
              variant="brand"
              disabled={!activeBlueprint || (!isInitialSelect && !isSameGoal && !confirmed) || saving}
              onClick={() => void handleConfirm()}
              testId="confirm-goal-change-btn"
              className="w-full sm:w-auto px-5 py-2.5 text-sm"
            >
              {saving
                ? 'Đang cập nhật...'
                : isInitialSelect
                  ? 'Xác nhận & Bắt đầu Định vị'
                  : isSameGoal
                    ? 'Cập nhật thời lượng'
                    : 'Xác nhận đổi mục tiêu'}
            </SlideActionButton>
          </div>
        </div>
      </div>
    </div>
  )

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent
}
