interface LearnPageSkeletonProps {
  variant: 'playbook' | 'depth_probe' | 'code_sandbox'
  label?: string
  testId?: string
}

const DEFAULT_LABELS: Record<LearnPageSkeletonProps['variant'], string> = {
  playbook: 'Đang chuẩn bị bài giảng Playbook...',
  depth_probe: 'Đang mở phiên kiểm tra Đào sâu 5 tầng...',
  code_sandbox: 'Đang khởi tạo môi trường Engineering Lab...',
}

export function LearnPageSkeleton({
  variant,
  label,
  testId,
}: LearnPageSkeletonProps) {
  const srText = label ?? DEFAULT_LABELS[variant]
  const resolvedTestId = testId ?? `learner-skeleton-${variant}`

  if (variant === 'code_sandbox') {
    return (
      <div
        data-portal="learner"
        data-testid={resolvedTestId}
        role="status"
        aria-busy="true"
        className="w-full space-y-4"
      >
        <span className="sr-only">{srText}</span>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch min-h-[560px]">
          <div className="lg:col-span-5 pl-bento-shell p-5 space-y-4 animate-pulse motion-reduce:animate-none">
            <div className="flex items-center gap-2">
              <div className="h-7 w-24 rounded-full bg-surface-container" />
              <div className="h-7 w-20 rounded-full bg-surface-container" />
            </div>
            <div className="h-6 w-3/4 rounded-lg bg-surface-container" />
            <div className="space-y-2 pt-2">
              <div className="h-3.5 w-full rounded bg-surface-container" />
              <div className="h-3.5 w-11/12 rounded bg-surface-container" />
              <div className="h-3.5 w-4/5 rounded bg-surface-container" />
            </div>
            <div className="rounded-xl border border-outline-variant p-4 space-y-2.5 mt-4">
              <div className="h-4 w-36 rounded bg-surface-container" />
              <div className="h-3 w-full rounded bg-surface-container" />
              <div className="h-3 w-5/6 rounded bg-surface-container" />
            </div>
            <div className="rounded-xl border border-outline-variant p-4 space-y-2.5">
              <div className="h-4 w-28 rounded bg-surface-container" />
              <div className="h-8 w-full rounded-lg bg-surface-container" />
              <div className="h-8 w-full rounded-lg bg-surface-container" />
            </div>
          </div>

          <div
            data-testid="code-sandbox-dark-skeleton-pane"
            className="lg:col-span-7 rounded-2xl bg-obsidian border border-obsidian-border overflow-hidden flex flex-col animate-pulse motion-reduce:animate-none"
          >
            <div className="h-11 px-4 border-b border-obsidian-border flex items-center justify-between bg-obsidian-surface">
              <div className="flex items-center gap-2">
                <div className="h-3 w-3 rounded-full bg-obsidian-border" />
                <div className="h-3.5 w-28 rounded bg-obsidian-border" />
              </div>
              <div className="flex items-center gap-2">
                <div className="h-7 w-20 rounded-lg bg-obsidian-border" />
                <div className="h-7 w-24 rounded-lg bg-primary/40" />
              </div>
            </div>
            <div className="flex-1 p-5 space-y-3">
              <div className="h-3.5 w-1/2 rounded bg-obsidian-surface" />
              <div className="h-3.5 w-3/4 rounded bg-obsidian-surface" />
              <div className="h-3.5 w-2/3 rounded bg-obsidian-surface" />
              <div className="h-3.5 w-5/6 rounded bg-obsidian-surface" />
              <div className="h-3.5 w-1/3 rounded bg-obsidian-surface" />
              <div className="h-3.5 w-3/5 rounded bg-obsidian-surface" />
              <div className="h-3.5 w-4/5 rounded bg-obsidian-surface" />
              <div className="h-3.5 w-1/2 rounded bg-obsidian-surface" />
            </div>
            <div className="h-28 border-t border-obsidian-border p-4 space-y-2 bg-obsidian-surface/60">
              <div className="h-3 w-32 rounded bg-obsidian-border" />
              <div className="h-3 w-2/3 rounded bg-obsidian-border/70" />
              <div className="h-3 w-1/2 rounded bg-obsidian-border/70" />
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (variant === 'depth_probe') {
    return (
      <div
        data-portal="learner"
        data-testid={resolvedTestId}
        role="status"
        aria-busy="true"
        className="w-full space-y-5 animate-pulse motion-reduce:animate-none"
      >
        <span className="sr-only">{srText}</span>
        <div className="flex flex-wrap items-center gap-2 pb-2 border-b border-outline-variant">
          {[1, 2, 3, 4, 5].map((tier) => (
            <div key={tier} className="h-8 w-24 rounded-full bg-surface-container" />
          ))}
        </div>
        <div className="space-y-2.5">
          <div className="h-4 w-32 rounded bg-surface-container" />
          <div className="h-6 w-5/6 rounded-lg bg-surface-container" />
          <div className="h-6 w-2/3 rounded-lg bg-surface-container" />
        </div>
        <div className="space-y-2.5 pt-2">
          {[1, 2, 3, 4].map((opt) => (
            <div
              key={opt}
              className="h-12 w-full rounded-xl border border-outline-variant bg-surface-container/60"
            />
          ))}
        </div>
        <div className="flex justify-end pt-2">
          <div className="h-10 w-36 rounded-full bg-primary/25" />
        </div>
      </div>
    )
  }

  return (
    <div
      data-portal="learner"
      data-testid={resolvedTestId}
      role="status"
      aria-busy="true"
      className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start animate-pulse motion-reduce:animate-none"
    >
      <span className="sr-only">{srText}</span>
      <div className="lg:col-span-8 pl-bento-shell p-6 sm:p-8 space-y-6">
        <div className="space-y-3 pb-5 border-b border-outline-variant">
          <div className="h-3.5 w-52 rounded bg-surface-container" />
          <div className="h-8 w-3/4 rounded-lg bg-surface-container" />
        </div>
        <div className="h-52 w-full rounded-2xl bg-surface-container/80 border border-outline-variant" />
        <div className="space-y-2.5">
          <div className="h-5 w-48 rounded bg-surface-container" />
          <div className="h-3.5 w-full rounded bg-surface-container" />
          <div className="h-3.5 w-11/12 rounded bg-surface-container" />
          <div className="h-3.5 w-4/5 rounded bg-surface-container" />
          <div className="h-3.5 w-full rounded bg-surface-container" />
        </div>
      </div>
      <div className="lg:col-span-4 space-y-4">
        <div className="pl-bento-shell p-5 space-y-3">
          <div className="h-4 w-36 rounded bg-surface-container" />
          <div className="h-2 w-full rounded-full bg-surface-container" />
          <div className="space-y-2 pt-2">
            {[1, 2, 3, 4, 5].map((item) => (
              <div key={item} className="h-3.5 w-5/6 rounded bg-surface-container" />
            ))}
          </div>
        </div>
        <div className="pl-bento-shell p-5 space-y-3">
          <div className="h-4 w-28 rounded bg-surface-container" />
          <div className="h-10 w-full rounded-full bg-primary/20" />
        </div>
      </div>
    </div>
  )
}
