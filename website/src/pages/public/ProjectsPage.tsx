import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'

import { sec } from '../../components/content/blocks'
import { CustomSections } from '../../components/content/CustomSections'
import { Seo } from '../../components/layout/Seo'
import { ProjectCover } from '../../components/sections/home'
import { SectionHeading, SmartLink, nn } from '../../components/site/primitives'
import { Icon } from '../../components/ui/Icon'
import { Pagination } from '../../components/ui/Navigation'
import { ErrorState, Skeleton } from '../../components/ui/States'
import { useDebounced } from '../../lib/hooks'
import { gsap, motionEnabled } from '../../lib/motion'
import { useProjectCategories, useProjects } from '../../lib/queries'
import { useUiText, type UiTextKey } from '../../lib/uiText'
import { usePageContent } from './usePageContent'
import { SlotBackground } from '../../components/site/SlotImage'

/*
 * Our Work (/projects — existing URL kept; /our-work and /work redirect here).
 * Reference: OurWorkPage.tsx — centred heading, category dock with a GSAP gliding
 * pill, sticky orbital hub (desktop) / sticky selector (mobile) beside stacked
 * project cards, and the "Next step" grid band. Projects and categories come from
 * the CMS. The existing URL filters (q, type, stage, category, page) keep working.
 */

// Orbital hub geometry (reference values).
const HUB_W = 390
const HUB_H = 390
const HUB_CX = 118
const HUB_CY = 195
const HUB_R = 124
const ARC_MAX = 7 // milestones drawn on the arc; more would overlap

const polar = (r: number, deg: number) => {
  const rad = (deg * Math.PI) / 180
  return { x: HUB_CX + r * Math.cos(rad), y: HUB_CY + r * Math.sin(rad) }
}
const arcPath = (a: number, b: number) => {
  const s = polar(HUB_R, a)
  const e = polar(HUB_R, b)
  return `M ${s.x.toFixed(2)} ${s.y.toFixed(2)} A ${HUB_R} ${HUB_R} 0 ${b - a > 180 ? 1 : 0} 1 ${e.x.toFixed(2)} ${e.y.toFixed(2)}`
}

const KINDS: { value: string; label: UiTextKey }[] = [
  { value: '', label: 'work.kind_all' },
  { value: 'client', label: 'work.kind_client' },
  { value: 'internal', label: 'work.kind_internal' },
  { value: 'experimental', label: 'work.kind_experimental' },
]
const PROGRESS: { value: string; label: UiTextKey }[] = [
  { value: '', label: 'work.stage_any' },
  { value: 'completed', label: 'work.stage_completed' },
  { value: 'in_development', label: 'work.stage_in_development' },
]

