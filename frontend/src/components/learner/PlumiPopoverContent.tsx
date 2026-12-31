import { useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight } from '@phosphor-icons/react/dist/csr/ArrowRight'
import { ArrowsLeftRight } from '@phosphor-icons/react/dist/csr/ArrowsLeftRight'
import { CaretDown } from '@phosphor-icons/react/dist/csr/CaretDown'
import { CaretUp } from '@phosphor-icons/react/dist/csr/CaretUp'
import { Clock } from '@phosphor-icons/react/dist/csr/Clock'
import { Compass } from '@phosphor-icons/react/dist/csr/Compass'
import { Lock } from '@phosphor-icons/react/dist/csr/Lock'
import { Target } from '@phosphor-icons/react/dist/csr/Target'
import { X } from '@phosphor-icons/react/dist/csr/X'
import type { ActiveView, V2RecommendationResponse } from '../../types'
import { getDomainDisplayName } from '../../utils/learningUiFormatters'
import { PLUMI_MODE_LABELS, type PlumiScenarioModel } from '../../utils/plumiScenarios'
import { PlumoraMascot } from '../ui/PlumoraMascot'
import { SlideActionButton } from '../ui/SlideActionButton'

interface PlumiPopoverContentProps {
  popoverRef?: RefObject<HTMLElement | null>
  activeView: ActiveView
  domainSlug: string
  displayName?: string
  placement?: 'rail' | 'topbar' | 'inline'
  anchorStyle?: { left: number; top: number }
  rec: V2RecommendationResponse | null
  scenario: PlumiScenarioModel
  needsReviewCount: number
  snoozing: boolean
  onClose: () => void
  onPrimaryAction: () => void
  onNavigateNextStep: (conceptSlug: string, mode: string, targetDomainSlug?: string) => void
  onOpenRoadmap: (domainSlug: string) => void
  onOpenHub: () => void
  onRequestSwitchGoal?: (preferredDomainSlug?: string) => void
  onSkipPlacement?: (targetDomainSlug?: string) => void
  onSnooze: () => void
}

const FOCUS_STAGES: Array<{ stage: 1 | 2 | 3; label: string }> = [
  { stage: 1, label: '1. Lý thuyết' },
  { stage: 2, label: '2. 5 tầng' },
  { stage: 3, label: '3. Lab' },
]

