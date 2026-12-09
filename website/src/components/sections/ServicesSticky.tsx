import { useEffect, useRef, useState } from 'react'

import type { PageSection, Service } from '../../lib/types'
import { ArrowLink, ExploreLink, SectionHeading, nn } from '../site/primitives'
import { ServiceArt } from '../site/ServiceVisual'
import { Icon } from '../ui/Icon'
import { useUiText } from '../../lib/uiText'

/** Card bullet points: explicit features, else deliverable titles (both CMS fields). */
export function serviceBullets(s: Service): string[] {
  const list = s.features?.length ? s.features : (s.deliverables ?? []).map((d) => d.title)
  return list.filter(Boolean).slice(0, 4)
}

export const serviceHref = (s: { slug: string }) => `/what-we-build/${s.slug}`

/**
 * Services list with a sticky illustration that follows the card nearest the
 * viewport centre (design C-05). Desktop >= 1024px: sticky panel; below: each card
 * shows its own illustration.
 */
export function ServicesSticky({
  services,
  section,
  limit,
  fullPage = false,
  headingAs = 'h2',
}: {
  services: Service[]
  section?: PageSection
  limit?: number
  fullPage?: boolean
  headingAs?: 'h1' | 'h2'
}) {
  const t = useUiText()
  const shown = limit ? services.slice(0, limit) : services
  const [active, setActive] = useState(0)
  const refs = useRef<(HTMLDivElement | null)[]>([])

  useEffect(() => {
    let raf = 0
    const update = () => {
      raf = 0
      const mid = window.innerHeight / 2
      let best = 0
      let bestDist = Infinity
      refs.current.forEach((el, i) => {
        if (!el) return
        const r = el.getBoundingClientRect()
        const d = Math.abs(r.top + r.height / 2 - mid)
        if (d < bestDist) {
          bestDist = d
          best = i
        }
      })
      setActive(best)
    }
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      if (raf) window.cancelAnimationFrame(raf)
    }
  }, [shown.length])

  if (!shown.length) return null
  const current = shown[Math.min(active, shown.length - 1)]

  return (
    <section
      id="services"
      aria-labelledby="services-heading"
      className={`relative bg-[#F8FAFC] border-t border-[#E2E8F0] ${fullPage ? 'pt-20 sm:pt-32 pb-12 sm:pb-24' : 'py-10 lg:py-24'}`}
    >
      <div className="w-full max-w-[1180px] mx-auto px-4 sm:px-6 lg:px-8">
        <SectionHeading
          id="services-heading"
          as={headingAs}
          eyebrow={section?.eyebrow || t('default.overview_eyebrow')}
          title={section?.title || t('default.overview_title')}
          highlight={section?.highlight}
          description={section?.body}
        />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 xl:gap-12 items-start">
          <div className="hidden lg:block lg:col-span-5 xl:col-span-6 sticky top-28 xl:top-32">
            <div className="relative w-full h-[380px] xl:h-[420px] rounded-[26px] bg-gradient-to-br from-[#F8FAFC] via-[#F0F9FF] to-[#E0F7FF]/50 border border-[#E2E8F0] shadow-[0_16px_45px_rgba(15,23,42,0.06)] overflow-hidden">
              <div className="absolute inset-0 pointer-events-none opacity-25 tq-dot-grid" aria-hidden="true" />
              <span className="absolute top-3 right-5 text-[80px] xl:text-[95px] font-black font-mono text-[#0088CC]/[0.06] select-none pointer-events-none leading-none" aria-hidden="true">
                {nn(active + 1)}
              </span>
              <div className="absolute left-5 top-1/2 -translate-y-1/2 flex flex-col items-center gap-1.5 z-20">
                {shown.map((s, i) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => refs.current[i]?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                    className={`rounded-full transition-all duration-300 ${active === i ? 'w-1.5 h-6 bg-[#0088CC]' : 'w-1.5 h-2.5 bg-[#CBD5E1]/70 hover:bg-[#94A3B8]'}`}
                    aria-label={t('services.show_service', { n: i + 1, title: s.title })}
                    aria-current={active === i ? 'true' : undefined}
                  />
                ))}
              </div>
              <div className="absolute bottom-5 left-5 font-mono text-[11px] z-20" aria-hidden="true">
                <span className="font-bold text-[#0B132B] text-xs">{nn(active + 1)}</span>
                <span className="text-[#64748B]"> / {nn(shown.length)}</span>
              </div>
              <div className="relative w-full h-full">
                {shown.map((s, i) => (
                  <div
                    key={s.id}
                    className={`absolute inset-0 flex items-center justify-center p-2 transition-all duration-500 ease-out ${active === i ? 'opacity-100 scale-100' : 'opacity-0 scale-[0.96] pointer-events-none'}`}
                  >
                    <ServiceArt service={s} />
                  </div>
                ))}
              </div>
              <span className="sr-only" aria-live="polite">
                Showing {current.title}
              </span>
            </div>
          </div>

          <div className="lg:col-span-7 xl:col-span-6 space-y-6 sm:space-y-16 lg:py-2">
            {shown.map((s, i) => {
              const isActive = active === i
              const bullets = serviceBullets(s)
              return (
                <div key={s.id} id={s.slug} ref={(el) => void (refs.current[i] = el)} className="scroll-mt-28">
                  <article
                    className={`rounded-2xl p-4 sm:p-5 lg:p-6 border transition-all duration-300 ${
                      isActive ? 'bg-white border-[#00C4FF]/50 shadow-[0_12px_36px_rgba(0,196,255,0.08)]' : 'bg-white/70 hover:bg-white border-[#E2E8F0] shadow-[0_4px_20px_rgba(15,23,42,0.02)]'
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-2.5">
                      <span className="w-7 h-7 rounded-[8px] bg-[#E0F7FF] text-[#007DBC] flex items-center justify-center shrink-0" aria-hidden="true">
                        <Icon name={s.icon} size={14} strokeWidth={2} />
                      </span>
                      <span className="flex items-center gap-1.5" aria-hidden="true">
                        <span className="font-mono text-[11px] font-bold text-[#007DBC]">{nn(i + 1)}</span>
                        <span className="w-4 h-[1.5px] bg-[#E2E8F0] rounded-full" />
                      </span>
                    </div>
                    <h3 className="text-lg sm:text-xl lg:text-[22px] font-semibold text-[#0B132B] tracking-tight leading-snug mb-1.5 sm:mb-2">{s.title}</h3>
                    {(s.summary || s.description) && (
                      <p className="text-[12.5px] sm:text-[13.5px] text-[#64748B] leading-relaxed mb-3.5 max-w-xl">{s.summary || s.description}</p>
                    )}
                    <div className="lg:hidden relative mb-4 rounded-[12px] bg-gradient-to-br from-[#F8FAFC] via-[#F0F9FF] to-[#E0F7FF]/35 border border-[#E2E8F0] p-2.5 flex items-center justify-center h-[200px] overflow-hidden">
                      <ServiceArt service={s} />
                    </div>
                    {bullets.length > 0 && (
                      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 mb-4">
                        {bullets.map((f) => (
                          <li key={f} className="flex items-center gap-2">
                            <span className="w-3.5 h-3.5 rounded-full bg-[#E0F7FF] text-[#007DBC] flex items-center justify-center shrink-0" aria-hidden="true">
                              <Icon name="check" size={10} strokeWidth={2.6} />
                            </span>
                            <span className="text-[12px] sm:text-[12.5px] font-medium text-[#475569] leading-tight">{f}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    <ArrowLink to={serviceHref(s)}>{s.cta_label || `Explore ${s.title}`}</ArrowLink>
                  </article>
                </div>
              )
            })}
          </div>
        </div>
        {limit && services.length > limit && (
          <ExploreLink to={section?.cta_url || '/what-we-build'} caption={section?.note}>
            {section?.cta_label || t('default.overview_cta')}
          </ExploreLink>
        )}
      </div>
    </section>
  )
}
