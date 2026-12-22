import { useEffect, useRef, useState } from 'react'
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
import { computeRailSidePanelStyle, type FloatingPopoverCoords } from '../../utils/floatingPosition'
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
  placement?: 'rail' | 'topbar' | 'inline'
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
  placement = 'topbar',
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
  const [transitionNudge, setTransitionNudge] = useState<PlumiNudge | null>(null)
  const [railCoords, setRailCoords] = useState<FloatingPopoverCoords>({ left: 92, top: 140 })
  const toggleBtnRef = useRef<HTMLButtonElement | null>(null)
  const popoverRef = useRef<HTMLElement | null>(null)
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
    const syncCoords = () => {
      if (placement === 'rail') {
        setRailCoords(computeRailSidePanelStyle(toggleBtnRef.current, 460))
      }
    }
    syncCoords()
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node
      if (
        !toggleBtnRef.current?.contains(target) &&
        !popoverRef.current?.contains(target)
      ) {
        setOpen(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', syncCoords)
    window.addEventListener('scroll', syncCoords, { passive: true })
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', syncCoords)
      window.removeEventListener('scroll', syncCoords)
    }
  }, [open, placement])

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
  const hasAlertDot = needsReviewCount > 0 || isFatigued || mood === 'supporting'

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

  const isRail = placement === 'rail'

  const handleToggle = () => {
    if (!open && isRail) {
      setRailCoords(computeRailSidePanelStyle(toggleBtnRef.current, 460))
    }
    setOpen((v) => !v)
  }

  return (
    <div data-testid="plumi-companion-dock" data-placement={placement} className="relative inline-flex items-center shrink-0">
      <button
        ref={toggleBtnRef}
        type="button"
        data-testid="plumi-dock-toggle-btn"
        aria-expanded={open}
        aria-label={`Plumi trợ lý điều phối lộ trình (${statusCaption})`}
        title={isRail ? undefined : `Plumi · ${statusCaption}`}
        onClick={handleToggle}
        className={
          isRail
            ? `relative group w-[42px] h-[42px] rounded-full bg-surface-bright flex items-center justify-center overflow-hidden cursor-pointer transition-[box-shadow,background-color] duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-on-brand/70 shrink-0 ${
                open ? 'ring-2 ring-on-brand shadow-md' : 'ring-1 ring-on-brand/40 hover:ring-on-brand shadow-xs'
              }`
            : `relative group inline-flex items-center cursor-pointer transition-[background-color,border-color,color] duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 shrink-0 ${
                open
                  ? 'h-9 pl-1.5 pr-3 rounded-full bg-brand text-on-brand gap-1.5 shadow-sm'
                  : 'h-9 pl-1.5 pr-2.5 sm:pr-3 rounded-full bg-surface-container-low hover:bg-brand border border-outline-variant hover:border-brand text-on-surface hover:text-on-brand gap-1.5'
              }`
        }
      >
        {isRail ? (
          <span className="inline-flex items-center justify-center w-[42px] h-[42px] transition-transform duration-200 ease-out group-hover:scale-105">
            <PlumoraMascot mood={mood} size="sm" tone="light" className="!w-[42px] !h-[42px]" />
          </span>
        ) : (
          <>
            <span className="w-7 h-7 rounded-full bg-surface-bright flex items-center justify-center overflow-hidden shrink-0 ring-1 ring-ai-border/60 transition-transform duration-200 ease-out group-hover:scale-105">
              <PlumoraMascot mood={mood} size="sm" tone="light" className="!w-7 !h-7" />
            </span>
            <span className="hidden sm:inline text-xs font-semibold leading-none whitespace-nowrap">
              Plumi
            </span>
          </>
        )}
        {!isFocus && activeNudge && (
          <span data-testid="plumi-nudge-badge" className="sr-only">
            {activeNudge.badge}
          </span>
        )}
        {hasAlertDot && (
          <span
            data-testid="plumi-status-dot"
            className={`absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 ${
              isRail ? 'border-brand' : 'border-surface-bright'
            } bg-tertiary`}
            aria-hidden="true"
          />
        )}
      </button>

      {open && (
        <PlumiPopoverContent
          popoverRef={popoverRef}
          activeView={activeView}
          domainSlug={domainSlug}
          placement={placement}
          anchorStyle={isRail ? railCoords : undefined}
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
    </div>
  )
}
