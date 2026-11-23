import { useGSAP } from '@gsap/react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useRef } from 'react'
import { Link } from 'react-router-dom'

import { CtaBand, RichText, SectionHeader, sec } from '../../components/content/blocks'
import { WorkRow, kindStyle, lifecycleTone } from '../../components/content/cards'
import { Seo } from '../../components/layout/Seo'
import { Reveal } from '../../components/motion/Reveal'
import { SplitHeading } from '../../components/motion/SplitHeading'
import { SceneFrame } from '../../components/three/SceneFrame'
import { LinkButton, TextLink } from '../../components/ui/Button'
import { Icon } from '../../components/ui/Icon'
import { Badge, EmptyState, Skeleton } from '../../components/ui/States'
import { useReducedMotion } from '../../lib/hooks'
import type { PageSection, ProductSummary, ProjectSummary, Service } from '../../lib/types'
import { usePageContent } from './usePageContent'

gsap.registerPlugin(ScrollTrigger, useGSAP)

/**
 * First-viewport routes for the four kinds of visitor, so nobody has to work
 * out where to go: clients, product users, people evaluating the work, and
 * job seekers.
 */
const START_ROUTES = [
  { to: '/what-we-build', icon: 'software', title: 'I have a project in mind', text: 'What we build and how we work' },
  { to: '/products', icon: 'product', title: 'I’m looking for a product', text: 'Software we make and maintain' },
  { to: '/projects', icon: 'folder', title: 'I want to see your work', text: 'Client, internal and experimental projects' },
  { to: '/careers', icon: 'users', title: 'I’d like to work here', text: 'Open roles and general applications' },
] as const

