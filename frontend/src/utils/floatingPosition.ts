export interface FloatingPopoverCoords {
  left: number
  top: number
}

/**
 * Anchors a spacious full-height Floating Side Panel cleanly beside the Floating Rail,
 * directly below the 64px Top Header (`top: 76`) so content uses `calc(100dvh - 96px)`.
 */
export function computeRailSidePanelStyle(
  triggerEl: HTMLElement | null,
  widthPx: number,
): FloatingPopoverCoords {
  if (typeof window === 'undefined' || !triggerEl) {
    return { left: 112, top: 76 }
  }
  const rect = triggerEl.getBoundingClientRect()
  if (rect.width === 0 && rect.height === 0) {
    return { left: 112, top: 76 }
  }
  const gap = 22
  const margin = 16
  const maxLeft = Math.max(margin, window.innerWidth - widthPx - margin)
  const left = Math.min(Math.max(margin, Math.round(rect.right + gap)), maxLeft)
  return { left, top: 76 }
}
