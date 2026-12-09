import { motion } from 'framer-motion'
import { useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'

import { useCoarsePointer, useReducedMotion } from '../../lib/hooks'
import { useSiteSettings } from '../../lib/queries'
import type { JobSummary, Lifecycle, Media, ProductSummary, ProjectKind, ProjectSummary, TeamMember } from '../../lib/types'
import { Badge, type BadgeTone } from '../ui/States'
import { Icon } from '../ui/Icon'
import { SocialLinks } from '../ui/SocialIcon'
import { TagList } from './blocks'

/**
 * A media-library picture. If it fails to load, the site's fallback image is shown
 * instead (Admin → Website images → Fallback image); if that is missing or fails
 * too, nothing is rendered, so visitors never see a broken-image icon. Pass
 * `onFail` to render your own default instead (image slots use their built-in art).
 */
export function MediaImage({
  media,
  className = '',
  sizes,
  eager,
  onFail,
  style,
}: {
  media: Media | null | undefined
  className?: string
  style?: CSSProperties
  sizes?: string
  eager?: boolean
  onFail?: () => void
}) {
  const { data: site } = useSiteSettings()
  const [failed, setFailed] = useState<string[]>([])
  if (!media) return null
  const fallback = site?.fallback_image
  const candidates = onFail ? [media] : [media, ...(fallback?.url && fallback.url !== media.url ? [fallback] : [])]
  const current = candidates.find((m) => !failed.includes(m.url))
  if (!current) return null
  return (
    <img
      key={current.url}
      src={current.url}
      alt={media.alt_text || ''}
      width={current.width ?? undefined}
      height={current.height ?? undefined}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      sizes={sizes}
      className={className}
      style={style}
      onError={() => {
        setFailed((f) => [...f, current.url])
        if (onFail && current === media) onFail()
      }}
    />
  )
}

export const lifecycleTone: Record<Lifecycle, BadgeTone> = {
  available: 'success',
  coming_soon: 'accent',
  in_development: 'warning',
  discontinued: 'muted',
}

/**
 * Project kinds are visually distinct so real client work is never confused
 * with internal tools or experiments.
 */
export const kindStyle: Record<ProjectKind, { tone: BadgeTone; bar: string; note: string }> = {
  client: { tone: 'accent', bar: 'bg-accent', note: 'Delivered for a client' },
  internal: { tone: 'ocean', bar: 'bg-ocean-light', note: 'Built for Tavqen' },
  experimental: { tone: 'warning', bar: 'bg-warning', note: 'Exploration or prototype' },
}

/** Placeholder artwork when a record has no image: initials over the Q-ring motif. */
function Monogram({ text, accent, size = 'md' }: { text: string; accent?: string; size?: 'sm' | 'md' }) {
  const initials = text
    .replace(/^Tavqen\s+/i, '')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
  return (
    <div className="grid-lines relative flex h-full w-full items-center justify-center overflow-hidden bg-mist">
      <svg viewBox="0 0 200 200" className="absolute -right-10 -bottom-12 h-[140%] opacity-50" aria-hidden="true">
        <circle cx="100" cy="100" r="70" fill="none" stroke="var(--color-line-strong)" />
        <circle cx="100" cy="100" r="48" fill="none" stroke="var(--color-line)" />
      </svg>
      <span className={`relative font-display font-extrabold tracking-tight ${size === 'sm' ? 'text-xl' : 'text-5xl'}`} style={{ color: accent || 'var(--color-accent)' }}>
        {initials}
      </span>
    </div>
  )
}

/** Product card with a gentle lift on hover. */
export function ProductCard({ product }: { product: ProductSummary }) {
  const reduced = useReducedMotion()
  const coarse = useCoarsePointer()
  const interactive = !reduced && !coarse
  return (
    <motion.article
      className="surface surface-hover group relative flex h-full flex-col overflow-hidden"
      whileHover={interactive ? { y: -4 } : undefined}
      transition={{ type: 'spring', stiffness: 300, damping: 26 }}
    >
      <div className="relative aspect-[16/10] overflow-hidden border-b border-line">
        {product.cover ? (
          <MediaImage media={product.cover} className="h-full w-full object-cover transition-transform duration-700 ease-[var(--ease-out-expo)] group-hover:scale-[1.04]" />
        ) : (
          <Monogram text={product.name} accent={product.accent_color} />
        )}
        <div className="absolute top-4 left-4">
          <Badge tone={lifecycleTone[product.lifecycle]}>{product.lifecycle_label}</Badge>
        </div>
      </div>
      <div className="flex flex-1 flex-col p-6">
        <div className="flex items-center gap-3">
          {product.logo && <MediaImage media={product.logo} className="size-9 rounded-lg object-cover" />}
          <h3 className="text-[1.1875rem] font-semibold tracking-tight">
            <Link to={`/products/${product.slug}`} className="after:absolute after:inset-0 after:content-['']">
              {product.name}
            </Link>
          </h3>
        </div>
        {(product.tagline || product.summary) && <p className="mt-3 line-clamp-2 text-[0.9375rem] leading-relaxed text-ink-2">{product.tagline || product.summary}</p>}
        <div className="mt-auto pt-6">
          <div className="flex items-center justify-between gap-4 border-t border-line pt-5">
            <p className="truncate text-xs text-ink-3">{product.platforms.join(' · ') || product.category?.name}</p>
            <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-line text-ink-2 transition-all duration-500 group-hover:border-accent group-hover:bg-accent group-hover:text-on-accent">
              <Icon name="arrowUpRight" size={15} />
            </span>
          </div>
        </div>
      </div>
    </motion.article>
  )
}

/** Project card. `lg` lays out horizontally (featured project). */
export function ProjectCard({ project, size = 'md' }: { project: ProjectSummary; size?: 'md' | 'lg' }) {
  const kind = kindStyle[project.kind] ?? kindStyle.client
  const lg = size === 'lg'
  return (
    <article className={`surface surface-hover group relative flex h-full overflow-hidden ${lg ? 'flex-col md:grid md:grid-cols-12' : 'flex-col'}`}>
      <span className={`absolute inset-x-0 top-0 z-10 h-[3px] ${kind.bar}`} aria-hidden="true" />
      <div className={`relative overflow-hidden bg-mist ${lg ? 'aspect-[16/10] md:col-span-7 md:aspect-auto md:min-h-[340px]' : 'aspect-[16/10] border-b border-line'}`}>
        {project.cover ? (
          <MediaImage media={project.cover} className="h-full w-full object-cover transition-transform duration-[1.2s] ease-[var(--ease-out-expo)] group-hover:scale-[1.04]" />
        ) : (
          <Monogram text={project.title} />
        )}
        <div className="absolute top-5 left-4 flex flex-wrap gap-2">
          <Badge tone={kind.tone}>{project.kind_label}</Badge>
          {project.progress === 'in_development' && <Badge tone="warning">{project.progress_label}</Badge>}
        </div>
      </div>
      <div className={`flex flex-1 flex-col ${lg ? 'p-7 md:col-span-5 md:p-10' : 'p-6'}`}>
        <div className="flex items-start justify-between gap-4">
          <h3 className={`${lg ? 'text-display-sm' : 'text-[1.1875rem]'} font-semibold tracking-tight`}>
            <Link to={`/projects/${project.slug}`} className="after:absolute after:inset-0 after:content-['']">
              {project.title}
            </Link>
          </h3>
          {project.year && <span className="shrink-0 pt-1 text-sm text-ink-3 tabular-nums">{project.year}</span>}
        </div>
        {project.summary && <p className={`mt-3 text-[0.9375rem] leading-relaxed text-ink-2 ${lg ? '' : 'line-clamp-3'}`}>{project.summary}</p>}
        <div className="mt-auto pt-6">
          <TagList items={project.technologies.slice(0, lg ? 8 : 4)} label="Technologies" />
          {lg && (
            <span className="mt-7 inline-flex items-center gap-2 text-sm font-semibold text-accent">
              View project <Icon name="arrowRight" size={15} className="transition-transform group-hover:translate-x-1" />
            </span>
          )}
        </div>
      </div>
    </article>
  )
}

/** Compact horizontal row (home page work columns). */
export function WorkRow({ to, title, text, media, badge, meta }: { to: string; title: string; text?: string; media: Media | null; badge: React.ReactNode; meta?: string }) {
  return (
    <article className="group relative flex items-center gap-5 rounded-[var(--radius-lg)] border border-line bg-paper p-4 pr-5 transition-colors hover:border-line-strong hover:shadow-[var(--shadow-soft)]">
      <div className="size-[72px] shrink-0 overflow-hidden rounded-[var(--radius-md)] bg-mist">
        {media ? <MediaImage media={media} className="h-full w-full object-cover" /> : <Monogram text={title} size="sm" />}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">{badge}</div>
        <h3 className="mt-2 truncate text-[1.0625rem] font-semibold tracking-tight">
          <Link to={to} className="after:absolute after:inset-0 after:content-['']">
            {title}
          </Link>
        </h3>
        {text && <p className="mt-0.5 line-clamp-2 text-sm leading-snug text-ink-2">{text}</p>}
      </div>
      {meta && <span className="hidden shrink-0 text-xs text-ink-3 tabular-nums sm:block">{meta}</span>}
      <Icon name="arrowUpRight" size={16} className="shrink-0 text-ink-3 transition-colors group-hover:text-accent" />
    </article>
  )
}

export function TeamCard({ member }: { member: TeamMember }) {
  return (
    <article className="surface group h-full overflow-hidden">
      <div className="relative aspect-[4/4] overflow-hidden bg-mist">
        {member.photo ? (
          <MediaImage media={member.photo} className="h-full w-full object-cover grayscale-[25%] transition duration-700 group-hover:scale-[1.03] group-hover:grayscale-0" />
        ) : (
          <Monogram text={member.name} />
        )}
      </div>
      <div className="p-6">
        <h3 className="text-lg font-semibold tracking-tight">{member.name}</h3>
        <p className="mt-1 text-sm text-ocean-light">{member.position}</p>
        {member.biography && <p className="mt-3.5 line-clamp-3 text-sm leading-relaxed text-ink-2">{member.biography}</p>}
        <TagList items={member.skills.slice(0, 4)} label="Skills" className="mt-4" />
        <SocialLinks links={member.social_links} owner={member.name} className="mt-5" />
      </div>
    </article>
  )
}

export function JobRow({ job }: { job: JobSummary }) {
  return (
    <li className="group relative">
      <div className="flex flex-col gap-4 rounded-[var(--radius-lg)] border border-line bg-paper px-6 py-5 transition-colors group-hover:border-line-strong sm:flex-row sm:items-center sm:justify-between sm:gap-8">
        <div className="min-w-0">
          <h3 className="text-[1.125rem] font-semibold tracking-tight transition-colors group-hover:text-accent">
            <Link to={`/careers/${job.slug}`} className="after:absolute after:inset-0 after:content-['']">
              {job.title}
            </Link>
          </h3>
          {job.summary && <p className="mt-1.5 line-clamp-1 max-w-xl text-sm text-ink-2">{job.summary}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm text-ink-2">
          {job.department && <Badge tone="muted">{job.department}</Badge>}
          <Badge tone={job.employment_type === 'internship' ? 'accent' : 'neutral'}>{job.employment_type_label}</Badge>
          <Badge tone="muted">
            {job.workplace_label}
            {job.location ? ` · ${job.location}` : ''}
          </Badge>
          <Icon name="arrowRight" size={18} className="ml-2 hidden text-ink-3 transition-transform group-hover:translate-x-1 group-hover:text-accent sm:block" />
        </div>
      </div>
    </li>
  )
}
