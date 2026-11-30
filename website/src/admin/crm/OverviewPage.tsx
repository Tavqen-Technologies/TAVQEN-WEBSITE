import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'

import { ErrorState, Spinner } from '../../components/ui/States'
import { api } from '../../lib/api'
import { PageHeader, errorMessage } from '../ui'
import { BarList, Columns, SERIES } from './charts'
import { BucketBadge, filterCls, formatWhen, useCrmOptions, type Activity, type FollowUp } from './shared'
import { useCan } from '../auth'

interface Overview {
  range: { from: string | null; to: string | null }
  total: number
  by_status: { status: string; label: string; count: number }[]
  by_source: { source: string; label: string; count: number }[]
  follow_ups: { overdue: number; today: number; upcoming: number }
  trend: { unit: string; from: string; to: string; points: { period: string; count: number }[] }
  won_lost: { unit: string; won: { period: string; count: number }[]; lost: { period: string; count: number }[] }
  due_follow_ups: FollowUp[]
  recent_activity: (Activity & { lead: { id: number; lead_number: string; contact_name: string } })[]
}

const RANGES = [
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
  { value: '365', label: 'Last 12 months' },
  { value: 'all', label: 'All time' },
]

function rangeParams(range: string, who: string) {
  if (range === 'all') return { assigned_to: who }
  return { from: isoDaysAgo(Number(range)), to: new Date().toLocaleDateString('en-CA'), assigned_to: who }
}

function isoDaysAgo(days: number) {
  const d = new Date()
  d.setDate(d.getDate() - days + 1)
  return d.toLocaleDateString('en-CA') // YYYY-MM-DD
}

