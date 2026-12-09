/**
 * GSAP motion layer of the public site, ported from the design reference
 * (D:\tavqen_web_design\TAVQEN-Web: src/utils/smoothScroll.ts and the per-component
 * gsap.context() timelines). Durations, eases, offsets, staggers and ScrollTrigger
 * start positions are the reference values.
 *
 * The reference renders static data, so it can query the DOM once per route. Our
 * content arrives from the CMS after the first render, so `startSiteMotion` scans the
 * DOM declaratively and keeps scanning (MutationObserver) as CMS content mounts.
 * Each element is animated once per route; React re-renders never re-trigger it.
 *
 * Markup API
 *   data-motion="<preset>"        scroll-triggered entrance (see PRESETS)
 *   data-motion-delay="0.12"      optional delay override (seconds)
 *   data-motion-trigger="<sel>"   optional trigger: closest ancestor matching <sel>, else a
 *                                 sibling subtree match (e.g. a stage the element sits beside)
 *   data-hero="<group>"           on-load staggered entrance (see HERO), all items of a
 *                                 group found in the same scan animate as one stagger
 *   data-float                    infinite gentle float (y -7px, 2.6 s, sine.inOut, yoyo)
 *
 * Reduced motion: nothing is hidden or moved; content renders in its final state.
 */
import gsap from 'gsap'
import { ScrollToPlugin } from 'gsap/ScrollToPlugin'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger, ScrollToPlugin)

export { gsap, ScrollTrigger }

const SCROLL_RESET_EVENT = 'tavqen:scroll-reset'
const EASE = 'power3.out'

/** False under prefers-reduced-motion and in jsdom (no layout, so triggers never fire). */
export function motionEnabled(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  if (/jsdom/i.test(navigator.userAgent)) return false
  return !window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/* ------------------------------------------------------------------ */
/* Scrolling (reference: smoothScroll.ts)                              */
/* ------------------------------------------------------------------ */

/** Resets scroll to the top across native scroll, ScrollTo tweens and the wheel smoother. */
export function scrollToTopInstant() {
  if (typeof window === 'undefined') return
  gsap.killTweensOf(window)
  window.dispatchEvent(new CustomEvent(SCROLL_RESET_EVENT))
  window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior })
  ScrollTrigger.update()
}

/** Smoothly scrolls to a Y offset or selector (reference: 0.85 s, power3.out). */
export function smoothScrollTo(target: number | string | Element, duration = 0.85) {
  if (!motionEnabled()) {
    if (typeof target === 'number') window.scrollTo({ top: target, behavior: 'auto' })
    else (typeof target === 'string' ? document.querySelector(target) : target)?.scrollIntoView({ behavior: 'auto' })
    return
  }
  gsap.to(window, { duration, scrollTo: { y: target, autoKill: true, offsetY: 96 }, ease: EASE })
}

/**
 * Inertial desktop wheel smoothing (reference values: lerp 0.115, wheel factor 0.95).
 * Native scroll, position: sticky, touch devices and inner scroll areas are untouched.
 */
