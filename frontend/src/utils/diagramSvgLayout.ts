import type { DiagramEdgeSpec, DiagramNodeSpec } from '../types'
import {
  type BoxRect,
  computeTopologicalLayers,
  formatEdgeLabel,
  isSimpleCycleOf4,
  measureLabelWidth,
  resolveFreeLabelPosition,
  wrapNodeLabel,
} from './diagramGeometryHelpers'

export interface SvgLayoutNode {
  spec: DiagramNodeSpec
  index: number
  lines: string[]
  x: number
  y: number
  w: number
  h: number
  cx: number
  cy: number
  layer: number
}

export interface SvgLayoutEdge {
  spec: DiagramEdgeSpec
  index: number
  pathD: string
  labelX: number
  labelY: number
  labelText: string
  labelW: number
  labelH: number
}

export interface DiagramSvgLayout {
  width: number
  height: number
  nodes: SvgLayoutNode[]
  edges: SvgLayoutEdge[]
  nodeById: Record<string, SvgLayoutNode>
}

const NODE_W = 168
const NODE_H = 74
const PAD_X = 64
const PAD_Y = 64
const LABEL_H = 18

function buildPerimeterAnchor(
  from: SvgLayoutNode,
  to: SvgLayoutNode,
  offsetPx = 0,
): { sx: number; sy: number; ex: number; ey: number; side: 'h' | 'v' } {
  const dx = to.cx - from.cx
  const dy = to.cy - from.cy
  if (Math.abs(dx) >= Math.abs(dy)) {
    const sign = dx >= 0 ? 1 : -1
    return {
      sx: from.cx + sign * (from.w / 2),
      sy: from.cy + offsetPx,
      ex: to.cx - sign * (to.w / 2),
      ey: to.cy + offsetPx,
      side: 'h',
    }
  }
  const sign = dy >= 0 ? 1 : -1
  return {
    sx: from.cx + offsetPx,
    sy: from.cy + sign * (from.h / 2),
    ex: to.cx + offsetPx,
    ey: to.cy - sign * (to.h / 2),
    side: 'v',
  }
}

function buildCurveAndCandidates(
  from: SvgLayoutNode,
  to: SvgLayoutNode,
  allNodes: SvgLayoutNode[],
  parallelIndex: number,
  parallelCount: number,
  isSnakeOrCycle: boolean,
): { pathD: string; candidates: Array<{ x: number; y: number }> } {
  const spread = parallelCount > 1 ? (parallelIndex - (parallelCount - 1) / 2) * 18 : 0
  const sameRow = Math.abs(from.cy - to.cy) < 10
  const layerSpan = Math.abs(to.layer - from.layer)

  if (!isSnakeOrCycle && sameRow && layerSpan > 1) {
    const startX = from.cx + (to.cx > from.cx ? from.w / 2 : -from.w / 2)
    const endX = to.cx - (to.cx > from.cx ? to.w / 2 : -to.w / 2)
    const minX = Math.min(startX, endX)
    const maxX = Math.max(startX, endX)
    const blockers = allNodes.filter(
      (n) => n.spec.id !== from.spec.id && n.spec.id !== to.spec.id && n.cx > minX && n.cx < maxX,
    )
    const topY = blockers.reduce((acc, n) => Math.min(acc, n.y), from.y)
    const goAbove = parallelIndex % 2 === 0
    const arcOffset = 74 + Math.abs(spread)
    const sy = goAbove ? from.y : from.y + from.h
    const ey = goAbove ? to.y : to.y + to.h
    const cx = (from.cx + to.cx) / 2
    const cy = goAbove
      ? topY - arcOffset
      : blockers.reduce((acc, n) => Math.max(acc, n.y + n.h), from.y + from.h) + arcOffset
    const pathD = `M ${from.cx} ${sy} Q ${cx} ${cy} ${to.cx} ${ey}`
    const midY = 0.25 * sy + 0.5 * cy + 0.25 * ey
    return {
      pathD,
      candidates: [
        { x: cx, y: midY + (goAbove ? -10 : 12) },
        { x: cx, y: midY + (goAbove ? -26 : 28) },
        { x: cx - 50, y: midY },
        { x: cx + 50, y: midY },
      ],
    }
  }

  const anchor = buildPerimeterAnchor(from, to, spread)
  const midX = (anchor.sx + anchor.ex) / 2
  const midY = (anchor.sy + anchor.ey) / 2

  if (anchor.side === 'h') {
    const ctrlOffset = spread !== 0 ? spread * 1.35 : 0
    const pathD =
      ctrlOffset !== 0
        ? `M ${anchor.sx} ${anchor.sy} Q ${midX} ${midY + ctrlOffset} ${anchor.ex} ${anchor.ey}`
        : Math.abs(anchor.sy - anchor.ey) < 4
          ? `M ${anchor.sx} ${anchor.sy} L ${anchor.ex} ${anchor.ey}`
          : `M ${anchor.sx} ${anchor.sy} C ${midX} ${anchor.sy}, ${midX} ${anchor.ey}, ${anchor.ex} ${anchor.ey}`
    const cYBase = midY + ctrlOffset * 0.5
    return {
      pathD,
      candidates: [
        { x: midX, y: cYBase },
        { x: midX, y: cYBase - 22 },
        { x: midX, y: cYBase + 22 },
        { x: midX - 42, y: cYBase },
        { x: midX + 42, y: cYBase },
        { x: midX, y: cYBase - 42 },
        { x: midX, y: cYBase + 42 },
      ],
    }
  }

  const ctrlXOffset = spread !== 0 ? spread * 1.4 : 0
  const pathD =
    ctrlXOffset !== 0
      ? `M ${anchor.sx} ${anchor.sy} Q ${midX + ctrlXOffset} ${midY} ${anchor.ex} ${anchor.ey}`
      : Math.abs(anchor.sx - anchor.ex) < 4
        ? `M ${anchor.sx} ${anchor.sy} L ${anchor.ex} ${anchor.ey}`
        : `M ${anchor.sx} ${anchor.sy} C ${anchor.sx} ${midY}, ${anchor.ex} ${midY}, ${anchor.ex} ${anchor.ey}`
  const cXBase = midX + ctrlXOffset * 0.5
  return {
    pathD,
    candidates: [
      { x: cXBase, y: midY },
      { x: cXBase - 36, y: midY },
      { x: cXBase + 36, y: midY },
      { x: cXBase, y: midY - 22 },
      { x: cXBase, y: midY + 22 },
      { x: cXBase, y: midY - 40 },
      { x: cXBase, y: midY + 40 },
    ],
  }
}

