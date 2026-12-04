import { getDepthMeta } from '../../utils/learningUiFormatters'

interface DepthBadgeProps {
  depthNorm: number
  isEligible?: boolean
  compact?: boolean
  className?: string
}

export function DepthBadge({
  depthNorm,
  isEligible = true,
  compact = false,
  className = '',
}: DepthBadgeProps) {
  const meta = getDepthMeta(depthNorm, isEligible)
  const Icon = meta.Icon
  return (
    <span
      className={`inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded ${meta.bgClass} ${className}`}
    >
      <Icon className="w-3 h-3 shrink-0" aria-hidden="true" />
      <span>{compact ? meta.shortLabel : meta.label}</span>
    </span>
  )
}
