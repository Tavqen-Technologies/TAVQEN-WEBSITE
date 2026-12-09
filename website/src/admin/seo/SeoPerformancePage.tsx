import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'

import { Button } from '../../components/ui/Button'
import { ErrorState, Spinner } from '../../components/ui/States'
import { useToast } from '../../components/ui/Toast'
import { api } from '../../lib/api'
import { inputCls } from '../fields'
import { PageHeader, errorMessage, formatDate } from '../ui'
import { Delta, SourceTag } from './insights'
import { Panel, editPath, useSeoPerms } from './shared'

interface Row { key: string; clicks: number; impressions: number; ctr: number; position: number; path?: string; label?: string }
interface Perf {
  providers: { key: string; name: string; connected: boolean; status: string; summary: string; setup: string[] }[]
  imports: { id: number; kind: string; start_date: string; end_date: string; row_count: number; source_filename: string; imported_by: string; created_at: string }[]
  has_data: boolean
  trend?: { start_date: string; end_date: string; series: { date: string; clicks: number; impressions: number }[]; totals: { clicks: number; impressions: number; ctr: number | null; position: number | null } }
  queries?: { start_date: string; end_date: string; rows: Row[] }
  pages?: { start_date: string; end_date: string; rows: Row[] }
  compare?: Partial<Record<'pages' | 'queries', Compare>>
  source?: { label: string; last_import: string | null }
}

interface Change {
  key: string
  path?: string
  label?: string
  clicks: number
  clicks_prev: number
  impressions: number
  impressions_prev: number
  impressions_delta: number
  clicks_delta: number
  position: number | null
  position_prev: number | null
  new: boolean
  gone: boolean
}
interface Compare {
  periods: { current: { start_date: string; end_date: string }; previous?: { start_date: string; end_date: string } }
  gaining?: Change[]
  losing?: Change[]
  totals?: { current: { clicks: number; impressions: number }; previous: { clicks: number; impressions: number } }
  ctr_opportunities?: { rule: string; rows: Row[] }
  note?: string
}

function keyCell(r: { key: string; path?: string; label?: string }) {
  return r.path ? <Link to={editPath(r.path)} className="hover:text-accent">{r.label || r.path}</Link> : <span>{r.key}</span>
}

