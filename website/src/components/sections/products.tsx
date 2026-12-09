/**
 * Products page sections (design C-15 orbit hero, Products "Why" editorial
 * timeline and "How we build" lifecycle strip).
 * Data: CMS page "products", published Product records and categories.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

import { useReducedMotion } from '../../lib/hooks'
import { useUiText } from '../../lib/uiText'
import type { Category, PageContent, PageSection, ProductSummary } from '../../lib/types'
import { MediaImage } from '../content/cards'
import { useAutoAdvance, useRevealOnce } from '../site/hooks'
import { SectionHeading, SmartLink, nn } from '../site/primitives'
import { SiteLogo } from '../layout/Navbar'
import { Icon } from '../ui/Icon'
import { SlotBackground, SlotImage } from '../site/SlotImage'

/** Product glyph: the CMS product logo when uploaded, else the generic product icon (reference uses lucide icons). */
function ProductGlyph({ p, className }: { p: ProductSummary; className: string }) {
  return p.logo ? (
    <MediaImage media={p.logo} className={`${className} rounded-md object-cover`} />
  ) : (
    <SlotImage slot="products.default.logo" className={`${className} rounded-md object-cover`}>
      <Icon name="product" size={20} strokeWidth={2} className={className} />
    </SlotImage>
  )
}

/**
 * Direct port of the reference TavqenProductsOrbit hero: 55 s orbit with counter-rotating
 * nodes, 3.8 s spotlight auto-advance, both paused on hover or with the play/pause control.
 */
