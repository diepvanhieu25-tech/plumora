import { ArrowLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { ConceptJourneyStepper } from './ConceptJourneyStepper'

export interface ConceptWorkspaceBarProps {
  backLabel: string
  backAriaLabel?: string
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
  rightSlot?: ReactNode
}

export function ConceptWorkspaceBar({
  backLabel,
  backAriaLabel,
  onBack,
  currentStep,
  playbookCompleted = false,
  depthNorm = 0,
  highestVerifiedTier = 0,
  hasCodeChallenge = true,
  showStepper = true,
  onSelectStep,
  rightSlot,
}: ConceptWorkspaceBarProps) {
  return (
    <div className="relative py-2.5 border-b border-outline-variant/80 flex flex-wrap items-center justify-between gap-3">
      <button
        type="button"
        onClick={onBack}
        aria-label={backAriaLabel ?? backLabel}
        title={backAriaLabel ?? backLabel}
        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-surface-container-low hover:bg-surface-container border border-outline-variant text-xs font-semibold text-on-surface cursor-pointer transition-colors shrink-0"
      >
        <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
        <span>{backLabel}</span>
      </button>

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
    </div>
  )
}