export function CrmOverviewPage() {
  const [range, setRange] = useState('90')
  const allowed = useCan()
  const [who, setWho] = useState('')
  const opts = useCrmOptions()
  // Dates are computed when a filter changes (in the handlers), never during render.
  const [params, setParams] = useState(() => rangeParams('90', ''))
  const change = (nextRange: string, nextWho: string) => {
    setRange(nextRange)
    setWho(nextWho)
    setParams(rangeParams(nextRange, nextWho))
  }
  const q = useQuery({
    queryKey: ['admin', 'crm', 'overview', params],
    queryFn: () => api.get<Overview>('/admin/crm/overview/', params),
    placeholderData: keepPreviousData,
  })
  return (
    <>
      <PageHeader
        title="Sales overview"
        description="Leads, follow-ups and outcomes from real CRM records. Archived leads are excluded."
        actions={allowed('leads.create') && <Link to="/admin/crm/leads?new=1" className="inline-flex h-9 items-center rounded-full bg-accent px-4 text-[0.8125rem] font-semibold text-on-accent">New lead</Link>}
      />
      <div className="mb-5 flex flex-wrap items-center gap-2.5">
        <select value={range} onChange={(e) => change(e.target.value, who)} className={filterCls} aria-label="Date range">
          {RANGES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
        <select value={who} onChange={(e) => change(range, e.target.value)} className={filterCls} aria-label="Assigned to">
          <option value="">Everyone</option>
          <option value="me">Assigned to me</option>
          <option value="none">Unassigned</option>
          {opts.data?.staff.map((s) => <option key={s.id} value={String(s.id)}>{s.name}</option>)}
        </select>
        {q.isFetching && !q.isLoading && <span className="text-xs text-ink-3">Updating…</span>}
      </div>
      {q.isLoading ? <Spinner label="Loading overview" /> : q.isError || !q.data ? <ErrorState body={errorMessage(q.error)} onRetry={() => q.refetch()} /> : <Body d={q.data} range={range} />}
    </>
  )
}

function Tile({ label, value, to, note }: { label: string; value: number; to: string; note?: string }) {
  return (
    <li>
      <Link to={to} className="block h-full rounded-xl border border-line bg-paper p-4 hover:border-accent">
        <p className="text-xs text-ink-2">{label}</p>
        <p className="mt-1.5 font-display text-2xl font-semibold tabular-nums">{value}</p>
        {note && <p className="mt-0.5 text-xs text-ink-3">{note}</p>}
      </Link>
    </li>
  )
}

function Body({ d, range }: { d: Overview; range: string }) {
  const count = (s: string) => d.by_status.find((r) => r.status === s)?.count ?? 0
  const scope = range === 'all' ? 'all time' : RANGES.find((r) => r.value === range)?.label.toLowerCase()
  return (
    <>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6" aria-label="Lead counts">
        <Tile label="Total leads" value={d.total} to="/admin/crm/leads" note={`Created ${scope}`} />
        <Tile label="New" value={count('NEW')} to="/admin/crm/leads?status=NEW" />
        <Tile label="Contacted" value={count('CONTACTED')} to="/admin/crm/leads?status=CONTACTED" />
        <Tile label="Qualified" value={count('QUALIFIED')} to="/admin/crm/leads?status=QUALIFIED" />
        <Tile label="Proposal in preparation" value={count('PROPOSAL_PREP')} to="/admin/crm/leads?status=PROPOSAL_PREP" />
        <Tile label="Proposal sent" value={count('PROPOSAL_SENT')} to="/admin/crm/leads?status=PROPOSAL_SENT" />
        <Tile label="Negotiation" value={count('NEGOTIATION')} to="/admin/crm/leads?status=NEGOTIATION" />
        <Tile label="Won" value={count('WON')} to="/admin/crm/leads?status=WON" />
        <Tile label="Lost" value={count('LOST')} to="/admin/crm/leads?status=LOST" />
        <Tile label="Overdue follow-ups" value={d.follow_ups.overdue} to="/admin/crm/follow-ups?bucket=overdue" />
        <Tile label="Due today" value={d.follow_ups.today} to="/admin/crm/follow-ups?bucket=today" />
        <Tile label="Upcoming follow-ups" value={d.follow_ups.upcoming} to="/admin/crm/follow-ups?bucket=upcoming" />
      </ul>

      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <BarList title="Leads by status" subtitle={`Created ${scope}`} rows={d.by_status.map((r) => ({ key: r.status, label: r.label, value: r.count }))} emptyText="No leads in this period." />
        <BarList title="Leads by source" subtitle="Only sources actually recorded" rows={d.by_source.map((r) => ({ key: r.source, label: r.label, value: r.count }))} emptyText="No leads in this period." />
        <Columns
          title="New leads"
          subtitle={`Per ${d.trend.unit}, ${d.trend.from} to ${d.trend.to}`}
          unit={d.trend.unit}
          periods={d.trend.points.map((p) => p.period)}
          series={[{ key: 'leads', label: 'New leads', color: SERIES.primary, values: d.trend.points.map((p) => p.count) }]}
        />
        <Columns
          title="Won vs lost"
          subtitle={`By the date the outcome was recorded, per ${d.won_lost.unit}`}
          unit={d.won_lost.unit}
          periods={d.won_lost.won.map((p) => p.period)}
          series={[
            { key: 'won', label: 'Won', color: SERIES.primary, values: d.won_lost.won.map((p) => p.count) },
            { key: 'lost', label: 'Lost', color: SERIES.secondary, values: d.won_lost.lost.map((p) => p.count) },
          ]}
        />
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <section className="rounded-xl border border-line bg-paper p-5" aria-label="Follow-ups due">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Follow-ups due (overdue and today)</h2>
            <Link to="/admin/crm/follow-ups" className="text-xs font-medium text-accent hover:underline">All follow-ups</Link>
          </div>
          {d.due_follow_ups.length === 0 ? <p className="py-4 text-sm text-ink-2">Nothing due. Nice work.</p> : (
            <ul className="divide-y divide-line text-sm">
              {d.due_follow_ups.map((f) => (
                <li key={f.id} className="flex items-start justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <Link to={`/admin/crm/leads/${f.lead.id}`} className="font-medium hover:text-accent">{f.lead.contact_name}</Link>
                    <span className="text-xs text-ink-3"> · {f.lead.lead_number}</span>
                    <p className="line-clamp-1 text-xs text-ink-2">{f.description}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <BucketBadge bucket={f.bucket} />
                    <p className="mt-1 text-xs text-ink-3">{formatWhen(f.due_at)}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="rounded-xl border border-line bg-paper p-5" aria-label="Recent activity">
          <h2 className="mb-3 text-sm font-semibold">Recent activity</h2>
          {d.recent_activity.length === 0 ? <p className="py-4 text-sm text-ink-2">No activity yet.</p> : (
            <ul className="divide-y divide-line text-sm">
              {d.recent_activity.map((a) => (
                <li key={a.id} className="py-2.5">
                  <p className="line-clamp-1"><span className="text-xs font-medium text-ink-3">{a.kind_label}</span> {a.summary}</p>
                  <p className="text-xs text-ink-3">
                    <Link to={`/admin/crm/leads/${a.lead.id}`} className="hover:text-accent">{a.lead.lead_number} · {a.lead.contact_name}</Link> · {formatWhen(a.created_at)}
                    {a.created_by ? ` · ${a.created_by.name}` : ''}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  )
}
