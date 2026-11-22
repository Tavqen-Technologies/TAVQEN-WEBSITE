import { CtaBand, NumberedList, RichText, SectionHeader, sec } from '../../components/content/blocks'
import { MediaImage, ProjectCard } from '../../components/content/cards'
import { Seo } from '../../components/layout/Seo'
import { ImageReveal, Reveal } from '../../components/motion/Reveal'
import { SplitHeading } from '../../components/motion/SplitHeading'
import { SceneFrame } from '../../components/three/SceneFrame'
import { LinkButton } from '../../components/ui/Button'
import { Icon } from '../../components/ui/Icon'
import { CardSkeletons, EmptyState, ErrorState } from '../../components/ui/States'
import { useServices } from '../../lib/queries'
import type { ProjectSummary, Service } from '../../lib/types'
import { usePageContent } from './usePageContent'

function CapabilityGrid({ services }: { services: Service[] }) {
  // Bento rhythm: first and fifth cards span wider on large screens.
  const span = (i: number) => (i === 0 || i === 5 ? 'lg:col-span-2' : '')
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {services.map((s, i) => (
        <Reveal as="li" key={s.id} delay={(i % 4) * 0.05} className={span(i)}>
          <a
            href={`#${s.slug}`}
            className={`group flex h-full min-h-[220px] flex-col justify-between rounded-[var(--radius-xl)] border p-6 transition-all duration-500 hover:-translate-y-1 hover:shadow-[var(--shadow-lift)] ${
              i === 0 ? 'border-transparent bg-ink text-white' : 'border-line bg-paper'
            }`}
          >
            <div className="flex items-start justify-between">
              <span className={`inline-flex size-11 items-center justify-center rounded-xl ${i === 0 ? 'bg-accent text-white' : 'bg-lavender text-accent'}`}>
                <Icon name={s.icon} size={20} />
              </span>
              <span className={`font-display text-sm font-semibold tabular-nums ${i === 0 ? 'text-white/60' : 'text-ink-3'}`}>{String(i + 1).padStart(2, '0')}</span>
            </div>
            <div>
              <h3 className={`text-xl font-semibold tracking-tight ${i === 0 ? '!text-white' : ''}`}>{s.title}</h3>
              <p className={`mt-2 text-sm leading-relaxed ${i === 0 ? 'text-white/65' : 'text-ink-2'}`}>{s.summary}</p>
            </div>
          </a>
        </Reveal>
      ))}
    </ul>
  )
}

