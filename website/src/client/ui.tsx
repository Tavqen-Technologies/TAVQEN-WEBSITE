import { useRef, type ReactNode } from 'react'
import { Link } from 'react-router-dom'

import { Button } from '../components/ui/Button'
import { Icon } from '../components/ui/Icon'
import { Badge, Skeleton, type BadgeTone } from '../components/ui/States'
import { API_BASE, ApiError } from '../lib/api'
import type { ActivityItem } from './types'

/** Friendly wording for errors. Never shows raw technical messages for server faults. */
export function friendlyError(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (err instanceof ApiError) {
    if (err.status === 0) return 'We couldn’t reach Tavqen. Check your connection and try again.'
    if (err.status === 404) return 'We couldn’t find that, or you don’t have access to it.'
    if (err.status >= 500) return fallback
    const first = Object.values(err.fields ?? {})[0]
    if (first) return Array.isArray(first) ? String(first[0]) : String(first)
    return err.message || fallback
  }
  return fallback
}

export function fieldError(err: unknown, name: string): string | undefined {
  return err instanceof ApiError ? err.fieldMessage(name) : undefined
}

export interface Crumb {
  to: string
  label: string
}

/** Page header: breadcrumbs, title, supporting text and actions. */
export function PageTitle({
  title,
  description,
  actions,
  back,
  crumbs,
  meta,
}: {
  title: string
  description?: ReactNode
  actions?: ReactNode
  back?: Crumb
  crumbs?: Crumb[]
  meta?: ReactNode
}) {
  const trail = crumbs ?? (back ? [back] : [])
  return (
    <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {trail.length > 0 && (
          <nav aria-label="Breadcrumb" className="mb-2">
            <ol className="flex flex-wrap items-center gap-1.5 text-xs text-ink-3">
              {trail.map((c) => (
                <li key={c.to} className="flex items-center gap-1.5">
                  <Link to={c.to} className="hover:text-accent">{c.label}</Link>
                  <span aria-hidden="true">/</span>
                </li>
              ))}
              <li aria-current="page" className="max-w-[16rem] truncate text-ink-2">{title}</li>
            </ol>
          </nav>
        )}
        <h1 className="font-display text-[1.5rem] leading-tight font-semibold tracking-tight text-ink sm:text-[1.625rem]">{title}</h1>
        {description && <div className="mt-1.5 max-w-2xl text-sm leading-relaxed text-ink-2">{description}</div>}
        {meta && <div className="mt-3 flex flex-wrap items-center gap-2">{meta}</div>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2.5">{actions}</div>}
    </div>
  )
}

export function Section({ title, action, children, className = '', flush = false }: { title?: string; action?: ReactNode; children: ReactNode; className?: string; flush?: boolean }) {
  return (
    <section className={`rounded-xl border border-line bg-paper ${className}`}>
      {title && (
        <header className="flex min-h-[3.25rem] items-center justify-between gap-4 border-b border-line px-5 py-3">
          <h2 className="font-display text-[0.9375rem] font-semibold text-ink">{title}</h2>
          {action}
        </header>
      )}
      <div className={flush ? '' : 'p-5'}>{children}</div>
    </section>
  )
}

export function SectionLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline">
      {children} <Icon name="arrowRight" size={13} />
    </Link>
  )
}

