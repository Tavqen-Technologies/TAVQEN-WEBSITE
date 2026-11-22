import { Link, useParams } from 'react-router-dom'

import { RichText } from '../../components/content/blocks'
import { MediaImage, ProjectCard } from '../../components/content/cards'
import { Gallery } from '../../components/content/Gallery'
import { Seo } from '../../components/layout/Seo'
import { ImageReveal, Reveal } from '../../components/motion/Reveal'
import { LinkButton } from '../../components/ui/Button'
import { Breadcrumbs } from '../../components/ui/Navigation'
import { Badge, ErrorState, Skeleton } from '../../components/ui/States'
import { useProject } from '../../lib/queries'
import NotFoundPage from './NotFoundPage'
import { PreviewBanner } from './PreviewBanner'

export default function ProjectDetailPage() {
  const { slug = '' } = useParams()
  const { data: p, isLoading, isError, error, refetch } = useProject(slug)

  if ((error as { status?: number } | null)?.status === 404) return <NotFoundPage />
  if (isError)
    return (
      <div className="container-page pt-40 pb-24">
        <ErrorState onRetry={() => refetch()} />
      </div>
    )
  if (isLoading || !p)
    return (
      <div className="container-page space-y-6 pt-40 pb-24" role="status" aria-label="Loading project">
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

      <section className="pt-32 md:pt-40">
        <div className="container-page">
          <Breadcrumbs items={[{ label: 'Projects', to: '/projects' }, { label: p.title }]} />
          <Reveal className="mt-10 max-w-5xl">
            <div className="flex flex-wrap gap-2">
              <Badge>{p.kind_label}</Badge>
              {p.progress === 'in_development' && <Badge tone="warning">{p.progress_label}</Badge>}
            </div>
            <h1 className="mt-6 text-display-xl">{p.title}</h1>
            {p.summary && <p className="mt-6 max-w-3xl text-lead text-ink-2">{p.summary}</p>}
          </Reveal>
        </div>
      </section>

      {p.cover && (
        <section className="container-page mt-14">
          <ImageReveal className="overflow-hidden rounded-[28px]">
            <MediaImage media={p.cover} eager className="aspect-[16/8] w-full object-cover" />
          </ImageReveal>
        </section>
      )}

      <section className="container-page py-16 md:py-24">
        <div className="grid gap-12 lg:grid-cols-12">
          <aside className="lg:col-span-4" aria-label="Project details">
            <div className="lg:sticky lg:top-28">
              <dl className="divide-y divide-line border-y border-line">
                {meta.map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 py-3.5 text-sm">
                    <dt className="text-ink-2">{k}</dt>
                    <dd className="text-right font-medium">{v}</dd>
                  </div>
                ))}
              </dl>
              {p.technologies.length > 0 && (
                <div className="mt-6">
                  <p className="text-xs font-semibold tracking-[0.12em] text-ink-3 uppercase">Technologies</p>
                  <ul className="mt-3 flex flex-wrap gap-1.5">
                    {p.technologies.map((t) => (
                      <li key={t} className="rounded-full border border-line px-3 py-1 text-xs">
                        {t}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {p.services.length > 0 && (
                <div className="mt-6">
                  <p className="text-xs font-semibold tracking-[0.12em] text-ink-3 uppercase">Services</p>
                  <ul className="mt-3 space-y-1.5 text-sm">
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
              <div className="mt-8 flex flex-col gap-2">
                {p.live_url && (
                  <LinkButton to={p.live_url} icon="arrowUpRight">
                    View live demonstration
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

          <div className="space-y-14 lg:col-span-8">
            {p.description && <RichText text={p.description} className="text-lead text-ink-2" />}
            {narrative.map((n) => (
              <Reveal key={n.title}>
                <h2 className="text-display-sm">{n.title}</h2>
                <RichText text={n.body} className="mt-4 text-[1.0625rem] leading-relaxed text-ink-2" />
              </Reveal>
            ))}
            {p.case_study && (
              <div className="rounded-[var(--radius-xl)] bg-mist p-8 md:p-10">
                <p className="eyebrow">Case study</p>
                <h2 className="mt-4 text-display-sm">{p.case_study.title}</h2>
                <RichText text={p.case_study.overview} className="mt-4 text-ink-2" />
                {p.case_study.sections.map((s) => (
                  <div key={s.title} className="mt-8 border-t border-line pt-6">
                    <h3 className="text-lg font-semibold">{s.title}</h3>
                    <RichText text={s.description} className="mt-2 text-ink-2" />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {p.gallery.length > 0 && (
        <section className="container-page pb-16" aria-labelledby="gallery-heading">
          <h2 id="gallery-heading" className="mb-8 text-display-sm">
            Gallery
          </h2>
          <Gallery items={p.gallery} title={p.title} />
        </section>
      )}

      {p.related.length > 0 && (
        <section className="container-page border-t border-line py-16 md:py-24" aria-labelledby="related-heading">
          <h2 id="related-heading" className="text-display-sm">
            More projects
          </h2>
          <div className="mt-10 grid gap-10 md:grid-cols-3">
            {p.related.map((r) => (
              <ProjectCard key={r.id} project={r} />
            ))}
          </div>
        </section>
      )}
      <div className="container-page pb-24">
        <LinkButton to="/projects" variant="secondary" icon="arrowLeft">
          All projects
        </LinkButton>
      </div>
    </>
  )
}
