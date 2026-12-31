import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import * as expertApi from '../api/expertApi'
import { AiOverviewTab } from '../components/admin/AiOverviewTab'
import { clearBackofficeCache, isCacheFresh, setCached } from '../utils/backofficeCache'
import type { AdminRlAnalyticsResponse } from '../types/admin'

describe('v12.0 WP-2: Back-Office fluidity, cache freshness & zero redundant graph fetches', () => {
  it('AC-V12.0-04: AiOverviewTab uses top_concepts[].title without calling apiExpertGetDomainGraph', () => {
    const graphSpy = vi.spyOn(expertApi, 'apiExpertGetDomainGraph')
    const analytics: AdminRlAnalyticsResponse = {
      total_recommendations: 10,
      guardrail_intervention_rate: 0.1,
      fallback_rate: 0,
      redis_cache_hit_rate: 0.9,
      available_domains: ['backend', 'frontend'],
      by_mode: [{ mode: 'Learn_New', count: 10, share_pct: 100 }],
      by_domain: [{ domain_slug: 'backend', count: 10, share_pct: 100 }],
      top_concepts: [{ concept_slug: 'net-internet', title: 'Cơ chế Internet', count: 6, share_pct: 60 }],
      recent_decisions: [],
    }

    render(
      <AiOverviewTab
        analytics={analytics}
        domainFilter=""
        onDomainFilterChange={vi.fn()}
      />,
    )

    expect(screen.getByText('Cơ chế Internet')).toBeInTheDocument()
    expect(graphSpy).not.toHaveBeenCalled()
    graphSpy.mockRestore()
  })

  it('AC-V12.0-04: AiOverviewTab shows height-preserving skeleton when loading without data', () => {
    render(
      <AiOverviewTab
        analytics={null}
        loading
        domainFilter=""
        onDomainFilterChange={vi.fn()}
      />,
    )
    expect(screen.getByTestId('ai-overview-skeleton')).toBeInTheDocument()
  })

  it('AC-V12.0-04: backofficeCache.isCacheFresh tracks 15s freshness window', () => {
    clearBackofficeCache()
    expect(isCacheFresh('ai-center:all')).toBe(false)
    setCached('ai-center:all', { ok: true })
    expect(isCacheFresh('ai-center:all', 15_000)).toBe(true)
  })
})
