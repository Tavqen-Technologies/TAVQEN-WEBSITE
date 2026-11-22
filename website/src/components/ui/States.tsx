import type { ReactNode } from 'react'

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

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-lg bg-mist ${className}`} aria-hidden="true" />
}

export function CardSkeletons({ count = 3, className = '' }: { count?: number; className?: string }) {
  return (
    <div className={`grid gap-6 sm:grid-cols-2 lg:grid-cols-3 ${className}`} role="status" aria-label="Loading">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="space-y-4">
          <Skeleton className="aspect-[4/3] w-full rounded-2xl" />
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="h-4 w-full" />
        </div>
      ))}
    </div>
  )
}

/**
 * Empty state with a quiet geometric motif. Used where content will be
 * published later (products, projects, team, openings).
 */
export function EmptyState({
  title,
  body,
  action,
  compact = false,
}: {
  title: string
  body?: string
  action?: ReactNode
  compact?: boolean
}) {
  return (
    <div
      className={`relative overflow-hidden rounded-[var(--radius-xl)] border border-dashed border-line-strong bg-paper/60 ${
        compact ? 'p-8' : 'px-6 py-14 sm:px-12 sm:py-20'
      }`}
    >
      <div className="grid-lines pointer-events-none absolute inset-0 opacity-60 [mask-image:radial-gradient(ellipse_at_center,#000_20%,transparent_75%)]" />
      <div className="relative mx-auto flex max-w-lg flex-col items-center text-center">
        <svg width="56" height="56" viewBox="0 0 56 56" aria-hidden="true" className="mb-6">
          <rect x="8" y="8" width="26" height="26" rx="4" fill="none" stroke="#D9D5E0" />
          <rect x="22" y="22" width="26" height="26" rx="4" fill="#EAE4FC" stroke="#7354D8" strokeOpacity=".5" />
        </svg>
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
    <div role="alert" className="rounded-[var(--radius-lg)] border border-line bg-paper p-8 text-center">
      <Icon name="alert" className="mx-auto mb-3 text-danger" size={24} />
      <p className="font-display text-lg font-semibold">{title}</p>
      <p className="mt-1 text-sm text-ink-2">{body}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" className="mt-5" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  )
}

export function Badge({
  children,
  tone = 'neutral',
  className = '',
}: {
  children: ReactNode
  tone?: 'neutral' | 'accent' | 'success' | 'warning' | 'muted' | 'danger'
  className?: string
}) {
  const tones = {
    neutral: 'bg-paper text-ink border-line',
    accent: 'bg-lavender text-accent-hover border-transparent',
    success: 'bg-[#E7F4EC] text-success border-transparent',
    warning: 'bg-[#FFF4D6] text-warning border-transparent',
    muted: 'bg-mist text-ink-2 border-transparent',
    danger: 'bg-[#FDECEA] text-danger border-transparent',
  }
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${tones[tone]} ${className}`}>
      {children}
    </span>
  )
}
