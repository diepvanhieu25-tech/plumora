import { useState } from 'react'
import {
  ArrowRight,
  ArrowRightLeft,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Lock,
  Sparkles,
  Target,
  X,
} from 'lucide-react'
import type { ActiveView, V2RecommendationResponse } from '../../types'
import { getDomainDisplayName } from '../../utils/learningUiFormatters'
import { PLUMI_MODE_LABELS, type PlumiScenarioModel } from '../../utils/plumiScenarios'

interface PlumiPopoverContentProps {
  activeView: ActiveView
  domainSlug: string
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
  onSnooze: () => void
}

const FOCUS_STAGES: Array<{ stage: 1 | 2 | 3; label: string }> = [
  { stage: 1, label: '1. Lý thuyết' },
  { stage: 2, label: '2. 5 tầng' },
  { stage: 3, label: '3. Lab' },
]

export function PlumiPopoverContent({
  activeView,
  domainSlug,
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

  return (
    <section
      role="dialog"
      aria-label="Trợ lý điều phối lộ trình Plumi"
      data-testid="plumi-companion-popover"
      data-scenario={scenarioId}
      className={`fixed right-3 left-3 sm:left-auto sm:right-5 sm:w-[392px] rounded-2xl border border-outline-variant bg-surface-bright shadow-xl overflow-hidden text-on-surface flex flex-col ${
        isFocus
          ? 'bottom-20 max-h-[min(560px,calc(100dvh-160px))]'
          : 'bottom-24 sm:bottom-28 max-h-[min(610px,calc(100dvh-192px))]'
      }`}
    >
      {/* 1. Fixed Header (distinct identity: Plumi Route Orchestrator vs AI Grader Tutor) */}
      <div className="px-4 py-3 bg-brand text-on-brand flex items-center justify-between gap-2 border-b border-brand-border shrink-0">
        <div className="min-w-0">
          <p className="text-xs font-semibold flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-accent shrink-0" aria-hidden="true" />
            <span>Plumi · Điều phối lộ trình</span>
          </p>
          <p className="text-[11px] text-on-brand-muted truncate">
            {isFocus
              ? `${statusCaption} · Gia sư AI chấm bài nằm trong khung bài làm`
              : statusCaption}
          </p>
        </div>
        <button
          type="button"
          data-testid="plumi-popover-close-btn"
          onClick={onClose}
          aria-label="Đóng bảng dẫn đường Plumi"
          className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-on-brand-muted hover:text-on-brand hover:bg-brand-soft cursor-pointer shrink-0 transition-colors"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* 2. Scrollable Scenario Body (Zero ellipsis cutting on Vietnamese text) */}
      <div className="flex-1 min-h-0 p-4 space-y-3 overflow-y-auto overscroll-contain">
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="px-2.5 py-0.5 rounded-md bg-surface-container-low border border-outline-variant font-medium text-on-surface break-words">
            {goalSummary}
          </span>
          {isFatigued && (
            <span className="px-2 py-0.5 rounded-md bg-ai-sunlit-bg border border-ai-sunlit-border text-ai-sunlit-text font-medium">
              Đang giảm tải ZPD
            </span>
          )}
          {needsReviewCount > 0 && (
            <span className="px-2 py-0.5 rounded-md bg-ai-sunlit-bg border border-ai-sunlit-border text-ai-sunlit-text font-medium">
              {needsReviewCount} đến hạn ôn
            </span>
          )}
        </div>

        {/* Focus Mode 3-stage progress bar (#8a) */}
        {isFocus && focusStageIndex && (
          <div data-testid="plumi-focus-stages" className="grid grid-cols-3 gap-1.5 text-[11px]">
            {FOCUS_STAGES.map((st) => {
              const isCurrent = st.stage === focusStageIndex
              const isDone = st.stage < focusStageIndex
              return (
                <span
                  key={st.stage}
                  className={`px-2 py-1.5 rounded-lg border text-center font-medium ${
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

        {/* Headline & Guidance */}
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

        {/* Scenario #6: Gentle Fit Advisor Pivot Suggestion */}
        {pivotReason && (
          <div
            data-testid="plumi-pivot-card"
            className="rounded-xl border border-ai-sunlit-border bg-ai-sunlit-bg/85 p-3 space-y-2 text-xs"
          >
            <p className="font-semibold text-on-surface flex items-center gap-1.5">
              <ArrowRightLeft className="w-3.5 h-3.5 text-tertiary shrink-0" aria-hidden="true" />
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
                className="w-full px-3 py-2 rounded-lg bg-surface-bright hover:border-brand border border-outline-variant text-xs font-semibold text-on-surface text-left flex items-center justify-between gap-2 cursor-pointer transition-colors"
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

        {/* Scenario #7: SE Adaptive Cross-Domain Priority Notice */}
        {seCrossDomainAction && seCrossDomainAction.target_domain_slug && (
          <div
            data-testid="plumi-se-cross-domain-card"
            className="rounded-xl border border-primary/30 bg-primary-container/40 p-3 space-y-1.5 text-xs"
          >
            <p className="font-semibold text-primary">
              Ưu tiên SE Toàn diện · nhánh {getDomainDisplayName(seCrossDomainAction.target_domain_slug)}
            </p>
            <p className="text-on-surface leading-snug break-words whitespace-normal">
              {seCrossDomainAction.title}
            </p>
          </div>
        )}

        {/* Scenario #9: Completed 100% Next Track Card */}
        {scenarioId === 'completed' && nextTrack && (
          <div
            data-testid="plumi-next-track-card"
            className="rounded-xl border border-primary/30 bg-primary-container/40 p-3 space-y-1.5 text-xs"
          >
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-primary">
              <span>Đề xuất lộ trình kế tiếp</span>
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

        {/* 3-Step DAG Lookahead (#1 clickable; #2/#3 read-only locked) */}
        {showPlannedSteps && (
          <div className="space-y-1.5 pt-2.5 border-t border-outline-variant/70" data-testid="plumi-planned-steps">
            <p className="text-[11px] font-semibold text-on-surface-variant flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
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
                        className="w-full px-3 py-2 rounded-lg border bg-primary-container/55 hover:bg-primary-container/80 border-primary/40 text-left text-xs flex items-start gap-2.5 transition-colors cursor-pointer text-on-surface"
                      >
                        <span className="w-5 h-5 mt-0.5 rounded font-mono text-[10px] font-bold flex items-center justify-center shrink-0 bg-primary text-on-primary">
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
                    className="w-full px-3 py-2 rounded-lg border border-outline-variant/80 bg-surface-container-low/80 text-left text-xs flex items-start gap-2.5 text-on-surface-variant"
                  >
                    <span className="w-5 h-5 mt-0.5 rounded font-mono text-[10px] font-bold flex items-center justify-center shrink-0 bg-surface-bright border border-outline-variant text-outline">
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
                    <Lock className="w-3.5 h-3.5 mt-1 text-outline shrink-0" aria-hidden="true" />
                  </li>
                )
              })}
            </ol>
          </div>
        )}

        {/* Collapsible Plain-Vietnamese Rationale */}
        {showDecisionFactors && (
          <div className="pt-1">
            <button
              type="button"
              data-testid="plumi-why-toggle-btn"
              aria-expanded={whyOpen}
              onClick={() => setWhyOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline cursor-pointer"
            >
              <span>Vì sao Plumi chọn bước này?</span>
              {whyOpen ? (
                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>
            {whyOpen && (
              <ul
                data-testid="plumi-why-factors-list"
                className="mt-2 rounded-xl border border-outline-variant bg-surface-container-low p-3 text-xs text-on-surface-variant space-y-1.5"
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
      </div>

      {/* 3. Pinned Actions Footer (always visible without clipping body top lines) */}
      <div className="shrink-0 max-h-[38%] overflow-y-auto px-4 py-3 border-t border-outline-variant/70 bg-surface-container-low/40 space-y-1.5">
          <button
            type="button"
            data-testid="plumi-primary-cta-btn"
            onClick={onPrimaryAction}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-brand hover:bg-brand-soft text-on-brand text-xs font-semibold transition-colors cursor-pointer"
          >
            <span>{primaryCtaLabel}</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          </button>

          {scenarioId === 'pre_placement' && action && (
            <button
              type="button"
              data-testid="plumi-skip-placement-btn"
              onClick={() => {
                onClose()
                onNavigateNextStep(
                  action.concept_slug,
                  action.learning_mode,
                  action.target_domain_slug ?? domainSlug,
                )
              }}
              className="w-full px-3 py-2 rounded-xl border border-outline-variant bg-surface-container-low hover:border-brand text-left text-xs text-on-surface cursor-pointer transition-colors"
            >
              <span className="block text-[11px] font-semibold text-primary">Hoặc học ngay từ Tầng 1</span>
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
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-outline-variant bg-surface-container-low hover:border-brand text-xs font-medium text-on-surface cursor-pointer transition-colors"
            >
              <Target className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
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
              className="w-full px-3 py-2 rounded-xl border border-outline-variant bg-surface-container-low hover:border-brand text-left text-xs text-on-surface cursor-pointer transition-colors"
            >
              <span className="block text-[11px] font-semibold text-on-surface-variant">
                Đổi nhịp sang · {PLUMI_MODE_LABELS[alternativeAction.learning_mode] ?? alternativeAction.learning_mode}
              </span>
              <span className="block font-medium leading-snug break-words whitespace-normal">
                {alternativeAction.title}
              </span>
            </button>
          )}

          {showSnooze && (
            <button
              type="button"
              data-testid="plumi-snooze-btn"
              disabled={snoozing}
              onClick={onSnooze}
              className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium text-on-surface-variant hover:text-on-surface cursor-pointer disabled:opacity-50"
            >
              <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{snoozing ? 'Đang hoãn...' : 'Để sau (24h)'}</span>
            </button>
          )}

          {(scenarioId === 'completed' || (activeView !== 'domains' && !isFocus)) && (
            <button
              type="button"
              onClick={() => {
                onClose()
                onOpenHub()
              }}
              className="w-full py-1 text-center text-xs font-medium text-on-surface-variant hover:text-primary cursor-pointer"
            >
              {scenarioId === 'completed' ? 'Xem tất cả chuyên ngành' : 'Về Trung tâm Học tập'}
            </button>
          )}
      </div>
    </section>
  )
}
