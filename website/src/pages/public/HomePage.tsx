import { useGSAP } from '@gsap/react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { motion } from 'framer-motion'
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'

import { CtaBand, RichText, SectionHeader, sec } from '../../components/content/blocks'
import { ProductCard, ProjectCard } from '../../components/content/cards'
import { Seo } from '../../components/layout/Seo'
import { Reveal } from '../../components/motion/Reveal'
import { SplitHeading } from '../../components/motion/SplitHeading'
import { SceneFrame } from '../../components/three/SceneFrame'
import { LinkButton, TextLink } from '../../components/ui/Button'
import { Icon } from '../../components/ui/Icon'
import { CardSkeletons, EmptyState } from '../../components/ui/States'
import { useReducedMotion } from '../../lib/hooks'
import type { PageSection, Service } from '../../lib/types'
import { usePageContent } from './usePageContent'

gsap.registerPlugin(ScrollTrigger, useGSAP)

function Ticker({ words }: { words: string[] }) {
  const reduced = useReducedMotion()
  if (!words.length) return null
  const row = [...words, ...words]
  return (
    <div className="relative overflow-hidden border-y border-line py-5 [mask-image:linear-gradient(90deg,transparent,#000_10%,#000_90%,transparent)]" aria-hidden="true">
      <div className={`flex w-max gap-12 ${reduced ? '' : 'animate-[ticker_48s_linear_infinite]'}`}>
        {row.map((w, i) => (
          <span key={i} className="flex items-center gap-12 font-display text-xl font-semibold tracking-tight whitespace-nowrap text-ink-3">
            {w}
            <span className="size-1.5 rounded-full bg-accent/60" />
          </span>
        ))}
      </div>
    </div>
  )
}

