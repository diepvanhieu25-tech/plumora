import type { ComponentType, ReactNode } from 'react'

export type BackOfficeKpiTone = 'emerald' | 'water' | 'earth' | 'error'

export interface BackOfficeKpiCardProps {
  label: string
  value: ReactNode
  helper?: ReactNode
  icon: ComponentType<{
    className?: string
    strokeWidth?: number
    'aria-hidden'?: boolean | 'true' | 'false'
  }>
  variant?: 'spotlight' | 'default'
  tone?: BackOfficeKpiTone
  valueTestId?: string
  cardTestId?: string
}

const ICON_BOX_CLASSES: Record<BackOfficeKpiTone, string> = {
  emerald: 'bg-kpi-soft-green text-kpi-emerald',
  water: 'bg-kpi-soft-blue text-kpi-water',
  earth: 'bg-kpi-soft-earth text-kpi-earth',
  error: 'bg-error-container text-error',
}

const CORNER_SHAPE_CLASSES: Record<BackOfficeKpiTone, string> = {
  emerald: 'text-kpi-soft-green',
  water: 'text-kpi-soft-blue',
  earth: 'text-kpi-soft-earth',
  error: 'text-error-container',
}

/**
 * Reusable enterprise SaaS KPI Card (Forest Green + Water Blue + Earth Brown).
 * Uses CSS variables defined in index.css, Lucide line icons, and inline organic SVG shapes
 * with zero image assets and zero hardcoded color literals.
 */
export function BackOfficeKpiCard({
  label,
  value,
  helper,
  icon: Icon,
  variant = 'default',
  tone = 'emerald',
  valueTestId,
  cardTestId,
}: BackOfficeKpiCardProps) {
  const isSpotlight = variant === 'spotlight'

  return (
    <article
      data-testid={cardTestId}
      className={`relative overflow-hidden rounded-[18px] p-5 h-full flex flex-col gap-3 ${
        isSpotlight ? 'pl-kpi-spotlight' : 'pl-kpi-card'
      }`}
    >
      {isSpotlight ? (
        <svg
          aria-hidden="true"
          data-testid="bo-kpi-corner-shape"
          viewBox="0 0 180 140"
          fill="currentColor"
          className="pointer-events-none select-none absolute -bottom-2 -right-2 w-28 h-24 text-on-brand/[0.08]"
        >
          <path d="M52 140C28 112 42 66 78 44C112 24 148 10 180 0V140H52Z" />
        </svg>
      ) : (
        <svg
          aria-hidden="true"
          data-testid="bo-kpi-corner-shape"
          viewBox="0 0 140 120"
          fill="currentColor"
          className={`pointer-events-none select-none absolute -top-2 -right-2 w-24 h-20 opacity-90 ${CORNER_SHAPE_CLASSES[tone]}`}
        >
          <path d="M0 0H140V112C108 106 82 88 64 62C46 36 28 12 0 0Z" />
        </svg>
      )}

      <div className="relative z-10 flex items-start justify-between gap-2.5 min-h-[39px]">
        <h3
          title={label}
          className={`text-[13px] xl:text-[14px] font-semibold leading-snug tracking-tight line-clamp-2 ${
            isSpotlight ? 'text-on-brand' : 'text-kpi-ink-primary'
          }`}
        >
          {label}
        </h3>
        <span
          data-testid="bo-kpi-icon-box"
          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
            isSpotlight
              ? 'bg-on-brand/10 border border-on-brand/15 text-on-brand'
              : ICON_BOX_CLASSES[tone]
          }`}
        >
          <Icon className="w-[18px] h-[18px]" strokeWidth={1.85} aria-hidden="true" />
        </span>
      </div>

      <div
        data-testid={valueTestId}
        className={`relative z-10 text-[28px] xl:text-[32px] font-bold font-sans tracking-tight tabular-nums leading-none ${
          isSpotlight
            ? 'text-on-brand'
            : tone === 'error'
              ? 'text-error'
              : 'text-kpi-ink-primary'
        }`}
      >
        {value}
      </div>

      {helper && (
        <p
          title={typeof helper === 'string' ? helper : undefined}
          className={`relative z-10 mt-auto text-xs leading-snug truncate ${
            isSpotlight ? 'text-on-brand/80' : 'text-kpi-ink-secondary'
          }`}
        >
          {helper}
        </p>
      )}
    </article>
  )
}