export function computeDiagramSvgLayout(
  nodes: DiagramNodeSpec[],
  edges: DiagramEdgeSpec[],
): DiagramSvgLayout {
  if (nodes.length === 0) {
    return { width: 880, height: 320, nodes: [], edges: [], nodeById: {} }
  }

  const nodeIndexById = new Map<string, number>()
  nodes.forEach((n, idx) => nodeIndexById.set(n.id, idx))

  const maxLabelW = edges.reduce(
    (acc, e) => Math.max(acc, measureLabelWidth(formatEdgeLabel(e.label))),
    140,
  )

  const layoutNodes: SvgLayoutNode[] = []
  const nodeById: Record<string, SvgLayoutNode> = {}
  let width = 880
  let height = 340
  let isSnakeOrCycle = false

  if (isSimpleCycleOf4(nodes, edges)) {
    isSnakeOrCycle = true
    width = 900
    height = 380
    const coords = [
      { x: 96, y: 64, layer: 0 },
      { x: width - 96 - NODE_W, y: 64, layer: 1 },
      { x: width - 96 - NODE_W, y: height - 64 - NODE_H, layer: 2 },
      { x: 96, y: height - 64 - NODE_H, layer: 3 },
    ]
    nodes.forEach((spec, idx) => {
      const pos = coords[idx]
      const item: SvgLayoutNode = {
        spec,
        index: idx,
        lines: wrapNodeLabel(spec.label),
        x: pos.x,
        y: pos.y,
        w: NODE_W,
        h: NODE_H,
        cx: pos.x + NODE_W / 2,
        cy: pos.y + NODE_H / 2,
        layer: pos.layer,
      }
      layoutNodes.push(item)
      nodeById[spec.id] = item
    })
  } else {
    const layerMap = computeTopologicalLayers(nodes, edges)
    const layers: DiagramNodeSpec[][] = []
    for (const n of nodes) {
      const l = layerMap.get(n.id) ?? 0
      if (!layers[l]) layers[l] = []
      layers[l].push(n)
    }
    const cleanLayers = layers.filter((arr) => arr && arr.length > 0)
    const maxNodesInLayer = cleanLayers.reduce((m, arr) => Math.max(m, arr.length), 1)

    if (cleanLayers.length === 4 && nodes.length === 4 && maxNodesInLayer === 1) {
      isSnakeOrCycle = true
      width = 900
      height = 380
      const snakeCoords = [
        { x: 96, y: 64 },
        { x: width - 96 - NODE_W, y: 64 },
        { x: width - 96 - NODE_W, y: height - 64 - NODE_H },
        { x: 96, y: height - 64 - NODE_H },
      ]
      cleanLayers.forEach((arr, layerIdx) => {
        const spec = arr[0]
        const pos = snakeCoords[layerIdx]
        const item: SvgLayoutNode = {
          spec,
          index: nodeIndexById.get(spec.id) ?? layerIdx,
          lines: wrapNodeLabel(spec.label),
          x: pos.x,
          y: pos.y,
          w: NODE_W,
          h: NODE_H,
          cx: pos.x + NODE_W / 2,
          cy: pos.y + NODE_H / 2,
          layer: layerIdx,
        }
        layoutNodes.push(item)
        nodeById[spec.id] = item
      })
    } else {
      const colGap = Math.max(220, maxLabelW + 52)
      const rowGap = 96
      const hasSkipEdge = edges.some((e) => {
        const l1 = layerMap.get(e.from) ?? 0
        const l2 = layerMap.get(e.to) ?? 0
        return Math.abs(l2 - l1) > 1
      })
      const topExtra = hasSkipEdge ? 58 : 0
      width = Math.max(
        880,
        PAD_X * 2 + cleanLayers.length * NODE_W + Math.max(0, cleanLayers.length - 1) * colGap,
      )
      height = Math.max(
        330,
        PAD_Y * 2 + topExtra + maxNodesInLayer * NODE_H + Math.max(0, maxNodesInLayer - 1) * rowGap,
      )
      const usableW = width - PAD_X * 2 - NODE_W
      const colStep = cleanLayers.length > 1 ? usableW / (cleanLayers.length - 1) : 0
      const usableH = height - PAD_Y * 2 - topExtra

      cleanLayers.forEach((arr, layerIdx) => {
        const x = cleanLayers.length > 1 ? PAD_X + layerIdx * colStep : (width - NODE_W) / 2
        const totalBandH = arr.length * NODE_H + Math.max(0, arr.length - 1) * rowGap
        const startY = PAD_Y + topExtra + Math.max(0, (usableH - totalBandH) / 2)
        arr.forEach((spec, rowIdx) => {
          const y = startY + rowIdx * (NODE_H + rowGap)
          const item: SvgLayoutNode = {
            spec,
            index: nodeIndexById.get(spec.id) ?? layoutNodes.length,
            lines: wrapNodeLabel(spec.label),
            x,
            y,
            w: NODE_W,
            h: NODE_H,
            cx: x + NODE_W / 2,
            cy: y + NODE_H / 2,
            layer: layerIdx,
          }
          layoutNodes.push(item)
          nodeById[spec.id] = item
        })
      })
    }
  }

  const pairGroups = new Map<string, number[]>()
  edges.forEach((e, idx) => {
    const key = [e.from, e.to].sort().join('::')
    pairGroups.set(key, [...(pairGroups.get(key) ?? []), idx])
  })

  const nodeRects: BoxRect[] = layoutNodes.map((n) => ({
    x1: n.x,
    y1: n.y,
    x2: n.x + n.w,
    y2: n.y + n.h,
  }))
  const placedLabels: BoxRect[] = []

  const layoutEdges: SvgLayoutEdge[] = edges.map((spec, index) => {
    const from = nodeById[spec.from] ?? layoutNodes[0]
    const to = nodeById[spec.to] ?? layoutNodes[Math.min(1, layoutNodes.length - 1)]
    const key = [spec.from, spec.to].sort().join('::')
    const group = pairGroups.get(key) ?? [index]
    const parallelIndex = group.indexOf(index)

    const { pathD, candidates } = buildCurveAndCandidates(
      from,
      to,
      layoutNodes,
      parallelIndex,
      group.length,
      isSnakeOrCycle,
    )

    const labelText = formatEdgeLabel(spec.label)
    const labelW = measureLabelWidth(labelText)

    if (!labelText) {
      const mid = candidates[0] ?? { x: (from.cx + to.cx) / 2, y: (from.cy + to.cy) / 2 }
      return {
        spec,
        index,
        pathD,
        labelX: mid.x,
        labelY: mid.y,
        labelText: '',
        labelW: 0,
        labelH: 0,
      }
    }

    const placed = resolveFreeLabelPosition(
      candidates,
      labelW,
      LABEL_H,
      width,
      height,
      nodeRects,
      placedLabels,
    )
    placedLabels.push(placed.rect)

    return {
      spec,
      index,
      pathD,
      labelX: placed.x,
      labelY: placed.y,
      labelText,
      labelW,
      labelH: LABEL_H,
    }
  })

  return { width, height, nodes: layoutNodes, edges: layoutEdges, nodeById }
}
