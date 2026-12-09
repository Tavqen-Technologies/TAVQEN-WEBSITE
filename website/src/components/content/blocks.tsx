import type { ReactNode } from 'react'

import type { PageContent, PageSection } from '../../lib/types'
import { Reveal } from '../motion/Reveal'
import { SplitHeading } from '../motion/SplitHeading'
import { SceneFrame, type SceneName } from '../three/SceneFrame'
import { LinkButton } from '../ui/Button'
import { useUiText } from '../../lib/uiText'

export function sec(page: PageContent | undefined, key: string): PageSection | undefined {
  return page?.sections?.[key]
}

/** Paragraph text with blank-line separated paragraphs. */
export function RichText({ text, className = '' }: { text?: string; className?: string }) {
  if (!text) return null
  const paras = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)
  return (
    <div className={`prose-tavqen ${className}`}>
      {paras.map((p, i) => (
        <p key={i} className="whitespace-pre-line">
          {p}
        </p>
      ))}
    </div>
  )
}

export function SectionHeader({
  eyebrow,
  title,
  body,
  align = 'left',
  className = '',
  action,
  as: Tag = 'h2',
  id,
  size = 'md',
}: {
  eyebrow?: string
  title?: string
  body?: string
  align?: 'left' | 'center' | 'split'
  className?: string
  action?: ReactNode
  as?: 'h2' | 'h3'
  id?: string
  size?: 'md' | 'sm'
}) {
  const titleCls = size === 'sm' ? 'text-display-sm' : 'text-display-md'
  if (align === 'split') {
    return (
      <div className={`grid gap-5 md:grid-cols-12 md:items-end md:gap-12 ${className}`}>
        <Reveal className="md:col-span-7">
          {eyebrow && <p className="eyebrow mb-4">{eyebrow}</p>}
          {title && (
            <Tag id={id} className={titleCls}>
              {title}
            </Tag>
          )}
        </Reveal>
        <Reveal delay={0.08} className="md:col-span-5 md:pb-1">
          {body && <p className="max-w-[52ch] text-[1.0625rem] leading-relaxed text-ink-2">{body}</p>}
          {action && <div className={body ? 'mt-5' : ''}>{action}</div>}
        </Reveal>
      </div>
    )
  }
  return (
    <Reveal className={`${align === 'center' ? 'mx-auto max-w-2xl text-center' : 'max-w-2xl'} ${className}`}>
      {eyebrow && <p className={`eyebrow mb-4 ${align === 'center' ? 'justify-center' : ''}`}>{eyebrow}</p>}
      {title && (
        <Tag id={id} className={titleCls}>
          {title}
        </Tag>
      )}
      {body && <p className="mt-5 text-[1.0625rem] leading-relaxed text-ink-2">{body}</p>}
      {action && <div className="mt-7">{action}</div>}
    </Reveal>
  )
}

/**
 * Compact page hero: statement + 3D scene side by side on desktop, stacked on
 * mobile. Sized so the next section starts inside the first viewport.
 */
export function PageHero({
  eyebrow,
  title,
  subtitle,
  actions,
  aside,
  scene,
  reverse = false,
  sceneClassName = 'h-[280px] sm:h-[360px] lg:h-[480px]',
  titleClassName = 'text-display-xl',
}: {
  eyebrow?: string
  title: string
  subtitle?: string
  actions?: ReactNode
  aside?: ReactNode
  scene: SceneName
  reverse?: boolean
  sceneClassName?: string
  titleClassName?: string
}) {
  return (
    <section className="hero-pad hero-band relative overflow-hidden border-b border-line pb-12 md:pb-16" aria-labelledby="hero-heading">
      <div className="grid-lines pointer-events-none absolute inset-0 opacity-70 [mask-image:radial-gradient(ellipse_70%_75%_at_50%_30%,#000,transparent)]" aria-hidden="true" />
      <div className={`hero-glow pointer-events-none absolute inset-0 ${reverse ? '-scale-x-100' : ''}`} aria-hidden="true" />
      <div className="container-page relative grid items-center gap-10 lg:grid-cols-12 lg:gap-14">
        <div className={`relative z-10 lg:col-span-6 ${reverse ? 'lg:order-2' : ''}`}>
          {eyebrow && (
            <Reveal>
              <p className="eyebrow">{eyebrow}</p>
            </Reveal>
          )}
          <SplitHeading text={title} id="hero-heading" className={`mt-6 ${titleClassName}`} />
          {subtitle && (
            <Reveal delay={0.25}>
              <p className="mt-6 max-w-[34rem] text-lead text-ink-2">{subtitle}</p>
            </Reveal>
          )}
          {actions && (
            <Reveal delay={0.35} className="mt-9 flex flex-wrap gap-3 sm:gap-4">
              {actions}
            </Reveal>
          )}
          {aside && (
            <Reveal delay={0.45} className="mt-10">
              {aside}
            </Reveal>
          )}
        </div>
        <div className={`relative lg:col-span-6 ${reverse ? 'lg:order-1' : ''} ${sceneClassName}`}>
          <SceneFrame name={scene} className="h-full w-full" />
        </div>
      </div>
    </section>
  )
}

