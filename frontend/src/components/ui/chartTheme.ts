import type { CSSProperties } from 'react'

/** Single-source semantic chart visual tokens bound to index.css CSS variables. */
export const CHART_COLORS = {
  brand: 'var(--color-brand)',
  accent: 'var(--color-accent)',
  sprout: 'var(--color-primary)',
  water: 'var(--color-chart-4)',
  waterLight: 'var(--color-chart-3)',
  infoInk: 'var(--color-info-ink)',
  aiAccent: 'var(--color-ai-accent)',
  aiContainer: 'var(--color-ai-container)',
  amber: 'var(--color-chart-5)',
  gridStroke: 'var(--color-chart-grid)',
  axisInk: 'var(--color-outline)',
  surfaceBright: 'var(--color-surface-bright)',
  error: 'var(--color-error)',
} as const

export const DOMAIN_PALETTE: Record<
  string,
  { color: string; tint: string; label: string }
> = {
  backend: { color: 'var(--color-chart-1)', tint: 'var(--color-chart-tint-1)', label: 'Backend' },
  frontend: { color: 'var(--color-chart-2)', tint: 'var(--color-chart-tint-2)', label: 'Frontend' },
  devops: { color: 'var(--color-chart-4)', tint: 'var(--color-chart-tint-4)', label: 'DevOps' },
  data_engineering: { color: 'var(--color-chart-3)', tint: 'var(--color-chart-tint-3)', label: 'Data Engineering' },
  testing_qa: { color: 'var(--color-chart-5)', tint: 'var(--color-chart-tint-5)', label: 'Testing & QA' },
}

export const CHART_AXIS_TICK = {
  fontSize: 11,
  fill: CHART_COLORS.axisInk,
  fontFamily: 'JetBrains Mono, ui-monospace, monospace',
} as const

export const CHART_TOOLTIP_STYLE: CSSProperties = {
  backgroundColor: 'var(--color-brand)',
  border: '1px solid var(--color-brand-border)',
  borderRadius: '12px',
  color: 'var(--color-on-brand)',
  fontSize: '12px',
  boxShadow: '0 10px 24px -10px color-mix(in srgb, var(--color-brand) 38%, transparent)',
  padding: '10px 14px',
}

export const CHART_GRID_PROPS = {
  stroke: CHART_COLORS.gridStroke,
  strokeDasharray: '3 4',
  vertical: false,
} as const

export const CHART_ANIMATION = {
  duration: 650,
  easing: 'ease-out' as const,
} as const

export function shouldAnimateChart(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true
  }
  return !window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
