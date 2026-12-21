import { describe, expect, it } from 'vitest'

const MAX_LINES = 550

const ALL_SOURCE_RAW = import.meta.glob<string>(
  [
    '../pages/**/*.{ts,tsx}',
    '../components/**/*.{ts,tsx}',
    '../shells/**/*.{ts,tsx}',
    '../hooks/**/*.{ts,tsx}',
    '../api/**/*.{ts,tsx}',
    '../core/**/*.{ts,tsx}',
    '../types/**/*.{ts,tsx}',
    '../utils/**/*.{ts,tsx}',
    '../router.ts',
  ],
  { query: '?raw', import: 'default', eager: true },
)

describe('Frontend Clean Architecture & Code Size Guard (v4.2)', () => {
  it('forbids loose components at src/components root and removes duplicate common/ folder', () => {
    const compPaths = Object.keys(ALL_SOURCE_RAW)
      .filter((p) => p.startsWith('../components/'))
      .map((p) => p.slice('../components/'.length))

    const looseFiles = compPaths.filter((rel) => !rel.includes('/'))
    const folders = Array.from(new Set(compPaths.map((rel) => rel.split('/')[0]))).sort()

    expect(looseFiles).toEqual([])
    expect(folders).not.toContain('common')
    expect(folders).toEqual(['admin', 'assessment', 'expert', 'learner', 'ui'])
  })

  it('groups all pages under portal/domain subdirectories with zero loose files in src/pages root', () => {
    const pagePaths = Object.keys(ALL_SOURCE_RAW)
      .filter((p) => p.startsWith('../pages/'))
      .map((p) => p.slice('../pages/'.length))

    const looseFiles = pagePaths.filter((rel) => !rel.includes('/'))
    const folders = Array.from(new Set(pagePaths.map((rel) => rel.split('/')[0]))).sort()

    expect(looseFiles).toEqual([])
    expect(folders).toEqual(['admin', 'auth', 'backoffice', 'expert', 'learner', 'public'])
  })

  it('keeps router inside src/core/router.ts and not loose at src/router.ts', () => {
    expect(ALL_SOURCE_RAW['../core/router.ts']).toBeDefined()
    expect(ALL_SOURCE_RAW['../router.ts']).toBeUndefined()
  })

  it(`enforces <= ${MAX_LINES} LOC across all production Frontend modules (zero allowlist)`, () => {
    const violations: string[] = []
    for (const [relPath, content] of Object.entries(ALL_SOURCE_RAW)) {
      const lineCount = content.split('\n').length
      if (lineCount > MAX_LINES) {
        violations.push(`${relPath.replace('../', '')}: ${lineCount} LOC > ${MAX_LINES}`)
      }
    }
    expect(violations).toEqual([])
  })

  it('forbids deprecated pl-btn-tactile, CmsAuditSummaryStrip, legacy #eef5fc wash, and Back-Office/Auth transition-all', () => {
    const bannedTactile: string[] = []
    const bannedStrip: string[] = []
    const bannedIceWash: string[] = []
    const bannedTransitionAll: string[] = []

    for (const [relPath, content] of Object.entries(ALL_SOURCE_RAW)) {
      const cleanPath = relPath.replace('../', '')
      if (content.includes('pl-btn-tactile')) bannedTactile.push(cleanPath)
      if (content.includes('CmsAuditSummaryStrip')) bannedStrip.push(cleanPath)
      if (content.toLowerCase().includes('#eef5fc')) bannedIceWash.push(cleanPath)
      const isBackOfficeFile =
        cleanPath.startsWith('pages/expert/') ||
        cleanPath.startsWith('pages/admin/') ||
        cleanPath.startsWith('pages/backoffice/') ||
        cleanPath.startsWith('components/expert/') ||
        cleanPath.startsWith('components/admin/') ||
        cleanPath === 'shells/BackOfficeAppShell.tsx' ||
        cleanPath === 'pages/auth/BackOfficeLoginPage.tsx' ||
        cleanPath === 'pages/auth/VerifyEmailPage.tsx'
      if (isBackOfficeFile && content.includes('transition-all')) {
        bannedTransitionAll.push(cleanPath)
      }
    }
    expect(bannedTactile).toEqual([])
    expect(bannedStrip).toEqual([])
    expect(bannedIceWash).toEqual([])
    expect(bannedTransitionAll).toEqual([])
  })

  it('forbids hardcoded hex/rgb/hsl color literals in src/pages, src/shells, and src/components (Single Source of Truth in index.css)', () => {
    const hexPat = /(?<![A-Za-z0-9_])#[0-9a-fA-F]{3,8}\b/g
    const fnPat = /\b(?:rgba?|hsla?)\s*\(/gi
    const violations: string[] = []

    for (const [relPath, content] of Object.entries(ALL_SOURCE_RAW)) {
      const cleanPath = relPath.replace('../', '')
      if (
        !cleanPath.startsWith('pages/') &&
        !cleanPath.startsWith('shells/') &&
        !cleanPath.startsWith('components/')
      ) {
        continue
      }
      const hexMatches = content.match(hexPat) ?? []
      const fnMatches = content.match(fnPat) ?? []
      if (hexMatches.length > 0 || fnMatches.length > 0) {
        violations.push(`${cleanPath}: ${hexMatches.length} hex + ${fnMatches.length} rgb/hsl`)
      }
    }
    expect(violations).toEqual([])
  })
})