function ServiceDetail({ s, index }: { s: Service; index: number }) {
  return (
    <article id={s.slug} className="scroll-mt-28 border-t border-line py-16 md:py-24" aria-labelledby={`${s.slug}-title`}>
      <div className="grid gap-10 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <div className="lg:sticky lg:top-28">
            <Reveal>
              <span className="font-display text-sm font-semibold text-accent tabular-nums">{String(index + 1).padStart(2, '0')}</span>
              <h2 id={`${s.slug}-title`} className="mt-4 text-display-md">
                {s.title}
              </h2>
              <p className="mt-5 text-lead text-ink-2">{s.summary}</p>
            </Reveal>
          </div>
        </div>
        <div className="lg:col-span-7">
          {s.image && (
            <ImageReveal className="mb-10 overflow-hidden rounded-[var(--radius-xl)]">
              <MediaImage media={s.image} className="aspect-[16/10] w-full object-cover" />
            </ImageReveal>
          )}
          <Reveal>
            <RichText text={s.description} className="text-[1.0625rem] leading-relaxed text-ink-2" />
          </Reveal>
          {s.deliverables.length > 0 && (
            <Reveal className="mt-10">
              <h3 className="text-sm font-semibold tracking-[0.12em] text-ink-3 uppercase">What you get</h3>
              <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                {s.deliverables.map((d) => (
                  <li key={d.title} className="rounded-[var(--radius-md)] border border-line bg-paper p-4">
                    <p className="font-medium">{d.title}</p>
                    {d.description && <p className="mt-1 text-sm text-ink-2">{d.description}</p>}
                  </li>
                ))}
              </ul>
            </Reveal>
          )}
          {s.technologies.length > 0 && (
            <Reveal className="mt-10">
              <h3 className="text-sm font-semibold tracking-[0.12em] text-ink-3 uppercase">Technologies</h3>
              <ul className="mt-4 flex flex-wrap gap-2">
                {s.technologies.map((t) => (
                  <li key={t} className="rounded-full border border-line bg-paper px-3.5 py-1.5 text-sm text-ink">
                    {t}
                  </li>
                ))}
              </ul>
            </Reveal>
          )}
          {s.related_projects.length > 0 && (
            <div className="mt-12 grid gap-8 sm:grid-cols-2">
              {s.related_projects.slice(0, 2).map((p) => (
                <ProjectCard key={p.id} project={p} />
              ))}
            </div>
          )}
        </div>
      </div>
    </article>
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
  const relatedProjects = Array.from(
    new Map(list.flatMap((s) => s.related_projects).map((p): [number, ProjectSummary] => [p.id, p])).values(),
  ).slice(0, 4)

  return (
    <>
      <Seo title={hero.seo_title || hero.title} description={hero.seo_description || hero.hero_subtitle} />

      {/* Hero — stacked: centred statement above a wide capability lattice */}
      <section className="relative overflow-hidden pt-32 md:pt-40" aria-labelledby="hero-heading">
        <div className="container-page relative z-10 text-center">
          <Reveal>
            <p className="eyebrow justify-center">{hero.hero_eyebrow}</p>
          </Reveal>
          <SplitHeading text={hero.hero_title} id="hero-heading" className="mx-auto mt-7 max-w-[18ch] text-display-xl" />
          <Reveal delay={0.3}>
            <p className="mx-auto mt-7 max-w-2xl text-lead text-ink-2">{hero.hero_subtitle}</p>
          </Reveal>
          <Reveal delay={0.4} className="mt-9 flex justify-center">
            <LinkButton to={hero.hero_cta_url || '/contact'} icon="arrowUpRight" size="lg" magnetic>
              {hero.hero_cta_label || 'Discuss your project'}
            </LinkButton>
          </Reveal>
        </div>
        <div className="relative -mt-6 h-[44vh] min-h-[320px] md:h-[58vh]">
          <SceneFrame name="build" className="h-full w-full" />
        </div>
      </section>

      {/* Overview + capability grid */}
      <section className="container-page py-20 md:py-28" aria-labelledby="overview-heading">
        <SectionHeader align="split" eyebrow={overview?.eyebrow ?? 'Overview'} title={overview?.title ?? 'Connected capabilities.'} body={overview?.body} id="overview-heading" />
        <div className="mt-14">
          {services.isLoading ? <CardSkeletons count={4} /> : services.isError ? <ErrorState onRetry={() => services.refetch()} /> : <CapabilityGrid services={list} />}
        </div>
      </section>

      {/* Detailed service sections */}
      {list.length > 0 && (
        <section className="container-page" aria-label="Services in detail">
          {list.map((s, i) => (
            <ServiceDetail key={s.id} s={s} index={i} />
          ))}
        </section>
      )}

      {/* Technologies */}
      {tech && (
        <section className="bg-ink py-20 text-white md:py-28" aria-labelledby="tech-heading">
          <div className="container-page grid gap-12 lg:grid-cols-12">
            <Reveal className="lg:col-span-4">
              <p className="eyebrow !text-white/65">{tech.eyebrow}</p>
              <h2 id="tech-heading" className="mt-5 text-display-md !text-white">
                {tech.title}
              </h2>
              {tech.body && <p className="mt-4 text-white/60">{tech.body}</p>}
            </Reveal>
            <ul className="flex flex-wrap content-start gap-3 lg:col-span-8">
              {tech.items.map((t, i) => (
                <Reveal as="li" key={t.title} delay={i * 0.03}>
                  <span className="inline-flex items-center gap-2.5 rounded-full border border-white/15 px-5 py-2.5 font-display text-lg font-medium text-white/85 transition-colors hover:border-accent hover:text-white">
                    <span className="size-1.5 rounded-full bg-accent" />
                    {t.title}
                  </span>
                </Reveal>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* Methodology */}
      {method && (
        <section className="container-page py-20 md:py-28" aria-labelledby="method-heading">
          <SectionHeader eyebrow={method.eyebrow} title={method.title} body={method.body} id="method-heading" />
          <div className="mt-12">
            <NumberedList items={method.items} columns={3} />
          </div>
        </section>
      )}

      {/* Related projects */}
      <section className="container-page pb-8" aria-labelledby="related-heading">
        <SectionHeader eyebrow={related?.eyebrow ?? 'In practice'} title={related?.title ?? 'Related work.'} id="related-heading" />
        <div className="mt-10">
          {relatedProjects.length ? (
            <div className="grid gap-10 md:grid-cols-2">
              {relatedProjects.map((p) => (
                <ProjectCard key={p.id} project={p} />
              ))}
            </div>
          ) : (
            <EmptyState compact title="Related projects will appear here." body={related?.body} />
          )}
        </div>
      </section>

      <CtaBand section={sec(page, 'cta')} variant="lavender" />
    </>
  )
}