function ChangeTable({ rows, empty }: { rows: Change[]; empty: string }) {
  if (!rows.length) return <p className="text-sm text-ink-3">{empty}</p>
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[440px] text-left text-sm">
        <thead className="text-xs text-ink-2">
          <tr className="border-b border-line">
            <th className="py-2 pr-3 font-medium">Item</th>
            <th className="py-2 pr-3 text-right font-medium">Impressions</th>
            <th className="py-2 pr-3 text-right font-medium">Change</th>
            <th className="py-2 pr-3 text-right font-medium">Clicks</th>
            <th className="py-2 text-right font-medium">Position</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-b border-line/70">
              <td className="max-w-[14rem] truncate py-2 pr-3">
                {keyCell(r)}
                {r.new && <span className="ml-1.5 rounded bg-cyan-soft px-1 text-[0.625rem] text-ocean">new</span>}
                {r.gone && <span className="ml-1.5 rounded bg-mist px-1 text-[0.625rem] text-ink-3">not in latest</span>}
              </td>
              <td className="py-2 pr-3 text-right tabular-nums">{r.impressions_prev} → {r.impressions}</td>
              <td className="py-2 pr-3 text-right"><Delta value={r.impressions_delta} /></td>
              <td className="py-2 pr-3 text-right tabular-nums">{r.clicks_prev} → {r.clicks} <Delta value={r.clicks_delta} /></td>
              <td className="py-2 text-right tabular-nums">{r.position_prev?.toFixed(1) ?? '–'} → {r.position?.toFixed(1) ?? '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function ComparePanel({ kind, c }: { kind: 'pages' | 'queries'; c: Compare }) {
  const range = (x?: { start_date: string; end_date: string }) => (x ? `${formatDate(x.start_date)} – ${formatDate(x.end_date)}` : '')
  return (
    <Panel
      title={kind === 'pages' ? 'Pages: change between periods' : 'Queries: change between periods'}
      className="min-w-0"
      description={c.periods.previous ? `${range(c.periods.previous)} compared with ${range(c.periods.current)}.` : c.note}
      actions={<SourceTag source="gsc" />}
    >
      {c.periods.previous ? (
        <>
          {c.totals && (
            <p className="mb-3 text-xs text-ink-2">
              Rows in the files: impressions {c.totals.previous.impressions} → {c.totals.current.impressions} (<Delta value={c.totals.current.impressions - c.totals.previous.impressions} />),
              clicks {c.totals.previous.clicks} → {c.totals.current.clicks} (<Delta value={c.totals.current.clicks - c.totals.previous.clicks} />).
            </p>
          )}
          <h3 className="mt-2 mb-1 text-xs font-semibold tracking-wide text-ink-2 uppercase">Gaining visibility</h3>
          <ChangeTable rows={c.gaining ?? []} empty="Nothing gained impressions." />
          <h3 className="mt-5 mb-1 text-xs font-semibold tracking-wide text-ink-2 uppercase">Losing visibility</h3>
          <ChangeTable rows={c.losing ?? []} empty="Nothing lost impressions." />
          {c.note && <p className="mt-3 text-[0.6875rem] text-ink-3">{c.note}</p>}
        </>
      ) : (
        <p className="text-sm text-ink-3">{c.note}</p>
      )}
    </Panel>
  )
}

function Trend({ series }: { series: { date: string; clicks: number; impressions: number }[] }) {
  if (series.length < 2) return <p className="text-sm text-ink-2">Not enough days to draw a trend.</p>
  const w = 640
  const h = 160
  const maxI = Math.max(...series.map((s) => s.impressions), 1)
  const maxC = Math.max(...series.map((s) => s.clicks), 1)
  const x = (i: number) => (i / (series.length - 1)) * w
  const line = (key: 'clicks' | 'impressions', max: number) => series.map((s, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${(h - (s[key] / max) * (h - 8) - 4).toFixed(1)}`).join(' ')
  return (
    <figure>
      <svg viewBox={`0 0 ${w} ${h}`} className="h-40 w-full" role="img" aria-label={`Clicks and impressions from ${series[0].date} to ${series[series.length - 1].date}`}>
        <path d={line('impressions', maxI)} fill="none" stroke="var(--color-cyan)" strokeWidth="2" />
        <path d={line('clicks', maxC)} fill="none" stroke="var(--color-ocean)" strokeWidth="2" />
      </svg>
      <figcaption className="mt-2 flex flex-wrap gap-4 text-xs text-ink-2">
        <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 bg-ocean" /> Clicks (own scale, max {maxC})</span>
        <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 bg-cyan" /> Impressions (own scale, max {maxI})</span>
        <span>{series[0].date} – {series[series.length - 1].date}</span>
      </figcaption>
    </figure>
  )
}

function Table({ rows, kind }: { rows: Row[]; kind: 'queries' | 'pages' }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[480px] text-left text-sm">
        <thead className="text-xs text-ink-2">
          <tr className="border-b border-line">
            <th className="py-2 pr-3 font-medium">{kind === 'queries' ? 'Query' : 'Page'}</th>
            <th className="py-2 pr-3 text-right font-medium">Clicks</th>
            <th className="py-2 pr-3 text-right font-medium">Impressions</th>
            <th className="py-2 pr-3 text-right font-medium">CTR</th>
            <th className="py-2 text-right font-medium">Avg. position</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-b border-line/70">
              <td className="max-w-[14rem] truncate py-2 pr-3">{keyCell(r)}</td>
              <td className="py-2 pr-3 text-right tabular-nums">{r.clicks}</td>
              <td className="py-2 pr-3 text-right tabular-nums">{r.impressions}</td>
              <td className="py-2 pr-3 text-right tabular-nums">{r.ctr.toFixed(1)}%</td>
              <td className="py-2 text-right tabular-nums">{r.position.toFixed(1)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function SeoPerformancePage() {
  const perms = useSeoPerms()
  const qc = useQueryClient()
  const toast = useToast()
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const q = useQuery({ queryKey: ['admin', 'seo', 'performance', start, end], queryFn: () => api.get<Perf>('/admin/seo/performance/', { start, end }) })
  const [file, setFile] = useState<File | null>(null)
  const [kind, setKind] = useState('queries')
  const [range, setRange] = useState({ start: '', end: '' })

  const upload = useMutation({
    mutationFn: () => {
      const fd = new FormData()
      fd.append('file', file!)
      fd.append('kind', kind)
      fd.append('start_date', range.start)
      fd.append('end_date', range.end)
      return api.post<{ rows: number }>('/admin/seo/performance/import/', fd)
    },
    onSuccess: (d) => {
      toast.success('Report imported', `${d.rows} rows of real Search Console data.`)
      setFile(null)
      qc.invalidateQueries({ queryKey: ['admin', 'seo', 'performance'] })
    },
    onError: (e) => toast.error('Import failed', errorMessage(e)),
  })
  const remove = useMutation({
    mutationFn: (id: number) => api.delete(`/admin/seo/performance/imports/${id}/`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'seo', 'performance'] }),
    onError: (e) => toast.error('Could not delete', errorMessage(e)),
  })

  if (q.isLoading) return <Spinner />
  if (q.isError || !q.data) return <ErrorState body={errorMessage(q.error)} onRetry={() => q.refetch()} />
  const d = q.data
  const gsc = d.providers[0]

  return (
    <>
      <PageHeader title="Search performance" description="Clicks, impressions, CTR and positions from Google Search Console. Only real, imported data is shown — nothing is sampled, estimated or invented." />
      {d.source && (
        <p className="-mt-4 mb-6 flex flex-wrap items-center gap-2 text-xs text-ink-3">
          <SourceTag source="gsc" /> {d.source.label}{d.source.last_import ? ` · last import ${formatDate(d.source.last_import, true)}` : ' · nothing imported yet'}.
          These figures are separate from the SEO engine’s own audit.
        </p>
      )}

      <Panel title={gsc.name} description={gsc.summary} actions={<span className="rounded-full bg-mist px-2.5 py-1 text-xs text-ink-2">{gsc.connected ? 'Connected' : 'Not connected'}</span>}>
        <ol className="list-decimal space-y-1.5 pl-5 text-sm text-ink-2">
          {gsc.setup.map((s) => <li key={s}>{s}</li>)}
        </ol>
        <p className="mt-3 text-xs text-ink-3">Editing SEO metadata never requires Search Console. This section is optional.</p>
      </Panel>

      {perms.publish && (
        <Panel title="Import a Search Console export" className="mt-6" description="Upload one CSV from the export ZIP (Queries.csv, Pages.csv or Dates.csv) with the date range you selected in Search Console.">
          <div className="grid items-end gap-4 md:grid-cols-5">
            <div>
              <label htmlFor="pf-kind" className="mb-1.5 block text-[0.8125rem] font-medium">Report</label>
              <select id="pf-kind" value={kind} onChange={(e) => setKind(e.target.value)} className={inputCls}>
                <option value="queries">Queries.csv</option>
                <option value="pages">Pages.csv</option>
                <option value="dates">Dates.csv</option>
              </select>
            </div>
            <div>
              <label htmlFor="pf-start" className="mb-1.5 block text-[0.8125rem] font-medium">From</label>
              <input id="pf-start" type="date" value={range.start} onChange={(e) => setRange({ ...range, start: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label htmlFor="pf-end" className="mb-1.5 block text-[0.8125rem] font-medium">To</label>
              <input id="pf-end" type="date" value={range.end} onChange={(e) => setRange({ ...range, end: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label htmlFor="pf-file" className="mb-1.5 block text-[0.8125rem] font-medium">CSV file</label>
              <input id="pf-file" type="file" accept=".csv,text/csv" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="block w-full text-xs" />
            </div>
            <Button size="sm" disabled={!file || !range.start || !range.end} loading={upload.isPending} onClick={() => upload.mutate()}>
              Import
            </Button>
          </div>
        </Panel>
      )}

      {!d.has_data ? (
        <p className="mt-6 rounded-xl border border-dashed border-line-strong bg-canvas px-6 py-10 text-center text-sm text-ink-2">
          No search performance data yet. Import a Search Console export to see clicks, impressions and positions here.
        </p>
      ) : (
        <>
          {d.trend && (
            <Panel
              title="Trend"
              className="mt-6 min-w-0"
              description={`Imported report ${formatDate(d.trend.start_date)} – ${formatDate(d.trend.end_date)}.`}
              actions={
                <span className="flex flex-wrap items-center gap-2 text-xs">
                  <input type="date" value={start} onChange={(e) => setStart(e.target.value)} className="rounded border border-line px-2 py-1" aria-label="Filter from" />
                  <input type="date" value={end} onChange={(e) => setEnd(e.target.value)} className="rounded border border-line px-2 py-1" aria-label="Filter to" />
                </span>
              }
            >
              <dl className="mb-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div><dt className="text-xs text-ink-3">Clicks</dt><dd className="font-display text-2xl font-semibold tabular-nums">{d.trend.totals.clicks}</dd></div>
                <div><dt className="text-xs text-ink-3">Impressions</dt><dd className="font-display text-2xl font-semibold tabular-nums">{d.trend.totals.impressions}</dd></div>
                <div><dt className="text-xs text-ink-3">CTR</dt><dd className="font-display text-2xl font-semibold tabular-nums">{d.trend.totals.ctr ?? '—'}{d.trend.totals.ctr !== null && '%'}</dd></div>
                <div><dt className="text-xs text-ink-3">Avg. position (impression-weighted)</dt><dd className="font-display text-2xl font-semibold tabular-nums">{d.trend.totals.position ?? '—'}</dd></div>
              </dl>
              <Trend series={d.trend.series} />
            </Panel>
          )}
          <div className="mt-6 grid gap-6 xl:grid-cols-2">
            {d.queries && (
              <Panel title="Top queries" className="min-w-0" description={`${formatDate(d.queries.start_date)} – ${formatDate(d.queries.end_date)}`} actions={<SourceTag source="gsc" />}>
                <Table rows={d.queries.rows} kind="queries" />
              </Panel>
            )}
            {d.pages && (
              <Panel title="Top pages" className="min-w-0" description={`${formatDate(d.pages.start_date)} – ${formatDate(d.pages.end_date)}`} actions={<SourceTag source="gsc" />}>
                <Table rows={d.pages.rows} kind="pages" />
              </Panel>
            )}
          </div>
          {d.compare && (d.compare.pages || d.compare.queries) && (
            <div className="mt-6 grid gap-6 xl:grid-cols-2">
              {d.compare.pages && <ComparePanel kind="pages" c={d.compare.pages} />}
              {d.compare.queries && <ComparePanel kind="queries" c={d.compare.queries} />}
            </div>
          )}
          {d.compare && (['pages', 'queries'] as const).some((k) => d.compare?.[k]?.ctr_opportunities?.rows.length) && (
            <div className="mt-6 grid gap-6 xl:grid-cols-2">
              {(['pages', 'queries'] as const).map((k) => {
                const o = d.compare?.[k]?.ctr_opportunities
                if (!o) return null
                return (
                  <Panel key={k} className="min-w-0" title={`CTR opportunities · ${k}`} description={`Seen often in search but rarely clicked. Rule: ${o.rule}`} actions={<SourceTag source="gsc" />}>
                    {o.rows.length ? <Table rows={o.rows} kind={k} /> : <p className="text-sm text-ink-3">Nothing matches the rule in the latest report.</p>}
                    <p className="mt-3 text-[0.6875rem] text-ink-3">A better title and description can lift clicks for these; review them in Page optimization. This is a pointer for review, not a prediction.</p>
                  </Panel>
                )
              })}
            </div>
          )}
        </>
      )}

      {d.imports.length > 0 && (
        <Panel title="Imported reports" className="mt-6">
          <ul className="divide-y divide-line text-sm">
            {d.imports.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  <span className="font-medium capitalize">{i.kind}</span> · {formatDate(i.start_date)} – {formatDate(i.end_date)} · {i.row_count} rows
                  <span className="ml-2 text-xs text-ink-3">{i.source_filename} · {i.imported_by} · {formatDate(i.created_at, true)}</span>
                </span>
                {perms.publish && <button type="button" className="text-xs text-danger hover:underline" onClick={() => remove.mutate(i.id)}>Delete</button>}
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  )
}
