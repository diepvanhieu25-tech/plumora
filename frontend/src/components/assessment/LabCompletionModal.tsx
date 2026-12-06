import { useEffect } from 'react'
import { Award, X } from 'lucide-react'
import type { UnlockedConceptRef, UpdatedCompetencyOut } from '../../types'
import { AdaptiveNextStepCard } from '../learner/AdaptiveNextStepCard'
import { QuickZpdFeedbackBar } from '../learner/QuickZpdFeedbackBar'
import { TopicCompletionCard } from '../learner/TopicCompletionCard'

interface LabCompletionModalProps {
  isOpen: boolean
  onClose: () => void
  domainSlug: string
  conceptTitle: string
  attemptId: string
  competency: UpdatedCompetencyOut
  unlockedConcepts?: UnlockedConceptRef[]
  onOpenConcept?: (conceptSlug: string) => void
  onBackToRoadmap: () => void
  onOpenHub?: () => void
  onNavigateNextStep?: (conceptSlug: string, mode: string) => void
}

export function LabCompletionModal({
  isOpen,
  onClose,
  domainSlug,
  conceptTitle,
  attemptId,
  competency,
  unlockedConcepts = [],
  onOpenConcept,
  onBackToRoadmap,
  onOpenHub,
  onNavigateNextStep,
}: LabCompletionModalProps) {
  useEffect(() => {
    if (!isOpen) return
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  if (!isOpen) return null

  return (
    <div
      data-testid="lab-completion-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lab-completion-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose()
        }
      }}
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-outline-variant bg-surface-bright shadow-2xl">
        <div className="px-5 py-4 border-b border-outline-variant bg-primary-container/45 flex items-center justify-between gap-3 sticky top-0 z-10 backdrop-blur-xs">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-primary text-on-primary flex items-center justify-center shrink-0">
              <Award className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h2 id="lab-completion-title" className="text-sm sm:text-base font-bold text-on-surface">
                Chúc mừng! Hoàn thành Engineering Lab
              </h2>
              <p className="text-xs text-on-surface-variant">
                {conceptTitle} · Mastery {Math.round(competency.depth_level_norm * 100)}% (
                {competency.depth_label})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng thông báo hoàn thành"
            data-testid="lab-completion-close-btn"
            className="p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <TopicCompletionCard
            conceptTitle={conceptTitle}
            masteryNorm={competency.depth_level_norm}
            stabilityDays={competency.stability_s}
            nextReviewDueAt={competency.next_review_due_at}
            unlockedConcepts={unlockedConcepts}
            onOpenConcept={(slug) => {
              onClose()
              onOpenConcept?.(slug)
            }}
            onBackToRoadmap={() => {
              onClose()
              onBackToRoadmap()
            }}
            onOpenHub={
              onOpenHub
                ? () => {
                    onClose()
                    onOpenHub()
                  }
                : undefined
            }
          />

          <QuickZpdFeedbackBar attemptId={attemptId} allowSkip />

          <AdaptiveNextStepCard
            domainSlug={domainSlug}
            onAction={(slug, mode) => {
              onClose()
              if (onNavigateNextStep) {
                onNavigateNextStep(slug, mode)
              } else {
                onBackToRoadmap()
              }
            }}
          />
        </div>
      </div>
    </div>
  )
}
