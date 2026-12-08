import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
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

interface MenuCoords {
  top: number
  left: number
  minWidth: number
  openUpward: boolean
}

export function PillSelectMenu({
  value,
  options,
  disabled = false,
  ariaLabel,
  onChange,
}: PillSelectMenuProps) {
  const [open, setOpen] = useState(false)
  const [coords, setCoords] = useState<MenuCoords | null>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([])
  const activeOpt = options.find((o) => o.value === value) ?? options[0]

  const updateCoords = useCallback(() => {
    const trigger = triggerRef.current
    if (!trigger) return
    const rect = trigger.getBoundingClientRect()
    const estimatedHeight = options.length * 36 + 14
    const spaceBelow = window.innerHeight - rect.bottom
    const openUpward = spaceBelow < estimatedHeight && rect.top > estimatedHeight
    const left = Math.min(Math.max(8, rect.left), Math.max(8, window.innerWidth - 168))
    setCoords({
      top: openUpward ? Math.max(8, rect.top - estimatedHeight - 6) : rect.bottom + 6,
      left,
      minWidth: Math.max(152, rect.width),
      openUpward,
    })
  }, [options.length])

  useLayoutEffect(() => {
    if (!open) {
      setCoords(null)
      return
    }
    updateCoords()
  }, [open, updateCoords])

  useEffect(() => {
    if (!open) return
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return
      }
      setOpen(false)
    }
    const handleClose = () => setOpen(false)
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        setOpen(false)
        triggerRef.current?.focus()
      }
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    window.addEventListener('scroll', handleClose, true)
    window.addEventListener('resize', handleClose)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('scroll', handleClose, true)
      window.removeEventListener('resize', handleClose)
    }
  }, [open])

  useEffect(() => {
    if (!open || !coords) return
    const selectedIdx = Math.max(
      0,
      options.findIndex((o) => o.value === value),
    )
    optionRefs.current[selectedIdx]?.focus()
  }, [open, coords, options, value])

  function handleOptionKeyDown(idx: number, e: React.KeyboardEvent<HTMLButtonElement>) {
    if (options.length === 0) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      optionRefs.current[(idx + 1) % options.length]?.focus()
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      optionRefs.current[(idx - 1 + options.length) % options.length]?.focus()
    } else if (e.key === 'Home') {
      e.preventDefault()
      optionRefs.current[0]?.focus()
    } else if (e.key === 'End') {
      e.preventDefault()
      optionRefs.current[options.length - 1]?.focus()
    }
  }

  return (
    <div className="relative inline-block">
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`rounded-full px-3 py-1 text-xs font-semibold inline-flex items-center gap-1.5 border border-outline-variant shadow-2xs transition-colors cursor-pointer disabled:opacity-50 ${
          activeOpt?.pillClass ?? 'bg-surface-container-low text-on-surface'
        }`}
      >
        <span
          className="w-2 h-2 rounded-full shrink-0"
          style={{ backgroundColor: activeOpt?.dotColor ?? 'var(--color-outline)' }}
        />
        <span>{activeOpt?.label ?? value}</span>
        <ChevronDown className="w-3 h-3 opacity-70" aria-hidden="true" />
      </button>

      {open &&
        coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            aria-label={ariaLabel}
            style={{ top: coords.top, left: coords.left, minWidth: coords.minWidth }}
            className={`fixed z-50 rounded-2xl bg-surface-bright border border-outline-variant shadow-xl py-1.5 ${
              coords.openUpward ? 'origin-bottom' : 'origin-top'
            }`}
          >
            {options.map((opt, idx) => {
              const selected = opt.value === value
              return (
                <button
                  key={opt.value}
                  ref={(el) => {
                    optionRefs.current[idx] = el
                  }}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onKeyDown={(e) => handleOptionKeyDown(idx, e)}
                  onClick={() => {
                    setOpen(false)
                    if (opt.value !== value) onChange(opt.value)
                    triggerRef.current?.focus()
                  }}
                  className={`w-full px-3 py-1.5 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer focus:outline-none focus:bg-primary-container ${
                    selected
                      ? 'bg-primary-container font-bold text-brand'
                      : 'text-on-surface hover:bg-surface-container-low'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: opt.dotColor }}
                    />
                    <span>{opt.label}</span>
                  </span>
                  {selected && <Check className="w-3.5 h-3.5 text-primary" aria-hidden="true" />}
                </button>
              )
            })}
          </div>,
          document.body,
        )}
    </div>
  )
}
