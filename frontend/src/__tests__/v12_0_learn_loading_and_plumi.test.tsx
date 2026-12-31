import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { LearnPageSkeleton } from '../components/learner/LearnPageSkeleton'
import { resolvePlumiScenario } from '../utils/plumiScenarios'
import {
  getLearnerCacheEpoch,
  invalidateLearnerCache,
  setLearnerCached,
  getLearnerCached,
} from '../utils/learnerQueryCache'
import type { V2RecommendationResponse } from '../types'

describe('v12.0 WP-1 & WP-3: Learn skeletons, cache epoch & natural Plumi', () => {
  it('AC-V12.0-01: renders 0ms structural skeletons including dark obsidian IDE pane', () => {
    const { rerender } = render(<LearnPageSkeleton variant="playbook" testId="pb-skel" />)
    expect(screen.getByTestId('pb-skel')).toHaveAttribute('aria-busy', 'true')

    rerender(<LearnPageSkeleton variant="depth_probe" testId="dp-skel" />)
    expect(screen.getByTestId('dp-skel')).toHaveAttribute('aria-busy', 'true')

    rerender(<LearnPageSkeleton variant="code_sandbox" testId="cs-skel" />)
    const darkPane = screen.getByTestId('code-sandbox-dark-skeleton-pane')
    expect(darkPane.className).toContain('bg-obsidian')
  })

  it('AC-V12.0-02: invalidateLearnerCache(prefix) increments cacheEpoch', () => {
    setLearnerCached('learner:roadmap:backend', { ok: true })
    const before = getLearnerCacheEpoch()
    invalidateLearnerCache('learner:roadmap:')
    expect(getLearnerCacheEpoch()).toBeGreaterThan(before)
    expect(getLearnerCached('learner:roadmap:backend')).toBeNull()
  })

  it('AC-V12.0-06: zpd_fatigue keeps empathetic lead-in even when reason_vi is present', () => {
    const rec: V2RecommendationResponse = {
      domain_slug: 'backend',
      status: 'active',
      recommended_action: {
        concept_slug: 'web-http',
        title: 'Giao thức HTTP',
        tier: 1,
        learning_mode: 'Learn_New',
        reason_vi: 'Đọc nhanh Playbook ~10 phút nhé.',
      },
      policy_source: 'gnn_ppo',
      state_source: 'redis_cache',
      guardrail_applied: false,
      retention_alert: false,
      checkpoint_sha256: 'abc',
      session_fatigue_signal: 0.72,
    }
    const scenario = resolvePlumiScenario({
      activeView: 'domain_roadmap',
      domainSlug: 'backend',
      conceptSlug: '',
      activePath: null,
      rec,
      advisor: null,
      discoveryCompleted: true,
      placementCompleted: true,
      learnedCount: 3,
      needsReviewCount: 0,
      isLockedByOtherGoal: false,
    })
    expect(scenario.scenarioId).toBe('zpd_fatigue')
    expect(scenario.guidanceText).toContain('mật độ thử thách cao')
    expect(scenario.guidanceText).toContain('Đọc nhanh Playbook')
  })

  it('AC-V12.0-06: Focus Mode personalizes guidance with displayName and conceptTitle', () => {
    const scenario = resolvePlumiScenario({
      activeView: 'playbook',
      domainSlug: 'backend',
      conceptSlug: 'web-http',
      conceptTitle: 'Giao thức HTTP',
      displayName: 'An',
      activePath: null,
      rec: null,
      advisor: null,
      discoveryCompleted: true,
      placementCompleted: true,
      learnedCount: 1,
      needsReviewCount: 0,
      isLockedByOtherGoal: false,
    })
    expect(scenario.headline).toContain('Giao thức HTTP')
    expect(scenario.guidanceText).toContain('An ơi')
  })
})
