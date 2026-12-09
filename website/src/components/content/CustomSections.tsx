/**
 * Sections added in the CMS (Admin → Pages & sections → Add section).
 *
 * A page's own sections are placed by its design and keep layout "" (built in). A
 * section an administrator adds chooses one of the approved layouts below; it is
 * rendered after the page's own content, in the site's existing visual language, so
 * new content never breaks the design. Hidden sections never reach the site (the API
 * drops them), and empty parts of a section are simply omitted.
 */
import { useState } from 'react'

import { isBuiltInSection } from '../../lib/sectionKeys'
import type { GalleryItem, ListItem, Media, PageContent, PageSection } from '../../lib/types'
import { ButtonLink, Paragraphs, SectionHeading, SmartLink, nn } from '../site/primitives'
import { Icon } from '../ui/Icon'
import { MediaImage } from './cards'

const WRAP = 'w-full max-w-[1120px] mx-auto px-4 sm:px-6 lg:px-8'
const CARD = 'rounded-[20px] bg-white border border-[#E2E8F0] shadow-[0_4px_20px_rgba(15,23,42,0.03)]'

/** Picture with an optional small-screen source (Admin: "Mobile image"). Keeps its frame's aspect ratio. */
export function ResponsiveImage({ image, mobile, className = '' }: { image: Media | null | undefined; mobile?: Media | null; className?: string }) {
  if (!image && !mobile) return null
  const main = image ?? mobile!
  if (!mobile || !image) return <MediaImage media={main} className={className} />
  return (
    <picture>
      <source media="(max-width: 639px)" srcSet={mobile.url} />
      <MediaImage media={main} className={className} />
    </picture>
  )
}

function Buttons({ s, center = false }: { s: PageSection; center?: boolean }) {
  if (!s.cta_label && !s.secondary_label) return null
  return (
    <div className={`mt-6 flex flex-wrap gap-3 ${center ? 'justify-center' : ''}`}>
      {s.cta_label && (
        <ButtonLink to={s.cta_url || '/contact'} icon="arrowRight">
          {s.cta_label}
        </ButtonLink>
      )}
      {s.secondary_label && s.secondary_url && (
        <ButtonLink to={s.secondary_url} variant="secondary">
          {s.secondary_label}
        </ButtonLink>
      )}
    </div>
  )
}

function Heading({ s, id, align = 'center' }: { s: PageSection; id: string; align?: 'center' | 'left' }) {
  if (!s.eyebrow && !s.title) return null
  return <SectionHeading id={id} align={align} eyebrow={s.eyebrow || undefined} title={s.title || undefined} highlight={s.highlight} description={s.body || undefined} icon={null} />
}

function ItemLink({ item, children }: { item: ListItem; children: React.ReactNode }) {
  return item.url ? (
    <SmartLink to={item.url} className="mt-3 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#007DBC] hover:text-[#00C4FF]">
      {children}
      <Icon name="arrowRight" size={13} strokeWidth={2} />
    </SmartLink>
  ) : null
}

function TextLayout({ s, id }: { s: PageSection; id: string }) {
  return (
    <div className="max-w-3xl mx-auto text-center">
      {(s.eyebrow || s.title) && <SectionHeading id={id} eyebrow={s.eyebrow || undefined} title={s.title || undefined} highlight={s.highlight} icon={null} className="!mb-5" />}
      {s.body && (
        <div className="space-y-3 text-[14.5px] sm:text-[15.5px] text-[#475569] leading-relaxed">
          <Paragraphs text={s.body} />
        </div>
      )}
      <Buttons s={s} center />
    </div>
  )
}

function ImageTextLayout({ s, id, reverse }: { s: PageSection; id: string; reverse: boolean }) {
  const hasImage = !!(s.image || s.mobile_image)
  return (
    <div className={`grid grid-cols-1 ${hasImage ? 'lg:grid-cols-2' : ''} gap-8 lg:gap-12 items-center`}>
      {hasImage && (
        <div className={`${CARD} overflow-hidden p-2.5 ${reverse ? 'lg:order-2' : ''}`}>
          <div className="aspect-[4/3] rounded-[14px] overflow-hidden bg-[#F8FAFC]">
            <ResponsiveImage image={s.image} mobile={s.mobile_image} className="w-full h-full object-cover" />
          </div>
        </div>
      )}
      <div className="min-w-0">
        {(s.eyebrow || s.title) && <SectionHeading id={id} align="left" eyebrow={s.eyebrow || undefined} title={s.title || undefined} highlight={s.highlight} icon={null} className="!mb-4" />}
        {s.body && (
          <div className="space-y-3 text-[14px] sm:text-[15px] text-[#475569] leading-relaxed">
            <Paragraphs text={s.body} />
          </div>
        )}
        {s.items.length > 0 && (
          <ul className="mt-5 space-y-2.5">
            {s.items.map((it, i) => (
              <li key={`${it.title}-${i}`} className="flex gap-2.5 text-[13.5px] text-[#0B132B]">
                <span className="mt-0.5 w-5 h-5 rounded-full bg-[#E0F7FF] text-[#0088CC] flex items-center justify-center shrink-0" aria-hidden="true">
                  <Icon name="check" size={12} strokeWidth={2.6} />
                </span>
                <span>
                  <span className="font-semibold">{it.title}</span>
                  {it.description && <span className="block text-[12.5px] text-[#64748B] leading-relaxed">{it.description}</span>}
                </span>
              </li>
            ))}
          </ul>
        )}
        <Buttons s={s} />
      </div>
    </div>
  )
}