export function PlumiPopoverContent({
  popoverRef,
  activeView,
  domainSlug,
  displayName,
  placement = 'topbar',
  anchorStyle,
  rec,
  scenario,
  needsReviewCount,
  snoozing,
  onClose,
  onPrimaryAction,
  onNavigateNextStep,
  onOpenRoadmap,
  onOpenHub,
  onRequestSwitchGoal,
  onSkipPlacement,
  onSnooze,
}: PlumiPopoverContentProps) {
  const [whyOpen, setWhyOpen] = useState(false)
  const {
    scenarioId,
    isFocus,
    statusCaption,
    goalSummary,
    isFatigued,
    focusStageIndex,
    headline,
    guidanceText,
    primaryCtaLabel,
    showPlannedSteps,
    showDecisionFactors,
    showSnooze,
    alternativeAction,
    pivotCandidate,
    pivotReason,
    nextTrack,
    seCrossDomainAction,
  } = scenario

  const action = rec?.recommended_action ?? null
  const steps = rec?.planned_next_steps?.slice(0, 3) ?? []
  const factors = rec?.decision_factors ?? []
  const showGoalPill =
    Boolean(goalSummary) && goalSummary.trim().toLowerCase() !== statusCaption.trim().toLowerCase()
  const showStatusBadges = showGoalPill || isFatigued || needsReviewCount > 0

  const positionClass =
    placement === 'rail'
      ? 'w-[min(520px,calc(100vw-24px))] h-auto max-h-[min(660px,calc(100dvh-96px))]'
      : 'left-3 right-3 sm:left-auto sm:right-6 top-[72px] w-[min(480px,calc(100vw-24px))] h-auto max-h-[min(660px,calc(100dvh-88px))]'

  const content = (
    <div
      data-portal="learner"
      data-testid="plumi-popover-portal"
      className="contents"
    >
      <section
        ref={popoverRef}
        role="dialog"
        aria-label="Trợ lý điều phối lộ trình Plumi"
        data-testid="plumi-companion-popover"
        data-scenario={scenarioId}
        style={
          placement === 'rail' && anchorStyle
            ? { left: anchorStyle.left, top: anchorStyle.top }
            : undefined
        }
        className={`fixed z-50 rounded-3xl border border-ai-border bg-surface-bright shadow-2xl overflow-hidden text-on-surface flex flex-col ${positionClass}`}
      >
        {/* 1. Fixed Pure Botanical Header */}
        <div className="px-5 py-4 bg-ai-container border-b border-ai-border flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-14 h-14 rounded-2xl bg-surface-bright border border-ai-border/70 flex items-center justify-center shrink-0 p-1 shadow-2xs">
              <PlumoraMascot mood={scenario.mood} size="md" tone="light" className="!w-12 !h-12" />
            </span>
            <div className="min-w-0 space-y-0.5">
              <p className="text-sm font-semibold text-on-ai-container truncate">
                {displayName?.trim() ? `Plumi đồng hành cùng ${displayName.trim()}` : 'Plumi · Điều phối'}
              </p>
              <p className="text-[11px] text-ai-ink/90 leading-snug break-words whitespace-normal">
                {isFocus
                  ? `${statusCaption} · Gia sư AI chấm bài nằm trong khung bài làm`
                  : statusCaption}
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="plumi-popover-close-btn"
            onClick={onClose}
            aria-label="Đóng bảng dẫn đường Plumi"
            className="w-8 h-8 rounded-full inline-flex items-center justify-center text-on-ai-container hover:bg-ai-accent/10 cursor-pointer shrink-0 transition-colors"
          >
            <X className="w-4 h-4" weight="regular" aria-hidden="true" />
          </button>
        </div>

        {/* 2. Single Scrollable Body (no double scrollbar, no backdrop blur) */}
        <div className="flex-1 min-h-0 px-5 py-4 space-y-3.5 overflow-y-auto overscroll-contain">
          {showStatusBadges && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              {showGoalPill && (
                <span className="px-2.5 py-0.5 rounded-full bg-surface-container-low border border-outline-variant font-medium text-on-surface break-words">
                  {goalSummary}
                </span>
              )}
              {isFatigued && (
                <span className="px-2.5 py-0.5 rounded-full bg-ai-sunlit-bg border border-ai-sunlit-border text-ai-sunlit-text font-medium">
                  Đang giảm tải nhịp học
                </span>
              )}
              {needsReviewCount > 0 && (
                <span className="px-2.5 py-0.5 rounded-full bg-ai-sunlit-bg border border-ai-sunlit-border text-ai-sunlit-text font-medium">
                  {needsReviewCount} đến hạn ôn
                </span>
              )}
            </div>
          )}

          {isFocus && focusStageIndex && (
            <div data-testid="plumi-focus-stages" className="grid grid-cols-3 gap-1.5 text-[11px]">
              {FOCUS_STAGES.map((st) => {
                const isCurrent = st.stage === focusStageIndex
                const isDone = st.stage < focusStageIndex
                return (
                  <span
                    key={st.stage}
                    className={`px-2 py-1.5 rounded-xl border text-center font-medium ${
                      isCurrent
                        ? 'bg-primary text-on-primary border-primary font-semibold'
                        : isDone
                          ? 'bg-primary-container text-on-primary-container border-primary/30'
                          : 'bg-surface-container-low text-on-surface-variant border-outline-variant'
                    }`}
                  >
                    {st.label}
                  </span>
                )
              })}
            </div>
          )}

          <div className="space-y-1.5">
            <h3
              data-testid="plumi-scenario-headline"
              className="text-sm font-semibold text-on-surface leading-snug break-words whitespace-normal"
            >
              {headline}
            </h3>
            <p
              data-testid="plumi-scenario-guidance"
              className="text-xs text-on-surface-variant leading-relaxed break-words whitespace-normal"
            >
              {guidanceText}
            </p>
          </div>

          {pivotReason && (
            <div
              data-testid="plumi-pivot-card"
              className="rounded-2xl border border-ai-sunlit-border bg-ai-sunlit-bg/85 p-3 space-y-2 text-xs"
            >
              <p className="font-semibold text-on-surface flex items-center gap-1.5">
                <ArrowsLeftRight className="w-3.5 h-3.5 text-tertiary shrink-0" weight="regular" aria-hidden="true" />
                <span>Gợi ý chuyển hướng nhẹ nhàng</span>
              </p>
              <p className="text-on-surface-variant leading-relaxed break-words whitespace-normal">
                {pivotReason}
              </p>
              {(pivotCandidate || onRequestSwitchGoal) && (
                <button
                  type="button"
                  data-testid="plumi-pivot-switch-btn"
                  onClick={() => {
                    onClose()
                    if (onRequestSwitchGoal) onRequestSwitchGoal(pivotCandidate?.domain_slug)
                    else if (pivotCandidate) onOpenRoadmap(pivotCandidate.domain_slug)
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-surface-bright hover:border-brand border border-outline-variant text-xs font-semibold text-on-surface text-left flex items-center justify-between gap-2 cursor-pointer transition-colors"
                >
                  <span className="break-words whitespace-normal">
                    {pivotCandidate
                      ? `Xem hướng ${pivotCandidate.title} (${pivotCandidate.fit_score_pct}% phù hợp)`
                      : 'Chọn lộ trình phù hợp hơn'}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
                </button>
              )}
            </div>
          )}

          {seCrossDomainAction && seCrossDomainAction.target_domain_slug && (
            <div
              data-testid="plumi-se-cross-domain-card"
              className="rounded-2xl border border-primary/30 bg-primary-container/40 p-3 space-y-1.5 text-xs"
            >
              <p className="font-semibold text-primary">
                Ưu tiên SE Toàn diện · nhánh {getDomainDisplayName(seCrossDomainAction.target_domain_slug)}
              </p>
              <p className="text-on-surface leading-snug break-words whitespace-normal">
                {seCrossDomainAction.title}
              </p>
            </div>
          )}

          {(scenarioId === 'completed' || scenarioId === 'se_phase1_completed') && nextTrack && (
            <div
              data-testid="plumi-next-track-card"
              className="rounded-2xl border border-primary/30 bg-primary-container/40 p-3 space-y-1.5 text-xs"
            >
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-primary">
                <span>
                  {scenarioId === 'se_phase1_completed'
                    ? 'Đề xuất chuyên sâu Pha 2'
                    : 'Đề xuất lộ trình kế tiếp'}
                </span>
                <span className="font-mono tabular-nums">Phù hợp {nextTrack.fit_score_pct}%</span>
                {(nextTrack.total_nodes_count ?? 0) > 0 && (
                  <span className="font-mono text-on-surface-variant tabular-nums">
                    · Sẵn {nextTrack.inherited_nodes_count ?? 0}/{nextTrack.total_nodes_count} bài
                  </span>
                )}
              </div>
              <p className="font-semibold text-on-surface leading-snug break-words whitespace-normal">
                {nextTrack.title}
              </p>
              <p className="text-on-surface-variant leading-relaxed break-words whitespace-normal">
                {nextTrack.reason_vi}
              </p>
            </div>
          )}

          {showPlannedSteps && (
            <div className="space-y-2 pt-2.5 border-t border-outline-variant/70" data-testid="plumi-planned-steps">
              <p className="text-[11px] font-semibold text-on-surface-variant flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5 text-primary shrink-0" weight="regular" aria-hidden="true" />
                <span>Hoạch định 3 bước tiếp theo trên đồ thị</span>
              </p>
              <ol className="space-y-1.5">
                {steps.map((step) => {
                  const stepModeLabel = PLUMI_MODE_LABELS[step.learning_mode] ?? step.learning_mode
                  if (step.step_order === 1) {
                    return (
                      <li key={`${step.step_order}-${step.concept_slug}`}>
                        <button
                          type="button"
                          data-testid="plumi-step-1"
                          onClick={() => {
                            onClose()
                            onNavigateNextStep(
                              step.concept_slug,
                              step.learning_mode,
                              step.target_domain_slug ?? domainSlug,
                            )
                          }}
                          className="w-full px-3 py-2.5 rounded-2xl border bg-primary-container/55 hover:bg-primary-container/80 border-primary/40 text-left text-xs flex items-start gap-2.5 transition-colors cursor-pointer text-on-surface"
                        >
                          <span className="w-5 h-5 mt-0.5 rounded-full font-mono text-[10px] font-bold flex items-center justify-center shrink-0 bg-primary text-on-primary">
                            1
                          </span>
                          <span className="min-w-0 flex-1 space-y-0.5">
                            <span className="block font-semibold leading-snug break-words whitespace-normal">
                              {step.title}
                            </span>
                            <span className="block text-[11px] font-mono text-primary">
                              Sẵn sàng · {stepModeLabel}
                            </span>
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 mt-1 text-primary shrink-0" aria-hidden="true" />
                        </button>
                      </li>
                    )
                  }
                  return (
                    <li
                      key={`${step.step_order}-${step.concept_slug}`}
                      data-testid={`plumi-step-${step.step_order}`}
                      className="w-full px-3 py-2.5 rounded-2xl border border-outline-variant/80 bg-surface-container-low/80 text-left text-xs flex items-start gap-2.5 text-on-surface-variant"
                    >
                      <span className="w-5 h-5 mt-0.5 rounded-full font-mono text-[10px] font-bold flex items-center justify-center shrink-0 bg-surface-bright border border-outline-variant text-outline">
                        {step.step_order}
                      </span>
                      <span className="min-w-0 flex-1 space-y-0.5">
                        <span className="block font-medium leading-snug break-words whitespace-normal">
                          {step.title}
                        </span>
                        <span className="block text-[11px] font-mono text-outline">
                          Mở khóa sau bước {step.step_order - 1} · {stepModeLabel}
                        </span>
                      </span>
                      <Lock className="w-3.5 h-3.5 mt-1 text-outline shrink-0" weight="regular" aria-hidden="true" />
                    </li>
                  )
                })}
              </ol>
            </div>
          )}

          {showDecisionFactors && (
            <div className="pt-1">
              <button
                type="button"
                data-testid="plumi-why-toggle-btn"
                aria-expanded={whyOpen}
                onClick={() => setWhyOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 -ml-2.5 rounded-lg text-xs font-semibold text-primary hover:bg-primary-container/50 transition-colors cursor-pointer"
              >
                <span>Vì sao Plumi chọn bước này?</span>
                {whyOpen ? (
                  <CaretUp className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <CaretDown className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>
              {whyOpen && (
                <ul
                  data-testid="plumi-why-factors-list"
                  className="mt-2 rounded-2xl border border-outline-variant bg-surface-container-low p-3 text-xs text-on-surface-variant space-y-1.5"
                >
                  {factors.map((f, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-primary mt-1.5 shrink-0" />
                      <span className="leading-relaxed break-words whitespace-normal">{f}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {scenarioId === 'pre_placement' && action && (
            <button
              type="button"
              data-testid="plumi-skip-placement-btn"
              onClick={() => {
                onClose()
                onSkipPlacement?.(
                  scenario.isSeAdaptive ? 'se_adaptive' : (action.target_domain_slug ?? domainSlug),
                )
                onNavigateNextStep(
                  action.concept_slug,
                  action.learning_mode,
                  action.target_domain_slug ?? domainSlug,
                )
              }}
              className="w-full px-3.5 py-2.5 rounded-2xl border border-outline-variant bg-surface-container-low hover:border-brand text-left text-xs text-on-surface cursor-pointer transition-colors"
            >
              <span className="block text-[11px] font-semibold text-primary">
                Hoặc bỏ qua định vị, học ngay từ Tầng 1
              </span>
              <span className="block font-medium leading-snug break-words whitespace-normal">{action.title}</span>
            </button>
          )}

          {scenarioId === 'locked_other_goal' && onRequestSwitchGoal && (
            <button
              type="button"
              data-testid="plumi-switch-to-viewed-domain-btn"
              onClick={() => {
                onClose()
                onRequestSwitchGoal(domainSlug)
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-2xl border border-outline-variant bg-surface-container-low hover:border-brand text-xs font-medium text-on-surface cursor-pointer transition-colors"
            >
              <Target className="w-3.5 h-3.5 text-primary shrink-0" weight="regular" aria-hidden="true" />
              <span>Đổi sang học nhánh này</span>
            </button>
          )}

          {alternativeAction && (
            <button
              type="button"
              data-testid="plumi-alt-action-btn"
              onClick={() => {
                onClose()
                onNavigateNextStep(
                  alternativeAction.concept_slug,
                  alternativeAction.learning_mode,
                  alternativeAction.target_domain_slug ?? domainSlug,
                )
              }}
              className="w-full px-3.5 py-2.5 rounded-2xl border border-outline-variant bg-surface-container-low hover:border-brand text-left text-xs text-on-surface cursor-pointer transition-colors"
            >
              <span className="block text-[11px] font-semibold text-on-surface-variant">
                Đổi nhịp sang · {PLUMI_MODE_LABELS[alternativeAction.learning_mode] ?? alternativeAction.learning_mode}
              </span>
              <span className="block font-medium leading-snug break-words whitespace-normal">
                {alternativeAction.title}
              </span>
            </button>
          )}
        </div>

        {/* 3. Clean Pinned Footer (single primary CTA + compact utility link) */}
        <div className="shrink-0 px-4 py-3 border-t border-outline-variant/70 bg-surface-container-low/40 space-y-1.5">
          <SlideActionButton
            variant="brand"
            testId="plumi-primary-cta-btn"
            onClick={onPrimaryAction}
            className="w-full py-2.5 px-4 text-xs"
          >
            {primaryCtaLabel}
          </SlideActionButton>

          {scenarioId === 'se_phase1_completed' && action && (
            <button
              type="button"
              data-testid="plumi-continue-se-adaptive-btn"
              onClick={() => {
                onClose()
                onNavigateNextStep(
                  action.concept_slug,
                  action.learning_mode,
                  action.target_domain_slug ?? domainSlug,
                )
              }}
              className="w-full py-1.5 px-3 rounded-full border border-outline-variant bg-surface-bright hover:border-brand text-center text-xs font-semibold text-on-surface cursor-pointer transition-colors"
            >
              Tiếp tục trên SE Toàn diện
            </button>
          )}

          {showSnooze && (
            <button
              type="button"
              data-testid="plumi-snooze-btn"
              disabled={snoozing}
              onClick={onSnooze}
              className="w-full inline-flex items-center justify-center gap-1.5 py-1 text-xs font-medium text-on-surface-variant hover:text-on-surface cursor-pointer disabled:opacity-50"
            >
              <Clock className="w-3.5 h-3.5 shrink-0" weight="regular" aria-hidden="true" />
              <span>{snoozing ? 'Đang hoãn...' : 'Để sau (24h)'}</span>
            </button>
          )}

          {isFocus && activeView !== 'onboarding_discover' && (
            <button
              type="button"
              data-testid="plumi-focus-exit-roadmap-btn"
              onClick={() => {
                onClose()
                onOpenRoadmap(scenario.isSeAdaptive ? 'se_adaptive' : domainSlug)
              }}
              className="w-full py-1 text-center text-xs font-medium text-on-surface-variant hover:text-ai-ink cursor-pointer"
            >
              Về bản đồ lộ trình
            </button>
          )}

          {(scenarioId === 'completed' || activeView === 'onboarding_discover' || (activeView !== 'domains' && !isFocus)) && (
            <button
              type="button"
              onClick={() => {
                onClose()
                onOpenHub()
              }}
              className="w-full py-1 text-center text-xs font-medium text-on-surface-variant hover:text-ai-ink cursor-pointer"
            >
              {scenarioId === 'completed' ? 'Xem tất cả chuyên ngành' : 'Về Trung tâm Học tập'}
            </button>
          )}
        </div>
      </section>
    </div>
  )

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content
}
