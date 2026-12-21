import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { apiGetFitAdvisor, apiGetV2Recommendation, apiSnoozeConceptReview } from '../../api'
import type {
  ActiveView,
  FitAdvisorResponse,
  ToastType,
  UserLearningPathResponse,
  V2RecommendationResponse,
} from '../../types'
import {
  buildPlumiTransitionNudge,
  resolvePlumiScenario,
  type PlumiNudge,
} from '../../utils/plumiScenarios'
import { PlumoraMascot } from '../ui/PlumoraMascot'
import { PlumiPopoverContent } from './PlumiPopoverContent'

export interface PlumiCompanionDockProps {
  activeView: ActiveView
  domainSlug: string
  conceptSlug: string
  recDomainSlug: string
  activePath: UserLearningPathResponse | null
  discoveryCompleted: boolean
  bootstrapSettled?: boolean
  placementCompleted?: boolean
  learnedCount?: number
  needsReviewCount: number
  isLockedByOtherGoal?: boolean
  initialRec: V2RecommendationResponse | null
  progressVersion: number
  onNavigateNextStep: (conceptSlug: string, mode: string, targetDomainSlug?: string) => void
  onOpenRoadmap: (domainSlug: string) => void
  onOpenHub: () => void
  onStartDiscovery: () => void
  onStartPlacement?: (domainSlug: string) => void
  onRequestSwitchGoal?: (preferredDomainSlug?: string) => void
  onProgressMutated: () => void
  onNotify?: (message: string, type?: ToastType) => void
}

