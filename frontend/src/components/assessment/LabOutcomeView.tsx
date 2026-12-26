import { ArrowLeft, Map as MapIcon } from 'lucide-react'
import type { UnlockedConceptRef, UpdatedCompetencyOut } from '../../types'
import { SlideActionButton } from '../ui/SlideActionButton'
import { QuickZpdFeedbackBar } from '../learner/QuickZpdFeedbackBar'
import { TopicCompletionCard } from '../learner/TopicCompletionCard'

interface LabOutcomeViewProps {
  domainSlug?: string
  recDomainSlug?: string
  conceptTitle: string
  attemptId: string
  competency: UpdatedCompetencyOut
  unlockedConcepts?: UnlockedConceptRef[]
  pathCompleted?: boolean
  phase1Completed?: boolean
  onBackToWorkspace: () => void
  onOpenConcept?: (conceptSlug: string) => void
  onBackToRoadmap: () => void
  onChooseNextGoal?: () => void
  onOpenHub?: () => void
  onNavigateNextStep?: (conceptSlug: string, mode: string, targetDomainSlug?: string) => void
  onProgressMutated?: () => void
}

/**
 * Single cohesive inline outcome view after Thực hành Lab passes (no nested duplicate headers).
 */
export function LabOutcomeView({
  conceptTitle,
  attemptId,
  competency,
  unlockedConcepts = [],
  pathCompleted = false,
  phase1Completed = false,
  onBackToWorkspace,
  onOpenConcept,
  onBackToRoadmap,
  onChooseNextGoal,
  onOpenHub,
  onProgressMutated,
}: LabOutcomeViewProps) {
  return (
    <div
      data-testid="lab-outcome-view"
      className="pl-step-enter max-w-3xl mx-auto w-full space-y-4"
    >
      <TopicCompletionCard
        eyebrowLabel="Hoàn thành Thực hành Lab"
        conceptTitle={conceptTitle}
        masteryNorm={competency.depth_level_norm}
        stabilityDays={competency.stability_s}
        nextReviewDueAt={competency.next_review_due_at}
        unlockedConcepts={unlockedConcepts}
        pathCompleted={pathCompleted}
        phase1Completed={phase1Completed}
        hideBackButton
        onOpenConcept={onOpenConcept}
        onBackToRoadmap={onBackToRoadmap}
        onChooseNextGoal={onChooseNextGoal}
        onOpenHub={onOpenHub}
        footerSlot={
          <div className="pt-2 border-t border-outline-variant/60 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2.5">
            <button
              type="button"
              data-testid="back-to-lab-workspace-btn"
              aria-label="Xem lại bài làm & Console"
              title="Xem lại bài làm & Console"
              onClick={onBackToWorkspace}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full border border-outline-variant bg-surface-bright hover:border-brand text-xs sm:text-sm font-semibold text-on-surface transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Xem lại bài làm</span>
            </button>
            <SlideActionButton
              testId="lab-outcome-back-roadmap-btn"
              onClick={onBackToRoadmap}
              leadingIcon={<MapIcon className="w-4 h-4" aria-hidden="true" />}
              className="w-full sm:w-auto px-5 py-2.5 text-xs sm:text-sm"
            >
              Về bản đồ lộ trình
            </SlideActionButton>
          </div>
        }
      />

      <QuickZpdFeedbackBar
        attemptId={attemptId}
        allowSkip
        compact
        onResolved={() => onProgressMutated?.()}
      />
    </div>
  )
}
