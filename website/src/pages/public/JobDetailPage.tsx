import { Link, useParams } from 'react-router-dom'

import { ApplicationForm } from '../../components/forms/ApplicationForm'
import { Seo } from '../../components/layout/Seo'
import { ButtonLink, Chip, Paragraphs } from '../../components/site/primitives'
import { Icon } from '../../components/ui/Icon'
import { ErrorState, Skeleton } from '../../components/ui/States'
import { useJob } from '../../lib/queries'
import { useUiText } from '../../lib/uiText'
import NotFoundPage from './NotFoundPage'
import { PreviewBanner } from './PreviewBanner'

function Bullets({ title, items, icon }: { title: string; items: string[]; icon: string }) {
  if (!items.length) return null
  return (
    <section className="rounded-[22px] bg-white border border-[#E2E8F0] p-6 sm:p-7 shadow-[0_4px_20px_rgba(15,23,42,0.03)]">
      <h2 className="flex items-center gap-2.5 text-[19px] font-bold text-[#0B132B]">
        <span className="w-9 h-9 rounded-[10px] bg-[#E0F7FF] text-[#007DBC] flex items-center justify-center" aria-hidden="true">
          <Icon name={icon} size={16} strokeWidth={2} />
        </span>
        {title}
      </h2>
      <ul className="mt-4 space-y-2.5">
        {items.map((it) => (
          <li key={it} className="flex gap-2.5 text-[14px] leading-relaxed text-[#475569]">
            <Icon name="check" size={15} strokeWidth={2.4} className="mt-[3px] shrink-0 text-[#007DBC]" />
            {it}
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Job detail (/careers/<slug>): role card, description, bullet lists and the
 *  application form fixed to this opening (résumé + consent required). */
export default function JobDetailPage() {
  const t = useUiText()
  const { slug = '' } = useParams()
  const { data: job, isLoading, isError, error, refetch } = useJob(slug)
  if ((error as { status?: number } | null)?.status === 404) return <NotFoundPage />
  if (isError)
    return (
      <div className="w-full max-w-6xl mx-auto px-4 pt-32 pb-20">
        <ErrorState onRetry={() => refetch()} />
      </div>
    )
  if (isLoading || !job)
    return (
      <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6 pt-32 pb-20" role="status" aria-label="Loading position">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-[220px] w-full rounded-3xl" />
      </div>
    )

  const facts = [...new Set([job.employment_type_label, job.workplace_label, job.location, job.experience, job.compensation].filter(Boolean) as string[])]

  return (
    <>
      <Seo title={job.seo_title || job.title} description={job.seo_description || job.summary} type="article" />
      <PreviewBanner status={job.status} />
      <div className="bg-[#F8FAFC] pt-28 sm:pt-32 md:pt-36 pb-16 sm:pb-24">
        <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6 sm:space-y-8">
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-[12.5px]">
            <Link to="/careers" className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#E2E8F0] px-4 py-2 font-medium text-[#0B132B] hover:border-[#0088CC] hover:text-[#007DBC] transition-colors">
              <Icon name="arrowLeft" size={14} strokeWidth={2} /> {t('job.all_openings')}
            </Link>
            <span className="text-[#64748B]" aria-hidden="true">/</span>
            <span className="font-medium text-[#475569]" aria-current="page">
              {job.title}
            </span>
          </nav>

          <section aria-labelledby="job-title" className="relative overflow-hidden rounded-3xl bg-white border border-[#E2E8F0] p-6 sm:p-8 shadow-[0_16px_45px_rgba(15,23,42,0.06)]">
            <span className="absolute inset-x-0 top-0 h-[3px] tq-accent-bg" aria-hidden="true" />
            <div className="flex flex-wrap items-center gap-1.5">
              {job.code && <span className="font-mono text-[11px] font-semibold text-[#007DBC] mr-1">{job.code}</span>}
              {job.department && <Chip tone="ice">{job.department}</Chip>}
              {facts.map((f) => (
                <Chip key={f}>{f}</Chip>
              ))}
            </div>
            <h1 id="job-title" className="mt-4 text-[28px] sm:text-[38px] font-bold tracking-tight text-[#0B132B] leading-tight">
              {job.title}
            </h1>
            {job.summary && <p className="mt-3 max-w-3xl text-[15px] text-[#475569] leading-relaxed">{job.summary}</p>}
            {(job.tech_stack?.length ?? 0) > 0 && (
              <ul className="mt-4 flex flex-wrap gap-1.5" aria-label={t('job.tech_stack')}>
                {job.tech_stack!.map((tech) => (
                  <li key={tech} className="rounded-[6px] border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 font-mono text-[11px] text-[#475569]">
                    {tech}
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
              <ButtonLink to="#apply" icon="arrowDown">
                {t('job.apply')}
              </ButtonLink>
              {job.closes_on && (
                <p className="flex items-center gap-1.5 text-[13px] text-[#475569]">
                  <Icon name="clock" size={14} strokeWidth={2} className="text-[#007DBC]" />
                  {t('careers.closes')} {new Date(job.closes_on).toLocaleDateString(undefined, { dateStyle: 'long' })}
                </p>
              )}
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            <div className="lg:col-span-7 space-y-4 sm:space-y-5">
              {job.description && (
                <section aria-label={t('job.about_role')} className="rounded-[22px] bg-white border border-[#E2E8F0] p-6 sm:p-7 shadow-[0_4px_20px_rgba(15,23,42,0.03)] space-y-3 text-[14.5px] text-[#475569] leading-relaxed">
                  <Paragraphs text={job.description} />
                </section>
              )}
              <Bullets title={t('job.responsibilities')} items={job.responsibilities} icon="target" />
              <Bullets title={t('job.requirements')} items={job.requirements} icon="checkCircle" />
              <Bullets title={t('job.nice_to_have')} items={job.nice_to_have} icon="star" />
            </div>
            <div id="apply" className="lg:col-span-5 scroll-mt-28 lg:sticky lg:top-28">
              <h2 className="mb-4 text-[22px] font-bold text-[#0B132B]">{t('job.apply')}</h2>
              <ApplicationForm fixedOpening={job} />
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
