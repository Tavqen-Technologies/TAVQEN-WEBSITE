import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'

import { Button } from '../../components/ui/Button'
import { Icon } from '../../components/ui/Icon'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { api } from '../../lib/api'
import type { Paginated } from '../../lib/types'
import { useClientAuth } from '../auth'
import type { ActivityItem, Approval, ClientDocument, ClientNotification, Invoice } from '../types'
import {
  ActivityList,
  DownloadLink,
  Empty,
  ErrorNote,
  Field,
  FilterChips,
  InfoRow,
  LoadError,
  Loading,
  Muted,
  PageTitle,
  ResponsiveTable,
  Section,
  StatTile,
  StatusPill,
  bytes,
  clientInputCls,
  clientSelectCls,
  docDownload,
  formatDay,
  formatWhen,
  friendlyError,
  invoicePdf,
  money,
  relativeTime,
} from '../ui'

// ---------------------------------------------------------------------------
// Documents
// ---------------------------------------------------------------------------

const DOC_CATEGORIES = [
  ['', 'All categories'], ['PROPOSAL', 'Proposals'], ['CONTRACT', 'Contracts'], ['INVOICE', 'Invoices'], ['RECEIPT', 'Receipts'],
  ['PROJECT', 'Project documents'], ['DESIGN', 'Designs'], ['DELIVERABLE', 'Deliverables'], ['OTHER', 'Other'],
]

function fileKind(name: string) {
  const ext = name.split('.').pop()?.toUpperCase() ?? ''
  return ext.length <= 4 ? ext : 'FILE'
}

