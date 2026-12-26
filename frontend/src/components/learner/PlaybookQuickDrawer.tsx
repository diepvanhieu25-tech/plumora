import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { BookOpen, X } from 'lucide-react'
import { apiGetConceptPlaybook } from '../../api'
import { useAsyncQuery } from '../../hooks/useAsyncQuery'
import { MarkdownRenderer } from '../ui/MarkdownRenderer'
import { StatusAlertBanner } from '../ui/StatusAlertBanner'
import { PortalTransitionLoader } from './PortalTransitionLoader'

interface PlaybookQuickDrawerProps {
  isOpen: boolean
  onClose: () => void
  domainSlug: string
  conceptSlug: string
  onOpenFullPlaybook?: () => void
}

export function PlaybookQuickDrawer({
  isOpen,
  onClose,
  domainSlug,
  conceptSlug,
  onOpenFullPlaybook,
}: PlaybookQuickDrawerProps) {
  const { data, loading, errorMessage, refetch } = useAsyncQuery(
    (signal) => apiGetConceptPlaybook(domainSlug, conceptSlug, signal),
    [domainSlug, conceptSlug],
    {
      enabled: isOpen && Boolean(domainSlug) && Boolean(conceptSlug),
      cacheKey: domainSlug && conceptSlug ? `learner:playbook:${domainSlug}:${conceptSlug}` : undefined,
    },
  )

  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    if (!isOpen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onCloseRef.current()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [isOpen])

  if (!isOpen) return null

  const drawerContent = (
    <div
      className="pl-backdrop-enter fixed inset-0 z-[75] flex justify-end bg-inverse-surface/45 backdrop-blur-[1.5px]"
      role="dialog"
      aria-modal="true"
      aria-label="Tra cứu nhanh Bài học Lý thuyết"
      data-testid="playbook-quick-drawer"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="pl-drawer-enter w-full max-w-2xl bg-white text-on-surface h-full shadow-2xl border-l border-outline-variant flex flex-col">
        <div className="px-5 py-4 border-b border-surface-container bg-surface-container-low flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
              <BookOpen className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <span className="text-[11px] font-medium text-primary block">
                Tra cứu nhanh lý thuyết
              </span>
              <h2 className="text-sm sm:text-base font-bold text-on-surface truncate">
                {data?.node.title ?? 'Đang tải bài học...'}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg text-outline hover:bg-white hover:text-on-surface cursor-pointer"
            aria-label="Đóng khung tra cứu lý thuyết"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {loading && !data && (
            <PortalTransitionLoader
              variant="inline"
              delayMs={120}
              message="Plumi đang tải bài học lý thuyết..."
              subtitle="Bài làm hiện tại của bạn vẫn được giữ nguyên."
            />
          )}

          {!loading && errorMessage && !data && (
            <StatusAlertBanner variant="error" message={errorMessage} onRetry={refetch} />
          )}

          {data && (
            <MarkdownRenderer
              markdown={
                data.node.lesson_markdown?.trim()
                  ? data.node.lesson_markdown
                  : `## ${data.node.title}\n\nNội dung bài học lý thuyết đang được cập nhật.`
              }
            />
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-surface-container bg-surface-container-low flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-on-surface-variant">
            Bài làm hiện tại của bạn vẫn được giữ nguyên.
          </span>
          <div className="flex items-center gap-2">
            {onOpenFullPlaybook && (
              <button
                type="button"
                onClick={onOpenFullPlaybook}
                className="px-3.5 py-2 rounded-xl bg-surface-bright border border-outline-variant hover:border-brand text-on-surface text-xs font-semibold cursor-pointer transition-colors"
              >
                Mở trang Playbook
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-primary hover:bg-primary-dim text-on-primary text-xs font-bold cursor-pointer transition-colors"
            >
              Quay lại tiếp tục làm bài
            </button>
          </div>
        </div>
      </div>
    </div>
  )

  return typeof document !== 'undefined'
    ? createPortal(<div data-portal="learner" className="contents">{drawerContent}</div>, document.body)
    : drawerContent
}
