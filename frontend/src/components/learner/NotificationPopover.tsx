import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Bell } from '@phosphor-icons/react/dist/csr/Bell'
import {
  ArrowRight,
  CheckCheck,
  CheckCircle2,
  Code2,
  Compass,
  History,
  Info,
  X,
} from 'lucide-react'
import {
  apiGetNotifications,
  apiMarkAllNotificationsRead,
  apiMarkNotificationRead,
  type UserNotificationItem,
} from '../../api'
import { computeRailSidePanelStyle, type FloatingPopoverCoords } from '../../utils/floatingPosition'

function resolveNotificationStyle(category: string, severity: string) {
  if (category === 'spaced_review' || severity === 'warning') {
    return { icon: History, bg: 'bg-ai-sunlit-bg text-tertiary' }
  }
  if (category === 'lab_unlocked') {
    return { icon: Code2, bg: 'bg-info-container text-info-ink' }
  }
  if (category === 'phase_unlock') {
    return { icon: Compass, bg: 'bg-primary-container text-primary' }
  }
  if (category === 'mastery_milestone' || severity === 'success') {
    return { icon: CheckCircle2, bg: 'bg-primary-container text-primary' }
  }
  return { icon: Info, bg: 'bg-surface-container-low text-on-surface-variant' }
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
  placement?: 'header' | 'rail'
  testId?: string
  wrapperClassName?: string
  onNavigateRoadmap: (domainSlug: string) => void
  onNavigateUrl?: (url: string) => void
}