export function Empty({ title, body, action, icon = 'folder', compact = false }: { title: string; body?: string; action?: ReactNode; icon?: string; compact?: boolean }) {
  return (
    <div className={`rounded-xl border border-dashed border-line-strong bg-canvas text-center ${compact ? 'px-5 py-6' : 'px-6 py-10'}`}>
      <span className="mx-auto flex size-10 items-center justify-center rounded-full bg-ice text-accent">
        <Icon name={icon} size={18} />
      </span>
      <p className="mt-3 font-medium text-ink">{title}</p>
      {body && <p className="mx-auto mt-1 max-w-md text-sm text-ink-2">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

/** Quiet inline empty text for small panels. */
export function Muted({ children }: { children: ReactNode }) {
  return <p className="text-sm text-ink-3">{children}</p>
}

/** Skeleton placeholder shaped like a list of rows. */
export function Loading({ label = 'Loading', rows = 4 }: { label?: string; rows?: number }) {
  return (
    <div role="status" aria-live="polite" className="space-y-3 rounded-xl border border-line bg-paper p-5">
      <span className="sr-only">{label}…</span>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-4">
          <Skeleton className="size-9 shrink-0 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-1/2" />
            <Skeleton className="h-3 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  )
}

/** Skeleton for a whole page (header + tiles + panels). */
export function PageSkeleton({ label = 'Loading' }: { label?: string }) {
  return (
    <div role="status" aria-live="polite">
      <span className="sr-only">{label}…</span>
      <Skeleton className="mb-3 h-7 w-64" />
      <Skeleton className="mb-8 h-4 w-80 max-w-full" />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24" />)}
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Skeleton className="h-72 lg:col-span-2" />
        <Skeleton className="h-72" />
      </div>
    </div>
  )
}

export function LoadError({ what, onRetry }: { what: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded-xl border border-danger/25 bg-danger-soft px-6 py-8 text-center">
      <p className="font-medium text-ink">We couldn’t load your {what}.</p>
      <p className="mt-1 text-sm text-ink-2">Please try again. If it keeps happening, contact Tavqen support.</p>
      {onRetry && (
        <Button size="sm" variant="secondary" className="mt-4" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  )
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return <p role="alert" className="mb-4 rounded-lg bg-danger-soft px-3.5 py-2.5 text-sm text-danger">{children}</p>
}

const TONES: Record<string, BadgeTone> = {
  // projects
  PLANNING: 'ocean', NOT_STARTED: 'muted', IN_PROGRESS: 'accent', ON_HOLD: 'warning', REVIEW: 'warning', COMPLETED: 'success', CANCELLED: 'muted',
  // milestones
  UPCOMING: 'muted', BLOCKED: 'danger',
  // tickets
  OPEN: 'accent', WAITING_FOR_CLIENT: 'warning', WAITING_FOR_TAVQEN: 'ocean', RESOLVED: 'success', CLOSED: 'muted',
  // approvals
  PENDING: 'warning', APPROVED: 'success', REJECTED: 'danger',
  // invoices
  ISSUED: 'accent', PARTIALLY_PAID: 'warning', PAID: 'success', OVERDUE: 'danger', DRAFT: 'muted',
  // members / invitations
  ACTIVE: 'success', SUSPENDED: 'warning', REVOKED: 'muted', ACCEPTED: 'success', EXPIRED: 'muted',
}

export function StatusPill({ status, label }: { status: string; label: string }) {
  return <Badge tone={TONES[status] ?? 'neutral'} className="shrink-0 self-center">{label}</Badge>
}

/** A summary figure that links to the page behind it. Values always come from the API. */
export function StatTile({ label, value, hint, to, icon, tone = 'default' }: { label: string; value: ReactNode; hint?: ReactNode; to?: string; icon: string; tone?: 'default' | 'attention' }) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-ink-2">{label}</span>
        <span className={`flex size-8 items-center justify-center rounded-lg ${tone === 'attention' ? 'bg-warning-soft text-warning' : 'bg-ice text-accent'}`}>
          <Icon name={icon} size={16} />
        </span>
      </div>
      <p className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink tabular-nums">{value}</p>
      {hint && <p className="mt-0.5 truncate text-xs text-ink-3">{hint}</p>}
    </>
  )
  const cls = 'block rounded-xl border border-line bg-paper p-4 transition-colors'
  return to ? (
    <Link to={to} className={`${cls} hover:border-accent/40 focus-visible:border-accent`}>{body}</Link>
  ) : (
    <div className={cls}>{body}</div>
  )
}

export function formatDay(v?: string | null, fallback = '—') {
  if (!v) return fallback
  const d = new Date(v.length === 10 ? `${v}T00:00:00` : v)
  return Number.isNaN(d.getTime()) ? fallback : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}

export function formatWhen(v?: string | null) {
  if (!v) return '—'
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

/** "3 hours ago", "yesterday", falling back to the date after a week. */
export function relativeTime(v?: string | null) {
  if (!v) return '—'
  const d = new Date(v)
  if (Number.isNaN(d.getTime())) return '—'
  const s = Math.round((Date.now() - d.getTime()) / 1000)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`
  if (s < 172800) return 'yesterday'
  if (s < 604800) return `${Math.floor(s / 86400)} days ago`
  return formatDay(v)
}

/** Days from today to a YYYY-MM-DD date (negative = past). */
export function daysUntil(v?: string | null): number | null {
  if (!v) return null
  const d = new Date(`${v.slice(0, 10)}T00:00:00`)
  const t = new Date()
  t.setHours(0, 0, 0, 0)
  return Math.round((d.getTime() - t.getTime()) / 86400000)
}

export function money(amount: string, currency: string) {
  const n = Number(amount)
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(n)
  } catch {
    return `${currency} ${amount}`
  }
}

export function bytes(n: number) {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`
  return `${(n / 1024 / 1024).toFixed(1)} MB`
}

export const docDownload = (id: number) => `${API_BASE}/client/documents/${id}/download/`
export const attachmentDownload = (id: number) => `${API_BASE}/client/support/attachments/${id}/download/`
export const invoicePdf = (id: number) => `${API_BASE}/client/invoices/${id}/pdf/`

/** Download links always go through the authorised API endpoints. */
export function DownloadLink({ href, children = 'Download', variant = 'secondary' }: { href: string; children?: ReactNode; variant?: 'secondary' | 'text' }) {
  if (variant === 'text')
    return (
      <a href={href} className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-accent hover:underline">
        <Icon name="download" size={13} /> {children}
      </a>
    )
  return (
    <a href={href} className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-[var(--radius-md)] border border-line bg-paper px-3.5 text-sm font-medium text-ink transition-colors hover:border-accent hover:text-accent">
      <Icon name="download" size={15} /> {children}
    </a>
  )
}

export function ProgressBar({ value, label }: { value: number; label: string }) {
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-ice" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={value} aria-label={label}>
      <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  )
}

/** Real progress from milestones (never estimated). */
export function MilestoneProgress({ done, total, overdue = 0 }: { done: number; total: number; overdue?: number }) {
  if (!total) return <p className="text-xs text-ink-3">No milestones published yet</p>
  const pct = Math.round((done / total) * 100)
  return (
    <div>
      <div className="flex justify-between gap-3 text-xs text-ink-2">
        <span>
          {done} of {total} milestones completed
          {overdue > 0 && <span className="ml-1.5 font-medium text-danger">· {overdue} delayed</span>}
        </span>
        <span className="font-medium tabular-nums text-ink">{pct}%</span>
      </div>
      <div className="mt-1.5">
        <ProgressBar value={pct} label="Milestones completed" />
      </div>
    </div>
  )
}

export const clientInputCls =
  'w-full rounded-lg border border-line bg-paper px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-3 transition hover:border-line-strong focus:border-accent focus:outline-none focus:ring-[3px] focus:ring-cyan/30 aria-[invalid=true]:border-danger'

export const clientSelectCls = 'rounded-lg border border-line bg-paper px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none focus:ring-[3px] focus:ring-cyan/30'

export function Field({ label, htmlFor, error, hint, children }: { label: string; htmlFor: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 block text-[0.8125rem] font-medium text-ink">
        {label}
      </label>
      {children}
      {hint && !error && <p className="mt-1.5 text-xs text-ink-3">{hint}</p>}
      {error && (
        <p className="mt-1.5 text-xs font-medium text-danger" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

export const ACCEPT_FILES = '.pdf,.png,.jpg,.jpeg,.gif,.webp,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.md'
const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024

/** Styled multi-file picker. The server re-validates type, content and size. */
export function FilePicker({ id, files, onChange, max = 5, label = 'Attach files' }: { id: string; files: File[]; onChange: (f: File[]) => void; max?: number; label?: string }) {
  const input = useRef<HTMLInputElement>(null)
  const tooBig = files.filter((f) => f.size > MAX_ATTACHMENT_BYTES)
  return (
    <div>
      <input
        ref={input}
        id={id}
        type="file"
        multiple
        accept={ACCEPT_FILES}
        className="sr-only"
        onChange={(e) => {
          onChange([...files, ...Array.from(e.target.files ?? [])].slice(0, max))
          e.target.value = ''
        }}
      />
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => input.current?.click()}
          disabled={files.length >= max}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-dashed border-line-strong bg-canvas px-3 text-sm text-ink-2 transition-colors hover:border-accent hover:text-accent disabled:opacity-50"
        >
          <Icon name="upload" size={15} /> {label}
        </button>
        {files.map((f, i) => (
          <span key={`${f.name}-${i}`} className={`inline-flex max-w-full items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs ${f.size > MAX_ATTACHMENT_BYTES ? 'border-danger/40 bg-danger-soft text-danger' : 'border-line bg-paper text-ink'}`}>
            <Icon name="file" size={13} />
            <span className="max-w-[12rem] truncate">{f.name}</span>
            <span className="text-ink-3">{bytes(f.size)}</span>
            <button type="button" onClick={() => onChange(files.filter((_, j) => j !== i))} aria-label={`Remove ${f.name}`} className="ml-0.5 rounded p-0.5 text-ink-3 hover:text-danger">
              <Icon name="close" size={12} />
            </button>
          </span>
        ))}
      </div>
      <p className="mt-1.5 text-xs text-ink-3">
        Up to {max} files · PDF, images, Office documents or text · max 5 MB each.
        {tooBig.length > 0 && <span className="font-medium text-danger"> {tooBig.length} file{tooBig.length === 1 ? ' is' : 's are'} too large.</span>}
      </p>
    </div>
  )
}

/** Key–value row used in overview panels. */
export function InfoRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 text-sm">
      <dt className="shrink-0 text-ink-3">{label}</dt>
      <dd className="min-w-0 text-right text-ink">{children}</dd>
    </div>
  )
}

const ACTIVITY_ICON: Record<ActivityItem['kind'], string> = {
  update_published: 'chat',
  milestone_completed: 'check',
  document_shared: 'file',
  approval_requested: 'alert',
  approval_response: 'check',
  invoice_issued: 'invoice',
  payment_recorded: 'invoice',
  support_reply: 'mail',
  member_joined: 'users',
}

/** Chronological list of business events from /client/activity or the dashboard. */
export function ActivityList({ items, emptyText = 'Nothing has happened here yet.', showProject = true }: { items: ActivityItem[]; emptyText?: string; showProject?: boolean }) {
  if (!items.length) return <Muted>{emptyText}</Muted>
  return (
    <ol className="relative space-y-5 before:absolute before:top-2 before:bottom-2 before:left-[0.9375rem] before:w-px before:bg-line">
      {items.map((a) => (
        <li key={a.id} className="relative flex gap-3.5">
          <span className="relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full border border-line bg-paper text-accent">
            <Icon name={ACTIVITY_ICON[a.kind] ?? 'activity'} size={14} />
          </span>
          <div className="min-w-0 pt-0.5">
            <p className="text-xs text-ink-3">
              {a.detail}
              {showProject && a.project ? ` · ${a.project.project_name}` : ''}
            </p>
            <Link to={a.link} className="block truncate text-sm font-medium text-ink hover:text-accent">{a.title}</Link>
            <time dateTime={a.at} title={formatWhen(a.at)} className="text-xs text-ink-3">{relativeTime(a.at)}</time>
          </div>
        </li>
      ))}
    </ol>
  )
}

/** Desktop table / mobile cards wrapper: tables only appear from md upwards. */
export function ResponsiveTable({ head, children, cards, minWidth = 640 }: { head: ReactNode; children: ReactNode; cards: ReactNode; minWidth?: number }) {
  return (
    <>
      <div className="hidden overflow-x-auto rounded-xl border border-line bg-paper md:block">
        <table className="w-full text-left text-sm" style={{ minWidth }}>
          <thead className="border-b border-line bg-mist text-xs text-ink-2">{head}</thead>
          <tbody>{children}</tbody>
        </table>
      </div>
      <ul className="space-y-3 md:hidden">{cards}</ul>
    </>
  )
}

export function FilterChips<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label: string }) {
  return (
    <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={`min-h-9 shrink-0 rounded-full border px-3.5 text-sm transition-colors ${value === o.value ? 'border-accent bg-ice font-medium text-accent' : 'border-line bg-paper text-ink-2 hover:border-line-strong'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
