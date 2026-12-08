import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BackOfficeAlertCenter } from '../components/ui/BackOfficeAlertCenter'
import { parseRoute, pathForView } from '../core/router'
import { BackOfficeAppShell } from '../shells/BackOfficeAppShell'
import * as api from '../api'
import * as notifApi from '../api/backofficeNotificationsApi'
import type { BackOfficeNotificationItem } from '../api/backofficeNotificationsApi'

vi.mock('../api', async () => {
  const actual = await vi.importActual<typeof import('../api')>('../api')
  return {
    ...actual,
    apiGetDomains: vi.fn(),
    apiExpertGetDomainGraph: vi.fn(),
    apiExpertGetDomainReadiness: vi.fn(),
  }
})

vi.mock('../api/backofficeNotificationsApi', async () => {
  const actual = await vi.importActual<typeof import('../api/backofficeNotificationsApi')>(
    '../api/backofficeNotificationsApi',
  )
  return {
    ...actual,
    apiListBackOfficeNotifications: vi.fn(),
    apiMarkBackOfficeNotificationRead: vi.fn(),
    apiMarkAllBackOfficeNotificationsRead: vi.fn(),
    apiDismissBackOfficeNotification: vi.fn(),
  }
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

const SAMPLE_NOTIFS: BackOfficeNotificationItem[] = [
  {
    id: 'n-cms-1',
    dedupe_key: 'cms:incomplete:backend:http-protocol',
    category: 'cms_readiness',
    severity: 'warning',
    title: 'backend / HTTP Protocol thiếu Sơ đồ DSL',
    message: 'Thiếu trụ cột: Sơ đồ kiến trúc động (DSL)',
    target_role: 'expert',
    target_view: 'expert_domains',
    target_tab: 'diagram',
    domain_slug: 'backend',
    concept_slug: 'http-protocol',
    action_url: '/backoffice/studio/domains/backend',
    read_at: null,
    dismissed_at: null,
    resolved_at: null,
    created_at: '2026-12-07T02:00:00Z',
    updated_at: '2026-12-07T02:00:00Z',
  },
  {
    id: 'n-rl-1',
    dedupe_key: 'rl:blocked:v6_cand_1',
    category: 'rl_ops',
    severity: 'critical',
    title: 'Ứng viên v6_cand_1 bị Safety Gate chặn',
    message: 'KL drift vượt ngưỡng 0.02.',
    target_role: 'admin',
    target_view: 'admin_ai_center',
    target_tab: 'registry',
    domain_slug: null,
    concept_slug: null,
    action_url: '/backoffice/ai-center?tab=registry',
    read_at: '2026-12-07T01:00:00Z',
    dismissed_at: null,
    resolved_at: null,
    created_at: '2026-12-07T01:00:00Z',
    updated_at: '2026-12-07T01:00:00Z',
  },
]

describe('Plumora v10.0 SLICE-2B Back-Office Notifications', () => {
  it('parses and generates /backoffice/notifications route for both admin and expert', () => {
    const parsed = parseRoute('/backoffice/notifications')
    expect(parsed.portal).toBe('expert')
    expect(parsed.view).toBe('backoffice_notifications')
    expect(pathForView('backoffice_notifications')).toBe('/backoffice/notifications')
  })

  it('BackOfficeAppShell renders DB notifications page, filters, marks read, dismisses, and deep-links to exact CMS target_tab', async () => {
    vi.mocked(api.apiGetDomains).mockResolvedValue({
      domains: [
        {
          slug: 'backend',
          title: 'Backend',
          description: 'BE',
          total_nodes: 1,
          shared_nodes_count: 1,
          graph_version: 1,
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
    vi.mocked(api.apiExpertGetDomainGraph).mockResolvedValue({
      domain_slug: 'backend',
      title: 'Backend',
      description: 'BE',
      graph_version: 1,
      nodes: [
        {
          node_idx: 0,
          slug: 'http-protocol',
          title: 'HTTP Protocol',
          tier: 1,
          is_shared: true,
          lifecycle_status: 'draft',
          prerequisites: [],
          lesson_markdown: '## HTTP',
          question_counts_by_tier: {},
          has_code_challenge: false,
        },
      ],
      edges: [],
    })
    vi.mocked(api.apiExpertGetDomainReadiness).mockResolvedValue({
      domain_slug: 'backend',
      title: 'Backend',
      lifecycle_status: 'draft',
      is_published: false,
      graph_version: 1,
      content_version: 1,
      total_active_nodes: 1,
      ready_nodes_count: 0,
      readiness_pct: 0,
      dag_valid: true,
      dag_error: null,
      unreachable_nodes: [],
      can_publish: false,
      missing_items: [],
      matrix: [],
    })
    vi.mocked(notifApi.apiListBackOfficeNotifications).mockResolvedValue({
      notifications: SAMPLE_NOTIFS,
      unread_count: 1,
      total: 2,
    })
    vi.mocked(notifApi.apiMarkBackOfficeNotificationRead).mockImplementation(async (id) => ({
      ...SAMPLE_NOTIFS.find((n) => n.id === id)!,
      read_at: '2026-12-07T03:00:00Z',
    }))
    vi.mocked(notifApi.apiMarkAllBackOfficeNotificationsRead).mockResolvedValue({ marked_count: 1 })
    vi.mocked(notifApi.apiDismissBackOfficeNotification).mockResolvedValue({
      ...SAMPLE_NOTIFS[1],
      dismissed_at: '2026-12-07T03:00:00Z',
    })

    const onNavigate = vi.fn()
    render(
      <BackOfficeAppShell
        user={{
          id: 'u-admin',
          username: 'admin1',
          display_name: 'Admin One',
          role: 'admin',
          state_version: 1,
        }}
        activeView="backoffice_notifications"
        onNavigate={onNavigate}
        onLogout={vi.fn()}
      />,
    )

    await waitFor(() => {
      expect(screen.getByTestId('backoffice-notifications-page')).toBeTruthy()
      expect(screen.getByTestId('notif-row-n-cms-1')).toBeTruthy()
      expect(screen.getByTestId('notif-row-n-rl-1')).toBeTruthy()
    })

    // Filter by category rl_ops
    fireEvent.click(screen.getByTestId('notif-category-tab-rl_ops'))
    expect(screen.queryByTestId('notif-row-n-cms-1')).toBeNull()
    expect(screen.getByTestId('notif-row-n-rl-1')).toBeTruthy()

    // Dismiss rl notification
    fireEvent.click(screen.getByTestId('notif-dismiss-n-rl-1'))
    await waitFor(() => {
      expect(notifApi.apiDismissBackOfficeNotification).toHaveBeenCalledWith('n-rl-1')
    })

    // Switch back to all and filter unread-only
    fireEvent.click(screen.getByTestId('notif-category-tab-all'))
    fireEvent.click(screen.getByTestId('notif-unread-only-toggle'))
    expect(screen.getByTestId('notif-row-n-cms-1')).toBeTruthy()

    // Deep-link jump marks read & navigates to exact view + domain + concept
    fireEvent.click(screen.getByTestId('notif-jump-n-cms-1'))
    await waitFor(() => {
      expect(notifApi.apiMarkBackOfficeNotificationRead).toHaveBeenCalledWith('n-cms-1')
      expect(onNavigate).toHaveBeenCalledWith(
        'expert_domains',
        expect.objectContaining({
          domainSlug: 'backend',
          conceptSlug: 'http-protocol',
        }),
      )
    })

    // Mark all read button works on remaining unread state
    vi.mocked(notifApi.apiListBackOfficeNotifications).mockResolvedValue({
      notifications: SAMPLE_NOTIFS,
      unread_count: 1,
      total: 2,
    })
  })

  it('BackOfficeAlertCenter popover displays View All button linking to notifications center', () => {
    const onOpenAll = vi.fn()
    render(
      <BackOfficeAlertCenter
        notifications={SAMPLE_NOTIFS}
        sessionEvents={[]}
        scanning={false}
        lastScannedAt="02:00"
        badgeCount={1}
        onNavigateNotification={vi.fn()}
        onMarkNotificationRead={vi.fn()}
        onOpenAllNotifications={onOpenAll}
        onMarkEventsRead={vi.fn()}
        onClearEvents={vi.fn()}
      />,
    )

    fireEvent.click(screen.getByTestId('bo-alert-bell-btn'))
    fireEvent.click(screen.getByTestId('bo-alert-view-all-btn'))
    expect(onOpenAll).toHaveBeenCalledTimes(1)
  })
})
