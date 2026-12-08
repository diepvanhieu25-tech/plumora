import { useEffect } from 'react'
import type { DependencyList, RefObject } from 'react'
import { runGsapContext } from '../utils/motion'

/**
 * Staggers grid/list items cleanly on mount or filter/data changes.
 * Keeps total reveal under 450ms and leaves transform/opacity cleared.
 */
export function useStaggerGrid(
  containerRef: RefObject<HTMLElement | null>,
  itemSelector: string,
  deps: DependencyList,
) {
  useEffect(() => {
    return runGsapContext(containerRef.current, (g) => {
      const container = containerRef.current
      if (!container) return
      const items = container.querySelectorAll<HTMLElement>(itemSelector)
      if (!items || items.length === 0) return

      const step = Math.min(0.04, 0.28 / Math.max(1, items.length))
      g.from(items, {
        opacity: 0,
        y: 10,
        duration: 0.26,
        stagger: step,
        ease: 'power2.out',
        clearProps: 'transform,opacity',
      })
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
}

/**
 * Landing storytelling choreography:
 * - Hero stagger entrance once on mount (`[data-anim="hero-stagger"]`)
 * - Smooth SVG path drawing (`[data-anim="draw-path"]`) on scroll
 * - ScrollTrigger section reveals (`[data-anim="reveal"]`), no text parallax
 */
export function useLandingChoreography(rootRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    return runGsapContext(rootRef.current, (g) => {
      const root = rootRef.current
      if (!root) return

      const heroItems = root.querySelectorAll<HTMLElement>('[data-anim="hero-stagger"]')
      if (heroItems.length > 0) {
        g.from(heroItems, {
          opacity: 0,
          y: 14,
          duration: 0.5,
          stagger: 0.07,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
        })
      }

      const drawPaths = root.querySelectorAll<SVGGeometryElement>('[data-anim="draw-path"]')
      drawPaths.forEach((pathEl) => {
        const len =
          typeof pathEl.getTotalLength === 'function' ? pathEl.getTotalLength() : 280
        g.set(pathEl, { strokeDasharray: len, strokeDashoffset: len })
        g.to(pathEl, {
          strokeDashoffset: 0,
          duration: 0.85,
          ease: 'power2.out',
          scrollTrigger: {
            trigger: pathEl,
            start: 'top 86%',
            toggleActions: 'play none none none',
          },
        })
      })

      const revealEls = root.querySelectorAll<HTMLElement>('[data-anim="reveal"]')
      revealEls.forEach((el) => {
        g.from(el, {
          y: 12,
          duration: 0.45,
          ease: 'power2.out',
          immediateRender: false,
          clearProps: 'transform',
          scrollTrigger: {
            trigger: el,
            start: 'top 90%',
            toggleActions: 'play none none none',
          },
        })
      })
    })
  }, [rootRef])
}
