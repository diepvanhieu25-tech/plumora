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
 * Landing choreography:
 * - Hero stagger entrance once on mount (`[data-anim="hero-stagger"]`)
 * - Subtle parallax ONLY on decorative/visual frames (`[data-anim="parallax"]`), never on body copy
 * - ScrollTrigger section reveals (`[data-anim="reveal"]`)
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
          duration: 0.45,
          stagger: 0.06,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
        })
      }

      const parallaxEls = root.querySelectorAll<HTMLElement>('[data-anim="parallax"]')
      parallaxEls.forEach((el) => {
        const trigger = el.closest('section') ?? el
        g.to(el, {
          yPercent: -8,
          ease: 'none',
          scrollTrigger: {
            trigger,
            start: 'top bottom',
            end: 'bottom top',
            scrub: 0.5,
          },
        })
      })

      const revealEls = root.querySelectorAll<HTMLElement>('[data-anim="reveal"]')
      revealEls.forEach((el) => {
        g.from(el, {
          opacity: 0,
          y: 16,
          duration: 0.42,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: el,
            start: 'top 88%',
            toggleActions: 'play none none none',
          },
        })
      })
    })
  }, [rootRef])
}
