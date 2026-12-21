import { describe, it, expect } from 'vitest'

const EMOJI_RE = /\p{Extended_Pictographic}/u

const SLICE1_SOURCES = import.meta.glob<string>(
  [
    '../pages/learner/MultiDomainHubPage.tsx',
    '../pages/learner/AdaptivePlacementPage.tsx',
    '../pages/learner/MultiDomainRoadmapPage.tsx',
    '../pages/learner/DepthProbePage.tsx',
    '../pages/learner/CodeSandboxPage.tsx',
    '../components/learner/AiTutorRubricDrawer.tsx',
  ],
  { query: '?raw', import: 'default', eager: true },
)

describe('P3-SLICE-1 UI Components & Screens (SCR-09..SCR-14)', () => {
  it('exports all 6 new Learner pages/components without Unicode emojis (INV-UI-01)', async () => {
    const hub = await import('../pages/learner/MultiDomainHubPage')
    const placement = await import('../pages/learner/AdaptivePlacementPage')
    const roadmap = await import('../pages/learner/MultiDomainRoadmapPage')
    const depth = await import('../pages/learner/DepthProbePage')
    const sandbox = await import('../pages/learner/CodeSandboxPage')
    const drawer = await import('../components/learner/AiTutorRubricDrawer')

    expect(hub.MultiDomainHubPage).toBeDefined()
    expect(placement.AdaptivePlacementPage).toBeDefined()
    expect(roadmap.MultiDomainRoadmapPage).toBeDefined()
    expect(depth.DepthProbePage).toBeDefined()
    expect(sandbox.CodeSandboxPage).toBeDefined()
    expect(drawer.AiTutorRubricDrawer).toBeDefined()

    expect(Object.keys(SLICE1_SOURCES).length).toBe(6)
    for (const [filePath, src] of Object.entries(SLICE1_SOURCES)) {
      expect(EMOJI_RE.test(src), `Found disallowed Unicode emoji in ${filePath}`).toBe(false)
    }
  })
})
