import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as api from '../api'
import * as adminApi from '../api/adminApi'
import * as expertApi from '../api/expertApi'
import { BackOfficeLoginPage } from '../pages/auth/BackOfficeLoginPage'
import { ExpertDomainsPage } from '../pages/expert/ExpertDomainsPage'
import { BackOfficeAppShell } from '../shells/BackOfficeAppShell'
import { clearBackofficeCache } from '../utils/backofficeCache'

vi.mock('../api', async () => {
  const actual = await vi.importActual<typeof import('../api')>('../api')
  return {
    ...actual,
    apiGetDomains: vi.fn(),
    apiExpertListDomains: vi.fn(),
    apiExpertGetDomainGraph: vi.fn(),
    apiExpertGetDomainReadiness: vi.fn(),
    apiExpertListGoalBlueprints: vi.fn(),
  }
})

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
    apiExpertGetDomainGraph: vi.fn(),
    apiExpertGetDomainReadiness: vi.fn(),
    apiExpertListGoalBlueprints: vi.fn(),
  }
})

afterEach(() => {
  clearBackofficeCache()
  cleanup()
  vi.clearAllMocks()
})

describe('Plumora v10.4 Neutral Graphite Palette & 2-Space CMS Redesign (D-69)', () => {
  it('renders semantic MSU Green Brand Rail (bg-brand) and Unified Single-Row Top Bar with page title', async () => {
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
    const shell = screen.getByTestId('backoffice-app-shell')
    expect(shell).toHaveAttribute('data-portal', 'backoffice')
    const rail = screen.getByRole('complementary', { name: 'Thanh điều hướng Back-Office' })
    expect(rail.className).toContain('bg-brand')
    expect(rail.className).not.toMatch(/bg-\[#/)

    const header = document.querySelector('header')
    expect(header?.textContent).toContain('Tài khoản & Phân quyền')
    expect(header?.textContent).not.toContain('Quản trị viên /')
  })

  it('renders BackOfficeLoginPage using semantic tokens (bg-surface, bg-brand) with zero hardcoded hex classes', () => {
    render(
      <BackOfficeLoginPage
        usernameInput=""
        setUsernameInput={vi.fn()}
        passwordInput=""
        setPasswordInput={vi.fn()}
        authError={null}
        isLoading={false}
        onSubmit={vi.fn().mockResolvedValue(undefined)}
      />,
    )
    const root = screen.getByTestId('backoffice-login-page')
    expect(root).toHaveAttribute('data-portal', 'backoffice')
    expect(root.className).toContain('bg-surface')
    expect(root.className).not.toMatch(/bg-\[#/)
    const aside = root.querySelector('aside')
    expect(aside?.className).toContain('bg-brand')
    expect(aside?.className).not.toMatch(/bg-\[#/)
  })

  it('separates Domain Workspace (3 tabs + Domain Switcher) cleanly from Concept Focus Studio (224px Checklist Rail)', async () => {
    vi.mocked(api.apiExpertListDomains).mockResolvedValue({
      domains: [
        {
          slug: 'backend',
          title: 'Backend Engineering',
          description: 'BE',
          is_published: true,
          lifecycle_status: 'published',
          graph_version: 2,
          content_version: 1,
          node_count: 1,
        },
      ],
    })
    vi.mocked(api.apiGetDomains).mockResolvedValue({
      domains: [
        {
          slug: 'backend',
          title: 'Backend Engineering',
          description: 'BE',
          total_nodes: 1,
          shared_nodes_count: 0,
          graph_version: 2,
          user_summary: {
            surface_count: 0,
            applied_count: 0,
            deep_count: 0,
            mastery_count: 0,
            needs_review_count: 0,
            placement_completed: true,
          },
        },
      ],
    })
    const graphPayload = {
      domain_slug: 'backend',
      title: 'Backend Engineering',
      description: 'BE',
      graph_version: 2,
      content_version: 1,
      nodes: [
        {
          node_idx: 0,
          slug: 'http-protocol',
          title: 'Giao thức HTTP',
          tier: 1,
          is_shared: true,
          lifecycle_status: 'published',
          lesson_markdown: '## HTTP\n\nNội dung chi tiết ít nhất 40 ký tự cho Playbook.',
          diagram_dsl_json: { title: 'HTTP', nodes: [], edges: [], steps: [] },
          prerequisites: [],
          question_counts_by_tier: { '1': 1, '2': 1, '3': 1, '4': 1, '5': 1 },
          has_code_challenge: true,
        },
      ],
      edges: [],
    }
    vi.mocked(api.apiExpertGetDomainGraph).mockResolvedValue(graphPayload)
    vi.mocked(expertApi.apiExpertGetDomainGraph).mockResolvedValue(graphPayload)

    const readinessPayload = {
      domain_slug: 'backend',
      title: 'Backend Engineering',
      lifecycle_status: 'published',
      is_published: true,
      graph_version: 2,
      content_version: 1,
      total_active_nodes: 1,
      ready_nodes_count: 1,
      readiness_pct: 100,
      dag_valid: true,
      dag_error: null,
      unreachable_nodes: [],
      can_publish: true,
      missing_items: [],
      matrix: [
        {
          concept_slug: 'http-protocol',
          title: 'Giao thức HTTP',
          tier: 1,
          lifecycle_status: 'published',
          has_playbook: true,
          has_diagram_dsl: true,
          question_tiers_count: 5,
          has_questions: true,
          has_rubrics: true,
          has_engineering_lab: true,
          is_ready: true,
          missing: [],
        },
      ],
    }
    vi.mocked(api.apiExpertGetDomainReadiness).mockResolvedValue(readinessPayload)
    vi.mocked(expertApi.apiExpertGetDomainReadiness).mockResolvedValue(readinessPayload)
    vi.mocked(api.apiExpertListGoalBlueprints).mockResolvedValue({ blueprints: [], total: 0 })
    vi.mocked(expertApi.apiExpertListGoalBlueprints).mockResolvedValue({ blueprints: [], total: 0 })

    render(<ExpertDomainsPage onNavigate={vi.fn()} />)

    // Mode 1: Domain Workspace renders Domain Switcher + 3 Domain Tabs, and hides Studio rail
    await waitFor(() => {
      expect(screen.getByTestId('expert-domain-switcher')).toBeInTheDocument()
      expect(screen.getByTestId('expert-subtab-graph')).toBeInTheDocument()
      expect(screen.getByTestId('expert-subtab-governance')).toBeInTheDocument()
      expect(screen.getByTestId('expert-subtab-blueprints')).toBeInTheDocument()
      expect(screen.queryByTestId('cms-studio-checklist-rail')).toBeNull()
    })

    // Switching to Khuôn mẫu Mục tiêu renders GoalBlueprintEditor directly without nested subtabs
    fireEvent.click(screen.getByTestId('expert-subtab-blueprints'))
    await waitFor(() => {
      expect(screen.getByTestId('expert-goal-blueprint-editor')).toBeInTheDocument()
      expect(screen.queryByTestId('gov-submode-blueprints')).toBeNull()
    })

    // Back to DAG and open Concept Focus Studio -> hides Domain Toolbar, shows 224px Checklist Rail
    fireEvent.click(screen.getByTestId('expert-subtab-graph'))
    const openStudioBtn = await screen.findByTestId('open-concept-studio-btn')
    fireEvent.click(openStudioBtn)

    await waitFor(() => {
      expect(screen.getByTestId('cms-studio-checklist-rail')).toBeInTheDocument()
      expect(screen.queryByTestId('expert-publish-dag-btn')).toBeNull()
      expect(screen.getByTestId('expert-subtab-playbook')).toBeInTheDocument()
      expect(screen.getByTestId('expert-subtab-diagram')).toBeInTheDocument()
      expect(screen.getByTestId('expert-subtab-questions')).toBeInTheDocument()
      expect(screen.getByTestId('expert-subtab-code')).toBeInTheDocument()
    })

    // Back button returns cleanly to Domain Workspace
    fireEvent.click(screen.getByTestId('cms-back-to-dag-btn'))
    await waitFor(() => {
      expect(screen.getByTestId('expert-publish-dag-btn')).toBeInTheDocument()
      expect(screen.queryByTestId('cms-studio-checklist-rail')).toBeNull()
    })
  })
})
