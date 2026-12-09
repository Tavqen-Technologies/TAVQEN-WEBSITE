/**
 * Design-system primitives for the redesigned public site (Phase 3).
 *
 * Visual source: D:\tavqen_web_design\TAVQEN-Web (rendered design, Phase 1 screenshots).
 * Rules applied when porting:
 *  - real links (React Router <Link> / <a>), never buttons pretending to navigate;
 *  - classes that did not render in the reference (xs:, shadow-xs/2xs, py-18/22,
 *    half-step sizes, animate-in…) are not reproduced, so the result matches the screenshots;
 *  - colours that fail WCAG AA are replaced (see index.css: tq-gradient-text, tq-gradient-bg,
 *    tq-blue-text, tq-muted).
 */
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

import { Icon } from '../ui/Icon'

/* ------------------------------------------------------------------ */
/* Links                                                               */
/* ------------------------------------------------------------------ */

export function isExternal(url: string) {
  return /^(https?:|mailto:|tel:)/i.test(url)
}

/** Internal path -> <Link>, hash -> in-page anchor, http/mailto/tel -> <a>. */
export function SmartLink({
  to,
  className,
  children,
  newTab,
  ...rest
}: {
  to: string
  className?: string
  children: ReactNode
  newTab?: boolean
  'aria-label'?: string
  onClick?: () => void
}) {
  if (isExternal(to) || to.startsWith('#')) {
    const external = /^https?:/i.test(to)
    return (
      <a
        href={to}
        className={className}
        target={external && newTab !== false ? '_blank' : undefined}
        rel={external ? 'noopener noreferrer' : undefined}
        {...rest}
      >
        {children}
      </a>
    )
  }
  return (
    <Link to={to || '/'} className={className} {...rest}>
      {children}
    </Link>
  )
}

/* ------------------------------------------------------------------ */
/* Buttons (as links)                                                   */
/* ------------------------------------------------------------------ */

const base = 'inline-flex items-center justify-center gap-2 rounded-full whitespace-nowrap transition-all duration-300 cursor-pointer'

const primaryBase = `${base} tq-gradient-bg text-white hover:scale-[1.02] active:scale-95`

export const btn = {
  /** Gradient pill without weight/shadow, for call sites that set the reference values themselves. */
  primaryBase,
  // Reference Hero "Start a Project" button.
  primary: `${primaryBase} font-medium shadow-[0_8px_25px_rgba(0,196,255,0.25)] hover:shadow-[0_10px_30px_rgba(0,196,255,0.35)]`,
  // Reference Hero "Explore Our Work" button (backdrop-blur-xs did not exist in the v3 build).
  secondary: `${base} bg-white/80 border border-black/[0.08] text-[#0B132B] font-medium shadow-[0_4px_16px_rgba(0,0,0,0.04)] hover:bg-white hover:text-[#0088CC] hover:border-[#0088CC]/40 hover:shadow-[0_8px_24px_rgba(0,196,255,0.12)] hover:scale-[1.02] active:scale-95`,
  dark: `${base} bg-[#0B132B] hover:bg-[#007DBC] text-white font-semibold`,
  size: {
    sm: 'px-4 py-2 text-[12px]',
    md: 'px-6 py-2.5 text-[13px] sm:text-[13.5px]',
    lg: 'px-7 py-3 text-[13.5px] sm:text-[14px]',
    /** No preset padding/size: the call site passes its own reference values. */
    custom: '',
  },
}

export function ButtonLink({
  to,
  variant = 'primary',
  size = 'md',
  icon,
  className = '',
  children,
  ...rest
}: {
  to: string
  variant?: 'primary' | 'secondary' | 'dark'
  size?: 'sm' | 'md' | 'lg' | 'custom'
  icon?: string
  className?: string
  children: ReactNode
  'aria-label'?: string
}) {
  return (
    <SmartLink to={to} className={`group ${btn[variant]} ${btn.size[size]} ${className}`} {...rest}>
      <span>{children}</span>
      {icon && <Icon name={icon} size={16} strokeWidth={2} className="transition-transform duration-300 group-hover:translate-x-1" />}
    </SmartLink>
  )
}

