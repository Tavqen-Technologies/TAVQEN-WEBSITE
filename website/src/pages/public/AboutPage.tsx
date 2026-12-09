import { sec } from '../../components/content/blocks'
import { CustomSections } from '../../components/content/CustomSections'
import { MediaImage } from '../../components/content/cards'
import { BrandMark, LogoMark } from '../../components/layout/Logo'
import { SiteLogo } from '../../components/layout/Navbar'
import tavqenFav from '../../assets/brand/tavqen-fav.webp'
import { Seo } from '../../components/layout/Seo'
import { Highlight, Paragraphs, SectionHeading, SmartLink, btn, nn } from '../../components/site/primitives'
import { Icon } from '../../components/ui/Icon'
import { Skeleton } from '../../components/ui/States'
import { useSiteSettings, useTeam } from '../../lib/queries'
import type { TeamMember } from '../../lib/types'
import { useUiText } from '../../lib/uiText'
import { usePageContent } from './usePageContent'
import { SlotBackground, SlotImage } from '../../components/site/SlotImage'

/*
 * Company (/about — existing URL kept; the design's /company redirects here).
 * Layout, class tokens and motion follow the reference CompanyPage.tsx: one #F8FAFC
 * canvas, 1120px sections separated by hairlines, two-column hero with the brand
 * emblem card, editorial story timeline, white vision/mission cards, values, framed
 * capability grid, future cards, CTA. Existing CMS sections without a reference slot
 * (philosophy, team, journey) use the same section and card tokens.
 */
const SECTION = 'w-full max-w-[1120px] mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 lg:py-16 border-t border-[#E2E8F0]'
const CARD =
  'bg-white rounded-[18px] sm:rounded-[20px] border border-[#E2E8F0] shadow-[0_4px_20px_rgba(15,23,42,0.03)] hover:border-[#00C4FF]/50 hover:shadow-[0_12px_30px_rgba(0,196,255,0.10)] hover:-translate-y-1 transition-all duration-300'
const ICON_BOX = 'rounded-xl bg-[#E0F7FF] text-[#007DBC] flex items-center justify-center shrink-0'
const EYEBROW = 'text-[11px] font-mono font-medium tracking-[0.12em] uppercase text-[#007DBC]'
const DOTS = { backgroundImage: 'radial-gradient(circle, rgba(0, 136, 204, 0.14) 1px, transparent 1px)', backgroundSize: '18px 18px' }

const VALUE_ICONS = ['target', 'shield', 'users', 'lightbulb', 'refresh', 'award']

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('')
}

function MemberCard({ m }: { m: TeamMember }) {
  return (
    <article className={`${CARD} h-full p-5 sm:p-6`}>
      <div className="flex items-center gap-3.5">
        {m.photo ? (
          <MediaImage media={m.photo} className="w-12 h-12 rounded-xl object-cover border border-[#E2E8F0]" />
        ) : (
          <SlotImage slot="team.default.photo" className="w-12 h-12 rounded-xl object-cover border border-[#E2E8F0]">
            <span className={`w-12 h-12 ${ICON_BOX} font-mono text-[13px] font-bold`} aria-hidden="true">
              {initials(m.name)}
            </span>
          </SlotImage>
        )}
        <div className="min-w-0">
          <h3 className="text-sm sm:text-[15px] font-semibold text-[#0B132B] truncate">{m.name}</h3>
          <p className={`${EYEBROW} truncate`}>{m.position}</p>
        </div>
      </div>
      {m.biography && <p className="mt-3 text-xs sm:text-[13px] text-[#64748B] leading-relaxed line-clamp-4">{m.biography}</p>}
      {m.skills.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1.5">
          {m.skills.slice(0, 5).map((s) => (
            <li key={s} className="px-2 py-0.5 rounded-md bg-[#F8FAFC] border border-[#E2E8F0] font-mono text-[10px] font-semibold text-[#64748B]">
              {s}
            </li>
          ))}
        </ul>
      )}
    </article>
  )
}

