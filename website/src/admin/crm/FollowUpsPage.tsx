import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'

import { Pagination } from '../../components/ui/Navigation'
import { ErrorState } from '../../components/ui/States'
import { api } from '../../lib/api'
import type { Paginated } from '../../lib/types'
import { PageHeader, TableSkeleton, errorMessage } from '../ui'
import { FollowUpCloseModal, FollowUpModal } from './FollowUpModal'
import { BucketBadge, EmptyRow, Table, Toolbar, filterCls, formatWhen, useCrmOptions, type FollowUp } from './shared'

const PAGE_SIZE = 25
const BUCKETS = [
  { value: 'pending', label: 'All pending' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'today', label: 'Due today' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'done', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
]

export function FollowUpsPage() {
  const [params, setParams] = useSearchParams()
  const opts = useCrmOptions()
  const bucket = params.get('bucket') || 'pending'
  const who = params.get('assigned_to') ?? ''
  const page = Number(params.get('page') ?? 1)
  const [editing, setEditing] = useState<FollowUp | null>(null)
  const [closing, setClosing] = useState<{ fu: FollowUp; action: 'complete' | 'cancel' } | null>(null)
  const set = (k: string, v: string) => {
    const next = new URLSearchParams(params)
    if (v) next.set(k, v)
    else next.delete(k)
    if (k !== 'page') next.delete('page')
    setParams(next, { replace: true })
  }
  const query = {
    ...(bucket === 'done' ? { status: 'COMPLETED', ordering: '-due_at' } : bucket === 'cancelled' ? { status: 'CANCELLED', ordering: '-due_at' } : { bucket }),
    assigned_to: who, page, page_size: PAGE_SIZE,
  }
  const q = useQuery({
    queryKey: ['admin', 'crm', 'follow-ups', query],
    queryFn: () => api.get<Paginated<FollowUp>>('/admin/crm/follow-ups/', query),
    placeholderData: keepPreviousData,
  })
  const rows = q.data?.results ?? []
  return (
    <>
      <PageHeader title="Follow-ups" description="Scheduled next steps across all active leads. “Today” and “overdue” follow the business time zone. Schedule new follow-ups from a lead." />
      <Toolbar>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Show">
          {BUCKETS.map((b) => (
            <button key={b.value} type="button" onClick={() => set('bucket', b.value)} aria-pressed={bucket === b.value}
              className={`h-9 rounded-full border px-3.5 text-[0.8125rem] font-medium ${bucket === b.value ? 'border-accent bg-accent-soft text-accent' : 'border-line bg-paper text-ink-2 hover:text-ink'}`}>{b.label}</button>
          ))}
        </div>
        <select value={who} onChange={(e) => set('assigned_to', e.target.value)} className={filterCls} aria-label="Responsible">
          <option value="">Anyone</option>
          <option value="me">Mine</option>
          <option value="none">Nobody assigned</option>
          {opts.data?.staff.map((s) => <option key={s.id} value={String(s.id)}>{s.name}</option>)}
        </select>
      </Toolbar>
      {q.isError ? <ErrorState body={errorMessage(q.error)} onRetry={() => q.refetch()} /> : (
        <>
          <Table head={['Due', 'Lead', 'What', 'Responsible', 'State', '']} minWidth={880}>
            {q.isLoading && <TableSkeleton cols={6} />}
            {!q.isLoading && rows.length === 0 && <EmptyRow cols={6} text="Nothing here." />}
            {rows.map((f) => (
              <tr key={f.id} className="border-t border-line align-top">
                <td className="px-4 py-3 text-xs whitespace-nowrap text-ink-2">{formatWhen(f.due_at)}</td>
                <td className="px-4 py-3"><Link to={`/admin/crm/leads/${f.lead.id}`} className="font-medium hover:text-accent">{f.lead.contact_name}</Link><p className="text-xs text-ink-3">{f.lead.lead_number}{f.lead.company_name ? ` · ${f.lead.company_name}` : ''}</p></td>
                <td className="max-w-md px-4 py-3 text-sm text-ink-2"><p className="line-clamp-2 whitespace-pre-line">{f.description}</p>{f.outcome && <p className="mt-1 text-xs text-ink-3">{f.outcome}</p>}</td>
                <td className="px-4 py-3 text-xs text-ink-2">{f.assigned_to?.name ?? '—'}</td>
                <td className="px-4 py-3"><BucketBadge bucket={f.bucket} /></td>
                <td className="px-4 py-3 text-right text-xs font-medium whitespace-nowrap">
                  {f.status === 'PENDING' && (
                    <span className="flex justify-end gap-3">
                      <button type="button" className="text-accent hover:underline" onClick={() => setClosing({ fu: f, action: 'complete' })}>Complete</button>
                      <button type="button" className="text-accent hover:underline" onClick={() => setEditing(f)}>Edit</button>
                      <button type="button" className="text-ink-2 hover:underline" onClick={() => setClosing({ fu: f, action: 'cancel' })}>Cancel</button>
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </Table>
          <div className="mt-5"><Pagination page={page} count={q.data?.count ?? 0} pageSize={PAGE_SIZE} onChange={(p) => set('page', String(p))} /></div>
        </>
      )}
      <FollowUpModal open={!!editing} onClose={() => setEditing(null)} followUp={editing} />
      <FollowUpCloseModal followUp={closing?.fu ?? null} action={closing?.action ?? 'complete'} onClose={() => setClosing(null)} />
    </>
  )
}
