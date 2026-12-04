export interface ChartTooltipEntry {
  name?: string | number
  value?: unknown
  color?: string
  dataKey?: string | number
  payload?: Record<string, unknown>
}

export interface ChartTooltipCardProps {
  active?: boolean
  payload?: ReadonlyArray<ChartTooltipEntry>
  label?: unknown
  labelFormatter?: (label: unknown, payload: ReadonlyArray<ChartTooltipEntry>) => string
  valueFormatter?: (value: unknown, name: string, entry: ChartTooltipEntry) => [string, string]
}

export function ChartTooltipCard({
  active,
  payload,
  label,
  labelFormatter,
  valueFormatter,
}: ChartTooltipCardProps) {
  if (!active || !payload || payload.length === 0) {
    return null
  }

  const headerText = labelFormatter
    ? labelFormatter(label, payload)
    : label != null && label !== ''
      ? String(label)
      : ''

  return (
    <div className="rounded-2xl bg-[#102E20]/96 border border-white/12 px-3.5 py-2.5 shadow-[0_18px_36px_-12px_rgba(8,30,20,0.55)] backdrop-blur-md text-white min-w-[165px]">
      {headerText && (
        <div className="text-[11px] font-semibold text-[#A7D8BC] pb-1.5 mb-1.5 border-b border-white/10 truncate max-w-[230px]">
          {headerText}
        </div>
      )}
      <div className="space-y-1">
        {payload.map((entry, idx) => {
          const rawName = String(entry.name ?? entry.dataKey ?? `Mục ${idx + 1}`)
          const [formattedVal, formattedLabel] = valueFormatter
            ? valueFormatter(entry.value, rawName, entry)
            : [String(entry.value ?? '--'), rawName]
          const dotColor = entry.color || '#4FD165'
          return (
            <div
              key={`${rawName}-${idx}`}
              className="flex items-center justify-between gap-4 text-xs"
            >
              <span className="inline-flex items-center gap-1.5 text-[#DCEFE3] min-w-0">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: dotColor }}
                />
                <span className="truncate">{formattedLabel}</span>
              </span>
              <span className="font-mono font-bold text-white tabular-nums shrink-0">
                {formattedVal}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