/** Blue text link with an arrow that nudges right on hover (reference WhatWeBuild card CTA). */
export function ArrowLink({ to, children, className = '', back = false }: { to: string; children: ReactNode; className?: string; back?: boolean }) {
  return (
    <SmartLink to={to} className={`group inline-flex items-center gap-1.5 text-xs sm:text-[13px] font-semibold text-[#007DBC] hover:text-[#00C4FF] transition-colors ${className}`}>
      {back && <Icon name="arrowLeft" size={14} strokeWidth={2} className="transition-transform group-hover:-translate-x-1" />}
      <span>{children}</span>
      {!back && <Icon name="arrowRight" size={14} strokeWidth={2} className="transition-transform group-hover:translate-x-1" />}
    </SmartLink>
  )
}

/** Reference "Explore all" pills: WhatWeBuild (services), OurProducts (products), RecentWork (work). */
const EXPLORE = {
  services: {
    wrap: 'mt-12 sm:mt-16',
    link: 'px-6 sm:px-7 py-2.5 sm:py-3 text-xs sm:text-[13px] shadow-[0_1px_2px_rgba(0,0,0,0.05)] hover:shadow-[0_8px_25px_rgba(0,196,255,0.12)] hover:scale-[1.02]',
    arrow: 'group-hover:translate-x-1',
    caption: 'text-[11.5px]',
  },
  products: {
    wrap: 'mt-8 sm:mt-10',
    link: 'px-6 py-2.5 text-xs sm:text-[12.5px] shadow-[0_2px_12px_rgba(0,0,0,0.03)] hover:shadow-[0_6px_20px_rgba(0,196,255,0.12)] hover:scale-[1.01]',
    arrow: 'group-hover:translate-x-0.5',
    caption: 'text-[11px]',
  },
  work: {
    wrap: 'mt-10 sm:mt-14',
    link: 'px-6 py-2.5 text-xs sm:text-[12.5px] shadow-[0_3px_16px_rgba(0,0,0,0.03)] hover:shadow-[0_8px_24px_rgba(0,196,255,0.14)] hover:scale-[1.01] duration-300',
    arrow: 'duration-300 group-hover:translate-x-0.5',
    caption: 'text-[11px]',
  },
}

