import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'

import { formatAmount } from '../../components/proposal/ProposalDocument'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { Pagination } from '../../components/ui/Navigation'
import { ErrorState } from '../../components/ui/States'
import { useDebounced } from '../../lib/hooks'
import { api } from '../../lib/api'
import type { Paginated } from '../../lib/types'
import { inputCls } from '../fields'
import { useCan } from '../auth'
import { PageHeader, TableSkeleton, errorMessage } from '../ui'
import { EmptyRow, Labeled, Table, Toolbar, filterCls, formatDay, type LeadRow } from '../crm/shared'
import { CreateProposalModal, ProposalStatusBadge, useProposalOptions, type ProposalRow } from './shared'

const PAGE_SIZE = 25

interface Overview {
  total: number
  by_status: { status: string; label: string; count: number }[]
  value_by_currency: Record<string, { quoted: string; accepted: string }>
}

const SORTS = [
  { value: '-created_at', label: 'Newest first' },
  { value: '-updated_at', label: 'Recently updated' },
  { value: 'current_version__valid_until', label: 'Valid until (soonest)' },
  { value: '-current_version__total', label: 'Total (highest)' },
  { value: 'proposal_number', label: 'Proposal number' },
]

export function ProposalsListPage() {
  const allowed = useCan()
  const [params, setParams] = useSearchParams()
  const opts = useProposalOptions()
  const [search, setSearch] = useState('')
  const q = useDebounced(search, 300)
  const [picking, setPicking] = useState(false)
  const [lead, setLead] = useState<LeadRow | null>(null)
  const get = (k: string) => params.get(k) ?? ''
  const page = Number(params.get('page') ?? 1)
  const set = (k: string, v: string) => {
    const next = new URLSearchParams(params)
    if (v) next.set(k, v)
    else next.delete(k)
    if (k !== 'page') next.delete('page')
    setParams(next, { replace: true })
  }
  const filters = { search: q, status: get('status'), created_from: get('created_from'), created_to: get('created_to'), ordering: get('ordering') || '-created_at', page, page_size: PAGE_SIZE }
  const list = useQuery({ queryKey: ['admin', 'crm', 'proposals', filters], queryFn: () => api.get<Paginated<ProposalRow>>('/admin/proposals/proposals/', filters), placeholderData: keepPreviousData })
  const overview = useQuery({ queryKey: ['admin', 'crm', 'proposal-overview'], queryFn: () => api.get<Overview>('/admin/proposals/overview/') })
  const rows = list.data?.results ?? []
  const count = (s: string) => overview.data?.by_status.find((r) => r.status === s)?.count ?? 0

  return (
    <>
      <PageHeader title="Proposals" description="Quotations created from leads. Sent versions are locked; changes create a new version." actions={allowed('proposals.create') ? <Button size="sm" icon="plus" onClick={() => setPicking(true)}>New proposal</Button> : undefined} />
      {overview.data && (
        <ul className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8" aria-label="Proposal counts">
          {[
            ['Total', overview.data.total, ''], ['Draft', count('DRAFT') + count('INTERNAL_REVIEW') + count('APPROVED'), 'DRAFT'], ['Sent', count('SENT'), 'SENT'],
            ['Viewed', count('VIEWED'), 'VIEWED'], ['Accepted', count('ACCEPTED'), 'ACCEPTED'], ['Rejected', count('REJECTED'), 'REJECTED'], ['Expired', count('EXPIRED'), 'EXPIRED'],
          ].map(([label, n, s]) => (
            <li key={String(label)}>
              <button type="button" onClick={() => set('status', String(s))} className={`block w-full rounded-xl border bg-paper p-4 text-left hover:border-accent ${get('status') === s && s ? 'border-accent' : 'border-line'}`}>
                <p className="text-xs text-ink-2">{label}{label === 'Draft' ? ' / in review' : ''}</p>
                <p className="mt-1.5 font-display text-2xl font-semibold tabular-nums">{n}</p>
              </button>
            </li>
          ))}
          <li className="col-span-2 rounded-xl border border-line bg-paper p-4 sm:col-span-1">
            <p className="text-xs text-ink-2">Quoted value (sent)</p>
            {Object.keys(overview.data.value_by_currency).length === 0 ? <p className="mt-1.5 text-sm text-ink-3">Nothing sent yet</p> : Object.entries(overview.data.value_by_currency).map(([cur, v]) => (
              <p key={cur} className="mt-1 text-sm"><strong className="font-semibold tabular-nums">{formatAmount(v.quoted, cur)}</strong><span className="block text-xs text-ink-3">{formatAmount(v.accepted, cur)} accepted</span></p>
            ))}
          </li>
        </ul>
      )}
      <Toolbar>
        <input type="search" value={search} onChange={(e) => { setSearch(e.target.value); set('page', '') }} placeholder="Search number, title, client, lead" aria-label="Search proposals" className={`${filterCls} w-full sm:w-72`} />
        <select value={get('status')} onChange={(e) => set('status', e.target.value)} className={filterCls} aria-label="Status">
          <option value="">All statuses</option>
          {opts.data?.statuses.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
        <label className="flex items-center gap-1.5 text-xs text-ink-2">From <input type="date" value={get('created_from')} onChange={(e) => set('created_from', e.target.value)} className={filterCls} aria-label="Created from" /></label>
        <label className="flex items-center gap-1.5 text-xs text-ink-2">To <input type="date" value={get('created_to')} onChange={(e) => set('created_to', e.target.value)} className={filterCls} aria-label="Created to" /></label>
        <select value={get('ordering') || '-created_at'} onChange={(e) => set('ordering', e.target.value)} className={filterCls} aria-label="Sort by">
          {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
      </Toolbar>
      {list.isError ? <ErrorState body={errorMessage(list.error)} onRetry={() => list.refetch()} /> : (
        <>
          <Table head={['Proposal', 'Client', 'Lead', 'Version', 'Total', 'Status', 'Created', 'Valid until']} minWidth={980}>
            {list.isLoading && <TableSkeleton cols={8} />}
            {!list.isLoading && rows.length === 0 && <EmptyRow cols={8} text="No proposals found. Create one from a qualified lead." />}
            {rows.map((p) => (
              <tr key={p.id} className="border-t border-line">
                <td className="px-4 py-3"><Link to={`/admin/crm/proposals/${p.id}`} className="font-medium hover:text-accent">{p.title}</Link><p className="text-xs text-ink-3">{p.proposal_number}</p></td>
                <td className="px-4 py-3 text-xs text-ink-2">{p.client_name || '—'}{p.client_company && <p className="text-ink-3">{p.client_company}</p>}</td>
                <td className="px-4 py-3 text-xs"><Link to={`/admin/crm/leads/${p.lead.id}`} className="text-accent hover:underline">{p.lead.lead_number}</Link></td>
                <td className="px-4 py-3 text-xs tabular-nums">v{p.version_number}</td>
                <td className="px-4 py-3 text-sm tabular-nums">{p.total ? formatAmount(p.total, p.currency) : '—'}</td>
                <td className="px-4 py-3"><ProposalStatusBadge status={p.status} label={p.status_label} /></td>
                <td className="px-4 py-3 text-xs text-ink-2">{formatDay(p.created_at)}</td>
                <td className="px-4 py-3 text-xs text-ink-2">{formatDay(p.valid_until)}</td>
              </tr>
            ))}
          </Table>
          <div className="mt-5"><Pagination page={page} count={list.data?.count ?? 0} pageSize={PAGE_SIZE} onChange={(n) => set('page', String(n))} /></div>
        </>
      )}
      <LeadPicker open={picking} onClose={() => setPicking(false)} onPick={(l) => { setPicking(false); setLead(l) }} />
      <CreateProposalModal open={!!lead} onClose={() => setLead(null)} leadId={lead?.id ?? null} leadLabel={lead ? `${lead.contact_name} (${lead.lead_number})` : undefined} />
    </>
  )
}

function LeadPicker({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (l: LeadRow) => void }) {
  const [search, setSearch] = useState('')
  const q = useDebounced(search, 250)
  const leads = useQuery({
    queryKey: ['admin', 'crm', 'leads', 'picker', q],
    queryFn: () => api.get<Paginated<LeadRow>>('/admin/crm/leads/', { search: q, page_size: 10, ordering: '-last_activity_at' }),
    enabled: open,
  })
  return (
    <Modal open={open} onClose={onClose} title="Choose the lead" description="Every proposal belongs to a lead. Create a lead first for new contacts." footer={<Button variant="secondary" size="sm" onClick={onClose}>Cancel</Button>}>
      <Labeled label="Search leads" htmlFor="pick-lead"><input id="pick-lead" type="search" value={search} onChange={(e) => setSearch(e.target.value)} className={inputCls} placeholder="Name, company, email or lead number" /></Labeled>
      <ul className="mt-3 max-h-80 divide-y divide-line overflow-y-auto rounded-lg border border-line">
        {(leads.data?.results ?? []).map((l) => (
          <li key={l.id}>
            <button type="button" onClick={() => onPick(l)} className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-sm hover:bg-raised">
              <span><span className="font-medium">{l.contact_name}</span><span className="block text-xs text-ink-3">{l.lead_number}{l.company_name ? ` · ${l.company_name}` : ''}</span></span>
              <span className="text-xs text-ink-2">{l.status_label}</span>
            </button>
          </li>
        ))}
        {leads.data && leads.data.results.length === 0 && <li className="px-4 py-6 text-center text-sm text-ink-2">No leads found.</li>}
      </ul>
    </Modal>
  )
}
