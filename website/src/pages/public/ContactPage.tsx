import { useEffect, useRef, type ReactNode } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'

import { sec } from '../../components/content/blocks'
import { CustomSections } from '../../components/content/CustomSections'
import { InquiryForm } from '../../components/forms/InquiryForm'
import { Seo } from '../../components/layout/Seo'
import { FaqExplorer } from '../../components/sections/home'
import { SectionHeading, btn } from '../../components/site/primitives'
import { Icon } from '../../components/ui/Icon'
import { SocialLinks, usableSocialLinks } from '../../components/ui/SocialIcon'
import { readContactParams } from '../../lib/contact'
import { useReducedMotion } from '../../lib/hooks'
import { useFaqs, useSiteSettings } from '../../lib/queries'
import { useUiText, type UiTextKey } from '../../lib/uiText'
import { usePageContent } from './usePageContent'
import { SlotBackground, SlotImage, useHasSlotImage } from '../../components/site/SlotImage'

/** What a visitor can expect after pressing "Send" — only facts the site already states. */
/** "What happens next" steps (wording: Admin → Interface text → Start a project). */
const NEXT_STEPS: UiTextKey[] = ['contact.step_1', 'contact.step_2', 'contact.step_3']

const waLink = (n: string) => `https://wa.me/${n.replace(/[^\d]/g, '')}`
const telLink = (n: string) => `tel:${n.replace(/[^\d+]/g, '')}`

/** Reference hero visual: luminous portal + animated SVG signal flow (decorative). */
/** Start a Project illustration: the administrator's picture, or the animated flow. */
function ContactIllustration() {
  const has = useHasSlotImage('contact.hero.illustration')
  if (!has) return <FlowPortal />
  return (
    <div data-hero="page" className="lg:col-span-6 relative h-[320px] sm:h-[350px] flex items-center justify-center select-none">
      <SlotImage slot="contact.hero.illustration" eager className="block w-full h-full object-contain">
        <FlowPortal />
      </SlotImage>
    </div>
  )
}

