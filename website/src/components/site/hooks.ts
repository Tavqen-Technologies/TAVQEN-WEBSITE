import { useEffect, useState, type RefObject } from 'react'

import { useReducedMotion } from '../../lib/hooks'

/**
 * 0..1 progress of an element through the viewport (0 when its top reaches
 * `start` of the viewport height, 1 when its bottom passes `end`). Used for
 * scroll-scrubbed timelines. Returns 1 under reduced motion (fully drawn).
 */
export function useScrollProgress(ref: RefObject<HTMLElement | null>, start = 0.75, end = 0.45): number {
  const reduced = useReducedMotion()
  const [p, setP] = useState(reduced ? 1 : 0)
  useEffect(() => {
    if (reduced) {
      setP(1)
      return
    }
    let raf = 0
    const update = () => {
      raf = 0
      const el = ref.current
      if (!el) return
      const r = el.getBoundingClientRect()
      const vh = window.innerHeight
      const total = r.height + vh * (start - end)
      const done = vh * start - r.top
      setP(Math.min(1, Math.max(0, total > 0 ? done / total : 1)))
    }
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      if (raf) window.cancelAnimationFrame(raf)
    }
  }, [ref, reduced, start, end])
  return p
}

/**
 * One-shot scroll reveal, ported from the reference (WhyFoundersServices / WhatWeBuild):
 * IntersectionObserver threshold 0.1, rootMargin '0px 0px -8% 0px'. True immediately under
 * reduced motion and without IntersectionObserver (jsdom). `watch` re-attaches the observer
 * when CMS content that holds the ref mounts after the first render.
 */
export function useRevealOnce(
  ref: RefObject<HTMLElement | null>,
  watch?: unknown,
  options: IntersectionObserverInit = { threshold: 0.1, rootMargin: '0px 0px -8% 0px' },
): boolean {
  const reduced = useReducedMotion()
  const supported = typeof IntersectionObserver !== 'undefined'
  const [visible, setVisible] = useState(reduced || !supported)
  const { threshold, rootMargin } = options
  useEffect(() => {
    const el = ref.current
    if (!el || visible) return
    if (reduced || !supported) {
      setVisible(true)
      return
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true)
          observer.disconnect()
        }
      },
      { threshold, rootMargin },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [ref, reduced, supported, visible, threshold, rootMargin, watch])
  return visible
}

/** Auto-advance an index every `ms` while `enabled` (stops under reduced motion). */
export function useAutoAdvance(count: number, ms: number, enabled: boolean, setIndex: (fn: (i: number) => number) => void) {
  const reduced = useReducedMotion()
  useEffect(() => {
    if (!enabled || reduced || count < 2) return
    const t = window.setInterval(() => setIndex((i) => (i + 1) % count), ms)
    return () => window.clearInterval(t)
  }, [count, ms, enabled, reduced, setIndex])
}