export function initSmoothWheelScroll(): () => void {
  if (!motionEnabled()) return () => {}
  const isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0
  if (isTouchDevice) return () => {}

  let targetY = window.scrollY
  let currentY = window.scrollY
  let isAnimating = false
  let rafId = 0

  const stopAnimation = () => {
    if (rafId) {
      window.cancelAnimationFrame(rafId)
      rafId = 0
    }
    isAnimating = false
    currentY = window.scrollY
    targetY = window.scrollY
  }

  const isInsideScrollableContainer = (el: HTMLElement | null): boolean => {
    let node: HTMLElement | null = el
    while (node && node !== document.body && node !== document.documentElement) {
      const overflowY = window.getComputedStyle(node).overflowY
      if ((overflowY === 'auto' || overflowY === 'scroll') && node.scrollHeight > node.clientHeight + 2) return true
      node = node.parentElement
    }
    return false
  }

  // A modal or lightbox locks page scroll; the smoother must not scroll behind it.
  const pageScrollLocked = () =>
    document.body.style.overflow === 'hidden' || document.documentElement.style.overflow === 'hidden'

  const animate = () => {
    const diff = targetY - currentY
    if (Math.abs(diff) < 0.4) {
      currentY = targetY
      window.scrollTo({ top: currentY, left: 0, behavior: 'instant' as ScrollBehavior })
      ScrollTrigger.update()
      isAnimating = false
      rafId = 0
      return
    }
    currentY += diff * 0.115
    window.scrollTo({ top: currentY, left: 0, behavior: 'instant' as ScrollBehavior })
    ScrollTrigger.update()
    rafId = window.requestAnimationFrame(animate)
  }

  const onWheel = (e: WheelEvent) => {
    if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return
    if (pageScrollLocked() || isInsideScrollableContainer(e.target as HTMLElement | null)) return

    let delta = e.deltaY
    if (e.deltaMode === 1) delta *= 32
    else if (e.deltaMode === 2) delta *= window.innerHeight

    if (!isAnimating) {
      currentY = window.scrollY
      targetY = window.scrollY
    }
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
    targetY = Math.max(0, Math.min(maxScroll, targetY + delta * 0.95))
    e.preventDefault()
    if (!isAnimating) {
      isAnimating = true
      rafId = window.requestAnimationFrame(animate)
    }
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', 'Space', ' '].includes(e.key)) stopAnimation()
  }
  const onPointerDown = () => {
    if (isAnimating) stopAnimation()
  }
  const onNativeScroll = () => {
    if (!isAnimating) {
      currentY = window.scrollY
      targetY = window.scrollY
    }
  }
  const onScrollReset = () => {
    stopAnimation()
    currentY = 0
    targetY = 0
  }

  window.addEventListener('wheel', onWheel, { passive: false })
  window.addEventListener('keydown', onKeyDown, { passive: true })
  window.addEventListener('pointerdown', onPointerDown, { passive: true })
  window.addEventListener('scroll', onNativeScroll, { passive: true })
  window.addEventListener(SCROLL_RESET_EVENT, onScrollReset)
  return () => {
    window.removeEventListener('wheel', onWheel)
    window.removeEventListener('keydown', onKeyDown)
    window.removeEventListener('pointerdown', onPointerDown)
    window.removeEventListener('scroll', onNativeScroll)
    window.removeEventListener(SCROLL_RESET_EVENT, onScrollReset)
    if (rafId) window.cancelAnimationFrame(rafId)
  }
}

/* ------------------------------------------------------------------ */
/* Entrance presets (reference source noted per preset)                */
/* ------------------------------------------------------------------ */

type Preset = {
  /** Animate the element's children as a stagger instead of the element. */
  children?: boolean
  from: gsap.TweenVars
  to: gsap.TweenVars
  start: string
}

const isDesktop = () => window.innerWidth >= 768