function FlowPortal() {
  const t = useUiText()
  const reduced = useReducedMotion()
  // Data particles riding the wires (reference SMIL animateMotion). Under reduced motion they
  // are not rendered at all: an un-animated <circle> would sit at the SVG origin (top-left).
  const dot = (r: number, fill: string, dur: string, begin: string, path: string) =>
    reduced ? null : (
      <circle r={r} fill={fill}>
        <animateMotion dur={dur} begin={begin} repeatCount="indefinite" path={path} />
      </circle>
    )
  const P1 = 'M 110 52 C 165 52, 178 135, 224 135'
  const P2 = 'M 246 135 C 295 135, 305 50, 345 50'
  const P3 = 'M 246 135 C 290 135, 315 135, 352 135'
  const P4 = 'M 246 135 C 295 135, 305 218, 345 218'
  return (
    <div data-hero="page" className="lg:col-span-6 relative h-[320px] sm:h-[350px] flex items-center justify-center select-none" aria-hidden="true">
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <div className="absolute w-[340px] h-[340px] sm:w-[370px] sm:h-[370px] rounded-full" style={{ background: 'radial-gradient(circle, rgba(0, 212, 255, 0.24) 0%, rgba(0, 136, 204, 0.08) 48%, transparent 72%)' }} />
        <div className="absolute w-[300px] h-[300px] sm:w-[325px] sm:h-[325px] rounded-full border border-[#00C4FF]/20 bg-gradient-to-b from-white/75 via-[#E0F7FF]/25 to-transparent" />
        <div className="relative w-[225px] h-[225px] sm:w-[245px] sm:h-[245px] rounded-full p-[3px] bg-gradient-to-b from-[#00E5FF] via-[#00A3E0] to-[#00C4FF]/25 shadow-[0_0_50px_rgba(0,212,255,0.40),inset_0_0_24px_rgba(0,212,255,0.30)]">
          <div className="w-full h-full rounded-full relative overflow-hidden" style={{ background: 'radial-gradient(circle at 50% 42%, #FFFFFF 0%, #E0F7FF 55%, #BAE6FD 100%)' }}>
            <div className="absolute inset-2 rounded-full border border-white/80" />
            <span className="absolute top-7 left-11 w-1.5 h-1.5 rounded-full bg-white shadow-[0_0_8px_#00D4FF] motion-safe:animate-pulse" />
            <span className="absolute top-12 right-9 w-1 h-1 rounded-full bg-[#0088CC]/60 motion-safe:animate-ping" style={{ animationDuration: '3s' }} />
          </div>
        </div>
        <div className="absolute bottom-5 sm:bottom-6 left-1/2 -translate-x-1/2 flex flex-col items-center">
          <div className="w-[165px] sm:w-[185px] h-[22px] rounded-[100%] bg-gradient-to-b from-white via-[#F0F9FF] to-[#BAE6FD] border border-white shadow-[0_4px_18px_rgba(0,196,255,0.35)]" />
          <div className="-mt-2.5 w-[200px] sm:w-[225px] h-[24px] rounded-[100%] bg-gradient-to-b from-[#E0F7FF]/90 to-white/95 border border-[#00C4FF]/35 shadow-[0_8px_24px_rgba(0,136,204,0.16)] -z-10" />
          <div className="-mt-3 w-[235px] sm:w-[260px] h-[24px] rounded-[100%] bg-gradient-to-r from-transparent via-[#00C4FF]/25 to-transparent blur-[1px] -z-20" />
        </div>
      </div>
      <div className="relative z-10 w-full max-w-[490px] h-[270px] sm:h-[290px]">
        <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 460 270" fill="none" preserveAspectRatio="none">
          <path d={P1} stroke="#CBD5E1" strokeWidth="2" />
          <path d={P1} stroke="#00C4FF" strokeWidth="2.2" strokeDasharray="5 5" />
          {dot(4, '#0088CC', '1.9s', '0s', P1)}
          <path d={P2} stroke="#CBD5E1" strokeWidth="1.8" />
          {dot(3.2, '#00C4FF', '2.1s', '0.2s', P2)}
          <path d={P3} stroke="#CBD5E1" strokeWidth="1.8" />
          {dot(3.2, '#0088CC', '1.8s', '0.5s', P3)}
          <path d={P4} stroke="#CBD5E1" strokeWidth="1.8" />
          {dot(3.2, '#10B981', '2.2s', '0.8s', P4)}
        </svg>
        <div className="absolute top-4 left-2 sm:left-4 z-20 inline-flex items-center gap-2.5 px-3.5 py-2 rounded-2xl bg-white/95 backdrop-blur-sm border border-[#00C4FF]/55 shadow-[0_10px_28px_rgba(0,196,255,0.16)]">
          <span className="w-8 h-8 rounded-xl bg-[#E0F7FF] text-[#007DBC] flex items-center justify-center shrink-0">
            <Icon name="sparkles" size={16} strokeWidth={2} className="motion-safe:animate-pulse" />
          </span>
          <span>
            <span className="block font-mono text-[9px] uppercase tracking-wider text-[#007DBC] font-bold leading-none mb-0.5">{t('contact.flow_input')}</span>
            <span className="text-xs sm:text-[13px] font-bold text-[#0B132B]">{t('contact.idea')}</span>
          </span>
        </div>
        <div className="absolute bottom-4 left-2 sm:left-4 z-20 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/95 backdrop-blur-sm border border-[#E2E8F0] shadow-[0_8px_20px_rgba(15,23,42,0.06)]">
          <Icon name="shield" size={14} strokeWidth={2} className="text-emerald-600" />
          <span className="font-mono text-[10px] font-semibold text-[#475569]">{t('contact.read_by_person')}</span>
        </div>
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 flex items-center justify-center">
          <div className="absolute w-24 h-24 rounded-full border border-dashed border-[#00C4FF]/55 motion-safe:animate-[spin_20s_linear_infinite]" />
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#0B132B] via-[#0F244A] to-[#0B132B] border border-[#00E5FF]/65 shadow-[0_14px_34px_rgba(0,136,204,0.36)] flex flex-col items-center justify-center text-white">
            <Icon name="rocket" size={24} strokeWidth={2} className="text-[#00D4FF] mb-0.5 motion-safe:animate-bounce" style={{ animationDuration: '2.8s' }} />
            <span className="font-mono text-[8px] tracking-widest text-[#00C4FF] font-bold">{t('contact.flow_brand')}</span>
          </div>
        </div>
        <div className="absolute top-4 right-2 sm:right-4 z-20 px-3.5 py-2 rounded-full bg-white/95 backdrop-blur-sm border border-[#E2E8F0] shadow-[0_8px_22px_rgba(15,23,42,0.06)] flex items-center gap-2">
          <Icon name="cpu" size={14} strokeWidth={2} className="text-[#007DBC]" />
          <span className="font-mono text-[10.5px] font-bold text-[#0B132B]">{t('contact.flow_architecture')}</span>
        </div>
        <div className="absolute top-1/2 -translate-y-1/2 right-1 sm:right-2 z-20 px-3.5 py-2 rounded-full bg-white/95 backdrop-blur-sm border border-[#00C4FF]/50 shadow-[0_10px_24px_rgba(0,196,255,0.14)] flex items-center gap-2">
          <Icon name="code" size={14} strokeWidth={2} className="text-[#007DBC]" />
          <span className="font-mono text-[10.5px] font-bold text-[#007DBC]">{t('contact.flow_development')}</span>
        </div>
        <div className="absolute bottom-4 right-2 sm:right-4 z-20 px-3.5 py-2 rounded-full bg-white/95 backdrop-blur-sm border border-emerald-200/90 shadow-[0_8px_22px_rgba(16,185,129,0.10)] flex items-center gap-2">
          <Icon name="checkCircle" size={14} strokeWidth={2} className="text-emerald-600" />
          <span className="font-mono text-[10.5px] font-bold text-emerald-700">{t('contact.flow_launch')}</span>
        </div>
      </div>
    </div>
  )
}

