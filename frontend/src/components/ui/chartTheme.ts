import type { CSSProperties } from 'react'

/** Shared fine-craft Recharts visual tokens for Plumora v8.0 (Sprout Green x Water Blue). */
export const CHART_COLORS = {
  sprout: '#1FA356',
  sproutLight: '#4FD165',
  water: '#0D7AE0',
  waterLight: '#38BDF8',
  amber: '#D97706',
  mutedLine: '#8FA79A',
  gridStroke: '#DFECE5',
  axisInk: '#567063',
  forestPanel: '#143C29',
} as const

export const CHART_AXIS_TICK = {
  fontSize: 11,
  fill: CHART_COLORS.axisInk,
  fontFamily: 'JetBrains Mono, ui-monospace, monospace',
} as const

export const CHART_TOOLTIP_STYLE: CSSProperties = {
  backgroundColor: '#143C29',
  border: '1px solid #235940',
  borderRadius: '14px',
  color: '#F1FAF5',
  fontSize: '12px',
  boxShadow: '0 14px 30px -12px rgba(14, 47, 35, 0.45)',
  padding: '10px 14px',
}

export const CHART_GRID_PROPS = {
  stroke: CHART_COLORS.gridStroke,
  strokeDasharray: '3 4',
  vertical: false,
} as const
