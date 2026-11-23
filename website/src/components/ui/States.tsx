import type { ReactNode } from 'react'

import { LogoMark } from '../layout/Logo'
import { Button } from './Button'
import { Icon } from './Icon'

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <span role="status" className="inline-flex items-center gap-2 text-sm text-ink-2">
      <span className="size-4 animate-spin rounded-full border-2 border-accent border-r-transparent" aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </span>
  )
}

/** Page-level loader: the TQ mark breathing gently (static with reduced motion). */
export function BrandLoader({ label = 'Loading' }: { label?: string }) {
  return (
    <span role="status" className="inline-flex flex-col items-center gap-4">
      <span className="animate-[markPulse_1.6s_ease-in-out_infinite]" aria-hidden="true">
        <LogoMark size={44} />
      </span>
      <span className="h-0.5 w-16 overflow-hidden rounded-full bg-line" aria-hidden="true">
        <span className="block h-full w-1/2 animate-pulse rounded-full bg-[linear-gradient(90deg,var(--color-ocean),var(--color-cyan))]" />
      </span>
      <span className="sr-only">{label}</span>
    </span>
  )
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-lg bg-ice ${className}`} aria-hidden="true" />
}

export function CardSkeletons({ count = 3, className = '' }: { count?: number; className?: string }) {
  return (
    <div className={`grid gap-5 sm:grid-cols-2 lg:grid-cols-3 ${className}`} role="status" aria-label="Loading">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="surface space-y-4 p-5">
          <Skeleton className="aspect-[16/10] w-full rounded-xl" />
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="h-4 w-full" />
        </div>
      ))}
    </div>
  )
}

/** The Q ring, drawn as an outline — a quiet brand motif for empty states. */
function RingMotif() {
  return (
    <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true" className="mb-5">
      <circle cx="32" cy="32" r="22" fill="none" stroke="var(--color-line-strong)" strokeWidth="1.5" strokeDasharray="3 5" />
      <path d="M14.5 45.5A22 22 0 0 1 21 13.6" fill="none" stroke="var(--color-cyan)" strokeWidth="3" strokeLinecap="round" />
      <path d="M38 38l11 11" stroke="var(--color-silver-deep)" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}

/**
 * Empty state for content that will be published later (products, projects,
 * team, openings). Honest copy, no placeholder data.
 */
export function EmptyState({
  title,
  body,
  action,
  compact = false,
  align = 'center',
}: {
  title: string
  body?: string
  action?: ReactNode
  compact?: boolean
  align?: 'center' | 'left'
}) {
  const left = align === 'left'
  return (
    <div
      className={`relative overflow-hidden rounded-[var(--radius-xl)] border border-dashed border-line-strong bg-mist ${
        compact ? 'p-7 sm:p-10' : 'px-7 py-14 sm:px-14 sm:py-20'
      }`}
    >
      <div className="grid-lines pointer-events-none absolute inset-0 opacity-70 [mask-image:radial-gradient(ellipse_at_center,#000_15%,transparent_75%)]" aria-hidden="true" />
      <div className={`relative flex max-w-lg flex-col ${left ? 'items-start text-left' : 'mx-auto items-center text-center'}`}>
        <RingMotif />
        <h3 className="text-display-sm">{title}</h3>
        {body && <p className="mt-3 text-[0.9375rem] leading-relaxed text-ink-2">{body}</p>}
        {action && <div className="mt-7">{action}</div>}
      </div>
    </div>
  )
}

export function ErrorState({
  title = 'We couldn’t load this content.',
  body = 'Please check your connection and try again.',
  onRetry,
}: {
  title?: string
  body?: string
  onRetry?: () => void
}) {
  return (
    <div role="alert" className="rounded-[var(--radius-xl)] border border-danger/25 bg-danger-soft p-8 text-center sm:p-10">
      <span className="mx-auto mb-4 flex size-11 items-center justify-center rounded-full bg-paper text-danger">
        <Icon name="alert" size={20} />
      </span>
      <p className="font-display text-lg font-semibold">{title}</p>
      <p className="mt-2 text-sm text-ink-2">{body}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" className="mt-6" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  )
}

export type BadgeTone = 'neutral' | 'accent' | 'success' | 'warning' | 'muted' | 'danger' | 'ocean'

export function Badge({ children, tone = 'neutral', className = '' }: { children: ReactNode; tone?: BadgeTone; className?: string }) {
  const tones: Record<BadgeTone, string> = {
    neutral: 'bg-paper text-ink border-line-strong',
    accent: 'bg-accent-soft text-accent border-accent/20',
    ocean: 'bg-cyan-soft text-ocean border-cyan/40',
    success: 'bg-success-soft text-success border-success/25',
    warning: 'bg-warning-soft text-warning border-warning/25',
    muted: 'bg-mist text-ink-2 border-line',
    danger: 'bg-danger-soft text-danger border-danger/25',
  }
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs leading-none font-medium ${tones[tone]} ${className}`}>
      {children}
    </span>
  )
}
