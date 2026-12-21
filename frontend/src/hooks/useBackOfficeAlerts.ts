import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  type BackOfficeNotificationItem,
  apiDismissBackOfficeNotification,
  apiListBackOfficeNotifications,
  apiMarkAllBackOfficeNotificationsRead,
  apiMarkBackOfficeNotificationRead,
} from '../api/backofficeNotificationsApi'
import type { BackOfficeView } from '../types/expert'
import type { StudioSubTab } from './useExpertCmsWorkspace'
import { useAutoRefresh } from './useAutoRefresh'

export interface BackOfficeSessionEvent {
  id: string
  tone: 'success' | 'error' | 'info'
  message: string
  createdAt: string
  unread: boolean
}

export interface NotificationNavTarget {
  view: BackOfficeView
  cmsSubTab?: StudioSubTab
  domainSlug?: string
  conceptSlug?: string
}

export function resolveNotificationTarget(n: BackOfficeNotificationItem): NotificationNavTarget {
  const domainSlug = n.domain_slug ?? undefined
  const conceptSlug = n.concept_slug ?? undefined
  if (n.target_view === 'admin_ai_center') {
    if (n.target_tab === 'registry') return { view: 'admin_registry' }
    if (n.target_tab === 'overview') return { view: 'admin_rl_observability' }
    return { view: 'admin_online_rl' }
  }
  if (n.target_view === 'expert_cohort') {
    return { view: 'expert_cohort', domainSlug }
  }
  if (n.target_view === 'expert_domains') {
    if (n.target_tab === 'questions') {
      return { view: 'expert_questions', cmsSubTab: 'questions', domainSlug, conceptSlug }
    }
    if (n.target_tab === 'code') {
      return { view: 'expert_code', cmsSubTab: 'code', domainSlug, conceptSlug }
    }
    if (n.target_tab === 'diagram') {
      return { view: 'expert_domains', cmsSubTab: 'diagram', domainSlug, conceptSlug }
    }
    if (n.target_tab === 'playbook') {
      return { view: 'expert_domains', cmsSubTab: 'playbook', domainSlug, conceptSlug }
    }
    if (n.target_tab === 'governance') {
      return { view: 'expert_domains', cmsSubTab: 'governance', domainSlug, conceptSlug }
    }
    return { view: 'expert_domains', cmsSubTab: 'graph', domainSlug, conceptSlug }
  }
  return { view: 'expert_domains', domainSlug, conceptSlug }
}

export function useBackOfficeAlerts({ auditTrigger }: { auditTrigger: number }) {
  const [notifications, setNotifications] = useState<BackOfficeNotificationItem[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [sessionEvents, setSessionEvents] = useState<BackOfficeSessionEvent[]>([])
  const [scanning, setScanning] = useState(false)
  const [lastScannedAt, setLastScannedAt] = useState<string | null>(null)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const refreshNotifications = useCallback(async () => {
    setScanning(true)
    try {
      const res = await apiListBackOfficeNotifications()
      if (mountedRef.current) {
        setNotifications(res.notifications)
        setUnreadCount(res.unread_count)
        setLastScannedAt(
          new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
        )
      }
    } catch {
      // Transient polling errors do not overwrite previously loaded alerts
    } finally {
      if (mountedRef.current) setScanning(false)
    }
  }, [])

  useEffect(() => {
    void refreshNotifications()
  }, [auditTrigger, refreshNotifications])

  useAutoRefresh(
    () => {
      void refreshNotifications()
    },
    { intervalMs: 30_000 },
  )

  const notificationsRef = useRef(notifications)
  notificationsRef.current = notifications

  const markRead = useCallback(async (notificationId: string) => {
    const wasUnread = notificationsRef.current.some((n) => n.id === notificationId && !n.read_at)
    try {
      const updated = await apiMarkBackOfficeNotificationRead(notificationId)
      if (!mountedRef.current) return
      setNotifications((prev) =>
        prev.map((item) => (item.id === notificationId ? updated : item)),
      )
      if (wasUnread) {
        setUnreadCount((prev) => Math.max(0, prev - 1))
      }
    } catch {
      // Best-effort mark read
    }
  }, [])

  const markAllRead = useCallback(async () => {
    try {
      await apiMarkAllBackOfficeNotificationsRead()
      if (!mountedRef.current) return
      const nowIso = new Date().toISOString()
      setNotifications((prev) => prev.map((item) => ({ ...item, read_at: item.read_at ?? nowIso })))
      setUnreadCount(0)
    } catch {
      // Best-effort mark all read
    }
  }, [])

  const dismissNotification = useCallback(async (notificationId: string) => {
    const wasUnread = notificationsRef.current.some((i) => i.id === notificationId && !i.read_at)
    try {
      await apiDismissBackOfficeNotification(notificationId)
      if (!mountedRef.current) return
      setNotifications((prev) => prev.filter((item) => item.id !== notificationId))
      if (wasUnread) {
        setUnreadCount((c) => Math.max(0, c - 1))
      }
    } catch {
      // Best-effort dismiss notification
    }
  }, [])

  const pushSessionEvent = useCallback((message: string, tone: 'success' | 'error' | 'info' = 'info') => {
    if (!message.trim()) return
    const item: BackOfficeSessionEvent = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      tone,
      message,
      createdAt: new Date().toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
      unread: tone === 'error',
    }
    setSessionEvents((prev) => [item, ...prev].slice(0, 30))
  }, [])

  const markSessionEventsRead = useCallback(() => {
    setSessionEvents((prev) => prev.map((e) => (e.unread ? { ...e, unread: false } : e)))
  }, [])

  const clearSessionEvents = useCallback(() => {
    setSessionEvents([])
  }, [])

  const unreadErrorCount = useMemo(
    () => sessionEvents.filter((e) => e.unread).length,
    [sessionEvents],
  )

  return {
    notifications,
    unreadCount,
    sessionEvents,
    scanning,
    lastScannedAt,
    badgeCount: unreadCount + unreadErrorCount,
    refreshNotifications,
    markRead,
    markAllRead,
    dismissNotification,
    pushSessionEvent,
    markSessionEventsRead,
    clearSessionEvents,
  }
}
