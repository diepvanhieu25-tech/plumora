import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import * as api from '../api'

const EMOJI_RE = /\p{Extended_Pictographic}/u

const SLICE3_SOURCES = import.meta.glob<string>(
  [
    '../pages/expert/ExpertDomainsPage.tsx',
    '../pages/expert/ExpertQuestionsPage.tsx',
    '../pages/expert/ExpertCodeChallengesPage.tsx',
    '../pages/admin/AdminAiCenterPage.tsx',
  ],
  { query: '?raw', import: 'default', eager: true },
)

describe('Back-Office Consolidated Studio & Admin AI Center (SCR-15..SCR-18)', () => {
  it('exports all consolidated Expert and Admin pages without Unicode emojis (INV-UI-01)', async () => {
    const scr15 = await import('../pages/expert/ExpertDomainsPage')
    const scr16 = await import('../pages/expert/ExpertQuestionsPage')
    const scr17 = await import('../pages/expert/ExpertCodeChallengesPage')
    const aiCenter = await import('../pages/admin/AdminAiCenterPage')

    expect(scr15.ExpertDomainsPage).toBeDefined()
    expect(scr16.ExpertQuestionsPage).toBeDefined()
    expect(scr17.ExpertCodeChallengesPage).toBeDefined()
    expect(aiCenter.AdminAiCenterPage).toBeDefined()

    expect(Object.keys(SLICE3_SOURCES).length).toBe(4)
    for (const [filePath, src] of Object.entries(SLICE3_SOURCES)) {
      expect(EMOJI_RE.test(src), `Found disallowed Unicode emoji in ${filePath}`).toBe(false)
    }
  })

  it('disables Online RL micro-batch CTA when buffer < batch_size or KL > 0.05 and enables when valid', async () => {
    vi.spyOn(api, 'apiAdminGetRlAnalytics').mockResolvedValue({
      total_recommendations: 0,
      guardrail_intervention_rate: 0,
      fallback_rate: 0,
      redis_cache_hit_rate: 1,
      by_mode: [],
      by_domain: [],
      top_concepts: [],
      recent_decisions: [],
    })
    const spy = vi.spyOn(api, 'apiAdminGetOnlineRlStatus').mockResolvedValue({
      buffer_count: 22,
      kl_target_max: 0.02,
      active_model: null,
      models: [],
    })

    const { AdminAiCenterPage } = await import('../pages/admin/AdminAiCenterPage')
    render(<AdminAiCenterPage initialTab="training" />)

    // D-83: buffer_count=22 auto-selects Pilot (16) preset so CTA is immediately usable from rl:online_ready
    const btn = (await screen.findByTestId('run-micro-batch-btn')) as HTMLButtonElement
    await waitFor(() => {
      expect(btn.disabled).toBe(false)
    })

    // Switching to Standard (128) preset disables CTA because 22 < 128
    fireEvent.click(screen.getByTestId('batch-preset-128'))
    await waitFor(() => {
      expect(screen.getByText(/22 \/ 128 mẫu/i)).toBeTruthy()
    })
    expect(btn.disabled).toBe(true)

    const batchInput = screen.getByLabelText(/Số mẫu mỗi lô/i) as HTMLInputElement
    fireEvent.change(batchInput, { target: { value: '16' } })
    expect(btn.disabled).toBe(false)

    // Invalid KL (> 0.05) surfaces explicit validation message and disables button
    const klInput = document.getElementById('kl-target-input') as HTMLInputElement
    fireEvent.change(klInput, { target: { value: '0.1' } })
    expect(btn.disabled).toBe(true)
    expect(screen.getByText(/0.005 đến 0.05/)).toBeInTheDocument()

    // Clearing batch_size keeps button disabled
    fireEvent.change(batchInput, { target: { value: '' } })
    expect(btn.disabled).toBe(true)

    spy.mockRestore()
  })
})