export default function AboutPage() {
  const t = useUiText()
  const { page, hero } = usePageContent('about')
  const { data: settings } = useSiteSettings()
  const team = useTeam()
  const members = team.data ?? []
  const intro = sec(page, 'introduction')
  const story = sec(page, 'story')
  const mission = sec(page, 'mission')
  const vision = sec(page, 'vision')
  const direction = sec(page, 'direction')
  const values = sec(page, 'values')
  const philosophy = sec(page, 'philosophy')
  const teamSec = sec(page, 'team')
  const journey = sec(page, 'journey')
  const capabilities = sec(page, 'capabilities')
  const future = sec(page, 'future')
  const cta = sec(page, 'cta')
  const address = settings?.address?.trim()
  const city = address?.split(',')[0]?.trim()
  const chapters = [intro, story].filter(Boolean)
  const status = settings?.availability_text || (settings?.accepting_projects ? t('about.accepting') : '')

  return (
    <div className="relative min-h-screen bg-[#F8FAFC] text-[#0B132B] pt-24 sm:pt-32 pb-12 sm:pb-20 overflow-x-clip">
      <SlotBackground slot="company.hero.background" variant="top" />
      <Seo title={hero.seo_title || hero.title} description={hero.seo_description || hero.hero_subtitle} />
      <div
        aria-hidden="true"
        className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-[1200px] h-[480px] pointer-events-none opacity-30"
        style={{ background: 'radial-gradient(ellipse at 50% 0%, rgba(0, 196, 255, 0.14) 0%, rgba(155, 227, 223, 0.10) 45%, transparent 70%)' }}
      />

      {/* 1 — hero */}
      <section aria-labelledby="about-hero-heading" className="relative z-10 w-full max-w-[1120px] mx-auto px-4 sm:px-6 lg:px-8 pb-10 sm:pb-14 lg:pb-16 lg:pt-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
          <div className="lg:col-span-7 min-w-0 flex flex-col items-start text-left">
            {hero.hero_eyebrow && (
              <div data-hero="page" className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E0F7FF] border border-[#00C4FF]/30 text-[#007DBC] text-[11px] font-semibold tracking-wide uppercase mb-4">
                <Icon name="sparkles" size={14} strokeWidth={2} className="text-[#00C4FF]" />
                <span>{hero.hero_eyebrow}</span>
              </div>
            )}
            <h1 id="about-hero-heading" data-hero="page" className="text-[28px] sm:text-4xl lg:text-[44px] font-medium tracking-[-0.035em] text-[#0B132B] leading-[1.15] mb-4 max-w-2xl">
              {hero.hero_title}{' '}
              {hero.hero_highlight && <span className="bg-gradient-to-r from-[#00D4FF] via-[#0088CC] to-[#006699] bg-clip-text text-transparent">{hero.hero_highlight}</span>}
            </h1>
            {hero.hero_subtitle && (
              <p data-hero="page" className="text-[13px] sm:text-[16px] text-[#64748B] leading-relaxed max-w-xl mb-4">
                {hero.hero_subtitle}
              </p>
            )}
            {address && (
              <p data-hero="page" className="inline-flex items-center gap-1.5 text-xs text-[#475569] font-medium mb-6">
                <Icon name="pin" size={14} strokeWidth={2} className="text-[#007DBC] shrink-0" />
                <span>{address}</span>
              </p>
            )}
            <div data-hero="page" className="flex flex-wrap items-center gap-3">
              <SmartLink to={hero.hero_cta_url || '#story'} className={`${btn.primary} gap-2 px-5 sm:px-7 py-2.5 sm:py-3 text-xs sm:text-[13.5px]`}>
                <span>{hero.hero_cta_label || t('default.about_hero_cta')}</span>
                <Icon name="arrowRight" size={14} strokeWidth={2} />
              </SmartLink>
              <SmartLink
                to={hero.hero_secondary_url || '/contact'}
                className={`${btn.secondary} gap-2 px-5 sm:px-7 py-2.5 sm:py-3 text-xs sm:text-[13.5px] shadow-[0_4px_16px_rgba(0,0,0,0.04)] hover:bg-white hover:shadow-[0_8px_24px_rgba(0,196,255,0.12)] hover:scale-[1.02] active:scale-95`}
              >
                <span>{hero.hero_secondary_label || t('common.start_project')}</span>
                <Icon name="arrowUpRight" size={14} strokeWidth={2} />
              </SmartLink>
            </div>
          </div>

          {/* Brand emblem card */}
          <div data-hero="page" className="lg:col-span-5 flex justify-center min-w-0" aria-hidden="true">
            <div className="relative w-full max-w-[340px] sm:max-w-[370px] aspect-square rounded-3xl bg-white border border-[#E2E8F0] p-5 sm:p-7 shadow-[0_12px_36px_rgba(15,23,42,0.05)] flex flex-col justify-between overflow-hidden">
              <div className="absolute -top-12 -right-12 w-48 h-48 pointer-events-none opacity-30 blur-xl" style={{ background: 'radial-gradient(circle, #00C4FF 0%, transparent 70%)' }} />
              <div className="flex items-center justify-between gap-2 z-10">
                <span>
                  <SiteLogo className="h-4 sm:h-5 w-auto object-contain opacity-90" />
                </span>
                {status && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#F8FAFC] border border-[#E2E8F0] text-[10.5px] font-mono font-medium text-[#64748B] max-w-[55%] truncate">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 motion-safe:animate-pulse shrink-0" />
                    <span className="truncate">{status}</span>
                  </span>
                )}
              </div>
              <div className="my-auto py-4 flex items-center justify-center relative">
                <div className="absolute w-40 h-40 sm:w-44 sm:h-44 rounded-full border border-dashed border-[#00C4FF]/35 pointer-events-none motion-safe:animate-[spin_24s_linear_infinite]" />
                <div className="absolute w-32 h-32 sm:w-36 sm:h-36 rounded-full border border-[#0088CC]/20 pointer-events-none motion-safe:animate-[spin_16s_linear_infinite_reverse]" />
                <div className="absolute w-24 h-24 rounded-full bg-[#00C4FF]/20 blur-xl pointer-events-none" />
                <div data-float className="relative z-10 w-20 h-20 rounded-2xl bg-gradient-to-br from-[#0B132B] via-[#0F244A] to-[#0B132B] border border-[#00C4FF]/50 flex items-center justify-center shadow-[0_10px_30px_rgba(0,196,255,0.25)]">
                  <SlotImage slot="company.hero.logo" className="w-12 h-12 sm:w-14 sm:h-14 object-contain drop-shadow-[0_2px_8px_rgba(0,196,255,0.5)]">
                    <BrandMark
                      size={56}
                      className="w-12 h-12 sm:w-14 sm:h-14 drop-shadow-[0_2px_8px_rgba(0,196,255,0.5)]"
                      fallback={<img src={tavqenFav} alt="" width={56} height={56} className="w-12 h-12 sm:w-14 sm:h-14 object-contain drop-shadow-[0_2px_8px_rgba(0,196,255,0.5)]" />}
                    />
                  </SlotImage>
                  <span className="absolute top-1 left-1 w-1.5 h-1.5 border-t border-l border-[#00C4FF]/60" />
                  <span className="absolute bottom-1 right-1 w-1.5 h-1.5 border-b border-r border-[#00C4FF]/60" />
                </div>
              </div>
              <div className="pt-3 border-t border-[#F1F5F9] flex items-center justify-between gap-2 text-[11.5px] text-[#64748B] z-10">
                <span className="flex items-center gap-1.5 min-w-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#0088CC] shrink-0" />
                  <span className="truncate">{city || settings?.site_name}</span>
                </span>
                {settings?.tagline && <span className="font-mono text-[11px] text-[#007DBC] font-medium tracking-wide truncate">{settings.tagline}</span>}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2 — story: editorial anchor + blueprint timeline */}
      {chapters.length > 0 && (
        <section id="story" aria-labelledby="story-heading" className={`relative z-10 ${SECTION} scroll-mt-24`}>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
            <div data-motion="reveal" className="lg:col-span-5 lg:sticky lg:top-28 min-w-0">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#E0F7FF]/80 border border-[#00C4FF]/25 mb-3">
                <span className="w-1.5 h-1.5 rounded-full bg-[#00C4FF]" />
                <span className={EYEBROW}>{story?.eyebrow || intro?.eyebrow || 'Our story'}</span>
              </div>
              <h2 id="story-heading" className="text-[22px] sm:text-[28px] lg:text-[32px] font-medium text-[#0B132B] tracking-[-0.03em] leading-[1.2] mb-4">
                {story?.title || intro?.title}
              </h2>
              <div className="flex items-center gap-2 mb-5" aria-hidden="true">
                <div className="w-12 h-1 rounded-full tq-accent-bg" />
                <div className="w-2.5 h-1 rounded-full bg-[#00C4FF]/40" />
              </div>
              <div className="inline-flex items-center gap-3 px-3.5 py-2.5 rounded-2xl bg-white border border-[#E2E8F0] shadow-[0_4px_16px_rgba(15,23,42,0.03)]">
                <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#00D4FF]/15 to-[#0088CC]/15 border border-[#00C4FF]/30 flex items-center justify-center text-[#007DBC]" aria-hidden="true">
                  <BrandMark size={18} fallback={<LogoMark size={18} />} />
                </span>
                <span className="text-left">
                  <span className="block text-[11px] font-semibold text-[#0B132B] leading-tight">{settings?.site_name || 'Tavqen Technology'}</span>
                  {intro?.title && story?.title && <span className="block text-[10.5px] font-mono text-[#64748B]">{intro.title}</span>}
                </span>
              </div>
            </div>
            <div
              data-motion="reveal"
              className="lg:col-span-7 min-w-0 relative rounded-[22px] sm:rounded-[26px] bg-gradient-to-br from-white via-[#F9FCFF] to-[#F0F9FF]/75 border border-[#00C4FF]/25 p-5 sm:p-8 shadow-[0_14px_40px_rgba(0,136,204,0.06)] overflow-hidden"
            >
              <div aria-hidden="true" className="absolute inset-0 pointer-events-none opacity-35" style={DOTS} />
              <div aria-hidden="true" className="absolute top-0 left-8 right-8 h-[2px] bg-gradient-to-r from-transparent via-[#00C4FF] to-transparent" />
              <ol className="relative z-10 space-y-6 sm:space-y-7">
                {chapters.map((s, i) => {
                  const last = i === chapters.length - 1
                  return (
                    <li key={s!.key} className="relative pl-7 sm:pl-9">
                      {!last && <span aria-hidden="true" className="absolute left-[9px] sm:left-[11px] top-6 bottom-[-24px] sm:bottom-[-28px] w-[1.5px] bg-gradient-to-b from-[#00C4FF] to-[#0088CC]/25" />}
                      <span
                        aria-hidden="true"
                        className={`absolute left-0 top-1 w-5 h-5 sm:w-6 sm:h-6 rounded-full border-2 border-[#00C4FF] flex items-center justify-center ${
                          last && i > 0 ? 'bg-[#0B132B] shadow-[0_4px_12px_rgba(0,196,255,0.25)]' : 'bg-white shadow-[0_0_0_4px_rgba(0,196,255,0.12)]'
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full ${last && i > 0 ? 'bg-[#00D4FF]' : 'bg-[#0088CC]'}`} />
                      </span>
                      <h3 className="text-[10.5px] font-mono font-semibold uppercase tracking-[0.14em] text-[#007DBC] mb-1.5">
                        {nn(i + 1)} · {s!.eyebrow || s!.title}
                      </h3>
                      {i === 0 ? (
                        <div className="space-y-3 text-[#0B132B] font-medium text-[14px] sm:text-[15.5px] leading-relaxed">
                          <Paragraphs text={s!.body} />
                        </div>
                      ) : (
                        <div className="rounded-xl bg-white/90 border border-[#E2E8F0] border-l-[3px] border-l-[#00C4FF] px-4 py-3.5 shadow-[0_4px_14px_rgba(15,23,42,0.02)] space-y-2 text-[13px] sm:text-sm text-[#475569] leading-relaxed">
                          <Paragraphs text={s!.body} />
                        </div>
                      )}
                    </li>
                  )
                })}
              </ol>
            </div>
          </div>
        </section>
      )}

      {/* 3 — vision & mission */}
      {(mission || vision) && (
        <section aria-labelledby="direction-heading" className={`relative z-10 ${SECTION}`}>
          <div data-motion="reveal">
            <SectionHeading id="direction-heading" eyebrow={direction?.eyebrow || 'Direction'} title={direction?.title || 'Our vision &'} highlight={direction?.highlight || 'mission'} description={direction?.body} className="!mb-6 sm:!mb-10" />
          </div>
          <div data-motion="stagger-soft" className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
            {[vision, mission].filter(Boolean).map((s, i) => (
              <article key={s!.key} className={`${CARD} p-5 sm:p-8`}>
                <span className={`w-10 h-10 mb-5 ${ICON_BOX}`} aria-hidden="true">
                  <Icon name={s === vision ? 'target' : 'compass'} size={18} strokeWidth={2} />
                </span>
                <span className={`${EYEBROW} mb-1.5 block`}>{s!.eyebrow || (i === 0 ? 'Our vision' : 'Our mission')}</span>
                <h3 className="text-base sm:text-lg font-semibold text-[#0B132B] tracking-tight leading-snug mb-2.5">{s!.title}</h3>
                {s!.body && (
                  <div className="space-y-2 text-[13px] sm:text-sm text-[#64748B] leading-relaxed">
                    <Paragraphs text={s!.body} />
                  </div>
                )}
              </article>
            ))}
          </div>
        </section>
      )}

      {/* 4 — values */}
      {values && values.items.length > 0 && (
        <section aria-labelledby="values-heading" className={`relative z-10 ${SECTION}`}>
          <div data-motion="reveal">
            <SectionHeading id="values-heading" eyebrow={values.eyebrow} title={values.title} highlight={values.highlight} description={values.body} className="!mb-6 sm:!mb-10" />
          </div>
          <ul data-motion="stagger-soft" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            {values.items.map((v, i) => (
              <li key={v.title} className={`${CARD} p-5 sm:p-6 group`}>
                <div className="flex items-center justify-between mb-3.5">
                  <span className={`w-9 h-9 !rounded-lg ${ICON_BOX} group-hover:bg-[#0088CC] group-hover:text-white transition-colors`} aria-hidden="true">
                    <Icon name={v.icon || VALUE_ICONS[i % VALUE_ICONS.length]} size={16} strokeWidth={2} />
                  </span>
                  <span className="font-mono text-xs font-medium text-[#6C7787]" aria-hidden="true">
                    {nn(i + 1)}
                  </span>
                </div>
                <h3 className="text-sm sm:text-[15px] font-semibold text-[#0B132B] mb-1.5 group-hover:text-[#0088CC] transition-colors">{v.title}</h3>
                {v.description && <p className="text-xs sm:text-[13px] text-[#64748B] leading-relaxed">{v.description}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* philosophy (existing CMS section) */}
      {philosophy && (
        <section aria-labelledby="philosophy-heading" className={`relative z-10 ${SECTION}`}>
          <SectionHeading id="philosophy-heading" eyebrow={philosophy.eyebrow} title={philosophy.title} highlight={philosophy.highlight} description={philosophy.body} className="!mb-0" />
        </section>
      )}

      {/* team + journey (existing CMS sections and team records) */}
      <section aria-labelledby="team-heading" className={`relative z-10 ${SECTION}`}>
        <SectionHeading id="team-heading" eyebrow={teamSec?.eyebrow || 'Team'} title={teamSec?.title || 'The people behind Tavqen.'} highlight={teamSec?.highlight} description={members.length ? teamSec?.body : undefined} className="!mb-6 sm:!mb-10" />
        {team.isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4" role="status" aria-label="Loading team">
            <Skeleton className="h-36 rounded-[20px]" />
            <Skeleton className="h-36 rounded-[20px]" />
            <Skeleton className="h-36 rounded-[20px]" />
          </div>
        ) : members.length ? (
          <ul data-motion="stagger-soft" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            {[...members.filter((m) => m.is_founder), ...members.filter((m) => !m.is_founder)].map((m) => (
              <li key={m.id}>
                <MemberCard m={m} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="mx-auto max-w-xl rounded-[20px] border border-dashed border-[#CBD5E1] bg-white px-6 py-8 text-center text-[13px] text-[#64748B]">
            <span className="block font-semibold text-[#0B132B]">{t('about.team_soon')}</span>
            {teamSec?.body}
          </p>
        )}

        {journey && journey.items.length > 0 && (
          <div data-motion="reveal" className="mt-10 sm:mt-14 mx-auto max-w-3xl relative rounded-[22px] sm:rounded-[26px] bg-gradient-to-br from-white via-[#F9FCFF] to-[#F0F9FF]/75 border border-[#00C4FF]/25 p-5 sm:p-8 shadow-[0_14px_40px_rgba(0,136,204,0.06)] overflow-hidden">
            <div aria-hidden="true" className="absolute inset-0 pointer-events-none opacity-35" style={DOTS} />
            <div className="relative z-10">
              <h3 className={EYEBROW}>{journey.eyebrow || 'Journey'}</h3>
              <p className="mt-1 mb-5 text-[18px] sm:text-[20px] font-medium tracking-[-0.02em] text-[#0B132B]">{journey.title}</p>
              <ol className="space-y-5">
                {journey.items.map((m, i) => (
                  <li key={m.title} className="relative pl-7 sm:pl-9">
                    {i < journey.items.length - 1 && <span aria-hidden="true" className="absolute left-[9px] sm:left-[11px] top-6 bottom-[-20px] w-[1.5px] bg-gradient-to-b from-[#00C4FF] to-[#0088CC]/25" />}
                    <span aria-hidden="true" className="absolute left-0 top-0.5 w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-white border-2 border-[#00C4FF] shadow-[0_0_0_4px_rgba(0,196,255,0.12)] flex items-center justify-center">
                      <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-[#0088CC]" />
                    </span>
                    <h4 className="text-[14px] sm:text-[15px] font-semibold text-[#0B132B]">{m.title}</h4>
                    {m.description && <p className="mt-1 text-[13px] text-[#64748B] leading-relaxed">{m.description}</p>}
                  </li>
                ))}
              </ol>
            </div>
          </div>
        )}
      </section>

      {/* 5 — capabilities: framed blueprint grid */}
      {capabilities && capabilities.items.length > 0 && (
        <section aria-labelledby="capabilities-heading" className={`relative z-10 ${SECTION}`}>
          <div data-motion="reveal">
            <SectionHeading id="capabilities-heading" eyebrow={capabilities.eyebrow} title={capabilities.title} highlight={capabilities.highlight} description={capabilities.body} className="!mb-6 sm:!mb-10" />
          </div>
          <div data-motion="reveal" className="relative rounded-[24px] sm:rounded-[28px] bg-gradient-to-br from-white via-[#F9FCFF] to-[#E0F7FF]/45 border border-[#00C4FF]/25 p-4 sm:p-6 lg:p-7 shadow-[0_14px_40px_rgba(0,136,204,0.05)] overflow-hidden">
            <div aria-hidden="true" className="absolute inset-0 pointer-events-none opacity-40" style={DOTS} />
            <div aria-hidden="true" className="absolute top-0 left-10 right-10 h-[2px] bg-gradient-to-r from-transparent via-[#00C4FF] to-transparent" />
            <ul data-motion="stagger-soft" className="relative z-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
              {capabilities.items.map((c, idx) => {
                const inner = (
                  <>
                    <span className="flex items-center justify-between gap-2 mb-4">
                      <span className="w-10 h-10 rounded-xl bg-[#E0F7FF] border border-[#00C4FF]/25 text-[#007DBC] flex items-center justify-center shrink-0 group-hover:bg-gradient-to-br group-hover:from-[#00D4FF] group-hover:to-[#0088CC] group-hover:text-white group-hover:shadow-[0_6px_16px_rgba(0,136,204,0.25)] transition-all duration-300" aria-hidden="true">
                        <Icon name={c.icon || 'code'} size={18} strokeWidth={2} />
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-[#F8FAFC] border border-[#E2E8F0] font-mono text-[10px] font-semibold text-[#6C7787] group-hover:border-[#00C4FF]/40 group-hover:text-[#0088CC] transition-colors" aria-hidden="true">
                        {nn(idx + 1)}
                      </span>
                    </span>
                    <span className="block">
                      {c.badge && (
                        <span className="inline-flex items-center gap-1.5 text-[10px] font-mono font-semibold uppercase tracking-[0.12em] text-[#007DBC] mb-1">
                          <span className="w-1 h-1 rounded-full bg-[#00C4FF]" aria-hidden="true" />
                          <span>{c.badge}</span>
                        </span>
                      )}
                      <span className="block text-sm sm:text-[15px] font-semibold text-[#0B132B] tracking-tight leading-snug group-hover:text-[#0088CC] transition-colors">{c.title}</span>
                      {c.description && <span className="mt-1 block text-[12px] text-[#64748B] leading-relaxed">{c.description}</span>}
                      <span className="mt-3.5 block h-[2px] w-full bg-[#F1F5F9] rounded-full overflow-hidden" aria-hidden="true">
                        <span className="block h-full w-6 group-hover:w-full tq-accent-bg rounded-full transition-all duration-500" />
                      </span>
                    </span>
                  </>
                )
                const cls =
                  'group relative h-full rounded-[18px] bg-white/95 hover:bg-white border border-[#E2E8F0] hover:border-[#00C4FF]/60 p-4 sm:p-5 shadow-[0_4px_16px_rgba(15,23,42,0.025)] hover:shadow-[0_14px_30px_rgba(0,136,204,0.10)] hover:-translate-y-1 transition-all duration-300 flex flex-col justify-between overflow-hidden'
                return (
                  <li key={c.title} className="flex">
                    {c.url ? (
                      <SmartLink to={c.url} className={`${cls} w-full`}>
                        {inner}
                      </SmartLink>
                    ) : (
                      <div className={`${cls} w-full`}>{inner}</div>
                    )}
                  </li>
                )
              })}
            </ul>
          </div>
        </section>
      )}

      {/* 6 — future */}
      {future && future.items.length > 0 && (
        <section aria-labelledby="future-heading" className={`relative z-10 ${SECTION}`}>
          <div data-motion="reveal">
            <SectionHeading id="future-heading" eyebrow={future.eyebrow} title={future.title} highlight={future.highlight} description={future.body} className="!mb-6 sm:!mb-10" />
          </div>
          <ol data-motion="stagger-soft" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
            {future.items.map((f, i) => (
              <li key={f.title} className={`${CARD} p-5 sm:p-6`}>
                <span className={`w-9 h-9 mb-3.5 !rounded-lg ${ICON_BOX}`} aria-hidden="true">
                  <Icon name={f.icon || 'rocket'} size={18} strokeWidth={2} />
                </span>
                <span className="text-[10px] font-mono font-medium text-[#007DBC] uppercase tracking-wider block mb-1">{f.category || nn(i + 1)}</span>
                <h3 className="text-sm sm:text-[15px] font-semibold text-[#0B132B] tracking-tight mb-1.5">{f.title}</h3>
                {f.description && <p className="text-xs sm:text-[13px] text-[#64748B] leading-relaxed">{f.description}</p>}
              </li>
            ))}
          </ol>
        </section>
      )}

      <CustomSections page={page} />

      {/* 7 — CTA */}
      <section aria-labelledby="about-cta-heading" className="relative z-10 w-full max-w-[1120px] mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-8">
        <div data-motion="reveal" className="rounded-[28px] sm:rounded-[40px] bg-gradient-to-r from-[#F8FAFC] via-[#F0F9FF] to-[#E0F7FF]/60 border border-[#00C4FF]/30 px-5 py-10 sm:px-12 sm:py-14 text-center flex flex-col items-center shadow-[0_20px_50px_rgba(0,196,255,0.08)]">
          {cta?.eyebrow && <span className="inline-block px-3.5 py-1 rounded-full bg-[#0088CC]/10 text-[#007DBC] text-[11px] sm:text-xs font-semibold uppercase tracking-wider mb-3.5">{cta.eyebrow}</span>}
          <h2 id="about-cta-heading" className="text-2xl sm:text-4xl font-bold text-[#0B132B] tracking-tight max-w-xl leading-snug">
            {cta?.title || "Let's build something together."} {cta?.highlight && <Highlight>{cta.highlight}</Highlight>}
          </h2>
          {cta?.body && <p className="mt-3 text-[13px] sm:text-base text-[#64748B] max-w-lg leading-relaxed">{cta.body}</p>}
          <div className="mt-8 flex flex-col sm:flex-row items-center gap-3">
            <SmartLink to={cta?.cta_url || '/contact'} className={`${btn.primaryBase} gap-2 px-7 sm:px-8 py-3 sm:py-3.5 text-sm font-semibold shadow-[0_8px_25px_rgba(0,196,255,0.3)] hover:shadow-[0_12px_32px_rgba(0,196,255,0.4)]`}>
              <span>{cta?.cta_label || t('common.start_project')}</span>
              <Icon name="arrowRight" size={16} strokeWidth={2} />
            </SmartLink>
            {cta?.secondary_label && (
              <SmartLink to={cta.secondary_url || '/careers'} className={`${btn.secondary} px-7 py-3 text-sm`}>
                {cta.secondary_label}
              </SmartLink>
            )}
          </div>
          {cta?.note && <p className="mt-4 text-[11.5px] text-[#64748B]">{cta.note}</p>}
        </div>
      </section>
    </div>
  )
}
