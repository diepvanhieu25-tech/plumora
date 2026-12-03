import { useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckCircle2,
  Info,
  Trash2,
} from 'lucide-react'
import type { BackOfficeAuditAlert, BackOfficeSessionEvent } from '../../hooks/useBackOfficeAlerts'

interface BackOfficeAlertCenterProps {
  alerts: BackOfficeAuditAlert[]
  sessionEvents: BackOfficeSessionEvent[]
  scanning: boolean
  lastScannedAt: string | null
  badgeCount: number
  onNavigateAlert: (alert: BackOfficeAuditAlert) => void
  onMarkEventsRead: () => void
  onClearEvents: () => void
}

export function BackOfficeAlertCenter({
  alerts,
  sessionEvents,
  scanning,
  lastScannedAt,
  badgeCount,
  onNavigateAlert,
  onMarkEventsRead,
  onClearEvents,
}: BackOfficeAlertCenterProps) {
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<'audit' | 'logs'>('audit')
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

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        data-testid="bo-alert-bell-btn"
        aria-label={`Trung tâm Thông báo & Kiểm duyệt (${badgeCount} vấn đề cần chú ý)`}
        aria-expanded={open}
        className="relative inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-outline-variant bg-surface-bright hover:bg-surface-container-low text-xs font-semibold text-on-surface cursor-pointer transition-colors"
      >
        <Bell className="w-4 h-4 text-on-surface-variant" aria-hidden="true" />
        <span className="hidden sm:inline">Cảnh báo</span>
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
          aria-label="Trung tâm Thông báo & Kiểm duyệt Back-Office"
          data-testid="bo-alert-popover"
          className="fixed sm:absolute right-3 sm:right-0 top-14 sm:top-full sm:mt-2 w-[calc(100vw-24px)] sm:w-[420px] max-h-[78vh] flex flex-col rounded-2xl border border-outline-variant bg-surface-bright shadow-2xl z-50 overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-outline-variant bg-surface-container-low flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-on-surface">
                Trung tâm Cảnh báo &amp; Nhật ký
              </div>
              <div className="text-[11px] text-outline">
                {lastScannedAt ? `Quét tự động lúc ${lastScannedAt}` : 'Đang khởi tạo quét tự động...'}
              </div>
            </div>
            <span className="rounded-md bg-surface-bright border border-outline-variant px-2 py-1 text-[10px] font-semibold text-on-surface-variant">
              {scanning ? 'Đang đồng bộ...' : 'Tự động đồng bộ'}
            </span>
          </div>

          <div className="grid grid-cols-2 border-b border-outline-variant bg-background text-xs font-semibold">
            <button
              type="button"
              onClick={() => setTab('audit')}
              data-testid="bo-alert-tab-audit"
              className={`py-2 px-3 text-center border-b-2 transition-colors cursor-pointer ${
                tab === 'audit'
                  ? 'border-primary text-primary bg-surface-bright'
                  : 'border-transparent text-outline hover:text-on-surface'
              }`}
            >
              Kiểm duyệt tự động ({alerts.length})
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
              Nhật ký thông báo ({sessionEvents.length})
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            {tab === 'audit' ? (
              alerts.length === 0 ? (
                <div className="py-8 px-4 text-center text-xs text-outline space-y-1.5">
                  <CheckCircle2 className="w-6 h-6 text-secondary mx-auto" aria-hidden="true" />
                  <p className="font-semibold text-on-surface">
                    Hệ thống học liệu và AI đang sạch, chưa phát hiện vấn đề nào.
                  </p>
                </div>
              ) : (
                alerts.map((a) => (
                  <div
                    key={a.id}
                    className={`rounded-xl border p-3 text-xs space-y-1.5 ${
                      a.severity === 'error'
                        ? 'border-error/35 bg-error-container/35'
                        : a.severity === 'warning'
                          ? 'border-ai-sunlit-border/60 bg-ai-sunlit-bg/80'
                          : 'border-outline-variant bg-background'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      {a.severity === 'error' ? (
                        <AlertCircle className="w-4 h-4 text-error shrink-0 mt-0.5" aria-hidden="true" />
                      ) : a.severity === 'warning' ? (
                        <AlertTriangle className="w-4 h-4 text-tertiary shrink-0 mt-0.5" aria-hidden="true" />
                      ) : (
                        <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-on-surface">{a.title}</div>
                        <p className="text-[11px] text-on-surface-variant mt-0.5 leading-relaxed">
                          {a.detail}
                        </p>
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          onNavigateAlert(a)
                          setOpen(false)
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface-bright border border-outline-variant hover:border-primary text-[11px] font-bold text-primary cursor-pointer"
                      >
                        <span>{a.actionLabel}</span>
                        <ArrowRight className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))
              )
            ) : sessionEvents.length === 0 ? (
              <div className="py-8 px-4 text-center text-xs text-outline">
                Chưa có thông báo hay lỗi thao tác nào trong phiên làm việc hiện tại.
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
        </div>
      )}
    </div>
  )
}
