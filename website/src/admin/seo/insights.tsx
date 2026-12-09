import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

/** Small presentational pieces for the SEO dashboards. Values always come from the API. */

export type Source = 'engine' | 'saved' | 'gsc'

const SOURCE_TEXT: Record<Source, { label: string; title: string }> = {
  engine: { label: 'SEO engine · live', title: 'Calculated now from published CMS content and settings.' },
  saved: { label: 'Saved records', title: 'From saved audits, tracked issues, SEO records and the activity log.' },
  gsc: { label: 'Search Console import', title: 'From Google Search Console CSV exports imported by the team.' },
}

export function SourceTag({ source }: { source: Source }) {
  const s = SOURCE_TEXT[source]
  return (
    <span title={s.title} className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[0.6875rem] font-medium ${source === 'gsc' ? 'border-cyan/40 bg-cyan-soft text-ocean' : 'border-line bg-mist text-ink-2'}`}>
      {s.label}
    </span>
  )
}

export function Meter({ done, total, label }: { done: number; total: number; label: string }) {
  const pct = total ? Math.round((100 * done) / total) : 0
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-xs">
        <span className="text-ink-2">{label}</span>
        <span className="tabular-nums text-ink">{total ? `${done} of ${total} · ${pct}%` : 'No data yet'}</span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-ice" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={total || 1} aria-valuenow={done}>
        <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

export function Metric({ label, value, hint, to, tone = 'default' }: { label: string; value: ReactNode; hint?: ReactNode; to?: string; tone?: 'default' | 'bad' | 'good' }) {
  const color = tone === 'bad' ? 'text-warning' : tone === 'good' ? 'text-success' : 'text-ink'
  const body = (
    <>
      <p className="text-xs text-ink-2">{label}</p>
      <p className={`mt-1 font-display text-2xl font-semibold tabular-nums ${color}`}>{value}</p>
      {hint && <p className="mt-0.5 text-[0.6875rem] leading-snug text-ink-3">{hint}</p>}
    </>
  )
  return to ? (
    <Link to={to} className="block rounded-lg border border-line p-3.5 transition-colors hover:border-accent">{body}</Link>
  ) : (
    <div className="rounded-lg border border-line p-3.5">{body}</div>
  )
}

const SEV_COLORS: Record<string, string> = { critical: 'var(--color-danger)', warning: '#c98a00', improvement: 'var(--color-ocean)', info: 'var(--color-silver-deep)' }

/** Stacked bars of saved audit runs (real counts per severity). */
export function AuditTrend({ runs }: { runs: { id: number; finished_at: string; critical: number; warning: number; improvement: number; info: number }[] }) {
  if (runs.length === 0) return <p className="text-sm text-ink-3">Save an audit to start tracking findings over time.</p>
  const keys = ['critical', 'warning', 'improvement', 'info'] as const
  const max = Math.max(1, ...runs.map((r) => keys.reduce((n, k) => n + r[k], 0)))
  return (
    <div>
      <div className="flex h-36 items-end gap-1.5" role="img" aria-label={`Findings in the last ${runs.length} saved audits`}>
        {runs.map((r) => {
          const total = keys.reduce((n, k) => n + r[k], 0)
          return (
            <div key={r.id} className="flex h-full max-w-12 min-w-0 flex-1 flex-col justify-end" title={`${new Date(r.finished_at).toLocaleString()}: ${keys.map((k) => `${r[k]} ${k}`).join(', ')}`}>
              <span className="mb-1 text-center text-[0.625rem] tabular-nums text-ink-3">{total}</span>
              <div className="flex flex-col-reverse overflow-hidden rounded-t" style={{ height: `${(100 * total) / max}%` }}>
                {keys.map((k) => (r[k] ? <div key={k} style={{ flexGrow: r[k], background: SEV_COLORS[k] }} /> : null))}
              </div>
            </div>
          )
        })}
      </div>
      <div className="mt-2 flex justify-between text-[0.625rem] text-ink-3">
        <span>{new Date(runs[0].finished_at).toLocaleDateString()}</span>
        <span>{new Date(runs[runs.length - 1].finished_at).toLocaleDateString()}</span>
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[0.6875rem] text-ink-2">
        {keys.map((k) => (
          <li key={k} className="flex items-center gap-1.5"><span className="size-2 rounded-sm" style={{ background: SEV_COLORS[k] }} aria-hidden="true" />{k}</li>
        ))}
      </ul>
    </div>
  )
}

export function Delta({ value, inverse = false }: { value: number | null; inverse?: boolean }) {
  if (value === null || value === 0) return <span className="text-ink-3">–</span>
  const good = inverse ? value < 0 : value > 0
  return <span className={`tabular-nums ${good ? 'text-success' : 'text-danger'}`}>{value > 0 ? '+' : ''}{Number.isInteger(value) ? value : value.toFixed(1)}</span>
}
