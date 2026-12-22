import { ArrowRight } from 'lucide-react'
import type { ReactNode } from 'react'

export interface SlideActionButtonProps {
  children: ReactNode
  leadingIcon?: ReactNode
  trailingIcon?: ReactNode
  variant?: 'brand' | 'lime' | 'ai'
  className?: string
  disabled?: boolean
  type?: 'button' | 'submit'
  testId?: string
  ariaLabel?: string
  title?: string
  onClick?: () => void
}

/** Elevated pill CTA reusing Public Showcase `.pl-btn-slide` vertical hover transition. */
export function SlideActionButton({
  children,
  leadingIcon,
  trailingIcon,
  variant = 'brand',
  className = '',
  disabled = false,
  type = 'button',
  testId,
  ariaLabel,
  title,
  onClick,
}: SlideActionButtonProps) {
  const variantClass =
    variant === 'lime'
      ? 'pl-learn-cta-lime'
      : variant === 'ai'
        ? 'bg-ai-accent hover:bg-ai-accent-hover text-on-ai-accent rounded-full shadow-sm hover:-translate-y-0.5 active:scale-[0.985] transition-[background-color,transform] duration-150'
        : 'pl-learn-cta'

  const hoverIcon = trailingIcon ?? <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />

  return (
    <button
      type={type}
      disabled={disabled}
      data-testid={testId}
      aria-label={ariaLabel}
      title={title}
      onClick={onClick}
      className={`pl-btn-slide inline-flex items-center justify-center font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap ${variantClass} ${className}`}
    >
      <span className="pl-btn-slide-slot">
        <span className="pl-btn-slide-primary">
          {leadingIcon}
          <span>{children}</span>
          {trailingIcon}
        </span>
        <span className="pl-btn-slide-alt" aria-hidden="true">
          {hoverIcon}
        </span>
      </span>
    </button>
  )
}
