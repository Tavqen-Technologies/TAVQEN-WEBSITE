/**
 * Home page sections of the redesign (design C-04, C-06 … C-11).
 * All content comes from the CMS (Pages & sections, Products, Projects, FAQs).
 */
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

import type { FAQ, GalleryItem, ListItem, PageContent, PageSection, ProductSummary, ProjectSummary } from '../../lib/types'
import { MediaImage } from '../content/cards'
import { gsap, motionEnabled, ScrollTrigger } from '../../lib/motion'
import { useSiteSettings } from '../../lib/queries'
import { useUiText } from '../../lib/uiText'
import { ArrowLink, ButtonLink, ExploreLink, Highlight, SectionHeading, SmartLink, nn } from '../site/primitives'
import { Icon } from '../ui/Icon'
import { SlotBackground, SlotImage } from '../site/SlotImage'
import { fitStyle, slotValue } from '../../lib/imageSlots'

/* ------------------------------------------------------------------ */
/* Hero with image marquee                                             */
/* ------------------------------------------------------------------ */

export function HomeHero({ hero, showcase }: { hero: PageContent; showcase?: GalleryItem[] }) {
  const t = useUiText()
  const images = (showcase ?? []).filter((g) => g.media?.url)
  const [paused, setPaused] = useState(false)
  // Two identical sets make the -50% loop seamless.
  const strip = images.length ? [...images, ...images, ...images, ...images].slice(0, Math.max(8, images.length * 2)) : []
  const track = strip.length % 2 ? [...strip, ...strip] : [...strip, ...strip]
  return (
    <section className="relative sm:min-h-screen pt-24 sm:pt-36 md:pt-40 pb-10 sm:pb-24 overflow-hidden bg-[#EAE8E4] flex flex-col justify-between" aria-labelledby="hero-heading">
      <SlotBackground slot="home.hero.background" />
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none opacity-45"
        style={{
          backgroundImage:
            'radial-gradient(at 15% 20%, rgba(255,255,255,0.75) 0px, transparent 55%), radial-gradient(at 85% 15%, rgba(0,0,0,0.04) 0px, transparent 50%), radial-gradient(at 50% 80%, rgba(155,227,223,0.16) 0px, transparent 60%), radial-gradient(at 20% 70%, rgba(255,228,237,0.20) 0px, transparent 50%), radial-gradient(at 80% 85%, rgba(0,0,0,0.04) 0px, transparent 55%)',
        }}
      />
      <div aria-hidden="true" className="absolute inset-0 pointer-events-none opacity-25 mix-blend-multiply" style={{ background: 'radial-gradient(ellipse at 70% 30%, rgba(0,0,0,0.06) 0%, transparent 60%), radial-gradient(ellipse at 20% 60%, rgba(0,0,0,0.04) 0%, transparent 50%)' }} />
      <div className="relative w-full max-w-[1180px] mx-auto px-4 sm:px-6 lg:px-8 text-center flex-1 flex flex-col items-center justify-center">
        {hero.hero_eyebrow && <p className="sr-only">{hero.hero_eyebrow}</p>}
        <h1 id="hero-heading" data-hero="home" className="text-[26px] sm:text-5xl md:text-[64px] lg:text-[70px] font-normal sm:font-medium tracking-[-0.035em] text-[#0B132B] max-w-4xl mx-auto leading-[1.14] sm:leading-[1.12]">
          {hero.hero_title}
          {hero.hero_highlight && (
            <>
              <br className="hidden sm:inline" /> {hero.hero_highlight}
            </>
          )}
        </h1>
        {hero.hero_subtitle && (
          <p data-hero="home" className="mt-3 sm:mt-6 text-[13px] sm:text-[16.5px] text-[#64748B] max-w-[600px] px-2 sm:px-0 mx-auto leading-relaxed">
            {hero.hero_subtitle}
          </p>
        )}
        <div data-hero="home" className="mt-5 sm:mt-8 flex items-center justify-center gap-3 sm:gap-4">
          <ButtonLink size="custom" to={hero.hero_cta_url || '/contact'} className="px-5 sm:px-7 py-2.5 sm:py-3 text-xs sm:text-[13.5px]">
            {hero.hero_cta_label || t('common.start_project')}
          </ButtonLink>
          {hero.hero_secondary_label && (
            <ButtonLink size="custom" to={hero.hero_secondary_url || '/projects'} variant="secondary" className="px-5 sm:px-7 py-2.5 sm:py-3 text-xs sm:text-[13.5px]">
              {hero.hero_secondary_label}
            </ButtonLink>
          )}
        </div>
      </div>
      {track.length > 0 && (
        <div className="relative mt-8 sm:mt-16 w-full">
          <div className="mask-radial-edges w-full overflow-hidden py-3" aria-label={t('home.showcase_label')} role="region">
            <ul className={`tq-marquee gap-4 sm:gap-6 ${paused ? 'is-paused' : ''}`}>
              {track.map((g, i) => (
                <li
                  key={`${g.media.id}-${i}`}
                  aria-hidden={i >= images.length ? true : undefined}
                  className="group w-[260px] sm:w-[330px] md:w-[380px] h-[165px] sm:h-[210px] md:h-[240px] shrink-0 bg-white rounded-2xl sm:rounded-3xl overflow-hidden border border-black/[0.08] shadow-[0_4px_20px_rgba(0,0,0,0.04)] hover:shadow-[0_12px_30px_rgba(0,196,255,0.1)] hover:-translate-y-1 transition-all duration-300 flex items-center justify-center p-2.5 sm:p-3"
                >
                  <MediaImage media={g.media} className="w-full h-full object-contain rounded-[12px] sm:rounded-2xl group-hover:scale-[1.02] transition-transform duration-500" />
                </li>
              ))}
            </ul>
          </div>
          <div className="absolute bottom-0 left-1/2 -translate-x-1/2 z-10">
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              className="sr-only focus-visible:not-sr-only focus-visible:inline-flex items-center gap-1.5 rounded-full border border-black/[0.08] bg-white/80 px-3 py-1 text-[11px] font-medium text-[#475569] hover:text-[#0B132B] motion-reduce:hidden"
              aria-pressed={paused}
            >
              <Icon name={paused ? 'play' : 'pause'} size={11} strokeWidth={2.2} />
              {paused ? t('home.showcase_play') : t('home.showcase_pause')}
            </button>
          </div>
        </div>
      )}
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* Product rows with phone galleries                                  */
/* ------------------------------------------------------------------ */

export function ProductRow({ product }: { product: ProductSummary }) {
  const t = useUiText()
  const rail = useRef<HTMLUListElement>(null)
  const shots = (product.preview_screenshots ?? []).filter((s) => s.media?.url)
  const href = `/products/${product.slug}`
  const scroll = (dir: number) => rail.current?.scrollBy({ left: dir * 240, behavior: 'smooth' })
  return (
    <div data-motion="fade-up" className="flex flex-col lg:flex-row items-start gap-4 sm:gap-5 lg:gap-7 xl:gap-8 pb-6 sm:pb-10 border-b border-[#E2E8F0] last:border-b-0 last:pb-0">
      <div className="w-full lg:w-[210px] xl:w-[230px] shrink-0 flex flex-col justify-between pt-0.5">
        <div>
          <div className="flex items-center gap-2.5 mb-2.5">
            <span
              className="w-10 h-10 rounded-[8px] border border-black/[0.06] flex items-center justify-center shrink-0 overflow-hidden bg-gradient-to-br from-[#E0F7FF] to-[#F0F9FF] text-[#007DBC]"
              style={product.accent_color ? { background: `linear-gradient(135deg, ${product.accent_color}22, ${product.accent_color}44)`, color: product.accent_color } : undefined}
              aria-hidden="true"
            >
              {product.logo ? <MediaImage media={product.logo} className="w-full h-full object-cover" /> : <SlotImage slot="products.default.logo" className="w-full h-full object-cover"><Icon name="product" size={20} strokeWidth={2} /></SlotImage>}
            </span>
            <div>
              <h3 className="text-[16px] sm:text-[17px] font-bold text-[#0B132B] tracking-tight leading-snug">{product.name}</h3>
              <p className="text-[11px] font-medium text-[#64748B] mt-0.5">
                {[product.category?.name, product.lifecycle_label].filter(Boolean).join(' · ')}
              </p>
            </div>
          </div>
          {(product.summary || product.tagline) && <p className="text-[12px] sm:text-[12.5px] text-[#475569] leading-relaxed mb-3.5 lg:max-w-[230px]">{product.summary || product.tagline}</p>}
          <div className="mb-3">
            <Link to={href} className="group inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#0B132B] hover:bg-[#0088CC] text-white text-[11px] font-semibold transition-colors cursor-pointer shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
              <span>{t('common.view_product')}</span>
              <Icon name="arrowRight" size={12} strokeWidth={2.2} className="transition-transform group-hover:translate-x-0.5" />
              <span className="sr-only">: {product.name}</span>
            </Link>
          </div>
        </div>
        {shots.length > 2 && (
          <div className="flex items-center gap-1.5 pt-0.5">
            {[-1, 1].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => scroll(d)}
                className="w-7 h-7 rounded-full border border-[#E2E8F0] bg-white hover:border-[#0088CC] text-gray-600 hover:text-[#0088CC] transition-all flex items-center justify-center active:scale-95 cursor-pointer"
                aria-label={t(d < 0 ? 'home.scroll_left' : 'home.scroll_right', { name: product.name })}
              >
                <Icon name={d < 0 ? 'chevronLeft' : 'chevronRight'} size={14} strokeWidth={2} />
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="flex-1 w-full min-w-0 overflow-hidden">
        {shots.length ? (
          <ul ref={rail} className="flex gap-2.5 sm:gap-3 overflow-x-auto no-scrollbar scroll-smooth py-1 px-0.5" aria-label={`${product.name} screenshots`}>
            {shots.map((s) => (
              <li key={s.media.id} className="w-[125px] sm:w-[138px] md:w-[148px] lg:w-[155px] shrink-0">
                <Link to={href} className="group flex flex-col items-center" aria-label={`${product.name}: ${s.caption || 'screenshot'}`}>
                  <span className="h-7 flex items-center justify-center text-center px-1 mb-1 text-[9.5px] sm:text-[10px] font-bold tracking-tight leading-tight text-[#007DBC]">{s.caption}</span>
                  <span className="w-full h-[210px] sm:h-[235px] md:h-[250px] rounded-[18px] sm:rounded-[20px] p-1 bg-[#FAF9F6] border border-black/10 shadow-[0_4px_14px_rgba(0,0,0,0.04)] group-hover:shadow-[0_10px_24px_rgba(0,196,255,0.14)] group-hover:-translate-y-0.5 transition-all duration-300">
                    <span className="block w-full h-full rounded-[15px] sm:rounded-[17px] overflow-hidden bg-white border-[1.5px] border-[#18181b] relative">
                      <span className="absolute top-1 left-1/2 -translate-x-1/2 w-5 h-1.5 bg-black rounded-full z-20" aria-hidden="true" />
                      <MediaImage media={s.media} className="w-full h-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.04]" />
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="h-full min-h-[140px] rounded-[20px] border border-dashed border-[#CBD5E1] bg-white/70 flex items-center justify-center px-6 text-center">
            <p className="text-[12.5px] text-[#64748B]">{t('home.screenshots_pending', { name: product.name })}</p>
          </div>
        )}
      </div>
    </div>
  )
}

export function ProductRows({ products, section, limit, fullPage = false, id = 'products' }: { products: ProductSummary[]; section?: PageSection; limit?: number; fullPage?: boolean; id?: string }) {
  const t = useUiText()
  const shown = limit ? products.slice(0, limit) : products
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className={`relative bg-white border-t border-[#E2E8F0] ${fullPage ? 'py-8 sm:py-14' : 'py-10 lg:py-20'}`}>
      <div className="w-full max-w-[1120px] mx-auto px-4 sm:px-6 lg:px-8">
        <SectionHeading id={`${id}-heading`} eyebrow={section?.eyebrow || t('default.products_eyebrow')} title={section?.title || t('default.products_title')} highlight={section?.highlight} description={section?.body} />
        {shown.length ? (
          <div className="space-y-6 sm:space-y-10">
            {shown.map((p) => (
              <ProductRow key={p.id} product={p} />
            ))}
          </div>
        ) : (
          <p className="text-center text-sm text-[#64748B]">{t('home.products_empty')}</p>
        )}
        {limit && products.length > 0 && (
          <ExploreLink variant="products" to={section?.cta_url || '/products'} caption={section?.note}>
            {section?.cta_label || t('default.products_cta')}
          </ExploreLink>
        )}
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* Work timeline (home)                                                */
/* ------------------------------------------------------------------ */

export function ProjectCover({ project, className = '' }: { project: ProjectSummary; className?: string }) {
  const { data: site } = useSiteSettings()
  const fallback = slotValue(site, 'projects.default.cover')
  const media = project.cover?.url ? project.cover : fallback.image?.url ? fallback.image : site?.fallback_image?.url ? site.fallback_image : null
  // The project's own cover keeps the design (cover, top); a default picture uses its slot's fit settings.
  const style = media && media !== project.cover ? fitStyle(fallback.fit, fallback.position) : undefined
  if (media) return <MediaImage media={media} style={style} className={`w-full h-full object-cover object-top ${className}`} />
  // No genuine image yet: neutral, clearly decorative placeholder (never a stock screenshot).
  return (
    <span className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#F8FAFC] via-[#F0F9FF] to-[#E0F7FF]" aria-hidden="true">
      <span className="w-12 h-12 rounded-[12px] bg-white border border-[#E2E8F0] text-[#007DBC] flex items-center justify-center shadow-[0_4px_20px_rgba(15,23,42,0.05)]">
        <Icon name="folder" size={22} strokeWidth={1.8} />
      </span>
    </span>
  )
}

export function WorkTimeline({ projects, section }: { projects: ProjectSummary[]; section?: PageSection }) {
  const t = useUiText()
  const ref = useRef<HTMLDivElement>(null)
  const lineRef = useRef<HTMLDivElement>(null)
  const shown = projects.slice(0, 2)
  const count = shown.length
  // Reference (RecentWork.tsx): the first milestone starts active.
  const [activeSteps, setActiveSteps] = useState<number[]>([0])
  const [still] = useState(() => !motionEnabled())

  useLayoutEffect(() => {
    const timeline = ref.current
    const line = lineRef.current
    if (!timeline || !line) return
    if (!motionEnabled()) return // static: every milestone shown active (see isActive)
    const ctx = gsap.context(() => {
      // Spine draws with scroll (scrub 0.55, top 65% -> bottom 70%).
      gsap.fromTo(line, { scaleY: 0 }, { scaleY: 1, ease: 'none', scrollTrigger: { trigger: timeline, start: 'top 65%', end: 'bottom 70%', scrub: 0.55 } })
      // Milestone dots switch on as each card passes 70% of the viewport.
      timeline.querySelectorAll<HTMLElement>('[data-work-card]').forEach((card, idx) => {
        ScrollTrigger.create({
          trigger: card,
          start: 'top 70%',
          onEnter: () => setActiveSteps((prev) => (prev.includes(idx) ? prev : [...prev, idx])),
          onLeaveBack: () => {
            if (idx > 0) setActiveSteps((prev) => prev.filter((i) => i !== idx))
          },
        })
      })
    }, timeline)
    return () => ctx.revert()
  }, [count])

  return (
    <section id="work" aria-labelledby="work-heading" className="bg-[#F8FAFC] border-t border-[#E2E8F0] relative py-10 overflow-hidden">
      <div aria-hidden="true" className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[360px] pointer-events-none opacity-25" style={{ background: 'radial-gradient(ellipse, rgba(0,196,255,0.14) 0%, rgba(155,227,223,0.12) 45%, transparent 72%)' }} />
      <div className="relative w-full max-w-[1120px] mx-auto px-4 sm:px-6 lg:px-8">
        <SectionHeading id="work-heading" items="work" eyebrow={section?.eyebrow || t('default.work_eyebrow')} title={section?.title || t('default.work_title')} highlight={section?.highlight} description={section?.body} />
        {shown.length === 0 ? (
          <div className="max-w-xl mx-auto rounded-[20px] border border-dashed border-[#CBD5E1] bg-white px-6 py-10 text-center">
            <p className="text-sm text-[#64748B]">{t('home.work_empty')}</p>
            <div className="mt-4">
              <ButtonLink to="/contact" size="sm">{t('common.start_project')}</ButtonLink>
            </div>
          </div>
        ) : (
          <div ref={ref} className="relative max-w-[920px] mx-auto">
            <div className="absolute top-2.5 bottom-2.5 left-3.5 md:left-1/2 md:-translate-x-1/2 w-[1.5px] bg-[#E2E8F0] rounded-full" aria-hidden="true" />
            <div
              ref={lineRef}
              className="absolute top-2.5 bottom-2.5 left-3.5 md:left-1/2 md:-translate-x-1/2 w-[2px] bg-gradient-to-b from-[#00D4FF] via-[#0088CC] to-[#9BE3DF] rounded-full origin-top pointer-events-none shadow-[0_0_10px_rgba(0,196,255,0.4)]"
              aria-hidden="true"
            />
            <ol className="space-y-6 sm:space-y-8 md:space-y-6">
              {shown.map((p, idx) => {
                const left = idx % 2 === 0
                const isActive = still || activeSteps.includes(idx)
                return (
                  <li key={p.id} className={`relative grid grid-cols-1 md:grid-cols-2 items-center gap-4 md:gap-0 ${idx > 0 ? 'md:-mt-8 lg:-mt-10' : ''}`}>
                    <span className={`absolute left-3.5 md:left-1/2 -translate-x-1/2 top-7 md:top-1/2 md:-translate-y-1/2 z-20 transition-all duration-500 ${isActive ? 'scale-100' : 'scale-90'}`} aria-hidden="true">
                      <span className={`block w-3 h-3 rounded-full transition-all duration-500 ${isActive ? 'bg-[#00C4FF] border-2 border-white tq-timeline-dot-active' : 'bg-white border-2 border-[#CBD5E1]'}`} />
                    </span>
                    <div data-work-card data-motion={left ? 'card-left' : 'card-right'} className={`pl-9 md:pl-0 ${left ? 'md:col-start-1 md:pr-7 lg:pr-9' : 'md:col-start-2 md:pl-7 lg:pl-9 md:pt-10 lg:pt-12'}`}>
                      <ProjectTimelineCard project={p} index={idx} total={projects.length} />
                    </div>
                  </li>
                )
              })}
            </ol>
          </div>
        )}
        {projects.length > 0 && (
          <ExploreLink variant="work" to={section?.cta_url || '/projects'} caption={section?.note} animate>
            {section?.cta_label || t('default.work_cta')}
          </ExploreLink>
        )}
      </div>
    </section>
  )
}

/**
 * Direct port of the reference RecentWork `.work-timeline-card`. (The reference's corner
 * "glowGradient" is a Tailwind class string passed as inline CSS, so it never rendered and is
 * not reproduced; `duration-400` did not exist in its v3 build, so transitions use 150 ms.)
 */
function ProjectTimelineCard({ project: p, index, total }: { project: ProjectSummary; index: number; total: number }) {
  const t = useUiText()
  const accent = p.accent_color || '#00AEEF'
  return (
    <Link
      to={`/projects/${p.slug}`}
      className="group relative block rounded-[18px] sm:rounded-[20px] bg-white border border-[#E2E8F0] hover:border-[color:var(--acc)] p-3.5 sm:p-4 shadow-[0_4px_20px_rgba(15,23,42,0.03)] hover:shadow-[0_16px_36px_rgba(0,196,255,0.12)] hover:-translate-y-1 transition-all overflow-hidden select-none"
      style={{ ['--acc' as string]: `${accent}66` }}
    >
      <span aria-hidden="true" className="absolute top-2.5 right-2.5 w-2 h-2 border-t-2 border-r-2 border-[#00C4FF]/30 group-hover:border-[#00C4FF] transition-colors rounded-tr-[3px] pointer-events-none" />
      <span aria-hidden="true" className="absolute top-0 left-6 right-6 h-[1.5px] bg-gradient-to-r from-transparent via-[#00C4FF]/50 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />
      <span className="relative z-10 block">
        <span className="flex items-start justify-between gap-3 mb-2">
          <span className="flex items-center gap-2 pt-0.5">
            <span className="text-[9.5px] sm:text-[10px] font-bold uppercase tracking-[0.1em] leading-tight" style={{ color: accent }}>
              {p.category?.name || p.kind_label}
            </span>
          </span>
          <span className="text-2xl sm:text-3xl font-black tracking-tighter tabular-nums text-[#0B132B]/[0.06] group-hover:text-[#0088CC]/[0.14] transition-colors leading-none select-none" aria-hidden="true">
            {nn(index + 1)} / {nn(total)}
          </span>
        </span>
        <span className="block text-[15px] sm:text-base font-bold text-[#0B132B] tracking-tight leading-snug group-hover:text-[#0088CC] transition-colors duration-300">{p.title}</span>
        {p.summary && <span className="mt-1 block text-[11px] sm:text-[11.5px] text-[#64748B] leading-relaxed line-clamp-2">{p.summary}</span>}
        <span className="mt-2.5 relative block h-[115px] sm:h-[130px] rounded-[12px] overflow-hidden border border-[#E2E8F0]/90 bg-gradient-to-br from-[#F8FAFC] via-[#F0F9FF] to-[#E0F7FF]/50 shadow-[0_3px_12px_rgba(15,23,42,0.04)]">
          <span
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none opacity-30 mix-blend-overlay z-10"
            style={{ backgroundImage: 'radial-gradient(circle, #0088CC 0.75px, transparent 0.75px)', backgroundSize: '12px 12px' }}
          />
          <ProjectCover project={p} className="transition-transform ease-out group-hover:scale-[1.03]" />
          <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-[#0B132B]/25 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-10" />
          <span aria-hidden="true" className="absolute bottom-1.5 right-1.5 w-2 h-2 border-b-2 border-r-2 border-[#00C4FF]/50 rounded-br-[2px] pointer-events-none z-20" />
        </span>
        <span className="mt-2.5 pt-2 border-t border-[#E2E8F0]/80 flex flex-wrap items-center justify-between gap-1.5">
          <span className="flex flex-wrap gap-1">
            {p.technologies.slice(0, 3).map((t) => (
              <span key={t} className="px-1.5 py-0.5 rounded-md text-[9px] sm:text-[9.5px] font-medium bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] group-hover:border-[#00C4FF]/35 group-hover:text-[#0088CC] transition-colors">
                {t}
              </span>
            ))}
          </span>
          <span className="inline-flex items-center gap-1 text-[10.5px] sm:text-[11px] font-semibold text-[#007DBC] group-hover:text-[#00C4FF] transition-colors">
            <span>{t('common.view_project')}</span>
            <Icon name="arrowRight" size={12} strokeWidth={2} className="transition-transform duration-300 group-hover:translate-x-0.5" />
          </span>
        </span>
      </span>
    </Link>
  )
}

/* ------------------------------------------------------------------ */
/* Why Tavqen (principles tabs)                                        */
/* ------------------------------------------------------------------ */

/** Direct port of the reference WhyTavqen section (stage grid, tab states, detail card, CTA). */
export function WhyPrinciples({ section }: { section?: PageSection }) {
  const t = useUiText()
  const items = section?.items ?? []
  const [active, setActive] = useState(0)
  if (!section || !items.length) return null
  const cur = items[Math.min(active, items.length - 1)]
  const go = (d: number) => setActive((a) => (a + d + items.length) % items.length)
  const onTabKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      e.preventDefault()
      go(1)
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      e.preventDefault()
      go(-1)
    }
  }
  const ctaLabel = section.cta_label
  const ctaUrl = section.cta_url || '/contact'
  return (
    <section id="why" aria-labelledby="why-heading" className="relative bg-[#F8FAFC] border-t border-[#E2E8F0] pt-8 sm:pt-12 lg:pt-16 pb-12 sm:pb-20 lg:pb-24 overflow-x-clip">
      <div
        aria-hidden="true"
        className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-[1180px] h-[440px] pointer-events-none opacity-35"
        style={{ background: 'radial-gradient(ellipse at 50% 0%, rgba(0, 196, 255, 0.14) 0%, rgba(155, 227, 223, 0.08) 45%, transparent 72%)' }}
      />
      <div className="relative z-10 w-full max-w-[1180px] mx-auto px-4 sm:px-6 lg:px-8">
        <div data-motion="why-heading" data-motion-trigger="#why">
          <SectionHeading id="why-heading" eyebrow={section.eyebrow} title={section.title} highlight={section.highlight} description={section.body} className="mb-6 sm:mb-9" />
        </div>
        <div data-why-grid className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
          <div role="tablist" aria-label={t('home.principles_label')} aria-orientation="vertical" data-motion="tabs-left" data-motion-trigger="[data-why-grid]" className="hidden lg:flex lg:col-span-5 flex-col justify-between gap-2.5">
            {items.map((it, i) => {
              const sel = i === active
              return (
                <button
                  key={it.title}
                  type="button"
                  role="tab"
                  id={`why-tab-${i}`}
                  aria-selected={sel}
                  aria-controls="why-panel"
                  tabIndex={sel ? 0 : -1}
                  onClick={() => setActive(i)}
                  onMouseEnter={() => setActive(i)}
                  onKeyDown={onTabKey}
                  className={`group relative w-full text-left rounded-2xl px-4 py-3.5 transition-all duration-300 cursor-pointer overflow-hidden border ${
                    sel
                      ? 'bg-white border-[#00C4FF]/60 shadow-[0_12px_30px_rgba(0,136,204,0.09)] translate-x-1.5'
                      : 'bg-white/65 hover:bg-white border-[#E2E8F0] hover:border-[#00C4FF]/35 shadow-[0_2px_10px_rgba(15,23,42,0.02)]'
                  }`}
                >
                  <span aria-hidden="true" className={`absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-r-full bg-gradient-to-b from-[#00D4FF] to-[#0088CC] transition-opacity duration-300 ${sel ? 'opacity-100' : 'opacity-0'}`} />
                  <span className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-3 min-w-0">
                      <span
                        aria-hidden="true"
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-all duration-300 ${
                          sel ? 'tq-gradient-bg-br text-white shadow-[0_6px_16px_rgba(0,136,204,0.25)]' : 'bg-[#E0F7FF] text-[#0088CC] group-hover:bg-[#0088CC] group-hover:text-white'
                        }`}
                      >
                        <Icon name={it.icon || 'sparkles'} size={16} strokeWidth={2} />
                      </span>
                      <span className="min-w-0">
                        <span className={`block font-mono text-[10px] font-bold tracking-wider uppercase transition-colors ${sel ? 'text-[#007DBC]' : 'text-[#64748B]'}`}>
                          {nn(i + 1)} · {it.tag || t('home.principle')}
                        </span>
                        <span className={`block text-xs sm:text-[14.5px] font-semibold truncate transition-colors ${sel ? 'text-[#0B132B]' : 'text-[#334155] group-hover:text-[#0B132B]'}`}>{it.title}</span>
                      </span>
                    </span>
                    <Icon
                      name="arrowRight"
                      size={16}
                      strokeWidth={2}
                      className={`shrink-0 transition-all duration-300 ${sel ? 'text-[#0088CC] translate-x-0 opacity-100' : 'text-[#CBD5E1] -translate-x-1 opacity-0 group-hover:opacity-100 group-hover:translate-x-0'}`}
                    />
                  </span>
                </button>
              )
            })}
          </div>

          <div
            id="why-panel"
            role="tabpanel"
            aria-labelledby={`why-tab-${active}`}
            data-motion="detail-card"
            data-motion-trigger="[data-why-grid]"
            className="lg:col-span-7 relative rounded-[22px] sm:rounded-[30px] bg-gradient-to-br from-white via-[#F9FCFF] to-[#E0F7FF]/55 border border-[#00C4FF]/30 shadow-[0_20px_50px_rgba(0,136,204,0.07)] overflow-hidden flex flex-col justify-between"
          >
            <div aria-hidden="true" className="absolute inset-0 pointer-events-none opacity-40" style={{ backgroundImage: 'radial-gradient(circle, rgba(0, 136, 204, 0.14) 1px, transparent 1px)', backgroundSize: '18px 18px' }} />
            <div aria-hidden="true" className="absolute top-0 left-8 right-8 sm:left-12 sm:right-12 h-[2px] bg-gradient-to-r from-transparent via-[#00C4FF] to-transparent z-20" />
            <span aria-hidden="true" className="absolute -bottom-4 right-4 sm:-bottom-6 sm:right-5 font-mono text-[100px] sm:text-[160px] font-black text-[#0088CC]/[0.05] select-none pointer-events-none leading-none transition-all duration-300">
              {nn(active + 1)}
            </span>

            <div className="relative z-10 px-4 sm:px-8 py-3.5 sm:py-4 bg-white/85 border-b border-[#E2E8F0]/80 flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 min-w-0">
                <span aria-hidden="true" className="w-2 h-2 rounded-full bg-[#00C4FF] motion-safe:animate-pulse shrink-0" />
                <span className="sm:hidden font-mono text-xs font-bold text-[#007DBC]">{nn(active + 1)}</span>
                <span className="hidden sm:inline font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[#007DBC] truncate">{cur.tag || t('home.principle')}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="hidden sm:inline font-mono text-xs font-semibold text-[#64748B]" aria-hidden="true">
                  <strong className="text-[#0B132B]">{nn(active + 1)}</strong> / {nn(items.length)}
                </span>
                <div className="flex items-center gap-1.5 ml-1">
                  {[-1, 1].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => go(d)}
                      aria-label={d < 0 ? t('home.previous_principle') : t('home.next_principle')}
                      className="w-8 h-8 sm:w-7 sm:h-7 rounded-full bg-white border border-[#E2E8F0] hover:border-[#0088CC] active:scale-95 text-[#475569] hover:text-[#0088CC] flex items-center justify-center transition-all cursor-pointer shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
                    >
                      <Icon name={d < 0 ? 'chevronLeft' : 'chevronRight'} size={14} strokeWidth={2} />
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div key={active} className="relative z-10 p-5 sm:p-8 lg:p-9 flex-1 flex flex-col justify-center" aria-live="polite">
              <div className="flex items-center gap-3 sm:gap-3.5 mb-3.5 sm:mb-4">
                <span aria-hidden="true" className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl tq-gradient-bg-br text-white flex items-center justify-center shadow-[0_10px_24px_rgba(0,136,204,0.28)] shrink-0">
                  <Icon name={cur.icon || 'sparkles'} size={20} strokeWidth={2} />
                </span>
                <div className="min-w-0">
                  <span className="block font-mono text-[10px] sm:text-[10.5px] font-semibold uppercase tracking-widest text-[#007DBC]">{t('home.core_principle', { n: nn(active + 1) })}</span>
                  <h3 className="text-lg sm:text-2xl lg:text-[26px] font-semibold text-[#0B132B] tracking-[-0.025em] leading-tight">{cur.title}</h3>
                </div>
              </div>
              {cur.description && <p className="text-[13px] sm:text-[15px] text-[#475569] leading-relaxed mb-5 sm:mb-6 max-w-2xl">{cur.description}</p>}
              {(cur.points?.length ?? 0) > 0 && (
                <ul className="space-y-2 sm:space-y-2.5">
                  {cur.points!.map((pt) => (
                    <li key={pt} className="flex items-center gap-2.5 sm:gap-3 p-2.5 sm:p-3.5 rounded-xl sm:rounded-2xl bg-white/95 border border-[#E2E8F0] shadow-[0_4px_14px_rgba(15,23,42,0.025)] transition-all duration-300">
                      <span aria-hidden="true" className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-[#E0F7FF] text-[#0088CC] flex items-center justify-center shrink-0">
                        <Icon name="check" size={13} strokeWidth={2.75} />
                      </span>
                      <span className="text-xs sm:text-[13.5px] font-medium text-[#0B132B] leading-snug">{pt}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="relative z-10 px-4 sm:px-8 py-3.5 sm:py-4 bg-white/85 border-t border-[#E2E8F0]/80 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                {items.map((it, i) => (
                  <button
                    key={it.title}
                    type="button"
                    onClick={() => setActive(i)}
                    aria-label={t('home.select_principle', { n: i + 1, title: it.title })}
                    aria-current={i === active ? 'true' : undefined}
                    className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${i === active ? 'w-7 bg-[#0088CC]' : 'w-2 bg-[#CBD5E1] hover:bg-[#94A3B8]'}`}
                  />
                ))}
              </div>
              {ctaLabel && <ArrowLink to={ctaUrl}>{ctaLabel}</ArrowLink>}
            </div>
          </div>
        </div>

        {ctaLabel && (
          <div data-motion="bottom-cta" data-motion-trigger="[data-why-grid]" className="mt-9 sm:mt-14 text-center">
            <SmartLink
              to={ctaUrl}
              className="inline-flex items-center gap-2 px-7 py-3 rounded-full tq-gradient-bg text-white text-xs sm:text-sm font-semibold shadow-[0_8px_25px_rgba(0,196,255,0.28)] hover:shadow-[0_12px_32px_rgba(0,196,255,0.38)] hover:scale-[1.02] active:scale-95 transition-all cursor-pointer group"
            >
              <span>{ctaLabel}</span>
              <Icon name="arrowRight" size={14} strokeWidth={2} className="group-hover:translate-x-1 transition-transform" />
            </SmartLink>
          </div>
        )}
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* How Tavqen (serpentine process)                                     */
/* ------------------------------------------------------------------ */

// Reference HowTavqen.tsx: per-step icon, accent and badge colours (exact reference values).

const STEP_ICONS = ['compass', 'palette', 'code', 'rocket']
const STEP_ACCENTS = ['#0088CC', '#0284C7', '#0F766E', '#E11D48']
const STEP_BADGES = [
  'bg-[#E0F7FF] text-[#0088CC] border-[#00C4FF]/30',
  'bg-[#F0F9FF] text-[#0284C7] border-[#38BDF8]/35',
  'bg-[#E6FAF8] text-[#0F766E] border-[#9BE3DF]/60',
  'bg-[#FFE4ED]/80 text-[#E11D48] border-[#FDA4AF]/45',
]

// Serpentine S-curve in a 760 x 684 coordinate system (reference geometry).
const VB_W = 760
const VB_H = 684
const SERPENTINE_PATH = 'M 290 14 L 104 14 A 82 82 0 0 0 104 178 L 656 178 A 82 82 0 0 1 656 342 L 104 342 A 82 82 0 0 0 104 506 L 656 506 A 82 82 0 0 1 656 670 L 470 670'
const ROW_POSITIONS = [
  { cx: 104, cy: 96, left: true },
  { cx: 656, cy: 260, left: false },
  { cx: 104, cy: 424, left: true },
  { cx: 656, cy: 588, left: false },
]

export function HowProcess({ section }: { section?: PageSection }) {
  const t = useUiText()
  const stageRef = useRef<HTMLDivElement>(null)
  const ribbonRef = useRef<SVGPathElement>(null)
  const steps = (section?.items ?? []).slice(0, 4)
  const count = steps.length
  const [activeStep, setActiveStep] = useState(0)
  const [still] = useState(() => !motionEnabled())

  useLayoutEffect(() => {
    const stage = stageRef.current
    const ribbon = ribbonRef.current
    if (!stage || !ribbon) return
    if (!motionEnabled()) return // static: ribbon fully drawn, every step reached (see isActive)
    const ctx = gsap.context(() => {
      const len = ribbon.getTotalLength()
      gsap.set(ribbon, { strokeDasharray: len, strokeDashoffset: len })
      // Scroll-scrubbed ribbon draw (scrub 0.6, top 74% -> bottom 76%) drives the active step.
      gsap.to(ribbon, {
        strokeDashoffset: 0,
        ease: 'none',
        scrollTrigger: {
          trigger: stage,
          start: 'top 74%',
          end: 'bottom 76%',
          scrub: 0.6,
          onUpdate: (self) => setActiveStep(Math.min(count - 1, Math.floor(self.progress * count))),
        },
      })
      // Bridge peak accents pop in.
      gsap.fromTo(
        stage.querySelectorAll('[data-peaks]'),
        { opacity: 0, scale: 0.7 },
        { opacity: 1, scale: 1, duration: 0.6, stagger: 0.14, ease: 'back.out(1.6)', transformOrigin: 'center center', scrollTrigger: { trigger: stage, start: 'top 72%', once: true } },
      )
    }, stage)
    return () => ctx.revert()
  }, [count])

  if (!section || !count) return null
  return (
    <section id="how" aria-labelledby="how-heading" className="relative bg-[#F8FAFC] border-t border-[#E2E8F0] py-10 sm:py-16 overflow-hidden">
      <div
        aria-hidden="true"
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[620px] h-[340px] pointer-events-none opacity-25"
        style={{ background: 'radial-gradient(ellipse, rgba(0, 196, 255, 0.12) 0%, rgba(155, 227, 223, 0.10) 45%, transparent 70%)' }}
      />
      <div className="relative w-full max-w-[1060px] mx-auto px-4 sm:px-6 lg:px-8">
        <SectionHeading id="how-heading" eyebrow={section.eyebrow || t('default.approach_eyebrow')} title={section.title} highlight={section.highlight} description={section.body} />

        {/* Desktop / tablet: scroll-drawn serpentine ribbon */}
        <div ref={stageRef} data-how-stage className="hidden md:block relative w-full max-w-[650px] mx-auto" style={{ aspectRatio: `${VB_W} / ${VB_H}` }}>
          <svg viewBox={`0 0 ${VB_W} ${VB_H}`} className="absolute inset-0 w-full h-full overflow-visible pointer-events-none" aria-hidden="true">
            <defs>
              <linearGradient id="how-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#00D4FF" />
                <stop offset="50%" stopColor="#0088CC" />
                <stop offset="100%" stopColor="#0B132B" />
              </linearGradient>
              <filter id="how-ribbon-shadow" x="-10%" y="-10%" width="120%" height="125%">
                <feDropShadow dx="0" dy="8" stdDeviation="10" floodColor="#0F172A" floodOpacity="0.05" />
              </filter>
            </defs>
            <path d={SERPENTINE_PATH} fill="none" stroke="#FFFFFF" strokeWidth="126" strokeLinecap="round" strokeLinejoin="round" opacity="0.75" />
            <path d={SERPENTINE_PATH} fill="none" stroke="#E2E8F0" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" filter="url(#how-ribbon-shadow)" />
            <path ref={ribbonRef} d={SERPENTINE_PATH} fill="none" stroke="url(#how-grad)" strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" />
            <g data-peaks>
              <polygon points="365,178 390,144 415,178" fill="#00D4FF" opacity="0.88" />
              <polygon points="405,178 424,154 443,178" fill="#0088CC" opacity="0.92" />
              <polygon points="436,178 450,160 464,178" fill="#9BE3DF" opacity="0.95" />
            </g>
            <g data-peaks>
              <polygon points="265,342 282,364 299,342" fill="#9BE3DF" opacity="0.95" />
              <polygon points="292,342 315,374 338,342" fill="#0088CC" opacity="0.92" />
              <polygon points="330,342 346,362 362,342" fill="#00D4FF" opacity="0.88" />
            </g>
            <g data-peaks>
              <polygon points="435,506 450,526 465,506" fill="#00D4FF" opacity="0.88" />
              <polygon points="458,506 481,538 504,506" fill="#0088CC" opacity="0.92" />
              <polygon points="496,506 512,526 528,506" fill="#9BE3DF" opacity="0.95" />
            </g>
          </svg>
          <ol>
            {steps.map((s, idx) => {
              const pos = ROW_POSITIONS[idx]
              const isActive = still || idx <= activeStep
              const accent = STEP_ACCENTS[idx]
              return (
                <li key={s.title} onMouseEnter={() => setActiveStep(idx)} className="group">
                  <div
                    data-motion="medallion"
                    data-motion-trigger="[data-how-stage]"
                    className="absolute z-20 -translate-x-1/2 -translate-y-1/2"
                    style={{ left: `${(pos.cx / VB_W) * 100}%`, top: `${(pos.cy / VB_H) * 100}%`, width: '15.5%', aspectRatio: '1 / 1' }}
                    aria-hidden="true"
                  >
                    <div
                      className={`w-full h-full rounded-full bg-white border-2 flex flex-col items-center justify-center transition-all duration-300 group-hover:scale-105 ${
                        isActive ? 'border-[#00C4FF]/60 shadow-[0_12px_30px_rgba(0,196,255,0.18),0_3px_10px_rgba(15,23,42,0.05)]' : 'border-[#E2E8F0] shadow-[0_10px_24px_rgba(15,23,42,0.06)]'
                      }`}
                    >
                      <div className="w-8 h-8 lg:w-9 lg:h-9 rounded-xl flex items-center justify-center mb-0.5 transition-transform duration-300 group-hover:scale-110" style={{ backgroundColor: `${accent}14`, color: accent }}>
                        <Icon name={s.icon || STEP_ICONS[idx]} size={16} strokeWidth={2} />
                      </div>
                      <span className="font-mono text-[9px] lg:text-[10px] font-bold text-[#6C7787] tracking-wider">{t('home.step_short', { n: nn(idx + 1) })}</span>
                    </div>
                  </div>
                  <div
                    data-motion={idx % 2 === 0 ? 'text-from-right' : 'text-from-left'}
                    data-motion-trigger="[data-how-stage]"
                    className={`absolute z-10 -translate-y-1/2 w-[55%] ${pos.left ? 'text-right pr-2' : 'text-left pl-2'}`}
                    style={{ top: `${(pos.cy / VB_H) * 100}%`, left: pos.left ? undefined : '10.5%', right: pos.left ? '10.5%' : undefined }}
                  >
                    <div className={`inline-flex items-center gap-1.5 mb-1 ${pos.left ? 'flex-row-reverse' : 'flex-row'}`}>
                      <span className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded-full border ${STEP_BADGES[idx]}`}>
                        {nn(idx + 1)} · {t('home.step_of', { n: idx + 1, count })}
                      </span>
                      {s.tagline && <span className="text-[10px] font-semibold uppercase tracking-wider text-[#6C7787]">{s.tagline}</span>}
                    </div>
                    <h3 className="text-base lg:text-[19px] font-bold text-[#0B132B] tracking-tight group-hover:text-[#0088CC] transition-colors leading-snug">{s.title}</h3>
                    {s.description && <p className="mt-1 text-[11px] lg:text-[12px] text-[#64748B] leading-relaxed max-w-[320px] inline-block">{s.description}</p>}
                  </div>
                </li>
              )
            })}
          </ol>
        </div>

        {/* Mobile: vertical step flow */}
        <ol className="md:hidden relative ml-2.5 pl-5 border-l-2 border-[#00C4FF]/45 space-y-4">
          {steps.map((s, idx) => {
            const accent = STEP_ACCENTS[idx]
            return (
              <li key={s.title} data-motion="mobile-card" className="relative rounded-[18px] bg-white border border-[#E2E8F0] p-4 shadow-[0_4px_18px_rgba(15,23,42,0.03)]">
                <span className="absolute -left-[27px] top-6 w-3 h-3 rounded-full bg-[#00C4FF] border-2 border-white ring-4 ring-[#00C4FF]/15" aria-hidden="true" />
                <div className="flex items-center justify-between gap-2.5 mb-2.5">
                  <div className="flex items-center gap-2">
                    <span className="w-8 h-8 rounded-full border border-[#E2E8F0] flex items-center justify-center" style={{ backgroundColor: `${accent}14`, color: accent }} aria-hidden="true">
                      <Icon name={s.icon || STEP_ICONS[idx]} size={14} strokeWidth={2} />
                    </span>
                    <div>
                      {s.tagline && <span className="text-[9.5px] font-semibold uppercase tracking-wider text-[#6C7787] block">{s.tagline}</span>}
                      <h3 className="text-[15px] font-bold text-[#0B132B] leading-tight">{s.title}</h3>
                    </div>
                  </div>
                  <span className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded-full border ${STEP_BADGES[idx]}`}>{nn(idx + 1)}</span>
                </div>
                {s.description && <p className="text-[12px] text-[#64748B] leading-relaxed">{s.description}</p>}
                <div className="mt-2.5 pt-2 border-t border-[#E2E8F0]/70 flex items-center justify-between text-[10.5px] font-medium text-[#6C7787]">
                  <span>{t('home.step_of', { n: idx + 1, count })}</span>
                  <span className="w-1.5 h-1.5 rounded-full bg-[#00C4FF]" aria-hidden="true" />
                </div>
              </li>
            )
          })}
        </ol>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* FAQ explorer                                                        */
/* ------------------------------------------------------------------ */

/** Direct port of the reference FAQ section (sticky intro column, help card, accordion deck). */
export function FaqExplorer({ faqs, section }: { faqs: FAQ[]; section?: PageSection }) {
  const t = useUiText()
  const ALL = '__all__'
  const [query, setQuery] = useState('')
  const [cat, setCat] = useState(ALL)
  // undefined = not chosen yet: the first question is open by default once FAQs load.
  const [chosen, setOpen] = useState<number | null | undefined>(undefined)
  const open = chosen === undefined ? (faqs[0]?.id ?? null) : chosen
  const cats = useMemo(() => [ALL, ...Array.from(new Set(faqs.map((f) => f.category).filter(Boolean)))], [faqs, ALL])
  const q = query.trim().toLowerCase()
  const shown = faqs.filter((f) => (cat === ALL || f.category === cat) && (!q || `${f.question} ${f.answer} ${f.category}`.toLowerCase().includes(q)))
  if (!faqs.length) return null
  const card: ListItem | undefined = section?.items?.[0]
  return (
    <section id="faq" aria-labelledby="faq-heading" className="py-10 sm:py-16 bg-white relative overflow-x-clip border-t border-[#E2E8F0]">
      <div aria-hidden="true" className="absolute inset-0 pointer-events-none opacity-30" style={{ backgroundImage: 'radial-gradient(#CBD5E1 1px, transparent 1px)', backgroundSize: '24px 24px' }} />
      <div aria-hidden="true" className="absolute top-12 right-[-100px] w-[360px] h-[360px] rounded-full pointer-events-none opacity-25 blur-3xl" style={{ background: 'radial-gradient(circle, rgba(0, 196, 255, 0.15) 0%, transparent 70%)' }} />
      <div className="relative z-10 w-full max-w-[1060px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          <div data-motion="fade-up" className="lg:col-span-5 lg:sticky lg:top-24 space-y-4 sm:space-y-5">
            <SectionHeading
              id="faq-heading"
              align="left"
              className="mb-0 sm:mb-0 lg:mb-0"
              eyebrow={section?.eyebrow || t('default.faq_eyebrow')}
              title={section?.title || t('default.faq_title')}
              highlight={section?.title ? section.highlight : 'questions.'}
              description={section?.body}
              animate={false}
            />
            <label className="relative block max-w-sm">
              <span className="sr-only">{t('faq.search_label')}</span>
              <Icon name="search" size={14} strokeWidth={2} className="text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('faq.search_placeholder')}
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] focus:border-[#00C4FF] focus:bg-white focus:outline-none text-xs sm:text-[13px] text-[#0B132B] placeholder:text-[#64748B] transition-all"
              />
            </label>
            {cats.length > 2 && (
              <div className="flex flex-wrap gap-1.5 max-w-sm" role="group" aria-label={t('faq.filter_label')}>
                {cats.map((c) => {
                  const sel = cat === c
                  return (
                    <button
                      key={c}
                      type="button"
                      aria-pressed={sel}
                      onClick={() => {
                        setCat(c)
                        const first = faqs.find((f) => c === ALL || f.category === c)
                        setOpen(first?.id ?? null)
                      }}
                      className={`px-3 py-1 rounded-full text-[11px] font-semibold border transition-all cursor-pointer ${
                        sel ? 'bg-[#0B132B] text-white border-[#0B132B] shadow-[0_1px_2px_rgba(0,0,0,0.05)]' : 'bg-[#F8FAFC] text-[#64748B] border-[#E2E8F0] hover:border-[#00C4FF]/60 hover:text-[#0B132B]'
                      }`}
                    >
                      {c === ALL ? t('faq.all_topics') : c}
                    </button>
                  )
                })}
              </div>
            )}
            {section?.cta_label && (
              <div className="rounded-2xl bg-gradient-to-br from-[#0B132B] to-[#132145] p-4 sm:p-5 text-white shadow-[0_16px_36px_rgba(11,19,43,0.12)] max-w-sm relative overflow-hidden">
                <div aria-hidden="true" className="absolute -right-6 -top-6 w-24 h-24 rounded-full bg-[#00C4FF]/20 blur-xl pointer-events-none" />
                <div className="relative z-10">
                  <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-[#00D4FF] mb-1.5">
                    <Icon name="message" size={12} strokeWidth={2} />
                    {section.note || t('faq.card_eyebrow')}
                  </div>
                  {card?.title && <p className="text-[13.5px] font-bold leading-snug mb-1">{card.title}</p>}
                  {card?.description && <p className="text-[11px] text-slate-300 leading-relaxed mb-3">{card.description}</p>}
                  <SmartLink
                    to={section.cta_url || '/contact'}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full tq-gradient-bg text-white text-[11px] font-bold shadow-[0_1px_3px_rgba(0,0,0,0.1)] hover:shadow-[0_4px_6px_rgba(0,196,255,0.3)] hover:-translate-y-0.5 transition-all cursor-pointer"
                  >
                    <span>{section.cta_label}</span>
                    <Icon name="arrowRight" size={12} strokeWidth={2} />
                  </SmartLink>
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-7">
            <div className="rounded-[20px] sm:rounded-[24px] bg-[#F8FAFC]/90 border border-[#E2E8F0] p-2 sm:p-3 space-y-2 sm:space-y-2.5 shadow-[0_10px_30px_rgba(15,23,42,0.02)]">
              {shown.length === 0 ? (
                <div className="rounded-xl bg-white border border-[#E2E8F0] p-8 text-center">
                  <p className="text-xs sm:text-sm font-bold text-[#0B132B] mb-1">{t('faq.no_results_title')}</p>
                  <p className="text-[11px] text-[#64748B] mb-3">{t('faq.no_results_body')}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('')
                      setCat(ALL)
                      setOpen(undefined)
                    }}
                    className="px-3.5 py-1.5 rounded-full bg-[#E0F7FF] text-[#007DBC] text-[11px] font-bold hover:bg-[#0088CC] hover:text-white transition-colors cursor-pointer"
                  >
                    {t('faq.reset')}
                  </button>
                </div>
              ) : (
                shown.map((f, i) => {
                  const isOpen = open === f.id
                  return (
                    <div
                      key={f.id}
                      className={`relative rounded-[14px] sm:rounded-[16px] border transition-all duration-300 overflow-hidden ${
                        isOpen ? 'bg-white border-[#00C4FF]/55 shadow-[0_10px_28px_rgba(0,136,204,0.07)]' : 'bg-white/75 border-[#E2E8F0]/90 hover:bg-white hover:border-[#00C4FF]/35'
                      }`}
                    >
                      <div aria-hidden="true" className={`absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-r-full bg-gradient-to-b from-[#00D4FF] to-[#0088CC] transition-opacity duration-300 ${isOpen ? 'opacity-100' : 'opacity-0'}`} />
                      <h3>
                        <button
                          type="button"
                          id={`faq-q-${f.id}`}
                          aria-expanded={isOpen}
                          aria-controls={`faq-a-${f.id}`}
                          onClick={() => setOpen(isOpen ? null : f.id)}
                          className="w-full text-left px-4 py-3 sm:px-5 sm:py-3.5 flex items-start sm:items-center justify-between gap-3 cursor-pointer group"
                        >
                          <span className="flex items-start gap-3 sm:gap-3.5 pr-1">
                            <span
                              aria-hidden="true"
                              className={`mt-0.5 sm:mt-0 w-7 h-7 rounded-lg font-mono text-[11px] font-bold flex items-center justify-center shrink-0 transition-colors ${
                                isOpen ? 'bg-[#E0F7FF] text-[#007DBC]' : 'bg-[#F1F5F9] text-[#64748B] group-hover:text-[#0B132B]'
                              }`}
                            >
                              {nn(i + 1)}
                            </span>
                            <span className="block">
                              {f.category && (
                                <span className={`inline-block text-[9px] font-mono font-bold uppercase tracking-wider mb-0.5 transition-colors ${isOpen ? 'text-[#007DBC]' : 'text-[#64748B]'}`}>{f.category}</span>
                              )}
                              <span className={`block text-[13.5px] sm:text-[14.5px] font-bold tracking-tight leading-snug transition-colors ${isOpen ? 'text-[#0B132B]' : 'text-[#1E293B] group-hover:text-[#0088CC]'}`}>{f.question}</span>
                            </span>
                          </span>
                          <span
                            aria-hidden="true"
                            className={`mt-0.5 sm:mt-0 w-[26px] h-[26px] rounded-full flex items-center justify-center shrink-0 border transition-all duration-300 ${
                              isOpen ? 'bg-[#0B132B] border-[#0B132B] text-white rotate-45' : 'bg-white border-[#E2E8F0] text-[#64748B] group-hover:border-[#00C4FF] group-hover:text-[#0088CC]'
                            }`}
                          >
                            <Icon name="plus" size={14} strokeWidth={2} />
                          </span>
                        </button>
                      </h3>
                      <div id={`faq-a-${f.id}`} role="region" aria-labelledby={`faq-q-${f.id}`} className={`grid transition-all duration-300 ease-in-out ${isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
                        <div className="overflow-hidden">
                          <div className="px-4 pb-3.5 sm:px-5 sm:pb-4 pl-4 sm:pl-[58px]">
                            <div className="pt-2.5 border-t border-[#E2E8F0]/75 text-[12px] sm:text-[12.5px] text-[#64748B] leading-relaxed whitespace-pre-line">{f.answer}</div>
                          </div>
                        </div>
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

export { Highlight }
