import { useCallback, useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import {
  apiGetFitAdvisor,
  apiGetV2Recommendation,
  apiSkipPlacement,
  apiSnoozeConceptReview,
} from '../../api'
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
import { usePlumiSharedState } from './PlumiStateContext'
import { PlumiPopoverContent } from './PlumiPopoverContent'

const PEEK_SEEN_STORAGE_KEY = 'plumora_plumi_peek_seen'
const NUDGE_READ_STORAGE_KEY = 'plumora_plumi_nudge_read'
const PEEK_AUTO_DISMISS_MS = 6500

function readStoredKeySet(storageKey: string): Set<string> {
  try {
    const raw = window.sessionStorage.getItem(storageKey)
    if (!raw) return new Set()
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? new Set(parsed.filter((item): item is string => typeof item === 'string')) : new Set()
  } catch {
    return new Set()
  }
}

function writeStoredKeySet(storageKey: string, keys: Set<string>): void {
  try {
    window.sessionStorage.setItem(storageKey, JSON.stringify(Array.from(keys).slice(-50)))
  } catch {
    // ignore storage quota or privacy-mode errors
  }
}

export interface PlumiCompanionDockProps {
  userId?: string
  displayName?: string
  conceptTitle?: string
  activeView: ActiveView
  domainSlug: string
  conceptSlug: string
  recDomainSlug: string
  activePath: UserLearningPathResponse | null
  discoveryCompleted: boolean
  bootstrapSettled?: boolean
  placementCompleted?: boolean
  sePlacementCompleted?: boolean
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
  userId,
  displayName,
  conceptTitle,
  activeView,
  domainSlug,
  conceptSlug,
  recDomainSlug,
  activePath,
  discoveryCompleted,
  bootstrapSettled = true,
  placementCompleted = true,
  sePlacementCompleted = true,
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
  const shared = usePlumiSharedState()
  const [open, setOpen] = useState(false)
  const [snoozing, setSnoozing] = useState(false)
  const [localRec, setLocalRec] = useState<V2RecommendationResponse | null>(initialRec)
  const [localAdvisor, setLocalAdvisor] = useState<FitAdvisorResponse | null>(null)
  const [localTransitionNudge, setLocalTransitionNudge] = useState<PlumiNudge | null>(null)
  const rec = shared ? shared.rec : localRec
  const advisor = shared ? shared.advisor : localAdvisor
  const transitionNudge = shared ? shared.transitionNudge : localTransitionNudge
  const [railCoords, setRailCoords] = useState<FloatingPopoverCoords>({ left: 92, top: 140 })
  const peekStorageKey = `${PEEK_SEEN_STORAGE_KEY}:${userId || 'anon'}`
  const readStorageKey = `${NUDGE_READ_STORAGE_KEY}:${userId || 'anon'}`
  const [seenPeekKeys, setSeenPeekKeys] = useState<Set<string>>(() => readStoredKeySet(peekStorageKey))
  const [readNudgeKeys, setReadNudgeKeys] = useState<Set<string>>(() => readStoredKeySet(readStorageKey))
  const [peekHovered, setPeekHovered] = useState(false)
  const toggleBtnRef = useRef<HTMLButtonElement | null>(null)
  const popoverRef = useRef<HTMLElement | null>(null)
  const prevProgressRef = useRef(progressVersion)
  const initialRecRef = useRef(initialRec)
  initialRecRef.current = initialRec

  useEffect(() => {
    setSeenPeekKeys(readStoredKeySet(peekStorageKey))
    setReadNudgeKeys(readStoredKeySet(readStorageKey))
  }, [peekStorageKey, readStorageKey])

  useEffect(() => {
    if (shared) return
    setLocalTransitionNudge(null)
  }, [shared, recDomainSlug, activeView])

  useEffect(() => {
    if (shared) return
    if (progressVersion === 0 && initialRec && initialRec.domain_slug === recDomainSlug) {
      setLocalRec(initialRec)
    }
  }, [shared, initialRec, progressVersion, recDomainSlug])

  useEffect(() => {
    if (shared) return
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
        : apiGetV2Recommendation(recDomainSlug, controller.signal, isLockedByOtherGoal).catch(() => null)
    const advisorPromise = apiGetFitAdvisor(controller.signal).catch(() => null)

    void Promise.all([recPromise, advisorPromise]).then(([nextRec, nextAdv]) => {
      if (controller.signal.aborted) return
      if (nextAdv) setLocalAdvisor(nextAdv)
      setLocalRec(nextRec)
      if (nextRec && isTransition) {
        const incomplete = (nextAdv?.blueprints ?? []).filter(
          (b) => !b.is_completed && !b.is_active && b.path_mode !== 'se_adaptive',
        )
        const topNext = incomplete.find((b) => b.is_recommended_next) ?? incomplete[0] ?? null
        const nudge = buildPlumiTransitionNudge(nextRec, progressVersion, topNext, nextAdv)
        setLocalTransitionNudge(nudge)
      }
    })

    return () => controller.abort()
  }, [shared, recDomainSlug, progressVersion, isLockedByOtherGoal])

  useEffect(() => {
    if (!open) return
    const syncCoords = () => {
      if (placement === 'rail') {
        setRailCoords(computeRailSidePanelStyle(toggleBtnRef.current, 520))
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
    conceptTitle,
    displayName,
    activePath,
    rec,
    advisor,
    discoveryCompleted,
    bootstrapSettled,
    placementCompleted,
    sePlacementCompleted,
    learnedCount,
    needsReviewCount,
    isLockedByOtherGoal,
  })

  const { isFocus, mood, statusCaption, isFatigued, primaryActionType, navNudge, nextTrack } = scenario
  const action = rec?.recommended_action ?? null
  const activeNudge = isFocus ? null : transitionNudge ?? navNudge
  const hasAlertDot = needsReviewCount > 0 || isFatigued || mood === 'supporting'
  const nudgeKey = activeNudge?.key ?? null
  const hasUnreadSuggestion = Boolean(!isFocus && activeNudge && nudgeKey && !readNudgeKeys.has(nudgeKey) && !open)
  const showPeekBubble = Boolean(hasUnreadSuggestion && nudgeKey && !seenPeekKeys.has(nudgeKey))

  const markPeekSeen = useCallback((key: string) => {
    setSeenPeekKeys((prev) => {
      if (prev.has(key)) return prev
      const next = new Set(prev)
      next.add(key)
      writeStoredKeySet(peekStorageKey, next)
      return next
    })
  }, [peekStorageKey])

  const markNudgeRead = useCallback((key: string) => {
    markPeekSeen(key)
    setReadNudgeKeys((prev) => {
      if (prev.has(key)) return prev
      const next = new Set(prev)
      next.add(key)
      writeStoredKeySet(readStorageKey, next)
      return next
    })
  }, [markPeekSeen, readStorageKey])

  useEffect(() => {
    if (!showPeekBubble || peekHovered || !nudgeKey) return
    const timer = window.setTimeout(() => markPeekSeen(nudgeKey), PEEK_AUTO_DISMISS_MS)
    return () => window.clearTimeout(timer)
  }, [showPeekBubble, peekHovered, nudgeKey, markPeekSeen])

  function handlePrimaryAction() {
    setOpen(false)
    if (primaryActionType === 'dismiss') return
    if (primaryActionType === 'discovery') return onStartDiscovery()
    if (primaryActionType === 'choose_goal') {
      return onRequestSwitchGoal ? onRequestSwitchGoal() : onOpenHub()
    }
    if (primaryActionType === 'placement') {
      const target = scenario.isSeAdaptive ? 'se_adaptive' : domainSlug
      return onStartPlacement ? onStartPlacement(target) : onOpenRoadmap(target)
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
    if (!open && nudgeKey) {
      markNudgeRead(nudgeKey)
    }
    if (!open && isRail) {
      setRailCoords(computeRailSidePanelStyle(toggleBtnRef.current, 520))
    }
    setOpen((v) => !v)
  }

  const handleOpenFromPeek = () => {
    if (nudgeKey) markNudgeRead(nudgeKey)
    if (isRail) {
      setRailCoords(computeRailSidePanelStyle(toggleBtnRef.current, 520))
    }
    setPeekHovered(false)
    setOpen(true)
  }

  const handleDismissPeek = () => {
    if (nudgeKey) markNudgeRead(nudgeKey)
    setPeekHovered(false)
  }

  return (
    <div
      data-testid="plumi-companion-dock"
      data-placement={placement}
      data-peek-open={showPeekBubble ? 'true' : undefined}
      className="relative inline-flex items-center shrink-0"
    >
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
            ? `relative group w-[42px] h-[42px] rounded-full bg-surface-bright flex items-center justify-center cursor-pointer transition-[box-shadow,background-color] duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-on-brand/70 shrink-0 ${
                open ? 'ring-2 ring-on-brand shadow-md' : 'ring-1 ring-on-brand/40 hover:ring-on-brand shadow-xs'
              }`
            : `relative group inline-flex items-center cursor-pointer transition-[background-color,border-color,color] duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 shrink-0 ${
                open
                  ? 'h-9 pl-1.5 pr-3 rounded-full bg-brand text-on-brand gap-1.5 shadow-sm'
                  : 'h-9 pl-1.5 pr-2.5 sm:pr-3 rounded-full bg-surface-container-low hover:bg-brand border border-outline-variant hover:border-brand text-on-surface hover:text-on-brand gap-1.5'
              }`
        }
      >
        {hasUnreadSuggestion && (
          <span
            data-testid="plumi-suggestion-beacon"
            aria-hidden="true"
            className={`pointer-events-none absolute -inset-1 rounded-full border-2 pl-plumi-beacon ${
              hasAlertDot
                ? 'border-tertiary-fixed'
                : isRail
                  ? 'border-gold-accent'
                  : 'border-brand'
            }`}
          />
        )}
        {isRail ? (
          <span className="inline-flex items-center justify-center w-[42px] h-[42px] rounded-full overflow-hidden transition-transform duration-200 ease-out group-hover:scale-105">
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
        {!isFocus && activeNudge && !showPeekBubble && (
          <span data-testid="plumi-nudge-badge" className="sr-only">
            {activeNudge.badge}
          </span>
        )}
        {hasAlertDot ? (
          <span
            data-testid="plumi-status-dot"
            className={`absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 ${
              isRail ? 'border-brand' : 'border-surface-bright'
            } bg-tertiary`}
            aria-hidden="true"
          />
        ) : hasUnreadSuggestion ? (
          <span
            data-testid="plumi-suggestion-dot"
            className={`absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 ${
              isRail ? 'border-brand bg-gold-accent' : 'border-surface-bright bg-brand'
            }`}
            aria-hidden="true"
          />
        ) : null}
      </button>

      {showPeekBubble && activeNudge && (
        <div
          role="status"
          aria-live="polite"
          data-testid="plumi-peek-bubble"
          onMouseEnter={() => setPeekHovered(true)}
          onMouseLeave={() => setPeekHovered(false)}
          className={`pl-bento-card pl-peek-enter bg-surface-bright border border-outline-variant shadow-lg rounded-2xl p-3 text-left z-40 ${
            isRail
              ? 'absolute left-full ml-4 top-1/2 -translate-y-1/2 w-[256px]'
              : 'absolute right-0 top-full mt-2.5 w-[256px] max-w-[calc(100vw-24px)]'
          }`}
        >
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute w-3 h-3 rotate-45 bg-surface-bright border-outline-variant ${
              isRail
                ? 'right-full top-1/2 -translate-y-1/2 -mr-1.5 border-l border-b'
                : 'bottom-full right-5 -mb-1.5 border-l border-t'
            }`}
          />
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                aria-hidden="true"
                className={`w-2 h-2 rounded-full shrink-0 ${
                  activeNudge.tone === 'alert' ? 'bg-tertiary-fixed' : 'bg-brand'
                }`}
              />
              <span
                data-testid="plumi-nudge-badge"
                className="text-[11px] font-semibold text-on-surface-variant truncate"
              >
                {activeNudge.badge}
              </span>
            </div>
            <button
              type="button"
              data-testid="plumi-peek-close-btn"
              aria-label="Đóng gợi ý Plumi"
              onClick={handleDismissPeek}
              className="w-5 h-5 rounded-full inline-flex items-center justify-center text-outline hover:text-on-surface hover:bg-surface-container-low cursor-pointer shrink-0 transition-colors"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
          <button
            type="button"
            data-testid="plumi-peek-open-btn"
            onClick={handleOpenFromPeek}
            className="w-full text-left space-y-1 cursor-pointer group/peek focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 rounded-lg"
          >
            <p className="text-xs font-semibold text-on-surface leading-snug line-clamp-2 group-hover/peek:text-brand transition-colors">
              {activeNudge.text}
            </p>
            <span className="inline-block text-[11px] font-medium text-brand">
              Xem chi tiết đề xuất →
            </span>
          </button>
        </div>
      )}

      {open && (
        <PlumiPopoverContent
          popoverRef={popoverRef}
          activeView={activeView}
          domainSlug={domainSlug}
          displayName={displayName}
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
          onSkipPlacement={(targetDom) => {
            const dest = targetDom || domainSlug
            if (!dest) return
            void apiSkipPlacement(dest)
              .then(() => {
                onNotify?.('Đã bỏ qua định vị đầu vào. Bạn có thể bắt đầu học ngay từ Tầng 1.', 'info')
                onProgressMutated()
              })
              .catch(() => {
                onNotify?.('Không thể lưu lựa chọn bỏ qua định vị lúc này. Vui lòng thử lại.', 'error')
              })
          }}
          onSnooze={() => void handleSnooze()}
        />
      )}
    </div>
  )
}
