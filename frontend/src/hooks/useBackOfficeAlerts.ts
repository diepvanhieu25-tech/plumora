import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { apiAdminGetOnlineRlStatus } from '../api/adminApi'
import { apiExpertGetDomainReadiness } from '../api/expertApi'
import type { BackOfficeView } from '../types/expert'
import type { DomainListItem } from '../types/learnerV2'
import { useAutoRefresh } from './useAutoRefresh'

export interface BackOfficeAuditAlert {
  id: string
  severity: 'error' | 'warning' | 'info'
  category: 'cms' | 'rl'
  title: string
  detail: string
  actionLabel: string
  targetView: BackOfficeView
  domainSlug?: string
  conceptSlug?: string
}

export interface BackOfficeSessionEvent {
  id: string
  tone: 'success' | 'error' | 'info'
  message: string
  createdAt: string
  unread: boolean
}

const SEVERITY_ORDER: Record<BackOfficeAuditAlert['severity'], number> = {
  error: 0,
  warning: 1,
  info: 2,
}

export function useBackOfficeAlerts({
  isAdmin,
  domains,
  auditTrigger,
}: {
  isAdmin: boolean
  domains: DomainListItem[]
  auditTrigger: number
}) {
  const [alerts, setAlerts] = useState<BackOfficeAuditAlert[]>([])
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

  const domainsKey = useMemo(
    () => domains.map((d) => `${d.slug}:${d.graph_version}:${d.total_nodes}`).join('|'),
    [domains],
  )

  const runAudit = useCallback(async () => {
    if (domains.length === 0 && !isAdmin) return
    setScanning(true)
    const collected: BackOfficeAuditAlert[] = []

    const readinessList = await Promise.all(
      domains.map((d) => apiExpertGetDomainReadiness(d.slug).catch(() => null)),
    )

    for (const r of readinessList) {
      if (!r) continue
      if (!r.dag_valid) {
        collected.push({
          id: `cms:dag:${r.domain_slug}`,
          severity: 'error',
          category: 'cms',
          title: `Đồ thị '${r.domain_slug}' lỗi cấu trúc DAG`,
          detail: r.dag_error || 'Phát hiện chu trình hoặc nút bị cô lập cần xử lý.',
          actionLabel: 'Mở đồ thị',
          targetView: 'expert_domains',
          domainSlug: r.domain_slug,
        })
      }

      let readyDraftCount = 0
      for (const row of r.matrix) {
        if (!row.is_ready) {
          collected.push({
            id: `cms:incomplete:${r.domain_slug}:${row.concept_slug}`,
            severity: 'warning',
            category: 'cms',
            title: `${r.domain_slug} / ${row.title}`,
            detail: `Thiếu trụ cột: ${row.missing.join(', ')}`,
            actionLabel: 'Mở chủ đề',
            targetView: 'expert_domains',
            domainSlug: r.domain_slug,
            conceptSlug: row.concept_slug,
          })
        } else if (row.lifecycle_status !== 'published') {
          readyDraftCount += 1
        }
      }

      if (readyDraftCount > 0) {
        collected.push({
          id: `cms:ready-drafts:${r.domain_slug}`,
          severity: 'info',
          category: 'cms',
          title: `${readyDraftCount} chủ đề tại '${r.domain_slug}' sẵn sàng đưa lên Learn`,
          detail: 'Đã đạt đủ 5/5 trụ cột nhưng vẫn đang ở trạng thái Nháp.',
          actionLabel: 'Kiểm duyệt ngay',
          targetView: 'expert_domains',
          domainSlug: r.domain_slug,
        })
      }
    }

    if (isAdmin) {
      try {
        const rl = await apiAdminGetOnlineRlStatus()
        if (rl.active_model?.retrain_recommended) {
          collected.push({
            id: 'rl:retrain-recommended',
            severity: 'error',
            category: 'rl',
            title: 'Mô hình AI khuyến nghị cần tinh chỉnh lại',
            detail: 'Cấu trúc đồ thị đã thay đổi khiến hiệu suất Zero-Shot giảm dưới ngưỡng an toàn.',
            actionLabel: 'Mở Online RL',
            targetView: 'admin_online_rl',
          })
        }
        const blockedCount = rl.models.filter((m) => m.gate_verdict === 'BLOCKED').length
        if (blockedCount > 0) {
          collected.push({
            id: 'rl:blocked-models',
            severity: 'warning',
            category: 'rl',
            title: `${blockedCount} phiên bản AI ứng viên bị chặn bởi Cổng An toàn`,
            detail: 'Kiểm tra chi tiết tiêu chí KL/Reward hoặc loại bỏ phiên bản không đạt.',
            actionLabel: 'Xem Kiểm duyệt AI',
            targetView: 'admin_registry',
          })
        }
        if (rl.buffer_count >= 128) {
          collected.push({
            id: 'rl:buffer-ready',
            severity: 'info',
            category: 'rl',
            title: `Kho dữ liệu thật đã đạt ${rl.buffer_count} mẫu`,
            detail: 'Đủ kích thước lô tiêu chuẩn (128) để chạy tinh chỉnh Online RL.',
            actionLabel: 'Tinh chỉnh AI',
            targetView: 'admin_online_rl',
          })
        }
      } catch {
        // Ignore transient RL polling failure so CMS audit still renders
      }
    }

    collected.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity])
    if (mountedRef.current) {
      setAlerts(collected)
      setLastScannedAt(new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }))
      setScanning(false)
    }
  }, [domains, isAdmin])

  useEffect(() => {
    void runAudit()
  }, [domainsKey, auditTrigger, runAudit])

  useAutoRefresh(
    () => {
      void runAudit()
    },
    { intervalMs: 30_000 },
  )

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

  const urgentAuditCount = useMemo(
    () => alerts.filter((a) => a.severity === 'error' || a.severity === 'warning').length,
    [alerts],
  )
  const unreadErrorCount = useMemo(
    () => sessionEvents.filter((e) => e.unread).length,
    [sessionEvents],
  )

  return {
    alerts,
    sessionEvents,
    scanning,
    lastScannedAt,
    badgeCount: urgentAuditCount + unreadErrorCount,
    runAudit,
    pushSessionEvent,
    markSessionEventsRead,
    clearSessionEvents,
  }
}
