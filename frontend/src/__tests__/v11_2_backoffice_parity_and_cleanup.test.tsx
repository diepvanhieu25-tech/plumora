import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AiOverviewTab } from '../components/admin/AiOverviewTab'
import { AiTrainingBufferPanel } from '../components/admin/AiTrainingBufferPanel'
import { PedagogicalSanityCard } from '../components/admin/PedagogicalSanityCard'
import { parseRoute } from '../core/router'
import { resolveNotificationTarget } from '../hooks/useBackOfficeAlerts'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('Plumora v11.2 Back-Office Parity & Cleanup', () => {
  it('renders readable Vietnamese label for se_adaptive in AI Center dropdowns', () => {
    render(
      <>
        <AiOverviewTab
          analytics={{
            total_recommendations: 12,
            guardrail_intervention_rate: 0,
            fallback_rate: 0,
            redis_cache_hit_rate: 0.9,
            unmasked_policy_accuracy: 1,
            by_mode: [],
            by_domain: [],
            top_concepts: [],
            available_domains: ['backend', 'se_adaptive'],
            recent_decisions: [],
          }}
          domainFilter=""
          onDomainFilterChange={() => {}}
        />
        <PedagogicalSanityCard availableDomains={['backend', 'se_adaptive']} />
      </>,
    )

    const labels = screen.getAllByText('Nền tảng SE Toàn diện (6 Core Spine)')
    expect(labels.length).toBeGreaterThanOrEqual(2)
  })

  it('displays non_demo_samples, excluded_demo_samples and avg_behavior_prob in AiTrainingBufferPanel', () => {
    render(
      <AiTrainingBufferPanel
        bufferSummary={{
          total_transitions: 22,
          non_demo_samples: 18,
          excluded_demo_samples: 4,
          avg_behavior_prob: 0.875,
          by_domain: { backend: 18 },
          by_mode: { Learn_New: 18 },
          reward_stats: { mean: 1.25, min: 0.2, max: 2.0 },
          recent_transitions: [],
        }}
      />,
    )

    expect(screen.getByTestId('buffer-non-demo-count')).toHaveTextContent('18')
    expect(screen.getByText(/Đã loại 4 mẫu Demo\/QA/)).toBeInTheDocument()
    expect(screen.getByText('87.5%')).toBeInTheDocument()
  })

  it('routes playbook readiness alerts to playbook CMS sub-tab and uses clean cohort/removed infra routes', () => {
    expect(
      resolveNotificationTarget({
        id: 'n1',
        dedupe_key: 'cms:gap:backend:net-internet',
        category: 'cms_readiness',
        severity: 'warning',
        title: 'Thiếu Playbook',
        message: 'Playbook (< 40 ký tự)',
        target_role: 'expert',
        target_view: 'expert_domains',
        target_tab: 'playbook',
        domain_slug: 'backend',
        concept_slug: 'net-internet',
        action_url: '/backoffice/studio/domains/backend',
        read_at: null,
        dismissed_at: null,
        resolved_at: null,
        created_at: '2026-12-15T10:00:00Z',
        updated_at: '2026-12-15T10:00:00Z',
      }),
    ).toEqual({
      view: 'expert_playbook',
      cmsSubTab: 'playbook',
      domainSlug: 'backend',
      conceptSlug: 'net-internet',
    })

    expect(parseRoute('/backoffice/cohort')).toMatchObject({
      portal: 'expert',
      view: 'expert_cohort',
    })
  })
})
