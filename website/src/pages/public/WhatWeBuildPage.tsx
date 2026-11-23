import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'

import { CtaBand, NumberedList, PageHero, RichText, SectionHeader, TagList, sec } from '../../components/content/blocks'
import { MediaImage, ProjectCard } from '../../components/content/cards'
import { Seo } from '../../components/layout/Seo'
import { Reveal } from '../../components/motion/Reveal'
import { LinkButton } from '../../components/ui/Button'
import { AccordionItem, TabPanel, Tabs } from '../../components/ui/Disclosure'
import { Icon } from '../../components/ui/Icon'
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/States'
import { useMediaQuery, useReducedMotion } from '../../lib/hooks'
import { useServices } from '../../lib/queries'
import type { ProjectSummary, Service } from '../../lib/types'
import { contactHref, projectTypeForService } from '../../lib/contact'
import { usePageContent } from './usePageContent'

/** Everything about one service: description, deliverables, technologies, related work. */
function ServiceBody({ s }: { s: Service }) {
  return (
    <div className="space-y-9">
      {s.image && (
        <div className="overflow-hidden rounded-[var(--radius-lg)] border border-line">
          <MediaImage media={s.image} className="aspect-[16/8] w-full object-cover" />
        </div>
      )}
      <RichText text={s.description} className="text-[1rem] leading-relaxed text-ink-2" />
      {s.deliverables.length > 0 && (
        <div>
          <h4 className="text-xs font-semibold tracking-[0.16em] text-ocean-light uppercase">What you get</h4>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {s.deliverables.map((d) => (
              <li key={d.title} className="flex gap-3.5 rounded-[var(--radius-md)] border border-line bg-canvas/40 p-4">
                <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
                  <Icon name="check" size={12} strokeWidth={2.2} />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-ink">{d.title}</span>
                  {d.description && <span className="mt-1 block text-sm leading-relaxed text-ink-2">{d.description}</span>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {s.technologies.length > 0 && (
        <div>
          <h4 className="text-xs font-semibold tracking-[0.16em] text-ocean-light uppercase">Technologies</h4>
          <TagList items={s.technologies} label="Technologies" className="mt-4" />
        </div>
      )}
      {s.related_projects.length > 0 && (
        <div className="grid gap-5 sm:grid-cols-2">
          {s.related_projects.slice(0, 2).map((p) => (
            <ProjectCard key={p.id} project={p} />
          ))}
        </div>
      )}
      <LinkButton to={contactHref({ topic: 'project', type: projectTypeForService(s.icon) })} variant="secondary" size="sm" icon="arrowRight" className="h-auto! min-h-10 py-2.5 text-left whitespace-normal!">
        Talk to us about {s.title}
      </LinkButton>
    </div>
  )
}

/**
 * Service explorer: vertical tabs on desktop, accordion on mobile. The URL hash
 * (/what-we-build#web-development) selects a service, so links from the home
 * page and project pages land on the right one.
 */
function ServiceExplorer({ services }: { services: Service[] }) {
  const { hash } = useLocation()
  const desktop = useMediaQuery('(min-width: 1024px)', true)
  const reduced = useReducedMotion()
  const fromHash = services.find((s) => `#${s.slug}` === hash)?.slug
  const [active, setActive] = useState<string>(fromHash ?? services[0]?.slug ?? '')
  const [openMobile, setOpenMobile] = useState<string | null>(fromHash ?? services[0]?.slug ?? null)

  useEffect(() => {
    if (!fromHash) return
    setActive(fromHash)
    setOpenMobile(fromHash)
    // Data may arrive after the layout's hash scroll, so scroll once the target exists.
    requestAnimationFrame(() => document.getElementById(desktop ? 'explorer' : fromHash)?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' }))
  }, [fromHash, desktop, reduced])

  const select = (slug: string) => {
    setActive(slug)
    window.history.replaceState(null, '', `#${slug}`)
  }

  if (!desktop) {
    return (
      <div className="border-b border-line">
        {services.map((s, i) => (
          <AccordionItem
            key={s.id}
            id={s.slug}
            open={openMobile === s.slug}
            onToggle={() => setOpenMobile(openMobile === s.slug ? null : s.slug)}
            meta={
              <span className="flex size-9 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-accent-soft text-accent" aria-hidden="true">
                <Icon name={s.icon} size={18} />
              </span>
            }
            title={
              <>
                <span className="mr-2 font-display text-xs font-bold text-ink-3 tabular-nums">{String(i + 1).padStart(2, '0')}</span>
                {s.title}
              </>
            }
          >
            <p className="mb-6 text-[1rem] leading-relaxed text-ink">{s.summary}</p>
            <ServiceBody s={s} />
          </AccordionItem>
        ))}
      </div>
    )
  }

  const current = services.find((s) => s.slug === active) ?? services[0]
  return (
    <div id="explorer" className="grid scroll-mt-28 grid-cols-12 gap-10 xl:gap-12">
      <div className="col-span-4">
        <div className="sticky top-28">
          {/* hidden anchors keep #slug links valid on desktop */}
          {services.map((s) => (
            <span key={s.slug} id={s.slug} className="sr-only" />
          ))}
          <Tabs
            label="Services"
            orientation="vertical"
            value={current.slug}
            onChange={select}
            items={services.map((s) => ({
              id: s.slug,
              label: s.title,
              hint: s.summary,
              meta: (
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-accent-soft text-accent" aria-hidden="true">
                  <Icon name={s.icon} size={16} />
                </span>
              ),
            }))}
          />
        </div>
      </div>
      <div className="col-span-8">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={current.slug}
            initial={reduced ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? undefined : { opacity: 0, y: -6 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          >
            <TabPanel id={current.slug} className="surface p-8 xl:p-10">
              <div className="flex items-start justify-between gap-8 border-b border-line pb-8">
                <div>
                  <span className="font-display text-xs font-bold text-accent tabular-nums">
                    {String(services.indexOf(current) + 1).padStart(2, '0')} / {String(services.length).padStart(2, '0')}
                  </span>
                  <h3 className="mt-3 text-display-sm">{current.title}</h3>
                  <p className="mt-3 max-w-xl text-lead text-ink-2">{current.summary}</p>
                </div>
                <span className="flex size-12 shrink-0 items-center justify-center rounded-[var(--radius-lg)] bg-accent text-on-accent" aria-hidden="true">
                  <Icon name={current.icon} size={22} />
                </span>
              </div>
              <div className="pt-8">
                <ServiceBody s={current} />
              </div>
            </TabPanel>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  )
}

export default function WhatWeBuildPage() {
  const { page, hero } = usePageContent('what-we-build')
  const services = useServices()
  const list = services.data ?? []
  const tech = sec(page, 'technologies')
  const method = sec(page, 'methodology')
  const overview = sec(page, 'overview')
  const related = sec(page, 'related_projects')
  const relatedProjects = Array.from(new Map(list.flatMap((s) => s.related_projects).map((p): [number, ProjectSummary] => [p.id, p])).values()).slice(0, 4)

  return (
    <>
      <Seo title={hero.seo_title || hero.title} description={hero.seo_description || hero.hero_subtitle} />

      <PageHero
        eyebrow={hero.hero_eyebrow}
        title={hero.hero_title}
        subtitle={hero.hero_subtitle}
        scene="build"
        actions={
          <>
            <LinkButton to={hero.hero_cta_url || '/contact'} icon="arrowUpRight" size="lg" magnetic>
              {hero.hero_cta_label || 'Discuss your project'}
            </LinkButton>
            <LinkButton to="#explorer" size="lg" variant="secondary">
              Explore services
            </LinkButton>
          </>
        }
        aside={
          list.length > 0 && (
            <ul className="flex flex-wrap gap-2" aria-label="Disciplines">
              {list.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.slug}`} className="inline-flex items-center gap-2 rounded-full border border-line bg-paper/60 px-3 py-1.5 text-xs text-ink-2 transition-colors hover:border-accent hover:text-accent">
                    <Icon name={s.icon} size={13} />
                    {s.title.replace(/ (Development|Solutions)$/, '')}
                  </a>
                </li>
              ))}
            </ul>
          )
        }
      />

      {/* Service explorer */}
      <section className="container-page section" aria-labelledby="overview-heading">
        <SectionHeader align="split" eyebrow={overview?.eyebrow ?? 'Overview'} title={overview?.title ?? 'Connected capabilities.'} body={overview?.body} id="overview-heading" />
        <div className="mt-12">
          {services.isLoading ? (
            <div className="grid gap-6 lg:grid-cols-12" role="status" aria-label="Loading services">
              <Skeleton className="h-96 lg:col-span-4" />
              <Skeleton className="h-96 lg:col-span-8" />
            </div>
          ) : services.isError ? (
            <ErrorState onRetry={() => services.refetch()} />
          ) : list.length ? (
            <ServiceExplorer services={list} />
          ) : (
            <EmptyState compact title="Services will be listed here." />
          )}
        </div>
      </section>

      {/* Toolkit + methodology side by side */}
      {(tech || method) && (
        <section className="section border-y border-line bg-mist/60" aria-label="Toolkit and methodology">
          <div className="container-page grid gap-14 lg:grid-cols-12 lg:gap-16">
            {tech && (
              <Reveal className="lg:col-span-5">
                <p className="eyebrow mb-4">{tech.eyebrow}</p>
                <h2 id="tech-heading" className="text-display-md">
                  {tech.title}
                </h2>
                {tech.body && <p className="mt-5 leading-relaxed text-ink-2">{tech.body}</p>}
                <ul className="mt-8 flex flex-wrap gap-2.5">
                  {tech.items.map((t) => (
                    <li key={t.title} className="inline-flex items-center gap-2 rounded-[var(--radius-md)] border border-line bg-paper px-3.5 py-2 font-display text-[0.9375rem] font-medium text-ink transition-colors hover:border-accent">
                      <span className="size-1.5 rounded-full bg-accent" aria-hidden="true" />
                      {t.title}
                    </li>
                  ))}
                </ul>
              </Reveal>
            )}
            {method && (
              <div className="lg:col-span-7">
                <SectionHeader eyebrow={method.eyebrow} title={method.title} body={method.body} id="method-heading" />
                <div className="mt-8">
                  <NumberedList items={method.items} columns={2} />
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Related work */}
      <section className="container-page section-sm" aria-labelledby="related-heading">
        {relatedProjects.length ? (
          <>
            <SectionHeader eyebrow={related?.eyebrow ?? 'In practice'} title={related?.title ?? 'Related work.'} id="related-heading" />
            <div className="mt-10 grid gap-6 md:grid-cols-2">
              {relatedProjects.map((p) => (
                <ProjectCard key={p.id} project={p} />
              ))}
            </div>
          </>
        ) : (
          <div className="grid gap-8 md:grid-cols-12 md:items-center md:gap-12">
            <div className="md:col-span-5">
              <p className="eyebrow mb-4">{related?.eyebrow ?? 'In practice'}</p>
              <h2 id="related-heading" className="text-display-sm">
                {related?.title ?? 'Related work.'}
              </h2>
            </div>
            <div className="md:col-span-7">
              <EmptyState compact align="left" title="Related projects will appear here." body={related?.body} />
            </div>
          </div>
        )}
      </section>

      <CtaBand section={sec(page, 'cta')} variant="quiet" />
    </>
  )
}
