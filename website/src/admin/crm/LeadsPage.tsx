import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'

import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { Pagination } from '../../components/ui/Navigation'
import { ErrorState } from '../../components/ui/States'
import { useToast } from '../../components/ui/Toast'
import { useDebounced } from '../../lib/hooks'
import { api } from '../../lib/api'
import type { Paginated } from '../../lib/types'
import { useCan } from '../auth'
import { inputCls } from '../fields'
import { PageHeader, TableSkeleton, errorMessage } from '../ui'
import {
  EmptyRow,
  FieldMessage,
  Labeled,
  LeadStatusBadge,
  PriorityBadge,
  Table,
  Toolbar,
  fieldError,
  filterCls,
  formatDay,
  formatWhen,
  useCrmOptions,
  type LeadDetail,
  type LeadRow,
} from './shared'

const PAGE_SIZE = 25

const SORTS = [
  { value: '-created_at', label: 'Newest first' },
  { value: 'created_at', label: 'Oldest first' },
  { value: 'next_follow_up_at', label: 'Next follow-up' },
  { value: '-last_activity_at', label: 'Recent activity' },
  { value: '-priority_rank', label: 'Priority (highest)' },
  { value: 'contact_name', label: 'Name (A–Z)' },
  { value: 'company_name', label: 'Company (A–Z)' },
  { value: 'status_rank', label: 'Pipeline stage' },
]

export type LeadFormValues = {
  contact_name: string
  email: string
  phone: string
  company_name: string
  website: string
  subject: string
  service_interest: string
  description: string
  budget_range: string
  timeline: string
  priority: string
  source: string
  assigned_to?: string
  initial_note?: string
}

export const EMPTY_LEAD: LeadFormValues = {
  contact_name: '', email: '', phone: '', company_name: '', website: '', subject: '', service_interest: '', description: '',
  budget_range: '', timeline: '', priority: 'NORMAL', source: '', assigned_to: '', initial_note: '',
}

