import { useMemo, useState } from 'react'
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCheck,
  CheckCircle2,
  EyeOff,
  Info,
} from 'lucide-react'
import type { BackOfficeNotificationItem } from '../../api/backofficeNotificationsApi'
import { resolveNotificationTarget, type NotificationNavTarget } from '../../hooks/useBackOfficeAlerts'

interface BackOfficeNotificationsPageProps {
  userRole?: string
  notifications: BackOfficeNotificationItem[]
  unreadCount: number
  loading: boolean
  onRefresh: () => Promise<void> | void
  onMarkRead: (id: string) => Promise<void> | void
  onMarkAllRead: () => Promise<void> | void
  onDismiss: (id: string) => Promise<void> | void
  onNavigateTarget: (target: NotificationNavTarget) => void
}

const CATEGORY_LABELS_VN: Record<string, string> = {
  cms_readiness: 'Học liệu CMS',
  rl_ops: 'Vận hành RL',
  llm_ops: 'Giám sát LLM',
  cohort_bottleneck: 'Điểm nghẽn lớp học',
  system: 'Hệ thống',
}

const TAB_LABELS_VN: Record<string, string> = {
  training: 'Cập nhật AI',
  registry: 'Phiên bản AI',
  overview: 'Hiệu quả RL',
  llm: 'Giám sát LLM',
  governance: 'Kiểm duyệt CMS',
  playbook: 'Bài giảng Playbook',
  questions: 'Câu hỏi 5 tầng',
  code: 'Code Lab',
  diagram: 'Sơ đồ DSL',
  graph: 'Đồ thị & Bài giảng',
}

const CATEGORY_TABS: Array<{ id: string; label: string }> = [
  { id: 'all', label: 'Tất cả' },
  { id: 'cms_readiness', label: 'Học liệu CMS' },
  { id: 'rl_ops', label: 'Vận hành RL' },
  { id: 'llm_ops', label: 'Giám sát LLM' },
  { id: 'cohort_bottleneck', label: 'Học viên & Điểm nghẽn' },
  { id: 'system', label: 'Hệ thống' },
]

