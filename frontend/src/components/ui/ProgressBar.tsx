export interface ProgressSegment {
  ratio: number
  colorClass: string
  title?: string
}

interface ProgressBarProps {
  ratio?: number
  colorClass?: string
  segments?: ProgressSegment[]
  trackClass?: string
  heightClass?: string
  ariaLabel?: string
}

/**
 * GPU-accelerated horizontal progress bar using `transform: scaleX(...)`.
 */
export function ProgressBar({
  ratio = 0,
  colorClass = 'bg-primary',
  segments,
  trackClass = 'bg-surface-container-high',
  heightClass = 'h-2',
  ariaLabel,
}: ProgressBarProps) {
  if (segments && segments.length > 0) {
    let offset = 0
    return (
      <div
        role={ariaLabel ? 'progressbar' : undefined}
        aria-label={ariaLabel}
        className={`relative w-full ${heightClass} rounded-full overflow-hidden ${trackClass}`}
      >
        {segments.map((seg, idx) => {
          const clamped = Math.max(0, Math.min(1 - offset, seg.ratio))
          const leftPct = offset * 100
          offset += clamped
          if (clamped <= 0) return null
          return (
            <div
              key={`${seg.colorClass}-${idx}`}
              title={seg.title}
              className={`pl-progress-fill absolute inset-y-0 origin-left transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${seg.colorClass}`}
              style={{
                left: `${leftPct}%`,
                width: '100%',
                transform: `scaleX(${clamped})`,
              }}
            />
          )
        })}
      </div>
    )
  }

  const clamped = Math.max(0, Math.min(1, ratio))
  return (
    <div
      role={ariaLabel ? 'progressbar' : undefined}
      aria-label={ariaLabel}
      aria-valuenow={ariaLabel ? Math.round(clamped * 100) : undefined}
      aria-valuemin={ariaLabel ? 0 : undefined}
      aria-valuemax={ariaLabel ? 100 : undefined}
      className={`relative w-full ${heightClass} rounded-full overflow-hidden ${trackClass}`}
    >
      <div
        className={`pl-progress-fill h-full w-full origin-left rounded-full transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${colorClass}`}
        style={{ transform: `scaleX(${clamped})` }}
      />
    </div>
  )
}