function CardsLayout({ s, id }: { s: PageSection; id: string }) {
  return (
    <>
      <Heading s={s} id={id} />
      <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
        {s.items.map((it, i) => (
          <li key={`${it.title}-${i}`} className={`${CARD} p-5 sm:p-6 hover:border-[#00C4FF]/45 transition-colors`}>
            {it.icon && (
              <span className="w-10 h-10 rounded-xl bg-[#E0F7FF] text-[#0088CC] flex items-center justify-center mb-4" aria-hidden="true">
                <Icon name={it.icon} size={18} strokeWidth={2} />
              </span>
            )}
            {(it.eyebrow || it.badge) && <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[#007DBC] mb-1">{it.eyebrow || it.badge}</span>}
            <h3 className="text-[16px] font-bold text-[#0B132B] tracking-tight">{it.title}</h3>
            {it.description && <p className="mt-2 text-[13px] text-[#64748B] leading-relaxed whitespace-pre-line">{it.description}</p>}
            {(it.points?.length ?? 0) > 0 && (
              <ul className="mt-3 space-y-1.5">
                {it.points!.map((p) => (
                  <li key={p} className="flex gap-2 text-[12.5px] text-[#334155]">
                    <Icon name="check" size={13} strokeWidth={2.4} className="mt-0.5 text-[#0088CC] shrink-0" />
                    {p}
                  </li>
                ))}
              </ul>
            )}
            <ItemLink item={it}>{it.tag || it.title}</ItemLink>
          </li>
        ))}
      </ul>
      <Buttons s={s} center />
    </>
  )
}

function StatsLayout({ s, id }: { s: PageSection; id: string }) {
  return (
    <>
      <Heading s={s} id={id} />
      <dl className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
        {s.items.map((it, i) => (
          <div key={`${it.title}-${i}`} className={`${CARD} px-5 py-6 text-center`}>
            <dt className="sr-only">{it.description}</dt>
            <dd className="text-[28px] sm:text-[34px] font-bold tracking-tight tq-gradient-text leading-none">{it.title}</dd>
            {it.description && <dd className="mt-2 text-[12.5px] text-[#64748B]">{it.description}</dd>}
          </div>
        ))}
      </dl>
      <Buttons s={s} center />
    </>
  )
}

function StepsLayout({ s, id }: { s: PageSection; id: string }) {
  return (
    <>
      <Heading s={s} id={id} />
      <ol className="relative max-w-3xl mx-auto ml-2.5 sm:mx-auto pl-6 border-l-2 border-[#00C4FF]/45 space-y-4">
        {s.items.map((it, i) => (
          <li key={`${it.title}-${i}`} className={`${CARD} relative p-4 sm:p-5`}>
            <span className="absolute -left-[33px] top-5 w-3 h-3 rounded-full bg-[#00C4FF] border-2 border-white ring-4 ring-[#00C4FF]/15" aria-hidden="true" />
            <span className="font-mono text-[10.5px] font-bold text-[#007DBC]">
              {nn(i + 1)}
              {(it.eyebrow || it.tagline) && <> · {it.eyebrow || it.tagline}</>}
            </span>
            <h3 className="mt-1 text-[15.5px] font-bold text-[#0B132B]">{it.title}</h3>
            {it.description && <p className="mt-1.5 text-[13px] text-[#64748B] leading-relaxed whitespace-pre-line">{it.description}</p>}
          </li>
        ))}
      </ol>
      <Buttons s={s} center />
    </>
  )
}

function GalleryLayout({ s, id, logos }: { s: PageSection; id: string; logos: boolean }) {
  const media = (s.media ?? []).filter((g: GalleryItem) => g.media?.url)
  return (
    <>
      <Heading s={s} id={id} />
      {logos ? (
        <ul className="flex flex-wrap items-center justify-center gap-x-10 gap-y-6">
          {media.map((g) => (
            <li key={g.media.id} className="h-10 sm:h-12 flex items-center">
              <MediaImage media={g.media} className="h-full w-auto max-w-[160px] object-contain opacity-80 grayscale hover:grayscale-0 hover:opacity-100 transition" />
            </li>
          ))}
        </ul>
      ) : (
        <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {media.map((g) => (
            <li key={g.media.id}>
              <figure className={`${CARD} overflow-hidden p-2`}>
                <div className="aspect-[4/3] rounded-[14px] overflow-hidden bg-[#F8FAFC]">
                  <MediaImage media={g.media} className="w-full h-full object-cover" />
                </div>
                {(g.caption || g.media.caption) && <figcaption className="px-2 pt-2 pb-1 text-[12px] text-[#64748B]">{g.caption || g.media.caption}</figcaption>}
              </figure>
            </li>
          ))}
        </ul>
      )}
      <Buttons s={s} center />
    </>
  )
}

function FaqLayout({ s, id }: { s: PageSection; id: string }) {
  const [open, setOpen] = useState<number | null>(0)
  return (
    <>
      <Heading s={s} id={id} />
      <div className="max-w-3xl mx-auto space-y-2.5">
        {s.items.map((it, i) => {
          const isOpen = open === i
          return (
            <div key={`${it.title}-${i}`} className={`${CARD} overflow-hidden ${isOpen ? 'border-[#00C4FF]/55' : ''}`}>
              <h3>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={`${id}-a-${i}`}
                  onClick={() => setOpen(isOpen ? null : i)}
                  className="w-full flex items-center justify-between gap-3 px-5 py-3.5 text-left text-[14px] font-bold text-[#0B132B] cursor-pointer"
                >
                  {it.title}
                  <Icon name="plus" size={15} strokeWidth={2} className={`shrink-0 transition-transform ${isOpen ? 'rotate-45 text-[#007DBC]' : 'text-[#64748B]'}`} />
                </button>
              </h3>
              {isOpen && it.description && (
                <div id={`${id}-a-${i}`} className="px-5 pb-4 text-[13px] text-[#64748B] leading-relaxed whitespace-pre-line">
                  {it.description}
                </div>
              )}
            </div>
          )
        })}
      </div>
      <Buttons s={s} center />
    </>
  )
}

function CtaLayout({ s, id }: { s: PageSection; id: string }) {
  return (
    <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#00D4FF]/10 via-[#0088CC]/10 to-transparent border border-[#00C4FF]/20 p-8 sm:p-10 text-center flex flex-col items-center">
      {s.eyebrow && <span className="inline-block px-3 py-1 rounded-full bg-[#0088CC]/10 text-[#007DBC] text-[11px] font-bold uppercase tracking-[0.2em] mb-3">{s.eyebrow}</span>}
      {s.title && (
        <h2 id={id} className="text-2xl sm:text-3xl font-semibold text-[#0B132B] max-w-2xl">
          {s.title} {s.highlight && <span className="tq-gradient-text">{s.highlight}</span>}
        </h2>
      )}
      {s.body && <p className="mt-3 text-[#64748B] text-sm sm:text-base max-w-lg whitespace-pre-line">{s.body}</p>}
      <Buttons s={s} center />
      {s.note && <p className="mt-3 text-[12px] text-[#64748B]">{s.note}</p>}
    </div>
  )
}

/** One CMS-added section. Returns null when the section has nothing to show. */
export function CustomSection({ section: s }: { section: PageSection }) {
  const id = `section-${s.key}`
  const hasText = !!(s.title || s.body || s.eyebrow)
  const hasItems = s.items.length > 0
  const hasMedia = (s.media ?? []).some((g) => g.media?.url)
  let body: React.ReactNode = null
  switch (s.layout) {
    case 'text':
      body = hasText ? <TextLayout s={s} id={id} /> : null
      break
    case 'image_text':
    case 'text_image':
      body = hasText || s.image || s.mobile_image ? <ImageTextLayout s={s} id={id} reverse={s.layout === 'text_image'} /> : null
      break
    case 'cards':
      body = hasItems ? <CardsLayout s={s} id={id} /> : null
      break
    case 'stats':
      body = hasItems ? <StatsLayout s={s} id={id} /> : null
      break
    case 'steps':
      body = hasItems ? <StepsLayout s={s} id={id} /> : null
      break
    case 'gallery':
    case 'logos':
      body = hasMedia ? <GalleryLayout s={s} id={id} logos={s.layout === 'logos'} /> : null
      break
    case 'faq':
      body = hasItems ? <FaqLayout s={s} id={id} /> : null
      break
    case 'cta':
      body = s.title || s.cta_label ? <CtaLayout s={s} id={id} /> : null
      break
    default:
      body = null
  }
  if (!body) return null
  return (
    <section id={s.key} aria-labelledby={s.title || s.eyebrow ? id : undefined} aria-label={s.title || s.eyebrow ? undefined : s.key} className="relative bg-[#F8FAFC] border-t border-[#E2E8F0] py-10 sm:py-16 scroll-mt-24">
      <div className={WRAP}>{body}</div>
    </section>
  )
}

/** Every CMS-added (non built-in) visible section of a page, in display order. */
export function CustomSections({ page }: { page: PageContent | undefined }) {
  const sections = Object.values(page?.sections ?? {}).filter((s) => s.layout && !isBuiltInSection(page!.key, s.key))
  if (!sections.length) return null
  return (
    <>
      {sections.map((s) => (
        <CustomSection key={s.key} section={s} />
      ))}
    </>
  )
}
