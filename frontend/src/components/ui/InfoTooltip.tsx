import { type ReactNode, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { HelpCircle, Info } from 'lucide-react'

interface InfoTooltipProps {
  text?: string
  label?: string
  align?: 'left' | 'right'
  mode?: 'hover' | 'click'
  icon?: 'help' | 'info'
  title?: string
  children?: ReactNode
  testId?: string
}

export function InfoTooltip({
  text,
  label = 'Thông tin chi tiết',
  align = 'left',
  mode = 'hover',
  icon = 'help',
  title,
  children,
  testId,
}: InfoTooltipProps) {
  const [open, setOpen] = useState(false)
  const [openAbove, setOpenAbove] = useState(false)
  const [pos, setPos] = useState<{ left: number; top: number; width: number }>({
    left: 0,
    top: 0,
    width: 256,
  })
  const tooltipId = useId()
  const anchorRef = useRef<HTMLSpanElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLSpanElement>(null)
  const isClick = mode === 'click'
  const IconComp = icon === 'info' ? Info : HelpCircle

  useEffect(() => {
    if (!open) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setOpen(false)
        if (isClick) triggerRef.current?.focus()
      }
    }
    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node
      if (
        isClick &&
        anchorRef.current &&
        !anchorRef.current.contains(target) &&
        (!panelRef.current || !panelRef.current.contains(target))
      ) {
        setOpen(false)
      }
    }
    const handleScrollOrResize = () => {
      if (isClick) setOpen(false)
    }
    window.addEventListener('keydown', handleKeyDown, true)
    if (isClick) {
      document.addEventListener('mousedown', handleMouseDown)
      window.addEventListener('resize', handleScrollOrResize)
      window.addEventListener('scroll', handleScrollOrResize, true)
    }
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true)
      if (isClick) {
        document.removeEventListener('mousedown', handleMouseDown)
        window.removeEventListener('resize', handleScrollOrResize)
        window.removeEventListener('scroll', handleScrollOrResize, true)
      }
    }
  }, [open, isClick])

  function show(next: boolean) {
    if (next && anchorRef.current) {
      const rect = anchorRef.current.getBoundingClientRect()
      const maxWidth = isClick ? 310 : 256
      const margin = isClick ? 12 : 16
      const panelWidth = Math.min(maxWidth, Math.max(180, window.innerWidth - margin * 2))
      const desiredLeft = align === 'right' ? rect.right - panelWidth : rect.left
      const clampedLeft = Math.max(
        margin,
        Math.min(desiredLeft, window.innerWidth - margin - panelWidth),
      )
      if (isClick) {
        const approxHeight = 140
        const openAbove = rect.bottom + approxHeight + 12 > window.innerHeight && rect.top > approxHeight
        setPos({
          left: clampedLeft,
          top: openAbove ? Math.max(margin, rect.top - 8) : rect.bottom + 8,
          width: panelWidth,
        })
        setOpenAbove(openAbove)
      } else {
        setPos({ left: clampedLeft - rect.left, top: 0, width: panelWidth })
      }
    }
    setOpen(next)
  }

  const clickPopover =
    isClick && open ? (
      <span
        ref={panelRef}
        id={tooltipId}
        role="region"
        aria-label={title || label}
        data-testid={testId ? `${testId}-panel` : undefined}
        style={{
          left: pos.left,
          top: pos.top,
          width: pos.width,
          transform: openAbove ? 'translateY(-100%)' : undefined,
        }}
        className="fixed z-[75] block rounded-xl bg-surface-bright text-on-surface border border-outline-variant p-3 text-xs leading-relaxed font-normal shadow-xl text-left"
      >
        {title && (
          <span className="block text-xs font-semibold text-on-surface mb-1">{title}</span>
        )}
        {children ?? <span className="block text-on-surface-variant">{text}</span>}
      </span>
    ) : null

  return (
    <span
      ref={anchorRef}
      className="relative inline-flex items-center align-middle"
      onPointerEnter={(e) => {
        if (!isClick && e.pointerType === 'mouse') show(true)
      }}
      onPointerLeave={(e) => {
        if (!isClick && e.pointerType === 'mouse') show(false)
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        data-testid={testId}
        aria-label={label}
        aria-expanded={open}
        aria-describedby={!isClick ? tooltipId : undefined}
        aria-controls={isClick ? tooltipId : undefined}
        onClick={() => show(!open)}
        onBlur={() => {
          if (!isClick) setOpen(false)
        }}
        className={`w-6 h-6 rounded-full inline-flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
          open && isClick
            ? 'bg-primary-container text-primary'
            : 'text-outline hover:text-primary hover:bg-surface-container-low'
        }`}
      >
        <IconComp className="w-3.5 h-3.5" aria-hidden="true" />
      </button>

      {isClick
        ? typeof document !== 'undefined' && clickPopover
          ? createPortal(clickPopover, document.body)
          : clickPopover
        : (
          <span
            id={tooltipId}
            role="tooltip"
            hidden={!open}
            style={{ left: pos.left, width: pos.width }}
            className="absolute top-full pt-1.5 z-40"
          >
            <span className="block rounded-xl bg-brand text-on-brand border border-brand-border px-3 py-2 text-xs leading-relaxed font-normal shadow-xl">
              {children ?? text}
            </span>
          </span>
        )}
    </span>
  )
}
