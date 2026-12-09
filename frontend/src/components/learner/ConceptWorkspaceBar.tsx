import { ArrowLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { ConceptJourneyStepper } from './ConceptJourneyStepper'

export interface ConceptWorkspaceBarProps {
  backLabel: string
  onBack: () => void
  domainTitle: string
  conceptLabel: string
  currentStep: 'playbook' | 'depth_probe' | 'engineering_lab'
  playbookCompleted?: boolean
  depthNorm?: number
  highestVerifiedTier?: number
  hasCodeChallenge?: boolean
  showStepper?: boolean
  onSelectStep?: (step: 'playbook' | 'depth_probe' | 'engineering_lab') => void
  readingProgress?: number
  rightSlot?: ReactNode
}

export function ConceptWorkspaceBar({
  backLabel,
  onBack,
  domainTitle,
  conceptLabel,
  currentStep,
  playbookCompleted = false,
  depthNorm = 0,
  highestVerifiedTier = 0,
  hasCodeChallenge = true,
  showStepper = true,
  onSelectStep,
  readingProgress,
  rightSlot,
}: ConceptWorkspaceBarProps) {
  return (
    <div className="relative py-2.5 border-b border-outline-variant flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-surface-bright border border-outline-variant hover:border-primary text-xs font-semibold text-on-surface cursor-pointer transition-colors shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{backLabel}</span>
        </button>

        <div className="hidden md:flex items-center gap-1.5 text-xs text-outline min-w-0">
          <span className="truncate max-w-[140px]">{domainTitle}</span>
          <span>/</span>
          <span className="font-semibold text-on-surface truncate max-w-[200px]">
            {conceptLabel}
          </span>
        </div>
      </div>

      {showStepper && (
        <ConceptJourneyStepper
          variant="inline"
          currentStep={currentStep}
          playbookCompleted={playbookCompleted}
          depthNorm={depthNorm}
          highestVerifiedTier={highestVerifiedTier}
          hasCodeChallenge={hasCodeChallenge}
          onSelectStep={onSelectStep}
        />
      )}

      {rightSlot && <div className="flex flex-wrap items-center gap-2 shrink-0">{rightSlot}</div>}

      {typeof readingProgress === 'number' && (
        <div
          aria-hidden="true"
          className="absolute left-0 right-0 -bottom-[1px] h-[2px] bg-surface-container overflow-hidden"
        >
          <div
            className="h-full bg-primary transition-[width] duration-150"
            style={{ width: `${Math.round(Math.max(0.04, Math.min(1, readingProgress)) * 100)}%` }}
          />
        </div>
      )}
    </div>
  )
}
