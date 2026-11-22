import { NumberedList, RichText, SectionHeader, sec } from '../../components/content/blocks'
import { JobRow } from '../../components/content/cards'
import { ApplicationForm } from '../../components/forms/ApplicationForm'
import { Seo } from '../../components/layout/Seo'
import { Reveal } from '../../components/motion/Reveal'
import { SplitHeading } from '../../components/motion/SplitHeading'
import { SceneFrame } from '../../components/three/SceneFrame'
import { LinkButton } from '../../components/ui/Button'
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/States'
import { useJobs } from '../../lib/queries'
import { usePageContent } from './usePageContent'

export default function CareersPage() {
  const { page, hero } = usePageContent('careers')
  const jobs = useJobs()
  const all = jobs.data ?? []
  const roles = all.filter((j) => j.employment_type !== 'internship')
  const internships = all.filter((j) => j.employment_type === 'internship')
  const culture = sec(page, 'culture')
  const why = sec(page, 'why')
  const approach = sec(page, 'approach')
  const openings = sec(page, 'openings')
  const intern = sec(page, 'internships')
  const openApp = sec(page, 'open_application')

  return (
    <>
      <Seo title={hero.seo_title || hero.title} description={hero.seo_description || hero.hero_subtitle} />

      {/* Hero */}
      <section className="relative overflow-hidden pt-28 pb-8 md:pt-36" aria-labelledby="hero-heading">
        <div className="container-page grid items-center gap-6 lg:grid-cols-12">
          <div className="relative z-10 lg:col-span-6">
            <Reveal>
              <p className="eyebrow">{hero.hero_eyebrow}</p>
            </Reveal>
            <SplitHeading text={hero.hero_title} id="hero-heading" className="mt-7 text-display-xl" />
            <Reveal delay={0.3}>
              <p className="mt-7 max-w-lg text-lead text-ink-2">{hero.hero_subtitle}</p>
            </Reveal>
            <Reveal delay={0.4} className="mt-9 flex flex-wrap gap-3">
              <LinkButton to="#openings" size="lg" icon="arrowRight">
                {hero.hero_cta_label || 'View open positions'}
              </LinkButton>
              <LinkButton to="#apply" size="lg" variant="secondary">
                Open application
              </LinkButton>
            </Reveal>
          </div>
          <div className="relative h-[380px] sm:h-[460px] lg:col-span-6 lg:h-[600px]">
            <SceneFrame name="careers" className="h-full w-full" />
          </div>
        </div>
      </section>

      {/* Culture — large statement */}
      {culture && (
        <section className="container-page py-20 md:py-28" aria-labelledby="culture-heading">
          <div className="grid gap-8 md:grid-cols-12">
            <Reveal className="md:col-span-3">
              <p className="eyebrow">{culture.eyebrow}</p>
            </Reveal>
            <Reveal delay={0.05} className="md:col-span-9">
              <h2 id="culture-heading" className="text-display-lg max-w-[20ch]">
                {culture.title}
              </h2>
              <RichText text={culture.body} className="mt-6 max-w-2xl text-lead text-ink-2" />
            </Reveal>
          </div>
        </section>
      )}

      {/* Why Tavqen */}
      {why && (
        <section className="bg-mist/70 py-20 md:py-28" aria-labelledby="why-heading">
          <div className="container-page">
            <SectionHeader eyebrow={why.eyebrow} title={why.title} id="why-heading" />
            <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {why.items.map((it, i) => (
                <Reveal as="li" key={it.title} delay={i * 0.06} className="flex min-h-[220px] flex-col justify-between rounded-[var(--radius-xl)] border border-line bg-paper p-6">
                  <span className="flex size-10 items-center justify-center rounded-full bg-lavender font-display text-sm font-bold text-accent">{i + 1}</span>
                  <div>
                    <h3 className="text-lg font-semibold tracking-tight">{it.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-ink-2">{it.description}</p>
                  </div>
                </Reveal>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* Working approach */}
      {approach && (
        <section className="container-page py-20 md:py-28" aria-labelledby="approach-heading">
          <div className="grid gap-10 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <SectionHeader eyebrow={approach.eyebrow} title={approach.title} id="approach-heading" />
            </div>
            <div className="lg:col-span-8">
              <NumberedList items={approach.items} columns={3} />
            </div>
          </div>
        </section>
      )}

      {/* Open positions */}
      <section id="openings" className="container-page scroll-mt-24 py-16 md:py-24" aria-labelledby="openings-heading">
        <SectionHeader eyebrow={openings?.eyebrow ?? 'Open positions'} title={openings?.title ?? 'Current openings.'} id="openings-heading" />
        <div className="mt-10">
          {jobs.isLoading ? (
            <div className="space-y-4" role="status" aria-label="Loading openings">
              <Skeleton className="h-20" />
              <Skeleton className="h-20" />
            </div>
          ) : jobs.isError ? (
            <ErrorState onRetry={() => jobs.refetch()} />
          ) : roles.length ? (
            <ul className="border-b border-line">
              {roles.map((j) => (
                <JobRow key={j.id} job={j} />
              ))}
            </ul>
          ) : (
            <EmptyState
              compact
              title="No open positions right now."
              body={openings?.body ?? 'You’re welcome to send a general application below.'}
              action={
                <LinkButton to="#apply" variant="secondary" size="sm">
                  Send a general application
                </LinkButton>
              }
            />
          )}
        </div>
      </section>

      {/* Internships */}
      <section className="container-page pb-16 md:pb-24" aria-labelledby="intern-heading">
        <div className="grid gap-8 rounded-[28px] border border-line bg-paper p-8 md:grid-cols-12 md:p-12">
          <div className="md:col-span-5">
            <p className="eyebrow">{intern?.eyebrow ?? 'Internships'}</p>
            <h2 id="intern-heading" className="mt-5 text-display-sm">
              {intern?.title ?? 'Internship opportunities.'}
            </h2>
          </div>
          <div className="md:col-span-7">
            {internships.length ? (
              <ul className="border-b border-line">
                {internships.map((j) => (
                  <JobRow key={j.id} job={j} />
                ))}
              </ul>
            ) : (
              <p className="text-ink-2">{intern?.body ?? 'Internships are listed alongside other openings when available.'}</p>
            )}
          </div>
        </div>
      </section>

      {/* Open application */}
      <section id="apply" className="scroll-mt-24 bg-mist/70 py-20 md:py-28" aria-labelledby="apply-heading">
        <div className="container-page grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <div className="lg:sticky lg:top-28">
              <p className="eyebrow">{openApp?.eyebrow ?? 'Open application'}</p>
              <h2 id="apply-heading" className="mt-5 text-display-md">
                {openApp?.title ?? 'Don’t see the right role?'}
              </h2>
              <p className="mt-5 text-ink-2">{openApp?.body ?? 'Tell us about yourself and the kind of work you’d like to do.'}</p>
            </div>
          </div>
          <div className="lg:col-span-8">
            <ApplicationForm openings={all} />
          </div>
        </div>
      </section>
    </>
  )
}