const PRESETS: Record<string, Preset | (() => Preset)> = {
  // smoothScroll.ts: [data-animate="fade-up"] (section headings, footer, FAQ intro…)
  'fade-up': { from: { opacity: 0, y: 26 }, to: { duration: 0.75, ease: EASE, clearProps: 'transform' }, start: 'top 88%' },
  // smoothScroll.ts: [data-animate-stagger]
  stagger: {
    children: true,
    from: { opacity: 0, y: 24, scale: 0.98 },
    to: { duration: 0.68, stagger: 0.09, ease: EASE, clearProps: 'transform' },
    start: 'top 86%',
  },
  // CompanyPage.tsx: [data-reveal]
  reveal: { from: { opacity: 0, y: 22 }, to: { duration: 0.7, ease: EASE, clearProps: 'transform,opacity' }, start: 'top 88%' },
  // CompanyPage.tsx: [data-stagger]
  'stagger-soft': {
    children: true,
    from: { opacity: 0, y: 24 },
    to: { duration: 0.65, stagger: 0.08, ease: EASE, clearProps: 'transform,opacity' },
    start: 'top 88%',
  },
  // ProductsPage.tsx: .why-reveal / .how-reveal groups
  'stagger-rise': {
    children: true,
    from: { opacity: 0, y: 24 },
    to: { duration: 0.7, stagger: 0.1, ease: EASE, clearProps: 'transform,opacity' },
    start: 'top 86%',
  },
  // Careers.tsx: .career-perk-card in .career-perks-grid
  perks: {
    children: true,
    from: { opacity: 0, y: 22, scale: 0.97 },
    to: { duration: 0.65, stagger: 0.08, ease: EASE, clearProps: 'transform' },
    start: 'top 86%',
  },
  // WhyTavqen.tsx: .why-heading (trigger: the section)
  'why-heading': { from: { opacity: 0, y: 20 }, to: { duration: 0.7, ease: EASE, clearProps: 'transform,opacity' }, start: 'top 85%' },
  // WhyTavqen.tsx: .why-tab-item (stagger from the left)
  'tabs-left': {
    children: true,
    from: { opacity: 0, x: -16 },
    to: { duration: 0.55, stagger: 0.06, ease: EASE, clearProps: 'transform,opacity' },
    start: 'top 85%',
  },
  // WhyTavqen.tsx: .why-detail-card
  'detail-card': {
    from: { opacity: 0, y: 22, scale: 0.985 },
    to: { duration: 0.75, delay: 0.12, ease: EASE, clearProps: 'transform,opacity' },
    start: 'top 85%',
  },
  // WhyTavqen.tsx: .why-bottom-cta
  'bottom-cta': { from: { opacity: 0, y: 16 }, to: { duration: 0.6, delay: 0.25, ease: EASE, clearProps: 'transform,opacity' }, start: 'top 82%' },
  // RecentWork.tsx: .work-timeline-card (alternating sides on desktop)
  'card-left': () => ({
    from: { opacity: 0, x: isDesktop() ? -30 : 0, y: 24, scale: 0.98 },
    to: { duration: 0.75, ease: EASE, clearProps: 'transform,opacity' },
    start: 'top 86%',
  }),
  'card-right': () => ({
    from: { opacity: 0, x: isDesktop() ? 30 : 0, y: 24, scale: 0.98 },
    to: { duration: 0.75, ease: EASE, clearProps: 'transform,opacity' },
    start: 'top 86%',
  }),
  // HowTavqen.tsx: .serpentine-medallion
  medallion: {
    from: { opacity: 0, scale: 0.8 },
    to: { duration: 0.65, ease: 'back.out(1.4)', clearProps: 'transform' },
    start: 'top 82%',
  },
  // HowTavqen.tsx: .serpentine-text (x: 22 on even rows, -22 on odd rows)
  'text-from-right': { from: { opacity: 0, x: 22 }, to: { duration: 0.65, delay: 0.06, ease: EASE, clearProps: 'transform' }, start: 'top 82%' },
  'text-from-left': { from: { opacity: 0, x: -22 }, to: { duration: 0.65, delay: 0.06, ease: EASE, clearProps: 'transform' }, start: 'top 82%' },
  // HowTavqen.tsx: .how-mobile-card
  'mobile-card': { from: { opacity: 0, y: 20 }, to: { duration: 0.6, ease: EASE, clearProps: 'transform' }, start: 'top 86%' },
}

// On-load staggers (no ScrollTrigger).
const HERO: Record<string, { from: gsap.TweenVars; to: gsap.TweenVars }> = {
  // Hero.tsx: .hero-stagger
  home: { from: { opacity: 0, y: 24 }, to: { duration: 0.8, stagger: 0.12, ease: EASE, clearProps: 'transform' } },
  // CompanyPage.tsx: .co-hero-item
  page: { from: { opacity: 0, y: 24 }, to: { duration: 0.8, stagger: 0.1, ease: EASE, clearProps: 'transform,opacity' } },
  // OurWorkPage.tsx: .work-hero-reveal
  work: { from: { opacity: 0, y: 20 }, to: { duration: 0.7, stagger: 0.08, ease: EASE, clearProps: 'transform,opacity' } },
  // ProductDetailPage.tsx: .pd-animate
  detail: { from: { opacity: 0, y: 20 }, to: { duration: 0.55, stagger: 0.06, ease: EASE, clearProps: 'transform,opacity' } },
}

// data-motion-items="<key>": children stagger, triggered by the enclosing <section>.
const ITEMS: Record<string, { from: gsap.TweenVars; to: gsap.TweenVars; start: string }> = {
  // RecentWork.tsx: .work-header-item
  work: { from: { opacity: 0, y: 20 }, to: { duration: 0.7, stagger: 0.08, ease: EASE, clearProps: 'transform,opacity' }, start: 'top 82%' },
}

/**
 * Starts the declarative entrance animations inside `root` and keeps applying them to
 * content that mounts later. Returns a cleanup that reverts every tween and trigger.
 */
