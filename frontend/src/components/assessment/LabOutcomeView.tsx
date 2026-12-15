import { ArrowLeft, CheckCircle2, Map as MapIcon } from 'lucide-react'
import type { UnlockedConceptRef, UpdatedCompetencyOut } from '../../types'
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
 * Full-page inline outcome view replacing popup modals after Thực hành Lab passes.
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
      className="pl-step-enter max-w-3xl mx-auto w-full rounded-xl border border-outline-variant border-l-[3px] border-l-primary bg-surface-bright p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-on-surface flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
            <span>
              Hoàn thành Thực hành Lab · Mastery {Math.round(competency.depth_level_norm * 100)}%
            </span>
          </h2>
          <p className="text-xs text-on-surface-variant mt-0.5">
            {conceptTitle} · Mức {competency.depth_label} · Kết quả đã được ghi nhận vào lộ trình
          </p>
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
        hideBackButton
        onOpenConcept={onOpenConcept}
        onBackToRoadmap={onBackToRoadmap}
        onOpenHub={onOpenHub}
      />

      <QuickZpdFeedbackBar
        attemptId={attemptId}
        allowSkip
        compact
        onResolved={() => onProgressMutated?.()}
      />

      {/* Outcome Footer Action Bar */}
      <div className="pt-2 border-t border-outline-variant flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          data-testid="lab-outcome-back-roadmap-btn"
          onClick={onBackToRoadmap}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-outline-variant bg-surface-bright hover:border-brand text-xs sm:text-sm font-semibold text-on-surface cursor-pointer transition-colors"
        >
          <MapIcon className="w-4 h-4 text-primary" aria-hidden="true" />
          <span>Quay lại lộ trình</span>
        </button>
        {onOpenHub && (
          <button
            type="button"
            onClick={onOpenHub}
            className="text-xs font-medium text-on-surface-variant hover:text-on-surface cursor-pointer"
          >
            Chọn chuyên ngành khác
          </button>
        )}
      </div>
    </div>
  )
}
