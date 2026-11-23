import type { ReactNode } from 'react'

import { Icon } from '../components/ui/Icon'
import { Badge } from '../components/ui/States'
import { ApiError } from '../lib/api'

export function PageHeader({ title, description, actions, back }: { title: string; description?: string; actions?: ReactNode; back?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-col gap-5 md:flex-row md:items-end md:justify-between md:gap-8">
      <div>
        {back}
        <h1 className="font-display text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-2">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
    </div>
  )
}

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, ['success' | 'warning' | 'muted' | 'accent' | 'danger' | 'neutral', string]> = {
    published: ['success', 'Published'],
    draft: ['warning', 'Draft'],
    archived: ['muted', 'Archived'],
    new: ['accent', 'New'],
    in_progress: ['warning', 'In progress'],
    reviewing: ['warning', 'Reviewing'],
    shortlisted: ['success', 'Shortlisted'],
    closed: ['muted', 'Closed'],
    rejected: ['muted', 'Not progressing'],
    hired: ['success', 'Hired'],
    spam: ['danger', 'Spam'],
  }
  const [tone, label] = map[status] ?? ['neutral', status]
  return (
    <Badge tone={tone}>
      <span className="size-1.5 rounded-full bg-current opacity-70" />
      {label}
    </Badge>
  )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-xl border border-line bg-paper ${className}`}>{children}</div>
}

export function formatDate(v: unknown, withTime = false): string {
  if (!v) return '—'
  const d = new Date(String(v))
  if (Number.isNaN(d.getTime())) return String(v)
  return withTime ? d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : d.toLocaleDateString(undefined, { dateStyle: 'medium' })
}

export function humanize(v: unknown): string {
  return String(v ?? '').replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())
}

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    const fields = Object.entries(err.fields ?? {})
    if (fields.length) {
      const [k, v] = fields[0]
      const msg = Array.isArray(v) ? v[0] : typeof v === 'string' ? v : JSON.stringify(v)
      return k === 'non_field_errors' ? String(msg) : `${humanize(k)}: ${msg}`
    }
    return err.message
  }
  return 'Something went wrong.'
}

export function EmptyRow({ colSpan, title, body, action }: { colSpan: number; title: string; body?: string; action?: ReactNode }) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-6 py-20 text-center">
        <Icon name="file" size={28} className="mx-auto text-ink-3" />
        <p className="mt-4 font-medium">{title}</p>
        {body && <p className="mt-1.5 text-sm text-ink-2">{body}</p>}
        {action && <div className="mt-6">{action}</div>}
      </td>
    </tr>
  )
}

export function TableSkeleton({ cols, rows = 5 }: { cols: number; rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, i) => (
        <tr key={i} className="border-t border-line">
          {Array.from({ length: cols }).map((__, j) => (
            <td key={j} className="px-5 py-4">
              <div className="h-4 animate-pulse rounded bg-mist" />
            </td>
          ))}
        </tr>
      ))}
    </>
  )
}
