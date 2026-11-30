import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'

import { Button } from '../../components/ui/Button'
import { ErrorState, Spinner } from '../../components/ui/States'
import { API_BASE, api } from '../../lib/api'
import { PageHeader, errorMessage, formatDate } from '../ui'
import { Meter, Metric, SourceTag } from './insights'
import { Panel, SeverityBadge, editPath, selectCls } from './shared'

interface Report {
  period: { start: string; end: string }
  generated_at: string
  health_now: { score: number | null; clean_pages: number; indexable_pages: number; formula: string }
  severity_now: Record<string, number>
  audit_runs: { count: number; first: { finished_at: string; counts: Record<string, number> } | null; last: { finished_at: string; counts: Record<string, number> } | null }
  issues_detected: number
  issues_detected_by_severity: Record<string, number>
  issues_resolved: number
  issues_resolved_list: { code: string; title: string; path: string; resolved_at: string; verified: boolean }[]
  issues_outstanding: number
  pages_published: number
  seo_changes: number
  recent_changes: { at: string; actor: string; action: string; object: string }[]
  tasks_completed: number
  image_seo: { done: number; total: number; percent: number | null }
  internal_links: { pages: number; orphans: number; few_inbound: number; many_outbound: number; broken_links: number }
  search_console: { kind: string; start_date: string; end_date: string; rows: number; clicks: number; impressions: number; imported_at: string }[]
  notes: string[]
}

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const daysAgo = (n: number) => iso(new Date(Date.now() - n * 86400000))
const PRESETS = [{ label: 'Last 7 days', days: 6 }, { label: 'Last 30 days', days: 29 }, { label: 'Last 90 days', days: 89 }]
const SEV = ['critical', 'warning', 'improvement', 'info']