export function LeadFields({ value, onChange, error, mode, sourceLocked }: { value: LeadFormValues; onChange: (v: LeadFormValues) => void; error: unknown; mode: 'create' | 'edit'; sourceLocked?: boolean }) {
  const opts = useCrmOptions()
  const set = <K extends keyof LeadFormValues>(k: K, v: LeadFormValues[K]) => onChange({ ...value, [k]: v })
  const text = (k: keyof LeadFormValues, label: string, props: Record<string, unknown> = {}) => (
    <Labeled label={label} htmlFor={`lead-${k}`}>
      <input id={`lead-${k}`} value={String(value[k] ?? '')} onChange={(e) => set(k, e.target.value)} className={inputCls} aria-invalid={!!fieldError(error, k)} {...props} />
      <FieldMessage error={fieldError(error, k)} />
    </Labeled>
  )
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {text('contact_name', 'Contact name', { required: true, autoComplete: 'off' })}
      {text('email', 'Email', { type: 'email', required: true })}
      {text('phone', 'Phone (optional)')}
      {text('company_name', 'Company (optional)')}
      {text('website', 'Website (optional)', { type: 'url', placeholder: 'https://' })}
      <Labeled label="Source" htmlFor="lead-source" hint={sourceLocked ? 'Fixed for leads created from a website inquiry.' : undefined}>
        <select id="lead-source" value={value.source} onChange={(e) => set('source', e.target.value)} className={inputCls} disabled={sourceLocked} required aria-invalid={!!fieldError(error, 'source')}>
          {sourceLocked ? (opts.data?.sources ?? []).map((c) => <option key={c.value} value={c.value}>{c.label}</option>) : (
            <>
              <option value="">Choose where this lead came from…</option>
              {(opts.data?.manual_sources ?? []).map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </>
          )}
        </select>
        <FieldMessage error={fieldError(error, 'source')} />
      </Labeled>
      <div className="sm:col-span-2">{text('subject', 'Subject (optional)')}</div>
      <Labeled label="Service interest" htmlFor="lead-service">
        <select id="lead-service" value={value.service_interest} onChange={(e) => set('service_interest', e.target.value)} className={inputCls}>
          <option value="">Not specified</option>
          {(opts.data?.service_interests ?? []).map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
      </Labeled>
      <Labeled label="Priority" htmlFor="lead-priority">
        <select id="lead-priority" value={value.priority} onChange={(e) => set('priority', e.target.value)} className={inputCls}>
          {(opts.data?.priorities ?? []).map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
      </Labeled>
      {text('budget_range', 'Budget range (optional)')}
      {text('timeline', 'Expected timeline (optional)')}
      <div className="sm:col-span-2">
        <Labeled label="Project description" htmlFor="lead-description">
          <textarea id="lead-description" rows={4} value={value.description} onChange={(e) => set('description', e.target.value)} className={inputCls} />
        </Labeled>
      </div>
      {mode === 'create' && (
        <>
          <Labeled label="Assign to (optional)" htmlFor="lead-assign">
            <select id="lead-assign" value={value.assigned_to} onChange={(e) => set('assigned_to', e.target.value)} className={inputCls}>
              <option value="">Unassigned</option>
              {(opts.data?.staff ?? []).map((s) => <option key={s.id} value={String(s.id)}>{s.name}</option>)}
            </select>
            <FieldMessage error={fieldError(error, 'assigned_to')} />
          </Labeled>
          <div className="sm:col-span-2">
            <Labeled label="Internal note (optional)" htmlFor="lead-note" hint="Staff only. Never visible to the prospect.">
              <textarea id="lead-note" rows={2} value={value.initial_note} onChange={(e) => set('initial_note', e.target.value)} className={inputCls} />
            </Labeled>
          </div>
        </>
      )}
    </div>
  )
}

export function leadPayload(v: LeadFormValues, mode: 'create' | 'edit') {
  const { assigned_to, initial_note, ...rest } = v
  if (mode === 'edit') return rest
  return { ...rest, assigned_to: assigned_to ? Number(assigned_to) : null, initial_note }
}

export function AssignModal({ lead, onClose }: { lead: { id: number; contact_name: string; assigned_to: { id: number } | null } | null; onClose: () => void }) {
  const opts = useCrmOptions()
  const toast = useToast()
  const qc = useQueryClient()
  const [user, setUser] = useState('')
  const [note, setNote] = useState('')
  const m = useMutation({
    mutationFn: () => api.post<LeadDetail>(`/admin/crm/leads/${lead!.id}/assign/`, { assigned_to: user ? Number(user) : null, note }),
    onSuccess: (d) => {
      toast.success(d.assigned_to ? `Assigned to ${d.assigned_to.name}` : 'Lead unassigned')
      qc.invalidateQueries({ queryKey: ['admin', 'crm'] })
      setNote('')
      onClose()
    },
    onError: (e) => toast.error('Could not assign', errorMessage(e)),
  })
  return (
    <Modal
      open={!!lead}
      onClose={onClose}
      title={`Assign ${lead?.contact_name ?? 'lead'}`}
      description="Only active administrators can be assigned. The change is recorded in the lead's assignment history."
      size="sm"
      footer={<><Button variant="secondary" size="sm" onClick={onClose}>Cancel</Button><Button size="sm" loading={m.isPending} onClick={() => m.mutate()}>Save</Button></>}
    >
      <div className="space-y-4">
        <Labeled label="Team member" htmlFor="assign-user">
          <select id="assign-user" value={user} onChange={(e) => setUser(e.target.value)} className={inputCls}>
            <option value="">Unassigned</option>
            {(opts.data?.staff ?? []).map((s) => <option key={s.id} value={String(s.id)} disabled={s.id === lead?.assigned_to?.id}>{s.name}{s.id === lead?.assigned_to?.id ? ' (current)' : ''}</option>)}
          </select>
        </Labeled>
        <Labeled label="Note (optional)" htmlFor="assign-note">
          <textarea id="assign-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} />
        </Labeled>
      </div>
    </Modal>
  )
}

export function LeadsListPage() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const allowed = useCan()
  const toast = useToast()
  const qc = useQueryClient()
  const opts = useCrmOptions()
  const [search, setSearch] = useState(params.get('search') ?? '')
  const q = useDebounced(search, 300)
  const [creating, setCreating] = useState(params.get('new') === '1')
  const [form, setForm] = useState<LeadFormValues>(EMPTY_LEAD)
  const [assigning, setAssigning] = useState<LeadRow | null>(null)
  const get = (k: string) => params.get(k) ?? ''
  const page = Number(params.get('page') ?? 1)
  const setParam = (k: string, v: string) => {
    const next = new URLSearchParams(params)
    if (v) next.set(k, v)
    else next.delete(k)
    if (k !== 'page') next.delete('page')
    next.delete('new')
    setParams(next, { replace: true })
  }

  const filters = {
    search: q, status: get('status'), source: get('source'), priority: get('priority'), assigned_to: get('assigned_to'),
    follow_up: get('follow_up'), created_from: get('created_from'), created_to: get('created_to'), archived: get('archived'),
    ordering: get('ordering') || '-created_at', page, page_size: PAGE_SIZE,
  }
  const list = useQuery({
    queryKey: ['admin', 'crm', 'leads', filters],
    queryFn: () => api.get<Paginated<LeadRow>>('/admin/crm/leads/', filters),
    placeholderData: keepPreviousData,
  })
  const create = useMutation({
    mutationFn: () => api.post<LeadDetail>('/admin/crm/leads/', leadPayload(form, 'create')),
    onSuccess: (lead) => {
      toast.success(`Lead ${lead.lead_number} created`)
      qc.invalidateQueries({ queryKey: ['admin', 'crm'] })
      setCreating(false)
      setForm(EMPTY_LEAD)
      navigate(`/admin/crm/leads/${lead.id}`)
    },
    onError: (e) => toast.error('Could not create the lead', errorMessage(e)),
  })
  const rows = list.data?.results ?? []
  const anyFilter = ['status', 'source', 'priority', 'assigned_to', 'follow_up', 'created_from', 'created_to', 'archived'].some((k) => params.get(k)) || q

  return (
    <>
      <PageHeader
        title="Leads"
        description="Every website inquiry becomes a lead automatically. Add referrals and direct contacts manually."
        actions={allowed('leads.create') ? <Button size="sm" icon="plus" onClick={() => setCreating(true)}>New lead</Button> : undefined}
      />
      <Toolbar>
        <input type="search" value={search} onChange={(e) => { setSearch(e.target.value); setParam('page', '') }} placeholder="Search name, email, phone, company, lead no." aria-label="Search leads" className={`${filterCls} w-full sm:w-72`} />
        <select value={get('status')} onChange={(e) => setParam('status', e.target.value)} className={filterCls} aria-label="Status">
          <option value="">All statuses</option>
          {opts.data?.statuses.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
        <select value={get('source')} onChange={(e) => setParam('source', e.target.value)} className={filterCls} aria-label="Source">
          <option value="">All sources</option>
          {opts.data?.sources.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
        <select value={get('priority')} onChange={(e) => setParam('priority', e.target.value)} className={filterCls} aria-label="Priority">
          <option value="">Any priority</option>
          {opts.data?.priorities.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
        <select value={get('assigned_to')} onChange={(e) => setParam('assigned_to', e.target.value)} className={filterCls} aria-label="Assigned to">
          <option value="">Anyone</option>
          <option value="me">Assigned to me</option>
          <option value="none">Unassigned</option>
          {opts.data?.staff.map((s) => <option key={s.id} value={String(s.id)}>{s.name}</option>)}
        </select>
        <select value={get('follow_up')} onChange={(e) => setParam('follow_up', e.target.value)} className={filterCls} aria-label="Follow-up">
          <option value="">Any follow-up</option>
          <option value="overdue">Overdue follow-up</option>
          <option value="today">Due today</option>
          <option value="upcoming">Upcoming</option>
          <option value="none">No follow-up</option>
        </select>
        <label className="flex items-center gap-1.5 text-xs text-ink-2">From <input type="date" value={get('created_from')} onChange={(e) => setParam('created_from', e.target.value)} className={filterCls} aria-label="Created from" /></label>
        <label className="flex items-center gap-1.5 text-xs text-ink-2">To <input type="date" value={get('created_to')} onChange={(e) => setParam('created_to', e.target.value)} className={filterCls} aria-label="Created to" /></label>
        <select value={get('archived')} onChange={(e) => setParam('archived', e.target.value)} className={filterCls} aria-label="Archive">
          <option value="">Active leads</option>
          <option value="true">Archived</option>
          <option value="all">Active and archived</option>
        </select>
        <select value={get('ordering') || '-created_at'} onChange={(e) => setParam('ordering', e.target.value)} className={filterCls} aria-label="Sort by">
          {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
        {anyFilter && <button type="button" className="text-xs font-medium text-accent hover:underline" onClick={() => { setSearch(''); setParams(new URLSearchParams(), { replace: true }) }}>Clear filters</button>}
      </Toolbar>
      {list.isError ? <ErrorState body={errorMessage(list.error)} onRetry={() => list.refetch()} /> : (
        <>
          <Table head={['Lead', 'Contact', 'Source', 'Status', 'Priority', 'Assigned', 'Next follow-up', 'Created', '']} minWidth={1040}>
            {list.isLoading && <TableSkeleton cols={9} />}
            {!list.isLoading && rows.length === 0 && <EmptyRow cols={9} text={anyFilter ? 'No leads match these filters.' : 'No leads yet. Website inquiries will appear here automatically.'} />}
            {rows.map((l) => (
              <tr key={l.id} className={`border-t border-line ${l.archived_at ? 'opacity-60' : ''}`}>
                <td className="px-4 py-3">
                  <Link to={`/admin/crm/leads/${l.id}`} className="font-medium hover:text-accent">{l.contact_name}</Link>
                  <p className="text-xs text-ink-3">{l.lead_number}{l.company_name ? ` · ${l.company_name}` : ''}{l.archived_at ? ' · Archived' : ''}</p>
                </td>
                <td className="px-4 py-3 text-xs text-ink-2"><a href={`mailto:${l.email}`} className="hover:text-accent">{l.email}</a>{l.phone && <p>{l.phone}</p>}</td>
                <td className="px-4 py-3 text-xs text-ink-2">{l.source_label}{l.inquiry_reference && <p className="text-ink-3">{l.inquiry_reference}</p>}</td>
                <td className="px-4 py-3"><LeadStatusBadge status={l.status} label={l.status_label} /></td>
                <td className="px-4 py-3"><PriorityBadge priority={l.priority} label={l.priority_label} /></td>
                <td className="px-4 py-3 text-xs text-ink-2">{l.assigned_to?.name ?? <span className="text-ink-3">Unassigned</span>}</td>
                <td className="px-4 py-3 text-xs text-ink-2">{l.next_follow_up_at ? formatWhen(l.next_follow_up_at) : '—'}</td>
                <td className="px-4 py-3 text-xs text-ink-2">{formatDay(l.created_at)}</td>
                <td className="px-4 py-3 text-right">
                  {!l.archived_at && <button type="button" onClick={() => setAssigning(l)} className="text-xs font-medium text-accent hover:underline">Assign</button>}
                </td>
              </tr>
            ))}
          </Table>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-ink-3">{list.data ? `${list.data.count} lead${list.data.count === 1 ? '' : 's'}` : ''}</p>
            <Pagination page={page} count={list.data?.count ?? 0} pageSize={PAGE_SIZE} onChange={(p) => setParam('page', String(p))} />
          </div>
        </>
      )}

      <Modal
        open={creating}
        onClose={() => setCreating(false)}
        title="New lead"
        description="For referrals, calls and other direct contact. Website inquiries create leads automatically."
        size="lg"
        footer={<><Button variant="secondary" size="sm" onClick={() => setCreating(false)}>Cancel</Button><Button size="sm" loading={create.isPending} onClick={() => create.mutate()} disabled={!form.contact_name.trim() || !form.email.trim() || !form.source}>Create lead</Button></>}
      >
        <LeadFields value={form} onChange={setForm} error={create.error} mode="create" />
      </Modal>
      <AssignModal lead={assigning} onClose={() => setAssigning(null)} />
    </>
  )
}
