import { Link, useParams } from 'react-router-dom'

import { MediaImage } from '../../components/content/cards'
import { Gallery } from '../../components/content/Gallery'
import { Seo } from '../../components/layout/Seo'
import { ProjectCover } from '../../components/sections/home'
import { ArrowLink, ButtonLink, Paragraphs } from '../../components/site/primitives'
import { Icon } from '../../components/ui/Icon'
import { ErrorState, Skeleton } from '../../components/ui/States'
import { contactHref } from '../../lib/contact'
import { useProject } from '../../lib/queries'
import { useUiText } from '../../lib/uiText'
import NotFoundPage from './NotFoundPage'
import { PreviewBanner } from './PreviewBanner'

const NARRATIVE_ICONS = ['target', 'lightbulb', 'trending']

/**
 * Project detail (/projects/<slug>). Design P8: hero card (meta, impact, stats,
 * links) -> cover -> narrative (challenge / approach / results) + sidebar ->
 * case study -> gallery -> related -> CTA. The summary is shown once in the hero;
 * the long description is only rendered when it differs from the summary.
 */
export default function ProjectDetailPage() {
  const t = useUiText()
  const { slug = '' } = useParams()
  const { data: p, isLoading, isError, error, refetch } = useProject(slug)

  if ((error as { status?: number } | null)?.status === 404) return <NotFoundPage />
  if (isError)
    return (
      <div className="w-full max-w-6xl mx-auto px-4 pt-32 pb-20">
        <ErrorState onRetry={() => refetch()} />
      </div>
    )
  if (isLoading || !p)
    return (
      <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6 pt-32 pb-20" role="status" aria-label="Loading project">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-[320px] w-full rounded-3xl" />
      </div>
    )

  const meta: [string, string][] = [
    [t('work.meta_type'), p.kind_label],
    [t('work.meta_stage'), p.progress_label],
    ...(p.category ? ([[t('work.meta_industry'), p.category.name]] as [string, string][]) : []),
    ...(p.year ? ([[t('work.meta_year'), String(p.year)]] as [string, string][]) : []),
    ...(p.client_name ? ([[t('work.meta_client'), p.client_name]] as [string, string][]) : []),
  ]
  const narrative = [
    { title: t('work.challenge_title'), eyebrow: t('work.challenge_eyebrow'), body: p.challenge },
    { title: t('work.solution_title'), eyebrow: t('work.solution_eyebrow'), body: p.solution },
    { title: t('work.results_title'), eyebrow: t('work.results_eyebrow'), body: p.results },
  ].filter((n) => n.body)
  const description = p.description && p.description.trim() !== p.summary.trim() ? p.description : ''

  return (
    <>
      <Seo title={p.seo_title || p.title} description={p.seo_description || p.summary} image={p.cover?.url} type="article" />
      <PreviewBanner status={p.status} />
      <div className="bg-[#F8FAFC] pt-24 sm:pt-28 lg:pt-32 pb-12 sm:pb-16">
        <div className="w-full max-w-[1180px] mx-auto px-4 sm:px-6 lg:px-8 space-y-6 sm:space-y-8">
          <Link to="/projects" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#007DBC] hover:text-[#005E92] transition-colors">
            <Icon name="arrowLeft" size={14} strokeWidth={2} />
            <span>{t('work.back')}</span>
          </Link>

          {/* Reference WorkDetailPage.tsx: centred header */}
          <header className="text-center max-w-3xl mx-auto !mb-12 sm:!mb-16">
            {(p.category || p.kind_label) && (
              <span data-hero="page" className="inline-block px-3.5 py-1 rounded-full bg-[#0088CC]/10 text-[#007DBC] text-xs font-semibold uppercase tracking-wider mb-3.5">
                {p.category?.name || p.kind_label}
              </span>
            )}
            <h1 id="project-title" data-hero="page" className="text-3xl sm:text-5xl md:text-[52px] font-medium tracking-tight text-[#0B132B] leading-[1.12]">
              {p.title}
            </h1>
            {p.summary && (
              <p data-hero="page" className="mt-4 sm:mt-5 text-[15px] sm:text-[17px] text-[#64748B] leading-relaxed max-w-2xl mx-auto">
                {p.summary}
              </p>
            )}
          </header>

          {/* Visual & overview */}
          <section data-motion="fade-up" aria-label="Project overview" className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 sm:px-4 lg:px-8 items-center !mb-14">
            <div className="lg:col-span-6">
              <p className="flex flex-wrap items-center gap-2 mb-3">
                <span className="text-sm font-bold text-[#007DBC]">{p.kind_label}</span>
                <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
                <span className="text-xs font-bold uppercase tracking-wider text-[#64748B]">{p.progress_label}</span>
                {p.year && <span className="text-xs font-bold tabular-nums text-[#64748B]">· {p.year}</span>}
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#0B132B] tracking-tight leading-snug mb-3">{p.short_title || p.title}</h2>
              {description && <p className="text-[14px] text-[#64748B] leading-relaxed mb-5 line-clamp-4">{description}</p>}
              {p.impact && (
                <div className="p-3.5 rounded-xl bg-[#F0F9FF] border border-[#00C4FF]/30 mb-5">
                  <span className="text-[10px] font-bold text-[#007DBC] uppercase tracking-wider block mb-1">{t('work.key_impact')}</span>
                  <p className="text-sm font-semibold text-[#0B132B]">{p.impact}</p>
                </div>
              )}
              {p.technologies.length > 0 && (
                <div className="mb-5">
                  <span className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider block mb-2">{t('work.tech_stack')}</span>
                  <ul className="flex flex-wrap gap-2">
                    {p.technologies.map((tech) => (
                      <li key={tech} className="px-3 py-1 rounded-full text-[11.5px] sm:text-xs font-medium bg-white border border-[#E2E8F0] text-[#111111]">
                        {tech}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="flex flex-wrap gap-2.5">
                {p.live_url && (
                  <ButtonLink to={p.live_url} icon="arrowUpRight">
                    {t('work.view_live')}
                  </ButtonLink>
                )}
                {p.repository_url && (
                  <ButtonLink to={p.repository_url} variant="secondary" icon="arrowUpRight">
                    {t('work.source')}
                  </ButtonLink>
                )}
              </div>
            </div>
            <div className="lg:col-span-6 flex items-center justify-center">
              <div className="w-full h-[320px] sm:h-[400px] lg:h-[440px] rounded-[22px] overflow-hidden border border-black/[0.08] shadow-[0_16px_40px_rgba(0,0,0,0.08)] bg-[#F1F5F9] group relative">
                <span className="block w-full h-full group-hover:scale-105 transition-transform duration-700 ease-out">
                  {p.cover ? <MediaImage media={p.cover} eager className="w-full h-full object-cover object-top" /> : <ProjectCover project={p} />}
                </span>
                <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-black/20 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none" />
              </div>
            </div>
          </section>

          {(p.stats?.length ?? 0) > 0 && (
            <dl data-motion="stagger" className="grid grid-cols-1 sm:grid-cols-3 gap-4 !mb-14 max-w-4xl mx-auto">
              {p.stats!.slice(0, 3).map((st) => (
                <div key={st.label + st.value} className="p-4 sm:p-5 rounded-2xl bg-white border border-[#E2E8F0] text-center flex flex-col-reverse">
                  <dt className="text-xs text-[#64748B] font-medium">{st.label}</dt>
                  <dd className="text-2xl sm:text-3xl font-bold text-[#0B132B] tabular-nums mb-1">{st.value}</dd>
                </div>
              ))}
            </dl>
          )}

          {/* narrative + sidebar */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
            <div className="lg:col-span-8 space-y-4 sm:space-y-5">
              {description.length > 320 && (
                <section aria-label="Overview" className="rounded-[22px] bg-white border border-[#E2E8F0] p-6 sm:p-7 shadow-[0_4px_20px_rgba(15,23,42,0.03)] space-y-3 text-[14.5px] text-[#475569] leading-relaxed">
                  <Paragraphs text={description} />
                </section>
              )}
              {narrative.map((n, i) => (
                <section key={n.title} aria-labelledby={`narr-${i}`} className="rounded-[22px] bg-white border border-[#E2E8F0] p-6 sm:p-7 shadow-[0_4px_20px_rgba(15,23,42,0.03)]">
                  <div className="flex items-center gap-3">
                    <span className="w-10 h-10 rounded-[12px] bg-[#E0F7FF] text-[#007DBC] flex items-center justify-center" aria-hidden="true">
                      <Icon name={NARRATIVE_ICONS[i % 3]} size={18} strokeWidth={2} />
                    </span>
                    <div>
                      <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#007DBC]">{n.eyebrow}</p>
                      <h2 id={`narr-${i}`} className="text-[19px] sm:text-[21px] font-bold text-[#0B132B]">
                        {n.title}
                      </h2>
                    </div>
                  </div>
                  <div className="mt-3 space-y-3 text-[14px] text-[#475569] leading-relaxed">
                    <Paragraphs text={n.body} />
                  </div>
                </section>
              ))}
              {p.case_study && (
                <section aria-labelledby="case-study-heading" className="rounded-[22px] bg-gradient-to-br from-white via-[#F9FCFF] to-[#F0F9FF]/75 border border-[#00C4FF]/25 p-6 sm:p-8 overflow-hidden relative shadow-[0_14px_40px_rgba(0,136,204,0.06)]">
                  <span className="absolute top-0 left-8 right-8 h-[2px] bg-gradient-to-r from-transparent via-[#00C4FF] to-transparent" aria-hidden="true" />
                  <p className="relative text-[10.5px] font-bold uppercase tracking-wider text-[#007DBC]">{t('work.case_study')}</p>
                  <h2 id="case-study-heading" className="relative mt-1 text-[21px] sm:text-[24px] font-bold text-[#0B132B]">
                    {p.case_study.title}
                  </h2>
                  {p.case_study.overview && (
                    <div className="relative mt-3 space-y-2 text-[14px] text-[#475569] leading-relaxed">
                      <Paragraphs text={p.case_study.overview} />
                    </div>
                  )}
                  {p.case_study.sections.length > 0 && (
                    <ul className="relative mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {p.case_study.sections.map((s) => (
                        <li key={s.title} className="rounded-[14px] bg-white border border-[#E2E8F0] p-4">
                          <h3 className="text-[15px] font-semibold text-[#0B132B]">{s.title}</h3>
                          {s.description && <p className="mt-1 text-[13px] text-[#64748B] leading-relaxed">{s.description}</p>}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}
            </div>

            <aside aria-label="Project details" className="lg:col-span-4 lg:sticky lg:top-28 rounded-[22px] bg-white border border-[#E2E8F0] p-6 shadow-[0_4px_20px_rgba(15,23,42,0.03)]">
              <dl className="divide-y divide-[#E2E8F0]">
                {meta.map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 py-2.5 text-[13px]">
                    <dt className="text-[#64748B]">{k}</dt>
                    <dd className="text-right font-semibold text-[#0B132B]">{v}</dd>
                  </div>
                ))}
              </dl>
              {p.technologies.length > 0 && (
                <div className="mt-5">
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B]">{t('work.technologies')}</p>
                  <ul className="mt-2 flex flex-wrap gap-1.5">
                    {p.technologies.map((tech) => (
                      <li key={tech} className="rounded-[6px] border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 font-mono text-[11px] text-[#475569]">
                        {tech}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {p.services.length > 0 && (
                <div className="mt-5">
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B]">{t('work.services')}</p>
                  <ul className="mt-2 space-y-1.5">
                    {p.services.map((s) => (
                      <li key={s.slug}>
                        <ArrowLink to={`/what-we-build/${s.slug}`}>{s.title}</ArrowLink>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </aside>
          </div>

          {p.gallery.length > 0 && (
            <section aria-labelledby="gallery-heading" className="rounded-[22px] bg-white border border-[#E2E8F0] p-6 sm:p-8 shadow-[0_4px_20px_rgba(15,23,42,0.03)]">
              <h2 id="gallery-heading" className="mb-6 text-[22px] sm:text-[24px] font-bold text-[#0B132B]">
                {t('work.gallery')}
              </h2>
              <Gallery items={p.gallery} title={p.title} />
            </section>
          )}

          {p.related.length > 0 && (
            <section aria-labelledby="related-heading">
              <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
                <h2 id="related-heading" className="text-[20px] sm:text-[22px] font-bold text-[#0B132B]">
                  {t('work.more')}
                </h2>
                <ArrowLink to="/projects">{t('work.view_all')}</ArrowLink>
              </div>
              <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
                {p.related.map((r) => (
                  <li key={r.id}>
                    <Link to={`/projects/${r.slug}`} className="group block h-full overflow-hidden rounded-[20px] bg-white border border-[#E2E8F0] shadow-[0_4px_20px_rgba(15,23,42,0.03)] hover:border-[#00C4FF]/50 hover:-translate-y-1 transition-all">
                      <span className="block h-[150px] overflow-hidden border-b border-[#E2E8F0]">
                        <ProjectCover project={r} />
                      </span>
                      <span className="block p-4">
                        <span className="block text-[15px] font-bold text-[#0B132B] group-hover:text-[#007DBC] transition-colors">{r.title}</span>
                        <span className="mt-1 block text-[12px] text-[#64748B]">
                          {r.kind_label} · {r.progress_label}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
      <div className="bg-[#F8FAFC] px-4 sm:px-6 lg:px-8 pb-16 sm:pb-24">
        <section data-motion="fade-up" aria-labelledby="project-cta" className="max-w-4xl mx-auto rounded-3xl bg-gradient-to-r from-[#00D4FF]/10 via-[#0088CC]/10 to-transparent p-8 sm:p-10 border border-[#00C4FF]/20 text-center flex flex-col items-center">
          <h2 id="project-cta" className="text-2xl sm:text-3xl font-semibold text-[#0B132B] mb-3">
            {t('work.cta_title', { name: p.short_title || p.title })}
          </h2>
          <p className="text-[#64748B] text-sm sm:text-base max-w-lg mb-6">{t('work.cta_body')}</p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <ButtonLink size="custom" to={contactHref({ topic: 'project', about: p.title })} className="px-6 py-2.5 text-xs sm:text-sm">
              {t('common.start_project')}
            </ButtonLink>
            <Link to="/projects" className="inline-flex items-center justify-center px-5 py-2.5 rounded-full bg-white border border-[#E2E8F0] text-[#334155] text-xs sm:text-sm font-medium hover:text-[#0B132B] hover:border-[#0088CC]/40 transition-all">
              {t('work.explore_all')}
            </Link>
          </div>
        </section>
      </div>
    </>
  )
}
