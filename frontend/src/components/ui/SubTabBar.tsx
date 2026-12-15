import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'

export interface SubTabItem<T extends string> {
  id: T
  label: string
  badge?: string | number
  testId?: string
  icon?: ReactNode
}

export interface SubTabBarProps<T extends string> {
  tabs: SubTabItem<T>[]
  activeTab: T
  onChange: (next: T) => void
  ariaLabel?: string
}

export function SubTabBar<T extends string>({
  tabs,
  activeTab,
  onChange,
  ariaLabel = 'Điều hướng mục con',
}: SubTabBarProps<T>) {
  const listRef = useRef<HTMLDivElement | null>(null)
  const [pillRect, setPillRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null)

  useLayoutEffect(() => {
    const container = listRef.current
    if (!container) return
    const measure = () => {
      const activeBtn = container.querySelector<HTMLButtonElement>('[aria-selected="true"]')
      if (!activeBtn || activeBtn.offsetWidth === 0) {
        setPillRect(null)
        return
      }
      setPillRect({
        x: activeBtn.offsetLeft,
        y: activeBtn.offsetTop,
        w: activeBtn.offsetWidth,
        h: activeBtn.offsetHeight,
      })
    }
    measure()
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    observer?.observe(container)
    window.addEventListener('resize', measure)
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [activeTab, tabs])

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={ariaLabel}
      className="relative inline-flex flex-wrap items-center gap-1 p-1.5 rounded-2xl sm:rounded-full bg-white/90 shadow-2xs border border-black/5 overflow-x-auto max-w-full"
    >
      {pillRect && (
        <span
          aria-hidden="true"
          className="bo-sliding-pill pointer-events-none absolute top-0 left-0 rounded-full bg-primary shadow-xs"
          style={{
            width: `${pillRect.w}px`,
            height: `${pillRect.h}px`,
            transform: `translate3d(${pillRect.x}px, ${pillRect.y}px, 0)`,
          }}
        />
      )}
      {tabs.map((tab) => {
        const isActive = tab.id === activeTab
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            data-testid={tab.testId}
            onClick={() => onChange(tab.id)}
            className={`relative z-10 inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap cursor-pointer bo-btn-press ${
              isActive
                ? `${pillRect ? 'bg-transparent' : 'bg-primary shadow-xs'} text-on-primary`
                : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
            {tab.badge !== undefined && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono tabular-nums ${
                  isActive
                    ? 'bg-white/20 text-white'
                    : 'bg-surface-container-low text-outline'
                }`}
              >
                {tab.badge}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
