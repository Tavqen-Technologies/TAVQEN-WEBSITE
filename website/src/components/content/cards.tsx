import { motion } from 'framer-motion'
import { Link } from 'react-router-dom'

import { useCoarsePointer, useReducedMotion } from '../../lib/hooks'
import type { JobSummary, Lifecycle, Media, ProductSummary, ProjectSummary, TeamMember } from '../../lib/types'
import { Badge } from '../ui/States'
import { Icon, socialIcon } from '../ui/Icon'

export function MediaImage({ media, className = '', sizes, eager }: { media: Media | null | undefined; className?: string; sizes?: string; eager?: boolean }) {
  if (!media) return null
  return (
    <img
      src={media.url}
      alt={media.alt_text || ''}
      width={media.width ?? undefined}
      height={media.height ?? undefined}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      sizes={sizes}
      className={className}
    />
  )
}

export const lifecycleTone: Record<Lifecycle, 'success' | 'accent' | 'warning' | 'muted'> = {
  available: 'success',
  coming_soon: 'accent',
  in_development: 'warning',
  discontinued: 'muted',
}

/** Placeholder artwork when a record has no image: initials on a fine grid. */
function Monogram({ text, accent }: { text: string; accent?: string }) {
  const initials = text
    .replace(/^Tavqen\s+/i, '')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
  return (
    <div className="grid-lines relative flex h-full w-full items-center justify-center bg-mist">
      <span className="font-display text-5xl font-bold tracking-tight" style={{ color: accent || '#7354D8' }}>
        {initials}
      </span>
    </div>
  )
}

/** Interactive product card with a pointer-driven tilt. */
export function ProductCard({ product }: { product: ProductSummary }) {
  const reduced = useReducedMotion()
  const coarse = useCoarsePointer()
  const interactive = !reduced && !coarse
  return (
    <motion.article
      className="group relative flex h-full flex-col overflow-hidden rounded-[var(--radius-xl)] border border-line bg-paper transition-shadow duration-500 hover:shadow-[var(--shadow-lift)]"
      whileHover={interactive ? { y: -6 } : undefined}
      transition={{ type: 'spring', stiffness: 300, damping: 24 }}
    >
      <div className="relative aspect-[16/11] overflow-hidden border-b border-line">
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
          <h3 className="text-[1.25rem] font-semibold tracking-tight">
            <Link to={`/products/${product.slug}`} className="after:absolute after:inset-0 after:content-['']">
              {product.name}
            </Link>
          </h3>
        </div>
        {(product.tagline || product.summary) && <p className="mt-2 text-[0.9375rem] leading-relaxed text-ink-2">{product.tagline || product.summary}</p>}
        <div className="mt-auto flex items-center justify-between pt-6">
          <p className="text-xs text-ink-3">{product.platforms.join(' · ') || product.category?.name}</p>
          <span className="inline-flex size-9 items-center justify-center rounded-full border border-line text-ink transition-all duration-500 group-hover:border-ink group-hover:bg-ink group-hover:text-white">
            <Icon name="arrowUpRight" size={16} />
          </span>
        </div>
      </div>
    </motion.article>
  )
}

export function ProjectCard({ project, size = 'md' }: { project: ProjectSummary; size?: 'md' | 'lg' }) {
  return (
    <article className="group relative">
      <div className={`relative overflow-hidden rounded-[var(--radius-xl)] border border-line bg-mist ${size === 'lg' ? 'aspect-[16/10]' : 'aspect-[4/3]'}`}>
        {project.cover ? (
          <MediaImage media={project.cover} className="h-full w-full object-cover transition-transform duration-[1.2s] ease-[var(--ease-out-expo)] group-hover:scale-[1.05]" />
        ) : (
          <Monogram text={project.title} />
        )}
        <div className="absolute top-4 left-4 flex gap-2">
          <Badge>{project.kind_label}</Badge>
          {project.progress === 'in_development' && <Badge tone="warning">{project.progress_label}</Badge>}
        </div>
      </div>
      <div className="mt-5 flex items-start justify-between gap-4">
        <div>
          <h3 className={`${size === 'lg' ? 'text-display-sm' : 'text-[1.25rem]'} font-semibold tracking-tight`}>
            <Link to={`/projects/${project.slug}`} className="after:absolute after:inset-0 after:content-['']">
              {project.title}
            </Link>
          </h3>
          {project.summary && <p className="mt-1.5 max-w-xl text-[0.9375rem] leading-relaxed text-ink-2">{project.summary}</p>}
        </div>
        <span className="shrink-0 text-sm text-ink-3 tabular-nums">{project.year ?? ''}</span>
      </div>
      {project.technologies.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Technologies">
          {project.technologies.slice(0, 5).map((t) => (
            <li key={t} className="rounded-full bg-mist px-2.5 py-0.5 text-xs text-ink-2">
              {t}
            </li>
          ))}
        </ul>
      )}
    </article>
  )
}

export function TeamCard({ member }: { member: TeamMember }) {
  return (
    <article className="group">
      <div className="relative aspect-[4/5] overflow-hidden rounded-[var(--radius-xl)] bg-mist">
        {member.photo ? (
          <MediaImage media={member.photo} className="h-full w-full object-cover grayscale-[30%] transition duration-700 group-hover:scale-[1.03] group-hover:grayscale-0" />
        ) : (
          <Monogram text={member.name} />
        )}
      </div>
      <h3 className="mt-4 text-lg font-semibold tracking-tight">{member.name}</h3>
      <p className="text-sm text-ink-2">{member.position}</p>
      {member.biography && <p className="mt-3 line-clamp-4 text-sm leading-relaxed text-ink-2">{member.biography}</p>}
      {member.skills.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Skills">
          {member.skills.slice(0, 4).map((s) => (
            <li key={s} className="rounded-full border border-line px-2.5 py-0.5 text-xs text-ink-2">
              {s}
            </li>
          ))}
        </ul>
      )}
      {member.social_links.length > 0 && (
        <ul className="mt-3 flex gap-2">
          {member.social_links.map((l) => (
            <li key={l.url}>
              <a href={l.url} target="_blank" rel="noopener noreferrer" className="text-ink-2 hover:text-accent" aria-label={`${member.name} on ${l.label || 'the web'}`}>
                <Icon name={socialIcon(l.label ?? '')} size={18} />
              </a>
            </li>
          ))}
        </ul>
      )}
    </article>
  )
}

export function JobRow({ job }: { job: JobSummary }) {
  return (
    <li className="group relative border-t border-line">
      <div className="flex flex-col gap-3 py-6 transition-colors sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-[1.25rem] font-semibold tracking-tight transition-colors group-hover:text-accent">
            <Link to={`/careers/${job.slug}`} className="after:absolute after:inset-0 after:content-['']">
              {job.title}
            </Link>
          </h3>
          {job.summary && <p className="mt-1 max-w-xl text-sm text-ink-2">{job.summary}</p>}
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
