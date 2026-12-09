import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

import { MARK_PATHS, MARK_VIEWBOX, markFills, type MarkTone } from '../../lib/brand'
import { useSiteSettings } from '../../lib/queries'

/** The Tavqen TQ symbol as inline SVG (crisp at any size, no request). */
export function LogoMark({ size = 32, tone = 'color-light', className = '', title }: { size?: number; tone?: MarkTone; className?: string; title?: string }) {
  const fills = markFills(tone)
  return (
    <svg
      width={size}
      height={(size * 881) / 1030}
      viewBox={MARK_VIEWBOX}
      className={className}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      {(Object.keys(MARK_PATHS) as (keyof typeof MARK_PATHS)[]).map((k) => (
        <path key={k} d={MARK_PATHS[k]} fill={fills[k]} />
      ))}
    </svg>
  )
}

/**
 * Horizontal lockup: symbol + "Tavqen" wordmark + "Technology" descriptor.
 * The site is light, so 'color-light' (cyan + silver) is the default.
 */
export function Wordmark({ tone = 'color-light', size = 'md', name = 'Tavqen' }: { tone?: MarkTone; size?: 'sm' | 'md' | 'lg'; name?: string }) {
  const onLight = tone !== 'mono-light'
  const dims = { sm: { mark: 30, name: 'text-[1rem]', sub: 'text-[0.5rem]' }, md: { mark: 36, name: 'text-[1.125rem]', sub: 'text-[0.5625rem]' }, lg: { mark: 46, name: 'text-[1.5rem]', sub: 'text-[0.6875rem]' } }[size]
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark size={dims.mark} tone={tone} />
      <span className="flex flex-col leading-none">
        <span className={`font-display font-bold tracking-[-0.02em] ${dims.name} ${onLight ? 'text-ink' : 'text-white'}`}>{name}</span>
        <span className={`mt-[3px] font-display font-semibold tracking-[0.32em] uppercase ${dims.sub} ${onLight ? 'text-ocean' : 'text-white/80'}`}>Technology</span>
      </span>
    </span>
  )
}

/** Home link used in the header. */
export function Logo({ name = 'Tavqen', tone = 'color-light' }: { name?: string; tone?: MarkTone }) {
  return (
    <Link to="/" className="group inline-flex shrink-0 items-center rounded-md" aria-label={`${name} Technology — home`}>
      <Wordmark tone={tone} name={name} />
    </Link>
  )
}

/**
 * The square brand mark from Admin → Site settings → Brand images, or `fallback`
 * (the built-in mark) while none is uploaded. Decorative: empty alt.
 */
export function BrandMark({ size, className = '', fallback }: { size: number; className?: string; fallback: ReactNode }) {
  const { data: site } = useSiteSettings()
  const media = site?.brand_mark
  if (!media?.url) return <>{fallback}</>
  return <img src={media.url} alt="" width={size} height={size} className={`object-contain ${className}`} style={{ width: size, height: size }} />
}