export function NotificationPopover({
  hasLearnedAny = false,
  refreshSignal = 0,
  placement = 'header',
  testId = 'header-notifications-btn',
  wrapperClassName = '',
  onNavigateRoadmap,
  onNavigateUrl,
}: NotificationPopoverProps) {
  const [open, setOpen] = useState(false)
  const [filterTab, setFilterTab] = useState<'all' | 'unread'>('all')
  const [items, setItems] = useState<UserNotificationItem[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loaded, setLoaded] = useState(false)
  const [coords, setCoords] = useState<FloatingPopoverCoords>({ left: 92, top: 84 })
  const containerRef = useRef<HTMLDivElement | null>(null)
  const buttonRef = useRef<HTMLButtonElement | null>(null)
  const popoverRef = useRef<HTMLDivElement | null>(null)
  const isRail = placement === 'rail'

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
    const syncCoords = () => {
      if (isRail) setCoords(computeRailSidePanelStyle(buttonRef.current, 480))
    }
    syncCoords()
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        !popoverRef.current?.contains(target)
      ) {
        setOpen(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onOutside)
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', syncCoords)
    window.addEventListener('scroll', syncCoords, { passive: true })
    return () => {
      document.removeEventListener('mousedown', onOutside)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', syncCoords)
      window.removeEventListener('scroll', syncCoords)
    }
  }, [open, isRail, fetchNotifications])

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

  const handleToggle = () => {
    if (!open && isRail) {
      setCoords(computeRailSidePanelStyle(buttonRef.current, 480))
    }
    setOpen((v) => !v)
  }

  const dialogContent = open ? (
    <div
      ref={popoverRef}
      role="dialog"
      aria-label="Danh sách thông báo"
      data-testid="notifications-popover"
      style={isRail ? { left: coords.left, top: coords.top } : undefined}
      className={
        isRail
          ? 'fixed w-[min(480px,calc(100vw-24px))] h-auto max-h-[min(640px,calc(100dvh-96px))] rounded-3xl bg-surface-bright border border-outline-variant shadow-2xl z-50 overflow-hidden flex flex-col'
          : 'fixed left-3 right-3 sm:left-auto sm:right-6 top-[72px] sm:w-[min(480px,calc(100vw-24px))] h-auto max-h-[min(640px,calc(100dvh-88px))] rounded-3xl bg-surface-bright border border-outline-variant shadow-2xl z-50 overflow-hidden flex flex-col'
      }
    >
      {/* Soft Bento Popover Header */}
      <div className="px-4 py-3.5 border-b border-outline-variant/70 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-sm font-headline font-semibold text-on-surface truncate">
            Thông báo
          </span>
          {unreadCount > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-primary-container text-on-primary-container text-[10px] font-mono font-bold shrink-0">
              {unreadCount} mới
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={() => void handleMarkAllRead()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-primary-container/60 hover:bg-primary-container text-[11px] font-semibold text-primary cursor-pointer transition-colors"
            >
              <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Đọc hết</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Đóng thông báo"
            className="w-7 h-7 rounded-full inline-flex items-center justify-center text-outline hover:text-on-surface hover:bg-surface-container-low cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Segmented Pill Filter */}
      <div className="px-4 py-2.5 shrink-0">
        <div className="grid grid-cols-2 gap-1 p-1 rounded-full bg-surface-container-low text-xs">
          <button
            type="button"
            onClick={() => setFilterTab('all')}
            className={`px-3 py-1.5 rounded-full font-semibold cursor-pointer transition-colors ${
              filterTab === 'all'
                ? 'bg-surface-bright text-on-surface shadow-2xs'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Tất cả ({items.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterTab('unread')}
            className={`px-3 py-1.5 rounded-full font-semibold cursor-pointer transition-colors ${
              filterTab === 'unread'
                ? 'bg-surface-bright text-on-surface shadow-2xs'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Chưa đọc ({unreadCount})
          </button>
        </div>
      </div>

      {/* Airy List & Soft Bento Empty State */}
      <div className="flex-1 min-h-0 px-2.5 pb-3 overflow-y-auto space-y-1">
        {visibleItems.map((item) => {
          const { icon: Icon, bg } = resolveNotificationStyle(item.category, item.severity)
          const relTime = formatRelativeTimeVi(item.created_at)
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => void handleClickItem(item)}
              className={`w-full text-left px-3 py-2.5 rounded-2xl hover:bg-surface-container-low transition-colors flex items-start gap-3 cursor-pointer ${
                item.is_read ? 'opacity-75' : 'bg-primary-container/25'
              }`}
            >
              <div
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${bg}`}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="flex-1 min-w-0 space-y-0.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-1.5 min-w-0">
                    {!item.is_read && (
                      <span className="w-1.5 h-1.5 rounded-full bg-primary shrink-0 mt-1.5" />
                    )}
                    <p className="text-xs font-semibold text-on-surface leading-snug break-words whitespace-normal">
                      {item.title}
                    </p>
                  </div>
                  {relTime && (
                    <span className="text-[10px] font-mono text-outline shrink-0">
                      {relTime}
                    </span>
                  )}
                </div>
                <p className="text-xs text-on-surface-variant leading-relaxed break-words whitespace-normal">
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
          <div className="mx-1.5 my-2 px-5 py-7 rounded-2xl bg-surface-container-low/65 text-center space-y-2">
            <span className="w-10 h-10 rounded-2xl bg-surface-bright border border-outline-variant/70 inline-flex items-center justify-center mx-auto">
              {hasLearnedAny ? (
                <CheckCircle2 className="w-5 h-5 text-primary" aria-hidden="true" />
              ) : (
                <Compass className="w-5 h-5 text-primary" aria-hidden="true" />
              )}
            </span>
            <p className="text-xs font-semibold text-on-surface">
              {filterTab === 'unread'
                ? 'Bạn đã đọc hết mọi thông báo'
                : hasLearnedAny
                  ? 'Mọi chủ đề đang trong vùng nhớ ổn định'
                  : 'Chưa có thông báo học tập mới'}
            </p>
            <p className="text-[11px] text-on-surface-variant leading-relaxed max-w-[260px] mx-auto">
              {hasLearnedAny
                ? 'Lịch ôn tập Ebbinghaus và thông báo mở khóa Lab sẽ xuất hiện tại đây.'
                : 'Chọn mục tiêu và bắt đầu chặng học đầu tiên để nhận nhắc ôn tập & mốc hoàn thành.'}
            </p>
          </div>
        )}
      </div>
    </div>
  ) : null

  return (
    <div className={`relative ${wrapperClassName}`} ref={containerRef}>
      <button
        ref={buttonRef}
        type="button"
        onClick={handleToggle}
        aria-label="Thông báo học tập"
        aria-expanded={open}
        title={isRail ? undefined : 'Thông báo học tập'}
        data-testid={testId}
        className={
          isRail
            ? `relative w-[42px] h-[42px] rounded-full flex items-center justify-center transition-[background-color,color] duration-200 ease-out cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-on-brand/70 ${
                open
                  ? 'bg-surface-bright text-brand shadow-xs'
                  : 'text-on-brand-muted hover:text-on-brand hover:bg-brand-soft'
              }`
            : 'relative inline-flex items-center justify-center w-9 h-9 rounded-full bg-surface-container-low hover:bg-surface-container border border-outline-variant text-on-surface-variant hover:text-brand transition-colors cursor-pointer'
        }
      >
        <Bell
          className={isRail ? 'w-5 h-5' : 'w-[19px] h-[19px]'}
          weight={open ? 'fill' : 'regular'}
          aria-hidden="true"
        />
        {unreadCount > 0 && (
          <span
            className={`absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-tertiary text-on-tertiary text-[10px] font-mono font-bold flex items-center justify-center ${
              isRail ? 'ring-2 ring-brand' : 'ring-2 ring-surface-bright'
            }`}
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {dialogContent &&
        (typeof document !== 'undefined'
          ? createPortal(
              <div data-portal="learner" className="contents">
                {dialogContent}
              </div>,
              document.body,
            )
          : dialogContent)}
    </div>
  )
}
