import { Link, useParams } from 'react-router-dom'

import { RichText } from '../../components/content/blocks'
import { MediaImage, ProjectCard } from '../../components/content/cards'
import { Gallery } from '../../components/content/Gallery'
import { Seo } from '../../components/layout/Seo'
import { ImageReveal, Reveal } from '../../components/motion/Reveal'
import { LinkButton } from '../../components/ui/Button'
import { Breadcrumbs } from '../../components/ui/Navigation'
import { Badge, ErrorState, Skeleton } from '../../components/ui/States'
import { contactHref } from '../../lib/contact'
import { useProject } from '../../lib/queries'
import NotFoundPage from './NotFoundPage'
import { PreviewBanner } from './PreviewBanner'

export default function ProjectDetailPage() {
  const { slug = '' } = useParams()
  const { data: p, isLoading, isError, error, refetch } = useProject(slug)

  if ((error as { status?: number } | null)?.status === 404) return <NotFoundPage />
  if (isError)
    return (
      <div className="container-page pt-32 pb-20">
        <ErrorState onRetry={() => refetch()} />
      </div>
    )
  if (isLoading || !p)
    return (
      <div className="container-page space-y-6 pt-32 pb-20" role="status" aria-label="Loading project">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-16 w-2/3" />
        <Skeleton className="aspect-[16/8] w-full rounded-3xl" />
      </div>
    )

  const meta: [string, React.ReactNode][] = [
    ['Type', p.kind_label],
    ['Stage', p.progress_label],
    ...(p.category ? ([['Category', p.category.name]] as [string, string][]) : []),
    ...(p.year ? ([['Year', String(p.year)]] as [string, string][]) : []),
    ...(p.client_name ? ([['Client', p.client_name]] as [string, string][]) : []),
  ]
  const narrative = [
    { title: 'The challenge', body: p.challenge },
    { title: 'Our approach', body: p.solution },
    { title: 'Results', body: p.results },
  ].filter((n) => n.body)

  return (
    <>
      <Seo title={p.seo_title || p.title} description={p.seo_description || p.summary} image={p.cover?.url} type="article" />
      <PreviewBanner status={p.status} />

      <section className="hero-pad hero-band relative overflow-hidden border-b border-line pb-12 md:pb-16">
        <div className="grid-lines pointer-events-none absolute inset-0 opacity-70 [mask-image:radial-gradient(ellipse_70%_90%_at_30%_0%,#000,transparent)]" aria-hidden="true" />
        <div className="container-page relative">
          <Breadcrumbs items={[{ label: 'Projects', to: '/projects' }, { label: p.title }]} />
          <Reveal className="mt-8 max-w-5xl">
            <div className="flex flex-wrap gap-2.5">
              <Badge>{p.kind_label}</Badge>
              {p.progress === 'in_development' && <Badge tone="warning">{p.progress_label}</Badge>}
            </div>
            <h1 className="mt-7 text-display-lg">{p.title}</h1>
            {p.summary && <p className="mt-6 max-w-3xl text-lead text-ink-2">{p.summary}</p>}
          </Reveal>
        </div>
      </section>

      {p.cover && (
        <section className="container-page mt-10 md:mt-12">
          <ImageReveal className="overflow-hidden rounded-[var(--radius-xl)]">
            <MediaImage media={p.cover} eager className="aspect-[16/8] w-full object-cover" />
          </ImageReveal>
        </section>
      )}

      <section className="container-page section-sm">
        <div className="grid gap-12 lg:grid-cols-12 lg:gap-16">
          <aside className="lg:col-span-4" aria-label="Project details">
            <div className="lg:sticky lg:top-28">
              <dl className="divide-y divide-line border-y border-line">
                {meta.map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-6 py-4 text-sm">
                    <dt className="text-ink-2">{k}</dt>
                    <dd className="text-right font-medium">{v}</dd>
                  </div>
                ))}
              </dl>
              {p.technologies.length > 0 && (
                <div className="mt-8">
                  <p className="text-xs font-semibold tracking-[0.12em] text-ink-3 uppercase">Technologies</p>
                  <ul className="mt-3.5 flex flex-wrap gap-2">
                    {p.technologies.map((t) => (
                      <li key={t} className="rounded-full border border-line px-3 py-1 text-xs">
                        {t}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {p.services.length > 0 && (
                <div className="mt-8">
                  <p className="text-xs font-semibold tracking-[0.12em] text-ink-3 uppercase">Services</p>
                  <ul className="mt-3.5 space-y-2.5 text-sm">
                    {p.services.map((s) => (
                      <li key={s.slug}>
                        <Link to={`/what-we-build#${s.slug}`} className="text-ink hover:text-accent">
                          {s.title}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="mt-10 flex flex-col gap-3">
                {p.live_url && (
                  <LinkButton to={p.live_url} icon="arrowUpRight">
                    View it live
                  </LinkButton>
                )}
                {p.repository_url && (
                  <LinkButton to={p.repository_url} variant="secondary" icon="external">
                    Source repository
                  </LinkButton>
                )}
              </div>
            </div>
          </aside>

          <div className="space-y-16 lg:col-span-8">
            {p.description && <RichText text={p.description} className="text-lead text-ink-2" />}
            {narrative.map((n) => (
              <Reveal key={n.title}>
                <h2 className="text-display-sm">{n.title}</h2>
                <RichText text={n.body} className="mt-5 text-[1.0625rem] leading-relaxed text-ink-2" />
              </Reveal>
            ))}
            {p.case_study && (
              <div className="surface p-7 md:p-10">
                <p className="eyebrow">Case study</p>
                <h2 className="mt-5 text-display-sm">{p.case_study.title}</h2>
                <RichText text={p.case_study.overview} className="mt-5 leading-relaxed text-ink-2" />
                {p.case_study.sections.map((s) => (
                  <div key={s.title} className="mt-10 border-t border-line pt-8">
                    <h3 className="text-lg font-semibold">{s.title}</h3>
                    <RichText text={s.description} className="mt-3 leading-relaxed text-ink-2" />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {p.gallery.length > 0 && (
        <section className="container-page pb-20" aria-labelledby="gallery-heading">
          <h2 id="gallery-heading" className="mb-8 text-display-sm">
            Gallery
          </h2>
          <Gallery items={p.gallery} title={p.title} />
        </section>
      )}

      {p.related.length > 0 && (
        <section className="container-page border-t border-line section-sm" aria-labelledby="related-heading">
          <h2 id="related-heading" className="text-display-sm">
            More projects
          </h2>
          <div className="mt-10 grid gap-6 md:grid-cols-3 lg:gap-7">
            {p.related.map((r) => (
              <ProjectCard key={r.id} project={r} />
            ))}
          </div>
        </section>
      )}
      {/* Next step for a visitor who liked what they read */}
      <section className="container-page pt-4 pb-20" aria-labelledby="next-heading">
        <div className="flex flex-col gap-6 border-t border-line pt-10 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 id="next-heading" className="text-[1.375rem] font-bold tracking-tight">
              Have a similar project in mind?
            </h2>
            <p className="mt-1.5 text-[0.9375rem] text-ink-2">Tell us what you want to build and we’ll get back to you.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <LinkButton to="/projects" variant="ghost" icon="arrowLeft">
              All projects
            </LinkButton>
            <LinkButton to={contactHref({ topic: 'project' })} icon="arrowRight">
              Start a project
            </LinkButton>
          </div>
        </div>
      </section>
    </>
  )
}