/** The Q ring as a line drawing — brand motif for bands (decorative). */
export function RingArt({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 400 400" className={className} aria-hidden="true">
      <circle cx="200" cy="200" r="150" fill="none" stroke="var(--color-line-strong)" strokeWidth="1" />
      <circle cx="200" cy="200" r="104" fill="none" stroke="var(--color-line)" strokeWidth="1" />
      <path d="M88 300A150 150 0 0 1 116 76" fill="none" stroke="var(--color-cyan)" strokeWidth="3" strokeLinecap="round" />
      <path d="M258 258l82 82" stroke="var(--color-silver-deep)" strokeWidth="3" strokeLinecap="round" opacity=".8" />
    </svg>
  )
}

/** Closing call-to-action band. `feature` sits on an ocean-tinted panel; `quiet` on a plain surface. */
export function CtaBand({
  section,
  variant = 'feature',
  aside,
}: {
  section?: PageSection
  variant?: 'feature' | 'quiet'
  /** Optional content shown beside the CTA (e.g. a philosophy statement). */
  aside?: ReactNode
}) {
  const t = useUiText()
  const title = section?.title || t('default.cta_title')
  const body = section?.body
  const label = section?.cta_label || t('default.cta_label')
  const url = section?.cta_url || '/contact'
  const feature = variant === 'feature'
  return (
    <section className="container-page section" aria-labelledby="cta-heading">
      <Reveal>
        <div
          className={`relative overflow-hidden rounded-[var(--radius-xl)] border px-7 py-11 sm:px-12 md:py-14 lg:px-14 ${
            feature ? 'border-cyan/40 bg-[linear-gradient(120deg,var(--color-ice),var(--color-paper)_70%)]' : 'border-line bg-paper'
          }`}
        >
          <RingArt className="pointer-events-none absolute -top-24 -right-20 size-[340px] opacity-60 md:-right-8" />
          <div className={`relative grid gap-10 ${aside ? 'lg:grid-cols-12 lg:items-center lg:gap-12' : 'md:grid-cols-12 md:items-end'}`}>
            {aside && <div className="lg:col-span-6">{aside}</div>}
            <div className={aside ? 'lg:col-span-6 lg:border-l lg:border-line lg:pl-12' : 'md:col-span-8'}>
              {section?.eyebrow && <p className="eyebrow mb-4">{section.eyebrow}</p>}
              <h2 id="cta-heading" className="text-display-md">
                {title}
              </h2>
              {body && <p className="mt-4 max-w-lg text-[1.0625rem] leading-relaxed text-ink-2">{body}</p>}
              {aside && (
                <LinkButton to={url} size="lg" icon="arrowUpRight" magnetic className="mt-8">
                  {label}
                </LinkButton>
              )}
            </div>
            {!aside && (
              <div className="md:col-span-4 md:flex md:justify-end">
                <LinkButton to={url} size="lg" icon="arrowUpRight" magnetic className="shrink-0">
                  {label}
                </LinkButton>
              </div>
            )}
          </div>
        </div>
      </Reveal>
    </section>
  )
}

/** Numbered list of steps/values with fine dividers. */
export function NumberedList({ items, columns = 2 }: { items: { title: string; description?: string }[]; columns?: 1 | 2 | 3 | 4 }) {
  const cols = { 1: '', 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-2 lg:grid-cols-3', 4: 'sm:grid-cols-2 lg:grid-cols-4' }[columns]
  return (
    <ol className={`grid gap-x-10 ${cols}`}>
      {items.map((item, i) => (
        <Reveal as="li" key={item.title} delay={i * 0.04} className="border-t border-line py-6">
          <span className="font-display text-xs font-bold text-accent tabular-nums">{String(i + 1).padStart(2, '0')}</span>
          <h3 className="mt-3 text-[1.125rem] font-semibold tracking-tight">{item.title}</h3>
          {item.description && <p className="mt-2 text-[0.9375rem] leading-relaxed text-ink-2">{item.description}</p>}
        </Reveal>
      ))}
    </ol>
  )
}

/** Pill list of short labels (technologies, skills). */
export function TagList({ items, label, className = '' }: { items: string[]; label?: string; className?: string }) {
  if (!items.length) return null
  return (
    <ul className={`flex flex-wrap gap-2 ${className}`} aria-label={label}>
      {items.map((t) => (
        <li key={t} className="rounded-full border border-line bg-canvas/50 px-3 py-1 text-xs text-ink-2">
          {t}
        </li>
      ))}
    </ul>
  )
}
