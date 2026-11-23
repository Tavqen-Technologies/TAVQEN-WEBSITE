import { PageHero, RichText, SectionHeader, sec } from '../../components/content/blocks'
import { JobRow } from '../../components/content/cards'
import { ApplicationForm } from '../../components/forms/ApplicationForm'
import { Seo } from '../../components/layout/Seo'
import { Reveal } from '../../components/motion/Reveal'
import { LinkButton } from '../../components/ui/Button'
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/States'
import { useJobs } from '../../lib/queries'
import { usePageContent } from './usePageContent'

/** How applying works — mirrors what the form actually asks for and what happens after. */
const APPLY_STEPS = [
  'Pick an open role, or leave it as a general application.',
  'Add your details, a short message and your résumé (PDF, DOC or DOCX, up to 5 MB).',
  'We review every application and get in touch if there’s a match.',
]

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
  const hasOpenings = all.length > 0
  const openingsLabel = hero.hero_cta_label || 'View open positions'

  return (
    <>
      <Seo title={hero.seo_title || hero.title} description={hero.seo_description || hero.hero_subtitle} />

      <PageHero
        eyebrow={hero.hero_eyebrow}
        title={hero.hero_title}
        subtitle={hero.hero_subtitle}
        scene="careers"
        actions={
          // Lead with what is actually available: open roles if there are any, otherwise the application form.
          jobs.isSuccess && !hasOpenings ? (
            <>
              <LinkButton to="#apply" size="lg" icon="arrowRight">
                Send an application
              </LinkButton>
              <LinkButton to="#openings" size="lg" variant="secondary">
                {openingsLabel}
              </LinkButton>
            </>
          ) : (
            <>
              <LinkButton to="#openings" size="lg" icon="arrowRight">
                {hasOpenings ? `${openingsLabel} (${all.length})` : openingsLabel}
              </LinkButton>
              <LinkButton to="#apply" size="lg" variant="secondary">
                Send a general application
              </LinkButton>
            </>
          )
        }
      />

      {/* Openings + internships — first, because that is what most visitors here are looking for */}
      <section id="openings" className="container-page section scroll-mt-24" aria-labelledby="openings-heading">
        <div className="grid gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-8">
            <SectionHeader eyebrow={openings?.eyebrow ?? 'Open positions'} title={openings?.title ?? 'Current openings.'} id="openings-heading" size="sm" />
            <div className="mt-7">
              {jobs.isLoading ? (
                <div className="space-y-3" role="status" aria-label="Loading openings">
                  <Skeleton className="h-20" />
                  <Skeleton className="h-20" />
                </div>
              ) : jobs.isError ? (
                <ErrorState onRetry={() => jobs.refetch()} />
              ) : roles.length ? (
                <ul className="space-y-3">
                  {roles.map((j) => (
                    <JobRow key={j.id} job={j} />
                  ))}
                </ul>
              ) : (
                <EmptyState
                  compact
                  align="left"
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
          </div>
          <aside className="lg:col-span-4" aria-labelledby="intern-heading">
            <div className="rounded-[var(--radius-xl)] border border-line bg-mist/60 p-7">
              <p className="eyebrow mb-4">{intern?.eyebrow ?? 'Internships'}</p>
              <h2 id="intern-heading" className="text-[1.25rem] font-bold tracking-tight">
                {intern?.title ?? 'Internship opportunities.'}
              </h2>
              {internships.length ? (
                <ul className="mt-5 space-y-3">
                  {internships.map((j) => (
                    <JobRow key={j.id} job={j} />
                  ))}
                </ul>
              ) : (
                <p className="mt-4 text-sm leading-relaxed text-ink-2">{intern?.body ?? 'Internships are listed alongside other openings when available.'}</p>
              )}
            </div>
          </aside>
        </div>
      </section>

      {/* Culture + why Tavqen + working approach */}
      {(culture || why || approach) && (
        <section className="section border-y border-line bg-mist/60" aria-labelledby="culture-heading">
          <div className="container-page">
            <div className="grid gap-12 lg:grid-cols-12 lg:gap-16">
              {culture && (
                <Reveal className="lg:col-span-5">
                  <p className="eyebrow mb-4">{culture.eyebrow}</p>
                  <h2 id="culture-heading" className="text-display-md">
                    {culture.title}
                  </h2>
                  <RichText text={culture.body} className="mt-5 text-[1.0625rem] leading-relaxed text-ink-2" />
                </Reveal>
              )}
              {why && (
                <div className="lg:col-span-7">
                  <h3 className="eyebrow mb-2" id="why-heading">
                    {why.eyebrow}
                    {why.title ? <span className="sr-only">: {why.title}</span> : null}
                  </h3>
                  {/* Plain list with dividers rather than another grid of cards */}
                  <ul className="grid gap-x-10 sm:grid-cols-2" aria-labelledby="why-heading">
                    {why.items.map((it, i) => (
                      <Reveal as="li" key={it.title} delay={i * 0.04} className="border-b border-line py-5">
                        <h4 className="text-[1.0625rem] font-semibold tracking-tight">{it.title}</h4>
                        {it.description && <p className="mt-1.5 text-sm leading-relaxed text-ink-2">{it.description}</p>}
                      </Reveal>
                    ))}
                  </ul>
                </div>
              )}
            </div>
            {approach && (
              <Reveal className="mt-14 grid gap-8 border-t border-line pt-10 md:grid-cols-12 md:gap-10">
                <div className="md:col-span-3">
                  <p className="eyebrow mb-3">{approach.eyebrow}</p>
                  <h2 className="text-[1.25rem] font-bold tracking-tight">{approach.title}</h2>
                </div>
                <ol className="grid gap-6 sm:grid-cols-3 sm:gap-8 md:col-span-9">
                  {approach.items.map((it) => (
                    <li key={it.title} className="border-l-2 border-accent/60 pl-5">
                      <h3 className="text-base font-semibold">{it.title}</h3>
                      {it.description && <p className="mt-1.5 text-sm leading-relaxed text-ink-2">{it.description}</p>}
                    </li>
                  ))}
                </ol>
              </Reveal>
            )}
          </div>
        </section>
      )}

      {/* Application */}
      <section id="apply" className="container-page section scroll-mt-20" aria-labelledby="apply-heading">
        <div className="grid gap-10 lg:grid-cols-12 lg:gap-16">
          <div className="lg:col-span-4">
            <div className="lg:sticky lg:top-28">
              <p className="eyebrow mb-4">{openApp?.eyebrow ?? 'Open application'}</p>
              <h2 id="apply-heading" className="text-display-md">
                {openApp?.title ?? 'Don’t see the right role?'}
              </h2>
              <p className="mt-5 leading-relaxed text-ink-2">{openApp?.body ?? 'Tell us about yourself and the kind of work you’d like to do.'}</p>
              <h3 className="mt-9 text-base font-semibold">How applying works</h3>
              <ol className="mt-4 space-y-3.5">
                {APPLY_STEPS.map((step, i) => (
                  <li key={step} className="flex gap-3.5 text-sm leading-relaxed text-ink-2">
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent-soft font-display text-xs font-bold text-accent">{i + 1}</span>
                    {step}
                  </li>
                ))}
              </ol>
              <p className="mt-6 text-xs text-ink-3">Your details are used for recruitment only.</p>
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
