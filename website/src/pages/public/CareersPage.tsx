import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

import { sec } from '../../components/content/blocks'
import { CustomSections } from '../../components/content/CustomSections'
import { ApplicationForm } from '../../components/forms/ApplicationForm'
import { Seo } from '../../components/layout/Seo'
import { Highlight, Paragraphs, SectionHeading, SmartLink, btn, nn } from '../../components/site/primitives'
import { Icon } from '../../components/ui/Icon'
import { ErrorState, Skeleton } from '../../components/ui/States'
import { gsap, motionEnabled } from '../../lib/motion'
import { useJobs } from '../../lib/queries'
import type { JobSummary } from '../../lib/types'
import { useUiText, type UiTextKey } from '../../lib/uiText'
import { usePageContent } from './usePageContent'
import { SlotBackground } from '../../components/site/SlotImage'

/** How applying works — mirrors what the form actually asks for and what happens after. */
/** Application instructions (wording: Admin → Interface text → Careers). */
const APPLY_STEPS: UiTextKey[] = ['careers.step_1', 'careers.step_2', 'careers.step_3']
const PERK_ICONS = ['globe', 'zap', 'monitor', 'bookOpen', 'award', 'compass']
const DEPT_ICONS: Record<string, string> = { engineering: 'code', mobile: 'mobile', design: 'palette', ai: 'sparkles', product: 'sparkles', cloud: 'cpu', backend: 'cpu' }
const deptIcon = (d?: string) => DEPT_ICONS[Object.keys(DEPT_ICONS).find((k) => (d ?? '').toLowerCase().includes(k)) ?? ''] ?? 'briefcase'

const ALL = '__all__'
const GENERAL = '__general__'
const closes = (d: string | null) => (d ? new Date(d).toLocaleDateString(undefined, { dateStyle: 'medium' }) : '')
const meta = (j: JobSummary) => [...new Set([j.department, j.employment_type_label, j.workplace_label, j.location].filter(Boolean))].join(' · ')

