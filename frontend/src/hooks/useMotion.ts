import { useEffect, useLayoutEffect } from 'react'
import type { DependencyList, RefObject } from 'react'
import { ScrollTrigger, runGsapContext } from '../utils/motion'

const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect

/**
 * Staggers grid/list items cleanly on mount or filter/data changes.
 * Keeps total reveal under 450ms and leaves transform/opacity cleared.
 */
export function useStaggerGrid(
  containerRef: RefObject<HTMLElement | null>,
  itemSelector: string,
  deps: DependencyList,
) {
  useIsoLayoutEffect(() => {
    return runGsapContext(containerRef.current, (g) => {
      const container = containerRef.current
      if (!container) return
      const items = container.querySelectorAll<HTMLElement>(itemSelector)
      if (!items || items.length === 0) return

      const step = Math.min(0.04, 0.28 / Math.max(1, items.length))
      g.fromTo(
        items,
        { opacity: 0, y: 12 },
        {
          opacity: 1,
          y: 0,
          duration: 0.28,
          stagger: step,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
        },
      )
    })
  }, deps)
}

/**
 * Landing storytelling choreography:
 * - Pre-paint setup via useLayoutEffect eliminates 1-frame route-switch flicker
 * - Hero stagger entrance once on mount (`[data-anim="hero-stagger"]`)
 * - Numeric count-up (`[data-count-to]`)
 * - Smooth SVG path drawing (`[data-anim="draw-path"]`) on scroll
 * - ScrollTrigger section reveals (`[data-anim="reveal"]` and `[data-anim="reveal-stagger"]`)
 */
export function useLandingChoreography(rootRef: RefObject<HTMLElement | null>) {
  useIsoLayoutEffect(() => {
    let rafId = 0
    const revert = runGsapContext(rootRef.current, (g) => {
      const root = rootRef.current
      if (!root) return

      const heroItems = root.querySelectorAll<HTMLElement>('[data-anim="hero-stagger"]')
      if (heroItems.length > 0) {
        g.fromTo(
          heroItems,
          { opacity: 0, y: 14 },
          {
            opacity: 1,
            y: 0,
            duration: 0.48,
            stagger: 0.065,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
          },
        )
      }

      const countEls = root.querySelectorAll<HTMLElement>('[data-count-to]')
      countEls.forEach((el) => {
        const target = Number(el.dataset.countTo)
        if (!Number.isFinite(target)) return
        const proxy = { val: 0 }
        g.to(proxy, {
          val: target,
          duration: 0.75,
          delay: 0.12,
          ease: 'power2.out',
          onUpdate: () => {
            el.textContent = String(Math.round(proxy.val))
          },
          onComplete: () => {
            el.textContent = String(target)
          },
        })
      })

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
            start: 'top 88%',
            once: true,
          },
        })
      })

      const revealEls = root.querySelectorAll<HTMLElement>('[data-anim="reveal"]')
      const viewportH = window.innerHeight || 900
      revealEls.forEach((el) => {
        if (el.getBoundingClientRect().top <= viewportH * 0.96) {
          g.set(el, { opacity: 1, y: 0, clearProps: 'transform,opacity' })
          return
        }
        g.fromTo(
          el,
          { opacity: 0, y: 20 },
          {
            opacity: 1,
            y: 0,
            duration: 0.5,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
            scrollTrigger: {
              trigger: el,
              start: 'top 95%',
              once: true,
              invalidateOnRefresh: true,
            },
          },
        )
      })

      const staggerGroups = root.querySelectorAll<HTMLElement>('[data-anim="reveal-stagger"]')
      staggerGroups.forEach((group) => {
        const children = Array.from(group.children) as HTMLElement[]
        if (children.length === 0) return
        if (group.getBoundingClientRect().top <= viewportH * 0.96) {
          g.set(children, { opacity: 1, y: 0, clearProps: 'transform,opacity' })
          return
        }
        g.fromTo(
          children,
          { opacity: 0, y: 18 },
          {
            opacity: 1,
            y: 0,
            duration: 0.45,
            stagger: 0.08,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
            scrollTrigger: {
              trigger: group,
              start: 'top 95%',
              once: true,
              invalidateOnRefresh: true,
            },
          },
        )
      })

      const refreshTriggers = () => ScrollTrigger.refresh()
      window.addEventListener('load', refreshTriggers, { once: true })
      let io: IntersectionObserver | null = null
      if (typeof IntersectionObserver !== 'undefined') {
        io = new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              if (!entry.isIntersecting) continue
              const target = entry.target as HTMLElement
              target.style.opacity = '1'
              target.style.transform = 'none'
              Array.from(target.children).forEach((child) => {
                ;(child as HTMLElement).style.opacity = '1'
                ;(child as HTMLElement).style.transform = 'none'
              })
              io?.unobserve(target)
            }
          },
          { threshold: 0.02 },
        )
        revealEls.forEach((el) => io?.observe(el))
        staggerGroups.forEach((el) => io?.observe(el))
      }

      rafId = window.requestAnimationFrame(() => {
        ScrollTrigger.refresh()
      })
      return () => {
        io?.disconnect()
        window.removeEventListener('load', refreshTriggers)
      }
    })

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      revert()
    }
  }, [rootRef])
}
