import { useParams } from 'react-router-dom'

import { RichText } from '../../components/content/blocks'
import { ApplicationForm } from '../../components/forms/ApplicationForm'
import { Seo } from '../../components/layout/Seo'
import { Reveal } from '../../components/motion/Reveal'
import { LinkButton } from '../../components/ui/Button'
import { Breadcrumbs } from '../../components/ui/Navigation'
import { Badge, ErrorState, Skeleton } from '../../components/ui/States'
import { useJob } from '../../lib/queries'
import NotFoundPage from './NotFoundPage'
import { PreviewBanner } from './PreviewBanner'

function Bullets({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null
  return (
    <div>
      <h2 className="text-display-sm">{title}</h2>
      <ul className="mt-5 space-y-3">
        {items.map((it) => (
          <li key={it} className="flex gap-3 text-[1.0625rem] leading-relaxed text-ink-2">
            <span className="mt-[0.7em] size-1.5 shrink-0 rounded-full bg-accent" />
            {it}
          </li>
        ))}
      </ul>
    </div>
  )
}

export default function JobDetailPage() {
  const { slug = '' } = useParams()
  const { data: job, isLoading, isError, error, refetch } = useJob(slug)
  if ((error as { status?: number } | null)?.status === 404) return <NotFoundPage />
  if (isError)
    return (
      <div className="container-page pt-40 pb-24">
        <ErrorState onRetry={() => refetch()} />
      </div>
    )
  if (isLoading || !job)
    return (
      <div className="container-page space-y-6 pt-40 pb-24" role="status" aria-label="Loading position">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-16 w-2/3" />
      </div>
    )

  return (
    <>
      <Seo
        title={job.seo_title || job.title}
        description={job.seo_description || job.summary}
        type="article"
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'JobPosting',
          title: job.title,
          description: job.description || job.summary,
          datePosted: job.published_at ?? undefined,
          validThrough: job.closes_on ?? undefined,
          employmentType: job.employment_type.toUpperCase(),
          hiringOrganization: { '@type': 'Organization', name: 'Tavqen Technology' },
          jobLocationType: job.workplace === 'remote' ? 'TELECOMMUTE' : undefined,
        }}
      />
      <PreviewBanner status={job.status} />
      <section className="pt-32 md:pt-40">
        <div className="container-page">
          <Breadcrumbs items={[{ label: 'Careers', to: '/careers' }, { label: job.title }]} />
          <Reveal className="mt-10 max-w-4xl">
            <div className="flex flex-wrap gap-2">
              <Badge tone={job.employment_type === 'internship' ? 'accent' : 'neutral'}>{job.employment_type_label}</Badge>
              <Badge tone="muted">{job.workplace_label}</Badge>
              {job.department && <Badge tone="muted">{job.department}</Badge>}
              {job.location && <Badge tone="muted">{job.location}</Badge>}
            </div>
            <h1 className="mt-6 text-display-xl">{job.title}</h1>
            {job.summary && <p className="mt-6 text-lead text-ink-2">{job.summary}</p>}
            {job.closes_on && <p className="mt-4 text-sm text-ink-3">Applications close {new Date(job.closes_on).toLocaleDateString(undefined, { dateStyle: 'long' })}</p>}
          </Reveal>
        </div>
      </section>
      <section className="container-page py-16 md:py-24">
        <div className="grid gap-14 lg:grid-cols-12">
          <div className="space-y-14 lg:col-span-7">
            {job.description && <RichText text={job.description} className="text-[1.0625rem] leading-relaxed text-ink-2" />}
            <Bullets title="Responsibilities" items={job.responsibilities} />
            <Bullets title="Requirements" items={job.requirements} />
            <Bullets title="Nice to have" items={job.nice_to_have} />
          </div>
          <div id="apply" className="scroll-mt-24 lg:col-span-5">
            <div className="lg:sticky lg:top-28">
              <h2 className="mb-5 text-display-sm">Apply for this role</h2>
              <ApplicationForm fixedOpening={job} />
            </div>
          </div>
        </div>
      </section>
      <div className="container-page pb-24">
        <LinkButton to="/careers" variant="secondary" icon="arrowLeft">
          All openings
        </LinkButton>
      </div>
    </>
  )
}
