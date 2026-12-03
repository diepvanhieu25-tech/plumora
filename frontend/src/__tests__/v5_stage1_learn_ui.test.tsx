import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ArchitectureMotionPlayer } from '../components/learner/ArchitectureMotionPlayer'
import { ColdStartGoalWizard } from '../components/learner/ColdStartGoalWizard'
import { ConceptJourneyStepper } from '../components/learner/ConceptJourneyStepper'
import { NotificationPopover } from '../components/learner/NotificationPopover'
import { PlaybookQuickCheckPanel } from '../components/learner/PlaybookQuickCheckPanel'
import { QuickZpdFeedbackBar } from '../components/learner/QuickZpdFeedbackBar'
import { RoadmapDagCanvas } from '../components/learner/RoadmapDagCanvas'
import { SeCompetencyRadarChart } from '../components/learner/SeCompetencyRadarChart'
import type { DiagramDsl, DomainRoadmapNode, SeGoalBlueprint } from '../types'

const SAMPLE_DSL: DiagramDsl = {
  title: 'HTTP Request Lifecycle',
  nodes: [
    { id: 'client', label: 'Browser Client', x: 90, y: 100 },
    { id: 'dns', label: 'DNS Resolver', x: 280, y: 100 },
    { id: 'server', label: 'Origin Server', x: 490, y: 100 },
  ],
  edges: [
    { from: 'client', to: 'dns', label: 'Lookup' },
    { from: 'client', to: 'server', label: 'TLS + HTTP' },
  ],
  steps: [
    { title: 'DNS Lookup', description: 'Resolve domain to IP', active_nodes: ['client', 'dns'], active_edges: [['client', 'dns']] },
    { title: 'HTTP Request', description: 'Send GET over TLS', active_nodes: ['client', 'server'], active_edges: [['client', 'server']] },
  ],
  failure_scenario: {
    title: 'DNS Timeout',
    description: 'Recursive resolver drops UDP packet.',
    failed_nodes: ['dns'],
    mitigation: 'Configure local DNS cache + retry with backoff.',
  },
  micro_checks: [
    {
      id: 'mc1',
      question: 'Which step happens before TCP handshake?',
      options: { A: 'DNS Resolution', B: 'HTTP 200 OK' },
      correct_key: 'A',
    },
  ],
}

const SAMPLE_BLUEPRINTS: SeGoalBlueprint[] = [
  {
    slug: 'backend-api-architect',
    title: 'Backend API Architect',
    description: 'Design resilient APIs & relational storage.',
    target_role: 'Backend Software Engineer',
    primary_domain_slug: 'backend',
    goal_nodes: ['sec-api', 'cache-redis'],
    default_weekly_minutes: 240,
  },
]

describe('Plumora v5 Stage 1 Learn UI Components', () => {
  it('renders ArchitectureMotionPlayer with failure injection and PlaybookQuickCheckPanel without leaking answers', () => {
    const onSelect = vi.fn()
    render(
      <>
        <ArchitectureMotionPlayer dsl={SAMPLE_DSL} />
        <PlaybookQuickCheckPanel
          microChecks={SAMPLE_DSL.micro_checks ?? []}
          selectedAnswers={{}}
          onSelectAnswer={onSelect}
          isPlaybookCompleted={false}
          submitting={false}
          cooldownSeconds={0}
          errorFeedback={null}
          onSubmit={vi.fn()}
        />
      </>,
    )
    expect(screen.getByTestId('architecture-motion-player')).toBeInTheDocument()
    expect(screen.getAllByText(/DNS Lookup/).length).toBeGreaterThanOrEqual(1)

    fireEvent.click(screen.getByTestId('diagram-inject-failure-btn'))
    expect(screen.getByText(/DNS Timeout/)).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('micro-check-opt-mc1-A'))
    expect(onSelect).toHaveBeenCalledWith('mc1', 'A')
    expect(screen.queryByText(/Chính xác!/i)).not.toBeInTheDocument()
  })

  it('renders SeCompetencyRadarChart for 5 SDLC clusters', () => {
    render(
      <SeCompetencyRadarChart
        radar={{
          backend: 0.75,
          frontend: 0.5,
          devops: 0.25,
          data_engineering: 0.5,
          testing_qa: 0.75,
        }}
      />,
    )
    expect(screen.getByTestId('se-competency-radar')).toBeInTheDocument()
    expect(screen.getAllByText('Backend').length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText('Data Eng').length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText('Testing/QA').length).toBeGreaterThanOrEqual(1)
  })

  it('renders ColdStartGoalWizard and QuickZpdFeedbackBar', () => {
    render(
      <>
        <ColdStartGoalWizard
          blueprints={SAMPLE_BLUEPRINTS}
          onStartDiagnostic={vi.fn()}
          onOpenRoadmap={vi.fn()}
        />
        <QuickZpdFeedbackBar attemptId="00000000-0000-0000-0000-000000000001" />
      </>,
    )
    expect(screen.getByTestId('cold-start-goal-wizard')).toBeInTheDocument()
    expect(screen.getByTestId('goal-blueprint-backend-api-architect')).toBeInTheDocument()
    expect(screen.getByTestId('quick-zpd-feedback-bar')).toBeInTheDocument()
    expect(screen.getByTestId('zpd-btn-just_right')).toBeInTheDocument()
  })

  it('renders NotificationPopover, ConceptJourneyStepper, and RoadmapDagCanvas', () => {
    const sampleNodes: DomainRoadmapNode[] = [
      {
        node_idx: 0,
        slug: 'os-basics',
        title: 'Hệ điều hành',
        tier: 1,
        is_shared: true,
        prerequisites: [],
        lesson_markdown: '',
        depth_level_norm: 0.75,
        depth_label: 'Deep Understanding',
        confidence: 0.85,
        stability_s: 5,
        retention_ebbinghaus: 0.9,
        is_eligible: true,
        needs_review: false,
        code_practice_score: 0,
        has_code_challenge: true,
        playbook_completed: true,
      },
      {
        node_idx: 1,
        slug: 'de-data-modeling',
        title: 'Mô hình hóa Dữ liệu',
        tier: 2,
        is_shared: false,
        prerequisites: ['os-basics'],
        lesson_markdown: '',
        depth_level_norm: 0,
        depth_label: 'Untested',
        confidence: 0,
        stability_s: 3,
        retention_ebbinghaus: 1,
        is_eligible: true,
        needs_review: false,
        code_practice_score: 0,
        has_code_challenge: true,
        playbook_completed: false,
      },
    ]

    render(
      <>
        <NotificationPopover
          domains={[]}
          totalDueReviews={0}
          onNavigateRoadmap={vi.fn()}
          onNavigatePlacement={vi.fn()}
        />
        <ConceptJourneyStepper currentStep="playbook" playbookCompleted={false} depthNorm={0} />
        <RoadmapDagCanvas
          nodes={sampleNodes}
          recommendedSlug="de-data-modeling"
          onOpenPlaybook={vi.fn()}
          onStartDepthProbe={vi.fn()}
          onStartCodeSandbox={vi.fn()}
          onStartReview={vi.fn()}
        />
      </>,
    )
    fireEvent.click(screen.getByTestId('header-notifications-btn'))
    expect(screen.getByTestId('notifications-popover')).toBeInTheDocument()
    expect(screen.getByTestId('concept-journey-stepper')).toBeInTheDocument()
    expect(screen.getByTestId('roadmap-dag-canvas')).toBeInTheDocument()
  })
})
