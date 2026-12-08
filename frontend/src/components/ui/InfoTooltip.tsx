import { useEffect, useId, useRef, useState } from 'react'
import { HelpCircle } from 'lucide-react'

interface InfoTooltipProps {
  text: string
  label?: string
  align?: 'left' | 'right'
}

export function InfoTooltip({
  text,
  label = 'Thông tin chi tiết',
  align = 'left',
}: InfoTooltipProps) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ left: number; width: number }>({ left: 0, width: 256 })
  const tooltipId = useId()
  const anchorRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    if (!open) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open])

  function show(next: boolean) {
    if (next && anchorRef.current) {
      const rect = anchorRef.current.getBoundingClientRect()
      const panelWidth = Math.min(256, Math.max(160, window.innerWidth - 32))
      const desiredLeft = align === 'right' ? rect.right - panelWidth : rect.left
      const clampedLeft = Math.max(16, Math.min(desiredLeft, window.innerWidth - 16 - panelWidth))
      setPos({ left: clampedLeft - rect.left, width: panelWidth })
    }
    setOpen(next)
  }

  return (
    <span
      ref={anchorRef}
      className="relative inline-flex items-center"
      onPointerEnter={(e) => e.pointerType === 'mouse' && show(true)}
      onPointerLeave={(e) => e.pointerType === 'mouse' && show(false)}
    >
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-describedby={tooltipId}
        onClick={() => show(!open)}
        onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
        onBlur={() => setOpen(false)}
        className="w-6 h-6 rounded-full text-outline hover:text-on-surface hover:bg-surface-container-low inline-flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
      <span
        id={tooltipId}
        role="tooltip"
        hidden={!open}
        style={{ left: pos.left, width: pos.width }}
        className="absolute top-full pt-1.5 z-40"
      >
        <span className="block rounded-xl bg-brand text-on-brand border border-brand-border px-3 py-2 text-xs leading-relaxed font-normal shadow-xl">
          {text}
        </span>
      </span>
    </span>
  )
}
