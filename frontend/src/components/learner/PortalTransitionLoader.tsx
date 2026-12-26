import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { isLearnerFetching, subscribeLearnerFetching } from '../../utils/learnerQueryCache'
import { PlumoraMascot } from '../ui/PlumoraMascot'

interface PortalTransitionLoaderProps {
  message?: string
  subtitle?: string
  variant?: 'fullscreen' | 'inline'
  testId?: string
  delayMs?: number
  overlay?: boolean
}

export function PortalTransitionLoader({
  message = 'Plumi đang đồng bộ hồ sơ năng lực & lộ trình học tập...',
  subtitle = 'Kiểm tra đồ thị tiên quyết DAG, lịch ghi nhớ Ebbinghaus và bước đề xuất tiếp theo.',
  variant = 'fullscreen',
  testId = 'learner-portal-bootstrap-loading',
  delayMs,
  overlay = false,
}: PortalTransitionLoaderProps) {
  const effectiveDelay =
    variant === 'inline' ? (delayMs ?? (import.meta.env?.MODE === 'test' ? 0 : 450)) : 0
  const [visible, setVisible] = useState<boolean>(effectiveDelay <= 0)

  useEffect(() => {
    if (effectiveDelay <= 0) {
      setVisible(true)
      return
    }
    setVisible(false)
    const timer = window.setTimeout(() => setVisible(true), effectiveDelay)
    return () => window.clearTimeout(timer)
  }, [effectiveDelay])

  if (variant === 'inline') {
    const resolvedTestId =
      testId === 'learner-portal-bootstrap-loading' ? 'learner-inline-loading' : testId
    if (!visible) {
      return (
        <div
          data-portal="learner"
          data-testid={resolvedTestId}
          role="status"
          aria-busy="true"
          className="w-full min-h-[260px]"
        >
          <span className="sr-only">{message}</span>
        </div>
      )
    }
    return (
      <div
        data-portal="learner"
        data-testid={resolvedTestId}
        role="status"
        aria-live="polite"
        className="w-full min-h-[260px] pl-bento-shell py-10 sm:py-12 px-6 flex flex-col items-center justify-center text-center gap-4"
      >
        <PlumoraMascot mood="loading" size="md" />
        <div className="space-y-1.5 w-full max-w-md">
          <div className="flex items-center justify-center gap-2 text-sm font-semibold text-on-surface">
            <Loader2 className="w-4 h-4 text-primary animate-spin motion-reduce:animate-none shrink-0" aria-hidden="true" />
            <span>{message}</span>
          </div>
          {subtitle && <p className="text-xs text-on-surface-variant">{subtitle}</p>}
        </div>
        <div
          className="w-full max-w-xs h-1.5 rounded-full bg-surface-container overflow-hidden"
          aria-hidden="true"
        >
          <div className="h-full w-2/3 rounded-full bg-primary pl-runner-bar" />
        </div>
      </div>
    )
  }

  return (
    <div
      data-portal="learner"
      data-testid={testId}
      role="status"
      aria-live="polite"
      className={`min-h-screen w-full bg-background text-on-surface font-sans antialiased flex items-center justify-center p-6${overlay ? ' fixed inset-0 z-[90]' : ''}`}
    >
      <div className="w-full max-w-md pl-bento-shell p-8 flex flex-col items-center text-center gap-5">
        <div className="flex items-center gap-2.5">
          <img
            src="/logo_main.webp"
            alt="Plumora"
            className="w-8 h-8 rounded-xl object-contain shrink-0"
          />
          <span className="font-headline font-bold text-lg tracking-tight text-on-surface">
            Plumora
          </span>
        </div>

        <PlumoraMascot mood="loading" size="lg" />

        <div className="space-y-2 w-full">
          <div className="flex items-center justify-center gap-2 text-sm font-semibold text-on-surface">
            <Loader2 className="w-4 h-4 text-primary animate-spin motion-reduce:animate-none shrink-0" aria-hidden="true" />
            <span>{message}</span>
          </div>
          {subtitle && <p className="text-xs text-on-surface-variant">{subtitle}</p>}
        </div>

        <div className="w-full h-1.5 rounded-full bg-surface-container overflow-hidden" aria-hidden="true">
          <div className="h-full w-2/3 rounded-full bg-primary pl-runner-bar" />
        </div>
      </div>
    </div>
  )
}

/** Subtle 2.5px emerald top bar displayed while learner SWR views revalidate in background. */
export function LearnerSyncProgressBar() {
  const [syncing, setSyncing] = useState<boolean>(() => isLearnerFetching())

  useEffect(() => {
    setSyncing(isLearnerFetching())
    return subscribeLearnerFetching(setSyncing)
  }, [])

  if (!syncing) return null

  return (
    <div
      data-testid="learner-sync-bar"
      aria-hidden="true"
      className="pointer-events-none fixed top-0 inset-x-0 h-[2.5px] z-[65] overflow-hidden bg-primary/15"
    >
      <div className="h-full w-1/2 bg-primary pl-runner-bar" />
    </div>
  )
}
