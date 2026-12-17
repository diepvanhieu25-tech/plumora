import { Loader2 } from 'lucide-react'
import { PlumoraMascot } from '../ui/PlumoraMascot'

interface PortalTransitionLoaderProps {
  message?: string
}

export function PortalTransitionLoader({
  message = 'Plumi đang đồng bộ hồ sơ năng lực & lộ trình học tập...',
}: PortalTransitionLoaderProps) {
  return (
    <div
      data-testid="learner-portal-bootstrap-loading"
      role="status"
      aria-live="polite"
      className="min-h-screen w-full bg-background text-on-surface font-sans antialiased flex items-center justify-center p-6"
    >
      <div className="w-full max-w-md rounded-2xl border border-outline-variant bg-surface-bright p-8 shadow-sm flex flex-col items-center text-center gap-5">
        <div className="flex items-center gap-2.5">
          <img
            src="/logo_main.webp"
            alt="Plumora"
            className="w-8 h-8 rounded-lg object-contain shrink-0"
          />
          <span className="font-headline font-bold text-lg tracking-tight text-on-surface">
            Plumora
          </span>
          <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-primary/10 text-primary text-[11px] font-semibold">
            Learn
          </span>
        </div>

        <PlumoraMascot mood="loading" size="lg" />

        <div className="space-y-2 w-full">
          <div className="flex items-center justify-center gap-2 text-sm font-semibold text-on-surface">
            <Loader2 className="w-4 h-4 text-primary animate-spin shrink-0" aria-hidden="true" />
            <span>{message}</span>
          </div>
          <p className="text-xs text-on-surface-variant">
            Kiểm tra đồ thị tiên quyết DAG, lịch ghi nhớ Ebbinghaus và bước đề xuất tiếp theo.
          </p>
        </div>

        <div className="w-full h-1.5 rounded-full bg-surface-container overflow-hidden" aria-hidden="true">
          <div className="h-full w-2/3 rounded-full bg-primary pl-runner-bar" />
        </div>
      </div>
    </div>
  )
}
