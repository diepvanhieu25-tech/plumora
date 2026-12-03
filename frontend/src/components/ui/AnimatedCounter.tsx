import { useEffect, useRef, useState } from 'react'
import { gsap, shouldReduceMotion } from '../../utils/motion'

interface AnimatedCounterProps {
  value: number
  decimals?: number
  prefix?: string
  suffix?: string
  duration?: number
  className?: string
}

export function AnimatedCounter({
  value,
  decimals = 0,
  prefix = '',
  suffix = '',
  duration = 0.55,
  className = '',
}: AnimatedCounterProps) {
  const safeTarget = Number.isFinite(value) ? value : 0
  const [displayValue, setDisplayValue] = useState<number>(safeTarget)
  const prevValueRef = useRef<number>(shouldReduceMotion() ? safeTarget : 0)

  useEffect(() => {
    if (shouldReduceMotion()) {
      prevValueRef.current = safeTarget
      setDisplayValue(safeTarget)
      return
    }

    const proxy = { val: prevValueRef.current }
    const tween = gsap.to(proxy, {
      val: safeTarget,
      duration,
      ease: 'power2.out',
      onUpdate: () => {
        setDisplayValue(proxy.val)
      },
      onComplete: () => {
        prevValueRef.current = safeTarget
        setDisplayValue(safeTarget)
      },
    })

    return () => {
      tween.kill()
    }
  }, [safeTarget, duration])

  const formatted =
    decimals > 0 ? displayValue.toFixed(decimals) : Math.round(displayValue).toString()

  return (
    <span className={`tabular-nums ${className}`}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  )
}
