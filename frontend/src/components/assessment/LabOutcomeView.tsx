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
  onBackToWorkspace: () => void
  onOpenConcept?: (conceptSlug: string) => void
  onBackToRoadmap: () => void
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
  onBackToWorkspace,
  onOpenConcept,
  onBackToRoadmap,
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
        hideBackButton
        onOpenConcept={onOpenConcept}
        onBackToRoadmap={onBackToRoadmap}
        onOpenHub={onOpenHub}
        headerAction={
          <button
            type="button"
            data-testid="back-to-lab-workspace-btn"
            aria-label="Quay lại bài làm & Console"
            title="Quay lại bài làm & Console"
            onClick={onBackToWorkspace}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-outline-variant bg-surface-bright hover:border-brand text-xs font-semibold text-on-surface transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Quay lại</span>
          </button>
        }
        footerSlot={
          <div className="pt-1 flex flex-wrap items-center justify-between gap-3">
            <SlideActionButton
              testId="lab-outcome-back-roadmap-btn"
              onClick={onBackToRoadmap}
              leadingIcon={<MapIcon className="w-4 h-4" aria-hidden="true" />}
              className="px-5 py-2.5 text-xs sm:text-sm"
            >
              Quay lại lộ trình
            </SlideActionButton>
            {onOpenHub && (
              <button
                type="button"
                onClick={onOpenHub}
                className="text-xs font-medium text-on-surface-variant hover:text-on-surface underline underline-offset-4 cursor-pointer"
              >
                Chọn chuyên ngành khác
              </button>
            )}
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
