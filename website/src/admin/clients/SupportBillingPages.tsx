import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'

import { Button } from '../../components/ui/Button'
import { Icon } from '../../components/ui/Icon'
import { ConfirmDialog, Modal } from '../../components/ui/Modal'
import { ErrorState, Spinner } from '../../components/ui/States'
import { useToast } from '../../components/ui/Toast'
import { API_BASE, api } from '../../lib/api'
import type { Paginated } from '../../lib/types'
import { inputCls } from '../fields'
import { FilePicker } from '../../client/ui'
import { Card, PageHeader, errorMessage } from '../ui'
import { EmptyRow, Labeled, StatusPill, Table, Toolbar, bytes, filterCls, formatDay, formatWhen, label, money, useClientOptions, useOrganizations, type StaffBrief, type StaffDocument, type StaffProject } from './shared'

// ---------------------------------------------------------------------------
// Support
// ---------------------------------------------------------------------------

interface StaffTicket {
  id: number
  ticket_number: string
  organization: number
  organization_name: string
  project: number | null
  project_name: string
  subject: string
  description: string
  category: string
  priority: string
  status: string
  status_label: string
  created_by: StaffBrief | null
  assigned_to: number | null
  assigned_to_detail: StaffBrief | null
  created_at: string
  last_activity_at: string
  closed_at: string | null
  messages?: { id: number; sender: StaffBrief | null; from_staff: boolean; is_internal: boolean; message: string; created_at: string; attachments: { id: number; original_filename: string; size_bytes: number }[] }[]
}

