import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { OnboardingDiscoveryPage } from '../pages/learner/OnboardingDiscoveryPage'
import { GoalChangeModal } from '../components/learner/GoalChangeModal'
import { MultiDomainKgNodeCard } from '../components/learner/MultiDomainKgNodeCard'
import { QuickZpdFeedbackBar } from '../components/learner/QuickZpdFeedbackBar'
import { TopicCompletionCard } from '../components/learner/TopicCompletionCard'
import type { DomainRoadmapNode, SeGoalBlueprint } from '../types'

const SAMPLE_BLUEPRINTS: SeGoalBlueprint[] = [
  {
    slug: 'fresher-se-core',
    title: 'Lộ trình Kỹ sư Phần mềm Toàn diện',
    description:
      'Khởi đầu từ 6 chủ đề nền tảng dùng chung, sau đó hệ thống thích ứng Plumora định hướng đào sâu qua 5 chuyên ngành.',
    target_role: 'Software Engineer',
    primary_domain_slug: 'backend',
    path_mode: 'se_adaptive',
    goal_nodes: Array.from({ length: 11 }, (_, i) => `n-${i}`),
    default_weekly_minutes: 240,
  },
  {
    slug: 'data-reliability-engineer',
    title: 'Kỹ Thuật Dữ Liệu',
    description: 'Pipeline ETL và Data Warehouse.',
    target_role: 'Data Engineer',
    primary_domain_slug: 'data_engineering',
    path_mode: 'focused_domain',
    goal_nodes: ['de-data-warehouse'],
    default_weekly_minutes: 210,
  },
]

describe('WP-06 Discovery, BlueprintCard Parity, Sticky Goal Modal & Out-of-Goal Review', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('does not pre-select backend in OnboardingDiscoveryPage and shows 3-step progress strip', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ completed: false, skipped: false, should_prompt_discovery: true, profile: null }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    )

    render(
      <OnboardingDiscoveryPage
        onSkipToHub={() => {}}
        onSelectBlueprintForPlacement={() => {}}
        onOpenRoadmap={() => {}}
      />,
    )

    await waitFor(() => {
      expect(screen.getByTestId('intro-start-discovery-btn')).toBeInTheDocument()
    })
    fireEvent.click(screen.getByTestId('intro-start-discovery-btn'))
    await waitFor(() => {
      expect(screen.getByTestId('survey-next-step-btn')).toBeInTheDocument()
    })
    expect(screen.getByTestId('survey-next-step-btn')).toBeDisabled()
    expect(screen.getByTestId('discovery-step-progress')).toBeInTheDocument()
    expect(screen.getByTestId('plumi-discovery-dialogue')).toBeInTheDocument()
  })

  it('removes AI/RL and ZPD jargon from GoalChangeModal, QuickZpdFeedbackBar & TopicCompletionCard and makes GoalChangeModal footer sticky', () => {
    render(
      <>
        <GoalChangeModal
          open={true}
          blueprints={SAMPLE_BLUEPRINTS}
          currentDomainSlug="backend"
          currentBlueprintSlug="fresher-se-core"
          onClose={() => {}}
          onSaved={() => {}}
        />
        <QuickZpdFeedbackBar attemptId="att-1" />
        <TopicCompletionCard
          conceptTitle="Web HTTP"
          masteryNorm={1.0}
          stabilityDays={7.0}
          onBackToRoadmap={() => {}}
        />
      </>,
    )

    const modal = screen.getByTestId('goal-change-modal')
    expect(modal.textContent).not.toContain('data_engineering')
    expect(modal.textContent).toContain('Kỹ thuật Dữ liệu')
    expect(modal.textContent).toContain('11 cột mốc cốt lõi')
    expect(screen.getByTestId('goal-modal-sticky-footer').className).toContain('sticky')

    expect(screen.getByTestId('quick-zpd-feedback-bar').textContent).not.toContain('(ZPD)')
    expect(screen.getByTestId('topic-completion-card').textContent).not.toContain('Dual-Pillar Mastery')
  })

  it('allows Playbook review and Quick Review for out-of-goal concepts that already reached >= 75%', () => {
    const masteredNode: DomainRoadmapNode = {
      node_idx: 0,
      slug: 'net-internet',
      title: 'Internet & DNS',
      tier: 1,
      is_shared: true,
      prerequisites: [],
      lesson_markdown: '',
      depth_level_norm: 1.0,
      depth_label: 'Làm chủ',
      confidence: 0.95,
      stability_s: 7.0,
      retention_ebbinghaus: 0.95,
      is_eligible: true,
      needs_review: false,
      code_practice_score: 1.0,
      highest_verified_tier: 5,
      playbook_completed: true,
      has_code_challenge: true,
    }

    render(
      <MultiDomainKgNodeCard
        node={masteredNode}
        isGoalLocked={true}
        onOpenPlaybook={() => {}}
        onStartDepthProbe={() => {}}
        onStartCodeSandbox={() => {}}
        onStartReview={() => {}}
        onRequestSwitchGoal={() => {}}
      />,
    )

    expect(screen.getByTestId('out-of-goal-playbook-net-internet')).toBeInTheDocument()
    expect(screen.getByTestId('out-of-goal-review-net-internet')).toBeInTheDocument()
  })
})
