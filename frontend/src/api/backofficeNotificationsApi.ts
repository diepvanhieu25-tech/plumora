import { requestJson } from './httpClient'

export type BackOfficeNotificationCategory =
  | 'cms_readiness'
  | 'rl_ops'
  | 'llm_ops'
  | 'cohort_bottleneck'
  | 'system'

export type BackOfficeNotificationSeverity = 'critical' | 'warning' | 'info'

export interface BackOfficeNotificationItem {
  id: string
  dedupe_key: string
  category: BackOfficeNotificationCategory | string
  severity: BackOfficeNotificationSeverity | string
  title: string
  message: string
  target_role: string
  target_view: string
  target_tab: string | null
  domain_slug: string | null
  concept_slug: string | null
  action_url: string
  read_at: string | null
  dismissed_at: string | null
  resolved_at: string | null
  created_at: string
  updated_at: string
}

export interface BackOfficeNotificationListResponse {
  notifications: BackOfficeNotificationItem[]
  unread_count: number
  total: number
}

export async function apiListBackOfficeNotifications(params?: {
  category?: string
  unread_only?: boolean
}): Promise<BackOfficeNotificationListResponse> {
  const qs = new URLSearchParams()
  if (params?.category && params.category !== 'all') {
    qs.set('category', params.category)
  }
  if (params?.unread_only) {
    qs.set('unread_only', 'true')
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return requestJson<BackOfficeNotificationListResponse>(
    `/api/v2/backoffice/notifications${suffix}`,
    { method: 'GET' },
    'Không thể tải danh sách thông báo Back-Office',
  )
}

export async function apiMarkBackOfficeNotificationRead(
  notificationId: string,
): Promise<BackOfficeNotificationItem> {
  return requestJson<BackOfficeNotificationItem>(
    `/api/v2/backoffice/notifications/${encodeURIComponent(notificationId)}/read`,
    { method: 'POST' },
    'Không thể đánh dấu đã đọc thông báo',
  )
}

export async function apiMarkAllBackOfficeNotificationsRead(): Promise<{ marked_count: number }> {
  return requestJson<{ marked_count: number }>(
    '/api/v2/backoffice/notifications/read-all',
    { method: 'POST' },
    'Không thể đánh dấu đã đọc toàn bộ thông báo',
  )
}

export async function apiDismissBackOfficeNotification(
  notificationId: string,
): Promise<BackOfficeNotificationItem> {
  return requestJson<BackOfficeNotificationItem>(
    `/api/v2/backoffice/notifications/${encodeURIComponent(notificationId)}/dismiss`,
    { method: 'POST' },
    'Không thể bỏ qua thông báo',
  )
}