export function ExploreLink({
  to,
  children,
  caption,
  animate = false,
  variant = 'services',
}: {
  to: string
  children: ReactNode
  caption?: string
  animate?: boolean
  variant?: keyof typeof EXPLORE
}) {
  const v = EXPLORE[variant]
  return (
    <div data-motion={animate ? 'fade-up' : undefined} className={`${v.wrap} flex flex-col items-center justify-center text-center`}>
      <SmartLink
        to={to}
        className={`group inline-flex items-center gap-2 rounded-full bg-white border border-[#E2E8F0] text-[#0B132B] font-semibold hover:border-[#0088CC] hover:text-[#0088CC] active:scale-95 transition-all cursor-pointer ${v.link}`}
      >
        <span>{children}</span>
        <Icon name="arrowRight" size={14} strokeWidth={2} className={`text-[#0088CC] transition-transform ${v.arrow}`} />
      </SmartLink>
      {caption && <p className={`mt-2 ${v.caption} text-[#64748B] max-w-md`}>{caption}</p>}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Headings                                                            */
/* ------------------------------------------------------------------ */

export function Eyebrow({ children, icon = 'sparkles', className = '' }: { children: ReactNode; icon?: string | null; className?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-0.5 sm:py-1 rounded-full bg-[#0088CC]/10 border border-[#00C4FF]/25 text-[#007DBC] text-[10px] sm:text-xs font-semibold uppercase tracking-wider select-none max-w-full ${className}`}
    >
      {icon && <Icon name={icon} size={14} strokeWidth={2} className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />}
      <span className="truncate">{children}</span>
    </span>
  )
}

export function Highlight({ children }: { children: ReactNode }) {
  return <span className="tq-gradient-text font-bold inline-block pb-[0.06em]">{children}</span>
}

/**
 * Universal section heading (design C-03 / U-02): eyebrow pill, title with an
 * optional gradient phrase, muted description. Content comes from CMS sections.
 */
export function SectionHeading({
  eyebrow,
  title,
  highlight,
  description,
  as: Tag = 'h2',
  align = 'center',
  icon = 'sparkles',
  className = '',
  id,
  animate = true,
  heroGroup,
  items,
}: {
  eyebrow?: string
  title?: string
  highlight?: string
  description?: ReactNode
  as?: 'h1' | 'h2' | 'h3'
  align?: 'center' | 'left'
  icon?: string | null
  className?: string
  id?: string
  /** Reference default: the global GSAP fade-up entrance. */
  animate?: boolean
  /** Join an on-load GSAP stagger (data-hero group) item by item, instead of the fade-up. */
  heroGroup?: string
  /** Extra per-item scroll stagger (lib/motion.ts ITEMS), e.g. 'work' for RecentWork. */
  items?: string
}) {
  const left = align === 'left'
  if (!title && !highlight && !eyebrow) return null
  return (
    <div
      data-motion={animate && !heroGroup ? 'fade-up' : undefined}
      data-motion-items={items}
      className={`relative w-full ${left ? 'text-left max-w-xl' : 'max-w-2xl mx-auto text-center'} mb-5 sm:mb-10 lg:mb-14 ${className}`}
    >
      {eyebrow && (
        <div data-hero={heroGroup} className={`flex ${left ? 'justify-start' : 'justify-center'} mb-2.5 sm:mb-3`}>
          <Eyebrow icon={icon}>{eyebrow}</Eyebrow>
        </div>
      )}
      {/* md+ line-height is 40px: in the reference build `md:text-4xl` overrides `sm:leading-[1.16]`. */}
      <Tag
        id={id}
        data-hero={heroGroup}
        className="text-[21px] sm:text-3xl md:text-4xl lg:text-[40px] font-semibold sm:font-bold tracking-tight text-[#0B132B] leading-[1.2] sm:leading-[1.16] md:leading-10 break-words"
      >
        {title}
        {highlight && (
          <>
            {title ? ' ' : ''}
            <Highlight>{highlight}</Highlight>
          </>
        )}
      </Tag>
      {description && (
        <p data-hero={heroGroup} className={`mt-2.5 sm:mt-3.5 text-[12px] sm:text-[14.5px] text-[#64748B] leading-relaxed break-words ${left ? 'max-w-lg' : 'max-w-xl mx-auto'}`}>
          {description}
        </p>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Surfaces & small parts                                               */
/* ------------------------------------------------------------------ */

export const card =
  'bg-white rounded-[20px] border border-[#E2E8F0] shadow-[0_4px_20px_rgba(15,23,42,0.03)] transition-all duration-300 hover:border-[#00C4FF]/50 hover:shadow-[0_12px_30px_rgba(0,196,255,0.10)] hover:-translate-y-1'

export const cardStatic = 'bg-white rounded-[20px] border border-[#E2E8F0] shadow-[0_4px_20px_rgba(15,23,42,0.03)]'

export function IconTile({ name, size = 'md', active = false, className = '' }: { name: string; size?: 'sm' | 'md' | 'lg'; active?: boolean; className?: string }) {
  const dims = { sm: 'w-7 h-7 rounded-lg', md: 'w-10 h-10 rounded-xl', lg: 'w-12 h-12 rounded-xl' }[size]
  const icon = { sm: 14, md: 18, lg: 22 }[size]
  return (
    <span
      className={`${dims} shrink-0 flex items-center justify-center transition-all duration-300 ${active ? 'tq-gradient-bg text-white shadow-[0_8px_20px_rgba(0,196,255,0.25)]' : 'bg-[#E0F7FF] text-[#007DBC]'} ${className}`}
      aria-hidden="true"
    >
      <Icon name={name} size={icon} strokeWidth={2} />
    </span>
  )
}

export function Chip({ children, tone = 'slate', className = '' }: { children: ReactNode; tone?: 'slate' | 'ice' | 'emerald' | 'navy'; className?: string }) {
  const tones = {
    slate: 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569]',
    ice: 'bg-[#F0F9FF] border-[#00C4FF]/25 text-[#007DBC]',
    emerald: 'bg-emerald-50 border-emerald-200 text-emerald-800',
    navy: 'bg-[#0B132B] border-[#0B132B] text-white',
  }
  return <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10.5px] sm:text-[11px] font-semibold ${tones[tone]} ${className}`}>{children}</span>
}

export function StatusPill({ children, tone = 'emerald' }: { children: ReactNode; tone?: 'emerald' | 'cyan' }) {
  return (
    <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#F8FAFC] border border-[#E2E8F0] text-xs text-[#475569] font-medium">
      <span className={`w-2 h-2 rounded-full motion-safe:animate-pulse ${tone === 'emerald' ? 'bg-emerald-500' : 'bg-[#00C4FF]'}`} aria-hidden="true" />
      <span>{children}</span>
    </span>
  )
}

/** Three-up stat tiles (U-24). Renders nothing without data. */
export function StatStrip({ items, className = '' }: { items?: { value: string; label: string }[]; className?: string }) {
  if (!items?.length) return null
  return (
    <dl className={`grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3 ${className}`}>
      {items.slice(0, 6).map((s) => (
        // Label is the <dt> (read first by assistive tech); shown visually under the value.
        <div key={s.label + s.value} className="flex flex-col-reverse justify-end rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-3 sm:px-4 sm:py-3.5 min-w-0">
          <dt className="mt-1 text-[10.5px] sm:text-[11px] text-[#64748B] leading-snug">{s.label}</dt>
          <dd className="text-[15px] sm:text-[18px] font-bold text-[#0B132B] leading-tight break-words">{s.value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** Reference final-CTA primary button (ServicesPage / ProductsPage / CompanyPage "Start a Project"). */
export const ctaPrimary =
  'w-full sm:w-auto justify-center inline-flex items-center gap-2 px-6 sm:px-8 py-3.5 rounded-full tq-gradient-bg text-white text-sm font-semibold shadow-[0_8px_25px_rgba(0,196,255,0.3)] hover:shadow-[0_12px_32px_rgba(0,196,255,0.4)] hover:scale-[1.02] active:scale-95 transition-all cursor-pointer whitespace-nowrap'
/** Reference ProductsPage "Contact TAVQEN" secondary button. */
export const ctaSecondary =
  'w-full sm:w-auto justify-center inline-flex items-center gap-2 px-7 py-3 sm:py-3.5 rounded-full bg-white border border-[#E2E8F0] hover:border-[#0088CC] text-[#0B132B] text-sm font-semibold transition-all cursor-pointer whitespace-nowrap'

/**
 * Bottom "Start a Project" banner of the inner pages — a direct port of the reference
 * ServicesPage "START A PROJECT CTA BANNER". `variant="heading"` is the ProductsPage final
 * banner, which renders the shared SectionHeading (eyebrow pill with icon) inside the card.
 * The banner owns the page's closing bottom padding (reference page wrapper pb-12/20/28).
 */
export function CtaBanner({
  eyebrow,
  title,
  highlight,
  body,
  cta,
  secondary,
  note,
  variant = 'banner',
}: {
  eyebrow?: string
  title?: string
  highlight?: string
  body?: string
  cta?: { label: string; to: string }
  secondary?: { label: string; to: string }
  note?: string
  variant?: 'banner' | 'heading'
}) {
  if (!title && !highlight) return null
  const heading = variant === 'heading'
  return (
    <section className="w-full max-w-[1180px] mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-12 lg:pt-16 pb-12 sm:pb-20 lg:pb-28" aria-label={[title, highlight].filter(Boolean).join(' ')}>
      <div
        className={`${heading ? 'rounded-[24px] sm:rounded-[34px] lg:rounded-[40px] p-6 sm:p-10 md:p-12' : 'rounded-3xl sm:rounded-[40px] px-5 py-8 sm:p-10 lg:p-12'} bg-gradient-to-r from-[#F8FAFC] via-[#F0F9FF] to-[#E0F7FF]/60 border border-[#00C4FF]/30 text-center flex flex-col items-center shadow-[0_20px_50px_rgba(0,196,255,0.08)]`}
      >
        {heading ? (
          <SectionHeading eyebrow={eyebrow} title={title} highlight={highlight} description={body} className="mb-6 sm:mb-7" animate={false} />
        ) : (
          <>
            {eyebrow && (
              <span className="inline-block px-3.5 py-1 rounded-full bg-[#0088CC]/10 text-[#007DBC] text-[11px] sm:text-xs font-semibold uppercase tracking-wider mb-3 sm:mb-3.5">{eyebrow}</span>
            )}
            <h2 className="text-xl sm:text-3xl lg:text-4xl font-bold text-[#0B132B] tracking-tight max-w-xl leading-snug">
              {title}
              {highlight && (
                <>
                  {title ? ' ' : ''}
                  <span className="tq-gradient-text">{highlight}</span>
                </>
              )}
            </h2>
            {body && <p className="mt-3 text-xs sm:text-sm md:text-base text-[#64748B] max-w-lg leading-relaxed">{body}</p>}
          </>
        )}
        {(cta || secondary) && (
          <div className={`${heading ? '' : 'mt-6 sm:mt-8 '}flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3 sm:gap-3.5 w-full sm:w-auto`}>
            {cta && (
              <SmartLink to={cta.to} className={ctaPrimary}>
                <span>{cta.label}</span>
                <Icon name="arrowRight" size={16} strokeWidth={2} className="shrink-0" />
              </SmartLink>
            )}
            {secondary && (
              <SmartLink to={secondary.to} className={ctaSecondary}>
                <span>{secondary.label}</span>
              </SmartLink>
            )}
          </div>
        )}
        {note && <p className="mt-4 text-[11.5px] font-medium text-[#64748B]">{note}</p>}
      </div>
    </section>
  )
}

/** Decorative ambient glow behind sections (U-21). */
export function AmbientGlow({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute left-1/2 -translate-x-1/2 w-[900px] max-w-full h-[420px] opacity-30 ${className}`}
      style={{ background: 'radial-gradient(ellipse, rgba(0,196,255,0.14) 0%, rgba(155,227,223,0.12) 45%, transparent 72%)' }}
    />
  )
}

/** Standard page container widths from the design system. */
export const container = {
  standard: 'w-full max-w-[1180px] mx-auto px-4 sm:px-6 lg:px-8',
  narrow: 'w-full max-w-[1120px] mx-auto px-4 sm:px-6 lg:px-8',
  compact: 'w-full max-w-[1060px] mx-auto px-4 sm:px-6 lg:px-8',
  wide: 'w-full max-w-[1220px] mx-auto px-4 sm:px-6 lg:px-8',
}

/** Splits CMS body text into paragraphs (blank-line separated). */
export function Paragraphs({ text, className = '' }: { text?: string; className?: string }) {
  if (!text) return null
  return (
    <>
      {text
        .split(/\n\s*\n/)
        .map((p) => p.trim())
        .filter(Boolean)
        .map((p, i) => (
          <p key={i} className={className}>
            {p}
          </p>
        ))}
    </>
  )
}

/** Two-digit index label: 1 -> "01". */
export const nn = (i: number) => String(i).padStart(2, '0')
