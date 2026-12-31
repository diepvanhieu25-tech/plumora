import type { ReactNode } from 'react'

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
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="inline-flex flex-wrap items-center gap-1 p-1.5 rounded-2xl sm:rounded-full bg-surface-bright shadow-2xs border border-outline-variant max-w-full"
    >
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
            className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors duration-150 ${
              isActive
                ? 'bg-primary text-on-primary shadow-xs'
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
