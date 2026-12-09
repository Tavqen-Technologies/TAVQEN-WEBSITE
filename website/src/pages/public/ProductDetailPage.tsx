import { useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'

import { MediaImage } from '../../components/content/cards'
import { Gallery } from '../../components/content/Gallery'
import { Seo } from '../../components/layout/Seo'
import { Paragraphs, SmartLink, btn } from '../../components/site/primitives'
import { Icon } from '../../components/ui/Icon'
import { ErrorState, Skeleton } from '../../components/ui/States'
import { contactHref } from '../../lib/contact'
import { useProduct } from '../../lib/queries'
import { useUiText, type UiTextKey } from '../../lib/uiText'
import NotFoundPage from './NotFoundPage'
import { PreviewBanner } from './PreviewBanner'
import { SlotImage } from '../../components/site/SlotImage'

/** Download notes per lifecycle (wording: Admin → Interface text → Products). */
const STATUS_NOTE: Record<string, UiTextKey> = {
  in_development: 'products.downloads_in_development',
  coming_soon: 'products.downloads_coming_soon',
  available: 'products.downloads_available',
  discontinued: 'products.downloads_discontinued',
}

const LIFECYCLE_TONE: Record<string, string> = {
  available: 'bg-emerald-50 border-emerald-200 text-emerald-800',
  coming_soon: 'bg-[#F0F9FF] border-[#00C4FF]/30 text-[#0369A1]',
  in_development: 'bg-amber-50 border-amber-200 text-amber-800',
  discontinued: 'bg-[#F1F5F9] border-[#CBD5E1] text-[#475569]',
}

/**
 * Product detail (/products/<slug>). Reference ProductDetailPage.tsx: back link +
 * version chip, hero spotlight card (pills, title, tagline, overview, platforms,
 * stat strip, actions | showcase frame with thumbnail scroller), "Features &
 * benefits", "More products". Verified downloads, the full screenshot gallery and
 * product updates (existing features) follow the same card language. Every block
 * is omitted when its data is empty.
 */
export default function ProductDetailPage() {
  const t = useUiText()
  const { slug = '' } = useParams()
  const { data: p, isLoading, isError, error, refetch } = useProduct(slug)
  const [shot, setShot] = useState(0)
  const thumbsRef = useRef<HTMLDivElement>(null)

  if ((error as { status?: number } | null)?.status === 404) return <NotFoundPage />
  if (isError)
    return (
      <div className="w-full max-w-[1180px] mx-auto px-4 pt-32 pb-20">
        <ErrorState onRetry={() => refetch()} />
      </div>
    )
  if (isLoading || !p)
    return (
      <div className="w-full max-w-[1180px] mx-auto px-4 sm:px-6 lg:px-8 space-y-6 pt-28 pb-20" role="status" aria-label="Loading product">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-[420px] w-full rounded-[38px]" />
      </div>
    )

  const shots = p.screenshots
  const idx = Math.min(shot, Math.max(0, shots.length - 1))
  const current = shots[idx]
  const contact = contactHref({ topic: 'general', about: p.name })
  const select = (i: number) => {
    if (!shots.length) return
    const n = (i + shots.length) % shots.length
    setShot(n)
    thumbsRef.current?.children[n]?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' })
  }
  const showAbout = !!p.description && p.description.trim() !== (p.summary ?? '').trim()

  return (
    <>
      <Seo title={p.seo_title || p.name} description={p.seo_description || p.summary || p.tagline} image={p.cover?.url} type="article" />
      <PreviewBanner status={p.status} />
      <div className="pt-24 sm:pt-28 pb-16 sm:pb-20 bg-[#F8FAFC] relative overflow-x-clip">
        <div aria-hidden="true" className="absolute top-32 left-1/2 -translate-x-1/2 w-full max-w-[880px] h-[460px] pointer-events-none opacity-30" style={{ background: 'radial-gradient(ellipse, rgba(0, 196, 255, 0.16) 0%, rgba(155, 227, 223, 0.12) 45%, transparent 72%)' }} />

        <div className="relative w-full max-w-[1180px] mx-auto px-4 sm:px-6 lg:px-8">
          <nav aria-label="Breadcrumb" className="mb-5 sm:mb-8 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
            <Link to="/products" className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#007DBC] hover:text-[#005E92] transition-colors">
              <Icon name="arrowLeft" size={14} strokeWidth={2} />
              <span>{t('products.back')}</span>
            </Link>
            {(p.current_version || p.category) && (
              <span className="px-3 py-1 rounded-full bg-white border border-[#E2E8F0] text-[10.5px] sm:text-[11px] font-mono font-semibold text-[#64748B]">
                {[p.current_version && `Version ${p.current_version}`, p.category?.name].filter(Boolean).join(' · ')}
              </span>
            )}
          </nav>

          {/* Hero spotlight card */}
          <section data-hero="detail" aria-labelledby="product-title" className="rounded-[24px] sm:rounded-[34px] lg:rounded-[38px] bg-white border border-[#E2E8F0] shadow-[0_24px_65px_rgba(15,23,42,0.05)] p-5 sm:p-10 lg:p-12 mb-10 sm:mb-16 relative overflow-hidden">
            <div aria-hidden="true" className="absolute top-0 left-12 right-12 h-[2px] bg-gradient-to-r from-transparent via-[#00C4FF]/70 to-transparent pointer-events-none" />
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 sm:gap-8 lg:gap-12 items-center">
              <div className="lg:col-span-7 min-w-0">
                <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 mb-4">
                  <span className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl flex items-center justify-center overflow-hidden bg-[#E0F7FF] text-[#007DBC]" aria-hidden="true">
                    {p.logo ? <MediaImage media={p.logo} eager className="w-full h-full object-cover" /> : <SlotImage slot="products.default.logo" className="w-full h-full object-cover"><Icon name="product" size={20} strokeWidth={2} /></SlotImage>}
                  </span>
                  {p.category && <span className="px-2.5 sm:px-3 py-1 rounded-full bg-[#E0F7FF] text-[#007DBC] text-[11px] sm:text-xs font-mono font-bold uppercase tracking-wider">{p.category.name}</span>}
                  <span className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-full border text-[11px] sm:text-xs font-semibold ${LIFECYCLE_TONE[p.lifecycle] ?? LIFECYCLE_TONE.discontinued}`}>{p.lifecycle_label}</span>
                </div>
                <h1 id="product-title" className="text-2xl sm:text-4xl lg:text-[46px] font-bold text-[#0B132B] tracking-tight leading-[1.15] mb-2.5 sm:mb-3">
                  {p.name}
                </h1>
                {p.tagline && <p className="text-sm sm:text-base font-semibold text-[#007DBC] mb-3 sm:mb-4">{p.tagline}</p>}
                {p.summary && <p className="text-xs sm:text-[15.5px] lg:text-[16px] text-[#64748B] leading-relaxed mb-5 sm:mb-6">{p.summary}</p>}
                {p.platforms.length > 0 && (
                  <ul className="flex flex-wrap items-center gap-2 mb-5 sm:mb-7" aria-label="Platforms">
                    {p.platforms.map((pl) => (
                      <li key={pl} className="px-3 py-1 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-xs font-mono font-semibold text-[#0B132B]">
                        {pl}
                      </li>
                    ))}
                  </ul>
                )}
                {(p.stats?.length ?? 0) > 0 && (
                  <dl className="grid grid-cols-3 gap-2.5 sm:gap-4 py-3.5 sm:py-4 px-3.5 sm:px-5 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] mb-6 sm:mb-7">
                    {p.stats!.slice(0, 3).map((s) => (
                      <div key={s.label + s.value} className="min-w-0 flex flex-col-reverse">
                        <dt className="text-[10px] sm:text-xs text-[#64748B] truncate">{s.label}</dt>
                        <dd className="text-sm sm:text-xl font-bold text-[#0B132B] font-mono truncate">{s.value}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                <div className="flex flex-wrap items-center gap-3">
                  {p.downloads.map((d) => (
                    <SmartLink key={d.url} to={d.url} className={`${btn.primaryBase} gap-2 px-6 sm:px-7 py-3 text-xs sm:text-sm font-semibold shadow-[0_8px_25px_rgba(0,196,255,0.28)] hover:shadow-[0_12px_32px_rgba(0,196,255,0.38)]`}>
                      <Icon name="download" size={16} strokeWidth={2} />
                      <span>{d.platform ? t('products.download_for', { label: d.label, platform: d.platform }) : d.label}</span>
                    </SmartLink>
                  ))}
                  <SmartLink
                    to={contact}
                    className={
                      p.downloads.length
                        ? 'inline-flex items-center gap-2 px-6 py-3 rounded-full bg-white border border-[#E2E8F0] text-[#0B132B] text-xs sm:text-sm font-semibold hover:border-[#0088CC] hover:text-[#007DBC] transition-all'
                        : `${btn.primaryBase} gap-2 px-6 sm:px-7 py-3 text-xs sm:text-sm font-semibold shadow-[0_8px_25px_rgba(0,196,255,0.28)] hover:shadow-[0_12px_32px_rgba(0,196,255,0.38)]`
                    }
                  >
                    <span>{t('products.contact_about', { name: p.name })}</span>
                    <Icon name="arrowRight" size={16} strokeWidth={2} />
                  </SmartLink>
                  <Link to="/products" className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-white border border-[#E2E8F0] text-[#0B132B] text-xs sm:text-sm font-semibold hover:border-[#0088CC] hover:text-[#007DBC] transition-all">
                    {t('products.explore')}
                  </Link>
                </div>
                {!p.downloads.length && STATUS_NOTE[p.lifecycle] && (
                  <p className="mt-4 flex gap-2 text-[12px] text-[#64748B] leading-relaxed">
                    <Icon name="info" size={14} strokeWidth={2} className="mt-0.5 shrink-0 text-[#007DBC]" />
                    {t(STATUS_NOTE[p.lifecycle])}
                  </p>
                )}
                {p.website_url && (
                  <a href={p.website_url} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-1 text-[13px] font-semibold text-[#007DBC] hover:underline">
                    {t('products.visit_website')} <Icon name="arrowUpRight" size={13} strokeWidth={2.2} />
                    <span className="sr-only">{t('common.opens_new_tab')}</span>
                  </a>
                )}
              </div>

              {/* Showcase frame + thumbnails */}
              <div className="lg:col-span-5 min-w-0">
                {current || p.cover ? (
                  <figure className="w-full rounded-[24px] overflow-hidden border border-black/[0.08] shadow-[0_18px_45px_rgba(15,23,42,0.1)] bg-[#F8FAFC] group">
                    <div className="w-full aspect-video lg:aspect-[16/11] bg-gradient-to-br from-[#F8FAFC] via-white to-[#F0F9FF] overflow-hidden p-2 sm:p-3 flex items-center justify-center">
                      <MediaImage media={current ? current.media : p.cover!} eager className="w-full h-full object-contain group-hover:scale-[1.03] transition-transform duration-700" />
                    </div>
                    <figcaption className="px-4 py-3 bg-white border-t border-[#E2E8F0] flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#0B132B] truncate">
                        {p.name}
                        {current ? ` · ${current.caption || current.media.caption || t('products.screen_n', { n: idx + 1 })}` : ''}
                      </span>
                      <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#E0F7FF] text-[#007DBC] shrink-0">{p.lifecycle_label}</span>
                    </figcaption>
                  </figure>
                ) : (
                  <SlotImage slot="products.default.cover" className="w-full aspect-video lg:aspect-[16/11] rounded-[24px] border border-black/[0.08] bg-[#F8FAFC] object-contain p-2 sm:p-3">
                    <p className="rounded-[24px] border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-6 py-16 text-center text-[13px] text-[#64748B]">{t('home.screenshots_pending', { name: p.name })}</p>
                  </SlotImage>
                )}
                {shots.length > 1 && (
                  <div className="mt-3 flex items-center gap-2">
                    <button type="button" onClick={() => select(idx - 1)} className="w-8 h-8 rounded-full border border-[#E2E8F0] bg-white hover:border-[#0088CC] hover:text-[#007DBC] text-[#475569] flex items-center justify-center shrink-0 transition-all active:scale-95" aria-label={t('products.previous_screen')}>
                      <Icon name="chevronLeft" size={16} strokeWidth={2} />
                    </button>
                    <div ref={thumbsRef} className="flex-1 flex gap-2 overflow-x-auto no-scrollbar scroll-smooth py-0.5" role="group" aria-label={`${p.name} screenshots`}>
                      {shots.map((g, i) => {
                        const on = i === idx
                        const label = g.caption || g.media.caption || `Screen ${i + 1}`
                        return (
                          <button
                            key={g.media.id}
                            type="button"
                            onClick={() => select(i)}
                            aria-pressed={on}
                            aria-label={t('products.preview_named', { label })}
                            className={`shrink-0 w-16 sm:w-20 rounded-xl border overflow-hidden bg-white transition-all p-1 text-left ${on ? 'border-[#00C4FF] shadow-[0_6px_16px_rgba(0,196,255,0.20)] ring-2 ring-[#00C4FF]/20' : 'border-[#E2E8F0] opacity-75 hover:opacity-100 hover:border-[#00C4FF]/50'}`}
                          >
                            <span className="block w-full h-11 rounded-lg bg-[#F8FAFC] overflow-hidden">
                              <MediaImage media={g.media} className="w-full h-full object-contain" />
                            </span>
                            <span className="block mt-1 text-[9.5px] font-semibold text-[#0B132B] truncate text-center">{label}</span>
                          </button>
                        )
                      })}
                    </div>
                    <button type="button" onClick={() => select(idx + 1)} className="w-8 h-8 rounded-full border border-[#E2E8F0] bg-white hover:border-[#0088CC] hover:text-[#007DBC] text-[#475569] flex items-center justify-center shrink-0 transition-all active:scale-95" aria-label={t('products.next_screen')}>
                      <Icon name="chevronRight" size={16} strokeWidth={2} />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </section>

          {showAbout && (
            <section data-motion="fade-up" aria-labelledby="about-product" className="mb-14 sm:mb-16 max-w-3xl">
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#007DBC] block mb-1">{t('products.overview')}</span>
              <h2 id="about-product" className="text-xl sm:text-2xl font-bold text-[#0B132B] tracking-tight mb-3">
                {t('products.about', { name: p.name })}
              </h2>
              <div className="space-y-3 text-sm sm:text-[15px] text-[#475569] leading-relaxed">
                <Paragraphs text={p.description} />
              </div>
            </section>
          )}

          {p.features.length > 0 && (
            <section data-hero="detail" aria-labelledby="features-heading" className="mb-14 sm:mb-16">
              <div className="max-w-2xl mb-8">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0088CC]/10 text-[#007DBC] text-xs font-semibold uppercase tracking-wider mb-3">
                  <Icon name="sparkles" size={14} strokeWidth={2} />
                  <span>{t('products.features_eyebrow')}</span>
                </span>
                <h2 id="features-heading" className="text-2xl sm:text-3xl font-bold text-[#0B132B] tracking-tight">
                  {t('products.features_title', { name: p.name })}
                </h2>
              </div>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-5 sm:gap-6">
                {p.features.map((f) => (
                  <li key={f.title} className="rounded-2xl sm:rounded-3xl bg-white border border-[#E2E8F0] p-6 sm:p-7 shadow-[0_6px_24px_rgba(15,23,42,0.03)] hover:border-[#00C4FF]/55 hover:-translate-y-1 transition-all duration-300">
                    <div className="flex items-center gap-3 mb-3">
                      <span className="w-8 h-8 rounded-xl bg-[#E0F7FF] text-[#007DBC] flex items-center justify-center shrink-0" aria-hidden="true">
                        <Icon name={f.icon || 'checkCircle'} size={16} strokeWidth={2.2} />
                      </span>
                      <h3 className="text-base sm:text-lg font-bold text-[#0B132B] tracking-tight">{f.title}</h3>
                    </div>
                    {f.description && <p className="text-xs sm:text-sm text-[#64748B] leading-relaxed mb-2">{f.description}</p>}
                    {f.benefit && <p className="text-xs text-[#007DBC] font-medium leading-relaxed">{f.benefit}</p>}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {shots.length > 0 && (
            <section data-motion="fade-up" aria-labelledby="screens-heading" className="mb-14 sm:mb-16 rounded-[24px] sm:rounded-[34px] bg-white border border-[#E2E8F0] shadow-[0_24px_65px_rgba(15,23,42,0.05)] p-5 sm:p-8 lg:p-10">
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#007DBC] block mb-1">{t('work.gallery')}</span>
              <h2 id="screens-heading" className="mb-6 text-xl sm:text-2xl font-bold text-[#0B132B] tracking-tight">
                {t('products.screenshots')}
              </h2>
              <Gallery items={shots} title={p.name} />
            </section>
          )}

          {p.updates.length > 0 && (
            <section data-motion="fade-up" aria-labelledby="updates-heading" className="mb-14 sm:mb-16">
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#007DBC] block mb-1">{t('products.release_notes')}</span>
              <h2 id="updates-heading" className="text-xl sm:text-2xl font-bold text-[#0B132B] tracking-tight">
                {t('products.updates')}
              </h2>
              <ol className="mt-6 relative border-l-2 border-[#00C4FF]/40 ml-1.5 pl-6 space-y-5">
                {p.updates.map((u) => (
                  <li key={u.id} className="relative rounded-2xl bg-white border border-[#E2E8F0] p-5 shadow-[0_6px_20px_rgba(15,23,42,0.03)]">
                    <span className="absolute -left-[33px] top-6 w-3 h-3 rounded-full border-2 border-white tq-accent-bg" aria-hidden="true" />
                    <p className="text-[11px] font-mono text-[#64748B]">
                      {u.released_on ? new Date(u.released_on).toLocaleDateString(undefined, { dateStyle: 'long' }) : ''}
                      {u.version ? ` · v${u.version}` : ''}
                    </p>
                    <h3 className="mt-1 text-base font-bold text-[#0B132B]">{u.title}</h3>
                    <div className="mt-2 space-y-2 text-[13px] text-[#64748B] leading-relaxed">
                      <Paragraphs text={u.body} />
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {p.related.length > 0 && (
            <section data-hero="detail" aria-labelledby="related-heading" className="mb-4">
              <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
                <div>
                  <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#007DBC] block mb-1">{t('products.catalogue')}</span>
                  <h2 id="related-heading" className="text-xl sm:text-2xl font-bold text-[#0B132B] tracking-tight">
                    {t('products.more')}
                  </h2>
                </div>
                <Link to="/products" className="text-xs sm:text-sm font-semibold text-[#007DBC] hover:text-[#005E92] inline-flex items-center gap-1.5">
                  <Icon name="layers" size={16} strokeWidth={2} />
                  <span>{t('products.view_all')}</span>
                </Link>
              </div>
              <ul className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {p.related.map((r) => (
                  <li key={r.id}>
                    <Link to={`/products/${r.slug}`} className="block h-full rounded-2xl bg-white border border-[#E2E8F0] hover:border-[#00C4FF] p-5 shadow-[0_6px_20px_rgba(15,23,42,0.03)] hover:shadow-[0_14px_34px_rgba(0,196,255,0.12)] hover:-translate-y-1 transition-all duration-300 group">
                      <span className="flex items-center justify-between mb-3">
                        <span className="w-10 h-10 rounded-xl overflow-hidden flex items-center justify-center bg-[#E0F7FF] text-[#007DBC]" aria-hidden="true">
                          {r.logo ? <MediaImage media={r.logo} className="w-full h-full object-cover" /> : <SlotImage slot="products.default.logo" className="w-full h-full object-cover"><Icon name="product" size={20} strokeWidth={2} /></SlotImage>}
                        </span>
                        <Icon name="arrowRight" size={16} strokeWidth={2} className="text-[#6C7787] group-hover:text-[#007DBC] group-hover:translate-x-1 transition-all" />
                      </span>
                      <span className="block text-base font-bold text-[#0B132B] group-hover:text-[#007DBC] transition-colors">{r.name}</span>
                      {(r.tagline || r.summary) && <span className="block text-xs text-[#64748B] mt-1 leading-relaxed">{r.tagline || r.summary}</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </>
  )
}