export function SeoReportsPage() {
  const [range, setRange] = useState(() => ({ start: daysAgo(29), end: iso(new Date()) }))
  const q = useQuery({ queryKey: ['admin', 'seo', 'report', range], queryFn: () => api.get<Report>('/admin/seo/reports/', range) })
  const r = q.data
  const delta = r?.audit_runs.first && r.audit_runs.last
    ? SEV.map((s) => ({ s, from: r.audit_runs.first!.counts[s] ?? 0, to: r.audit_runs.last!.counts[s] ?? 0 }))
    : null

  return (
    <>
      <PageHeader
        title="SEO reports"
        description="What changed in a chosen period, from saved audits, tracked issues, the activity log and imported Search Console data. Every section names its source."
        actions={
          <>
            <a href={`${API_BASE}/admin/seo/reports/export/?start=${range.start}&end=${range.end}`} className="inline-flex h-9 items-center rounded-full border border-line bg-paper px-3.5 text-[0.8125rem] font-medium hover:border-ink/30 print:hidden">Download CSV</a>
            <Button size="sm" variant="secondary" className="print:hidden" onClick={() => window.print()}>Print / save as PDF</Button>
          </>
        }
      />
      <div className="mb-6 flex flex-wrap items-end gap-2.5 print:hidden">
        <label className="text-xs text-ink-2">From<input type="date" value={range.start} max={range.end} onChange={(e) => setRange({ ...range, start: e.target.value })} className={`${selectCls} mt-1 block`} /></label>
        <label className="text-xs text-ink-2">To<input type="date" value={range.end} min={range.start} onChange={(e) => setRange({ ...range, end: e.target.value })} className={`${selectCls} mt-1 block`} /></label>
        {PRESETS.map((p) => (
          <button key={p.label} type="button" onClick={() => setRange({ start: daysAgo(p.days), end: iso(new Date()) })} className="h-9 rounded-full border border-line bg-paper px-3 text-[0.8125rem] hover:border-accent">{p.label}</button>
        ))}
      </div>

      {q.isLoading ? <Spinner label="Building the report" /> : q.isError || !r ? <ErrorState body={errorMessage(q.error)} onRetry={() => q.refetch()} /> : (
        <div className="space-y-6">
          <p className="text-xs text-ink-3">
            Period <strong className="text-ink-2">{formatDate(r.period.start)} – {formatDate(r.period.end)}</strong> · generated {formatDate(r.generated_at, true)}
          </p>

          <div className="grid gap-5 lg:grid-cols-3 [&>*]:min-w-0">
            <Panel title="Audit activity in the period" className="lg:col-span-2" actions={<SourceTag source="saved" />}>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Metric label="Saved audits" value={r.audit_runs.count} />
                <Metric label="Issues first detected" value={r.issues_detected} />
                <Metric label="Issues resolved" value={r.issues_resolved} tone={r.issues_resolved ? 'good' : 'default'} />
                <Metric label="Outstanding now" value={r.issues_outstanding} to="/admin/seo/audit" />
              </div>
              {delta ? (
                <div className="mt-5">
                  <p className="text-xs text-ink-2">Findings in the first and last saved audit of the period ({formatDate(r.audit_runs.first!.finished_at)} → {formatDate(r.audit_runs.last!.finished_at)})</p>
                  <ul className="mt-2 grid gap-2 sm:grid-cols-4">
                    {delta.map((x) => (
                      <li key={x.s} className="flex items-center justify-between gap-2 rounded-lg border border-line px-3 py-2 text-sm">
                        <SeverityBadge severity={x.s} />
                        <span className="tabular-nums">{x.from} → <strong>{x.to}</strong></span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : <p className="mt-4 text-sm text-ink-3">No audit was saved in this period, so there is nothing to compare.</p>}
            </Panel>
            <Panel title="Site condition now" actions={<SourceTag source="engine" />}>
              <p className="font-display text-4xl font-bold tabular-nums">{r.health_now.score ?? '—'}{r.health_now.score !== null && <span className="text-xl text-ink-3">/100</span>}</p>
              <p className="mt-1 text-xs text-ink-2">{r.health_now.clean_pages} of {r.health_now.indexable_pages} indexable pages without critical or warning findings.</p>
              <div className="mt-4 space-y-3">
                <Meter label="Image SEO" done={r.image_seo.done} total={r.image_seo.total} />
              </div>
              <ul className="mt-4 space-y-1 text-xs text-ink-2">
                <li>{r.internal_links.orphans} page(s) without incoming links · {r.internal_links.broken_links} broken internal link(s) — <Link to="/admin/seo/links" className="text-accent hover:underline">internal linking</Link></li>
              </ul>
            </Panel>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <Panel title="Team work in the period" actions={<SourceTag source="saved" />} className="min-w-0">
              <div className="grid grid-cols-3 gap-3">
                <Metric label="Pages published" value={r.pages_published} hint="SEO changes made live" />
                <Metric label="SEO changes" value={r.seo_changes} hint="Saved edits & reviews" />
                <Metric label="Tasks completed" value={r.tasks_completed} to="/admin/seo/tasks?status=completed" />
              </div>
              {r.recent_changes.length > 0 && (
                <ul className="mt-4 divide-y divide-line text-sm">
                  {r.recent_changes.slice(0, 10).map((c, i) => (
                    <li key={i} className="flex flex-wrap justify-between gap-2 py-2">
                      <span className="min-w-0 truncate">{c.object} <span className="text-xs text-ink-3">· {c.action} by {c.actor || 'system'}</span></span>
                      <span className="text-xs text-ink-3">{formatDate(c.at, true)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
            <Panel title="Issues resolved in the period" actions={<SourceTag source="saved" />} className="min-w-0">
              {r.issues_resolved_list.length === 0 ? <p className="text-sm text-ink-3">No tracked issue was resolved in this period.</p> : (
                <ul className="divide-y divide-line text-sm">
                  {r.issues_resolved_list.map((i, n) => (
                    <li key={n} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <span className="min-w-0"><span className="font-medium">{i.title}</span> <Link to={editPath(i.path)} className="font-mono text-xs text-ink-3 hover:text-accent">{i.path}</Link></span>
                      <span className="text-xs text-ink-3">{formatDate(i.resolved_at)}{i.verified ? ' · verified by audit' : ''}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>

          <Panel title="Search performance" description="Imported Search Console reports that overlap the period. These are Google’s figures, separate from the SEO engine." actions={<SourceTag source="gsc" />} className="min-w-0">
            {r.search_console.length === 0 ? <p className="text-sm text-ink-3">No Search Console report overlaps this period. <Link to="/admin/seo/performance" className="text-accent hover:underline">Import one</Link>.</p> : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-left text-sm">
                  <thead className="border-b border-line text-xs text-ink-2"><tr><th className="py-2 pr-3 font-medium">Report</th><th className="py-2 pr-3 font-medium">Covers</th><th className="py-2 pr-3 text-right font-medium">Clicks</th><th className="py-2 pr-3 text-right font-medium">Impressions</th><th className="py-2 font-medium">Imported</th></tr></thead>
                  <tbody>
                    {r.search_console.map((g, i) => (
                      <tr key={i} className="border-b border-line/70">
                        <td className="py-2 pr-3 capitalize">{g.kind}</td>
                        <td className="py-2 pr-3">{formatDate(g.start_date)} – {formatDate(g.end_date)}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{g.clicks}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{g.impressions}</td>
                        <td className="py-2 text-xs text-ink-3">{formatDate(g.imported_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          <ul className="list-disc space-y-1 pl-4 text-xs text-ink-3">{r.notes.map((n) => <li key={n}>{n}</li>)}</ul>
        </div>
      )}
    </>
  )
}
