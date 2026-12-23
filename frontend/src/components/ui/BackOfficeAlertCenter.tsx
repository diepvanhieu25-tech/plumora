import { useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Bell,
  Check,
  CheckCircle2,
  Info,
} from 'lucide-react'
import type { BackOfficeNotificationItem } from '../../api/backofficeNotificationsApi'

interface BackOfficeAlertCenterProps {
  notifications: BackOfficeNotificationItem[]
  scanning: boolean
  lastScannedAt: string | null
  badgeCount: number
  isActivePage?: boolean
  placement?: 'header' | 'rail'
  onNavigateNotification: (notification: BackOfficeNotificationItem) => void
  onMarkNotificationRead: (id: string) => void
  onOpenAllNotifications: () => void
}

export function BackOfficeAlertCenter({
  notifications,
  scanning,
  lastScannedAt,
  badgeCount,
  isActivePage = false,
  placement = 'header',
  onNavigateNotification,
  onMarkNotificationRead,
  onOpenAllNotifications,
}: BackOfficeAlertCenterProps) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const isRail = placement === 'rail'

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        triggerRef.current?.focus()
      }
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
  }, [open])

  const previewItems = notifications.slice(0, 6)

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        data-testid="bo-alert-bell-btn"
        aria-label={`Trung tâm Thông báo Back-Office (${badgeCount} cảnh báo cần xử lý)`}
        aria-expanded={open}
        aria-current={isActivePage ? 'page' : undefined}
        className={
          isRail
            ? `relative group w-10 h-10 rounded-xl flex items-center justify-center bo-btn-press cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                isActivePage || open
                  ? 'bg-accent text-on-accent'
                  : 'text-on-brand-muted hover:bg-brand-soft hover:text-on-brand'
              }`
            : `relative h-10 inline-flex items-center gap-1.5 px-3 rounded-xl border text-xs font-semibold cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                isActivePage
                  ? 'border-brand bg-primary-container text-brand'
                  : 'border-outline-variant bg-surface-bright hover:bg-surface-container-low text-on-surface'
              }`
        }
      >
        <Bell
          className={
            isRail
              ? 'w-[18px] h-[18px] shrink-0'
              : `w-4 h-4 ${isActivePage ? 'text-brand' : 'text-on-surface-variant'}`
          }
          strokeWidth={isRail ? 1.75 : undefined}
          aria-hidden="true"
        />
        {!isRail && <span className="hidden md:inline">Thông báo</span>}
        {badgeCount > 0 && (
          <span
            data-testid="bo-alert-badge"
            className={
              isRail
                ? 'absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-error text-on-error text-[10px] font-mono font-bold flex items-center justify-center tabular-nums ring-2 ring-brand'
                : 'min-w-[18px] h-[18px] px-1 rounded-full bg-error text-on-error text-[10px] font-mono font-bold flex items-center justify-center tabular-nums'
            }
          >
            {badgeCount > 99 ? '99+' : badgeCount}
          </span>
        )}
        {isRail && !open && (
          <span
            role="tooltip"
            className="pointer-events-none hidden lg:block absolute left-full ml-3.5 top-1/2 -translate-y-1/2 translate-x-1 group-hover:translate-x-0 group-focus-visible:translate-x-0 px-3 py-1.5 rounded-lg bg-brand text-on-brand border border-brand-border text-xs font-medium whitespace-nowrap shadow-lg opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-[opacity,transform] duration-150 z-50"
          >
            Thông báo
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Trung tâm Thông báo Back-Office"
          data-testid="bo-alert-popover"
          className={
            isRail
              ? 'fixed right-3 top-16 lg:absolute lg:left-full lg:ml-3.5 lg:bottom-0 lg:right-auto lg:top-auto w-[calc(100vw-24px)] sm:w-[400px] max-h-[75vh] flex flex-col rounded-2xl border border-outline-variant bg-surface-bright shadow-xl z-50 overflow-hidden'
              : 'fixed sm:absolute right-3 sm:right-0 top-16 sm:top-full sm:mt-2 w-[calc(100vw-24px)] sm:w-[400px] max-h-[75vh] flex flex-col rounded-2xl border border-outline-variant bg-surface-bright shadow-xl z-50 overflow-hidden'
          }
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
            <span className="rounded-md bg-surface-bright border border-outline-variant px-2 py-1 text-[10px] font-semibold text-on-surface-variant shrink-0">
              {scanning ? 'Đang đồng bộ...' : 'Tự động đồng bộ'}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            {previewItems.length === 0 ? (
              <div className="py-8 px-4 text-center text-xs text-outline space-y-1.5">
                <CheckCircle2 className="w-6 h-6 text-primary mx-auto" aria-hidden="true" />
                <p className="font-semibold text-on-surface">
                  Hệ thống học liệu và AI đang ổn định
                </p>
                <p className="text-[11px] text-outline">
                  Chưa có cảnh báo nào cần xử lý lúc này.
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
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              n.severity === 'critical'
                                ? 'bg-error'
                                : n.severity === 'warning'
                                  ? 'bg-tertiary'
                                  : 'bg-outline/50'
                            }`}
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
            )}
          </div>

          <div className="px-3.5 py-2.5 border-t border-outline-variant bg-surface-container-low flex justify-between items-center">
            <span className="text-[11px] text-outline tabular-nums">
              {badgeCount > 0 ? `${badgeCount} cảnh báo cần chú ý` : `Hiển thị ${previewItems.length}/${notifications.length}`}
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
