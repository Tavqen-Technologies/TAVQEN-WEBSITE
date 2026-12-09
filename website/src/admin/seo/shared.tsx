import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

import { Badge, type BadgeTone } from '../../components/ui/States'
import { can, useAuth } from '../auth'

export type Severity = 'critical' | 'warning' | 'improvement' | 'info'

export const SEVERITIES: { value: Severity; label: string; tone: BadgeTone; help: string }[] = [
  { value: 'critical', label: 'Critical', tone: 'danger', help: 'Breaks indexing or is clearly wrong. Fix first.' },
  { value: 'warning', label: 'Warning', tone: 'warning', help: 'Likely hurts visibility or usability.' },
  { value: 'improvement', label: 'Improvement', tone: 'accent', help: 'Editorial or technical polish.' },
  { value: 'info', label: 'Informational', tone: 'muted', help: 'Worth knowing; may be intentional.' },
]

export const KIND_OPTIONS = [
  { value: 'page', label: 'Pages' },
  { value: 'product', label: 'Products' },
  { value: 'project', label: 'Projects' },
  { value: 'job', label: 'Job openings' },
  { value: 'legal', label: 'Legal pages' },
  { value: 'custom', label: 'Custom paths' },
]

export function useSeoPerms() {
  const { user } = useAuth()
  return { publish: can(user, 'seo.publish'), admin: can(user, 'seo.manage_settings'), edit: can(user, 'seo.edit'), userId: user?.id }
}

export function SeverityBadge({ severity }: { severity: string }) {
  const s = SEVERITIES.find((x) => x.value === severity)
  return <Badge tone={s?.tone ?? 'neutral'}>{s?.label ?? severity}</Badge>
}

const WORKFLOW: Record<string, [BadgeTone, string]> = {
  draft: ['warning', 'Draft'],
  needs_review: ['accent', 'Needs review'],
  approved: ['ocean', 'Approved'],
  published: ['success', 'Published'],
}

export function WorkflowBadge({ status }: { status: string }) {
  if (!status) return <span className="text-xs text-ink-3">Defaults</span>
  const [tone, label] = WORKFLOW[status] ?? ['neutral', status]
  return <Badge tone={tone}>{label}</Badge>
}

export function Panel({ title, description, actions, children, className = '', id }: { title: string; description?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={`rounded-xl border border-line bg-paper ${className}`}>
      <header className="flex flex-col gap-3 border-b border-line px-6 py-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-[0.9375rem] font-semibold text-ink">{title}</h2>
          {description && <div className="mt-1 max-w-3xl text-xs leading-relaxed text-ink-2">{description}</div>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
      </header>
      <div className="p-6">{children}</div>
    </section>
  )
}

/** Character count with plain-language guidance. Never blocks the editor. */
export function CharGuide({ value, low, high, kind }: { value: string; low: number; high: number; kind: 'title' | 'description' }) {
  const n = value.trim().length
  let tone = 'text-ink-3'
  let note = kind === 'title' ? 'Aim for a clear, specific title.' : 'A sentence or two that tells searchers what they will find.'
  if (n === 0) {
    note = 'Empty — the fallback shown below is used.'
  } else if (n < low) {
    tone = 'text-warning'
    note = 'Quite short; consider adding what makes the page distinct.'
  } else if (n > high) {
    tone = 'text-warning'
    note = 'Long; search engines may shorten it, so lead with the key words.'
  } else {
    tone = 'text-success'
    note = 'Comfortable length.'
  }
  return (
    <p className={`mt-1.5 flex flex-wrap justify-between gap-2 text-xs ${tone}`}>
      <span>{note}</span>
      <span className="tabular-nums">
        {n} characters · guide {low}–{high}
      </span>
    </p>
  )
}

function host(url: string) {
  try {
    return new URL(url).host
  } catch {
    return url
  }
}

function breadcrumbUrl(url: string) {
  try {
    const u = new URL(url)
    const parts = u.pathname.split('/').filter(Boolean)
    return [u.host, ...parts].join(' › ')
  } catch {
    return url
  }
}

/** Approximate Google result. Real results vary by device, query and Google's own rewriting. */
export function SearchPreview({ siteName, url, title, description, noindex }: { siteName: string; url: string; title: string; description: string; noindex?: boolean }) {
  return (
    <div>
      <div className="max-w-[600px] rounded-lg border border-line bg-white p-4 font-[Arial,sans-serif]">
        <div className="flex items-center gap-2.5">
          <span className="flex size-7 items-center justify-center overflow-hidden rounded-full border border-line bg-mist">
            <img src="/favicon.svg" alt="" className="size-[18px]" />
          </span>
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-[14px] text-[#202124]">{siteName}</span>
            <span className="block truncate text-[12px] text-[#4d5156]">{breadcrumbUrl(url)}</span>
          </span>
        </div>
        <p className="mt-1.5 line-clamp-2 text-[20px] leading-[1.3] text-[#1a0dab]">{title || 'Untitled'}</p>
        <p className="mt-1 line-clamp-2 text-[14px] leading-[1.58] text-[#4d5156]">{description || 'No description — search engines will choose text from the page.'}</p>
      </div>
      <p className="mt-2 text-[0.6875rem] text-ink-3">
        Approximate preview. Google may shorten or rewrite titles and snippets.
        {noindex && <strong className="ml-1 font-semibold text-danger">This page is set to noindex and will not appear in results.</strong>}
      </p>
    </div>
  )
}

/** Approximate link card used by LinkedIn, X, Slack, WhatsApp and others. */
export function SocialPreview({ image, title, description, url, large = true, label }: { image: string; title: string; description: string; url: string; large?: boolean; label: string }) {
  return (
    <figure className="max-w-[440px]">
      <figcaption className="mb-2 text-xs font-medium text-ink-2">{label}</figcaption>
      <div className={`overflow-hidden rounded-lg border border-line bg-white ${large ? '' : 'flex'}`}>
        <div className={`bg-mist ${large ? 'aspect-[1.91/1] w-full' : 'size-[110px] shrink-0'}`}>
          {image ? <img src={image} alt="" className="h-full w-full object-cover" /> : null}
        </div>
        <div className="min-w-0 border-t border-line px-3.5 py-3">
          <p className="truncate text-[11px] tracking-wide text-ink-3 uppercase">{host(url)}</p>
          <p className="mt-0.5 line-clamp-2 text-[14px] font-semibold text-ink">{title}</p>
          <p className="mt-0.5 line-clamp-2 text-[12.5px] text-ink-2">{description}</p>
        </div>
      </div>
    </figure>
  )
}

export function Help({ children }: { children: ReactNode }) {
  return <p className="mt-1.5 text-xs leading-relaxed text-ink-3">{children}</p>
}

export function SeoEmpty({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-line-strong bg-canvas px-6 py-12 text-center">
      <p className="font-medium text-ink">{title}</p>
      {body && <p className="mx-auto mt-1.5 max-w-xl text-sm text-ink-2">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function editPath(path: string) {
  return `/admin/seo/pages/edit?path=${encodeURIComponent(path)}`
}

export function PageLink({ path, label }: { path: string; label?: string }) {
  return (
    <Link to={editPath(path)} className="font-medium text-ink hover:text-accent">
      {label || path}
    </Link>
  )
}

export function formatBytes(n: number) {
  if (!n) return '—'
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`
  return `${(n / 1024 / 1024).toFixed(1)} MB`
}

export const selectCls =
  'h-9 rounded-lg border border-line bg-paper px-3 text-[0.8125rem] text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20'
