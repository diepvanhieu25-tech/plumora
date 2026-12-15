import type { DiagramEdgeSpec, DiagramNodeSpec } from '../types'

export interface BoxRect {
  x1: number
  y1: number
  x2: number
  y2: number
}

export function wrapNodeLabel(label: string, maxChars = 20): string[] {
  const words = label.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return ['']
  const lines: string[] = []
  let current = ''
  for (const w of words) {
    if (!current) {
      current = w
    } else if (`${current} ${w}`.length <= maxChars) {
      current = `${current} ${w}`
    } else {
      lines.push(current)
      current = w
    }
  }
  if (current) lines.push(current)
  if (lines.length <= 2) return lines
  const second = lines.slice(1).join(' ')
  return [
    lines[0],
    second.length > maxChars ? `${second.slice(0, maxChars - 1)}…` : second,
  ]
}

export function formatEdgeLabel(raw?: string): string {
  const clean = (raw ?? '').trim()
  if (!clean) return ''
  return clean.length > 26 ? `${clean.slice(0, 25)}…` : clean
}

export function measureLabelWidth(text: string): number {
  if (!text) return 0
  return Math.max(76, Math.ceil(text.length * 6.8 + 16))
}

export function rectsOverlap(a: BoxRect, b: BoxRect, pad = 4): boolean {
  return (
    a.x1 - pad < b.x2 &&
    a.x2 + pad > b.x1 &&
    a.y1 - pad < b.y2 &&
    a.y2 + pad > b.y1
  )
}

export function labelRectAt(cx: number, cy: number, w: number, h: number): BoxRect {
  return {
    x1: cx - w / 2,
    y1: cy - 10,
    x2: cx + w / 2,
    y2: cy - 10 + h,
  }
}

export function computeTopologicalLayers(
  nodes: DiagramNodeSpec[],
  edges: DiagramEdgeSpec[],
): Map<string, number> {
  const layerMap = new Map<string, number>()
  const adj = new Map<string, string[]>()
  const inDegree = new Map<string, number>()

  for (const n of nodes) {
    adj.set(n.id, [])
    inDegree.set(n.id, 0)
    layerMap.set(n.id, 0)
  }

  for (const e of edges) {
    if (!adj.has(e.from) || !adj.has(e.to) || e.from === e.to) continue
    adj.get(e.from)!.push(e.to)
    inDegree.set(e.to, (inDegree.get(e.to) ?? 0) + 1)
  }

  const queue: string[] = []
  for (const n of nodes) {
    if ((inDegree.get(n.id) ?? 0) === 0) queue.push(n.id)
  }

  const visited = new Set<string>()
  let cursor = 0
  while (cursor < queue.length) {
    const id = queue[cursor++]
    visited.add(id)
    const curLayer = layerMap.get(id) ?? 0
    for (const nextId of adj.get(id) ?? []) {
      layerMap.set(nextId, Math.max(layerMap.get(nextId) ?? 0, curLayer + 1))
      const rem = (inDegree.get(nextId) ?? 0) - 1
      inDegree.set(nextId, rem)
      if (rem === 0) queue.push(nextId)
    }
  }

  if (visited.size < nodes.length && nodes[0]?.id) {
    const startId = nodes[0].id
    const bfsQueue: string[] = [startId]
    const bfsSeen = new Set<string>([startId])
    layerMap.set(startId, 0)
    let idx = 0
    while (idx < bfsQueue.length) {
      const id = bfsQueue[idx++]
      const curLayer = layerMap.get(id) ?? 0
      for (const nextId of adj.get(id) ?? []) {
        if (!bfsSeen.has(nextId)) {
          bfsSeen.add(nextId)
          layerMap.set(nextId, curLayer + 1)
          bfsQueue.push(nextId)
        }
      }
    }
  }

  return layerMap
}

export function isSimpleCycleOf4(nodes: DiagramNodeSpec[], edges: DiagramEdgeSpec[]): boolean {
  if (nodes.length !== 4 || edges.length < 4) return false
  const outMap = new Map<string, string[]>()
  for (const e of edges) {
    outMap.set(e.from, [...(outMap.get(e.from) ?? []), e.to])
  }
  const start = nodes[0].id
  let cur: string | undefined = start
  const seen = new Set<string>()
  for (let step = 0; step < 4; step += 1) {
    if (!cur || seen.has(cur)) return false
    seen.add(cur)
    cur = (outMap.get(cur) ?? [])[0]
  }
  return cur === start && seen.size === 4
}

export function resolveFreeLabelPosition(
  candidates: Array<{ x: number; y: number }>,
  labelW: number,
  labelH: number,
  width: number,
  height: number,
  nodeRects: BoxRect[],
  placedLabels: BoxRect[],
): { x: number; y: number; rect: BoxRect } {
  const clampPoint = (pt: { x: number; y: number }) => ({
    x: Math.max(labelW / 2 + 8, Math.min(width - labelW / 2 - 8, pt.x)),
    y: Math.max(18, Math.min(height - labelH + 2, pt.y)),
  })

  const fits = (pt: { x: number; y: number }): BoxRect | null => {
    const r = labelRectAt(pt.x, pt.y, labelW, labelH)
    if (r.x1 < 4 || r.y1 < 4 || r.x2 > width - 4 || r.y2 > height - 4) return null
    for (const nr of nodeRects) {
      if (rectsOverlap(r, nr, 4)) return null
    }
    for (const pr of placedLabels) {
      if (rectsOverlap(r, pr, 4)) return null
    }
    return r
  }

  for (const raw of candidates) {
    const pt = clampPoint(raw)
    const rect = fits(pt)
    if (rect) return { x: pt.x, y: pt.y, rect }
  }

  const base = clampPoint(candidates[0] ?? { x: width / 2, y: height / 2 })
  for (let ring = 1; ring <= 14; ring += 1) {
    const dy = ring * 20
    const dx = ring * 26
    const offsets = [
      { x: base.x, y: base.y - dy },
      { x: base.x, y: base.y + dy },
      { x: base.x - dx, y: base.y },
      { x: base.x + dx, y: base.y },
      { x: base.x - dx, y: base.y - dy },
      { x: base.x + dx, y: base.y + dy },
      { x: base.x + dx, y: base.y - dy },
      { x: base.x - dx, y: base.y + dy },
    ]
    for (const raw of offsets) {
      const pt = clampPoint(raw)
      const rect = fits(pt)
      if (rect) return { x: pt.x, y: pt.y, rect }
    }
  }

  const fb = clampPoint(base)
  return { x: fb.x, y: fb.y, rect: labelRectAt(fb.x, fb.y, labelW, labelH) }
}
