import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as adminApi from '../api/adminApi'
import { apiLogout } from '../api/authApi'
import * as expertApi from '../api/expertApi'
import { setAuthToken } from '../api/httpClient'
import { AiRegistryTab } from '../components/admin/AiRegistryTab'
import { InfoTooltip } from '../components/ui/InfoTooltip'
import { BackOfficeAppShell } from '../shells/BackOfficeAppShell'
import type { OnlineRlStatusResponse } from '../types/admin'
import { clearBackofficeCache, getCached, invalidateCache, setCached } from '../utils/backofficeCache'
import { persistDraftQuestionsAndLab } from '../utils/copilotBundle'

vi.mock('../api/adminApi', async () => {
  const actual = await vi.importActual<typeof import('../api/adminApi')>('../api/adminApi')
  return {
    ...actual,
    apiAdminListUsers: vi.fn(),
  }
})

vi.mock('../api/expertApi', async () => {
  const actual = await vi.importActual<typeof import('../api/expertApi')>('../api/expertApi')
  return {
    ...actual,
    apiExpertCreateQuestion: vi.fn(),
    apiExpertPublishCodeChallenge: vi.fn(),
  }
})

afterEach(() => {
  clearBackofficeCache()
  cleanup()
  vi.clearAllMocks()
})

describe('Plumora v10.3 Back-Office Craft, Whole-Card Click & SWR Cache', () => {
  it('removes redundant Admin/Title breadcrumb from Floating Top Bar Header', async () => {
    vi.mocked(adminApi.apiAdminListUsers).mockResolvedValue({ total: 0, users: [] })
    render(
      <BackOfficeAppShell
        user={{
          id: 'u-adm',
          username: 'admin',
          display_name: 'Quản trị Hệ thống',
          role: 'admin',
          state_version: 1,
        }}
        activeView="admin_users"
        onNavigate={vi.fn()}
        onLogout={vi.fn().mockResolvedValue(undefined)}
      />,
    )

    await waitFor(() => expect(adminApi.apiAdminListUsers).toHaveBeenCalled())
    const header = document.querySelector('header')
    expect(header).not.toBeNull()
    expect(header?.className).toContain('rounded-2xl')
    expect(header?.textContent).not.toContain('Quản trị viên /')
    expect(screen.getByTestId('bo-account-badge')).toHaveTextContent('Quản trị Hệ thống')
    expect(screen.getByTestId('bo-account-badge')).toHaveTextContent('Quản trị viên')
    expect(screen.getByTestId('bo-account-badge').getAttribute('title')).toContain('@admin')
    expect(screen.queryByTestId('bo-account-menu-trigger')).toBeNull()
  })

  it('supports clicking anywhere on an AiRegistryTab model card without losing Delete isolation', async () => {
    const status: OnlineRlStatusResponse = {
      buffer_count: 10,
      kl_target_max: 0.02,
      active_model: {
        model_id: 'm-prod',
        version_tag: 'gnn_ppo_v6_base',
        checkpoint_sha256: '9876e87b0b0bff18',
        is_active: true,
        gate_verdict: 'PASSED',
        kl_divergence: 0.0,
        created_at: '2026-12-07T00:00:00Z',
        eval_metrics: { invalid_action_rate_unmasked: 0.001, masked_violation_rate: 0.0, mean_reward_ratio_vs_prod: 1.0 },
      },
      models: [
        {
          model_id: 'm-prod',
          version_tag: 'gnn_ppo_v6_base',
          checkpoint_sha256: '9876e87b0b0bff18',
          is_active: true,
          gate_verdict: 'PASSED',
          kl_divergence: 0.0,
          created_at: '2026-12-07T00:00:00Z',
          eval_metrics: { invalid_action_rate_unmasked: 0.001, masked_violation_rate: 0.0, mean_reward_ratio_vs_prod: 1.0 },
        },
        {
          model_id: 'm-cand-1',
          version_tag: 'gnn_ppo_online_20261208_01',
          checkpoint_sha256: 'deadbeef00001111',
          is_active: false,
          gate_verdict: 'BLOCKED',
          kl_divergence: 0.0412,
          created_at: '2026-12-08T00:00:00Z',
          eval_metrics: { invalid_action_rate_unmasked: 0.08, masked_violation_rate: 0.0, mean_reward_ratio_vs_prod: 0.99 },
        },
      ],
    }

    render(
      <AiRegistryTab status={status} loading={false} onChanged={vi.fn().mockResolvedValue(undefined)} />,
    )

    // Initially m-cand-1 is selected; the stretched select button covers the whole prod card.
    const prodSelect = screen.getByTestId('select-model-gnn_ppo_v6_base')
    expect(prodSelect).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(prodSelect)
    expect(prodSelect).toHaveAttribute('aria-pressed', 'true')
    // No nested interactive controls: Trash is never inside the select button.
    expect(prodSelect.querySelector('button')).toBeNull()

    // Click Delete button inside candidate card without changing selection
    fireEvent.click(screen.getByTestId('delete-model-gnn_ppo_online_20261208_01'))
    expect(screen.getByRole('button', { name: 'Xóa phiên bản' })).toBeInTheDocument()
    expect(prodSelect).toHaveAttribute('aria-pressed', 'true')
  })

  it('clears the Back-Office cache at every auth session boundary (logout & token reset)', async () => {
    setCached('admin-users:all', { total: 2 })
    setAuthToken(null)
    expect(getCached('admin-users:all')).toBeNull()

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(null, { status: 204 }))
    try {
      setCached('admin-users:all', { total: 2 })
      await apiLogout()
      expect(getCached('admin-users:all')).toBeNull()
    } finally {
      fetchSpy.mockRestore()
    }
  })

  it('InfoTooltip opens on touch tap, links via aria-describedby, and closes on Escape (button & window)', () => {
    render(<InfoTooltip text="Giải thích kỹ thuật" label="Chi tiết" />)
    const trigger = screen.getByRole('button', { name: 'Chi tiết' })
    const tip = screen.getByRole('tooltip', { hidden: true })
    expect(trigger).toHaveAttribute('aria-describedby', tip.id)
    expect(tip).not.toBeVisible()

    // Simulate mobile tap compatibility sequence: pointerEnter(touch) -> focus -> click
    fireEvent.pointerEnter(trigger, { pointerType: 'touch' })
    fireEvent.focus(trigger)
    fireEvent.click(trigger)
    expect(tip).toBeVisible()

    // Dismiss via window Escape (WCAG 1.4.13 even when hovered without focus)
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(tip).not.toBeVisible()

    // Re-open via click and dismiss via button keydown Escape
    fireEvent.click(trigger)
    expect(tip).toBeVisible()
    fireEvent.keyDown(trigger, { key: 'Escape' })
    expect(tip).not.toBeVisible()
  })

  it('caches and invalidates Back-Office payloads via backofficeCache', () => {
    setCached('ai-center:all', { total: 42 })
    setCached('admin-users:all', { total: 2 })
    expect(getCached<{ total: number }>('ai-center:all')).toEqual({ total: 42 })

    invalidateCache('ai-center:')
    expect(getCached('ai-center:all')).toBeNull()
    expect(getCached<{ total: number }>('admin-users:all')).toEqual({ total: 2 })
  })

  it('surfaces explicit warnings in persistDraftQuestionsAndLab when Copilot question or Lab save fails', async () => {
    vi.mocked(expertApi.apiExpertCreateQuestion).mockRejectedValueOnce(new Error('Rubric weights must sum to 1.0'))
    vi.mocked(expertApi.apiExpertPublishCodeChallenge).mockRejectedValueOnce(new Error('Starter code passed unexpectedly'))

    const res = await persistDraftQuestionsAndLab('http-protocol', {
      concept_slug: 'http-protocol',
      title: 'HTTP',
      sdlc_cluster: 'backend',
      tier: 2,
      lifecycle_status: 'draft',
      lesson_markdown: '## HTTP',
      diagram_dsl_json: {},
      questions: [
        { depth_tier: 3, task_type: 'troubleshooting', prompt: 'Q3' },
      ],
      engineering_lab: {
        title: 'Lab 1',
        language: 'python',
        prompt: 'Fix bug',
        buggy_starter_code: 'def f(): return 1',
        solution_code: 'def f(): return 1',
        test_cases: [],
      },
    })

    expect(res.questionsSaved).toBe(0)
    expect(res.labSaved).toBe(false)
    expect(res.warnings).toHaveLength(2)
    expect(res.warnings[0]).toContain('Rubric weights')
    expect(res.warnings[1]).toContain('Starter code passed')
  })
})
