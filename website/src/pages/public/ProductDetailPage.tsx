import { useParams } from 'react-router-dom'

import { RichText } from '../../components/content/blocks'
import { MediaImage, ProductCard, lifecycleTone } from '../../components/content/cards'
import { Gallery } from '../../components/content/Gallery'
import { Seo } from '../../components/layout/Seo'
import { ImageReveal, Reveal } from '../../components/motion/Reveal'
import { LinkButton } from '../../components/ui/Button'
import { Breadcrumbs } from '../../components/ui/Navigation'
import { Badge, ErrorState, Skeleton } from '../../components/ui/States'
import { useProduct } from '../../lib/queries'
import NotFoundPage from './NotFoundPage'
import { PreviewBanner } from './PreviewBanner'

const STATUS_NOTE: Record<string, string> = {
  in_development: 'This product is in development. Downloads will be published here when it is ready.',
  coming_soon: 'This product is coming soon. Official downloads will appear here at launch.',
  available: 'Official download links will appear here once verified.',
  discontinued: 'This product has been discontinued and is no longer offered for download.',
}

export default function ProductDetailPage() {
  const { slug = '' } = useParams()
  const { data: p, isLoading, isError, error, refetch } = useProduct(slug)

  if ((error as { status?: number } | null)?.status === 404) return <NotFoundPage />
  if (isError)
    return (
      <div className="container-page pt-40 pb-24">
        <ErrorState onRetry={() => refetch()} />
      </div>
    )
  if (isLoading || !p)
    return (
      <div className="container-page space-y-6 pt-40 pb-24" role="status" aria-label="Loading product">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-16 w-2/3" />
        <Skeleton className="aspect-[16/8] w-full rounded-3xl" />
      </div>
    )

  return (
    <>
      <Seo title={p.seo_title || p.name} description={p.seo_description || p.summary || p.tagline} image={p.cover?.url} type="article"
        jsonLd={{ '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: p.name, description: p.summary || p.tagline, operatingSystem: p.platforms.join(', ') || undefined, applicationCategory: p.category?.name }} />
      <PreviewBanner status={p.status} />

      <section className="pt-32 md:pt-40">
        <div className="container-page">
          <Breadcrumbs items={[{ label: 'Products', to: '/products' }, { label: p.name }]} />
          <div className="mt-10 grid gap-10 lg:grid-cols-12 lg:items-end">
            <Reveal className="lg:col-span-8">
              <div className="flex items-center gap-4">
                {p.logo && <MediaImage media={p.logo} eager className="size-14 rounded-2xl border border-line object-cover" />}
                <Badge tone={lifecycleTone[p.lifecycle]}>{p.lifecycle_label}</Badge>
                {p.category && <Badge tone="muted">{p.category.name}</Badge>}
              </div>
              <h1 className="mt-6 text-display-xl">{p.name}</h1>
              {p.tagline && <p className="mt-5 max-w-2xl text-lead text-ink-2">{p.tagline}</p>}
            </Reveal>
            <Reveal delay={0.1} className="lg:col-span-4">
              <div className="rounded-[var(--radius-xl)] border border-line bg-paper p-6">
                {p.downloads.length > 0 ? (
                  <>
                    <p className="text-sm font-semibold">Download {p.name}</p>
                    {p.current_version && <p className="text-xs text-ink-2">Version {p.current_version}</p>}
                    <div className="mt-4 flex flex-col gap-2">
                      {p.downloads.map((d) => (
                        <LinkButton key={d.url} to={d.url} icon="download" variant="primary" className="w-full justify-between">
                          {d.platform ? `${d.label} for ${d.platform}` : d.label}
                        </LinkButton>
                      ))}
                    </div>
                  </>
                ) : (
                  <p className="text-sm leading-relaxed text-ink-2">{STATUS_NOTE[p.lifecycle]}</p>
                )}
                {p.platforms.length > 0 && (
                  <div className="mt-5 border-t border-line pt-4">
                    <p className="text-xs font-semibold tracking-[0.12em] text-ink-3 uppercase">Platforms</p>
                    <ul className="mt-2 flex flex-wrap gap-1.5">
                      {p.platforms.map((pl) => (
                        <li key={pl} className="rounded-full bg-mist px-2.5 py-1 text-xs">
                          {pl}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {p.website_url && (
                  <a href={p.website_url} target="_blank" rel="noopener noreferrer" className="mt-4 inline-block text-sm font-medium text-accent hover:underline">
                    Visit product website ↗
                  </a>
                )}
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {p.cover && (
        <section className="container-page mt-14">
          <ImageReveal className="overflow-hidden rounded-[28px] border border-line">
            <MediaImage media={p.cover} eager className="aspect-[16/8] w-full object-cover" />
          </ImageReveal>
        </section>
      )}

      {p.description && (
        <section className="container-page py-20" aria-labelledby="about-product">
          <div className="grid gap-8 md:grid-cols-12">
            <h2 id="about-product" className="text-display-sm md:col-span-4">
              About {p.name}
            </h2>
            <RichText text={p.description} className="text-lead text-ink-2 md:col-span-8" />
          </div>
        </section>
      )}

      {p.features.length > 0 && (
        <section className="container-page py-10 md:py-16" aria-labelledby="features-heading">
          <h2 id="features-heading" className="text-display-sm">
            Features
          </h2>
          <ul className="mt-10 grid gap-px overflow-hidden rounded-[var(--radius-xl)] border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
            {p.features.map((f, i) => (
              <li key={f.title} className="bg-paper p-7">
                <span className="font-display text-xs font-semibold text-accent tabular-nums">{String(i + 1).padStart(2, '0')}</span>
                <h3 className="mt-4 text-lg font-semibold tracking-tight">{f.title}</h3>
                {f.description && <p className="mt-1.5 text-sm leading-relaxed text-ink-2">{f.description}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {p.screenshots.length > 0 && (
        <section className="container-page py-16" aria-labelledby="screens-heading">
          <h2 id="screens-heading" className="mb-8 text-display-sm">
            Screenshots
          </h2>
          <Gallery items={p.screenshots} title={p.name} />
        </section>
      )}

      {p.updates.length > 0 && (
        <section className="container-page py-16" aria-labelledby="updates-heading">
          <h2 id="updates-heading" className="text-display-sm">
            Product updates
          </h2>
          <ol className="mt-8 border-l border-line pl-6">
            {p.updates.map((u) => (
              <li key={u.id} className="relative pb-10 last:pb-0">
                <span className="absolute top-1.5 -left-[29px] size-2.5 rounded-full bg-accent" />
                <p className="text-xs text-ink-3">
                  {u.released_on ? new Date(u.released_on).toLocaleDateString(undefined, { dateStyle: 'long' }) : ''}
                  {u.version ? ` · v${u.version}` : ''}
                </p>
                <h3 className="mt-1 text-lg font-semibold">{u.title}</h3>
                <RichText text={u.body} className="mt-2 text-sm text-ink-2" />
              </li>
            ))}
          </ol>
        </section>
      )}

      {p.related.length > 0 && (
        <section className="container-page py-16 md:py-24" aria-labelledby="related-heading">
          <h2 id="related-heading" className="text-display-sm">
            Related products
          </h2>
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {p.related.map((r) => (
              <ProductCard key={r.id} product={r} />
            ))}
          </div>
        </section>
      )}
      <div className="container-page pb-24">
        <LinkButton to="/products" variant="secondary" icon="arrowLeft">
          All products
        </LinkButton>
      </div>
    </>
  )
}
