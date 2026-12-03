import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

let scrollTriggerRegistered = false

function ensureScrollTrigger(): typeof gsap {
  if (!scrollTriggerRegistered && typeof window !== 'undefined') {
    gsap.registerPlugin(ScrollTrigger)
    scrollTriggerRegistered = true
  }
  return gsap
}

export function shouldReduceMotion(): boolean {
  if (typeof window === 'undefined') return true
  if (typeof navigator !== 'undefined' && navigator.userAgent.includes('jsdom')) {
    return true
  }
  if (typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  }
  return false
}

export function runGsapContext(
  scopeEl: HTMLElement | null,
  setup: (g: typeof gsap) => void,
): () => void {
  if (!scopeEl || shouldReduceMotion()) {
    return () => {}
  }
  const g = ensureScrollTrigger()
  const ctx = g.context(() => {
    setup(g)
  }, scopeEl)
  return () => ctx.revert()
}

export { gsap, ScrollTrigger }