export function startSiteMotion(root: HTMLElement | null): () => void {
  if (!root || !motionEnabled()) return () => {}

  const done = new WeakSet<Element>()
  const itemsDone = new WeakSet<Element>()
  const ctx = gsap.context(() => {}, root)
  let refreshTimer = 0
  let scanRaf = 0

  const scan = () => {
    scanRaf = 0
    let added = false
    ctx.add(() => {
      const heroGroups = new Map<string, HTMLElement[]>()
      root.querySelectorAll<HTMLElement>('[data-hero]').forEach((el) => {
        if (done.has(el)) return
        done.add(el)
        const key = el.dataset.hero || 'page'
        heroGroups.set(key, [...(heroGroups.get(key) ?? []), el])
      })
      heroGroups.forEach((els, key) => {
        const spec = HERO[key] ?? HERO.page
        gsap.fromTo(els, spec.from, { opacity: 1, y: 0, ...spec.to })
        added = true
      })

      // CompanyPage.tsx .co-emblem: gentle floating loop.
      root.querySelectorAll<HTMLElement>('[data-float]').forEach((el) => {
        if (done.has(el)) return
        done.add(el)
        gsap.to(el, { y: -7, duration: 2.6, ease: 'sine.inOut', yoyo: true, repeat: -1 })
      })

      // Child-item staggers that run in addition to the element's own preset
      // (RecentWork.tsx: `.work-header-item` inside the fade-up SectionHeading).
      root.querySelectorAll<HTMLElement>('[data-motion-items]').forEach((el) => {
        if (itemsDone.has(el)) return
        const spec = ITEMS[el.dataset.motionItems ?? '']
        const items = Array.from(el.children) as HTMLElement[]
        if (!spec || !items.length) return
        itemsDone.add(el)
        gsap.fromTo(items, spec.from, {
          opacity: 1,
          y: 0,
          ...spec.to,
          scrollTrigger: { trigger: el.closest('section') ?? el, start: spec.start, once: true },
        })
        added = true
      })

      root.querySelectorAll<HTMLElement>('[data-motion]').forEach((el) => {
        if (done.has(el)) return
        const def = PRESETS[el.dataset.motion ?? '']
        if (!def) return
        const preset = typeof def === 'function' ? def() : def
        const targets = preset.children ? (Array.from(el.children) as HTMLElement[]) : [el]
        if (!targets.length) return // children not rendered yet: try again on the next scan
        done.add(el)
        const delay = el.dataset.motionDelay ? Number(el.dataset.motionDelay) : undefined
        const triggerSel = el.dataset.motionTrigger
        const trigger = (triggerSel && (el.closest(triggerSel) ?? el.parentElement?.querySelector(triggerSel))) || el
        const reset = { opacity: 1, x: 0, y: 0, scale: 1 }
        const finalVars: gsap.TweenVars = {}
        for (const k of Object.keys(preset.from) as (keyof typeof reset)[]) finalVars[k] = reset[k]
        gsap.fromTo(targets, preset.from, {
          ...finalVars,
          ...preset.to,
          ...(delay !== undefined ? { delay } : {}),
          scrollTrigger: { trigger, start: preset.start, once: true },
        })
        added = true
      })
    })
    if (added) {
      window.clearTimeout(refreshTimer)
      refreshTimer = window.setTimeout(() => ScrollTrigger.refresh(), 120)
    }
  }

  scan()
  const observer = new MutationObserver(() => {
    if (!scanRaf) scanRaf = window.requestAnimationFrame(scan)
  })
  observer.observe(root, { childList: true, subtree: true })

  // The reference's static pages never change height after mount; ours do (CMS data, lazy
  // images, accordions). Re-measure every trigger once the page height settles so scroll
  // starts/ends stay where the reference puts them.
  let lastHeight = root.offsetHeight
  let heightTimer = 0
  const resizeObserver =
    typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(() => {
          const h = root.offsetHeight
          if (Math.abs(h - lastHeight) < 2) return
          lastHeight = h
          window.clearTimeout(heightTimer)
          heightTimer = window.setTimeout(() => ScrollTrigger.refresh(), 150)
        })
  resizeObserver?.observe(root)

  return () => {
    observer.disconnect()
    resizeObserver?.disconnect()
    if (scanRaf) window.cancelAnimationFrame(scanRaf)
    window.clearTimeout(refreshTimer)
    window.clearTimeout(heightTimer)
    ctx.revert()
  }
}