/** Reference role inspector (Careers.tsx detail panel). Applying happens on the role page. */
function RoleInspector({ job }: { job: JobSummary }) {
  const t = useUiText()
  const ref = useRef<HTMLElement>(null)
  // Panel transition on role change (0.42 s, y 12, scale 0.99, power3.out).
  useLayoutEffect(() => {
    if (!ref.current || !motionEnabled()) return
    const t = gsap.fromTo(ref.current, { opacity: 0, y: 12, scale: 0.99 }, { opacity: 1, y: 0, scale: 1, duration: 0.42, ease: 'power3.out', clearProps: 'transform' })
    return () => {
      t.kill()
    }
  }, [job.id])
  const place = [...new Set([job.workplace_label, job.location].filter(Boolean))].join(' / ')
  return (
    <article ref={ref} aria-live="polite" className="rounded-[24px] sm:rounded-[34px] bg-white border border-[#E2E8F0] shadow-[0_24px_60px_rgba(15,23,42,0.05)] p-5 sm:p-8 lg:p-10 relative overflow-hidden">
      <div aria-hidden="true" className="absolute top-0 left-10 right-10 h-[2px] bg-gradient-to-r from-transparent via-[#00C4FF]/70 to-transparent pointer-events-none" />
      <div aria-hidden="true" className="absolute inset-0 pointer-events-none opacity-65" style={{ background: 'radial-gradient(circle at 92% 90%, rgba(0, 196, 255, 0.11) 0%, rgba(155, 227, 223, 0.08) 38%, transparent 65%)' }} />
      <div className="relative z-10">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex flex-wrap items-center gap-2">
            {(job.code || job.department) && (
              <span className="px-3 py-1 rounded-full bg-[#E0F7FF] text-[#007DBC] text-[11px] font-mono font-bold uppercase tracking-wider">{[job.code, job.department].filter(Boolean).join(' · ')}</span>
            )}
            {job.employment_type_label && <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200/70 text-[11px] font-semibold">{job.employment_type_label}</span>}
          </div>
          {job.compensation && <span className="font-mono text-xs sm:text-sm font-bold text-[#0B132B]">{job.compensation}</span>}
        </div>
        <h3 className="text-2xl sm:text-3xl font-bold text-[#0B132B] tracking-tight mb-2">{job.title}</h3>
        <p className="flex flex-wrap items-center gap-3 text-xs text-[#64748B] mb-5">
          {place && (
            <span className="inline-flex items-center gap-1">
              <Icon name="pin" size={14} strokeWidth={2} className="text-[#007DBC]" />
              {place}
            </span>
          )}
          {job.experience && (
            <>
              <span aria-hidden="true">•</span>
              <span>{t('careers.experience', { value: job.experience })}</span>
            </>
          )}
        </p>
        {job.summary && <p className="text-sm sm:text-[15px] text-[#475569] leading-relaxed mb-6">{job.summary}</p>}
        {(job.tech_stack?.length ?? 0) > 0 && (
          <div className="mb-7">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#6C7787] block mb-2.5">{t('careers.tech_stack')}</span>
            <ul className="flex flex-wrap gap-2">
              {job.tech_stack!.map((tech) => (
                <li key={tech} className="px-3 py-1 rounded-lg bg-[#F1F5F9] text-[#0B132B] text-xs font-mono font-medium">
                  {tech}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="pt-5 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-4">
          <p className="text-xs text-[#64748B]">{job.closes_on ? <>{t('careers.closes')} <span className="font-semibold text-[#0B132B]">{closes(job.closes_on)}</span></> : t('careers.rolling')}</p>
          <Link to={`/careers/${job.slug}`} className={`${btn.primaryBase} group gap-2 px-6 py-3 text-xs sm:text-sm font-semibold shadow-[0_8px_22px_rgba(0,196,255,0.28)] hover:shadow-[0_12px_30px_rgba(0,196,255,0.38)]`}>
            <span>{t('careers.view_role')}</span>
            <Icon name="arrowRight" size={16} strokeWidth={2} className="transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
      </div>
    </article>
  )
}

/**
 * Careers (/careers). Reference Careers.tsx (full page): centred heading, perks strip,
 * "Open Positions" header with department dock, role list + inspector with the
 * "Pitch yourself" hint. Existing CMS sections (culture, approach) and the real
 * application form (résumé + explicit consent) follow in the same section style.
 */
export default function CareersPage() {
  const t = useUiText()
  const { page, hero } = usePageContent('careers')
  const jobs = useJobs()
  const all = useMemo(() => jobs.data ?? [], [jobs.data])
  const why = sec(page, 'why')
  const culture = sec(page, 'culture')
  const approach = sec(page, 'approach')
  const openings = sec(page, 'openings')
  const intern = sec(page, 'internships')
  const openApp = sec(page, 'open_application')
  const departments = useMemo(() => [ALL, ...Array.from(new Set(all.map((j) => j.department || GENERAL)))], [all])
  const [dept, setDept] = useState(ALL)
  const [selected, setSelected] = useState<number | null>(null)
  const visible = all.filter((j) => dept === ALL || (j.department || GENERAL) === dept)
  const current = visible.find((j) => j.id === selected) ?? visible[0]
  const hasInternships = all.some((j) => j.employment_type === 'internship')
  const SECTION = 'w-full max-w-[1180px] mx-auto px-4 sm:px-6 lg:px-8'

  return (
    <div className="bg-[#F8FAFC] relative overflow-hidden pt-24 sm:pt-36">
      <SlotBackground slot="careers.hero.background" variant="top" />
      <Seo title={hero.seo_title || hero.title} description={hero.seo_description || hero.hero_subtitle} />
      <div aria-hidden="true" className="absolute top-[22%] left-1/2 -translate-x-1/2 -translate-y-1/2 w-[880px] max-w-full h-[460px] pointer-events-none opacity-30" style={{ background: 'radial-gradient(ellipse, rgba(0, 196, 255, 0.14) 0%, rgba(155, 227, 223, 0.12) 45%, transparent 72%)' }} />

      <div className={`relative ${SECTION} pb-12 sm:pb-20`}>
        <SectionHeading as="h1" id="careers-hero-heading" heroGroup="page" icon="sparkles" eyebrow={hero.hero_eyebrow} title={hero.hero_title} highlight={hero.hero_highlight} description={hero.hero_subtitle} className="max-w-3xl !mb-6 sm:!mb-16" />

        {/* Perks strip */}
        {why && why.items.length > 0 && (
          <section aria-label={why.title || why.eyebrow || 'Why work with us'} className="mb-8 sm:mb-14">
            <ul data-motion="perks" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5">
              {why.items.map((it, i) => (
                <li key={it.title} className="rounded-2xl sm:rounded-[22px] bg-white border border-[#E2E8F0] p-5 shadow-[0_6px_20px_rgba(15,23,42,0.03)] hover:border-[#00C4FF]/55 hover:-translate-y-1 transition-all duration-300 group">
                  <span className="w-10 h-10 rounded-xl bg-[#E0F7FF] text-[#007DBC] flex items-center justify-center mb-3.5 group-hover:bg-gradient-to-br group-hover:from-[#00D4FF] group-hover:to-[#0088CC] group-hover:text-white transition-all duration-300" aria-hidden="true">
                    <Icon name={it.icon || PERK_ICONS[i % PERK_ICONS.length]} size={20} strokeWidth={2} />
                  </span>
                  <h2 className="text-[15px] font-bold text-[#0B132B] tracking-tight mb-1">{it.title}</h2>
                  {it.description && <p className="text-xs sm:text-[13px] text-[#64748B] leading-relaxed">{it.description}</p>}
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Open positions */}
        <section id="openings" aria-labelledby="openings-heading" className="scroll-mt-24">
          <div data-motion="fade-up" className="flex flex-wrap items-center justify-between gap-4 mb-6 sm:mb-8">
            <div>
              <h2 id="openings-heading" className="text-lg sm:text-xl font-bold text-[#0B132B] tracking-tight">
                {openings?.title || t('careers.openings_title')} {openings?.highlight && <Highlight>{openings.highlight}</Highlight>}
              </h2>
              <p className="text-xs sm:text-[13px] text-[#64748B]">{all.length ? t('careers.select_role') : openings?.body}</p>
            </div>
            {departments.length > 2 && (
              <div role="group" aria-label={t('careers.filter_label')} className="inline-flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl sm:rounded-full bg-white border border-[#E2E8F0]">
                {departments.map((d) => {
                  const on = dept === d
                  return (
                    <button
                      key={d}
                      type="button"
                      aria-pressed={on}
                      onClick={() => {
                        setDept(d)
                        setSelected(null)
                      }}
                      className={`px-3.5 sm:px-4 py-1.5 rounded-xl sm:rounded-full text-xs font-semibold transition-all duration-300 ${on ? 'tq-gradient-bg text-white shadow-[0_4px_14px_rgba(0,196,255,0.28)]' : 'text-[#64748B] hover:text-[#0B132B] hover:bg-[#F8FAFC]'}`}
                    >
                      {d === ALL ? t('careers.all_roles') : d === GENERAL ? t('careers.general_department') : d}
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          {jobs.isLoading ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8" role="status" aria-label="Loading openings">
              <Skeleton className="lg:col-span-5 h-[260px] rounded-[22px]" />
              <Skeleton className="lg:col-span-7 h-[360px] rounded-[34px]" />
            </div>
          ) : jobs.isError ? (
            <ErrorState onRetry={() => jobs.refetch()} />
          ) : all.length === 0 ? (
            <div className="mx-auto max-w-xl rounded-[24px] border border-dashed border-[#CBD5E1] bg-white px-6 py-10 text-center">
              <span className="mx-auto w-11 h-11 rounded-xl bg-[#E0F7FF] text-[#007DBC] flex items-center justify-center" aria-hidden="true">
                <Icon name="briefcase" size={19} strokeWidth={2} />
              </span>
              <h3 className="mt-4 text-[18px] font-bold text-[#0B132B]">{t('careers.none_title')}</h3>
              <p className="mt-2 text-[13.5px] text-[#64748B]">{openApp?.body || t('careers.none_body')}</p>
              <SmartLink to="#apply" className={`${btn.primary} gap-2 mt-5 px-6 py-2.5 text-[13px]`}>
                <span>{t('careers.pitch')}</span>
                <Icon name="arrowDown" size={14} strokeWidth={2} />
              </SmartLink>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
              <div className="lg:col-span-5 space-y-3">
                <ul className="space-y-3" aria-label={t('careers.open_roles')}>
                  {visible.map((j) => {
                    const on = current?.id === j.id
                    return (
                      <li key={j.id}>
                        <div className={`relative rounded-[22px] border transition-all duration-300 group overflow-hidden ${on ? 'bg-white border-[#00C4FF] shadow-[0_18px_40px_rgba(0,196,255,0.14)]' : 'bg-white/90 border-[#E2E8F0] hover:bg-white hover:border-[#00C4FF]/45 shadow-[0_4px_16px_rgba(15,23,42,0.02)]'}`}>
                          {on && <span className="absolute left-0 top-4 bottom-4 w-1 rounded-r-full bg-gradient-to-b from-[#00D4FF] to-[#0088CC]" aria-hidden="true" />}
                          <button type="button" onClick={() => setSelected(j.id)} aria-pressed={on} className="w-full text-left p-4 sm:p-5 pr-14 flex items-start gap-3.5">
                            <span className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${on ? 'bg-gradient-to-br from-[#00D4FF] to-[#0088CC] text-white' : 'bg-[#E0F7FF] text-[#007DBC]'}`} aria-hidden="true">
                              <Icon name={deptIcon(j.department)} size={20} strokeWidth={2} />
                            </span>
                            <span className="min-w-0">
                              {j.code && <span className="block mb-1 font-mono text-[10.5px] font-bold text-[#007DBC] uppercase tracking-wider">{j.code}</span>}
                              <span className={`block text-[15.5px] sm:text-base font-bold tracking-tight transition-colors ${on ? 'text-[#007DBC]' : 'text-[#0B132B] group-hover:text-[#007DBC]'}`}>{j.title}</span>
                              <span className="mt-2 flex items-center gap-1 text-[11.5px] text-[#64748B]">
                                <Icon name="pin" size={12} strokeWidth={2} className="text-[#007DBC] shrink-0" />
                                <span>{meta(j)}</span>
                              </span>
                            </span>
                          </button>
                          <Link to={`/careers/${j.slug}`} className="absolute top-4 right-4 w-8 h-8 rounded-full flex items-center justify-center text-[#6C7787] hover:text-[#007DBC] hover:bg-[#F0F9FF] transition-colors">
                            <Icon name="arrowRight" size={16} strokeWidth={2} className={`transition-transform duration-300 ${on ? 'text-[#007DBC] translate-x-0.5' : 'group-hover:translate-x-0.5'}`} />
                            <span className="sr-only">Details: {j.title}</span>
                          </Link>
                        </div>
                      </li>
                    )
                  })}
                </ul>
                <div className="rounded-2xl bg-gradient-to-r from-[#E0F7FF]/60 to-[#F8FAFC] border border-[#00C4FF]/25 p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-[#0B132B]">{openApp?.title || t('careers.exact_role')}</p>
                    <p className="text-[11.5px] text-[#64748B] mt-0.5">{t('careers.pitch_note')}</p>
                  </div>
                  <SmartLink to="#apply" className="px-3.5 py-2 rounded-full bg-white border border-[#E2E8F0] hover:border-[#0088CC] text-xs font-semibold text-[#007DBC] transition-colors whitespace-nowrap">
                    {t('careers.pitch_button')}
                  </SmartLink>
                </div>
              </div>
              <div className="lg:col-span-7 lg:sticky lg:top-28">{current && <RoleInspector job={current} />}</div>
            </div>
          )}
          {intern && !hasInternships && intern.body && (
            <p className="mt-6 text-center text-[13px] text-[#64748B]">
              <span className="font-semibold text-[#0B132B]">{intern.title} </span>
              {intern.body}
            </p>
          )}
        </section>
      </div>

      {/* Culture + approach (existing CMS sections) */}
      {(culture || (approach && approach.items.length > 0)) && (
        <section aria-label={t('careers.how_we_work')} className="relative border-t border-[#E2E8F0] py-12 sm:py-16">
          <div className={`${SECTION} grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start`}>
            {culture && (
              <div data-motion="reveal" className="lg:col-span-5">
                <span className="inline-block px-3 py-1 rounded-full bg-[#0088CC]/10 text-[#007DBC] text-[11px] font-semibold uppercase tracking-wider">{culture.eyebrow}</span>
                <h2 className="mt-3 text-[24px] sm:text-[30px] font-bold tracking-tight text-[#0B132B] leading-tight">
                  {culture.title} {culture.highlight && <Highlight>{culture.highlight}</Highlight>}
                </h2>
                <div className="mt-3 space-y-3 text-[14px] text-[#64748B] leading-relaxed">
                  <Paragraphs text={culture.body} />
                </div>
              </div>
            )}
            {approach && approach.items.length > 0 && (
              <div className={culture ? 'lg:col-span-7' : 'lg:col-span-12'}>
                <h2 className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#007DBC]">{approach.eyebrow || approach.title}</h2>
                {approach.eyebrow && <p className="mt-1 text-[18px] sm:text-[20px] font-bold text-[#0B132B]">{approach.title}</p>}
                <ol data-motion="perks" className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  {approach.items.map((it, i) => (
                    <li key={it.title} className="rounded-2xl sm:rounded-[22px] bg-white border border-[#E2E8F0] p-5 shadow-[0_6px_20px_rgba(15,23,42,0.03)] hover:border-[#00C4FF]/55 hover:-translate-y-1 transition-all duration-300">
                      <span className="font-mono text-[11px] font-bold text-[#007DBC]">{nn(i + 1)}</span>
                      <h3 className="mt-2 text-[15px] font-bold text-[#0B132B] tracking-tight">{it.title}</h3>
                      {it.description && <p className="mt-1 text-xs sm:text-[13px] text-[#64748B] leading-relaxed">{it.description}</p>}
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        </section>
      )}

      <CustomSections page={page} />

      {/* General application */}
      <section id="apply" aria-labelledby="apply-heading" className="relative border-t border-[#E2E8F0] py-12 sm:py-20 scroll-mt-24">
        <div className={`${SECTION} grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start`}>
          <div data-motion="reveal" className="lg:col-span-4 lg:sticky lg:top-28">
            <span className="inline-block px-3 py-1 rounded-full bg-[#0088CC]/10 text-[#007DBC] text-[11px] font-semibold uppercase tracking-wider">{openApp?.eyebrow || t('careers.pitch')}</span>
            <h2 id="apply-heading" className="mt-3 text-[24px] sm:text-[30px] font-bold tracking-tight text-[#0B132B] leading-tight">
              {openApp?.title || t('careers.right_role')}
            </h2>
            {openApp?.body && <p className="mt-3 text-[14px] text-[#64748B] leading-relaxed">{openApp.body}</p>}
            <ol className="mt-6 space-y-3">
              {APPLY_STEPS.map((s, i) => (
                <li key={s} className="flex gap-3 text-[13px] leading-relaxed text-[#475569]">
                  <span className="w-6 h-6 shrink-0 rounded-full bg-[#E0F7FF] font-mono text-[11px] font-bold text-[#007DBC] flex items-center justify-center" aria-hidden="true">
                    {i + 1}
                  </span>
                  {t(s)}
                </li>
              ))}
            </ol>
          </div>
          <div className="lg:col-span-8">
            <ApplicationForm openings={all} />
          </div>
        </div>
      </section>
    </div>
  )
}