function StartHere() {
  return (
    <nav aria-labelledby="start-here-heading">
      <h2 id="start-here-heading" className="mb-3.5 text-sm font-semibold text-ink">
        Where would you like to start?
      </h2>
      <ul className="grid gap-px overflow-hidden rounded-[var(--radius-xl)] border border-line bg-line shadow-[var(--shadow-xs)] sm:grid-cols-2 lg:grid-cols-4">
        {START_ROUTES.map((r) => (
          <li key={r.to} className="bg-paper">
            <Link to={r.to} className="group flex h-full min-h-[4.5rem] items-center gap-4 p-4 transition-colors hover:bg-raised sm:p-5">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] border border-line bg-paper text-accent transition-colors duration-300 group-hover:border-accent group-hover:bg-accent group-hover:text-on-accent" aria-hidden="true">
                <Icon name={r.icon} size={18} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-display text-[0.9375rem] leading-snug font-semibold tracking-tight text-ink">{r.title}</span>
                <span className="mt-0.5 block text-[0.8125rem] leading-snug text-ink-2">{r.text}</span>
              </span>
              <Icon name="arrowRight" size={16} className="shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5 group-hover:text-accent" />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}

function IdentityCard({ s, to }: { s?: PageSection; to: string }) {
  if (!s) return null
  return (
    <Reveal className="surface flex h-full flex-col p-7 md:p-8">
      <p className="text-[0.6875rem] font-semibold tracking-[0.16em] text-ocean-light uppercase">{s.eyebrow}</p>
      <h3 className="mt-4 text-[1.25rem] leading-snug font-semibold tracking-tight">{s.title}</h3>
      {s.body && <p className="mt-3 text-[0.9375rem] leading-relaxed text-ink-2">{s.body}</p>}
      {s.items.length > 0 && (
        <ul className="mt-6 space-y-3">
          {s.items.map((it) => (
            <li key={it.title} className="flex items-center gap-3 text-sm font-medium text-ink">
              <span className="flex size-5 items-center justify-center rounded-full bg-accent-soft text-accent">
                <Icon name="check" size={12} strokeWidth={2.2} />
              </span>
              {it.title}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-auto pt-8">
        <TextLink to={s.cta_url || to}>{s.cta_label || 'Learn more'}</TextLink>
      </div>
    </Reveal>
  )
}

/**
 * Services as an editorial two-column list: icon, name and the CMS summary on
 * fine dividers, each row linking to that service on What We Build. Rows read
 * column by column on desktop, so the CMS display order is preserved.
 */
function ServiceList({ services }: { services: Service[] }) {
  return (
    <ul className="grid border-b border-line md:grid-flow-col md:grid-cols-2 md:gap-x-12 lg:gap-x-16" style={{ gridTemplateRows: `repeat(${Math.ceil(services.length / 2)}, auto)` }}>
      {services.map((s, i) => (
        <Reveal as="li" key={s.id} delay={(i % 4) * 0.04} className="border-t border-line">
          <Link to={`/what-we-build#${s.slug}`} className="group -mx-3 flex items-start gap-4 rounded-[var(--radius-md)] px-3 py-5 transition-colors hover:bg-raised/70 sm:gap-5 sm:py-6">
            <span
              className="flex size-11 shrink-0 items-center justify-center rounded-[var(--radius-md)] border border-line bg-paper text-accent transition-colors duration-300 group-hover:border-accent group-hover:bg-accent group-hover:text-on-accent"
              aria-hidden="true"
            >
              <Icon name={s.icon} size={20} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-display text-[1.0625rem] leading-snug font-semibold tracking-tight text-ink transition-colors group-hover:text-accent">{s.title}</span>
              {s.summary && <span className="mt-1.5 line-clamp-2 block text-sm leading-relaxed text-ink-2">{s.summary}</span>}
            </span>
            <Icon name="arrowRight" size={17} className="mt-1 shrink-0 text-ink-3 transition-all duration-300 group-hover:translate-x-1 group-hover:text-accent" />
          </Link>
        </Reveal>
      ))}
    </ul>
  )
}

function WorkColumn({
  s,
  fallbackEyebrow,
  fallbackTitle,
  to,
  linkLabel,
  loading,
  children,
  empty,
}: {
  s?: PageSection
  fallbackEyebrow: string
  fallbackTitle: string
  to: string
  linkLabel: string
  loading: boolean
  children: React.ReactNode
  empty: React.ReactNode
}) {
  const id = `${to.slice(1)}-heading`
  return (
    <div aria-labelledby={id} role="region">
      <div className="mb-7 flex items-end justify-between gap-6">
        <div>
          <p className="eyebrow mb-3">{s?.eyebrow ?? fallbackEyebrow}</p>
          <h2 id={id} className="text-display-sm">
            {s?.title ?? fallbackTitle}
          </h2>
        </div>
        <TextLink to={to} className="shrink-0 pb-1">
          {linkLabel}
        </TextLink>
      </div>
      {loading ? (
        <div className="space-y-3" role="status" aria-label="Loading">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      ) : (
        children ?? empty
      )}
    </div>
  )
}

/** Process steps with a scroll-scrubbed progress line (GSAP ScrollTrigger). */
function Approach({ s }: { s?: PageSection }) {
  const ref = useRef<HTMLOListElement>(null)
  const reduced = useReducedMotion()
  useGSAP(
    () => {
      if (reduced || !ref.current) return
      gsap.fromTo('[data-progress]', { scaleY: 0 }, { scaleY: 1, ease: 'none', scrollTrigger: { trigger: ref.current, start: 'top 70%', end: 'bottom 55%', scrub: 0.6 } })
      gsap.utils.toArray<HTMLElement>('[data-step]').forEach((el) => {
        gsap.fromTo(el, { opacity: 0.55 },{ opacity: 1, scrollTrigger: { trigger: el, start: 'top 78%', end: 'top 62%', scrub: true } })
      })
    },
    { scope: ref, dependencies: [reduced, s?.items.length] },
  )
  if (!s) return null
  return (
    <div>
      <SectionHeader eyebrow={s.eyebrow} title={s.title} body={s.body} id="approach-heading" />
      <ol ref={ref} className="relative mt-10 space-y-2 pl-14">
        <span className="absolute top-2 bottom-2 left-[15px] w-px bg-line" aria-hidden="true" />
        <span data-progress className="absolute top-2 bottom-2 left-[15px] w-px origin-top bg-accent" aria-hidden="true" />
        {s.items.map((it, i) => (
          <li key={it.title} data-step className="relative py-4">
            <span className="absolute top-4 -left-14 flex size-[31px] items-center justify-center rounded-full border border-accent/60 bg-canvas font-display text-xs font-bold text-accent tabular-nums">
              {String(i + 1).padStart(2, '0')}
            </span>
            <h3 className="text-[1.0625rem] font-semibold tracking-tight">{it.title}</h3>
            <p className="mt-1.5 text-[0.9375rem] leading-relaxed text-ink-2">{it.description}</p>
          </li>
        ))}
      </ol>
    </div>
  )
}

export default function HomePage() {
  const { page, hero, isLoading } = usePageContent('home')
  const services = page?.services ?? []
  const products: ProductSummary[] = page?.featured_products ?? []
  const projects: ProjectSummary[] = page?.featured_projects ?? []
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
        jsonLd={{ '@context': 'https://schema.org', '@type': 'Organization', name: 'Tavqen Technology', url: typeof window !== 'undefined' ? window.location.origin : undefined, logo: typeof window !== 'undefined' ? `${window.location.origin}/brand/tavqen-icon-512.png` : undefined }}
      />

      {/* 1 — Hero: who we are, what we do, what makes us different, where to go next */}
      <section className="relative overflow-hidden pt-24 pb-12 md:pt-28 lg:pb-14" aria-labelledby="hero-heading">
        <div className="grid-lines pointer-events-none absolute inset-0 opacity-80 [mask-image:radial-gradient(ellipse_75%_70%_at_65%_40%,#000,transparent)]" aria-hidden="true" />
        <div className="hero-glow pointer-events-none absolute inset-0" aria-hidden="true" />
        <div className="container-page relative grid items-center gap-6 lg:min-h-[min(calc(100svh-16rem),620px)] lg:grid-cols-12 lg:gap-10">
          <div className="relative z-10 pt-8 lg:col-span-5 lg:pt-0">
            <Reveal>
              <p className="eyebrow">{hero.hero_eyebrow}</p>
            </Reveal>
            <SplitHeading text={hero.hero_title} id="hero-heading" className="mt-6 max-w-[13ch] text-display-xl" />
            <Reveal delay={0.3}>
              <p className="mt-6 max-w-[30rem] text-lead text-ink-2">{hero.hero_subtitle}</p>
            </Reveal>
            <Reveal delay={0.4} className="mt-9 flex flex-wrap gap-3 sm:gap-4">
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
          <div className="relative h-[280px] sm:h-[420px] lg:col-span-7 lg:h-[min(calc(100svh-16rem),580px)]">
            <SceneFrame name="home" className="h-full w-full" />
          </div>
        </div>
        <Reveal delay={0.5} className="container-page relative z-10 mt-8 lg:mt-6">
          <StartHere />
        </Reveal>
      </section>

      {/* 2 — What we build: the CMS service records, right after the routes above */}
      <section className="container-page section pb-0" aria-labelledby="wwb-heading">
        <SectionHeader
          align="split"
          eyebrow={wwb?.eyebrow ?? 'What we build'}
          title={wwb?.title ?? 'A full range of digital capability.'}
          body={wwb?.body}
          id="wwb-heading"
          action={<TextLink to="/what-we-build">Explore all services</TextLink>}
        />
        <div className="mt-10 md:mt-12">
          {services.length > 0 ? (
            <ServiceList services={services} />
          ) : isLoading ? (
            <div className="grid gap-x-12 md:grid-cols-2" role="status" aria-label="Loading services">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="my-3 h-20" />
              ))}
            </div>
          ) : null}
        </div>
      </section>

      {/* 3 — Two disciplines, one standard */}
      <section className="container-page section" aria-labelledby="intro-heading">
        <div className="grid gap-10 lg:grid-cols-12 lg:gap-16">
          <Reveal className="lg:col-span-5">
            <p className="eyebrow mb-4">{intro?.eyebrow ?? 'Tavqen Technology'}</p>
            <h2 id="intro-heading" className="text-display-md">
              {intro?.title ?? 'Two disciplines. One standard of craft.'}
            </h2>
            <RichText text={intro?.body} className="mt-5 text-[1.0625rem] leading-relaxed text-ink-2" />
          </Reveal>
          <div className="grid gap-5 sm:grid-cols-2 lg:col-span-7">
            <IdentityCard s={sec(page, 'studio')} to="/what-we-build" />
            <IdentityCard s={sec(page, 'product_company')} to="/products" />
          </div>
        </div>
      </section>

      {/* 4 — Featured work: products and projects side by side */}
      <section className="section border-y border-line bg-mist/60" aria-label="Featured work">
        <div className="container-page grid gap-14 lg:grid-cols-2 lg:gap-16">
          <WorkColumn
            s={fp}
            fallbackEyebrow="Products"
            fallbackTitle="Tools we design and maintain."
            to="/products"
            linkLabel="View products"
            loading={isLoading}
            empty={<EmptyState align="left" title="Products are on the way." body={fp?.body} compact />}
          >
            {products.length > 0 ? (
              <ul className="space-y-3">
                {/* Real product records chosen in CMS → Home → featured_products, in that order (published only). */}
                {products.slice(0, 4).map((p) => (
                  <li key={p.id}>
                    <WorkRow
                      to={`/products/${p.slug}`}
                      title={p.name}
                      text={p.tagline || p.summary}
                      media={p.logo ?? p.cover}
                      badge={
                        <>
                          <Badge tone={lifecycleTone[p.lifecycle]}>{p.lifecycle_label}</Badge>
                          {p.category && <Badge tone="muted">{p.category.name}</Badge>}
                        </>
                      }
                      meta={p.platforms.slice(0, 2).join(' · ')}
                    />
                  </li>
                ))}
              </ul>
            ) : null}
          </WorkColumn>
          <WorkColumn
            s={fj}
            fallbackEyebrow="Projects"
            fallbackTitle="Selected work."
            to="/projects"
            linkLabel="All projects"
            loading={isLoading}
            empty={
              <EmptyState
                align="left"
                title="Case studies coming soon."
                body={fj?.body}
                compact
                action={
                  <LinkButton to="/contact" variant="secondary" size="sm">
                    Start a project
                  </LinkButton>
                }
              />
            }
          >
            {projects.length > 0 ? (
              <ul className="space-y-3">
                {projects.slice(0, 3).map((p) => (
                  <li key={p.id}>
                    <WorkRow to={`/projects/${p.slug}`} title={p.title} text={p.summary} media={p.cover} badge={<Badge tone={kindStyle[p.kind]?.tone ?? 'neutral'}>{p.kind_label}</Badge>} meta={p.year ? String(p.year) : undefined} />
                  </li>
                ))}
              </ul>
            ) : null}
          </WorkColumn>
        </div>
      </section>

      {/* 5 — How we work + technology foundations */}
      {(sec(page, 'approach') || capabilities) && (
        <section className="container-page section" aria-label="How we work">
          <div className="grid gap-14 lg:grid-cols-12 lg:gap-16">
            <div className="lg:col-span-5">
              <Approach s={sec(page, 'approach')} />
            </div>
            {capabilities && (
              <div className="lg:col-span-7">
                <SectionHeader eyebrow={capabilities.eyebrow} title={capabilities.title} body={capabilities.body} id="cap-heading" />
                <ul className="mt-10 grid overflow-hidden rounded-[var(--radius-xl)] border border-line bg-line sm:grid-cols-2" style={{ gap: 1 }}>
                  {capabilities.items.map((it, i) => (
                    <Reveal as="li" key={it.title} delay={i * 0.03} className="group bg-paper p-6 transition-colors duration-500 hover:bg-raised/60 md:p-7">
                      <div className="flex items-center gap-3">
                        <span className="h-4 w-[3px] rounded-full bg-accent transition-all duration-500 group-hover:h-5" aria-hidden="true" />
                        <h3 className="text-[1.0625rem] font-semibold tracking-tight">{it.title}</h3>
                      </div>
                      <p className="mt-2.5 text-sm leading-relaxed text-ink-2">{it.description}</p>
                    </Reveal>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 6 — Philosophy + closing call to action */}
      <CtaBand
        section={sec(page, 'cta')}
        aside={
          philosophy && (
            <div>
              <p className="eyebrow mb-4">{philosophy.eyebrow}</p>
              <p className="font-display text-[clamp(1.5rem,1.2rem+1.2vw,2.25rem)] leading-tight font-bold tracking-[-0.025em] text-ink">{philosophy.title}</p>
              {philosophy.body && <p className="mt-5 max-w-md text-[0.9375rem] leading-relaxed text-ink-2">{philosophy.body}</p>}
            </div>
          )
        }
      />
    </>
  )
}
