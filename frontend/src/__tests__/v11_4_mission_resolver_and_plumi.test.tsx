import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { ActiveMissionHero } from '../components/learner/ActiveMissionHero'
import { PlumiCompanionDock } from '../components/learner/PlumiCompanionDock'
import { resolvePlumiScenario } from '../utils/plumiScenarios'
import type { DomainListItem, UserLearningPathResponse, V2RecommendationResponse } from '../types'

const SAMPLE_DOMAINS: DomainListItem[] = [
  {
    slug: 'backend',
    title: 'Backend Engineering',
    description: 'HTTP, Database, Caching',
    total_nodes: 12,
    shared_nodes_count: 6,
    graph_version: 1,
    user_summary: {
      surface_count: 0,
      applied_count: 0,
      deep_count: 0,
      mastery_count: 0,
      needs_review_count: 0,
      placement_completed: false,
    },
  },
  {
    slug: 'frontend',
    title: 'Frontend Engineering',
    description: 'DOM, Performance, Security',
    total_nodes: 10,
    shared_nodes_count: 5,
    graph_version: 1,
    user_summary: {
      surface_count: 0,
      applied_count: 0,
      deep_count: 0,
      mastery_count: 0,
      needs_review_count: 0,
      placement_completed: false,
    },
  },
]

const SAMPLE_REC_ACTIVE: V2RecommendationResponse = {
  domain_slug: 'backend',
  status: 'active',
  recommended_action: {
    concept_slug: 'net-internet',
    title: 'Internet & DNS',
    tier: 1,
    learning_mode: 'Learn_New',
    reason_vi: 'Bắt đầu từ nền tảng mạng.',
    target_domain_slug: 'backend',
  },
  policy_source: 'gnn_ppo',
  state_source: 'postgres_cache_warm',
  guardrail_applied: false,
  retention_alert: false,
  checkpoint_sha256: 'abc',
}

