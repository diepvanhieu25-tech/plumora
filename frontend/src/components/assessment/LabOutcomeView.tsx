import { ArrowLeft, CheckCircle2 } from 'lucide-react'
import type { UnlockedConceptRef, UpdatedCompetencyOut } from '../../types'
import { AdaptiveNextStepCard } from '../learner/AdaptiveNextStepCard'
import { QuickZpdFeedbackBar } from '../learner/QuickZpdFeedbackBar'
import { TopicCompletionCard } from '../learner/TopicCompletionCard'

interface LabOutcomeViewProps {
  domainSlug: string
  conceptTitle: string
  attemptId: string
  competency: UpdatedCompetencyOut
  unlockedConcepts?: UnlockedConceptRef[]
  onBackToWorkspace: () => void
  onOpenConcept?: (conceptSlug: string) => void
  onBackToRoadmap: () => void
  onOpenHub?: () => void
  onNavigateNextStep?: (conceptSlug: string, mode: string) => void
}

/**
 * Full-page inline outcome view replacing popup modals after Thực hành Lab passes.
 */
export function LabOutcomeView({
  domainSlug,
  conceptTitle,
  attemptId,
  competency,
  unlockedConcepts = [],
  onBackToWorkspace,
  onOpenConcept,
  onBackToRoadmap,
  onOpenHub,
  onNavigateNextStep,
}: LabOutcomeViewProps) {
  return (
    <div
      data-testid="lab-outcome-view"
      className="pl-step-enter max-w-3xl mx-auto w-full rounded-xl border border-outline-variant border-l-[3px] border-l-primary bg-surface-bright p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <CheckCircle2 className="w-5 h-5 text-primary shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <h2 className="text-base font-semibold text-on-surface">
              Hoàn thành Thực hành Lab · Mastery {Math.round(competency.depth_level_norm * 100)}%
            </h2>
            <p className="text-xs text-on-surface-variant mt-0.5">
              {conceptTitle} · Mức {competency.depth_label} · Kết quả đã được ghi nhận vào lộ trình
            </p>
          </div>
        </div>

        <button
          type="button"
          data-testid="back-to-lab-workspace-btn"
          onClick={onBackToWorkspace}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-outline-variant bg-surface-bright hover:border-brand text-xs font-medium text-on-surface transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Quay lại bài làm &amp; Console</span>
        </button>
      </div>

      <TopicCompletionCard
        conceptTitle={conceptTitle}
        masteryNorm={competency.depth_level_norm}
        stabilityDays={competency.stability_s}
        nextReviewDueAt={competency.next_review_due_at}
        unlockedConcepts={unlockedConcepts}
        onOpenConcept={onOpenConcept}
        onBackToRoadmap={onBackToRoadmap}
        onOpenHub={onOpenHub}
      />

      <QuickZpdFeedbackBar attemptId={attemptId} allowSkip />

      <AdaptiveNextStepCard
        domainSlug={domainSlug}
        onAction={(slug, mode) => {
          if (onNavigateNextStep) {
            onNavigateNextStep(slug, mode)
          } else {
            onBackToRoadmap()
          }
        }}
      />
    </div>
  )
}
