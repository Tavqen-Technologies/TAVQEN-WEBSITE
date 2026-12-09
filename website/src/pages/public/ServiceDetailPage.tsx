import { Link, useParams } from 'react-router-dom'

import { Seo } from '../../components/layout/Seo'
import { serviceBullets, serviceHref } from '../../components/sections/ServicesSticky'
import { ArrowLink, ButtonLink, Chip, Paragraphs, StatStrip, nn } from '../../components/site/primitives'
import { ServiceArt } from '../../components/site/ServiceVisual'
import { Icon } from '../../components/ui/Icon'
import { ErrorState, Skeleton } from '../../components/ui/States'
import { contactHref, projectTypeForService } from '../../lib/contact'
import { useService, useServices } from '../../lib/queries'
import { useUiText } from '../../lib/uiText'
import NotFoundPage from './NotFoundPage'
import { PreviewBanner } from './PreviewBanner'

/**
 * Service detail (new route /what-we-build/<slug>, registered in the SEO engine).
 * Design P4: switcher -> hero card -> challenge vs solution -> deliverables ->
 * process + stack -> related services. Every block is driven by the Service record
 * and is omitted when its fields are empty, so nothing is invented.
 */
export default function ServiceDetailPage() {
  const t = useUiText()
  const { slug = '' } = useParams()
  const { data: s, isLoading, isError, error, refetch } = useService(slug)
  const all = useServices()

  if ((error as { status?: number } | null)?.status === 404) return <NotFoundPage />
  if (isError)
    return (
      <div className="w-full max-w-6xl mx-auto px-4 pt-32 pb-20">
        <ErrorState onRetry={() => refetch()} />
      </div>
    )
  if (isLoading || !s)
    return (
      <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6 pt-32 pb-20" role="status" aria-label="Loading service">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-[340px] w-full rounded-3xl" />
      </div>
    )

  const services = all.data ?? []
  const index = Math.max(0, services.findIndex((x) => x.slug === s.slug))
  const overview = s.overview || s.description || s.summary
  const bullets = serviceBullets(s)
  const contact = contactHref({ topic: 'project', type: projectTypeForService(s.icon), about: s.title })
  const ctaLabel = s.cta_label || t('common.start_project')
  const deliverables = (s.deliverables ?? []).filter((d) => d.title)
  const process = (s.process ?? []).filter((p) => p.title)
  const related = s.related_services ?? []

  return (
    <>
      <Seo title={s.title} description={s.summary || s.tagline} image={s.image?.url} />
      <PreviewBanner status={s.status} />
      <div className="bg-[#F8FAFC] pt-28 sm:pt-32 lg:pt-36 pb-14 sm:pb-20 px-4 sm:px-6 lg:px-8">
        <div className="w-full max-w-6xl mx-auto space-y-6 sm:space-y-8">
          {/* 1 — breadcrumb + service switcher */}
          <nav aria-label="Breadcrumb and services" className="flex flex-wrap items-center justify-between gap-3">
            <Link to="/what-we-build" className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#E2E8F0] px-3.5 py-1.5 text-xs font-semibold text-[#0B132B] hover:border-[#00C4FF]/60 hover:text-[#007DBC] transition-all">
              <Icon name="arrowLeft" size={14} strokeWidth={2} /> All Services
            </Link>
            {services.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="hidden sm:inline text-[10.5px] font-semibold uppercase tracking-wider text-[#64748B] mr-1">{t('services.select')}</span>
                {services.map((x, i) => {
                  const current = x.slug === s.slug
                  return (
                    <Link
                      key={x.id}
                      to={serviceHref(x)}
                      aria-current={current ? 'page' : undefined}
                      className={`rounded-full border px-3 py-1.5 text-[11px] font-medium transition-colors ${current ? 'bg-[#0B132B] border-[#0B132B] text-white' : 'bg-white border-[#E2E8F0] text-[#475569] hover:border-[#0088CC] hover:text-[#007DBC]'}`}
                    >
                      {nn(i + 1)} · {x.short_title || x.title}
                    </Link>
                  )
                })}
              </div>
            )}
          </nav>

          {/* 2 — hero card */}
          <section aria-labelledby="service-title" className="rounded-3xl bg-white border border-[#E2E8F0] shadow-[0_16px_45px_rgba(15,23,42,0.06)] overflow-hidden grid grid-cols-1 lg:grid-cols-12">
            <div className="lg:col-span-7 p-6 sm:p-8">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E0F7FF] border border-[#00C4FF]/25 px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wider text-[#007DBC]">
                  <Icon name="sparkles" size={11} strokeWidth={2.2} /> Service {nn(index + 1)}
                  {s.badge && <> · {s.badge}</>}
                </span>
                {s.timeline && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#E2E8F0] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#475569]">
                    <Icon name="clock" size={11} strokeWidth={2.2} /> {s.timeline}
                  </span>
                )}
              </div>
              <h1 id="service-title" className="mt-4 text-[26px] sm:text-[34px] font-bold tracking-tight text-[#0B132B] leading-tight">
                {s.title}
              </h1>
              {s.tagline && <p className="mt-2 text-[13.5px] font-medium text-[#007DBC]">{s.tagline}</p>}
              {overview && (
                <div className="mt-3 space-y-2 text-[13px] text-[#64748B] leading-relaxed">
                  <Paragraphs text={overview} />
                </div>
              )}
              {(s.metrics?.length ?? 0) > 0 && (
                <>
                  <div className="my-5 h-px bg-[#E2E8F0]" />
                  <StatStrip items={s.metrics} />
                </>
              )}
              <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
                <ButtonLink to={contact} icon="arrowUpRight" size="custom" className="gap-1.5 px-5 py-2.5 !font-semibold text-xs !shadow-[0_1px_2px_rgba(0,0,0,0.05)] hover:!shadow-[0_4px_6px_rgba(0,196,255,0.3)] hover:!scale-100 hover:-translate-y-0.5">
                  {ctaLabel}
                </ButtonLink>
                {s.engagement_model && (
                  <p className="text-[12.5px] text-[#64748B]">
                    Model: <span className="font-semibold text-[#0B132B]">{s.engagement_model}</span>
                  </p>
                )}
              </div>
            </div>
            <div className="lg:col-span-5 relative min-h-[300px] sm:min-h-[340px] bg-gradient-to-br from-[#F0F9FF] via-[#F8FAFC] to-[#E0F7FF] flex items-center justify-center p-6 border-t lg:border-t-0 lg:border-l border-[#E2E8F0]">
              <div className="absolute inset-0 tq-dot-grid opacity-50" aria-hidden="true" />
              <div className="relative w-full max-w-[340px] rounded-[18px] bg-white border border-[#E2E8F0] shadow-[0_16px_40px_rgba(15,23,42,0.08)] p-3">
                <div className="flex items-center justify-between pb-2 border-b border-[#E2E8F0]">
                  <span className="flex items-center gap-1.5" aria-hidden="true">
                    <span className="w-2 h-2 rounded-full bg-[#EF4444]" />
                    <span className="w-2 h-2 rounded-full bg-[#F59E0B]" />
                    <span className="w-2 h-2 rounded-full bg-[#10B981]" />
                  </span>
                  <span className="text-[11px] font-semibold text-[#0B132B] truncate px-2">{s.short_title || s.title}</span>
                  <span className="flex items-center gap-1 text-[9.5px] font-mono font-semibold text-emerald-700">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 motion-safe:animate-pulse" aria-hidden="true" /> {t('services.status_active')}
                  </span>
                </div>
                <div className="h-[240px]">
                  <ServiceArt service={s} />
                </div>
                <div className="pt-2 border-t border-[#E2E8F0] flex items-center justify-between text-[10.5px] text-[#64748B]">
                  <span className="flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#00C4FF]" aria-hidden="true" /> Illustration
                  </span>
                  {bullets[0] && <span className="rounded-full bg-emerald-50 text-emerald-800 px-2 py-0.5 font-semibold truncate max-w-[60%]">{bullets[0]}</span>}
                </div>
              </div>
            </div>
          </section>

          {/* 3 — challenge vs solution */}
          {(s.challenge || s.solution) && (
            <section aria-label={t('services.challenge_section')} className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
              {s.challenge && (
                <div className="rounded-[20px] bg-white border border-[#E2E8F0] p-6 shadow-[0_4px_20px_rgba(15,23,42,0.03)]">
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B]">{t('services.challenge_eyebrow')}</p>
                  <h2 className="mt-2 text-[18px] sm:text-[19px] font-bold text-[#0B132B]">{t('services.challenge_title')}</h2>
                  <div className="mt-2 space-y-2 text-[13.5px] text-[#64748B] leading-relaxed">
                    <Paragraphs text={s.challenge} />
                  </div>
                </div>
              )}
              {s.solution && (
                <div className="rounded-[20px] bg-white border border-[#00C4FF]/35 p-6 shadow-[0_12px_30px_rgba(0,196,255,0.06)]">
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#007DBC]">{t('services.approach_eyebrow')}</p>
                  <h2 className="mt-2 text-[18px] sm:text-[19px] font-bold text-[#0B132B]">{t('services.approach_title')}</h2>
                  <div className="mt-2 space-y-2 text-[13.5px] text-[#64748B] leading-relaxed">
                    <Paragraphs text={s.solution} />
                  </div>
                </div>
              )}
            </section>
          )}

          {/* 4 — deliverables */}
          {deliverables.length > 0 && (
            <section aria-labelledby="deliverables-heading">
              <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
                <div>
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#007DBC]">{t('services.deliverables_eyebrow')}</p>
                  <h2 id="deliverables-heading" className="mt-1 text-[22px] sm:text-[24px] font-bold text-[#0B132B]">{t('services.deliverables_title')}</h2>
                </div>
              </div>
              <ul className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
                {deliverables.map((d, i) => (
                  <li key={d.title} className="flex gap-3.5 rounded-[18px] bg-white border border-[#E2E8F0] p-5 shadow-[0_4px_20px_rgba(15,23,42,0.03)]">
                    <span className="w-8 h-8 rounded-[10px] bg-[#E0F7FF] text-[#007DBC] font-mono text-[11px] font-bold flex items-center justify-center shrink-0" aria-hidden="true">
                      {nn(i + 1)}
                    </span>
                    <span>
                      <span className="block text-[15px] font-semibold text-[#0B132B]">{d.title}</span>
                      {d.description && <span className="mt-1 block text-[12.5px] text-[#64748B] leading-relaxed">{d.description}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* 5 — process + stack */}
          {(process.length > 0 || s.technologies.length > 0) && (
            <section aria-label={t('services.process_section')} className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
              {process.length > 0 && (
                <div className={`${s.technologies.length ? 'lg:col-span-8' : 'lg:col-span-12'} rounded-[20px] bg-white border border-[#E2E8F0] p-6 shadow-[0_4px_20px_rgba(15,23,42,0.03)]`}>
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#007DBC]">{t('services.process_eyebrow')}</p>
                  <h2 className="mt-1 text-[19px] sm:text-[20px] font-bold text-[#0B132B]">{t('services.process_title')}</h2>
                  <ol className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {process.map((p, i) => (
                      <li key={p.title} className="rounded-[14px] bg-[#F8FAFC] border border-[#E2E8F0] p-4">
                        <span className="inline-flex rounded-full bg-white border border-[#E2E8F0] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#007DBC]">Phase {nn(i + 1)}</span>
                        <h3 className="mt-2 text-[14.5px] font-semibold text-[#0B132B]">{p.title}</h3>
                        {p.description && <p className="mt-1 text-[12.5px] text-[#64748B] leading-relaxed">{p.description}</p>}
                      </li>
                    ))}
                  </ol>
                </div>
              )}
              {s.technologies.length > 0 && (
                <div className={`${process.length ? 'lg:col-span-4' : 'lg:col-span-12'} rounded-[20px] bg-white border border-[#E2E8F0] p-6 shadow-[0_4px_20px_rgba(15,23,42,0.03)]`}>
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#007DBC]">{t('services.stack_eyebrow')}</p>
                  <h2 className="mt-1 text-[19px] font-bold text-[#0B132B]">{t('services.stack_title')}</h2>
                  <ul className="mt-4 flex flex-wrap gap-1.5">
                    {s.technologies.map((t) => (
                      <li key={t}>
                        <Chip tone="ice" className="font-mono">{t}</Chip>
                      </li>
                    ))}
                  </ul>
                  <ButtonLink to={contact} icon="arrowUpRight" size="custom" className="mt-6 w-full gap-1.5 py-2.5 px-4 !font-semibold text-xs !shadow-[0_1px_2px_rgba(0,0,0,0.05)] hover:!shadow-[0_4px_6px_rgba(0,196,255,0.25)] hover:!scale-100 hover:opacity-95">
                    {t('services.request_scope')}
                  </ButtonLink>
                </div>
              )}
            </section>
          )}

          {/* 6 — related services */}
          {related.length > 0 && (
            <section aria-labelledby="related-heading">
              <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
                <h2 id="related-heading" className="text-[20px] sm:text-[22px] font-bold text-[#0B132B]">{t('services.related_title')}</h2>
                <ArrowLink to="/what-we-build">{t('services.view_all')}</ArrowLink>
              </div>
              <ul className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4">
                {related.map((r) => {
                  const pos = services.findIndex((x) => x.slug === r.slug)
                  return (
                    <li key={r.id}>
                      <Link to={serviceHref(r)} className="group block h-full rounded-[18px] bg-white border border-[#E2E8F0] p-5 shadow-[0_4px_20px_rgba(15,23,42,0.03)] hover:border-[#00C4FF]/50 hover:shadow-[0_12px_30px_rgba(0,196,255,0.10)] hover:-translate-y-1 transition-all">
                        <span className="flex items-center justify-between">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                            {pos >= 0 ? `${nn(pos + 1)} · ` : ''}
                            {r.badge || t('services.badge_fallback')}
                          </span>
                          <Icon name="arrowUpRight" size={15} strokeWidth={2} className="text-[#007DBC] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                        </span>
                        <span className="mt-3 block text-[16px] font-semibold text-[#0B132B] group-hover:text-[#007DBC] transition-colors">{r.title}</span>
                        {(r.tagline || r.summary) && <span className="mt-1 block text-[12.5px] text-[#64748B] leading-relaxed line-clamp-2">{r.tagline || r.summary}</span>}
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </section>
          )}
        </div>
      </div>
    </>
  )
}
