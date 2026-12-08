import { useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Bell,
  Check,
  CheckCircle2,
  Info,
  Trash2,
} from 'lucide-react'
import type { BackOfficeNotificationItem } from '../../api/backofficeNotificationsApi'
import type { BackOfficeSessionEvent } from '../../hooks/useBackOfficeAlerts'

interface BackOfficeAlertCenterProps {
  notifications: BackOfficeNotificationItem[]
  sessionEvents: BackOfficeSessionEvent[]
  scanning: boolean
  lastScannedAt: string | null
  badgeCount: number
  onNavigateNotification: (notification: BackOfficeNotificationItem) => void
  onMarkNotificationRead: (id: string) => void
  onOpenAllNotifications: () => void
  onMarkEventsRead: () => void
  onClearEvents: () => void
}

export function BackOfficeAlertCenter({
  notifications,
  sessionEvents,
  scanning,
  lastScannedAt,
  badgeCount,
  onNavigateNotification,
  onMarkNotificationRead,
  onOpenAllNotifications,
  onMarkEventsRead,
  onClearEvents,
}: BackOfficeAlertCenterProps) {
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<'notifications' | 'logs'>('notifications')
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    onMarkEventsRead()
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    const onMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    document.addEventListener('mousedown', onMouseDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('mousedown', onMouseDown)
    }
  }, [open, onMarkEventsRead])

  const previewItems = notifications.slice(0, 5)

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        data-testid="bo-alert-bell-btn"
        aria-label={`Trung tâm Thông báo Back-Office (${badgeCount} thông báo cần chú ý)`}
        aria-expanded={open}
        className="relative inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-outline-variant bg-surface-bright hover:bg-surface-container-low text-xs font-semibold text-on-surface cursor-pointer transition-colors"
      >
        <Bell className="w-4 h-4 text-on-surface-variant" aria-hidden="true" />
        <span className="hidden sm:inline">Thông báo</span>
        {badgeCount > 0 && (
          <span
            data-testid="bo-alert-badge"
            className="min-w-[18px] h-[18px] px-1 rounded-full bg-error text-on-error text-[10px] font-mono font-bold flex items-center justify-center"
          >
            {badgeCount > 99 ? '99+' : badgeCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Trung tâm Thông báo Back-Office"
          data-testid="bo-alert-popover"
          className="fixed sm:absolute right-3 sm:right-0 top-14 sm:top-full sm:mt-2 w-[calc(100vw-24px)] sm:w-[420px] max-h-[78vh] flex flex-col rounded-xl border border-outline-variant bg-surface-bright shadow-xl z-50 overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-outline-variant bg-surface-container-low flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-on-surface">
                Thông báo Vận hành &amp; Học liệu
              </div>
              <div className="text-[11px] text-outline">
                {lastScannedAt ? `Đồng bộ từ CSDL lúc ${lastScannedAt}` : 'Đang đồng bộ từ CSDL...'}
              </div>
            </div>
            <span className="rounded-md bg-surface-bright border border-outline-variant px-2 py-1 text-[10px] font-semibold text-on-surface-variant">
              {scanning ? 'Đang đồng bộ...' : 'Tự động đồng bộ'}
            </span>
          </div>

          <div className="grid grid-cols-2 border-b border-outline-variant bg-background text-xs font-semibold">
            <button
              type="button"
              onClick={() => setTab('notifications')}
              data-testid="bo-alert-tab-notifications"
              className={`py-2 px-3 text-center border-b-2 transition-colors cursor-pointer ${
                tab === 'notifications'
                  ? 'border-primary text-primary bg-surface-bright'
                  : 'border-transparent text-outline hover:text-on-surface'
              }`}
            >
              Thông báo ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('logs')}
              data-testid="bo-alert-tab-logs"
              className={`py-2 px-3 text-center border-b-2 transition-colors cursor-pointer ${
                tab === 'logs'
                  ? 'border-primary text-primary bg-surface-bright'
                  : 'border-transparent text-outline hover:text-on-surface'
              }`}
            >
              Nhật ký phiên ({sessionEvents.length})
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            {tab === 'notifications' ? (
              previewItems.length === 0 ? (
                <div className="py-8 px-4 text-center text-xs text-outline space-y-1.5">
                  <CheckCircle2 className="w-6 h-6 text-secondary mx-auto" aria-hidden="true" />
                  <p className="font-semibold text-on-surface">
                    Hệ thống học liệu và AI đang sạch, chưa có thông báo mới.
                  </p>
                </div>
              ) : (
                previewItems.map((n) => (
                  <div
                    key={n.id}
                    className={`rounded-xl border p-3 text-xs space-y-1.5 ${
                      n.severity === 'critical'
                        ? 'border-error/35 bg-error-container/35'
                        : n.severity === 'warning'
                          ? 'border-ai-sunlit-border/60 bg-ai-sunlit-bg/80'
                          : 'border-outline-variant bg-background'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      {n.severity === 'critical' ? (
                        <AlertCircle className="w-4 h-4 text-error shrink-0 mt-0.5" aria-hidden="true" />
                      ) : n.severity === 'warning' ? (
                        <AlertTriangle className="w-4 h-4 text-tertiary shrink-0 mt-0.5" aria-hidden="true" />
                      ) : (
                        <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-on-surface flex items-center gap-1.5">
                          {!n.read_at && (
                            <span
                              className="w-1.5 h-1.5 rounded-full bg-primary shrink-0"
                              aria-label="Chưa đọc"
                            />
                          )}
                          <span className="truncate">{n.title}</span>
                        </div>
                        <p className="text-[11px] text-on-surface-variant mt-0.5 leading-relaxed">
                          {n.message}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      {!n.read_at && (
                        <button
                          type="button"
                          onClick={() => onMarkNotificationRead(n.id)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-outline-variant bg-surface-bright text-[11px] font-medium text-on-surface-variant hover:text-primary cursor-pointer"
                        >
                          <Check className="w-3 h-3" aria-hidden="true" />
                          <span>Đã đọc</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          onNavigateNotification(n)
                          setOpen(false)
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface-bright border border-outline-variant hover:border-primary text-[11px] font-bold text-primary cursor-pointer"
                      >
                        <span>Mở xử lý</span>
                        <ArrowRight className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))
              )
            ) : sessionEvents.length === 0 ? (
              <div className="py-8 px-4 text-center text-xs text-outline">
                Chưa có thông báo thao tác nào trong phiên làm việc hiện tại.
              </div>
            ) : (
              <>
                <div className="flex justify-end pb-1">
                  <button
                    type="button"
                    onClick={onClearEvents}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-outline hover:text-error cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" aria-hidden="true" />
                    <span>Xóa nhật ký</span>
                  </button>
                </div>
                {sessionEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className={`rounded-xl border p-2.5 text-xs flex items-start gap-2 ${
                      ev.tone === 'error'
                        ? 'border-error/35 bg-error-container/35'
                        : 'border-outline-variant bg-background'
                    }`}
                  >
                    {ev.tone === 'error' ? (
                      <AlertCircle className="w-3.5 h-3.5 text-error shrink-0 mt-0.5" aria-hidden="true" />
                    ) : ev.tone === 'success' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-secondary shrink-0 mt-0.5" aria-hidden="true" />
                    ) : (
                      <Info className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" aria-hidden="true" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-on-surface leading-snug">{ev.message}</p>
                      <span className="text-[10px] font-mono text-outline">{ev.createdAt}</span>
                    </div>
                  </div>
                ))}
              </>
            )}
          </div>

          <div className="px-3 py-2.5 border-t border-outline-variant bg-surface-container-low flex justify-between items-center">
            <span className="text-[11px] text-outline">
              Hiển thị {previewItems.length}/{notifications.length} thông báo
            </span>
            <button
              type="button"
              data-testid="bo-alert-view-all-btn"
              onClick={() => {
                onOpenAllNotifications()
                setOpen(false)
              }}
              className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline cursor-pointer"
            >
              <span>Xem tất cả thông báo</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