export function PlumiCompanionDock({
  activeView,
  domainSlug,
  conceptSlug,
  recDomainSlug,
  activePath,
  discoveryCompleted,
  bootstrapSettled = true,
  placementCompleted = true,
  learnedCount = 1,
  needsReviewCount,
  isLockedByOtherGoal = false,
  initialRec,
  progressVersion,
  onNavigateNextStep,
  onOpenRoadmap,
  onOpenHub,
  onStartDiscovery,
  onStartPlacement,
  onRequestSwitchGoal,
  onProgressMutated,
  onNotify,
}: PlumiCompanionDockProps) {
  const [open, setOpen] = useState(false)
  const [snoozing, setSnoozing] = useState(false)
  const [rec, setRec] = useState<V2RecommendationResponse | null>(initialRec)
  const [advisor, setAdvisor] = useState<FitAdvisorResponse | null>(null)
  const [dismissedKeys, setDismissedKeys] = useState<Record<string, boolean>>({})
  const [transitionNudge, setTransitionNudge] = useState<PlumiNudge | null>(null)
  const prevProgressRef = useRef(progressVersion)
  const initialRecRef = useRef(initialRec)
  initialRecRef.current = initialRec

  useEffect(() => {
    if (progressVersion === 0 && initialRec && initialRec.domain_slug === recDomainSlug) {
      setRec(initialRec)
    }
  }, [initialRec, progressVersion, recDomainSlug])

  useEffect(() => {
    const controller = new AbortController()
    const isTransition = progressVersion > prevProgressRef.current
    prevProgressRef.current = progressVersion

    const cachedInitialRec = initialRecRef.current
    const skipRecFetch =
      !isTransition &&
      progressVersion === 0 &&
      cachedInitialRec &&
      cachedInitialRec.domain_slug === recDomainSlug

    const recPromise = !recDomainSlug
      ? Promise.resolve(null)
      : skipRecFetch
        ? Promise.resolve(cachedInitialRec)
        : apiGetV2Recommendation(recDomainSlug, controller.signal).catch(() => null)
    const advisorPromise = apiGetFitAdvisor(controller.signal).catch(() => null)

    void Promise.all([recPromise, advisorPromise]).then(([nextRec, nextAdv]) => {
      if (controller.signal.aborted) return
      if (nextAdv) setAdvisor(nextAdv)
      setRec(nextRec)
      if (nextRec && isTransition) {
        const incomplete = (nextAdv?.blueprints ?? []).filter(
          (b) => !b.is_completed && !b.is_active && b.path_mode !== 'se_adaptive',
        )
        const topNext = incomplete.find((b) => b.is_recommended_next) ?? incomplete[0] ?? null
        const nudge = buildPlumiTransitionNudge(nextRec, progressVersion, topNext, nextAdv)
        if (nudge) setTransitionNudge(nudge)
      }
    })

    return () => controller.abort()
  }, [recDomainSlug, progressVersion])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const scenario = resolvePlumiScenario({
    activeView,
    domainSlug,
    conceptSlug,
    activePath,
    rec,
    advisor,
    discoveryCompleted,
    bootstrapSettled,
    placementCompleted,
    learnedCount,
    needsReviewCount,
    isLockedByOtherGoal,
  })

  const { isFocus, mood, statusCaption, isFatigued, primaryActionType, navNudge, nextTrack } = scenario
  const action = rec?.recommended_action ?? null
  const activeNudge = isFocus ? null : transitionNudge ?? navNudge
  const showNudge = Boolean(!open && activeNudge && !dismissedKeys[activeNudge.key])

  function handlePrimaryAction() {
    setOpen(false)
    if (primaryActionType === 'discovery') return onStartDiscovery()
    if (primaryActionType === 'choose_goal') {
      return onRequestSwitchGoal ? onRequestSwitchGoal() : onOpenHub()
    }
    if (primaryActionType === 'placement') {
      return onStartPlacement ? onStartPlacement(domainSlug) : onOpenRoadmap(domainSlug)
    }
    if (primaryActionType === 'open_active_goal_roadmap' && activePath) {
      return onOpenRoadmap(activePath.domain_slug)
    }
    if (primaryActionType === 'switch_goal_next_track') {
      if (onRequestSwitchGoal) return onRequestSwitchGoal(nextTrack?.domain_slug)
      return nextTrack ? onOpenRoadmap(nextTrack.domain_slug) : onOpenHub()
    }
    if (primaryActionType === 'navigate_rec' && action) {
      return onNavigateNextStep(
        action.concept_slug,
        action.learning_mode,
        action.target_domain_slug ?? domainSlug,
      )
    }
    if (primaryActionType === 'open_hub') return onOpenHub()
    return onOpenRoadmap(domainSlug)
  }

  async function handleSnooze() {
    if (!action || snoozing) return
    setSnoozing(true)
    try {
      await apiSnoozeConceptReview(action.concept_slug, 24)
      onNotify?.('Đã tạm hoãn ôn tập chủ đề này trong 24 giờ.', 'info')
      onProgressMutated()
      setOpen(false)
    } catch {
      onNotify?.('Không thể tạm hoãn ôn tập lúc này. Vui lòng thử lại.', 'error')
    } finally {
      setSnoozing(false)
    }
  }

  return (
    <div data-testid="plumi-companion-dock" className="fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-40">
      {open && (
        <PlumiPopoverContent
          activeView={activeView}
          domainSlug={domainSlug}
          rec={rec}
          scenario={scenario}
          needsReviewCount={needsReviewCount}
          snoozing={snoozing}
          onClose={() => setOpen(false)}
          onPrimaryAction={handlePrimaryAction}
          onNavigateNextStep={onNavigateNextStep}
          onOpenRoadmap={onOpenRoadmap}
          onOpenHub={onOpenHub}
          onRequestSwitchGoal={onRequestSwitchGoal}
          onSnooze={() => void handleSnooze()}
        />
      )}

      {/* Floating Dock Trigger Row: Brilliant-style bottom-right Plumi + 2-tier non-truncating nudge */}
      <div className="flex items-end gap-2.5 justify-end">
        {showNudge && activeNudge && (
          <div
            data-testid="plumi-speech-nudge"
            className="hidden sm:flex items-start gap-2 max-w-[304px] rounded-xl bg-surface-bright border border-outline-variant shadow-md px-3.5 py-2.5 text-left"
          >
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="min-w-0 flex-1 text-left cursor-pointer space-y-0.5 group"
            >
              <span
                data-testid="plumi-nudge-badge"
                className={`block text-[11px] font-semibold leading-tight ${
                  activeNudge.tone === 'alert' ? 'text-tertiary' : 'text-primary'
                }`}
              >
                {activeNudge.badge}
              </span>
              <span
                data-testid="plumi-nudge-text"
                className="block text-xs font-medium text-on-surface group-hover:text-primary leading-snug break-words whitespace-normal"
              >
                {activeNudge.text}
              </span>
            </button>
            <button
              type="button"
              aria-label="Ẩn gợi ý Plumi"
              onClick={() => setDismissedKeys((prev) => ({ ...prev, [activeNudge.key]: true }))}
              className="w-5 h-5 mt-0.5 rounded-md inline-flex items-center justify-center text-outline hover:text-on-surface hover:bg-surface-container-low cursor-pointer shrink-0"
            >
              <X className="w-3 h-3" aria-hidden="true" />
            </button>
          </div>
        )}

        <button
          type="button"
          data-testid="plumi-dock-toggle-btn"
          aria-expanded={open}
          aria-label={`Plumi trợ lý điều phối lộ trình (${statusCaption})`}
          title={`Plumi · ${statusCaption}`}
          onClick={() => setOpen((v) => !v)}
          className={`relative flex items-center justify-center cursor-pointer transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary shrink-0 ${
            isFocus
              ? 'w-12 h-12 rounded-full bg-surface-bright/95 border border-outline-variant shadow-md hover:border-brand'
              : 'w-16 h-16 sm:w-[76px] sm:h-[76px] bg-transparent border-0 rounded-2xl hover:scale-105'
          }`}
        >
          <PlumoraMascot mood={mood} size={isFocus ? 'sm' : 'xl'} floating={!isFocus && !open} />
          {(needsReviewCount > 0 || isFatigued || mood === 'supporting') && (
            <span
              data-testid="plumi-status-dot"
              className={`absolute w-3 h-3 rounded-full bg-tertiary border-2 border-surface-bright ${
                isFocus ? 'top-0.5 right-0.5' : 'top-1 right-1'
              }`}
              aria-hidden="true"
            />
          )}
        </button>
      </div>
    </div>
  )
}