export function BackOfficeNotificationsPage({
  userRole = 'admin',
  notifications,
  loading,
  onMarkRead,
  onMarkAllRead,
  onDismiss,
  onNavigateTarget,
}: BackOfficeNotificationsPageProps) {
  const [category, setCategory] = useState('all')
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [markingAll, setMarkingAll] = useState(false)

  const totalUnreadCount = useMemo(
    () => notifications.filter((n) => !n.read_at).length,
    [notifications],
  )

  const filtered = useMemo(
    () =>
      notifications.filter(
        (n) =>
          (category === 'all' || n.category === category) &&
          (!unreadOnly || !n.read_at),
      ),
    [notifications, category, unreadOnly],
  )

  const countsByCategory = useMemo(() => {
    const map: Record<string, number> = {
      all: notifications.length,
      cms_readiness: 0,
      rl_ops: 0,
      llm_ops: 0,
      cohort_bottleneck: 0,
      system: 0,
    }
    for (const n of notifications) {
      map[n.category] = (map[n.category] ?? 0) + 1
    }
    return map
  }, [notifications])

  const visibleTabs = useMemo(() => {
    const baseAllowed =
      userRole === 'expert'
        ? new Set(['all', 'cms_readiness'])
        : new Set(['all', 'cms_readiness', 'rl_ops', 'llm_ops'])
    return CATEGORY_TABS.filter(
      (tab) => baseAllowed.has(tab.id) || (countsByCategory[tab.id] ?? 0) > 0,
    )
  }, [userRole, countsByCategory])

  const handleOpenItem = async (item: BackOfficeNotificationItem) => {
    if (!item.read_at) {
      await onMarkRead(item.id)
    }
    onNavigateTarget(resolveNotificationTarget(item))
  }

  return (
    <section
      className="w-full space-y-5 text-on-surface"
      data-testid="backoffice-notifications-page"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs font-mono text-outline tabular-nums">
          {totalUnreadCount} chưa đọc / {notifications.length} thông báo
        </span>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-on-surface cursor-pointer rounded-lg border border-outline-variant bg-surface-bright px-3 py-1.5">
            <input
              type="checkbox"
              checked={unreadOnly}
              data-testid="notif-unread-only-toggle"
              onChange={(e) => setUnreadOnly(e.target.checked)}
              className="accent-primary"
            />
            <span>Chỉ hiện chưa đọc</span>
          </label>

          <button
            type="button"
            disabled={markingAll || totalUnreadCount === 0}
            data-testid="notif-mark-all-read-btn"
            onClick={() => {
              setMarkingAll(true)
              void Promise.resolve(onMarkAllRead()).finally(() => setMarkingAll(false))
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary hover:bg-primary-dim text-on-primary px-3.5 py-1.5 text-xs font-semibold disabled:opacity-45 cursor-pointer"
          >
            <CheckCheck className="w-4 h-4" aria-hidden="true" />
            <span>{markingAll ? 'Đang xử lý...' : 'Đánh dấu đã đọc tất cả'}</span>
          </button>
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-outline-variant pb-3">
        {visibleTabs.map((tab) => {
          const active = category === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              data-testid={`notif-category-tab-${tab.id}`}
              onClick={() => setCategory(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer border ${
                active
                  ? 'bg-primary text-on-primary border-primary'
                  : 'bg-surface-bright text-on-surface-variant border-outline-variant hover:border-primary/50'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] ${
                  active ? 'bg-white/20 text-white' : 'bg-surface-container-low text-outline'
                }`}
              >
                {countsByCategory[tab.id] ?? 0}
              </span>
            </button>
          )
        })}
      </div>

      {/* Notifications List */}
      {loading && notifications.length === 0 ? (
        <div className="rounded-xl border border-outline-variant bg-surface-bright p-8 text-center text-xs text-outline">
          Đang tải danh sách thông báo từ máy chủ...
        </div>
      ) : filtered.length === 0 ? (
        <div
          data-testid="notif-empty-state"
          className="rounded-xl border border-outline-variant bg-surface-bright p-10 text-center space-y-2"
        >
          <CheckCircle2 className="w-8 h-8 text-primary mx-auto" aria-hidden="true" />
          <p className="text-sm font-bold text-on-surface">
            Không có thông báo nào phù hợp bộ lọc hiện tại
          </p>
          <p className="text-xs text-outline">
            Mọi cảnh báo CMS, RL và điểm nghẽn lớp học sẽ tự động xuất hiện tại đây mà không che khuất khu vực soạn thảo.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => {
            const isUnread = !item.read_at
            const isBusy = busyId === item.id
            return (
              <article
                key={item.id}
                data-testid={`notif-row-${item.id}`}
                className={`rounded-xl border p-4 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  isUnread
                    ? item.severity === 'critical'
                      ? 'border-error/40 bg-error-container/25'
                      : 'border-primary/40 bg-surface-bright'
                    : 'border-outline-variant bg-background/70 opacity-85'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  {item.severity === 'critical' ? (
                    <AlertCircle className="w-5 h-5 text-error shrink-0 mt-0.5" aria-hidden="true" />
                  ) : item.severity === 'warning' ? (
                    <AlertTriangle className="w-5 h-5 text-tertiary shrink-0 mt-0.5" aria-hidden="true" />
                  ) : (
                    <Info className="w-5 h-5 text-primary shrink-0 mt-0.5" aria-hidden="true" />
                  )}

                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {isUnread && (
                        <span className="px-2 py-0.5 rounded-full bg-primary text-on-primary text-[10px] font-bold">
                          Chưa đọc
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded bg-surface-container-low text-[10px] font-medium text-on-surface-variant">
                        {CATEGORY_LABELS_VN[item.category] ?? item.category}
                      </span>
                      {item.domain_slug && (
                        <span className="font-mono text-[11px] font-semibold text-primary">
                          {item.domain_slug}
                          {item.concept_slug ? ` / ${item.concept_slug}` : ''}
                        </span>
                      )}
                      {item.target_tab && (
                        <span className="px-2 py-0.5 rounded bg-secondary-container text-secondary text-[10px] font-medium">
                          Mục: {TAB_LABELS_VN[item.target_tab] ?? item.target_tab}
                        </span>
                      )}
                    </div>
                    <h2 className="text-sm font-bold text-on-surface break-words [overflow-wrap:anywhere]">
                      {item.title}
                    </h2>
                    <p className="text-xs text-on-surface-variant leading-relaxed break-words">
                      {item.message}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {isUnread && (
                    <button
                      type="button"
                      disabled={isBusy}
                      data-testid={`notif-mark-read-${item.id}`}
                      onClick={() => {
                        setBusyId(item.id)
                        void Promise.resolve(onMarkRead(item.id)).finally(() => setBusyId(null))
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-outline-variant bg-surface-bright px-3 py-1.5 text-xs font-semibold text-on-surface hover:border-primary cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Đánh dấu đã đọc</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isBusy}
                    data-testid={`notif-dismiss-${item.id}`}
                    onClick={() => {
                      setBusyId(item.id)
                      void Promise.resolve(onDismiss(item.id)).finally(() => setBusyId(null))
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-outline-variant bg-surface-bright px-3 py-1.5 text-xs font-semibold text-outline hover:text-error hover:border-error/40 cursor-pointer"
                  >
                    <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Bỏ qua</span>
                  </button>

                  <button
                    type="button"
                    data-testid={`notif-jump-${item.id}`}
                    onClick={() => void handleOpenItem(item)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-primary text-on-primary px-3.5 py-1.5 text-xs font-bold hover:bg-primary-dim cursor-pointer"
                  >
                    <span>Mở xử lý</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}