export function ProductsOrbit({ hero, products, categories }: { hero: PageContent; products: ProductSummary[]; categories: Category[] }) {
  const reduced = useReducedMotion()
  const t = useUiText()
  const [cat, setCat] = useState<string>('')
  const [spot, setSpot] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [radius, setRadius] = useState(186)
  const advance = useCallback((fn: (i: number) => number) => setSpot(fn), [])
  useAutoAdvance(products.length, 3800, playing, advance)
  useEffect(() => {
    const onResize = () => setRadius(window.innerWidth < 640 ? 108 : window.innerWidth < 768 ? 164 : 186)
    onResize()
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  const withProducts = categories.filter((c) => (c.product_count ?? 0) > 0)
  const current = products[Math.min(spot, Math.max(0, products.length - 1))]
  const spin = reduced ? undefined : `55s linear infinite`
  const playState = playing ? 'running' : 'paused'
  return (
    <section className="relative pt-24 sm:pt-28 lg:pt-32 pb-14 sm:pb-20 bg-[#F8FAFC] overflow-x-clip" aria-labelledby="products-hero-heading">
      <SlotBackground slot="products.hero.background" />
      <div
        aria-hidden="true"
        className="absolute top-1/3 right-1/4 -translate-y-1/2 w-full max-w-[850px] h-[550px] pointer-events-none opacity-25"
        style={{ background: 'radial-gradient(ellipse, rgba(0, 196, 255, 0.2) 0%, rgba(0, 136, 204, 0.08) 50%, transparent 70%)' }}
      />
      <div className="relative w-full max-w-[1180px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          <div className="lg:col-span-5 flex flex-col justify-center min-w-0">
            <SectionHeading
              id="products-hero-heading"
              as="h1"
              align="left"
              eyebrow={hero.hero_eyebrow || t('default.products_hero_eyebrow')}
              title={hero.hero_title}
              highlight={hero.hero_highlight}
              description={hero.hero_subtitle}
              className="mb-6 sm:mb-7"
              animate={false}
            />
            <div className="flex flex-wrap items-center gap-3 mb-7 sm:mb-8">
              <SmartLink
                to="#products"
                className="inline-flex items-center gap-2 px-5 sm:px-7 py-2.5 sm:py-3 rounded-full tq-gradient-bg text-white text-xs sm:text-sm font-semibold shadow-[0_8px_25px_rgba(0,196,255,0.25)] hover:shadow-[0_12px_32px_rgba(0,196,255,0.35)] hover:scale-[1.02] active:scale-95 transition-all cursor-pointer"
              >
                <span>{hero.hero_cta_label || t('default.products_hero_cta')}</span>
                <Icon name="arrowDown" size={16} strokeWidth={2} />
              </SmartLink>
              <SmartLink
                to={hero.hero_secondary_url || '/contact'}
                className="inline-flex items-center px-5 sm:px-6 py-2.5 sm:py-3 rounded-full bg-white border border-[#E2E8F0] text-[#0B132B] text-xs sm:text-sm font-semibold hover:border-[#0088CC] hover:text-[#0088CC] shadow-[0_1px_2px_rgba(0,0,0,0.05)] hover:scale-[1.02] active:scale-95 transition-all cursor-pointer group"
              >
                <span>{hero.hero_secondary_label || t('default.products_hero_secondary')}</span>
                <Icon name="arrowRight" size={16} strokeWidth={2} className="ml-1.5 transition-transform group-hover:translate-x-0.5" />
              </SmartLink>
            </div>
            {withProducts.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 pt-4 border-t border-[#E2E8F0]" role="group" aria-label={t('products.highlight_label')}>
                {[{ slug: '', name: t('products.all_category'), product_count: products.length }, ...withProducts].map((c) => {
                  const on = cat === c.slug
                  return (
                    <button
                      key={c.slug || 'all'}
                      type="button"
                      aria-pressed={on}
                      onClick={() => {
                        setCat(c.slug)
                        if (c.slug) {
                          const first = products.findIndex((p) => p.category?.slug === c.slug)
                          if (first >= 0) setSpot(first)
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-1 sm:py-1.5 rounded-full border text-[11px] sm:text-xs font-semibold transition-all cursor-pointer ${
                        on ? 'bg-[#0B132B] border-[#0B132B] text-white shadow-[0_1px_3px_rgba(0,0,0,0.1)]' : 'bg-white border-[#E2E8F0] text-[#0B132B] hover:border-[#00C4FF]'
                      }`}
                    >
                      <span>{c.name}</span>
                      <span className={`w-4 h-4 rounded-full text-[10px] tabular-nums flex items-center justify-center font-bold ${on ? 'bg-[#00D4FF] text-[#0B132B]' : 'bg-[#E0F7FF] text-[#007DBC]'}`}>{c.product_count}</span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          <div className="lg:col-span-7 flex flex-col items-center min-w-0">
            <div
              className="relative w-[272px] h-[272px] sm:w-[400px] sm:h-[400px] md:w-[450px] md:h-[450px] flex items-center justify-center"
              onMouseEnter={() => setPlaying(false)}
              onMouseLeave={() => setPlaying(true)}
            >
              <div aria-hidden="true" className="absolute inset-4 rounded-full bg-gradient-to-tr from-[#00D4FF]/15 via-[#0088CC]/5 to-transparent pointer-events-none" />
              <div aria-hidden="true" className="absolute inset-6 sm:inset-10 md:inset-12 rounded-full border border-dashed border-[#00C4FF]/35 pointer-events-none" />
              <div aria-hidden="true" className="absolute inset-16 sm:inset-24 md:inset-28 rounded-full border border-[#E2E8F0] pointer-events-none" />

              <div className="relative z-30 w-32 min-h-[104px] sm:w-44 sm:h-32 md:w-48 md:h-36 rounded-3xl bg-white/95 backdrop-blur-xl border-2 border-[#00C4FF]/40 shadow-[0_16px_45px_rgba(0,196,255,0.18)] p-3 sm:p-4 flex flex-col items-center justify-center text-center group hover:scale-105 transition-transform duration-300">
                <div aria-hidden="true" className="absolute -inset-2 bg-gradient-to-r from-[#00D4FF]/25 to-[#0088CC]/20 rounded-3xl blur-xl -z-10 group-hover:opacity-100 transition-opacity" />
                <div className="flex items-center gap-2 mb-1">
                  <SiteLogo className="h-5 sm:h-7 w-auto object-contain hover:opacity-90 transition-opacity" />
                </div>
                <span className="text-[10px] sm:text-xs font-medium text-[#64748B] leading-tight">
                  {t(products.length === 1 ? 'products.catalogued_one' : 'products.catalogued_other', { count: products.length })}
                </span>
                <div className="mt-1.5 flex items-center gap-1 px-2 sm:px-2.5 py-0.5 rounded-full bg-[#E0F7FF] border border-[#00C4FF]/30 text-[9px] sm:text-[10px] text-[#007DBC] font-semibold whitespace-nowrap">
                  <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#0088CC]" />
                  <span>{t('products.suite')}</span>
                </div>
              </div>

              <ul className="absolute inset-0 flex items-center justify-center" style={{ animation: spin && `tq-orbit-spin ${spin}`, animationPlayState: playState }}>
                {products.map((p, i) => {
                  const angle = (i / Math.max(1, products.length)) * 2 * Math.PI
                  const x = Math.round(radius * Math.cos(angle))
                  const y = Math.round(radius * Math.sin(angle))
                  const sel = current?.id === p.id
                  const matches = !cat || p.category?.slug === cat
                  return (
                    <li key={p.id} className="absolute z-20" style={{ transform: `translate(${x}px, ${y}px)` }}>
                      <div style={{ animation: spin && `tq-orbit-counter ${spin}`, animationPlayState: playState }}>
                        <Link
                          to={`/products/${p.slug}`}
                          onMouseEnter={() => setSpot(i)}
                          onFocus={() => setSpot(i)}
                          className={`w-11 h-11 sm:w-12 sm:h-12 rounded-2xl flex items-center justify-center transition-all duration-300 cursor-pointer shadow-md relative group ${
                            sel
                              ? 'bg-white border-2 border-[#00C4FF] text-[#0088CC] shadow-[0_0_25px_rgba(0,196,255,0.45)] scale-120 z-30 ring-4 ring-[#00C4FF]/15'
                              : matches
                                ? 'bg-white border border-[#E2E8F0] text-[#0B132B] hover:border-[#00C4FF] hover:text-[#0088CC] hover:scale-110 shadow-sm'
                                : 'bg-white/60 border border-[#E2E8F0]/60 text-[#94A3B8] opacity-55 hover:opacity-100'
                          }`}
                          aria-label={t('products.view_named', { name: p.name })}
                        >
                          <ProductGlyph p={p} className="w-4 h-4 sm:w-5 sm:h-5" />
                          <span className="absolute -bottom-7 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-md bg-[#0B132B] text-white text-[10px] font-semibold tracking-wider whitespace-nowrap opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity pointer-events-none shadow-sm z-40" aria-hidden="true">
                            {p.name}
                          </span>
                        </Link>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </div>

            {current && (
              <div className="w-full max-w-lg mt-5 rounded-2xl sm:rounded-3xl bg-white border border-[#E2E8F0] hover:border-[#00C4FF]/60 p-4 sm:p-5 shadow-[0_12px_36px_rgba(15,23,42,0.06)] flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-all duration-300" aria-live="polite">
                <Link to={`/products/${current.slug}`} className="flex items-start gap-3 text-left flex-1 cursor-pointer group">
                  <span aria-hidden="true" className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5 text-[#0088CC] bg-[#E0F7FF]">
                    <ProductGlyph p={current} className="w-5 h-5" />
                  </span>
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-xs sm:text-sm font-bold text-[#0B132B] group-hover:text-[#0088CC] transition-colors">{current.name}</span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#E0F7FF] text-[#007DBC] font-semibold">{current.lifecycle_label}</span>
                    </span>
                    {current.tagline && <span className="block text-xs text-[#64748B] mt-0.5 leading-relaxed">{current.tagline}</span>}
                  </span>
                </Link>
                <div className="flex items-center gap-2 shrink-0">
                  <Link
                    to={`/products/${current.slug}`}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl tq-gradient-bg text-white text-xs font-semibold shadow-[0_1px_2px_rgba(0,0,0,0.05)] hover:scale-[1.03] transition-all cursor-pointer"
                  >
                    <span>{t('common.view_product')}</span>
                    <Icon name="arrowRight" size={14} strokeWidth={2} />
                    <span className="sr-only">: {current.name}</span>
                  </Link>
                  {products.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setPlaying((v) => !v)}
                      aria-pressed={!playing}
                      aria-label={playing ? t('products.pause_orbit') : t('products.resume_orbit')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs font-semibold text-[#475569] hover:text-[#0B132B] hover:border-gray-400 transition-all cursor-pointer"
                    >
                      {playing ? <Icon name="pause" size={14} strokeWidth={2} /> : <Icon name="play" size={14} strokeWidth={2} className="text-[#0088CC]" />}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}

// Reference ProductsPage.tsx: `.why-reveal` / `.how-reveal` start once the section top reaches 86%.
const SECTION_IN_VIEW = { threshold: 0, rootMargin: '0px 0px -14% 0px' }

/** Reference WHY_TRACK_WIDTHS ['14%','39%','64%','100%'] generalised to n steps. */
const trackWidth = (i: number, n: number) => (i >= n - 1 ? '100%' : `${(i / n) * 100 + 56 / n}%`)

/**
 * Direct port of the reference ProductsPage "Why TAVQEN Products" editorial timeline:
 * progress track grows only once the section is in view, then auto-advances every 2.6 s
 * (paused while hovered).
 */
export function EditorialTimeline({ section }: { section?: PageSection }) {
  const t = useUiText()
  const ref = useRef<HTMLElement>(null)
  const items = (section?.items ?? []).slice(0, 6)
  const inView = useRevealOnce(ref, items.length, SECTION_IN_VIEW)
  const [active, setActive] = useState(0)
  const [hover, setHover] = useState(false)
  const advance = useCallback((fn: (i: number) => number) => setActive(fn), [])
  useAutoAdvance(items.length, 2600, inView && !hover, advance)
  if (!section || !items.length) return null
  const n = items.length
  const stepPct = 100 / n
  const tag = (on: boolean) => (on ? 'border-[#00C4FF]/60 bg-[#E0F7FF]/60 text-[#007DBC] font-semibold' : 'border-[#CBD5E1] bg-white text-[#475569]')
  return (
    <section
      ref={ref}
      aria-labelledby="principles-heading"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      className="relative py-10 md:py-24 bg-[#F8FAFC] border-t border-[#E2E8F0] overflow-hidden"
    >
      <div className="w-full max-w-[1220px] mx-auto px-4 sm:px-6 lg:px-8">
        <div data-motion="stagger-rise" className="flex-1 min-w-0">
          <SectionHeading id="principles-heading" align="left" className="mb-6 sm:mb-14 max-w-3xl" eyebrow={section.eyebrow} title={section.title} highlight={section.highlight} description={section.body} animate={false} />

          <div className="hidden lg:block">
            <div className="relative h-9 flex items-center mb-7">
              <div className="relative w-full h-[1.5px] bg-[#CBD5E1]">
                <div aria-hidden="true" className="absolute right-0 top-1/2 -translate-y-1/2 w-[1.5px] h-3 bg-[#94A3B8]" />
                <div
                  aria-hidden="true"
                  className="absolute left-0 top-1/2 -translate-y-1/2 h-[3px] rounded-full bg-gradient-to-r from-[#00D4FF] via-[#0099DB] to-[#0088CC] transition-all duration-700 ease-out shadow-[0_0_12px_rgba(0,196,255,0.45)]"
                  style={{ width: inView ? trackWidth(active, n) : '0%' }}
                />
              </div>
              {items.map((it, i) => {
                const on = i === active
                const reached = i <= active
                return (
                  <button
                    key={it.title}
                    type="button"
                    onClick={() => setActive(i)}
                    onMouseEnter={() => setActive(i)}
                    style={{ left: `${i * stepPct}%` }}
                    aria-label={t('products.select_step', { title: it.title })}
                    aria-current={on ? 'step' : undefined}
                    className={`absolute top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full text-[11px] font-bold tabular-nums flex items-center justify-center transition-all duration-500 cursor-pointer ${
                      on
                        ? 'tq-gradient-bg-br text-white border-2 border-[#0B132B] shadow-[0_0_0_6px_rgba(0,196,255,0.2)] scale-110'
                        : reached
                          ? 'bg-gradient-to-br from-[#00C4FF] to-[#0088CC] text-white shadow-[0_4px_14px_rgba(0,136,204,0.25)] hover:scale-105'
                          : 'bg-white text-[#007DBC] border-2 border-[#00C4FF]/50 hover:border-[#0088CC] hover:scale-105'
                    }`}
                  >
                    {nn(i + 1)}
                  </button>
                )
              })}
            </div>
            <ol className="grid" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
              {items.map((it, i) => {
                const on = i === active
                return (
                  <li key={it.title} onMouseEnter={() => setActive(i)} onClick={() => setActive(i)} className="group cursor-pointer pr-3 xl:pr-8 last:pr-0">
                    <div className={`h-full rounded-2xl p-3.5 xl:p-4 lg:-ml-2 xl:-ml-4 border transition-all duration-300 ${on ? 'bg-white border-[#00C4FF]/45 shadow-[0_14px_34px_rgba(0,136,204,0.1)]' : 'border-transparent hover:bg-white/60 hover:border-[#E2E8F0]'}`}>
                      <span className={`block text-[10.5px] font-bold uppercase tracking-[0.16em] mb-2 transition-colors ${on ? 'text-[#007DBC]' : 'text-[#64748B]'}`}>{it.eyebrow || `Focus ${nn(i + 1)}`}</span>
                      <h3 className={`text-lg xl:text-[21px] font-bold tracking-tight leading-snug mb-2 transition-colors ${on ? 'text-[#0B132B]' : 'text-[#1E293B] group-hover:text-[#0B132B]'}`}>{it.title}</h3>
                      {it.description && <p className="text-[12.5px] xl:text-[13px] text-[#64748B] leading-relaxed mb-4">{it.description}</p>}
                      {(it.tags?.length ?? 0) > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {it.tags!.map((t) => (
                            <span key={t} className={`rounded-[4px] border px-2.5 py-1 text-[11px] transition-colors ${tag(on)}`}>
                              {t}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </li>
                )
              })}
            </ol>
          </div>

          <ol className="relative lg:hidden pl-11 space-y-6">
            <div aria-hidden="true" className="absolute left-[17px] top-4 bottom-4 w-[1.5px] bg-[#CBD5E1]">
              <div className="w-full bg-gradient-to-b from-[#00D4FF] to-[#0088CC] transition-all duration-700 ease-out" style={{ height: `${((active + 1) / n) * 100}%` }} />
            </div>
            {items.map((it, i) => {
              const on = i === active
              return (
                <li
                  key={it.title}
                  onClick={() => setActive(i)}
                  className={`relative rounded-2xl p-4 sm:p-5 border transition-all duration-300 cursor-pointer ${on ? 'bg-white border-[#00C4FF]/50 shadow-[0_10px_26px_rgba(0,136,204,0.08)]' : 'bg-white/80 border-[#E2E8F0]'}`}
                >
                  <span
                    aria-hidden="true"
                    className={`absolute -left-11 top-4 w-9 h-9 rounded-full text-[11px] font-bold tabular-nums flex items-center justify-center transition-all duration-300 ${
                      on ? 'tq-gradient-bg-br text-white border-2 border-[#0B132B] shadow-[0_0_0_4px_rgba(0,196,255,0.2)]' : 'bg-gradient-to-br from-[#00C4FF] to-[#0088CC] text-white'
                    }`}
                  >
                    {nn(i + 1)}
                  </span>
                  <span className="block text-[10.5px] font-bold uppercase tracking-[0.16em] text-[#007DBC] mb-1">{it.eyebrow || `Focus ${nn(i + 1)}`}</span>
                  <h3 className="text-base sm:text-lg font-bold text-[#0B132B] mb-1.5">{it.title}</h3>
                  {it.description && <p className="text-xs sm:text-[13px] text-[#64748B] leading-relaxed mb-3">{it.description}</p>}
                  {(it.tags?.length ?? 0) > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {it.tags!.map((t) => (
                        <span key={t} className={`px-2.5 py-0.5 rounded-[4px] border text-[10.5px] ${tag(on)}`}>
                          {t}
                        </span>
                      ))}
                    </div>
                  )}
                </li>
              )
            })}
          </ol>
        </div>
      </div>
    </section>
  )
}

const LIFE_ICONS = ['search', 'design', 'code', 'check', 'rocket', 'refresh']

/** Direct port of the reference ProductsPage "How We Build" chevron strip (2.4 s auto-advance once in view). */
export function LifecycleStrip({ section }: { section?: PageSection }) {
  const ref = useRef<HTMLElement>(null)
  const items = (section?.items ?? []).slice(0, 6)
  const inView = useRevealOnce(ref, items.length, SECTION_IN_VIEW)
  const [active, setActive] = useState(0)
  const [hover, setHover] = useState(false)
  const advance = useCallback((fn: (i: number) => number) => setActive(fn), [])
  useAutoAdvance(items.length, 2400, inView && !hover, advance)
  if (!section || !items.length) return null
  return (
    <section
      ref={ref}
      aria-labelledby="lifecycle-heading"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      className="py-10 md:py-24 bg-white border-t border-[#E2E8F0] overflow-hidden"
    >
      <div data-motion="stagger-rise" className="w-full max-w-[1220px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 sm:gap-4 mb-6 sm:mb-14">
          <SectionHeading id="lifecycle-heading" align="left" className="mb-0 sm:mb-0 lg:mb-0 max-w-2xl" eyebrow={section.eyebrow} title={section.title} highlight={section.highlight} description={section.body} animate={false} />
          {section.cta_label && (
            <SmartLink
              to={section.cta_url || '/about'}
              className="self-start md:self-auto inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#007DBC] hover:text-[#0B132B] transition-colors cursor-pointer shrink-0 mb-3 sm:mb-4 md:mb-6"
            >
              <span>{section.cta_label}</span>
              <Icon name="arrowRight" size={16} strokeWidth={2} />
            </SmartLink>
          )}
        </div>
        <ol className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
          {items.map((it, i) => {
            const on = i === active
            return (
              <li
                key={it.title}
                onMouseEnter={() => setActive(i)}
                onClick={() => setActive(i)}
                className={`group relative pt-9 pb-10 sm:pt-12 sm:pb-12 pl-8 pr-4 sm:pl-7 sm:pr-3.5 flex flex-col items-center text-center transition-colors duration-300 border-b border-[#E2E8F0]/70 lg:border-b-0 cursor-pointer ${on ? 'bg-[#F0F9FF]/75' : 'bg-white hover:bg-[#F8FAFC]/80'}`}
              >
                <span aria-hidden="true" style={{ maskImage: 'linear-gradient(to bottom, transparent, black 18%, black 82%, transparent)', WebkitMaskImage: 'linear-gradient(to bottom, transparent, black 18%, black 82%, transparent)' }} className="pointer-events-none absolute inset-y-0 left-0 w-3.5 bg-gradient-to-r from-[#0B132B]/[0.09] via-[#0B132B]/[0.025] to-transparent" />
                {i === items.length - 1 && <span aria-hidden="true" style={{ maskImage: 'linear-gradient(to bottom, transparent, black 18%, black 82%, transparent)', WebkitMaskImage: 'linear-gradient(to bottom, transparent, black 18%, black 82%, transparent)' }} className="hidden lg:block pointer-events-none absolute inset-y-0 right-0 w-3.5 bg-gradient-to-l from-[#0B132B]/[0.09] via-[#0B132B]/[0.025] to-transparent" />}
                <svg viewBox="0 0 22 60" aria-hidden="true" className={`pointer-events-none absolute left-0 top-[96px] sm:top-[110px] -translate-y-1/2 w-[18px] h-[50px] drop-shadow-[2px_3px_4px_rgba(0,136,204,0.2)] transition-transform duration-300 ${on ? 'translate-x-1 scale-105' : 'group-hover:translate-x-0.5'}`}>
                  <polygon points="0,0 20,30 12,30 0,12" fill="#38BDF8" />
                  <polygon points="12,30 20,30 0,60 0,48" fill="#0088CC" />
                </svg>
                <span className={`mb-5 flex items-center justify-center w-10 h-10 transition-all duration-300 ${on ? 'text-[#007DBC] -translate-y-0.5' : 'text-[#0B132B] group-hover:-translate-y-0.5'}`} aria-hidden="true">
                  <Icon name={it.icon || LIFE_ICONS[i % 6]} size={32} strokeWidth={1.35} />
                </span>
                <span className={`text-[10.5px] font-bold tracking-widest tabular-nums mb-1 transition-colors ${on ? 'text-[#007DBC]' : 'text-[#64748B]'}`}>{nn(i + 1)}</span>
                <h3 className="text-[12px] sm:text-[12.5px] font-bold uppercase tracking-wider text-[#0B132B] leading-snug mb-2.5 min-h-[2.4em] flex items-center justify-center">{it.title}</h3>
                {it.description && <p className="text-[12px] text-[#64748B] leading-relaxed max-w-[230px] lg:max-w-none">{it.description}</p>}
              </li>
            )
          })}
        </ol>
      </div>
    </section>
  )
}
