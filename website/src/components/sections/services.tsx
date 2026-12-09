/**
 * Services page sections (design C-12 showcase hero, C-13 founder reasons).
 * Data: CMS page "what-we-build" + published Service records.
 */
import { useCallback, useRef, useState } from 'react'

import type { PageContent, PageSection, Service } from '../../lib/types'
import { useUiText } from '../../lib/uiText'
import { useAutoAdvance, useRevealOnce } from '../site/hooks'
import { SectionHeading, SmartLink, nn } from '../site/primitives'
import { ServiceArt } from '../site/ServiceVisual'
import { Icon } from '../ui/Icon'
import { SlotBackground } from '../site/SlotImage'

/**
 * Direct port of the reference DevelloServicesShowcase (layout, window chrome, tab states,
 * bottom bar, 4.8 s auto-cycle paused on hover). Tabs keep the ARIA tabs pattern; the
 * explicit pause control (WCAG 2.2.2) is visually hidden until it receives keyboard focus.
 */
export function ServicesShowcase({ hero, services }: { hero: PageContent; services: Service[] }) {
  const tabs = services.slice(0, 6)
  const t = useUiText()
  const [active, setActive] = useState(0)
  const [hover, setHover] = useState(false)
  const [paused, setPaused] = useState(false)
  const advance = useCallback((fn: (i: number) => number) => setActive(fn), [])
  useAutoAdvance(tabs.length, 4800, !hover && !paused, advance)
  const cur = tabs[Math.min(active, Math.max(0, tabs.length - 1))]
  // ARIA tabs: arrow keys select the neighbouring tab and move focus with the selection.
  const onKey = (e: React.KeyboardEvent) => {
    const delta = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0
    if (!delta) return
    e.preventDefault()
    const next = (active + delta + tabs.length) % tabs.length
    setActive(next)
    document.getElementById(`svc-tab-${next}`)?.focus()
  }
  return (
    <section className="relative w-full pt-24 sm:pt-32 lg:pt-40 pb-10 sm:pb-16 lg:pb-24 bg-[#F8FAFC] overflow-x-clip" aria-labelledby="services-hero-heading">
      <SlotBackground slot="services.hero.background" />
      <div
        aria-hidden="true"
        className="absolute top-1/2 right-1/4 -translate-y-1/2 w-[500px] sm:w-[850px] h-[400px] sm:h-[550px] pointer-events-none opacity-30"
        style={{ background: 'radial-gradient(ellipse, rgba(0, 196, 255, 0.16) 0%, rgba(0, 136, 204, 0.08) 45%, transparent 70%)' }}
      />
      <div className="relative w-full max-w-[1180px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 sm:gap-8 lg:gap-12 items-center">
          <div className="lg:col-span-5 min-w-0 flex flex-col justify-center">
            <SectionHeading
              id="services-hero-heading"
              as="h1"
              align="left"
              eyebrow={hero.hero_eyebrow || t('default.services_hero_eyebrow')}
              title={hero.hero_title}
              highlight={hero.hero_highlight}
              description={hero.hero_subtitle}
              className="mb-5 sm:mb-7"
              animate={false}
            />
            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3">
              <SmartLink
                to={hero.hero_cta_url || '/contact'}
                className="w-full sm:w-auto justify-center inline-flex items-center gap-2 px-5 sm:px-6 py-2.5 sm:py-3 rounded-full tq-gradient-bg text-white text-[13px] sm:text-sm font-medium shadow-[0_8px_22px_rgba(0,196,255,0.25)] hover:shadow-[0_12px_28px_rgba(0,196,255,0.35)] hover:scale-[1.02] active:scale-95 transition-all cursor-pointer"
              >
                <span>{hero.hero_cta_label || t('default.services_hero_cta')}</span>
                <Icon name="arrowRight" size={14} strokeWidth={2} className="shrink-0" />
              </SmartLink>
              <SmartLink
                to={hero.hero_secondary_url || '/projects'}
                className="w-full sm:w-auto justify-center inline-flex items-center px-5 sm:px-6 py-2.5 sm:py-3 rounded-full bg-white border border-[#E2E8F0] text-[#0B132B] text-[13px] sm:text-sm font-medium hover:border-[#0088CC]/40 hover:text-[#0088CC] hover:scale-[1.02] active:scale-95 transition-all cursor-pointer"
              >
                <span>{hero.hero_secondary_label || t('default.work_cta')}</span>
              </SmartLink>
            </div>
          </div>

          {cur && (
            <div className="lg:col-span-7 min-w-0 relative" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
              <div className="w-full rounded-2xl sm:rounded-[26px] bg-white/95 backdrop-blur-xl border border-[#E2E8F0] shadow-[0_16px_50px_rgba(15,23,42,0.06)] p-3 sm:p-5 relative overflow-hidden">
                <div className="flex items-center justify-between pb-3 sm:pb-3.5 mb-3 sm:mb-4 border-b border-[#E2E8F0] min-h-[36px]">
                  <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                    <span aria-hidden="true" className="w-2 sm:w-2.5 h-2 sm:h-2.5 rounded-full bg-[#EF4444]/80 shrink-0" />
                    <span aria-hidden="true" className="w-2 sm:w-2.5 h-2 sm:h-2.5 rounded-full bg-[#F59E0B]/80 shrink-0" />
                    <span aria-hidden="true" className="w-2 sm:w-2.5 h-2 sm:h-2.5 rounded-full bg-[#10B981]/80 shrink-0" />
                    <span className="ml-2 text-xs sm:text-[13px] font-bold text-[#0B132B] tracking-tight truncate transition-colors duration-200">{cur.title}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 ml-2">
                    <button
                      type="button"
                      onClick={() => setPaused((p) => !p)}
                      aria-pressed={paused}
                      className="sr-only focus-visible:not-sr-only focus-visible:px-2 focus-visible:py-0.5 focus-visible:rounded-full focus-visible:border focus-visible:border-[#E2E8F0] focus-visible:text-[11px] focus-visible:text-[#0B132B] motion-reduce:hidden"
                    >
                      {paused ? t('services.resume_rotation') : t('services.pause_rotation')}
                    </button>
                    <div className="font-mono text-[11px] sm:text-xs font-semibold text-[#64748B]" aria-hidden="true">
                      <span className="text-[#0088CC] font-bold">{nn(active + 1)}</span> / {nn(tabs.length)}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 sm:gap-4 items-stretch">
                  <div role="tablist" aria-label="Services" aria-orientation="vertical" className="md:col-span-5 flex flex-col justify-between gap-1.5 sm:gap-2 h-auto md:h-[320px]">
                    {tabs.map((s, i) => {
                      const sel = i === active
                      return (
                        <button
                          key={s.id}
                          type="button"
                          role="tab"
                          id={`svc-tab-${i}`}
                          aria-selected={sel}
                          aria-controls="svc-panel"
                          tabIndex={sel ? 0 : -1}
                          onClick={() => setActive(i)}
                          onKeyDown={onKey}
                          className={`w-full flex-1 text-left px-3 sm:px-3.5 py-2 sm:py-2.5 rounded-xl transition-all duration-200 flex items-center justify-between group cursor-pointer relative overflow-hidden ${
                            sel
                              ? 'bg-gradient-to-r from-white to-[#F0F9FF] shadow-[0_4px_16px_rgba(0,196,255,0.12)] border border-[#00C4FF]/60 text-[#0B132B]'
                              : 'bg-[#F8FAFC] hover:bg-white border border-[#E2E8F0]/70 text-[#64748B] hover:text-[#0B132B]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 relative z-10 min-w-0">
                            <div
                              aria-hidden="true"
                              className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors ${sel ? 'bg-[#E0F7FF] text-[#0088CC]' : 'bg-white border border-[#E2E8F0] text-[#64748B] group-hover:text-[#0B132B]'}`}
                            >
                              <Icon name={s.icon} size={14} strokeWidth={2} />
                            </div>
                            <span className={`text-[12px] sm:text-[12.5px] truncate transition-colors leading-tight ${sel ? 'font-bold text-[#0B132B]' : 'font-medium'}`}>{s.short_title || s.title}</span>
                          </div>
                          <span aria-hidden="true" className={`text-[11px] font-mono font-bold shrink-0 ml-2 relative z-10 transition-colors ${sel ? 'text-[#0088CC]' : 'text-[#94A3B8]'}`}>
                            {nn(i + 1)}
                          </span>
                          {sel && <span aria-hidden="true" className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-4 bg-gradient-to-b from-[#00D4FF] to-[#0088CC] rounded-r-full" />}
                        </button>
                      )
                    })}
                  </div>

                  <div
                    id="svc-panel"
                    role="tabpanel"
                    aria-labelledby={`svc-tab-${active}`}
                    className="md:col-span-7 rounded-xl sm:rounded-2xl bg-gradient-to-br from-[#F8FAFC] via-[#F0F9FF] to-[#E0F7FF]/40 border border-[#E2E8F0] p-2.5 sm:p-4 relative overflow-hidden flex items-center justify-center h-[265px] sm:h-[300px] md:h-[320px] shadow-inner select-none"
                  >
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 pointer-events-none opacity-25"
                      style={{ backgroundImage: 'radial-gradient(rgba(0, 196, 255, 0.25) 1px, transparent 1px)', backgroundSize: '16px 16px' }}
                    />
                    <ServiceArt service={cur} variant="showcase" />
                  </div>
                </div>

                <div className="mt-3 pt-2.5 sm:mt-3.5 sm:pt-3 border-t border-[#E2E8F0] flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 min-h-[36px]">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[11px] text-[#64748B] font-medium hidden sm:inline shrink-0">{t('services.highlight')}</span>
                    <span className="text-[11.5px] sm:text-xs text-[#0B132B] font-bold truncate max-w-[175px] sm:max-w-[260px]">{cur.tagline || cur.summary}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 ml-auto">
                    {cur.badge && (
                      <div className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-full bg-white border border-[#E2E8F0] text-[10.5px] sm:text-[11px] font-semibold text-[#0B132B]">
                        <Icon name="check" size={12} strokeWidth={2.6} className="text-emerald-500 shrink-0" />
                        <span>{cur.badge}</span>
                      </div>
                    )}
                    <div className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E0F7FF] border border-[#00C4FF]/30 text-[#007DBC] text-[11px] font-semibold" aria-hidden="true">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#0088CC] motion-safe:animate-pulse" />
                      <span>{t('services.live_showcase')}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

const REASON_ICONS = ['file', 'shield', 'activity', 'target']

/** Direct port of the reference WhyFoundersServices section (markup, hover states and reveal). */
export function FounderReasons({ section }: { section?: PageSection }) {
  const t = useUiText()
  const gridRef = useRef<HTMLUListElement>(null)
  const visible = useRevealOnce(gridRef, section?.items?.length)
  const items = section?.items ?? []
  if (!section || !items.length) return null
  return (
    <section aria-labelledby="reasons-heading" className="relative bg-[#F8FAFC] border-t border-[#E2E8F0] py-10 lg:py-24 overflow-hidden">
      <div
        aria-hidden="true"
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] max-w-full h-[380px] pointer-events-none opacity-25"
        style={{ background: 'radial-gradient(ellipse, rgba(0, 212, 255, 0.16) 0%, rgba(155, 227, 223, 0.12) 45%, transparent 72%)' }}
      />
      <div className="relative w-full max-w-[1180px] mx-auto px-4 sm:px-6 lg:px-8">
        <SectionHeading id="reasons-heading" eyebrow={section.eyebrow} title={section.title} highlight={section.highlight} description={section.body} />
        <ul ref={gridRef} className="grid grid-cols-1 md:grid-cols-2 gap-4 lg:gap-6">
          {items.map((it, i) => (
            <li
              key={it.title}
              style={{ transitionDelay: visible ? `${i * 100}ms` : '0ms' }}
              className={`h-full min-w-0 transition-all duration-700 ease-out motion-reduce:transition-none ${visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-5'}`}
            >
              <div className="group relative h-full rounded-[20px] sm:rounded-[24px] bg-white border border-[#E2E8F0] p-6 sm:p-7 shadow-[0_4px_20px_rgba(15,23,42,0.03)] hover:shadow-[0_16px_36px_rgba(0,196,255,0.12)] hover:border-[#00C4FF]/50 hover:-translate-y-1 transition-all duration-300 overflow-hidden flex flex-col justify-between">
                <div
                  aria-hidden="true"
                  className="absolute -top-12 -right-12 w-36 h-36 rounded-full pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-500 blur-2xl"
                  style={{ background: 'radial-gradient(circle, rgba(0, 212, 255, 0.22) 0%, transparent 70%)' }}
                />
                <div aria-hidden="true" className="absolute top-0 left-6 right-6 h-[1.5px] bg-gradient-to-r from-transparent via-[#00C4FF]/60 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />
                <div>
                  <div className="flex items-center justify-between gap-3 mb-4 sm:mb-5">
                    <span className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-gradient-to-br from-[#0099DB] to-[#0088CC] text-white flex items-center justify-center shrink-0 shadow-[0_6px_16px_rgba(0,136,204,0.28)] group-hover:shadow-[0_8px_22px_rgba(0,196,255,0.4)] group-hover:scale-105 transition-[box-shadow,transform] duration-300" aria-hidden="true">
                      <Icon name={it.icon || REASON_ICONS[i % 4]} size={20} strokeWidth={2} />
                    </span>
                    <span className="text-xl sm:text-2xl font-black font-mono tracking-tight text-[#0B132B]/15 group-hover:text-[#0088CC]/40 transition-colors duration-300 tabular-nums select-none" aria-hidden="true">
                      {nn(i + 1)}
                    </span>
                  </div>
                  <h3 className="text-base sm:text-[18px] font-bold text-[#0B132B] tracking-tight leading-snug group-hover:text-[#0088CC] transition-colors duration-300">{it.title}</h3>
                  {it.description && <p className="mt-2.5 text-[13px] sm:text-[14px] text-[#64748B] leading-relaxed">{it.description}</p>}
                </div>
                <div className="mt-5 pt-3.5 border-t border-[#F1F5F9] flex items-center justify-between" aria-hidden="true">
                  <span className="text-[10.5px] sm:text-[11px] font-mono font-semibold uppercase tracking-wider text-[#94A3B8] group-hover:text-[#0088CC] transition-colors">{t('services.core_commitment')}</span>
                  <span className="text-xs text-[#CBD5E1] group-hover:text-[#0088CC] group-hover:translate-x-0.5 transition-all duration-300 select-none">→</span>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