/**
 * Start a Project (/contact — existing URL kept; /start-a-project and /project
 * redirect here). Reference StartAProjectPage.tsx: split hero (heading + portal flow),
 * inquiry form card beside direct channels and the consultation card. The existing
 * FAQ section follows. Deep links (?topic, ?type, ?about, #message) keep working.
 */
export default function ContactPage() {
  const t = useUiText()
  const { page, hero } = usePageContent('contact')
  const { data: site } = useSiteSettings()
  const faqs = useFaqs()
  const [params] = useSearchParams()
  const { hash } = useLocation()
  const reduced = useReducedMotion()
  const callRef = useRef<HTMLDivElement>(null)
  const deep = readContactParams(params)
  const start = sec(page, 'start_project')
  const general = sec(page, 'general')
  const collab = sec(page, 'collaboration')
  const details = sec(page, 'details')
  const call = sec(page, 'call')
  const faqSec = sec(page, 'faq')
  const topic = deep.topic ?? 'project'
  const phone = site?.phone
  const whatsapp = site?.whatsapp_number
  const socials = usableSocialLinks(site?.social_links)
  const scrollTo = (el: Element | null, block: ScrollLogicalPosition = 'start') => el?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block })

  useEffect(() => {
    if (hash !== '#message') return
    const id = requestAnimationFrame(() => document.getElementById('message')?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' }))
    return () => cancelAnimationFrame(id)
  }, [hash, params, reduced])

  const channel = (icon: string, label: string, value: ReactNode, tone: 'ice' | 'emerald' = 'ice') => (
    <div className="flex items-center gap-3">
      <span className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${tone === 'emerald' ? 'bg-emerald-50 text-emerald-700' : 'bg-[#E0F7FF] text-[#007DBC]'}`} aria-hidden="true">
        <Icon name={icon} size={16} strokeWidth={2.2} />
      </span>
      <div className="min-w-0">
        <span className="block text-[10px] font-mono text-[#6C7787] uppercase tracking-wider">{label}</span>
        {value}
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-[#F8FAFC] relative overflow-x-clip pt-28 sm:pt-32 lg:pt-36">
      <SlotBackground slot="contact.hero.background" variant="top" />
      <Seo title={hero.seo_title || hero.title} description={hero.seo_description || hero.hero_subtitle} />
      <div aria-hidden="true" className="absolute top-16 left-1/2 -translate-x-1/2 w-full max-w-[1160px] h-[520px] pointer-events-none opacity-35" style={{ background: 'radial-gradient(ellipse at 50% 0%, rgba(0, 196, 255, 0.16) 0%, rgba(155, 227, 223, 0.10) 45%, transparent 72%)' }} />

      <div className="relative w-full max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8 pb-16 sm:pb-24">
        {/* Split hero */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center mb-12 sm:mb-16">
          <div className="lg:col-span-6 flex flex-col items-start text-left">
            <SectionHeading as="h1" id="contact-hero-heading" align="left" heroGroup="page" icon="sparkles" eyebrow={hero.hero_eyebrow || t('common.start_project')} title={hero.hero_title} highlight={hero.hero_highlight} description={hero.hero_subtitle} className="!mb-6 max-w-xl" />
            <div data-hero="page" className="flex flex-wrap items-center gap-3">
              <button type="button" onClick={() => scrollTo(document.getElementById('message'))} className={`${btn.primaryBase} gap-2 px-6 py-3 text-xs sm:text-[13.5px] font-semibold shadow-[0_8px_25px_rgba(0,196,255,0.28)] hover:shadow-[0_12px_32px_rgba(0,196,255,0.38)]`}>
                <span>{hero.hero_cta_label || t('default.contact_hero_cta')}</span>
                <Icon name="arrowRight" size={14} strokeWidth={2} />
              </button>
              {call && (phone || whatsapp) && (
                <button type="button" onClick={() => scrollTo(callRef.current, 'center')} className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-white border border-[#E2E8F0] text-[#0B132B] text-xs sm:text-[13.5px] font-medium shadow-[0_4px_14px_rgba(15,23,42,0.03)] hover:border-[#0088CC]/40 hover:text-[#007DBC] transition-all">
                  <Icon name="calendar" size={14} strokeWidth={2} className="text-[#007DBC]" />
                  <span>{hero.hero_secondary_label || call.cta_label || t('default.contact_hero_secondary')}</span>
                </button>
              )}
            </div>
          </div>
          <ContactIllustration />
        </div>

        {/* Form + channels */}
        <div id="message" className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start scroll-mt-28">
          <section aria-labelledby="start-heading" data-motion="fade-up" className="lg:col-span-7 bg-white rounded-3xl border border-[#E2E8F0] shadow-[0_16px_45px_rgba(15,23,42,0.04)] p-6 sm:p-8 lg:p-9 relative overflow-hidden">
            <div aria-hidden="true" className="absolute top-0 left-8 right-8 h-[2px] bg-gradient-to-r from-transparent via-[#00C4FF]/70 to-transparent pointer-events-none" />
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-6 border-b border-[#F1F5F9]">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-lg bg-[#E0F7FF] text-[#007DBC] flex items-center justify-center" aria-hidden="true">
                  <Icon name="sparkles" size={14} strokeWidth={2} />
                </span>
                <h2 id="start-heading" className="text-base sm:text-lg font-bold text-[#0B132B] tracking-tight">
                  {start?.title ?? t('contact.inquiry_title')}
                </h2>
              </div>
              {site?.accepting_projects && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#F8FAFC] border border-[#E2E8F0] text-[11px] font-medium text-[#64748B]">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 motion-safe:animate-pulse" aria-hidden="true" />
                  {site.availability_text || t('footer.accepting')}
                </span>
              )}
            </div>
            {start?.body && <p className="-mt-2 mb-5 text-[13px] text-[#64748B] leading-relaxed">{start.body}</p>}
            <InquiryForm embedded key={`${topic}|${deep.type ?? ''}|${deep.about ?? ''}`} defaultType={topic} defaultProjectType={deep.type} defaultMessage={deep.about ? `Regarding ${deep.about}: ` : ''} />
          </section>

          <aside className="lg:col-span-5 space-y-6" aria-label={t('contact.other_ways')}>
            <div data-motion="fade-up" className="bg-white border border-[#E2E8F0] rounded-3xl p-5 sm:p-6 shadow-[0_16px_45px_rgba(15,23,42,0.03)] space-y-3.5">
              <h3 className="block text-[11px] font-mono font-bold text-[#007DBC] uppercase tracking-wider mb-2">{details?.title ?? t('contact.direct_channels')}</h3>
              {site?.contact_email &&
                channel(
                  'mail',
                  t('contact.channel_email'),
                  <a href={`mailto:${site.contact_email}`} className="text-xs sm:text-sm font-semibold text-[#0B132B] hover:text-[#007DBC] transition-colors break-all">
                    {site.contact_email}
                  </a>,
                )}
              {phone &&
                channel(
                  'phone',
                  t('contact.channel_phone'),
                  <a href={telLink(phone)} className="text-xs sm:text-sm font-semibold text-[#0B132B] hover:text-[#007DBC] transition-colors">
                    {phone}
                  </a>,
                )}
              {whatsapp &&
                channel(
                  'message',
                  t('contact.channel_whatsapp'),
                  <a href={waLink(whatsapp)} target="_blank" rel="noopener noreferrer" className="text-xs sm:text-sm font-semibold text-[#0B132B] hover:text-emerald-700 transition-colors">
                    {whatsapp}
                    <span className="sr-only"> {t('contact.opens_whatsapp')}</span>
                  </a>,
                  'emerald',
                )}
              {site?.address && channel('pin', t('contact.channel_location'), <span className="text-xs sm:text-sm font-semibold text-[#0B132B] whitespace-pre-line">{site.address}</span>)}
              {!site?.contact_email && !phone && <p className="text-[13px] text-[#475569]">{t('contact.no_channels')}</p>}
              {socials.length > 0 && (
                <div className="pt-3.5 border-t border-[#F1F5F9]">
                  <p className="mb-2.5 text-[11px] font-mono text-[#6C7787] uppercase tracking-wider">{t('contact.follow')}</p>
                  <SocialLinks links={site?.social_links} owner={site?.site_name || 'Tavqen Technology'} round />
                </div>
              )}
            </div>

            {call && (phone || whatsapp) && (
              <div ref={callRef} data-motion="fade-up" className="rounded-3xl bg-gradient-to-br from-[#E0F7FF]/70 via-[#F0F9FF] to-white text-[#0B132B] p-6 sm:p-7 border border-[#00C4FF]/35 shadow-[0_16px_40px_rgba(0,196,255,0.08)] relative overflow-hidden">
                <div className="flex items-center gap-2 mb-3">
                  <span className="w-7 h-7 rounded-lg bg-white border border-[#00C4FF]/30 text-[#007DBC] flex items-center justify-center" aria-hidden="true">
                    <Icon name="calendar" size={14} strokeWidth={2} />
                  </span>
                  {call.eyebrow && <span className="text-[10.5px] font-mono font-bold uppercase tracking-wider text-[#007DBC]">{call.eyebrow}</span>}
                </div>
                <h3 className="text-base sm:text-lg font-bold text-[#0B132B] mb-2 leading-snug">{call.title}</h3>
                {call.body && <p className="text-xs sm:text-[13px] text-[#64748B] leading-relaxed mb-5">{call.body}</p>}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 mb-4">
                  {phone && (
                    <a href={telLink(phone)} className={`${btn.primaryBase} flex-1 gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold shadow-[0_8px_20px_rgba(0,196,255,0.25)] hover:shadow-[0_12px_28px_rgba(0,196,255,0.35)]`}>
                      <Icon name="phone" size={14} strokeWidth={2.2} />
                      <span>{call.cta_label || t('contact.call', { phone })}</span>
                    </a>
                  )}
                  {whatsapp && (
                    <a href={waLink(whatsapp)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-white border border-[#E2E8F0] text-[#0B132B] font-semibold text-xs sm:text-sm hover:border-[#0088CC] hover:text-[#007DBC] hover:scale-[1.02] active:scale-95 transition-all">
                      <Icon name="message" size={14} strokeWidth={2.2} className="text-emerald-700" />
                      <span>{t('contact.channel_whatsapp')}</span>
                      <span className="sr-only"> {t('common.opens_new_tab')}</span>
                    </a>
                  )}
                </div>
                {site?.office_hours && (
                  <p className="pt-3.5 border-t border-[#00C4FF]/20 flex items-center gap-2 text-[11px] text-[#64748B]">
                    <Icon name="clock" size={14} strokeWidth={2} className="text-[#007DBC] shrink-0" />
                    <span>{site.office_hours}</span>
                  </p>
                )}
              </div>
            )}

            <div data-motion="fade-up" className="bg-white border border-[#E2E8F0] rounded-3xl p-5 sm:p-6 shadow-[0_16px_45px_rgba(15,23,42,0.03)]">
              <h3 className="text-[11px] font-mono font-bold text-[#007DBC] uppercase tracking-wider">{t('contact.next_steps')}</h3>
              <ol className="mt-3.5 space-y-3">
                {NEXT_STEPS.map((step, i) => (
                  <li key={step} className="flex gap-3 text-[13px] leading-relaxed text-[#475569]">
                    <span className="w-6 h-6 shrink-0 rounded-full bg-[#E0F7FF] font-mono text-[11px] font-bold text-[#007DBC] flex items-center justify-center" aria-hidden="true">
                      {i + 1}
                    </span>
                    {t(step)}
                  </li>
                ))}
              </ol>
              {[general, collab].filter(Boolean).map((s) => (
                <p key={s!.key} className="mt-3 text-[12.5px] leading-relaxed text-[#64748B]">
                  {s!.body}
                </p>
              ))}
              <p className="mt-4 pt-4 border-t border-[#F1F5F9] text-[12.5px] text-[#475569]">
                {t('contact.job_question')}{' '}
                <Link to="/careers" className="font-semibold text-[#007DBC] hover:underline">
                  {t('contact.apply_careers')}
                </Link>
              </p>
            </div>
          </aside>
        </div>
      </div>

      {!!faqs.data?.length && <FaqExplorer faqs={faqs.data} section={faqSec} />}
      <CustomSections page={page} />
    </div>
  )
}
