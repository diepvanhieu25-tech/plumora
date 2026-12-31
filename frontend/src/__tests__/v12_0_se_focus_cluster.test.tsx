import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { DomainHubCard } from '../components/learner/DomainHubCard'
import { SePhase1TransitionCard } from '../components/learner/SePhase1TransitionCard'
import { resolvePlumiScenario } from '../utils/plumiScenarios'
import type { DomainListItem, FitAdvisorResponse, UserLearningPathResponse, V2RecommendationResponse } from '../types'

const sampleDomain: DomainListItem = {
  slug: 'backend',
  title: 'Backend Engineering',
  description: 'Xây dựng API & CSDL chịu tải.',
  graph_version: 1,
  total_nodes: 12,
  shared_nodes_count: 6,
  user_summary: {
    mastery_count: 2,
    deep_count: 1,
    applied_count: 0,
    surface_count: 1,
    needs_review_count: 0,
    placement_completed: true,
  },
}

describe('v12.0 WP-5: SE Toàn diện stays inside se_adaptive across all touchpoints', () => {
  it('AC-V12.0-10: DomainHubCard opens branch on SE Toàn diện instead of switching away', () => {
    const onSelectSeCluster = vi.fn()
    const onRequestSwitchGoal = vi.fn()

    render(
      <DomainHubCard
        domain={sampleDomain}
        hasActiveGoal
        isSeMember
        isPreferredSeCluster={false}
        isLockedByGoal={false}
        onSelectDomainRoadmap={vi.fn()}
        onSelectSeCluster={onSelectSeCluster}
        onRequestSwitchGoal={onRequestSwitchGoal}
      />,
    )

    const btn = screen.getByTestId('open-se-cluster-backend')
    expect(btn.textContent).toContain('Mở nhánh trên SE Toàn diện')
    fireEvent.click(btn)
    expect(onSelectSeCluster).toHaveBeenCalledWith('backend')
    expect(onRequestSwitchGoal).not.toHaveBeenCalled()
  })

  it('AC-V12.0-10: SePhase1TransitionCard primary button calls onSelectFocusCluster', () => {
    const onSelectFocusCluster = vi.fn()
    const onSelectGoal = vi.fn()
    const advisor: FitAdvisorResponse = {
      should_suggest_pivot: false,
      blueprints: [
        {
          blueprint_slug: 'fresher-backend',
          domain_slug: 'backend',
          title: 'Fresher Backend',
          target_role: 'Backend',
          path_mode: 'focused_domain',
          fit_score_pct: 92,
          shared_mastered_count: 6,
          reason_vi: 'Rất phù hợp.',
          is_active: false,
          is_recommended_next: true,
          inherited_nodes_count: 6,
          total_nodes_count: 12,
        },
      ],
    }

    render(
      <SePhase1TransitionCard
        advisor={advisor}
        onSelectFocusCluster={onSelectFocusCluster}
        onSelectGoal={onSelectGoal}
        onInspectCluster={vi.fn()}
        onDismiss={vi.fn()}
      />,
    )

    const cta = screen.getByTestId('se-phase1-select-goal-backend')
    expect(cta.textContent).toContain('Ưu tiên đào sâu nhánh này')
    fireEvent.click(cta)
    expect(onSelectFocusCluster).toHaveBeenCalledWith('backend')
    expect(onSelectGoal).not.toHaveBeenCalled()
  })

  it('AC-V12.0-10: Plumi se_phase1_completed opens SE roadmap instead of switch_goal_next_track', () => {
    const activePath: UserLearningPathResponse = {
      domain_slug: 'backend',
      goal_blueprint_slug: 'fresher-se-core',
      path_mode: 'se_adaptive',
      goal_type: 'full_domain',
      target_concept_slugs: [],
      goal_subgraph_slugs: [],
      weekly_minutes: 180,
      active_graph_version: 1,
      status: 'active',
      goal_nodes_total: 33,
      goal_nodes_deep_or_more: 6,
      goal_nodes_mastered: 6,
      progress_pct: 18.2,
    }
    const rec: V2RecommendationResponse = {
      domain_slug: 'se_adaptive',
      status: 'active',
      recommended_action: null,
      policy_source: 'gnn_ppo',
      state_source: 'redis_cache',
      guardrail_applied: false,
      retention_alert: false,
      checkpoint_sha256: 'abc',
      se_phase1_transition_pending: true,
    }
    const scenario = resolvePlumiScenario({
      activeView: 'domains',
      domainSlug: 'se_adaptive',
      conceptSlug: '',
      activePath,
      rec,
      advisor: null,
      discoveryCompleted: true,
      placementCompleted: true,
      learnedCount: 6,
      needsReviewCount: 0,
      isLockedByOtherGoal: false,
    })
    expect(scenario.scenarioId).toBe('se_phase1_completed')
    expect(scenario.primaryActionType).toBe('open_roadmap')
    expect(scenario.primaryCtaLabel).toContain('SE Toàn diện')
  })
})
