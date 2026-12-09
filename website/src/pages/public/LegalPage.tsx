import { Link, useParams } from 'react-router-dom'

import { Seo } from '../../components/layout/Seo'
import { Icon } from '../../components/ui/Icon'
import { ErrorState, Skeleton } from '../../components/ui/States'
import { useLegal } from '../../lib/queries'
import { useUiText } from '../../lib/uiText'
import NotFoundPage from './NotFoundPage'

/** Renders the simple markdown-like body: '# ' headings, '- ' bullets, paragraphs. */
function LegalBody({ text }: { text: string }) {
  const blocks = text
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean)
  return (
    <div className="space-y-4 text-[15px] leading-relaxed text-[#475569]">
      {blocks.map((b, i) => {
        if (b.startsWith('# '))
          return (
            <h2 key={i} className="pt-4 text-[20px] font-bold text-[#0B132B] first:pt-0">
              {b.slice(2)}
            </h2>
          )
        const lines = b.split('\n')
        if (lines.every((l) => l.startsWith('- ')))
          return (
            <ul key={i} className="space-y-2">
              {lines.map((l) => (
                <li key={l} className="flex gap-2.5">
                  <span className="mt-[0.6em] w-1.5 h-1.5 shrink-0 rounded-full bg-[#007DBC]" aria-hidden="true" />
                  {l.slice(2)}
                </li>
              ))}
            </ul>
          )
        return <p key={i}>{b}</p>
      })}
    </div>
  )
}

export default function LegalPageView() {
  const t = useUiText()
  const { slug = '' } = useParams()
  const { data, isLoading, error, isError, refetch } = useLegal(slug)
  if ((error as { status?: number } | null)?.status === 404) return <NotFoundPage />
  if (isError)
    return (
      <div className="w-full max-w-3xl mx-auto px-4 pt-40 pb-24">
        <ErrorState onRetry={() => refetch()} />
      </div>
    )
  return (
    <article className="w-full max-w-3xl mx-auto px-4 sm:px-6 pt-28 sm:pt-36 pb-16 sm:pb-24">
      {isLoading || !data ? (
        <div className="space-y-4" role="status" aria-label="Loading">
          <Skeleton className="h-12 w-2/3" />
          <Skeleton className="h-40" />
        </div>
      ) : (
        <>
          <Seo title={data.seo_title || data.title} description={data.seo_description} />
          <Link to="/" className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#E2E8F0] px-4 py-2 text-[12.5px] font-medium text-[#0B132B] hover:border-[#0088CC] hover:text-[#007DBC] transition-colors">
            <Icon name="arrowLeft" size={14} strokeWidth={2} /> {t('legal.home')}
          </Link>
          <h1 className="mt-6 text-[32px] sm:text-[44px] font-bold tracking-tight text-[#0B132B] leading-tight">{data.title}</h1>
          <p className="mt-3 text-[13px] text-[#64748B]">
            {data.effective_date ? `${t('legal.effective')} ${new Date(data.effective_date).toLocaleDateString(undefined, { dateStyle: 'long' })} · ` : ''}
            {t('legal.updated')} {new Date(data.updated_at).toLocaleDateString(undefined, { dateStyle: 'long' })}
          </p>
          <div className="mt-8 rounded-[24px] bg-white border border-[#E2E8F0] p-6 sm:p-9 shadow-[0_4px_20px_rgba(15,23,42,0.03)]">
            <LegalBody text={data.body.replace(/^# .*\n+/, '')} />
          </div>
        </>
      )}
    </article>
  )
}
