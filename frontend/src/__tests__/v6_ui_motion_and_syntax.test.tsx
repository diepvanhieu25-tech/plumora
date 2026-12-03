import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as api from '../api'
import { RlLearningCurveChart } from '../components/admin/RlLearningCurveChart'
import { DomainHubCard } from '../components/learner/DomainHubCard'
import { AnimatedCounter } from '../components/ui/AnimatedCounter'
import { InteractiveEbbinghausCurve } from '../components/ui/InteractiveEbbinghausCurve'
import { MicroservicesTopologyDiagram } from '../components/ui/MicroservicesTopologyDiagram'
import { AdminOnlineRlPage } from '../pages/admin/AdminOnlineRlPage'
import { AdminRlObservabilityPage } from '../pages/admin/AdminRlObservabilityPage'
import { extractErrorLineNumber, tokenizeCodeLine } from '../utils/syntaxTokenizer'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('Plumora v6.1 UI, Motion, Interactive Diagrams & Syntax Highlighting (D-54)', () => {
  it('tokenizes SQL, Python, and JavaScript lines cleanly without raw HTML injection', () => {
    const sqlTokens = tokenizeCodeLine(
      "SELECT id, title FROM concepts WHERE slug = '<script>alert(1)</script>' -- check",
      'sql',
    )
    expect(sqlTokens.some((t) => t.type === 'keyword' && t.value === 'SELECT')).toBe(true)
    expect(sqlTokens.some((t) => t.type === 'keyword' && t.value === 'WHERE')).toBe(true)
    expect(sqlTokens.some((t) => t.type === 'string' && t.value.includes('<script>'))).toBe(true)
    expect(sqlTokens.some((t) => t.type === 'comment' && t.value === '-- check')).toBe(true)

    const pyTokens = tokenizeCodeLine('def solve(n): return n + 42 # ok', 'python')
    expect(pyTokens.some((t) => t.type === 'keyword' && t.value === 'def')).toBe(true)
    expect(pyTokens.some((t) => t.type === 'function' && t.value === 'solve')).toBe(true)
    expect(pyTokens.some((t) => t.type === 'number' && t.value === '42')).toBe(true)
    expect(pyTokens.some((t) => t.type === 'comment' && t.value === '# ok')).toBe(true)

    const jsTokens = tokenizeCodeLine('const x = fetchData(10)', 'javascript')
    expect(jsTokens.some((t) => t.type === 'keyword' && t.value === 'const')).toBe(true)
    expect(jsTokens.some((t) => t.type === 'function' && t.value === 'fetchData')).toBe(true)

    expect(extractErrorLineNumber('File "main.py", line 7, in solve')).toBe(7)
    expect(extractErrorLineNumber('SyntaxError at :12:4')).toBe(12)
  })

  it('renders AnimatedCounter with final formatted value immediately in jsdom / reduced-motion', () => {
    render(<AnimatedCounter value={0.9572} decimals={4} prefix="R2=" suffix="%" />)
    expect(screen.getByText('R2=0.9572%')).toBeInTheDocument()
  })

  it('renders DomainHubCard as a clean track item without AI placeholder images', () => {
    const onSelect = vi.fn()
    render(
      <DomainHubCard
        domain={{
          slug: 'backend',
          title: 'Kỹ thuật Backend',
          description: 'API, Transaction, Redis và Bảo mật',
          total_nodes: 12,
          shared_nodes_count: 5,
          graph_version: 1,
          user_summary: {
            placement_completed: true,
            surface_count: 1,
            applied_count: 2,
            deep_count: 3,
            mastery_count: 2,
            needs_review_count: 1,
          },
        }}
        onSelectDomainRoadmap={onSelect}
      />,
    )

    expect(screen.queryByRole('img')).toBeNull()
    expect(screen.getByText('Kỹ thuật Backend')).toBeInTheDocument()
    expect(screen.getByText('BE')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục Lộ trình/i }))
    expect(onSelect).toHaveBeenCalledWith('backend')
  })

  it('renders InteractiveEbbinghausCurve & MicroservicesTopologyDiagram and updates on controls', () => {
    render(
      <>
        <InteractiveEbbinghausCurve theme="dark" />
        <MicroservicesTopologyDiagram />
      </>,
    )

    expect(screen.getByTestId('interactive-ebbinghaus-curve')).toBeInTheDocument()
    const slider = screen.getByLabelText('Ngày kiểm tra trí nhớ') as HTMLInputElement
    fireEvent.change(slider, { target: { value: '18' } })
    expect(screen.getByText(/Ngày 18:/)).toBeInTheDocument()

    expect(screen.getByTestId('microservices-topology-diagram')).toBeInTheDocument()
    expect(screen.getByText(/recommendation-ai-svc/)).toBeInTheDocument()
  })

  it('switches Back-Office Sub-Tabs cleanly in AdminRlObservabilityPage and AdminOnlineRlPage', async () => {
    vi.spyOn(api, 'apiAdminGetRlAnalytics').mockResolvedValue({
      domain_filter: null,
      total_recommendations: 12,
      guardrail_intervention_rate: 0.08,
      fallback_rate: 0,
      redis_cache_hit_rate: 0.75,
      unmasked_policy_accuracy: 0.99,
      critic_explained_variance_r2: 0.957,
      follow_through_rate: 0.85,
      zpd_distribution: { from_outcomes: { zpd_hit_rate: 0.8 } },
      by_mode: [{ mode: 'Learn_New', count: 8, share_pct: 66.7 }],
      top_concepts: [{ concept_slug: 'net-internet', count: 5, share_pct: 41.7 }],
      recent_decisions: [],
      available_domains: ['backend', 'frontend'],
      training_data_quality_gate_status: {
        total_buffer_samples: 120,
        pilot_samples: 20,
        by_graph_version: { 'backend@v1': 120 },
        max_homogeneous_batch: 120,
        min_pilot_batch_size: 16,
        behavior_prob_valid_rate: 1,
        non_trivial_transition_rate: 0.9,
        retrain_recommended: false,
        status: 'READY',
      },
    } as never)

    vi.spyOn(api, 'apiAdminGetOnlineRlStatus').mockResolvedValue({
      buffer_count: 42,
      kl_target_max: 0.02,
      active_model: null,
      models: [],
    })

    render(<AdminRlObservabilityPage onNavigate={() => {}} />)
    await waitFor(() => {
      expect(screen.getByTestId('bo-rl-obs-tab-logs')).toBeInTheDocument()
    })
    fireEvent.click(screen.getByTestId('bo-rl-obs-tab-logs'))
    expect(screen.getByText(/Lịch sử Quyết định & Thích ứng RL/i)).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('bo-rl-obs-tab-whatif'))
    expect(screen.getByTestId('admin-run-sanity-checks-btn')).toBeInTheDocument()

    cleanup()
    render(<AdminOnlineRlPage onNavigate={() => {}} />)
    await waitFor(() => {
      expect(screen.getByTestId('experience-buffer-inspector')).toBeInTheDocument()
    })
    fireEvent.click(screen.getByTestId('bo-online-rl-tab-policy'))
    expect(screen.getByTestId('admin-policy-inspector')).toBeInTheDocument()
  })

  it('renders RlLearningCurveChart with gridlines and interactive point hover tooltip', () => {
    render(
      <RlLearningCurveChart
        versionTag="gnn_ppo_v5_base"
        trainingHistory={{
          points: [
            { step: 10000, reward: 22.5, completion_rate: 0.45, critic_r2: 0.72 },
            { step: 60000, reward: 48.1, completion_rate: 0.78, critic_r2: 0.89 },
            { step: 120000, reward: 65.25, completion_rate: 0.91, critic_r2: 0.957 },
          ],
        }}
      />,
    )

    const chart = screen.getByTestId('admin-rl-learning-curve')
    expect(chart).toBeInTheDocument()
    expect(chart.textContent).toContain('Max Reward: 65.25')

    const hitTargets = chart.querySelectorAll('circle[fill="transparent"]')
    expect(hitTargets.length).toBe(3)
    fireEvent.mouseEnter(hitTargets[2])
    const tooltip = screen.getByTestId('rl-curve-tooltip')
    expect(tooltip.textContent).toContain('65.25')
    expect(tooltip.textContent).toContain('91.0%')
    expect(tooltip.textContent).toContain('0.957')
  })
})
