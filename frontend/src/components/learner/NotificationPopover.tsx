import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  Bell,
  CheckCheck,
  CheckCircle2,
  Code2,
  Compass,
  History,
  Info,
} from 'lucide-react'
import {
  apiGetNotifications,
  apiMarkAllNotificationsRead,
  apiMarkNotificationRead,
  type UserNotificationItem,
} from '../../api'

function resolveNotificationStyle(category: string, severity: string) {
  if (category === 'spaced_review' || severity === 'warning') {
    return { icon: History, bg: 'bg-ai-sunlit-bg text-tertiary' }
  }
  if (category === 'lab_unlocked') {
    return { icon: Code2, bg: 'bg-secondary-container text-secondary' }
  }
  if (category === 'mastery_milestone' || severity === 'success') {
    return { icon: CheckCircle2, bg: 'bg-primary-container text-primary' }
  }
  return { icon: Info, bg: 'bg-surface-container text-on-surface-variant' }
}

function formatRelativeTimeVi(isoString: string): string {
  const ts = new Date(isoString).getTime()
  if (!Number.isFinite(ts)) return ''
  const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60000))
  if (diffMin < 1) return 'Vừa xong'
  if (diffMin < 60) return `${diffMin} phút trước`
  const diffHours = Math.floor(diffMin / 60)
  if (diffHours < 24) return `${diffHours} giờ trước`
  const diffDays = Math.floor(diffHours / 24)
  if (diffDays < 30) return `${diffDays} ngày trước`
  return new Date(isoString).toLocaleDateString('vi-VN')
}

interface NotificationPopoverProps {
  hasLearnedAny?: boolean
  refreshSignal?: number
  onNavigateRoadmap: (domainSlug: string) => void
  onNavigateUrl?: (url: string) => void
}

