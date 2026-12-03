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
      className="border-b border-outline-variant flex items-center gap-1 overflow-x-auto"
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
            className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold border-b-2 -mb-px whitespace-nowrap cursor-pointer transition-colors ${
              isActive
                ? 'border-primary text-primary'
                : 'border-transparent text-on-surface-variant hover:text-on-surface hover:border-outline-variant'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
            {tab.badge !== undefined && (
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums ${
                  isActive
                    ? 'bg-primary-container text-on-primary-container'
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
