import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'

export interface PillSelectOption {
  value: string
  label: string
  dotColor: string
  pillClass: string
}

interface PillSelectMenuProps {
  value: string
  options: ReadonlyArray<PillSelectOption>
  disabled?: boolean
  ariaLabel: string
  onChange: (value: string) => void
}

export function PillSelectMenu({
  value,
  options,
  disabled = false,
  ariaLabel,
  onChange,
}: PillSelectMenuProps) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const activeOpt = options.find((o) => o.value === value) ?? options[0]

  useEffect(() => {
    if (!open) return
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`rounded-full px-3 py-1 text-xs font-semibold inline-flex items-center gap-1.5 border border-black/5 shadow-2xs transition-all cursor-pointer disabled:opacity-50 ${
          activeOpt?.pillClass ?? 'bg-[#F4F8F6] text-on-surface'
        }`}
      >
        <span
          className="w-2 h-2 rounded-full shrink-0"
          style={{ backgroundColor: activeOpt?.dotColor ?? '#64748B' }}
        />
        <span>{activeOpt?.label ?? value}</span>
        <ChevronDown className="w-3 h-3 opacity-70" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={ariaLabel}
          className="absolute left-0 mt-1.5 min-w-[144px] rounded-2xl bg-white border border-[#DCE8E2] shadow-[0_18px_38px_-12px_rgba(14,47,35,0.28)] py-1.5 z-40"
        >
          {options.map((opt) => {
            const selected = opt.value === value
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => {
                  setOpen(false)
                  if (opt.value !== value) onChange(opt.value)
                }}
                className={`w-full px-3 py-1.5 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                  selected
                    ? 'bg-[#EBF9F0] font-bold text-[#143C29]'
                    : 'text-on-surface hover:bg-[#F4F8F6]'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: opt.dotColor }}
                  />
                  <span>{opt.label}</span>
                </span>
                {selected && <Check className="w-3.5 h-3.5 text-[#28B857]" aria-hidden="true" />}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