export default function ProjectsPage() {
  const tr = useUiText()
  const { page, hero } = usePageContent('projects')
  const [params, setParams] = useSearchParams()
  const search = params.get('q') ?? ''
  const kind = params.get('type') ?? ''
  const progress = params.get('stage') ?? ''
  const category = params.get('category') ?? ''
  const pageNum = Number(params.get('page') ?? 1) || 1
  const debounced = useDebounced(search, 300)
  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    if (key !== 'page') next.delete('page')
    setParams(next, { replace: true, preventScrollReset: true })
  }
  const all = useProjects({})
  const projects = useProjects({ search: debounced, kind, progress, category, page: pageNum })
  const categories = useProjectCategories()
  const list = useMemo(() => projects.data?.results ?? [], [projects.data])
  const total = projects.data?.count ?? 0
  const allCount = all.data?.count ?? 0
  const refined = !!(debounced || kind || progress)
  const empty = sec(page, 'empty')
  const cta = sec(page, 'cta')
  const cats = (categories.data ?? []).filter((c) => (c.project_count ?? 0) > 0)
  const tabs = [{ id: '', label: tr('work.all_projects'), icon: 'layers', badge: allCount }, ...cats.map((c) => ({ id: c.slug, label: c.name, icon: 'folder', badge: c.project_count ?? 0 }))]

  /* ---------------- active card (hub <-> stacked cards) ---------------- */
  const [active, setActive] = useState(0)
  const activeRef = useRef(0)
  const cardRefs = useRef<(HTMLElement | null)[]>([])
  const skipSyncUntil = useRef(0)
  const listKey = list.map((p) => p.id).join(',')
  // Reset to the first card whenever the filtered list changes (state reset during render).
  const [seenKey, setSeenKey] = useState(listKey)
  if (seenKey !== listKey) {
    setSeenKey(listKey)
    setActive(0)
  }
  const safeActive = Math.min(active, Math.max(0, list.length - 1))
  useEffect(() => {
    activeRef.current = safeActive
  }, [safeActive])

  const scrollToCard = useCallback(
    (idx: number) => {
      if (!list.length) return
      const i = Math.max(0, Math.min(list.length - 1, idx))
      setActive(i)
      skipSyncUntil.current = Date.now() + 1100
      const el = cardRefs.current[i]
      if (!el) return
      const offset = window.innerWidth >= 1024 ? 108 : window.innerWidth >= 640 ? 176 : 188
      gsap.killTweensOf(window)
      window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + window.scrollY - offset), behavior: motionEnabled() ? 'smooth' : 'auto' })
    },
    [list.length],
  )
  const step = (dir: -1 | 1) => list.length > 1 && scrollToCard((activeRef.current + dir + list.length) % list.length)

  // Highlight the card nearest 42% of the viewport while scrolling.
  useEffect(() => {
    if (list.length <= 1) return
    let raf = 0
    const sync = () => {
      raf = 0
      if (Date.now() < skipSyncUntil.current) return
      const focusY = window.innerHeight * 0.42
      let best = activeRef.current
      let bestDist = Infinity
      cardRefs.current.slice(0, list.length).forEach((el, idx) => {
        if (!el) return
        const r = el.getBoundingClientRect()
        const d = Math.abs(r.top + r.height * 0.45 - focusY)
        if (d < bestDist) {
          bestDist = d
          best = idx
        }
      })
      if (best !== activeRef.current) setActive(best)
    }
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(sync)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (raf) window.cancelAnimationFrame(raf)
    }
  }, [list.length])

  /* ---------------- orbital arc ---------------- */
  const nodes = useMemo(() => {
    const shown = list.slice(0, ARC_MAX)
    const n = shown.length
    const span = n <= 1 ? 0 : n === 2 ? 58 : Math.min(104 + (n - 4) * 14, 150)
    const stepDeg = n <= 1 ? 0 : span / (n - 1)
    return shown.map((p, idx) => {
      const deg = n <= 1 ? 0 : -span / 2 + idx * stepDeg
      return { p, idx, deg, pos: polar(HUB_R, deg), tail: polar(HUB_R + 20, deg) }
    })
  }, [list])
  const arcStart = nodes.length > 1 ? nodes[0].deg - 14 : -26
  const arcEnd = nodes.length > 1 ? nodes[nodes.length - 1].deg + 14 : 26
  const orbital = arcPath(arcStart, arcEnd)
  const arcLen = HUB_R * (((arcEnd - arcStart) * Math.PI) / 180)
  const activeDeg = nodes[Math.min(safeActive, nodes.length - 1)]?.deg ?? 0
  const arcFraction = nodes.length ? Math.max(0.04, Math.min(1, (activeDeg - arcStart) / Math.max(1, arcEnd - arcStart))) : 0

  /* ---------------- GSAP ---------------- */
  const pageRef = useRef<HTMLDivElement>(null)
  const hubRef = useRef<HTMLDivElement>(null)
  const arcRef = useRef<SVGPathElement>(null)
  const dockRef = useRef<HTMLDivElement>(null)
  const pillRef = useRef<HTMLDivElement>(null)
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const pillReady = useRef(false)
  const heroDone = useRef(false)

  // Gliding pill behind the active category (0.45 s, power3.out; instant on first paint / resize).
  const tabsKey = tabs.map((t) => t.id).join(',')
  useLayoutEffect(() => {
    const place = (immediate: boolean) => {
      const pill = pillRef.current
      const b = tabRefs.current[category] ?? tabRefs.current['']
      if (!pill || !b) return
      const props = { x: b.offsetLeft, y: b.offsetTop, width: b.offsetWidth, height: b.offsetHeight }
      if (immediate || !motionEnabled()) gsap.set(pill, props)
      else gsap.to(pill, { ...props, duration: 0.45, ease: 'power3.out' })
    }
    const first = !pillReady.current
    pillReady.current = true
    const raf = window.requestAnimationFrame(() => place(first))
    const onResize = () => place(true)
    window.addEventListener('resize', onResize)
    const ro = typeof ResizeObserver !== 'undefined' && dockRef.current ? new ResizeObserver(() => place(true)) : null
    if (ro && dockRef.current) ro.observe(dockRef.current)
    return () => {
      window.cancelAnimationFrame(raf)
      window.removeEventListener('resize', onResize)
      ro?.disconnect()
    }
  }, [category, tabsKey])

  // Hub entrance once projects are on screen: hub scale, arc draw, milestone pop.
  useLayoutEffect(() => {
    if (heroDone.current || !list.length || !hubRef.current || !motionEnabled()) return
    heroDone.current = true
    const ctx = gsap.context(() => {
      gsap.fromTo(hubRef.current, { opacity: 0, scale: 0.92 }, { opacity: 1, scale: 1, duration: 0.65, ease: 'power3.out', clearProps: 'transform,opacity' })
      if (arcRef.current) {
        const len = arcRef.current.getTotalLength()
        gsap.fromTo(arcRef.current, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, duration: 0.85, ease: 'power2.out' })
      }
      gsap.fromTo('[data-orbital-dot]', { opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1, duration: 0.45, stagger: 0.08, delay: 0.12, ease: 'back.out(1.6)', transformOrigin: 'center center', clearProps: 'transform,opacity' })
    }, pageRef)
    return () => ctx.revert()
  }, [list.length])

  // Cards re-enter whenever the filtered list changes (0.45 s, stagger 0.08).
  useLayoutEffect(() => {
    const cards = cardRefs.current.slice(0, list.length).filter((el): el is HTMLElement => !!el)
    if (!cards.length || !motionEnabled()) return
    const tween = gsap.fromTo(cards, { opacity: 0, y: 18, scale: 0.985 }, { opacity: 1, y: 0, scale: 1, duration: 0.45, stagger: 0.08, ease: 'power3.out', clearProps: 'transform,opacity' })
    return () => {
      tween.kill()
    }
  }, [listKey, list.length])

  // Arrow keys step through projects (reference behaviour), unless typing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.closest('[role="tablist"],[role="group"]'))) return
      if (e.key === 'ArrowRight') step(1)
      else if (e.key === 'ArrowLeft') step(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const stepBtn = 'w-6 h-6 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#0088CC] text-[#475569] hover:text-[#007DBC] flex items-center justify-center transition-colors'

  return (
    <div ref={pageRef} className="w-full pt-24 sm:pt-28 lg:pt-40 bg-[#F8FAFC] relative overflow-x-clip">
      <SlotBackground slot="projects.hero.background" variant="top" />
      <Seo title={hero.seo_title || hero.title} description={hero.seo_description || hero.hero_subtitle} />
      <div aria-hidden="true" className="absolute top-28 left-1/2 -translate-x-1/2 w-full max-w-[900px] h-[420px] sm:h-[500px] pointer-events-none opacity-30" style={{ background: 'radial-gradient(ellipse, rgba(0, 196, 255, 0.16) 0%, rgba(155, 227, 223, 0.12) 45%, transparent 72%)' }} />

      <div className="relative w-full max-w-[1180px] mx-auto px-4 sm:px-6 lg:px-8">
        <SectionHeading as="h1" id="work-hero-heading" heroGroup="work" className="max-w-3xl !mb-5 sm:!mb-8" eyebrow={hero.hero_eyebrow || 'Our Work'} icon="briefcase" title={hero.hero_title} highlight={hero.hero_highlight} description={hero.hero_subtitle} />

        {/* Category dock with gliding indicator */}
        {tabs.length > 1 && (
          <div data-hero="work" className="flex justify-center mb-5 sm:mb-9">
            <div ref={dockRef} role="group" aria-label={tr('work.filter_category')} className="relative inline-flex max-w-full flex-wrap items-center justify-center gap-1 p-1 sm:p-1.5 rounded-2xl sm:rounded-full bg-white/95 backdrop-blur-md border border-[#E2E8F0] shadow-[0_12px_32px_rgba(15,23,42,0.05)]">
              <div ref={pillRef} aria-hidden="true" className="absolute top-0 left-0 rounded-xl sm:rounded-full tq-gradient-bg shadow-[0_6px_18px_rgba(0,196,255,0.32)] pointer-events-none" />
              {tabs.map((t) => {
                const on = category === t.id
                return (
                  <button
                    key={t.id || 'all'}
                    ref={(el) => {
                      tabRefs.current[t.id] = el
                    }}
                    type="button"
                    aria-pressed={on}
                    onClick={() => update('category', t.id)}
                    className={`relative z-10 inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-5 md:px-6 py-1.5 sm:py-2.5 rounded-xl sm:rounded-full text-[11px] sm:text-[13px] font-semibold transition-colors duration-300 ${on ? 'text-white' : 'text-[#64748B] hover:text-[#0B132B]'}`}
                  >
                    <Icon name={t.icon} size={14} strokeWidth={2} className={`w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 transition-colors duration-300 ${on ? 'text-white' : 'text-[#007DBC]'}`} />
                    <span>{t.label}</span>
                    <span className={`text-[10px] sm:text-[10.5px] font-bold tabular-nums px-1.5 py-0.5 rounded-full transition-colors duration-300 ${on ? 'bg-white/25 text-white' : 'bg-[#F1F5F9] text-[#64748B]'}`}>{t.badge}</span>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {/* Existing refine filters (search, type, stage) kept as a quiet secondary row. */}
        <div data-hero="work" className="-mt-1 sm:-mt-4 mb-6 sm:mb-9 flex flex-wrap items-center justify-center gap-x-4 gap-y-2.5">
          <label className="relative w-full sm:w-56">
            <span className="sr-only">{tr('work.search_label')}</span>
            <Icon name="search" size={13} strokeWidth={2} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B]" />
            <input
              type="search"
              value={search}
              onChange={(e) => update('q', e.target.value)}
              placeholder={tr('work.search_placeholder')}
              className="w-full rounded-full border border-[#7C8BA0] bg-white pl-8 pr-3 py-1.5 text-[12px] text-[#0B132B] placeholder:text-[#64748B] focus:outline-none focus:border-[#007DBC] focus:ring-2 focus:ring-[#00C4FF]/20"
            />
          </label>
          {[
            { label: tr('work.filter_type'), key: 'type', value: kind, options: KINDS },
            { label: tr('work.filter_stage'), key: 'stage', value: progress, options: PROGRESS },
          ].map((g) => (
            <div key={g.key} role="group" aria-label={g.label} className="flex flex-wrap items-center gap-1">
              {g.options.map((o) => {
                const on = g.value === o.value
                return (
                  <button
                    key={o.value || 'any'}
                    type="button"
                    aria-pressed={on}
                    onClick={() => update(g.key, o.value)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${on ? 'bg-[#0B132B] text-white' : 'text-[#475569] hover:bg-white hover:text-[#007DBC]'}`}
                  >
                    {tr(o.label)}
                  </button>
                )
              })}
            </div>
          ))}
        </div>

        {refined && (
          <p className="-mt-2 mb-6 flex flex-wrap items-center justify-center gap-2 text-[12px] text-[#475569]" aria-live="polite">
            <span>
              {debounced
                ? tr(total === 1 ? 'work.match_query_one' : 'work.match_query_other', { count: total, query: debounced })
                : tr(total === 1 ? 'work.match_one' : 'work.match_other', { count: total })}
            </span>
            <button type="button" onClick={() => setParams(category ? { category } : {}, { replace: true })} className="rounded-full border border-[#CBD5E1] bg-white px-3 py-1 font-semibold text-[#0B132B] hover:border-[#0088CC] hover:text-[#007DBC]">
              {tr('common.clear_filters')}
            </button>
          </p>
        )}

        {projects.isLoading ? (
          <div className="lg:grid lg:grid-cols-12 lg:gap-8 xl:gap-14 mb-14 sm:mb-20" role="status" aria-label="Loading projects">
            <Skeleton className="hidden lg:block lg:col-span-5 h-[345px] rounded-full" />
            <div className="lg:col-span-7 space-y-6">
              <Skeleton className="h-[380px] rounded-[26px]" />
              <Skeleton className="h-[380px] rounded-[26px]" />
            </div>
          </div>
        ) : projects.isError ? (
          <div className="mb-14 sm:mb-20">
            <ErrorState onRetry={() => projects.refetch()} />
          </div>
        ) : list.length === 0 ? (
          <div className="mb-14 sm:mb-20 relative rounded-[20px] sm:rounded-[30px] bg-white border border-[#E2E8F0] shadow-[0_20px_50px_rgba(15,23,42,0.06)] p-6 sm:p-12 text-center overflow-hidden max-w-3xl mx-auto">
            <span className="w-12 h-12 rounded-2xl bg-[#E0F7FF] text-[#007DBC] flex items-center justify-center mx-auto mb-4" aria-hidden="true">
              <Icon name="folder" size={24} strokeWidth={2} />
            </span>
            <h2 className="text-lg sm:text-2xl font-bold text-[#0B132B] tracking-tight">{category || refined ? tr('work.no_selection') : (empty?.title ?? tr('work.empty_title'))}</h2>
            <p className="mt-2.5 text-xs sm:text-sm text-[#64748B] max-w-md mx-auto leading-relaxed">{category || refined ? tr('work.no_selection_hint') : empty?.body}</p>
            {(category || refined) && (
              <button type="button" onClick={() => setParams({}, { replace: true })} className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#0B132B] hover:bg-[#007DBC] text-white text-xs font-bold transition-colors">
                <span>View All Projects ({allCount})</span>
                <Icon name="arrowRight" size={14} strokeWidth={2} />
              </button>
            )}
          </div>
        ) : (
          <div id="work" className="block lg:grid lg:grid-cols-12 lg:gap-8 xl:gap-14 lg:items-start mb-14 sm:mb-20 scroll-mt-24">
            {/* Sticky orbital hub (desktop) / sticky selector (mobile) */}
            <div className="sticky top-[70px] sm:top-[84px] lg:top-24 lg:col-span-5 lg:self-start z-30 flex flex-col items-center w-full mb-5 sm:mb-6 lg:mb-0">
              <div className="hidden lg:block relative mx-auto w-full max-w-[345px] xl:max-w-[390px] h-[345px] xl:h-[390px] overflow-visible">
                <div className="relative origin-top-left scale-[0.86] xl:scale-100" style={{ width: HUB_W, height: HUB_H }}>
                  <svg viewBox={`0 0 ${HUB_W} ${HUB_H}`} className="absolute inset-0 w-full h-full overflow-visible pointer-events-none" aria-hidden="true">
                    <defs>
                      <linearGradient id="work-arc-grad" x1="0%" y1="0%" x2="0%" y2="100%">
                        <stop offset="0%" stopColor="#00D4FF" />
                        <stop offset="55%" stopColor="#0088CC" />
                        <stop offset="100%" stopColor="#0B132B" />
                      </linearGradient>
                    </defs>
                    <path ref={arcRef} d={orbital} fill="none" stroke="#E2E8F0" strokeWidth="3" strokeLinecap="round" />
                    <path d={orbital} fill="none" stroke="url(#work-arc-grad)" strokeWidth="3.5" strokeLinecap="round" strokeDasharray={arcLen} strokeDashoffset={arcLen * (1 - arcFraction)} style={{ transition: 'stroke-dashoffset 0.55s cubic-bezier(0.22, 1, 0.36, 1)' }} />
                    <circle cx={polar(HUB_R, arcStart).x} cy={polar(HUB_R, arcStart).y} r="3.5" fill="#00D4FF" />
                    <circle cx={polar(HUB_R, arcEnd).x} cy={polar(HUB_R, arcEnd).y} r="3.5" fill="#94A3B8" />
                    {nodes.map((n) => {
                      const on = n.idx === safeActive
                      return (
                        <g key={n.p.id} data-orbital-dot>
                          <line x1={n.pos.x} y1={n.pos.y} x2={n.tail.x} y2={n.tail.y} stroke={on ? '#00C4FF' : '#CBD5E1'} strokeWidth={on ? 2 : 1.25} strokeDasharray={on ? undefined : '3 3'} style={{ transition: 'stroke 0.35s ease' }} />
                          {on && (
                            <>
                              <circle cx={n.pos.x} cy={n.pos.y} r="14" fill="#00C4FF" fillOpacity="0.16" />
                              <circle cx={n.pos.x} cy={n.pos.y} r="10" fill="none" stroke="#00C4FF" strokeWidth="1.5" className="motion-safe:animate-ping" style={{ transformOrigin: `${n.pos.x}px ${n.pos.y}px` }} />
                            </>
                          )}
                          <circle cx={n.pos.x} cy={n.pos.y} r={on ? 7 : 5.5} fill="#FFFFFF" stroke={on ? '#00C4FF' : '#0088CC'} strokeWidth={on ? 3.5 : 2.5} style={{ transition: 'all 0.3s ease' }} />
                        </g>
                      )
                    })}
                  </svg>
                  <div ref={hubRef} className="absolute rounded-full bg-white border border-[#E2E8F0] shadow-[0_20px_50px_rgba(15,23,42,0.06)] flex flex-col items-center justify-center text-center px-4 py-3 z-10 overflow-hidden" style={{ width: 200, height: 200, left: HUB_CX - 100, top: HUB_CY - 100 }}>
                    <div className="absolute inset-2 rounded-full pointer-events-none" style={{ background: 'radial-gradient(circle at 30% 25%, rgba(0, 212, 255, 0.10) 0%, transparent 65%)' }} aria-hidden="true" />
                    <span className="relative z-10 px-2.5 py-0.5 rounded-full bg-[#E0F7FF] text-[#007DBC] text-[9px] font-bold uppercase tracking-wider mb-1 whitespace-nowrap">{cats.find((c) => c.slug === category)?.name || tr('work.portfolio')}</span>
                    <h2 className="relative z-10 text-[15px] font-bold text-[#0B132B] tracking-tight leading-snug">{tabs.find((t) => t.id === category)?.label || tr('work.all_projects')}</h2>
                    <p className="relative z-10 text-[10.5px] text-[#64748B] mt-0.5 leading-snug max-w-[150px]">{tr('work.timeline_hint')}</p>
                    <div className="relative z-10 mt-1.5 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#F8FAFC] border border-[#E2E8F0] text-[9.5px] font-bold text-[#007DBC] whitespace-nowrap">
                      {tr(total === 1 ? 'work.count_one' : 'work.count_other', { count: total })}
                    </div>
                    {list.length > 1 && (
                      <div className="relative z-10 mt-2 flex items-center gap-2">
                        <button type="button" onClick={() => step(-1)} className={stepBtn} aria-label={tr('work.previous')}>
                          <Icon name="chevronLeft" size={12} strokeWidth={2} />
                        </button>
                        <span className="text-[10.5px] font-bold tabular-nums text-[#0B132B] px-1" aria-live="polite">
                          {nn(safeActive + 1)} / {nn(list.length)}
                        </span>
                        <button type="button" onClick={() => step(1)} className={stepBtn} aria-label={tr('work.next')}>
                          <Icon name="chevronRight" size={12} strokeWidth={2} />
                        </button>
                      </div>
                    )}
                  </div>
                  {nodes.map((n) => {
                    const on = n.idx === safeActive
                    return (
                      <button
                        key={`label-${n.p.id}`}
                        type="button"
                        onClick={() => scrollToCard(n.idx)}
                        aria-current={on ? 'true' : undefined}
                        style={{ left: n.tail.x + 8, top: n.tail.y, transform: 'translateY(-50%)' }}
                        className={`group/pill absolute z-20 inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border transition-all duration-300 whitespace-nowrap ${on ? 'bg-white border-[#00C4FF] shadow-[0_8px_22px_rgba(0,196,255,0.22)] text-[#0B132B] scale-105' : 'bg-white/95 border-[#E2E8F0] text-[#64748B] hover:text-[#007DBC] hover:border-[#00C4FF]/50 hover:bg-white'}`}
                      >
                        <span className="text-[10px] font-bold tabular-nums text-[#007DBC] bg-[#E0F7FF] px-1.5 py-0.5 rounded-md">{nn(n.idx + 1)}</span>
                        <span className="text-xs font-semibold text-[#0B132B] group-hover/pill:text-[#007DBC] transition-colors max-w-[140px] xl:max-w-[175px] truncate">{n.p.short_title || n.p.title}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Mobile / tablet sticky selector */}
              <div className="lg:hidden w-full rounded-2xl bg-white/95 backdrop-blur-md border border-[#E2E8F0] shadow-[0_10px_24px_rgba(15,23,42,0.07)] px-3 py-2 sm:px-3.5 sm:py-2.5">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="w-2 h-2 rounded-full bg-[#00C4FF] shrink-0" aria-hidden="true" />
                    <span className="text-[11.5px] sm:text-xs font-bold text-[#0B132B] truncate">{tabs.find((t) => t.id === category)?.label || tr('work.all_projects')}</span>
                  </span>
                  <span className="flex items-center gap-1 shrink-0">
                    {list.length > 1 && (
                      <button type="button" onClick={() => step(-1)} className={stepBtn} aria-label={tr('work.previous')}>
                        <Icon name="chevronLeft" size={12} strokeWidth={2} />
                      </button>
                    )}
                    <span className="text-[11px] font-bold tabular-nums text-[#007DBC] px-1">
                      {nn(safeActive + 1)} / {nn(list.length)}
                    </span>
                    {list.length > 1 && (
                      <button type="button" onClick={() => step(1)} className={stepBtn} aria-label={tr('work.next')}>
                        <Icon name="chevronRight" size={12} strokeWidth={2} />
                      </button>
                    )}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 sm:gap-2 max-h-40 overflow-y-auto">
                  {list.map((p, idx) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => scrollToCard(idx)}
                      aria-current={idx === safeActive ? 'true' : undefined}
                      className={`px-2.5 py-1.5 rounded-lg border text-left transition-all duration-200 flex items-center gap-1.5 min-w-0 ${idx === safeActive ? 'bg-[#F0F9FF] border-[#00C4FF] text-[#0B132B]' : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569] hover:border-[#00C4FF]/40'}`}
                    >
                      <span className="text-[10px] sm:text-[10.5px] font-bold tabular-nums text-[#007DBC] shrink-0">{nn(idx + 1)}</span>
                      <span className="text-[11px] font-semibold truncate">{p.short_title || p.title}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Stacked project cards */}
            <div className="lg:col-span-7 min-w-0">
              <ol className="space-y-5 sm:space-y-8 lg:space-y-9" aria-label="Projects">
                {list.map((p, idx) => {
                  const on = idx === safeActive
                  const label = p.category?.name || p.kind_label
                  return (
                    <li
                      key={p.id}
                      ref={(el) => {
                        cardRefs.current[idx] = el
                      }}
                      className="scroll-mt-[192px] sm:scroll-mt-[178px] lg:scroll-mt-28"
                    >
                      <Link
                        to={`/projects/${p.slug}`}
                        className={`group relative block rounded-[20px] sm:rounded-[26px] bg-white border transition-all duration-500 overflow-hidden hover:-translate-y-1 ${on ? 'border-[#00C4FF]/85 shadow-[0_18px_45px_rgba(0,196,255,0.16)]' : 'border-[#E2E8F0] shadow-[0_8px_26px_rgba(15,23,42,0.04)] hover:shadow-[0_16px_40px_rgba(0,196,255,0.12)] hover:border-[#00C4FF]/50'}`}
                      >
                        <span aria-hidden="true" className={`absolute top-0 left-6 right-6 sm:left-10 sm:right-10 h-[2px] bg-gradient-to-r from-transparent via-[#00C4FF]/85 to-transparent pointer-events-none z-20 transition-opacity duration-500 ${on ? 'opacity-100' : 'opacity-0 group-hover:opacity-70'}`} />
                        <span className="relative block p-2 sm:p-3 pb-0">
                          <span className="relative w-full h-[165px] sm:h-[215px] xl:h-[245px] rounded-[14px] sm:rounded-[20px] overflow-hidden border border-[#E2E8F0]/80 bg-gradient-to-br from-[#F8FAFC] via-[#F0F9FF] to-[#E0F7FF]/50 p-1.5 sm:p-2.5 flex items-center justify-center">
                            <span aria-hidden="true" className="absolute inset-0 pointer-events-none opacity-30 mix-blend-overlay" style={{ backgroundImage: 'radial-gradient(circle, #0088CC 0.75px, transparent 0.75px)', backgroundSize: '12px 12px' }} />
                            <span aria-hidden="true" className="absolute top-2 right-2 w-2.5 h-2.5 border-t-2 border-r-2 border-[#00C4FF]/50 rounded-tr-[3px] pointer-events-none z-20" />
                            <span aria-hidden="true" className="absolute bottom-2 right-2 w-2.5 h-2.5 border-b-2 border-r-2 border-[#00C4FF]/50 rounded-br-[3px] pointer-events-none z-20" />
                            <span className="relative z-10 block w-full h-full rounded-[10px] sm:rounded-[12px] overflow-hidden">
                              <span className="block w-full h-full group-hover:scale-[1.025] transition-transform duration-700 ease-out">
                                <ProjectCover project={p} />
                              </span>
                            </span>
                            <span aria-hidden="true" className="absolute top-2 left-2 sm:top-2.5 sm:left-2.5 z-20 pointer-events-none max-w-[calc(100%-1rem)]">
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/95 backdrop-blur-md border border-[#E2E8F0] text-[9px] sm:text-[10px] font-bold text-[#0B132B] uppercase tracking-wider max-w-full">
                                <span className="relative flex h-1.5 w-1.5 shrink-0">
                                  <span className="motion-safe:animate-ping absolute inline-flex h-full w-full rounded-full bg-[#00C4FF] opacity-75" />
                                  <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-[#00C4FF]" />
                                </span>
                                <span className="text-[#007DBC] tabular-nums shrink-0">
                                  {nn(idx + 1)} / {nn(list.length)}
                                </span>
                                <span className="text-[#CBD5E1] shrink-0">·</span>
                                <span className="truncate" style={{ color: p.accent_color || undefined }}>
                                  <span className={p.accent_color ? '' : 'text-[#007DBC]'}>{label}</span>
                                </span>
                              </span>
                            </span>
                          </span>
                        </span>
                        <span className="relative z-10 block px-3.5 sm:px-5 pt-3 sm:pt-3.5 pb-3.5 sm:pb-4">
                          <span className="block mb-1 text-[10px] sm:text-[10.5px] font-bold uppercase tracking-[0.1em]" style={{ color: p.accent_color || undefined }}>
                            <span className={p.accent_color ? '' : 'text-[#007DBC]'}>{label}</span>
                            {p.progress_label && <span className="ml-2 text-[#64748B] normal-case tracking-normal font-semibold">· {p.progress_label}</span>}
                          </span>
                          <span className="block text-[15px] sm:text-lg lg:text-xl font-bold text-[#0B132B] tracking-tight leading-snug group-hover:text-[#0088CC] transition-colors">{p.title}</span>
                          {p.summary && <span className="mt-1 block text-xs sm:text-[13px] text-[#64748B] leading-relaxed line-clamp-2">{p.summary}</span>}
                          {p.technologies.length > 0 && (
                            <span className="flex flex-wrap items-center gap-1.5 mt-2.5 sm:mt-3">
                              {p.technologies.slice(0, 5).map((t) => (
                                <span key={t} className="px-2 sm:px-2.5 py-0.5 rounded-full bg-[#F0F9FF] text-[#007DBC] border border-[#00C4FF]/25 text-[10px] sm:text-[10.5px] font-semibold">
                                  {t}
                                </span>
                              ))}
                            </span>
                          )}
                          <span className="pt-3 mt-3 sm:mt-3.5 border-t border-[#E2E8F0]/80 flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-bold tabular-nums text-[#64748B]">
                              {nn(idx + 1)} / {nn(list.length)}
                              {p.year ? ` · ${p.year}` : ''}
                            </span>
                            <span className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-1.5 rounded-full bg-[#0B132B] group-hover:bg-[#0088CC] text-white text-[11.5px] sm:text-xs font-bold transition-all duration-300">
                              {tr('common.view_project')}
                              <Icon name="arrowRight" size={14} strokeWidth={2} className="transition-transform group-hover:translate-x-0.5" />
                            </span>
                          </span>
                        </span>
                      </Link>
                    </li>
                  )
                })}
              </ol>
              {total > 24 && (
                <div className="mt-10">
                  <Pagination page={pageNum} count={total} pageSize={24} onChange={(n) => update('page', String(n))} />
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Next step: light architectural grid band */}
      <CustomSections page={page} />
      <section aria-labelledby="work-cta-heading" className="relative bg-gradient-to-br from-white via-[#F4FAFF] to-[#E6F7FF]/80 border-t border-[#E2E8F0] overflow-hidden">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 tq-line-grid" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(ellipse 46% 68% at 14% 58%, rgba(0, 212, 255, 0.14), rgba(155, 227, 223, 0.12) 42%, transparent 72%)' }} />
        <div className="relative z-10 w-full max-w-[1180px] mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-16">
          <div data-motion="fade-up" className="flex flex-col md:flex-row md:items-end justify-between gap-6 sm:gap-7 md:gap-10">
            <div>
              <span className="inline-block px-3 py-1 rounded-full bg-[#0088CC]/10 text-[#007DBC] text-[10.5px] sm:text-[11px] font-bold uppercase tracking-[0.2em] mb-3 sm:mb-4">{cta?.eyebrow || 'Next step'}</span>
              <h2 id="work-cta-heading" className="text-3xl sm:text-5xl lg:text-[54px] font-semibold tracking-[-0.025em] text-[#0B132B] leading-[1.08] max-w-xl">
                {cta?.title || tr('default.projects_cta_title')}{' '}
                {cta?.highlight && <span className="italic font-bold tq-gradient-text pr-1">{cta.highlight}</span>}
              </h2>
              {cta?.body && <p className="mt-3.5 sm:mt-5 text-xs sm:text-[15.5px] text-[#64748B] max-w-sm leading-relaxed">{cta.body}</p>}
            </div>
            <div className="w-full sm:w-auto shrink-0 self-start md:self-auto flex flex-col sm:flex-row gap-3">
              <SmartLink
                to={cta?.cta_url || '/contact'}
                className="w-full sm:w-auto justify-between sm:justify-start inline-flex items-center gap-4 pl-6 pr-2 py-2 rounded-full bg-white border border-[#E2E8F0] text-[#0B132B] text-sm font-semibold shadow-[0_12px_30px_rgba(0,136,204,0.10)] hover:border-[#00C4FF] hover:shadow-[0_16px_38px_rgba(0,196,255,0.22)] hover:scale-[1.02] active:scale-95 transition-all duration-300 group"
              >
                <span>{cta?.cta_label || tr('common.default_cta_label')}</span>
                <span className="w-10 h-10 rounded-full tq-gradient-bg text-white flex items-center justify-center shadow-[0_6px_18px_rgba(0,196,255,0.35)] shrink-0" aria-hidden="true">
                  <Icon name="arrowUpRight" size={16} strokeWidth={2} className="transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </span>
              </SmartLink>
              {cta?.secondary_label && (
                <SmartLink to={cta.secondary_url || '/what-we-build'} className="inline-flex items-center justify-center rounded-full border border-[#E2E8F0] bg-white/80 px-6 py-3 text-sm font-semibold text-[#0B132B] hover:border-[#0088CC]/40 hover:text-[#007DBC] transition-all">
                  {cta.secondary_label}
                </SmartLink>
              )}
            </div>
          </div>
          {cta?.note && <p className="relative mt-5 text-[11.5px] text-[#64748B]">{cta.note}</p>}
        </div>
      </section>
    </div>
  )
}
