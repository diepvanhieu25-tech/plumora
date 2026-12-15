import { describe, expect, it } from 'vitest'
import type { DiagramEdgeSpec, DiagramNodeSpec } from '../types'
import { computeDiagramSvgLayout } from '../utils/diagramSvgLayout'

interface Rect {
  x1: number
  y1: number
  x2: number
  y2: number
}

function rectsOverlap(a: Rect, b: Rect, pad = 0): boolean {
  return (
    a.x1 - pad < b.x2 &&
    a.x2 + pad > b.x1 &&
    a.y1 - pad < b.y2 &&
    a.y2 + pad > b.y1
  )
}

describe('Plumora v11.1 Stage 3: 33/33 Architecture SVG Diagrams Zero-Overlap Geometry (#8)', () => {
  it('produces zero node-node, edge-label-vs-node, and edge-label-vs-edge-label collisions across all 33 seeded diagrams', async () => {
    const fsName = 'node:fs'
    const pathName = 'node:path'
    const { existsSync, readFileSync } = (await import(/* @vite-ignore */ fsName)) as {
      existsSync: (p: string) => boolean
      readFileSync: (p: string, enc: 'utf-8') => string
    }
    const { resolve } = (await import(/* @vite-ignore */ pathName)) as {
      resolve: (...parts: string[]) => string
    }
    const procCwd =
      (globalThis as { process?: { cwd: () => string } }).process?.cwd() ?? '.'
    const candidateA = resolve(procCwd, '../backend/app/seed/architecture_diagrams_dsl.json')
    const candidateB = resolve(procCwd, 'backend/app/seed/architecture_diagrams_dsl.json')
    const seedPath = existsSync(candidateA) ? candidateA : candidateB
    const raw = JSON.parse(readFileSync(seedPath, 'utf-8')) as {
      diagrams: Record<string, { nodes: DiagramNodeSpec[]; edges: DiagramEdgeSpec[] }>
    }
    const entries = Object.entries(raw.diagrams)
    expect(entries.length).toBe(33)

    const collisions: string[] = []

    for (const [slug, spec] of entries) {
      const layout = computeDiagramSvgLayout(spec.nodes, spec.edges)

      // 1. Node vs Node
      for (let i = 0; i < layout.nodes.length; i += 1) {
        const ni = layout.nodes[i]
        const ri: Rect = { x1: ni.x, y1: ni.y, x2: ni.x + ni.w, y2: ni.y + ni.h }
        if (ri.x1 < 0 || ri.y1 < 0 || ri.x2 > layout.width || ri.y2 > layout.height) {
          collisions.push(`${slug}: node ${ni.spec.id} out of viewBox`)
        }
        for (let j = i + 1; j < layout.nodes.length; j += 1) {
          const nj = layout.nodes[j]
          const rj: Rect = { x1: nj.x, y1: nj.y, x2: nj.x + nj.w, y2: nj.y + nj.h }
          if (rectsOverlap(ri, rj, 4)) {
            collisions.push(`${slug}: node ${ni.spec.id} overlaps ${nj.spec.id}`)
          }
        }
      }

      // 2. Edge label vs Node & Edge label vs Edge label
      const labelRects: Array<{ id: string; rect: Rect }> = []
      for (const edge of layout.edges) {
        const rawLabel = edge.spec.label ?? ''
        const text = rawLabel.length > 26 ? `${rawLabel.slice(0, 25)}…` : rawLabel
        if (!text) continue
        const w = edge.labelW ?? Math.max(72, text.length * 6.6 + 8)
        const h = edge.labelH ?? 16
        const lr: Rect = {
          x1: edge.labelX - w / 2,
          y1: edge.labelY - 10,
          x2: edge.labelX + w / 2,
          y2: edge.labelY - 10 + h,
        }
        if (lr.x1 < 0 || lr.y1 < 0 || lr.x2 > layout.width || lr.y2 > layout.height) {
          collisions.push(`${slug}: edge label "${text}" out of viewBox`)
        }
        for (const n of layout.nodes) {
          const nr: Rect = { x1: n.x, y1: n.y, x2: n.x + n.w, y2: n.y + n.h }
          if (rectsOverlap(lr, nr, 2)) {
            collisions.push(`${slug}: edge "${edge.spec.from}->${edge.spec.to}" overlaps node ${n.spec.id}`)
          }
        }
        for (const prev of labelRects) {
          if (rectsOverlap(lr, prev.rect, 2)) {
            collisions.push(`${slug}: edge "${edge.spec.from}->${edge.spec.to}" overlaps edge "${prev.id}"`)
          }
        }
        labelRects.push({ id: `${edge.spec.from}->${edge.spec.to}`, rect: lr })
      }
    }

    expect(collisions).toEqual([])
  })
})