function IdentityPanel({ s, tone, to }: { s?: PageSection; tone: 'light' | 'lavender'; to: string }) {
  if (!s) return null
  return (
    <Reveal
      className={`group relative flex h-full flex-col overflow-hidden rounded-[28px] border p-8 sm:p-10 md:p-12 ${
        tone === 'lavender' ? 'border-transparent bg-lavender' : 'border-line bg-paper'
      }`}
    >
      <p className="eyebrow">{s.eyebrow}</p>
      <h3 className="mt-6 text-display-md">{s.title}</h3>
      <p className="mt-5 max-w-md text-[1.0625rem] leading-relaxed text-ink-2">{s.body}</p>
      {s.items.length > 0 && (
        <ul className="mt-8 grid gap-px overflow-hidden rounded-[var(--radius-lg)] border border-line/70 bg-line/70 sm:grid-cols-2">
          {s.items.map((it) => (
            <li key={it.title} className={`flex items-center gap-3 px-4 py-3.5 text-sm font-medium ${tone === 'lavender' ? 'bg-[#F2EEFD]' : 'bg-paper'}`}>
              <Icon name="check" size={16} className="text-accent" />
              {it.title}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-auto pt-10">
        <TextLink to={s.cta_url || to}>{s.cta_label || 'Learn more'}</TextLink>
      </div>
    </Reveal>
  )
}

function ServiceIndex({ services }: { services: Service[] }) {
  const [active, setActive] = useState<number | null>(null)
  return (
    <ul className="border-b border-line" onMouseLeave={() => setActive(null)}>
      {services.map((s, i) => (
        <li key={s.id} className="border-t border-line">
          <Link
            to={`/what-we-build#${s.slug}`}
            onMouseEnter={() => setActive(i)}
            onFocus={() => setActive(i)}
            className="group grid grid-cols-[auto_1fr_auto] items-center gap-5 py-6 md:grid-cols-[64px_1fr_1.1fr_auto] md:gap-8"
          >
            <span className="font-display text-sm font-semibold text-ink-3 tabular-nums transition-colors group-hover:text-accent">{String(i + 1).padStart(2, '0')}</span>
            <span className="font-display text-[clamp(1.25rem,1rem+1vw,1.875rem)] font-semibold tracking-tight transition-transform duration-500 ease-[var(--ease-out-expo)] group-hover:translate-x-2">
              {s.title}
            </span>
            <motion.span
              className="hidden text-[0.9375rem] leading-relaxed text-ink-2 md:block"
              animate={{ opacity: active === null || active === i ? 1 : 0.35 }}
              transition={{ duration: 0.3 }}
            >
              {s.summary}
            </motion.span>
            <span className="inline-flex size-10 items-center justify-center rounded-full border border-line transition-all duration-500 group-hover:border-accent group-hover:bg-accent group-hover:text-white">
              <Icon name={s.icon} size={18} />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

/** Process steps with a scroll-scrubbed progress line (GSAP ScrollTrigger). */
function Approach({ s }: { s?: PageSection }) {
  const ref = useRef<HTMLDivElement>(null)
  const reduced = useReducedMotion()
  useGSAP(
    () => {
      if (reduced || !ref.current) return
      gsap.fromTo(
        '[data-progress]',
        { scaleX: 0 },
        { scaleX: 1, ease: 'none', scrollTrigger: { trigger: ref.current, start: 'top 75%', end: 'bottom 55%', scrub: 0.6 } },
      )
      gsap.utils.toArray<HTMLElement>('[data-step]').forEach((el, i) => {
        gsap.fromTo(el, { opacity: 0.25 }, { opacity: 1, scrollTrigger: { trigger: ref.current, start: `top+=${i * 60} 70%`, end: `top+=${i * 60 + 80} 60%`, scrub: true } })
      })
    },
    { scope: ref, dependencies: [reduced, s?.items.length] },
  )
  if (!s) return null
  return (
    <section className="container-page py-20 md:py-28" aria-labelledby="approach-heading">
      <SectionHeader eyebrow={s.eyebrow} title={s.title} body={s.body} id="approach-heading" />
      <div ref={ref} className="relative mt-14">
        <div className="absolute top-0 right-0 left-0 hidden h-px bg-line md:block" />
        <div data-progress className="absolute top-0 right-0 left-0 hidden h-px origin-left bg-accent md:block" />
        <ol className="grid gap-10 md:grid-cols-4 md:gap-8">
          {s.items.map((it, i) => (
            <li key={it.title} data-step className="relative md:pt-10">
              <span className="absolute top-[-5px] left-0 hidden size-[11px] rounded-full border-2 border-accent bg-canvas md:block" />
              <span className="font-display text-sm font-semibold text-accent">{String(i + 1).padStart(2, '0')}</span>
              <h3 className="mt-3 text-xl font-semibold tracking-tight">{it.title}</h3>
              <p className="mt-2 text-[0.9375rem] leading-relaxed text-ink-2">{it.description}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

export default function HomePage() {
  const { page, hero, isLoading } = usePageContent('home')
  const services = page?.services ?? []
  const products = page?.featured_products ?? []
  const projects = page?.featured_projects ?? []
  const intro = sec(page, 'intro')
  const capabilities = sec(page, 'capabilities')
  const philosophy = sec(page, 'philosophy')
  const wwb = sec(page, 'what_we_build')
  const fp = sec(page, 'featured_products')
  const fj = sec(page, 'featured_projects')

  return (
    <>
      <Seo
        title={hero.seo_title || undefined}
        description={hero.seo_description || hero.hero_subtitle}
        jsonLd={{ '@context': 'https://schema.org', '@type': 'Organization', name: 'Tavqen Technology', url: typeof window !== 'undefined' ? window.location.origin : undefined }}
      />

      {/* 1 — Hero */}
      <section className="relative min-h-[100svh] overflow-hidden pt-24 md:pt-28" aria-labelledby="hero-heading">
        <div className="grid-lines pointer-events-none absolute inset-0 opacity-50 [mask-image:radial-gradient(ellipse_70%_60%_at_70%_40%,#000,transparent)]" aria-hidden="true" />
        <div className="container-page relative grid min-h-[calc(100svh-7rem)] items-center gap-4 lg:grid-cols-12">
          <div className="relative z-10 pt-6 lg:col-span-7 lg:pt-0">
            <Reveal>
              <p className="eyebrow">{hero.hero_eyebrow}</p>
            </Reveal>
            <SplitHeading text={hero.hero_title} id="hero-heading" className="mt-7 max-w-[13ch] text-display-xl" />
            <Reveal delay={0.35}>
              <p className="mt-7 max-w-xl text-lead text-ink-2">{hero.hero_subtitle}</p>
            </Reveal>
            <Reveal delay={0.5} className="mt-10 flex flex-wrap gap-3">
              <LinkButton to={hero.hero_cta_url || '/contact'} size="lg" icon="arrowUpRight" magnetic>
                {hero.hero_cta_label || 'Start a project'}
              </LinkButton>
              {hero.hero_secondary_label && (
                <LinkButton to={hero.hero_secondary_url || '/products'} size="lg" variant="secondary">
                  {hero.hero_secondary_label}
                </LinkButton>
              )}
            </Reveal>
          </div>
          <div className="relative h-[46vh] min-h-[340px] lg:absolute lg:top-0 lg:right-[-4%] lg:bottom-0 lg:h-auto lg:w-[56%]">
            <SceneFrame name="home" className="h-full w-full" />
          </div>
        </div>
        <div className="relative z-10 mt-6">
          <Ticker words={services.map((s) => s.title)} />
        </div>
      </section>

      {/* 2 — Introduction */}
      {intro && (
        <section className="container-page py-24 md:py-36" aria-label="Introduction">
          <div className="grid gap-10 md:grid-cols-12">
            <Reveal className="md:col-span-3">
              <p className="eyebrow">{intro.eyebrow}</p>
            </Reveal>
            <div className="md:col-span-9">
              <Reveal>
                <h2 className="text-display-lg max-w-[18ch]">{intro.title}</h2>
              </Reveal>
              <Reveal delay={0.1}>
                <RichText text={intro.body} className="mt-8 max-w-2xl text-lead text-ink-2" />
              </Reveal>
            </div>
          </div>
        </section>
      )}

      {/* 3 & 4 — Two identities, equal weight */}
      <section className="container-page pb-20 md:pb-28" aria-label="Our two identities">
        <div className="grid gap-5 lg:grid-cols-2">
          <IdentityPanel s={sec(page, 'studio')} tone="light" to="/what-we-build" />
          <IdentityPanel s={sec(page, 'product_company')} tone="lavender" to="/products" />
        </div>
      </section>

      {/* 5 — What we build */}
      <section className="container-page py-20 md:py-28" aria-labelledby="wwb-heading">
        <SectionHeader
          align="split"
          eyebrow={wwb?.eyebrow ?? 'What we build'}
          title={wwb?.title ?? 'A full range of digital capability.'}
          body={wwb?.body}
          id="wwb-heading"
          action={<TextLink to="/what-we-build">All capabilities</TextLink>}
        />
        <div className="mt-14">{services.length > 0 ? <ServiceIndex services={services} /> : isLoading ? <CardSkeletons count={3} /> : null}</div>
      </section>

      {/* 6 — Featured products */}
      <section className="bg-mist/60 py-20 md:py-28" aria-labelledby="fp-heading">
        <div className="container-page">
          <SectionHeader align="split" eyebrow={fp?.eyebrow ?? 'Products'} title={fp?.title ?? 'Tools we design and maintain.'} id="fp-heading" action={<TextLink to="/products">View products</TextLink>} />
          <div className="mt-12">
            {isLoading ? (
              <CardSkeletons />
            ) : products.length ? (
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {products.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>
            ) : (
              <EmptyState title="Products are on the way." body={fp?.body} compact />
            )}
          </div>
        </div>
      </section>

      {/* 7 — Featured projects */}
      <section className="container-page py-20 md:py-28" aria-labelledby="fj-heading">
        <SectionHeader align="split" eyebrow={fj?.eyebrow ?? 'Projects'} title={fj?.title ?? 'Selected work.'} id="fj-heading" action={<TextLink to="/projects">All projects</TextLink>} />
        <div className="mt-12">
          {isLoading ? (
            <CardSkeletons count={2} />
          ) : projects.length ? (
            <div className="grid gap-x-8 gap-y-14 md:grid-cols-2">
              {projects.map((p, i) => (
                <Reveal key={p.id} delay={i * 0.08} className={i % 2 === 1 ? 'md:mt-24' : ''}>
                  <ProjectCard project={p} size="lg" />
                </Reveal>
              ))}
            </div>
          ) : (
            <EmptyState title="Case studies coming soon." body={fj?.body} compact action={<LinkButton to="/contact" variant="secondary" size="sm">Start a project</LinkButton>} />
          )}
        </div>
      </section>

      {/* 8 — Technology capabilities */}
      {capabilities && (
        <section className="container-page py-20 md:py-28" aria-labelledby="cap-heading">
          <SectionHeader eyebrow={capabilities.eyebrow} title={capabilities.title} body={capabilities.body} id="cap-heading" />
          <div className="mt-14 grid overflow-hidden rounded-[var(--radius-xl)] border border-line bg-line sm:grid-cols-2 lg:grid-cols-3" style={{ gap: 1 }}>
            {capabilities.items.map((it, i) => (
              <Reveal key={it.title} delay={i * 0.04} className="group bg-paper p-8 transition-colors duration-500 hover:bg-[#FDFCFF]">
                <span className="font-display text-xs font-semibold tracking-[0.14em] text-ink-3 uppercase">{String(i + 1).padStart(2, '0')}</span>
                <h3 className="mt-8 text-xl font-semibold tracking-tight">{it.title}</h3>
                <p className="mt-2 text-[0.9375rem] leading-relaxed text-ink-2">{it.description}</p>
                <span className="mt-6 block h-px w-8 bg-accent transition-all duration-500 group-hover:w-16" />
              </Reveal>
            ))}
          </div>
        </section>
      )}

      {/* 9 — Development approach */}
      <Approach s={sec(page, 'approach')} />

      {/* 10 — Philosophy */}
      {philosophy && (
        <section className="relative overflow-hidden py-24 md:py-36" aria-labelledby="philosophy-heading">
          <div className="container-page text-center">
            <Reveal>
              <p className="eyebrow justify-center">{philosophy.eyebrow}</p>
            </Reveal>
            <Reveal delay={0.05}>
              <h2 id="philosophy-heading" className="mx-auto mt-8 max-w-[20ch] text-display-lg">
                {philosophy.title}
              </h2>
            </Reveal>
            <Reveal delay={0.12}>
              <p className="mx-auto mt-8 max-w-2xl text-lead text-ink-2">{philosophy.body}</p>
            </Reveal>
          </div>
        </section>
      )}

      {/* 11 — CTA */}
      <CtaBand section={sec(page, 'cta')} />
    </>
  )
}
