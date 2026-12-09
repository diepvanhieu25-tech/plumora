import type { DiagramEdgeSpec, DiagramNodeSpec } from '../types'

export interface SvgLayoutNode {
  spec: DiagramNodeSpec
  index: number
  layer: number
  x: number
  y: number
  w: number
  h: number
  cx: number
  cy: number
  lines: string[]
}

export interface SvgLayoutEdge {
  spec: DiagramEdgeSpec
  index: number
  pathD: string
  labelX: number
  labelY: number
}

export interface DiagramSvgLayout {
  width: number
  height: number
  nodes: SvgLayoutNode[]
  edges: SvgLayoutEdge[]
}

const SVG_WIDTH = 880
const NODE_W = 168
const NODE_H = 74
const PAD_X = 34
const PAD_Y = 34

function wrapNodeLabel(label: string, maxChars = 20): string[] {
  const words = label.trim().split(/\s+/)
  const lines: string[] = []
  let current = ''
  for (const w of words) {
    const next = current ? `${current} ${w}` : w
    if (next.length > maxChars && current) {
      lines.push(current)
      current = w
    } else {
      current = next
    }
  }
  if (current) lines.push(current)
  if (lines.length <= 2) return lines
  const head = lines[0]
  const rest = lines.slice(1).join(' ')
  return [head, rest.length > maxChars ? `${rest.slice(0, maxChars - 1)}…` : rest]
}

function assignTopologicalLayers(
  nodes: DiagramNodeSpec[],
  edges: DiagramEdgeSpec[],
): Map<string, number> {
  const ids = nodes.map((n) => n.id)
  const idSet = new Set(ids)
  const inDegree = new Map<string, number>(ids.map((id) => [id, 0]))
  const adj = new Map<string, string[]>(ids.map((id) => [id, []]))
  const layerById = new Map<string, number>(ids.map((id) => [id, 0]))

  for (const edge of edges) {
    if (!idSet.has(edge.from) || !idSet.has(edge.to) || edge.from === edge.to) continue
    adj.get(edge.from)?.push(edge.to)
    inDegree.set(edge.to, (inDegree.get(edge.to) ?? 0) + 1)
  }

  const queue: string[] = ids.filter((id) => (inDegree.get(id) ?? 0) === 0)
  const visited = new Set<string>()
  while (queue.length > 0) {
    const cur = queue.shift()
    if (!cur) break
    visited.add(cur)
    const curLayer = layerById.get(cur) ?? 0
    for (const nxt of adj.get(cur) ?? []) {
      layerById.set(nxt, Math.max(layerById.get(nxt) ?? 0, curLayer + 1))
      const rem = (inDegree.get(nxt) ?? 1) - 1
      inDegree.set(nxt, rem)
      if (rem === 0) queue.push(nxt)
    }
  }

  // Fallback for cyclic graphs or disconnected islands: spread sequentially
  let fallbackLayer = visited.size > 0 ? Math.max(0, ...layerById.values()) : 0
  for (const id of ids) {
    if (!visited.has(id)) {
      layerById.set(id, fallbackLayer)
      fallbackLayer += 1
    }
  }
  return layerById
}

/**
 * Computes deterministic non-overlapping SVG coordinates and curved Bézier paths
 * for architecture DSL nodes and directed edges.
 */
export function computeDiagramSvgLayout(
  nodes: DiagramNodeSpec[],
  edges: DiagramEdgeSpec[],
): DiagramSvgLayout {
  if (nodes.length === 0) {
    return { width: SVG_WIDTH, height: 220, nodes: [], edges: [] }
  }

  const layerById = assignTopologicalLayers(nodes, edges)
  const maxLayer = Math.max(0, ...layerById.values())
  const cols: DiagramNodeSpec[][] = Array.from({ length: maxLayer + 1 }, () => [])
  for (const n of nodes) {
    cols[layerById.get(n.id) ?? 0].push(n)
  }

  const maxRows = Math.max(1, ...cols.map((c) => c.length))
  const rowGap = 28
  const height = Math.max(250, PAD_Y * 2 + maxRows * NODE_H + Math.max(0, maxRows - 1) * rowGap)

  const usableW = SVG_WIDTH - PAD_X * 2 - NODE_W
  const colStep = maxLayer > 0 ? usableW / maxLayer : 0

  const layoutNodes: SvgLayoutNode[] = []
  const nodeMap = new Map<string, SvgLayoutNode>()

  nodes.forEach((spec, index) => {
    const layer = layerById.get(spec.id) ?? 0
    const colItems = cols[layer]
    const rowIdx = colItems.indexOf(spec)
    const colBlockH = colItems.length * NODE_H + Math.max(0, colItems.length - 1) * rowGap
    const startY = (height - colBlockH) / 2
    const x = maxLayer === 0 ? (SVG_WIDTH - NODE_W) / 2 : PAD_X + layer * colStep
    const y = startY + rowIdx * (NODE_H + rowGap)
    const item: SvgLayoutNode = {
      spec,
      index,
      layer,
      x,
      y,
      w: NODE_W,
      h: NODE_H,
      cx: x + NODE_W / 2,
      cy: y + NODE_H / 2,
      lines: wrapNodeLabel(spec.label),
    }
    layoutNodes.push(item)
    nodeMap.set(spec.id, item)
  })

  const pairCounts = new Map<string, number>()
  const layoutEdges: SvgLayoutEdge[] = []

  edges.forEach((spec, index) => {
    const src = nodeMap.get(spec.from)
    const dst = nodeMap.get(spec.to)
    if (!src || !dst) return

    const key = `${src.spec.id}->${dst.spec.id}`
    const dupIdx = pairCounts.get(key) ?? 0
    pairCounts.set(key, dupIdx + 1)

    const forward = dst.x > src.x + 12
    const backward = dst.x < src.x - 12
    const x1 = forward ? src.x + src.w : backward ? src.x : src.cx
    const y1 = forward || backward ? src.cy : dst.cy >= src.cy ? src.y + src.h : src.y
    const x2 = forward ? dst.x - 6 : backward ? dst.x + dst.w + 6 : dst.cx
    const y2 = forward || backward ? dst.cy : dst.cy >= src.cy ? dst.y - 6 : dst.y + dst.h + 6

    const arcDir = backward ? -42 : dupIdx % 2 === 0 ? -18 : 18
    const midX = (x1 + x2) / 2
    const midY = (y1 + y2) / 2
    const cx = forward || backward ? midX : midX + (src.cx > SVG_WIDTH / 2 ? -34 : 34)
    const cy = forward || backward ? midY + arcDir : midY

    const labelX = 0.25 * x1 + 0.5 * cx + 0.25 * x2
    const labelY = 0.25 * y1 + 0.5 * cy + 0.25 * y2 - 6

    layoutEdges.push({
      spec,
      index,
      pathD: `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`,
      labelX,
      labelY,
    })
  })

  return { width: SVG_WIDTH, height, nodes: layoutNodes, edges: layoutEdges }
}