export function ClientSupportListPage() {
  const params = new URLSearchParams(window.location.search)
  const opts = useClientOptions()
  const orgs = useOrganizations()
  const [org, setOrg] = useState(params.get('organization') ?? '')
  const [status, setStatus] = useState('')
  const [priority, setPriority] = useState('')
  const [search, setSearch] = useState('')
  const q = useQuery({
    queryKey: ['admin', 'clients', 'support', org, status, priority, search],
    queryFn: () => api.get<Paginated<StaffTicket>>('/admin/clients/support/', { organization: org, status, priority, search, page_size: 100, ordering: '-last_activity_at' }),
  })
  return (
    <>
      <PageHeader title="Client support" description="Tickets from client organizations. Replies notify the client; internal notes never leave Tavqen." />
      <Toolbar>
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search subject or number" aria-label="Search tickets" className={`${filterCls} w-56`} />
        <select value={org} onChange={(e) => setOrg(e.target.value)} className={filterCls} aria-label="Organization"><option value="">All organizations</option>{(orgs.data?.results ?? []).map((o) => <option key={o.id} value={o.id}>{o.organization_name}</option>)}</select>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className={filterCls} aria-label="Status"><option value="">All statuses</option>{(opts.data?.ticket_statuses ?? []).map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select>
        <select value={priority} onChange={(e) => setPriority(e.target.value)} className={filterCls} aria-label="Priority"><option value="">Any priority</option>{(opts.data?.ticket_priorities ?? []).map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select>
      </Toolbar>
      {q.isLoading ? <Spinner /> : q.isError ? <ErrorState body={errorMessage(q.error)} onRetry={() => q.refetch()} /> : (
        <Table head={['Ticket', 'Organization', 'Priority', 'Status', 'Assigned', 'Last activity']} minWidth={900}>
          {q.data!.results.length === 0 && <EmptyRow cols={6} text="No tickets." />}
          {q.data!.results.map((t) => (
            <tr key={t.id} className="border-t border-line">
              <td className="px-4 py-3"><Link to={`/admin/clients/support/${t.id}`} className="font-medium hover:text-accent">{t.subject}</Link><p className="text-xs text-ink-3">{t.ticket_number} · {label(opts.data?.ticket_categories, t.category)}{t.project_name ? ` · ${t.project_name}` : ''}</p></td>
              <td className="px-4 py-3 text-ink-2">{t.organization_name}</td>
              <td className={`px-4 py-3 text-xs ${t.priority === 'URGENT' || t.priority === 'HIGH' ? 'font-semibold text-danger' : 'text-ink-2'}`}>{label(opts.data?.ticket_priorities, t.priority)}</td>
              <td className="px-4 py-3"><StatusPill status={t.status} label={t.status_label} /></td>
              <td className="px-4 py-3 text-xs text-ink-2">{t.assigned_to_detail?.name ?? '—'}</td>
              <td className="px-4 py-3 text-xs text-ink-2">{formatWhen(t.last_activity_at)}</td>
            </tr>
          ))}
        </Table>
      )}
    </>
  )
}

// Mirrors services.ticket_transitions on the server (which enforces it).
const ACTIVE = ['OPEN', 'IN_PROGRESS', 'WAITING_FOR_CLIENT', 'WAITING_FOR_TAVQEN']
function allowedNext(current: string): string[] {
  if (current === 'CLOSED') return ['OPEN', 'IN_PROGRESS']
  if (current === 'RESOLVED') return ['OPEN', 'IN_PROGRESS', 'WAITING_FOR_CLIENT', 'WAITING_FOR_TAVQEN', 'CLOSED']
  return [...ACTIVE, 'RESOLVED', 'CLOSED'].filter((s) => s !== current && s !== 'OPEN')
}

export function ClientTicketDetailPage() {
  const { id } = useParams()
  const opts = useClientOptions()
  const qc = useQueryClient()
  const toast = useToast()
  const key = ['admin', 'clients', 'ticket', id]
  const q = useQuery({ queryKey: key, queryFn: () => api.get<StaffTicket>(`/admin/clients/support/${id}/`) })
  const [message, setMessage] = useState('')
  const [internal, setInternal] = useState(false)
  const [nextStatus, setNextStatus] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const update = useMutation({
    mutationFn: (body: Record<string, unknown>) => api.patch(`/admin/clients/support/${id}/`, body),
    onSuccess: () => { toast.success('Ticket updated'); qc.invalidateQueries({ queryKey: ['admin', 'clients'] }) },
    onError: (e) => toast.error('Not updated', errorMessage(e)),
  })
  const reply = useMutation({
    mutationFn: () => {
      const fd = new FormData()
      fd.append('message', message)
      fd.append('is_internal', internal ? 'true' : 'false')
      if (!internal && nextStatus) fd.append('status', nextStatus)
      files.forEach((f) => fd.append('attachments', f))
      return api.post(`/admin/clients/support/${id}/reply/`, fd)
    },
    onSuccess: () => { setMessage(''); setFiles([]); toast.success(internal ? 'Internal note added' : 'Reply sent to the client'); qc.invalidateQueries({ queryKey: ['admin', 'clients'] }) },
    onError: (e) => toast.error('Not sent', errorMessage(e)),
  })
  if (q.isLoading) return <Spinner />
  if (q.isError || !q.data) return <ErrorState body={errorMessage(q.error)} onRetry={() => q.refetch()} />
  const t = q.data
  const statusChoices = (opts.data?.ticket_statuses ?? []).filter((c) => c.value === t.status || allowedNext(t.status).includes(c.value))
  const replyChoices = (opts.data?.ticket_statuses ?? []).filter((c) => allowedNext(t.status).includes(c.value))
  return (
    <>
      <PageHeader
        back={<Link to="/admin/clients/support" className="mb-3 inline-flex items-center gap-1.5 text-xs text-ink-2 hover:text-ink"><Icon name="arrowLeft" size={14} /> Client support</Link>}
        title={t.subject}
        description={`${t.ticket_number} · ${t.organization_name}${t.project_name ? ` · ${t.project_name}` : ''} · opened ${formatWhen(t.created_at)} by ${t.created_by?.email ?? 'former member'}`}
      />
      <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <div>
          <ol className="space-y-3">
            {(t.messages ?? []).map((m) => (
              <li key={m.id} className={`rounded-xl border p-4 ${m.is_internal ? 'border-warning/40 bg-warning-soft/50' : m.from_staff ? 'border-accent/20 bg-accent-soft/40' : 'border-line bg-paper'}`}>
                <p className="text-xs text-ink-3"><span className="font-semibold text-ink">{m.sender?.name ?? 'Former member'}</span>{m.from_staff ? ' · Tavqen' : ' · client'}{m.is_internal && <span className="ml-1 font-semibold text-warning">· internal note</span>} · {formatWhen(m.created_at)}</p>
                <p className="mt-2 text-sm whitespace-pre-line">{m.message}</p>
                {m.attachments.length > 0 && (
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {m.attachments.map((a) => <li key={a.id}><a href={`${API_BASE}/admin/clients/support/attachments/${a.id}/download/`} className="rounded-lg border border-line bg-paper px-2.5 py-1 text-xs hover:border-accent">{a.original_filename} ({bytes(a.size_bytes)})</a></li>)}
                  </ul>
                )}
              </li>
            ))}
          </ol>
          <Card className="mt-5 p-5">
            <div className="mb-3 flex gap-2" role="group" aria-label="Message type">
              <button type="button" aria-pressed={!internal} onClick={() => setInternal(false)} className={`rounded-full px-3 py-1.5 text-xs ${!internal ? 'bg-accent text-on-accent' : 'border border-line'}`}>Reply to client</button>
              <button type="button" aria-pressed={internal} onClick={() => setInternal(true)} className={`rounded-full px-3 py-1.5 text-xs ${internal ? 'bg-warning text-white' : 'border border-line'}`}>Internal note</button>
            </div>
            <textarea rows={5} value={message} onChange={(e) => setMessage(e.target.value)} aria-label="Message" className={inputCls} placeholder={internal ? 'Only Tavqen staff will see this.' : 'Write to the client…'} />
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <FilePicker id="staff-reply-files" files={files} onChange={setFiles} />
              <div className="flex items-center gap-2">
                {!internal && (
                  <select value={nextStatus} onChange={(e) => setNextStatus(e.target.value)} aria-label="Status after reply" className={filterCls}>
                    <option value="">{t.status === 'CLOSED' ? 'Then: keep closed' : 'Then: Waiting for client (default)'}</option>
                    {replyChoices.map((c) => <option key={c.value} value={c.value}>Then: {c.label}</option>)}
                  </select>
                )}
                <Button size="sm" loading={reply.isPending} disabled={!message.trim()} onClick={() => reply.mutate()}>{internal ? 'Add note' : 'Send reply'}</Button>
              </div>
            </div>
          </Card>
        </div>
        <Card className="h-fit space-y-4 p-5 text-sm">
          <Labeled label="Status" htmlFor="t-status">
            <select id="t-status" value={t.status} onChange={(e) => update.mutate({ status: e.target.value })} className={inputCls}>{statusChoices.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select>
          </Labeled>
          <Labeled label="Priority" htmlFor="t-priority">
            <select id="t-priority" value={t.priority} onChange={(e) => update.mutate({ priority: e.target.value })} className={inputCls}>{(opts.data?.ticket_priorities ?? []).map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select>
          </Labeled>
          <Labeled label="Assigned to" htmlFor="t-assign">
            <select id="t-assign" value={t.assigned_to ?? ''} onChange={(e) => update.mutate({ assigned_to: e.target.value ? Number(e.target.value) : null })} className={inputCls}>
              <option value="">Unassigned</option>
              {(opts.data?.staff ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </Labeled>
          <p className="text-xs text-ink-3">Category: {label(opts.data?.ticket_categories, t.category)}{t.closed_at ? ` · closed ${formatWhen(t.closed_at)}` : ''}</p>
          <Link to={`/admin/clients/activity?search=${encodeURIComponent(t.ticket_number)}`} className="text-xs text-accent hover:underline">Ticket history</Link>
        </Card>
      </div>
    </>
  )
}

// ---------------------------------------------------------------------------
// Invoices
// ---------------------------------------------------------------------------

interface StaffPayment { id: number; amount: string; payment_date: string; payment_method: string; method_label: string; transaction_reference: string; notes: string; recorded_by: StaffBrief | null }
interface StaffInvoice {
  id: number
  organization: number
  organization_name: string
  project: number | null
  project_name: string
  invoice_number: string
  issue_date: string | null
  due_date: string | null
  currency: string
  subtotal: string
  tax_amount: string
  total_amount: string
  amount_paid: string
  balance_due: string
  status: string
  status_label: string
  is_overdue: boolean
  description: string
  payment_instructions: string
  internal_notes: string
  invoice_document: number | null
  issued_at: string | null
  payments: StaffPayment[]
}

export function ClientInvoicesListPage() {
  const params = new URLSearchParams(window.location.search)
  const navigate = useNavigate()
  const toast = useToast()
  const opts = useClientOptions()
  const orgs = useOrganizations()
  const [org, setOrg] = useState(params.get('organization') ?? '')
  const [status, setStatus] = useState('')
  const [creating, setCreating] = useState(false)
  const [v, setV] = useState({ organization: params.get('organization') ?? '', currency: 'USD', subtotal: '0.00', tax_amount: '0.00', invoice_number: '', due_date: '', description: '' })
  const q = useQuery({ queryKey: ['admin', 'clients', 'invoices', org, status], queryFn: () => api.get<Paginated<StaffInvoice>>('/admin/clients/invoices/', { organization: org, status, page_size: 100 }) })
  const create = useMutation({
    mutationFn: () => api.post<StaffInvoice>('/admin/clients/invoices/', { ...v, organization: Number(v.organization), due_date: v.due_date || null }),
    onSuccess: (inv) => navigate(`/admin/clients/invoices/${inv.id}`),
    onError: (e) => toast.error('Not created', errorMessage(e)),
  })
  return (
    <>
      <PageHeader title="Client invoices" description="Invoices start as drafts (invisible to clients). Issue them when final; record payments only when money has actually been received. No payment gateway is connected." actions={<Button size="sm" onClick={() => setCreating(true)}>New invoice</Button>} />
      <Toolbar>
        <select value={org} onChange={(e) => setOrg(e.target.value)} className={filterCls} aria-label="Organization"><option value="">All organizations</option>{(orgs.data?.results ?? []).map((o) => <option key={o.id} value={o.id}>{o.organization_name}</option>)}</select>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className={filterCls} aria-label="Status"><option value="">All statuses</option>{(opts.data?.invoice_statuses ?? []).map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select>
      </Toolbar>
      {q.isLoading ? <Spinner /> : q.isError ? <ErrorState body={errorMessage(q.error)} onRetry={() => q.refetch()} /> : (
        <Table head={['Invoice', 'Organization', 'Issued', 'Due', 'Total', 'Balance', 'Status']} minWidth={900}>
          {q.data!.results.length === 0 && <EmptyRow cols={7} text="No invoices." />}
          {q.data!.results.map((i) => (
            <tr key={i.id} className="border-t border-line">
              <td className="px-4 py-3"><Link to={`/admin/clients/invoices/${i.id}`} className="font-medium hover:text-accent">{i.invoice_number}</Link>{i.project_name && <p className="text-xs text-ink-3">{i.project_name}</p>}</td>
              <td className="px-4 py-3 text-ink-2">{i.organization_name}</td>
              <td className="px-4 py-3 text-xs text-ink-2">{formatDay(i.issue_date)}</td>
              <td className={`px-4 py-3 text-xs ${i.is_overdue ? 'font-semibold text-danger' : 'text-ink-2'}`}>{formatDay(i.due_date)}</td>
              <td className="px-4 py-3 tabular-nums">{money(i.total_amount, i.currency)}</td>
              <td className="px-4 py-3 font-medium tabular-nums">{money(i.balance_due, i.currency)}</td>
              <td className="px-4 py-3"><StatusPill status={i.status} label={i.status_label} /></td>
            </tr>
          ))}
        </Table>
      )}
      <Modal open={creating} onClose={() => setCreating(false)} title="New invoice (draft)" size="lg">
        <div className="grid gap-4 sm:grid-cols-2">
          <Labeled label="Organization" htmlFor="i-org"><select id="i-org" value={v.organization} onChange={(e) => setV({ ...v, organization: e.target.value })} className={inputCls}><option value="">Choose…</option>{(orgs.data?.results ?? []).map((o) => <option key={o.id} value={o.id}>{o.organization_name}</option>)}</select></Labeled>
          <Labeled label="Invoice number" htmlFor="i-num" hint="Leave blank to auto-number (INV-YYYY-0001)."><input id="i-num" value={v.invoice_number} onChange={(e) => setV({ ...v, invoice_number: e.target.value })} className={inputCls} /></Labeled>
          <Labeled label="Currency" htmlFor="i-cur"><input id="i-cur" value={v.currency} maxLength={3} onChange={(e) => setV({ ...v, currency: e.target.value.toUpperCase() })} className={inputCls} /></Labeled>
          <Labeled label="Due date" htmlFor="i-due"><input id="i-due" type="date" value={v.due_date} onChange={(e) => setV({ ...v, due_date: e.target.value })} className={inputCls} /></Labeled>
          <Labeled label="Subtotal" htmlFor="i-sub"><input id="i-sub" inputMode="decimal" value={v.subtotal} onChange={(e) => setV({ ...v, subtotal: e.target.value })} className={inputCls} /></Labeled>
          <Labeled label="Tax" htmlFor="i-tax"><input id="i-tax" inputMode="decimal" value={v.tax_amount} onChange={(e) => setV({ ...v, tax_amount: e.target.value })} className={inputCls} /></Labeled>
          <div className="sm:col-span-2"><Labeled label="Description (client-facing)" htmlFor="i-desc"><textarea id="i-desc" rows={3} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} className={inputCls} /></Labeled></div>
        </div>
        <p className="mt-3 text-xs text-ink-3">The total is calculated on the server as subtotal + tax using exact decimal arithmetic.</p>
        <div className="mt-6 flex justify-end gap-2"><Button size="sm" variant="ghost" onClick={() => setCreating(false)}>Cancel</Button><Button size="sm" loading={create.isPending} disabled={!v.organization} onClick={() => create.mutate()}>Create draft</Button></div>
      </Modal>
    </>
  )
}

export function ClientInvoiceDetailPage() {
  const { id } = useParams()
  const qc = useQueryClient()
  const toast = useToast()
  const opts = useClientOptions()
  const navigate = useNavigate()
  const key = ['admin', 'clients', 'invoice', id]
  const q = useQuery({ queryKey: key, queryFn: () => api.get<StaffInvoice>(`/admin/clients/invoices/${id}/`) })
  const [v, setVState] = useState<Partial<StaffInvoice>>({})
  // Recording a payment refetches the invoice; don't discard unsaved detail edits.
  const dirty = useRef(false)
  const setV = (next: Partial<StaffInvoice>) => {
    dirty.current = true
    setVState(next)
  }
  const [pay, setPay] = useState(() => ({ amount: '', payment_date: new Date().toISOString().slice(0, 10), payment_method: 'BANK_TRANSFER', transaction_reference: '', notes: '' }))
  const [confirm, setConfirm] = useState<null | 'issue' | 'cancel' | 'delete'>(null)
  const [removePay, setRemovePay] = useState<StaffPayment | null>(null)
  const [reason, setReason] = useState('')
  const inv = q.data
  const projects = useQuery({ queryKey: ['admin', 'clients', 'projects', 'org', inv?.organization], queryFn: () => api.get<Paginated<StaffProject>>('/admin/clients/projects/', { organization: inv!.organization, page_size: 100 }), enabled: !!inv })
  const docs = useQuery({ queryKey: ['admin', 'clients', 'documents', 'org', inv?.organization], queryFn: () => api.get<Paginated<StaffDocument>>('/admin/clients/documents/', { organization: inv!.organization, page_size: 100 }), enabled: !!inv })
  useEffect(() => {
    if (q.data && !dirty.current) setVState({ invoice_number: q.data.invoice_number, project: q.data.project, issue_date: q.data.issue_date, due_date: q.data.due_date, currency: q.data.currency, subtotal: q.data.subtotal, tax_amount: q.data.tax_amount, description: q.data.description, payment_instructions: q.data.payment_instructions, internal_notes: q.data.internal_notes, invoice_document: q.data.invoice_document })
  }, [q.data])
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin', 'clients'] })
  const save = useMutation({ mutationFn: () => api.patch(`/admin/clients/invoices/${id}/`, v), onSuccess: () => { dirty.current = false; toast.success('Invoice saved'); refresh() }, onError: (e) => toast.error('Not saved', errorMessage(e)) })
  const action = useMutation({
    mutationFn: (a: 'issue' | 'cancel' | 'delete' | 'mark-overdue') => (a === 'delete' ? api.delete(`/admin/clients/invoices/${id}/`) : api.post(`/admin/clients/invoices/${id}/${a}/`)),
    onSuccess: (_d, a) => { setConfirm(null); if (a === 'delete') navigate('/admin/clients/invoices'); else { toast.success('Invoice updated'); refresh() } },
    onError: (e) => toast.error('Action failed', errorMessage(e)),
  })
  const record = useMutation({
    mutationFn: () => api.post(`/admin/clients/invoices/${id}/payments/`, pay),
    onSuccess: () => { toast.success('Payment recorded'); setPay({ ...pay, amount: '', transaction_reference: '', notes: '' }); refresh() },
    onError: (e) => toast.error('Payment not recorded', errorMessage(e)),
  })
  const deletePayment = useMutation({
    mutationFn: () => api.delete(`/admin/clients/invoices/${id}/payments/${removePay!.id}/?reason=${encodeURIComponent(reason)}`),
    onSuccess: () => { setRemovePay(null); setReason(''); toast.success('Payment removed'); refresh() },
    onError: (e) => toast.error('Not removed', errorMessage(e)),
  })
  if (q.isLoading) return <Spinner />
  if (q.isError || !inv) return <ErrorState body={errorMessage(q.error)} onRetry={() => q.refetch()} />
  const draft = inv.status === 'DRAFT'
  const payable = ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'].includes(inv.status)
  return (
    <>
      <PageHeader
        back={<Link to="/admin/clients/invoices" className="mb-3 inline-flex items-center gap-1.5 text-xs text-ink-2 hover:text-ink"><Icon name="arrowLeft" size={14} /> Client invoices</Link>}
        title={`Invoice ${inv.invoice_number}`}
        description={`${inv.organization_name} · ${inv.status_label}${inv.issued_at ? ` · issued ${formatWhen(inv.issued_at)}` : ' · not visible to the client until issued'}`}
        actions={
          <>
            <a href={`${API_BASE}/admin/clients/invoices/${inv.id}/pdf/`} className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-md)] border border-line bg-paper px-3.5 text-sm font-medium hover:border-accent hover:text-accent"><Icon name="download" size={15} /> {draft ? 'Preview PDF' : 'PDF'}</a>
            {draft && <Button size="sm" onClick={() => setConfirm('issue')}>Issue invoice</Button>}
            {inv.is_overdue && inv.status !== 'OVERDUE' && <Button size="sm" variant="secondary" onClick={() => action.mutate('mark-overdue')}>Mark overdue</Button>}
            {!['PAID', 'CANCELLED'].includes(inv.status) && !draft && <Button size="sm" variant="secondary" onClick={() => setConfirm('cancel')}>Cancel invoice</Button>}
            {draft && <Button size="sm" variant="ghost" onClick={() => setConfirm('delete')}>Delete draft</Button>}
          </>
        }
      />
      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <Card className="p-6">
          <h2 className="mb-4 text-sm font-semibold">Details</h2>
          {!draft && <p className="mb-4 rounded-lg bg-mist px-3 py-2 text-xs text-ink-2">Issued invoices keep their number, amounts, currency and dates. Cancel and issue a new invoice to correct them.</p>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Labeled label="Invoice number" htmlFor="id-num"><input id="id-num" disabled={!draft} value={v.invoice_number ?? ''} onChange={(e) => setV({ ...v, invoice_number: e.target.value })} className={inputCls} /></Labeled>
            <Labeled label="Project (optional)" htmlFor="id-proj"><select id="id-proj" disabled={!draft} value={v.project ?? ''} onChange={(e) => setV({ ...v, project: e.target.value ? Number(e.target.value) : null })} className={inputCls}><option value="">None</option>{(projects.data?.results ?? []).map((p) => <option key={p.id} value={p.id}>{p.project_name}</option>)}</select></Labeled>
            <Labeled label="Issue date" htmlFor="id-issue"><input id="id-issue" type="date" disabled={!draft} value={v.issue_date ?? ''} onChange={(e) => setV({ ...v, issue_date: e.target.value || null })} className={inputCls} /></Labeled>
            <Labeled label="Due date" htmlFor="id-due"><input id="id-due" type="date" value={v.due_date ?? ''} onChange={(e) => setV({ ...v, due_date: e.target.value || null })} className={inputCls} /></Labeled>
            <Labeled label="Currency" htmlFor="id-cur"><input id="id-cur" disabled={!draft} maxLength={3} value={v.currency ?? ''} onChange={(e) => setV({ ...v, currency: e.target.value.toUpperCase() })} className={inputCls} /></Labeled>
            <div />
            <Labeled label="Subtotal" htmlFor="id-sub"><input id="id-sub" disabled={!draft} inputMode="decimal" value={v.subtotal ?? ''} onChange={(e) => setV({ ...v, subtotal: e.target.value })} className={inputCls} /></Labeled>
            <Labeled label="Tax" htmlFor="id-tax"><input id="id-tax" disabled={!draft} inputMode="decimal" value={v.tax_amount ?? ''} onChange={(e) => setV({ ...v, tax_amount: e.target.value })} className={inputCls} /></Labeled>
            <Labeled label="Signed/original invoice document (optional)" htmlFor="id-doc" hint="A PDF is generated automatically. Attach an uploaded document (visibility Finance) only if you also need to share an original.">
              <select id="id-doc" value={v.invoice_document ?? ''} onChange={(e) => setV({ ...v, invoice_document: e.target.value ? Number(e.target.value) : null })} className={inputCls}>
                <option value="">None</option>
                {(docs.data?.results ?? []).filter((d) => d.visibility !== 'STAFF').map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}
              </select>
            </Labeled>
            <div className="sm:col-span-2"><Labeled label="Description (client-facing)" htmlFor="id-desc"><textarea id="id-desc" rows={3} value={v.description ?? ''} onChange={(e) => setV({ ...v, description: e.target.value })} className={inputCls} /></Labeled></div>
            <div className="sm:col-span-2"><Labeled label="Payment instructions (client-facing)" htmlFor="id-pay" hint="Bank details and reference to quote. Shown on the invoice page and PDF while a balance is due."><textarea id="id-pay" rows={3} value={v.payment_instructions ?? ''} onChange={(e) => setV({ ...v, payment_instructions: e.target.value })} className={inputCls} /></Labeled></div>
            <div className="sm:col-span-2"><Labeled label="Internal billing notes" htmlFor="id-notes" hint="Staff only."><textarea id="id-notes" rows={2} value={v.internal_notes ?? ''} onChange={(e) => setV({ ...v, internal_notes: e.target.value })} className={inputCls} /></Labeled></div>
          </div>
          <div className="mt-5 flex items-center justify-between">
            <p className="text-sm">Total <span className="font-semibold tabular-nums">{money(inv.total_amount, inv.currency)}</span> <span className="text-xs text-ink-3">(saved value)</span></p>
            <Button size="sm" loading={save.isPending} onClick={() => save.mutate()}>Save invoice</Button>
          </div>
        </Card>
        <div className="space-y-6">
          <Card className="p-6 text-sm">
            <h2 className="mb-3 font-semibold">Payments</h2>
            <dl className="mb-4 space-y-1">
              <div className="flex justify-between"><dt className="text-ink-3">Total</dt><dd className="tabular-nums">{money(inv.total_amount, inv.currency)}</dd></div>
              <div className="flex justify-between"><dt className="text-ink-3">Paid</dt><dd className="tabular-nums">{money(inv.amount_paid, inv.currency)}</dd></div>
              <div className="flex justify-between font-semibold"><dt>Balance</dt><dd className="tabular-nums">{money(inv.balance_due, inv.currency)}</dd></div>
            </dl>
            {inv.payments.length === 0 ? <p className="text-ink-2">No payments recorded.</p> : (
              <ul className="divide-y divide-line">
                {inv.payments.map((p) => (
                  <li key={p.id} className="py-2">
                    <div className="flex justify-between gap-2"><span>{formatDay(p.payment_date)} · {p.method_label}</span><span className="tabular-nums">{money(p.amount, inv.currency)}</span></div>
                    <p className="text-xs text-ink-3">{p.transaction_reference && `Ref ${p.transaction_reference} · `}recorded by {p.recorded_by?.name ?? '—'} <button type="button" className="ml-1 text-danger hover:underline" onClick={() => setRemovePay(p)}>Remove</button></p>
                  </li>
                ))}
              </ul>
            )}
            {payable ? (
              <div className="mt-4 space-y-3 border-t border-line pt-4">
                <p className="text-xs font-semibold tracking-wide text-ink-2 uppercase">Record a received payment</p>
                <div className="grid grid-cols-2 gap-3">
                  <Labeled label="Amount" htmlFor="pay-amt"><input id="pay-amt" inputMode="decimal" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} className={inputCls} /></Labeled>
                  <Labeled label="Date received" htmlFor="pay-date"><input id="pay-date" type="date" value={pay.payment_date} onChange={(e) => setPay({ ...pay, payment_date: e.target.value })} className={inputCls} /></Labeled>
                </div>
                <Labeled label="Method" htmlFor="pay-method"><select id="pay-method" value={pay.payment_method} onChange={(e) => setPay({ ...pay, payment_method: e.target.value })} className={inputCls}>{(opts.data?.payment_methods ?? []).map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select></Labeled>
                <Labeled label="Transaction reference" htmlFor="pay-ref"><input id="pay-ref" value={pay.transaction_reference} onChange={(e) => setPay({ ...pay, transaction_reference: e.target.value })} className={inputCls} /></Labeled>
                <Labeled label="Internal notes" htmlFor="pay-notes"><input id="pay-notes" value={pay.notes} onChange={(e) => setPay({ ...pay, notes: e.target.value })} className={inputCls} /></Labeled>
                <Button size="sm" className="w-full" loading={record.isPending} disabled={!pay.amount} onClick={() => record.mutate()}>Record payment</Button>
              </div>
            ) : <p className="mt-4 text-xs text-ink-3">{draft ? 'Issue the invoice before recording payments.' : 'This invoice does not accept payments.'}</p>}
          </Card>
        </div>
      </div>
      <ConfirmDialog
        open={!!confirm}
        tone={confirm === 'issue' ? 'primary' : 'danger'}
        title={confirm === 'issue' ? 'Issue this invoice?' : confirm === 'cancel' ? 'Cancel this invoice?' : 'Delete this draft?'}
        body={confirm === 'issue' ? 'The client’s owners and finance contacts will see it and be notified. Amounts are locked after issuing.' : confirm === 'cancel' ? 'The invoice stays visible to the client as cancelled. Recorded payments are kept.' : 'The draft is removed. This is recorded in the activity log.'}
        confirmLabel="Confirm"
        loading={action.isPending}
        onConfirm={() => confirm && action.mutate(confirm)}
        onClose={() => setConfirm(null)}
      />
      <Modal open={!!removePay} onClose={() => setRemovePay(null)} title="Remove a recorded payment" description="Only remove payments recorded by mistake. The removal and your reason are kept in the activity log.">
        <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Reason" className={inputCls} placeholder="Reason (required)" />
        <div className="mt-5 flex justify-end gap-2"><Button size="sm" variant="ghost" onClick={() => setRemovePay(null)}>Keep payment</Button><Button size="sm" variant="danger" disabled={!reason.trim()} loading={deletePayment.isPending} onClick={() => deletePayment.mutate()}>Remove payment</Button></div>
      </Modal>
    </>
  )
}
