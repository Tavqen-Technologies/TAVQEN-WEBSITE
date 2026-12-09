import { Link } from 'react-router-dom'

import { sec } from '../../components/content/blocks'
import { BrandMark, LogoMark } from '../../components/layout/Logo'
import { Seo } from '../../components/layout/Seo'
import { SlotImage } from '../../components/site/SlotImage'
import { ButtonLink, Eyebrow, SmartLink } from '../../components/site/primitives'
import { usePageContent } from './usePageContent'
import { useUiText } from '../../lib/uiText'

/**
 * 404. Every text, button and quick link comes from the CMS page "Page not found (404)"
 * (Admin → Pages & sections); the "links" section's items are the quick links. The
 * built-in copy in lib/fallback.ts is shown only until the CMS responds.
 */
export default function NotFoundPage() {
  const { page, hero } = usePageContent('not-found')
  const t = useUiText()
  const links = (sec(page, 'links') ?? sec(hero, 'links'))?.items?.filter((l) => l.title && l.url) ?? []
  const linkLabel = sec(page, 'links')?.title || t('default.notfound_links')
  return (
    <>
      <Seo title={hero.seo_title || hero.title} description={hero.seo_description || undefined} noindex />
      <section className="relative flex min-h-[78vh] items-center overflow-hidden pt-28 pb-16">
        <div className="absolute inset-0 tq-line-grid opacity-60 mask-radial-edges" aria-hidden="true" />
        <div aria-hidden="true" className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] max-w-full h-[500px] opacity-50" style={{ background: 'radial-gradient(ellipse, rgba(0,196,255,0.16) 0%, transparent 70%)' }} />
        <div className="relative w-full max-w-[980px] mx-auto px-4 sm:px-6 text-center">
          <div className="relative mx-auto w-fit" aria-hidden="true">
            <SlotImage slot="notfound.illustration" className="w-40 h-40 object-contain opacity-[0.12]">
              <BrandMark size={160} className="opacity-[0.12]" fallback={<LogoMark size={160} className="opacity-[0.12]" />} />
            </SlotImage>
            <span className="absolute inset-0 flex items-center justify-center text-[72px] font-black tracking-tight tq-gradient-text leading-none select-none">404</span>
          </div>
          {hero.hero_eyebrow && (
            <div className="mt-4 flex justify-center">
              <Eyebrow icon="compass">{hero.hero_eyebrow}</Eyebrow>
            </div>
          )}
          {hero.hero_title && (
            <h1 className="mt-4 text-[30px] sm:text-[42px] font-bold tracking-tight text-[#0B132B] leading-tight">
              {hero.hero_title}
              {hero.hero_highlight && <> {hero.hero_highlight}</>}
            </h1>
          )}
          {hero.hero_subtitle && <p className="mx-auto mt-3 max-w-md text-[15px] text-[#64748B] leading-relaxed whitespace-pre-line">{hero.hero_subtitle}</p>}
          {(hero.hero_cta_label || hero.hero_secondary_label) && (
            <div className="mt-7 flex flex-col sm:flex-row justify-center gap-3">
              {hero.hero_cta_label && (
                <ButtonLink to={hero.hero_cta_url || '/'} icon="arrowRight">
                  {hero.hero_cta_label}
                </ButtonLink>
              )}
              {hero.hero_secondary_label && (
                <ButtonLink to={hero.hero_secondary_url || '/contact'} variant="secondary">
                  {hero.hero_secondary_label}
                </ButtonLink>
              )}
            </div>
          )}
          {links.length > 0 && (
            <nav aria-label={linkLabel} className="mt-8 border-t border-[#E2E8F0] pt-6">
              <ul className="flex flex-wrap justify-center gap-2">
                {links.map((l) => (
                  <li key={`${l.title}-${l.url}`}>
                    {/^https?:/.test(l.url!) ? (
                      <SmartLink to={l.url!} className="inline-flex rounded-full border border-[#E2E8F0] bg-white px-3.5 py-1.5 text-[13px] font-medium text-[#475569] hover:border-[#0088CC] hover:text-[#007DBC] transition-colors">
                        {l.title}
                      </SmartLink>
                    ) : (
                      <Link to={l.url!} className="inline-flex rounded-full border border-[#E2E8F0] bg-white px-3.5 py-1.5 text-[13px] font-medium text-[#475569] hover:border-[#0088CC] hover:text-[#007DBC] transition-colors">
                        {l.title}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </nav>
          )}
        </div>
      </section>
    </>
  )
}