export function DocumentsPage() {
  const { session } = useClientAuth()
  const [category, setCategory] = useState('')
  const [search, setSearch] = useState('')
  const q = useQuery({
    queryKey: ['client', 'documents', session?.organization.id, category, search],
    queryFn: () => api.get<Paginated<ClientDocument>>('/client/documents/', { category, search, page_size: 100 }),
  })
  return (
    <>
      <PageTitle title="Documents" description="Files Tavqen has shared with you. Downloads are private to your account and only the latest version is shown." />
      <div className="mb-4 flex flex-col gap-2.5 sm:flex-row">
        <div className="relative sm:w-72">
          <Icon name="search" size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-3" />
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search documents" aria-label="Search documents" className={`${clientSelectCls} w-full pl-9`} />
        </div>
        <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category" className={clientSelectCls}>
          {DOC_CATEGORIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </div>
      {q.isLoading ? (
        <Loading label="Loading documents" />
      ) : q.isError ? (
        <LoadError what="documents" onRetry={() => q.refetch()} />
      ) : q.data!.results.length === 0 ? (
        <Empty title={search || category ? 'No documents match.' : 'No documents here yet.'} body="Proposals, contracts, designs and deliverables will appear here when Tavqen shares them with you." icon="file" />
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line bg-paper">
          {q.data!.results.map((d) => (
            <li key={d.id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:px-5">
              <span className="hidden size-10 shrink-0 items-center justify-center rounded-lg bg-ice text-[0.625rem] font-bold tracking-wide text-accent sm:flex" aria-hidden="true">{fileKind(d.original_filename)}</span>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 font-medium text-ink">
                  {d.title}
                  {d.version_number > 1 && <span className="rounded-full bg-mist px-2 py-0.5 text-[0.6875rem] font-medium text-ink-2">v{d.version_number}</span>}
                </p>
                <p className="mt-0.5 text-xs text-ink-3">
                  {d.category_label}{d.project ? ` · ${d.project.project_name}` : ' · Organization'} · {bytes(d.size_bytes)} · {d.version_number > 1 ? 'Updated' : 'Shared'} {formatDay(d.uploaded_at)} by {d.uploaded_by_name}
                </p>
                {d.description && <p className="mt-1 line-clamp-2 text-sm text-ink-2">{d.description}</p>}
              </div>
              <DownloadLink href={docDownload(d.id)} />
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

// ---------------------------------------------------------------------------
// Approvals
// ---------------------------------------------------------------------------

function RespondDialog({ approval, decision, onClose }: { approval: Approval; decision: 'approve' | 'reject'; onClose: () => void }) {
  const qc = useQueryClient()
  const toast = useToast()
  const [comment, setComment] = useState('')
  const respond = useMutation({
    mutationFn: () => api.post(`/client/approvals/${approval.id}/respond/`, { decision, comment }),
    onSuccess: () => {
      toast.success(decision === 'approve' ? 'Approved' : 'Changes requested', 'Tavqen has been notified.')
      qc.invalidateQueries({ queryKey: ['client'] })
      onClose()
    },
  })
  return (
    <Modal open onClose={onClose} title={decision === 'approve' ? `Approve “${approval.title}”?` : `Request changes to “${approval.title}”`} description="Your decision is recorded with your name, the time and the document version, and cannot be changed afterwards.">
      {respond.isError && <ErrorNote>{friendlyError(respond.error)}</ErrorNote>}
      {approval.document && <p className="mb-4 rounded-lg bg-mist px-3.5 py-2.5 text-xs text-ink-2">Deciding on <span className="font-medium text-ink">{approval.document.title}</span> (version {approval.document.version_number}).</p>}
      <Field label={decision === 'approve' ? 'Comment (optional)' : 'What needs to change?'} htmlFor="ap-comment">
        <textarea id="ap-comment" rows={4} value={comment} onChange={(e) => setComment(e.target.value)} className={clientInputCls} />
      </Field>
      <div className="mt-5 flex justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={onClose}>Cancel</Button>
        <Button size="sm" variant={decision === 'approve' ? 'primary' : 'danger'} loading={respond.isPending} disabled={decision === 'reject' && !comment.trim()} onClick={() => respond.mutate()}>
          {decision === 'approve' ? 'Approve' : 'Request changes'}
        </Button>
      </div>
    </Modal>
  )
}

function ApprovalCard({ a, focused, onAct }: { a: Approval; focused: boolean; onAct: (d: 'approve' | 'reject') => void }) {
  return (
    <li id={`approval-${a.id}`} className={`scroll-mt-24 rounded-xl border bg-paper p-5 transition-shadow ${focused ? 'border-accent ring-[3px] ring-cyan/25' : 'border-line'}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs text-ink-3">{a.type_label} · <Link to={`/client/projects/${a.project.id}`} className="hover:text-accent">{a.project.project_name}</Link>{a.round > 1 ? ` · Revision ${a.round}` : ''}</p>
          <p className="mt-0.5 font-display font-semibold text-ink">{a.title}</p>
        </div>
        <StatusPill status={a.status} label={a.status_label} />
      </div>
      {a.description && <p className="mt-2 text-sm whitespace-pre-line text-ink-2">{a.description}</p>}
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink-3">
        <span>Requested {formatDay(a.requested_at)} by {a.requested_by_name}</span>
        {a.due_date && a.status === 'PENDING' && <span className="font-medium text-ink-2">Please respond by {formatDay(a.due_date)}</span>}
        {a.milestone && <span>Milestone: {a.milestone.title}</span>}
      </div>
      {a.document && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-mist px-3.5 py-2.5">
          <span className="min-w-0 text-sm">
            <span className="flex items-center gap-1.5 font-medium text-ink"><Icon name="file" size={14} /> <span className="truncate">{a.document.title}</span></span>
            <span className="text-xs text-ink-3">Version {a.document.version_number} · {a.document.original_filename}</span>
          </span>
          <DownloadLink variant="text" href={docDownload(a.document.id)}>Review file</DownloadLink>
        </div>
      )}
      {a.history.length > 0 && (
        <div className="mt-4">
          <p className="text-xs font-semibold tracking-wide text-ink-2 uppercase">Decision history</p>
          <ol className="mt-2 space-y-2">
            {a.history.map((h) => (
              <li key={h.id} className="flex gap-2.5 text-sm">
                <span className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full ${h.decision === 'APPROVED' ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger'}`} aria-hidden="true">
                  <Icon name={h.decision === 'APPROVED' ? 'check' : 'close'} size={11} strokeWidth={2.4} />
                </span>
                <span className="min-w-0 text-ink-2">
                  <span className="font-medium text-ink">{h.decision_label}</span> by {h.responded_by_name} · {formatWhen(h.created_at)}
                  {h.document_version ? ` · on version ${h.document_version}` : ''}
                  {h.comment && <span className="mt-0.5 block whitespace-pre-line text-ink-2">“{h.comment}”</span>}
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}
      {a.status === 'REJECTED' && <p className="mt-3 text-xs text-ink-3">Tavqen is working on your requested changes and will send it back for approval.</p>}
      {a.can_respond && (
        <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
          <Button size="sm" onClick={() => onAct('approve')}>Approve</Button>
          <Button size="sm" variant="secondary" onClick={() => onAct('reject')}>Request changes</Button>
        </div>
      )}
      {a.status === 'PENDING' && !a.can_respond && <p className="mt-3 text-xs text-ink-3">Your role can view this request; an owner or project manager can respond.</p>}
    </li>
  )
}

export function ApprovalsPage() {
  const { session } = useClientAuth()
  const [params] = useSearchParams()
  const focus = Number(params.get('focus')) || null
  const [status, setStatus] = useState(params.get('status') ?? (focus ? '' : 'PENDING'))
  const [acting, setActing] = useState<{ approval: Approval; decision: 'approve' | 'reject' } | null>(null)
  const q = useQuery({
    queryKey: ['client', 'approvals', session?.organization.id, status],
    queryFn: () => api.get<Paginated<Approval>>('/client/approvals/', { status, page_size: 100 }),
  })
  useEffect(() => {
    if (focus && q.data) document.getElementById(`approval-${focus}`)?.scrollIntoView?.({ block: 'start' })
  }, [focus, q.data])
  return (
    <>
      <PageTitle title="Approvals" description="Designs, documents and deliverables Tavqen has asked you to sign off. Every decision is kept in the history." />
      <div className="mb-5">
        <FilterChips label="Filter approvals" value={status} onChange={setStatus} options={[{ value: 'PENDING', label: 'Waiting for decision' }, { value: 'REJECTED', label: 'Changes requested' }, { value: 'APPROVED', label: 'Approved' }, { value: '', label: 'All' }]} />
      </div>
      {q.isLoading ? (
        <Loading label="Loading approvals" />
      ) : q.isError ? (
        <LoadError what="approvals" onRetry={() => q.refetch()} />
      ) : q.data!.results.length === 0 ? (
        <Empty title={status === 'PENDING' ? 'Nothing is waiting for your approval.' : 'No approvals here.'} body="When Tavqen needs your sign-off on a design or deliverable, it will appear here." icon="check" />
      ) : (
        <ul className="space-y-4">
          {q.data!.results.map((a) => <ApprovalCard key={a.id} a={a} focused={a.id === focus} onAct={(decision) => setActing({ approval: a, decision })} />)}
        </ul>
      )}
      {acting && <RespondDialog approval={acting.approval} decision={acting.decision} onClose={() => setActing(null)} />}
    </>
  )
}

// ---------------------------------------------------------------------------
// Invoices
// ---------------------------------------------------------------------------

function invoiceState(i: Invoice) {
  if (i.is_overdue) return { status: 'OVERDUE', label: 'Overdue' }
  return { status: i.status, label: i.status_label }
}

function NoInvoiceAccess() {
  return (
    <>
      <PageTitle title="Invoices" />
      <Empty title="Invoices aren’t part of your role." body="Organization owners and finance contacts can see invoices. Ask your organization owner if you need access." icon="invoice" />
    </>
  )
}

export function InvoicesPage() {
  const { session, can } = useClientAuth()
  const [filter, setFilter] = useState<'' | 'unpaid' | 'PAID'>('')
  const q = useQuery({
    queryKey: ['client', 'invoices', session?.organization.id],
    queryFn: () => api.get<Paginated<Invoice>>('/client/invoices/', { page_size: 100 }),
    enabled: can('view_invoices'),
  })
  if (!can('view_invoices')) return <NoInvoiceAccess />
  const all = q.data?.results ?? []
  const unpaid = all.filter((i) => ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'].includes(i.status))
  const rows = filter === 'unpaid' ? unpaid : filter === 'PAID' ? all.filter((i) => i.status === 'PAID') : all
  const byCurrency = unpaid.reduce<Record<string, number>>((acc, i) => ({ ...acc, [i.currency]: (acc[i.currency] ?? 0) + Number(i.balance_due) }), {})
  const overdue = unpaid.filter((i) => i.is_overdue)
  return (
    <>
      <PageTitle title="Invoices" description="Invoices issued by Tavqen and the payments we have recorded. Payments are made outside the portal — see each invoice for how to pay." />
      {q.isLoading ? (
        <Loading label="Loading invoices" />
      ) : q.isError ? (
        <LoadError what="invoices" onRetry={() => q.refetch()} />
      ) : all.length === 0 ? (
        <Empty title="No invoices yet." body="Invoices will appear here when Tavqen issues them." icon="invoice" />
      ) : (
        <>
          <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3 [&>*:first-child]:col-span-2 sm:[&>*:first-child]:col-span-1">
            <StatTile label="Outstanding" icon="invoice" value={Object.keys(byCurrency).length ? Object.entries(byCurrency).map(([c, v]) => money(v.toFixed(2), c)).join(' + ') : 'Nothing due'} hint={`${unpaid.length} unpaid invoice${unpaid.length === 1 ? '' : 's'}`} />
            <StatTile label="Overdue" icon="alert" tone={overdue.length ? 'attention' : 'default'} value={overdue.length} hint={overdue.length ? 'Past their due date' : 'Nothing overdue'} />
            <StatTile label="Invoices" icon="file" value={all.length} hint={`${all.filter((i) => i.status === 'PAID').length} paid`} />
          </div>
          {overdue.length > 0 && (
            <p className="mb-5 flex gap-2.5 rounded-xl border border-danger/25 bg-danger-soft px-4 py-3 text-sm text-ink">
              <Icon name="alert" size={17} className="mt-0.5 shrink-0 text-danger" />
              <span>{overdue.length === 1 ? 'One invoice is' : `${overdue.length} invoices are`} past the due date. If you have already paid, Tavqen will update the status once the payment is received. <Link to="/client/support?new=1&category=BILLING" className="font-medium text-accent hover:underline">Contact billing</Link></span>
            </p>
          )}
          <div className="mb-4"><FilterChips label="Filter invoices" value={filter} onChange={setFilter} options={[{ value: '', label: 'All' }, { value: 'unpaid', label: 'Unpaid' }, { value: 'PAID', label: 'Paid' }]} /></div>
          {rows.length === 0 ? (
            <Empty compact title="No invoices in this view." icon="invoice" />
          ) : (
            <ResponsiveTable
              minWidth={760}
              head={<tr><th className="px-4 py-3 font-medium">Invoice</th><th className="px-4 py-3 font-medium">Issued</th><th className="px-4 py-3 font-medium">Due</th><th className="px-4 py-3 text-right font-medium">Total</th><th className="px-4 py-3 text-right font-medium">Balance</th><th className="px-4 py-3 font-medium">Status</th></tr>}
              cards={rows.map((i) => {
                const st = invoiceState(i)
                return (
                  <li key={i.id}>
                    <Link to={`/client/invoices/${i.id}`} className="block rounded-xl border border-line bg-paper p-4 hover:border-line-strong">
                      <div className="flex items-start justify-between gap-3">
                        <span><span className="font-medium text-ink">{i.invoice_number}</span>{i.project && <span className="block text-xs text-ink-3">{i.project.project_name}</span>}</span>
                        <StatusPill status={st.status} label={st.label} />
                      </div>
                      <div className="mt-3 flex items-end justify-between gap-3 text-xs">
                        <span className={i.is_overdue ? 'font-medium text-danger' : 'text-ink-3'}>{i.due_date ? `Due ${formatDay(i.due_date)}` : 'No due date'}</span>
                        <span className="text-right"><span className="block text-ink-3">Balance</span><span className="text-base font-semibold text-ink tabular-nums">{money(i.balance_due, i.currency)}</span></span>
                      </div>
                    </Link>
                  </li>
                )
              })}
            >
              {rows.map((i) => {
                const st = invoiceState(i)
                return (
                  <tr key={i.id} className="border-t border-line hover:bg-mist/60">
                    <td className="px-4 py-3"><Link to={`/client/invoices/${i.id}`} className="font-medium text-ink hover:text-accent">{i.invoice_number}</Link>{i.project && <p className="text-xs text-ink-3">{i.project.project_name}</p>}</td>
                    <td className="px-4 py-3 text-ink-2">{formatDay(i.issue_date)}</td>
                    <td className={`px-4 py-3 ${i.is_overdue ? 'font-medium text-danger' : 'text-ink-2'}`}>{formatDay(i.due_date)}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{money(i.total_amount, i.currency)}</td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums">{money(i.balance_due, i.currency)}</td>
                    <td className="px-4 py-3"><StatusPill status={st.status} label={st.label} /></td>
                  </tr>
                )
              })}
            </ResponsiveTable>
          )}
        </>
      )}
    </>
  )
}

export function InvoiceDetailPage() {
  const { invoiceId } = useParams()
  const { can } = useClientAuth()
  const q = useQuery({ queryKey: ['client', 'invoice', invoiceId], queryFn: () => api.get<Invoice>(`/client/invoices/${invoiceId}/`), enabled: can('view_invoices') })
  if (!can('view_invoices')) return <NoInvoiceAccess />
  if (q.isLoading) return <Loading label="Loading invoice" />
  if (q.isError || !q.data)
    return (
      <>
        <PageTitle title="Invoice" crumbs={[{ to: '/client/invoices', label: 'Invoices' }]} />
        <LoadError what="invoice" onRetry={() => q.refetch()} />
      </>
    )
  const i = q.data
  const st = invoiceState(i)
  const unpaid = Number(i.balance_due) > 0 && i.status !== 'CANCELLED'
  return (
    <>
      <PageTitle
        title={`Invoice ${i.invoice_number}`}
        crumbs={[{ to: '/client/invoices', label: 'Invoices' }]}
        meta={<StatusPill status={st.status} label={st.label} />}
        actions={
          <>
            <DownloadLink href={invoicePdf(i.id)}>Download PDF</DownloadLink>
            {i.document && <DownloadLink href={docDownload(i.document.id)}>Original document</DownloadLink>}
          </>
        }
      />
      {i.is_overdue && (
        <p className="mb-5 flex gap-2.5 rounded-xl border border-danger/25 bg-danger-soft px-4 py-3 text-sm text-ink">
          <Icon name="alert" size={17} className="mt-0.5 shrink-0 text-danger" />
          <span>This invoice was due on {formatDay(i.due_date)} ({i.days_overdue} day{i.days_overdue === 1 ? '' : 's'} ago) and still has {money(i.balance_due, i.currency)} outstanding. If you have already paid, the status updates once Tavqen records the payment.</span>
        </p>
      )}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <Section title="Summary">
            <div className="grid gap-4 sm:grid-cols-2">
              <dl className="divide-y divide-line">
                <InfoRow label="Invoice date">{formatDay(i.issue_date)}</InfoRow>
                <InfoRow label="Due date"><span className={i.is_overdue ? 'font-medium text-danger' : ''}>{formatDay(i.due_date, 'No due date')}</span></InfoRow>
                <InfoRow label="Project">{i.project ? <Link to={`/client/projects/${i.project.id}`} className="text-accent hover:underline">{i.project.project_name}</Link> : 'Organization'}</InfoRow>
                <InfoRow label="Currency">{i.currency}</InfoRow>
              </dl>
              <dl className="rounded-lg bg-mist px-4 py-2">
                <InfoRow label="Subtotal"><span className="tabular-nums">{money(i.subtotal, i.currency)}</span></InfoRow>
                <InfoRow label="Tax"><span className="tabular-nums">{money(i.tax_amount, i.currency)}</span></InfoRow>
                <InfoRow label="Total"><span className="font-semibold tabular-nums">{money(i.total_amount, i.currency)}</span></InfoRow>
                <InfoRow label="Paid"><span className="tabular-nums">{money(i.amount_paid, i.currency)}</span></InfoRow>
                <div className="mt-1 flex items-center justify-between border-t border-line-strong pt-3 pb-1 text-sm">
                  <span className="font-medium text-ink">Balance due</span>
                  <span className="font-display text-lg font-semibold tabular-nums text-ink">{money(i.balance_due, i.currency)}</span>
                </div>
              </dl>
            </div>
            {i.description && <p className="mt-5 border-t border-line pt-4 text-sm whitespace-pre-line text-ink-2">{i.description}</p>}
          </Section>
          <Section title="Payment history">
            {i.payments.length === 0 ? (
              <Muted>No payments have been recorded for this invoice yet.</Muted>
            ) : (
              <ul className="divide-y divide-line text-sm">
                {i.payments.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                    <span><span className="font-medium text-ink">{formatDay(p.payment_date)}</span><span className="block text-xs text-ink-3">{p.method_label}{p.transaction_reference ? ` · ref ${p.transaction_reference}` : ''}</span></span>
                    <span className="font-medium tabular-nums">{money(p.amount, i.currency)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>
        <div className="min-w-0 space-y-6">
          {unpaid && (
            <Section title="How to pay">
              {i.payment_instructions ? (
                <p className="text-sm leading-relaxed whitespace-pre-line text-ink-2">{i.payment_instructions}</p>
              ) : (
                <Muted>Payment details haven’t been added to this invoice. Contact Tavqen billing and we’ll send them.</Muted>
              )}
              <p className="mt-4 text-xs text-ink-3">Payments are made outside the portal. Quote {i.invoice_number} as the reference.</p>
            </Section>
          )}
          <Section title="Questions?">
            <p className="text-sm text-ink-2">Something unclear on this invoice? Our billing team will help.</p>
            <Link to="/client/support?new=1&category=BILLING" className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:underline"><Icon name="chat" size={14} /> Contact billing support</Link>
          </Section>
        </div>
      </div>
    </>
  )
}

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

const NOTE_ICON: Record<string, string> = {
  project_update: 'chat', milestone_changed: 'check', document_shared: 'file', approval_requested: 'alert', approval_decision: 'check', approval_due: 'clock',
  invoice_issued: 'invoice', payment_recorded: 'invoice', invoice_due: 'clock', invoice_overdue: 'alert', support_response: 'mail', member_joined: 'users',
}

export function NotificationsPage() {
  const { session, refresh } = useClientAuth()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [unread, setUnread] = useState<'' | 'unread'>('')
  const key = ['client', 'notifications', session?.organization.id, unread]
  const q = useQuery({ queryKey: key, queryFn: () => api.get<Paginated<ClientNotification>>('/client/notifications/', { unread: unread ? 1 : undefined, page_size: 100 }) })
  const markAll = useMutation({
    mutationFn: () => api.post('/client/notifications/read-all/'),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['client', 'notifications'] })
      refresh()
    },
  })
  const open = async (n: ClientNotification) => {
    if (!n.read) {
      await api.post(`/client/notifications/${n.id}/read/`)
      qc.invalidateQueries({ queryKey: ['client', 'notifications'] })
      refresh()
    }
    if (n.link.startsWith('/client/')) navigate(n.link)
  }
  const hasUnread = (session?.unread_notifications ?? 0) > 0
  return (
    <>
      <PageTitle
        title="Notifications"
        description="News about your projects, approvals, support requests and invoices."
        actions={<Button size="sm" variant="secondary" onClick={() => markAll.mutate()} loading={markAll.isPending} disabled={!hasUnread}>Mark all as read</Button>}
      />
      <div className="mb-4"><FilterChips label="Filter notifications" value={unread} onChange={setUnread} options={[{ value: '', label: 'All' }, { value: 'unread', label: `Unread${hasUnread ? ` (${session?.unread_notifications})` : ''}` }]} /></div>
      {q.isLoading ? (
        <Loading label="Loading notifications" />
      ) : q.isError ? (
        <LoadError what="notifications" onRetry={() => q.refetch()} />
      ) : q.data!.results.length === 0 ? (
        <Empty title="You’re all caught up." body="We’ll let you know here when there’s news about your projects, approvals, support or invoices." icon="bell" />
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-paper">
          {q.data!.results.map((n) => (
            <li key={n.id}>
              <button type="button" onClick={() => open(n)} className={`flex w-full items-start gap-3.5 px-4 py-4 text-left transition-colors hover:bg-mist sm:px-5 ${n.read ? '' : 'bg-ice/40'}`}>
                <span className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${n.read ? 'bg-mist text-ink-3' : 'bg-ice text-accent'}`}>
                  <Icon name={NOTE_ICON[n.kind] ?? 'bell'} size={16} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block text-sm ${n.read ? 'text-ink-2' : 'font-semibold text-ink'}`}>{n.title}</span>
                  {n.body && <span className="block text-sm text-ink-2">{n.body}</span>}
                  <span className="text-xs text-ink-3" title={formatWhen(n.created_at)}>{relativeTime(n.created_at)}</span>
                </span>
                {!n.read && <span className="mt-2 size-2 shrink-0 rounded-full bg-accent" aria-label="Unread" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

// ---------------------------------------------------------------------------
// Activity
// ---------------------------------------------------------------------------

export function ActivityPage() {
  const { session } = useClientAuth()
  const q = useQuery({
    queryKey: ['client', 'activity', session?.organization.id],
    queryFn: () => api.get<{ results: ActivityItem[] }>('/client/activity/', { limit: 100 }),
  })
  return (
    <>
      <PageTitle title="Activity" description="What has happened recently across the projects, documents, approvals, support and invoices you can see." />
      {q.isLoading ? (
        <Loading label="Loading activity" />
      ) : q.isError ? (
        <LoadError what="activity" onRetry={() => q.refetch()} />
      ) : q.data!.results.length === 0 ? (
        <Empty title="No activity yet." body="Project updates, shared documents, approvals and replies from Tavqen will appear here." icon="activity" />
      ) : (
        <Section>
          <ActivityList items={q.data!.results} />
        </Section>
      )}
    </>
  )
}