describe('WP-05 Unified Mission State Machine & Plumi Harmony', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('aligns ActiveMissionHero and Plumi in no_goal state without defaulting to backend or demanding placement', () => {
    render(
      <>
        <ActiveMissionHero
          domains={SAMPLE_DOMAINS}
          totalProficient={0}
          totalNodes={33}
          needsReview={0}
          activePath={null}
          discoveryCompleted={true}
          onSelectDomainRoadmap={() => {}}
          onStartPlacement={() => {}}
        />
        <PlumiCompanionDock
          activeView="domains"
          domainSlug=""
          conceptSlug="net-internet"
          recDomainSlug=""
          activePath={null}
          discoveryCompleted={true}
          bootstrapSettled={true}
          placementCompleted={false}
          learnedCount={0}
          needsReviewCount={0}
          initialRec={null}
          progressVersion={0}
          onNavigateNextStep={() => {}}
          onOpenRoadmap={() => {}}
          onOpenHub={() => {}}
          onStartDiscovery={() => {}}
          onProgressMutated={() => {}}
        />
      </>,
    )

    expect(screen.getByTestId('hero-stage-no_goal')).toBeInTheDocument()
    expect(screen.queryByTestId('hero-stage-placement')).toBeNull()
    expect(screen.queryByText(/Bước 2\/2/i)).toBeNull()
    expect(screen.getByTestId('plumi-nudge-badge').textContent).toContain('Chưa chọn mục tiêu')
    expect(screen.queryByText(/Định vị đầu vào/i)).toBeNull()
  })

  it('does not trigger Backend placement for se_adaptive goal and aligns Hero + Plumi', () => {
    const sePath: UserLearningPathResponse = {
      domain_slug: 'backend',
      goal_blueprint_slug: 'fresher-se-core',
      goal_type: 'target_concept',
      path_mode: 'se_adaptive',
      target_concept_slugs: ['net-internet'],
      goal_subgraph_slugs: ['net-internet', 'os-basics'],
      weekly_minutes: 240,
      active_graph_version: 1,
      status: 'active',
      goal_nodes_total: 24,
      goal_nodes_deep_or_more: 0,
      goal_nodes_mastered: 0,
      progress_pct: 0,
    }
    render(
      <ActiveMissionHero
        domains={SAMPLE_DOMAINS}
        totalProficient={0}
        totalNodes={33}
        needsReview={0}
        activePath={sePath}
        initialRec={{ ...SAMPLE_REC_ACTIVE, domain_slug: 'se_adaptive' }}
        discoveryCompleted={true}
        onSelectDomainRoadmap={() => {}}
        onStartPlacement={() => {}}
      />,
    )

    expect(screen.getByTestId('hero-stage-active')).toBeInTheDocument()
    expect(screen.queryByTestId('hero-stage-placement')).toBeNull()

    const scenario = resolvePlumiScenario({
      activeView: 'domains',
      domainSlug: 'backend',
      conceptSlug: 'net-internet',
      activePath: sePath,
      rec: { ...SAMPLE_REC_ACTIVE, domain_slug: 'se_adaptive' },
      advisor: null,
      discoveryCompleted: true,
      bootstrapSettled: true,
      placementCompleted: false,
      learnedCount: 0,
      needsReviewCount: 0,
      isLockedByOtherGoal: false,
    })
    expect(scenario.scenarioId).toBe('active_guiding')
  })

  it('uses unified 10-question discovery copy (no stale 4 câu) across Hero and Plumi', () => {
    render(
      <ActiveMissionHero
        domains={SAMPLE_DOMAINS}
        totalProficient={0}
        totalNodes={33}
        needsReview={0}
        activePath={null}
        discoveryCompleted={false}
        onSelectDomainRoadmap={() => {}}
        onStartDiscovery={() => {}}
      />,
    )
    expect(screen.getByTestId('hero-stage-discovery').textContent).toContain('4 câu')
    expect(screen.getByTestId('hero-stage-discovery').textContent).not.toContain('10 câu')

    const discScenario = resolvePlumiScenario({
      activeView: 'domains',
      domainSlug: '',
      conceptSlug: 'net-internet',
      activePath: null,
      rec: null,
      advisor: null,
      discoveryCompleted: false,
      bootstrapSettled: true,
      placementCompleted: false,
      learnedCount: 0,
      needsReviewCount: 0,
      isLockedByOtherGoal: false,
    })
    expect(discScenario.scenarioId).toBe('discovery')
    expect(discScenario.guidanceText).toContain('4 câu')
    expect(discScenario.guidanceText).not.toContain('10 câu')
  })

  it('suppresses floating speech nudges in Focus Mode even when progressVersion increases', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify(SAMPLE_REC_ACTIVE), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    )

    const { rerender } = render(
      <PlumiCompanionDock
        activeView="depth_probe"
        domainSlug="backend"
        conceptSlug="net-internet"
        recDomainSlug="backend"
        activePath={null}
        discoveryCompleted={true}
        bootstrapSettled={true}
        placementCompleted={true}
        learnedCount={1}
        needsReviewCount={0}
        initialRec={SAMPLE_REC_ACTIVE}
        progressVersion={0}
        onNavigateNextStep={() => {}}
        onOpenRoadmap={() => {}}
        onOpenHub={() => {}}
        onStartDiscovery={() => {}}
        onProgressMutated={() => {}}
      />,
    )

    rerender(
      <PlumiCompanionDock
        activeView="depth_probe"
        domainSlug="backend"
        conceptSlug="net-internet"
        recDomainSlug="backend"
        activePath={null}
        discoveryCompleted={true}
        bootstrapSettled={true}
        placementCompleted={true}
        learnedCount={1}
        needsReviewCount={0}
        initialRec={SAMPLE_REC_ACTIVE}
        progressVersion={1}
        onNavigateNextStep={() => {}}
        onOpenRoadmap={() => {}}
        onOpenHub={() => {}}
        onStartDiscovery={() => {}}
        onProgressMutated={() => {}}
      />,
    )

    expect(screen.queryByTestId('plumi-speech-nudge')).toBeNull()
  })
})
