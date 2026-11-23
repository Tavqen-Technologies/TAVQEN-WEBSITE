import { useParams } from 'react-router-dom'

import { Seo } from '../../components/layout/Seo'
import { Breadcrumbs } from '../../components/ui/Navigation'
import { ErrorState, Skeleton } from '../../components/ui/States'
import { useLegal } from '../../lib/queries'
import NotFoundPage from './NotFoundPage'

/** Renders the simple markdown-like body: '# ' headings, '- ' bullets, paragraphs. */
function LegalBody({ text }: { text: string }) {
  const blocks = text.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean)
  return (
    <div className="prose-tavqen text-[1.0625rem] leading-relaxed text-ink-2">
      {blocks.map((b, i) => {
        if (b.startsWith('# ')) return <h2 key={i}>{b.slice(2)}</h2>
        if (b.split('\n').every((l) => l.startsWith('- ')))
          return (
            <ul key={i}>
              {b.split('\n').map((l) => (
                <li key={l}>{l.slice(2)}</li>
              ))}
            </ul>
          )
        return <p key={i}>{b}</p>
      })}
    </div>
  )
}

export default function LegalPageView() {
  const { slug = '' } = useParams()
  const { data, isLoading, error, isError, refetch } = useLegal(slug)
  if ((error as { status?: number } | null)?.status === 404) return <NotFoundPage />
  if (isError)
    return (
      <div className="container-page pt-40 pb-24">
        <ErrorState onRetry={() => refetch()} />
      </div>
    )
  return (
    <article className="container-page max-w-3xl hero-pad pb-16">
      {isLoading || !data ? (
        <div className="space-y-4" role="status" aria-label="Loading">
          <Skeleton className="h-12 w-2/3" />
          <Skeleton className="h-40" />
        </div>
      ) : (
        <>
          <Seo title={data.seo_title || data.title} description={data.seo_description} />
          <Breadcrumbs items={[{ label: data.title }]} />
          <h1 className="mt-6 text-display-lg">{data.title}</h1>
          <p className="mt-3 text-sm text-ink-3">
            {data.effective_date ? `Effective ${new Date(data.effective_date).toLocaleDateString(undefined, { dateStyle: 'long' })} · ` : ''}
            Last updated {new Date(data.updated_at).toLocaleDateString(undefined, { dateStyle: 'long' })}
          </p>
          <div className="surface mt-8 p-6 sm:p-9">
            <LegalBody text={data.body.replace(/^# .*\n+/, '')} />
          </div>
        </>
      )}
    </article>
  )
}