export function NotificationPopover({
  hasLearnedAny = false,
  refreshSignal = 0,
  onNavigateRoadmap,
  onNavigateUrl,
}: NotificationPopoverProps) {
  const [open, setOpen] = useState(false)
  const [filterTab, setFilterTab] = useState<'all' | 'unread'>('all')
  const [items, setItems] = useState<UserNotificationItem[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loaded, setLoaded] = useState(false)
  const containerRef = useRef<HTMLDivElement | null>(null)

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await apiGetNotifications(20)
      setItems(res.notifications)
      setUnreadCount(res.unread_count)
      setLoaded(true)
    } catch {
      setLoaded(true)
    }
  }, [])

  useEffect(() => {
    void fetchNotifications()
  }, [fetchNotifications, refreshSignal])

  useEffect(() => {
    if (!open) return
    void fetchNotifications()
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onOutside)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onOutside)
      window.removeEventListener('keydown', onKey)
    }
  }, [open, fetchNotifications])

  async function handleClickItem(item: UserNotificationItem) {
    if (!item.is_read) {
      setItems((prev) => prev.map((x) => (x.id === item.id ? { ...x, is_read: true } : x)))
      setUnreadCount((c) => Math.max(0, c - 1))
      void apiMarkNotificationRead(item.id).catch(() => {})
    }
    setOpen(false)
    if (item.action_url) {
      if (onNavigateUrl) {
        onNavigateUrl(item.action_url)
      } else {
        const m = item.action_url.match(/^\/domains\/([^/]+)\/roadmap/)
        if (m) onNavigateRoadmap(decodeURIComponent(m[1]))
      }
    }
  }

  async function handleMarkAllRead() {
    setItems((prev) => prev.map((x) => ({ ...x, is_read: true })))
    setUnreadCount(0)
    await apiMarkAllNotificationsRead().catch(() => {})
  }

  const visibleItems = useMemo(
    () => (filterTab === 'unread' ? items.filter((it) => !it.is_read) : items),
    [items, filterTab],
  )

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Thông báo học tập"
        aria-expanded={open}
        data-testid="header-notifications-btn"
        className="relative inline-flex items-center justify-center min-w-[38px] min-h-[38px] rounded-xl bg-surface-container-low hover:bg-primary-container/50 border border-outline-variant/60 text-on-surface-variant hover:text-primary transition-colors cursor-pointer"
      >
        <Bell className="w-4 h-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-tertiary text-on-tertiary text-[10px] font-mono font-bold flex items-center justify-center">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Danh sách thông báo"
          data-testid="notifications-popover"
          className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl bg-white border border-outline-variant shadow-md z-50 overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-surface-container flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-headline font-bold text-on-surface">
                Trung tâm Thông báo
              </span>
              {unreadCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-primary-container text-on-primary-container text-[10px] font-mono font-bold">
                  {unreadCount} mới
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void handleMarkAllRead()}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-primary hover:underline cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Đọc tất cả</span>
              </button>
            )}
          </div>

          <div className="px-4 py-2 border-b border-surface-container bg-surface-container-low/50 flex items-center gap-1.5 text-[11px]">
            <button
              type="button"
              onClick={() => setFilterTab('all')}
              className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer transition-colors ${
                filterTab === 'all'
                  ? 'bg-white text-primary shadow-2xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Tất cả ({items.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterTab('unread')}
              className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer transition-colors ${
                filterTab === 'unread'
                  ? 'bg-white text-primary shadow-2xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Chưa đọc ({unreadCount})
            </button>
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-surface-container">
            {visibleItems.map((item) => {
              const { icon: Icon, bg } = resolveNotificationStyle(item.category, item.severity)
              const relTime = formatRelativeTimeVi(item.created_at)
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void handleClickItem(item)}
                  className={`w-full text-left px-4 py-3 hover:bg-surface-container-low transition-colors flex items-start gap-3 cursor-pointer ${
                    item.is_read ? 'opacity-75' : 'bg-primary-container/10'
                  }`}
                >
                  <div
                    className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${bg}`}
                  >
                    <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                  </div>
                  <div className="flex-1 min-w-0 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {!item.is_read && (
                          <span className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />
                        )}
                        <p className="text-xs font-bold text-on-surface truncate">{item.title}</p>
                      </div>
                      {relTime && (
                        <span className="text-[10px] font-mono text-outline shrink-0">
                          {relTime}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-on-surface-variant leading-relaxed line-clamp-2">
                      {item.body}
                    </p>
                  </div>
                  {item.action_url && (
                    <ArrowRight className="w-3.5 h-3.5 text-outline shrink-0 mt-1" aria-hidden="true" />
                  )}
                </button>
              )
            })}

            {loaded && visibleItems.length === 0 && (
              <div className="px-4 py-7 text-center space-y-1.5">
                {hasLearnedAny ? (
                  <>
                    <CheckCircle2 className="w-5 h-5 text-primary mx-auto" aria-hidden="true" />
                    <p className="text-xs font-semibold text-on-surface">
                      {filterTab === 'unread'
                        ? 'Bạn đã đọc hết mọi thông báo'
                        : 'Mọi chủ đề đã học đang trong vùng nhớ ổn định'}
                    </p>
                    <p className="text-[11px] text-on-surface-variant">
                      Hệ thống sẽ nhắc ngay khi có chủ đề đến hạn ôn tập hoặc mở khóa Engineering Lab mới.
                    </p>
                  </>
                ) : (
                  <>
                    <Compass className="w-5 h-5 text-secondary mx-auto" aria-hidden="true" />
                    <p className="text-xs font-semibold text-on-surface">
                      Chưa có thông báo học tập mới
                    </p>
                    <p className="text-[11px] text-on-surface-variant">
                      Hãy chọn một mục tiêu và bắt đầu chặng học đầu tiên — thông báo mở khóa Lab, Mastery 100% và lịch ôn Ebbinghaus sẽ xuất hiện tại đây.
                    </p>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
