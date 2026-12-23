import { BookOpen, CheckCircle2, Code2, Lock, ShieldCheck } from 'lucide-react'

interface ConceptJourneyStepperProps {
  currentStep: 'playbook' | 'depth_probe' | 'engineering_lab'
  playbookCompleted?: boolean
  depthNorm?: number
  highestVerifiedTier?: number
  hasCodeChallenge?: boolean
  variant?: 'card' | 'inline'
  onSelectStep?: (step: 'playbook' | 'depth_probe' | 'engineering_lab') => void
}

export function ConceptJourneyStepper({
  currentStep,
  playbookCompleted = false,
  depthNorm = 0,
  highestVerifiedTier = 0,
  hasCodeChallenge = true,
  variant = 'card',
  onSelectStep,
}: ConceptJourneyStepperProps) {
  const probeUnlocked = playbookCompleted || depthNorm >= 0.25 || currentStep !== 'playbook'
  const labUnlocked =
    (depthNorm >= 0.75 && highestVerifiedTier >= 5) || currentStep === 'engineering_lab'

  const steps = [
    {
      id: 'playbook' as const,
      num: 1,
      label: 'Lý thuyết',
      done: playbookCompleted || depthNorm >= 0.25,
      unlocked: true,
      icon: BookOpen,
    },
    {
      id: 'depth_probe' as const,
      num: 2,
      label: 'Đào sâu 5 tầng',
      done: depthNorm >= 0.75 && highestVerifiedTier >= 5,
      unlocked: probeUnlocked,
      icon: ShieldCheck,
    },
    ...(hasCodeChallenge
      ? [
          {
            id: 'engineering_lab' as const,
            num: 3,
            label: 'Thực hành Lab',
            done: depthNorm >= 1.0,
            unlocked: labUnlocked,
            icon: Code2,
          },
        ]
      : []),
  ]

  const currentIdx = steps.findIndex((s) => s.id === currentStep)

  if (variant === 'inline') {
    return (
      <nav aria-label="Tiến trình 3 bước của chủ đề" data-testid="concept-journey-stepper">
        <ol className="inline-flex flex-wrap items-center">
          {steps.map((step, idx) => {
            const isCurrent = step.id === currentStep
            const clickable = Boolean(onSelectStep && step.unlocked && !isCurrent)

            return (
              <li key={step.id} className="inline-flex items-center">
                <button
                  type="button"
                  disabled={!clickable}
                  aria-current={isCurrent ? 'step' : undefined}
                  onClick={() => clickable && onSelectStep?.(step.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs transition-colors whitespace-nowrap ${
                    isCurrent
                      ? 'bg-surface-bright border border-brand/35 text-on-surface font-semibold shadow-2xs'
                      : step.done
                        ? 'bg-transparent text-primary font-medium'
                        : 'bg-transparent text-outline font-medium'
                  } ${clickable ? 'cursor-pointer hover:text-on-surface' : 'cursor-default'}`}
                >
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center font-mono text-[11px] font-bold shrink-0 transition-colors ${
                      isCurrent || step.done
                        ? 'bg-brand text-on-brand'
                        : 'bg-surface-container-low border border-outline-variant text-outline'
                    }`}
                  >
                    {step.done && !isCurrent ? (
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : !step.unlocked ? (
                      <Lock className="w-3 h-3" aria-hidden="true" />
                    ) : (
                      step.num
                    )}
                  </span>
                  <span>{step.label}</span>
                </button>
                {idx < steps.length - 1 && (
                  <span
                    aria-hidden="true"
                    data-testid={`concept-stepper-connector-${step.id}`}
                    className={`mx-1.5 sm:mx-2 h-0.5 w-5 sm:w-8 rounded-full transition-colors ${
                      step.done || idx < currentIdx ? 'bg-brand' : 'bg-outline-variant'
                    }`}
                  />
                )}
              </li>
            )
          })}
        </ol>
      </nav>
    )
  }

  return (
    <nav
      aria-label="Tiến trình 3 bước của chủ đề"
      data-testid="concept-journey-stepper"
      className="bg-surface-bright rounded-xl border border-outline-variant px-4 py-3"
    >
      <ol className="flex flex-wrap items-center gap-2 sm:gap-3">
        {steps.map((step, idx) => {
          const isCurrent = step.id === currentStep
          const Icon = step.icon
          const clickable = Boolean(onSelectStep && step.unlocked && !isCurrent)

          return (
            <li key={step.id} className="flex items-center gap-2 sm:gap-3 flex-1 min-w-[160px]">
              <button
                type="button"
                disabled={!clickable}
                onClick={() => clickable && onSelectStep?.(step.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left transition-colors ${
                  isCurrent
                    ? 'bg-primary-container/50 border border-primary/40 text-on-primary-container'
                    : step.done
                      ? 'bg-surface-container-low text-on-surface hover:bg-primary-container/25'
                      : 'bg-surface-container-low/60 text-on-surface-variant opacity-75'
                } ${clickable ? 'cursor-pointer' : 'cursor-default'}`}
              >
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-mono font-bold shrink-0 ${
                    isCurrent
                      ? 'bg-primary text-on-primary'
                      : step.done
                        ? 'bg-primary/15 text-primary'
                        : 'bg-surface-container-high text-outline'
                  }`}
                >
                  {step.done && !isCurrent ? (
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : !step.unlocked ? (
                    <Lock className="w-3 h-3" aria-hidden="true" />
                  ) : (
                    step.num
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <span className="text-xs font-bold block truncate">{step.label}</span>
                  <span className="text-[10px] text-on-surface-variant block">
                    {isCurrent
                      ? 'Đang thực hiện'
                      : step.done
                        ? 'Đã đạt chuẩn'
                        : step.unlocked
                          ? 'Sẵn sàng'
                          : 'Đạt Tầng 5 (75%)'}
                  </span>
                </div>
                <Icon className="w-3.5 h-3.5 shrink-0 opacity-60 hidden sm:block" aria-hidden="true" />
              </button>
              {idx < steps.length - 1 && (
                <span
                  aria-hidden="true"
                  data-testid={`concept-stepper-connector-${step.id}`}
                  className={`hidden md:block w-5 sm:w-7 h-0.5 rounded-full shrink-0 transition-colors ${
                    step.done || idx < currentIdx ? 'bg-brand' : 'bg-outline-variant'
                  }`}
                />
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
