import type { ReactNode } from 'react'

import type { PageContent, PageSection } from '../../lib/types'
import { Reveal } from '../motion/Reveal'
import { LinkButton } from '../ui/Button'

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
}: {
  eyebrow?: string
  title?: string
  body?: string
  align?: 'left' | 'center' | 'split'
  className?: string
  action?: ReactNode
  as?: 'h2' | 'h3'
  id?: string
}) {
  if (align === 'split') {
    return (
      <div className={`grid gap-6 md:grid-cols-12 md:items-end ${className}`}>
        <Reveal className="md:col-span-7">
          {eyebrow && <p className="eyebrow mb-5">{eyebrow}</p>}
          {title && (
            <Tag id={id} className="text-display-md">
              {title}
            </Tag>
          )}
        </Reveal>
        <Reveal delay={0.1} className="md:col-span-5 md:pb-1">
          {body && <p className="text-[1.0625rem] leading-relaxed text-ink-2">{body}</p>}
          {action && <div className="mt-6">{action}</div>}
        </Reveal>
      </div>
    )
  }
  return (
    <Reveal className={`${align === 'center' ? 'mx-auto max-w-2xl text-center' : 'max-w-2xl'} ${className}`}>
      {eyebrow && <p className={`eyebrow mb-5 ${align === 'center' ? 'justify-center' : ''}`}>{eyebrow}</p>}
      {title && (
        <Tag id={id} className="text-display-md">
          {title}
        </Tag>
      )}
      {body && <p className="mt-5 text-[1.0625rem] leading-relaxed text-ink-2">{body}</p>}
      {action && <div className="mt-7">{action}</div>}
    </Reveal>
  )
}

/** Closing call-to-action band. Variant controls its composition per page. */
export function CtaBand({ section, variant = 'dark' }: { section?: PageSection; variant?: 'dark' | 'lavender' }) {
  const title = section?.title || 'Have an idea worth building?'
  const body = section?.body
  const label = section?.cta_label || 'Start a project'
  const url = section?.cta_url || '/contact'
  const dark = variant === 'dark'
  return (
    <section className="container-page py-20 md:py-28" aria-labelledby="cta-heading">
      <Reveal>
        <div
          className={`relative overflow-hidden rounded-[28px] px-7 py-14 sm:px-14 md:py-20 ${dark ? 'bg-ink text-white' : 'bg-lavender text-ink'}`}
        >
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 ${dark ? 'opacity-[0.07]' : 'opacity-40'} [background-image:linear-gradient(to_right,currentColor_1px,transparent_1px),linear-gradient(to_bottom,currentColor_1px,transparent_1px)] [background-size:56px_56px] [mask-image:linear-gradient(to_left,#000,transparent_70%)]`}
          />
          {dark && <div aria-hidden="true" className="pointer-events-none absolute -right-24 -bottom-40 size-[460px] rounded-full bg-accent/40 blur-[110px]" />}
          <div className="relative flex flex-col gap-10 md:flex-row md:items-end md:justify-between">
            <div className="max-w-2xl">
              {section?.eyebrow && <p className={`eyebrow mb-5 ${dark ? '!text-white/60' : ''}`}>{section.eyebrow}</p>}
              <h2 id="cta-heading" className={`text-display-lg ${dark ? '!text-white' : ''}`}>
                {title}
              </h2>
              {body && <p className={`mt-5 max-w-lg text-[1.0625rem] leading-relaxed ${dark ? 'text-white/65' : 'text-ink-2'}`}>{body}</p>}
            </div>
            <LinkButton to={url} size="lg" variant={dark ? 'accent' : 'primary'} icon="arrowUpRight" magnetic className="shrink-0">
              {label}
            </LinkButton>
          </div>
        </div>
      </Reveal>
    </section>
  )
}

/** Numbered list of steps/values with fine dividers. */
export function NumberedList({ items, columns = 2 }: { items: { title: string; description?: string }[]; columns?: 2 | 3 | 4 }) {
  const cols = { 2: 'md:grid-cols-2', 3: 'md:grid-cols-2 lg:grid-cols-3', 4: 'sm:grid-cols-2 lg:grid-cols-4' }[columns]
  return (
    <ol className={`grid gap-x-10 ${cols}`}>
      {items.map((item, i) => (
        <Reveal as="li" key={item.title} delay={i * 0.05} className="border-t border-line py-7">
          <span className="font-display text-sm font-semibold text-accent tabular-nums">{String(i + 1).padStart(2, '0')}</span>
          <h3 className="mt-3 text-[1.25rem] font-semibold tracking-tight">{item.title}</h3>
          {item.description && <p className="mt-2 text-[0.9375rem] leading-relaxed text-ink-2">{item.description}</p>}
        </Reveal>
      ))}
    </ol>
  )
}

/** Hero shell: text column + 3D column, with page-specific layout choices. */
export function HeroShell({
  children,
  scene,
  layout = 'split',
  className = '',
}: {
  children: ReactNode
  scene: ReactNode
  layout?: 'split' | 'split-reverse' | 'stacked'
  className?: string
}) {
  if (layout === 'stacked') {
    return (
      <section className={`relative overflow-hidden pt-32 md:pt-40 ${className}`}>
        <div className="container-page relative z-10">{children}</div>
        <div className="relative mt-4 h-[46vh] min-h-[320px] md:h-[56vh]">{scene}</div>
      </section>
    )
  }
  return (
    <section className={`relative overflow-hidden pt-28 pb-10 md:pt-36 md:pb-16 ${className}`}>
      <div className="container-page grid items-center gap-6 lg:grid-cols-12 lg:gap-10">
        <div className={`relative z-10 lg:col-span-6 ${layout === 'split-reverse' ? 'lg:order-2' : ''}`}>{children}</div>
        <div className={`relative h-[360px] sm:h-[440px] lg:col-span-6 lg:h-[580px] ${layout === 'split-reverse' ? 'lg:order-1' : ''}`}>{scene}</div>
      </div>
    </section>
  )
}
