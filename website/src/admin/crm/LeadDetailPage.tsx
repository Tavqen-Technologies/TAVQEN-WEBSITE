import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'

import { Button } from '../../components/ui/Button'
import { TabPanel, Tabs } from '../../components/ui/Disclosure'
import { ConfirmDialog, Modal } from '../../components/ui/Modal'
import { ErrorState, Spinner } from '../../components/ui/States'
import { useToast } from '../../components/ui/Toast'
import { api } from '../../lib/api'
import type { Paginated } from '../../lib/types'
import { useCan } from '../auth'
import { inputCls } from '../fields'
import { PageHeader, errorMessage } from '../ui'
import { CreateProposalModal, ProposalStatusBadge, type ProposalRow } from '../proposals/shared'
import { FollowUpCloseModal, FollowUpModal } from './FollowUpModal'
import { AssignModal, EMPTY_LEAD, LeadFields, leadPayload, type LeadFormValues } from './LeadsPage'
import {
  BucketBadge,
  Dl,
  FieldMessage,
  Labeled,
  LeadStatusBadge,
  PriorityBadge,
  Section,
  fieldError,
  formatDay,
  formatWhen,
  money,
  useCrmOptions,
  type Activity,
  type AssignmentRow,
  type FollowUp,
  type LeadDetail,
  type StatusChange,
} from './shared'

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'timeline', label: 'Activity timeline' },
  { id: 'follow-ups', label: 'Follow-ups' },
  { id: 'proposals', label: 'Proposals' },
  { id: 'history', label: 'Status & assignment history' },
  { id: 'onboarding', label: 'Client onboarding' },
]

export function LeadDetailPage() {
  const { id } = useParams()
  const toast = useToast()
  const qc = useQueryClient()
  const allowed = useCan()
  // Onboarding needs Client Management access; the Proposals tab needs proposal access.
  const tabs = TABS.filter((t) => (t.id !== 'onboarding' || allowed('client_organizations.view')) && (t.id !== 'proposals' || allowed('proposals.view')))
  const [tab, setTab] = useState(() => (typeof window !== 'undefined' && TABS.some((t) => `#${t.id}` === window.location.hash) ? window.location.hash.slice(1) : 'overview'))
  const [dialog, setDialog] = useState<'' | 'status' | 'assign' | 'edit' | 'archive' | 'proposal' | 'follow-up'>('')
  const lead = useQuery({ queryKey: ['admin', 'crm', 'lead', id], queryFn: () => api.get<LeadDetail>(`/admin/crm/leads/${id}/`) })
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin', 'crm'] })
  const archive = useMutation({
    mutationFn: (restore: boolean) => api.post<LeadDetail>(`/admin/crm/leads/${id}/${restore ? 'unarchive' : 'archive'}/`, {}),
    onSuccess: (d) => {
      toast.success(d.archived_at ? 'Lead archived' : 'Lead restored')
      setDialog('')
      refresh()
    },
    onError: (e) => toast.error('Could not update the lead', errorMessage(e)),
  })

  if (lead.isLoading) return <Spinner label="Loading lead" />
  if (lead.isError || !lead.data) return <ErrorState body={errorMessage(lead.error)} onRetry={() => lead.refetch()} />
  const l = lead.data
  const archived = !!l.archived_at

  return (
    <>
      <PageHeader
        back={<Link to="/admin/crm/leads" className="mb-2 inline-block text-xs font-medium text-accent hover:underline">← All leads</Link>}
        title={l.contact_name}
        description={`${l.lead_number}${l.company_name ? ` · ${l.company_name}` : ''} · ${l.source_label}${l.inquiry ? ` (${l.inquiry.reference})` : ''}`}
        actions={
          !allowed('leads.edit') ? undefined : archived ? (
            <Button size="sm" variant="secondary" loading={archive.isPending} onClick={() => archive.mutate(true)}>Restore from archive</Button>
          ) : (
            <>
              <Button size="sm" onClick={() => setDialog('status')} disabled={!l.allowed_transitions.length}>Change status</Button>
              <Button size="sm" variant="secondary" onClick={() => setDialog('assign')}>{l.assigned_to ? 'Reassign' : 'Assign'}</Button>
              <Button size="sm" variant="secondary" onClick={() => setDialog('edit')}>Edit details</Button>
              {allowed('proposals.create') && <Button size="sm" variant="secondary" onClick={() => setDialog('proposal')}>New proposal</Button>}
              <Button size="sm" variant="ghost" onClick={() => setDialog('archive')}>Archive</Button>
            </>
          )
        }
      />
      <div className="mb-5 flex flex-wrap items-center gap-2.5">
        <LeadStatusBadge status={l.status} label={l.status_label} />
        <PriorityBadge priority={l.priority} label={l.priority_label} />
        <span className="text-xs text-ink-2">Assigned: <strong className="font-medium text-ink">{l.assigned_to?.name ?? 'Unassigned'}</strong></span>
        {l.next_follow_up_at && <span className="text-xs text-ink-2">Next follow-up: <strong className="font-medium text-ink">{formatWhen(l.next_follow_up_at)}</strong></span>}
        {archived && <span className="rounded-full bg-mist px-2.5 py-1 text-xs text-ink-2">Archived {formatDay(l.archived_at)}{l.archived_by ? ` by ${l.archived_by.name}` : ''}</span>}
      </div>
      {l.status === 'WON' && !l.organization && allowed('client_organizations.view') && (
        <div role="status" className="mb-5 rounded-xl border border-success/25 bg-success-soft px-5 py-4 text-sm">
          <p className="font-medium text-ink">This lead is won. Onboarding is a manual step.</p>
          <p className="mt-1 text-ink-2">Confirm the engagement, then link or create the client organization. No account, organization or invitation was created automatically.</p>
          <button type="button" className="mt-2 text-sm font-medium text-accent hover:underline" onClick={() => setTab('onboarding')}>Open client onboarding</button>
        </div>
      )}

      <Tabs items={tabs} value={tab} onChange={setTab} label="Lead sections" className="mb-5" />
      <TabPanel id={tab}>
        {tab === 'overview' && <OverviewTab l={l} />}
        {tab === 'timeline' && <TimelineTab lead={l} />}
        {tab === 'follow-ups' && <FollowUpsTab lead={l} />}
        {tab === 'proposals' && <ProposalsTab lead={l} onCreate={() => setDialog('proposal')} />}
        {tab === 'history' && <HistoryTab lead={l} />}
        {tab === 'onboarding' && <OnboardingTab lead={l} />}
      </TabPanel>

      <StatusModal lead={dialog === 'status' ? l : null} onClose={() => setDialog('')} />
      <AssignModal lead={dialog === 'assign' ? l : null} onClose={() => setDialog('')} />
      <EditModal lead={dialog === 'edit' ? l : null} onClose={() => setDialog('')} />
      <CreateProposalModal open={dialog === 'proposal'} onClose={() => setDialog('')} leadId={l.id} leadLabel={`${l.contact_name}${l.company_name ? ` (${l.company_name})` : ''}`} />
      <ArchiveDialog open={dialog === 'archive'} loading={archive.isPending} onClose={() => setDialog('')} onConfirm={() => archive.mutate(false)} />
    </>
  )
}

function ArchiveDialog({ open, loading, onClose, onConfirm }: { open: boolean; loading: boolean; onClose: () => void; onConfirm: () => void }) {
  return (
    <ConfirmDialog
      open={open}
      title="Archive this lead?"
      body="Archived leads disappear from lists and the overview but keep their full history, follow-ups and proposals. You can restore them at any time."
      confirmLabel="Archive lead"
      loading={loading}
      onConfirm={onConfirm}
      onClose={onClose}
    />
  )
}

function OverviewTab({ l }: { l: LeadDetail }) {
  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <div className="space-y-5 lg:col-span-2">
        <Section title="Inquiry and project">
          <Dl items={[
            ['Subject', l.subject],
            ['Service interest', l.service_interest_label],
            ['Budget range', l.budget_range],
            ['Expected timeline', l.timeline],
          ]} />
          <div className="mt-4">
            <p className="text-xs text-ink-3">Project description</p>
            <p className="mt-1 whitespace-pre-line text-sm text-ink">{l.description || '—'}</p>
          </div>
          {l.inquiry && (
            <div className="mt-4 rounded-lg bg-mist px-4 py-3 text-xs text-ink-2">
              Created from website inquiry <Link to={`/admin/inquiries/${l.inquiry.id}`} className="font-medium text-accent hover:underline">{l.inquiry.reference}</Link> ({l.inquiry.inquiry_type_label}), received {formatWhen(l.inquiry.received_at)}. Preferred contact: {l.inquiry.preferred_contact}.
              {l.inquiry.reference_url && <> Reference: <a href={l.inquiry.reference_url} target="_blank" rel="noopener noreferrer nofollow" className="break-all text-accent hover:underline">{l.inquiry.reference_url}</a></>}
            </div>
          )}
        </Section>
        {(l.status === 'WON' || l.status === 'LOST') && (
          <Section title={l.status === 'WON' ? 'Won' : 'Lost'}>
            <Dl items={[[l.status === 'WON' ? 'Won on' : 'Lost on', formatWhen(l.won_at ?? l.lost_at)], ['Reason', l.outcome_reason]]} />
          </Section>
        )}
      </div>
      <div className="space-y-5">
        <Section title="Contact">
          <Dl items={[
            ['Email', <a key="e" href={`mailto:${l.email}`} className="text-accent hover:underline">{l.email}</a>],
            ['Phone', l.phone ? <a key="p" href={`tel:${l.phone}`} className="hover:text-accent">{l.phone}</a> : ''],
            ['Company', l.company_name],
            ['Website', l.website ? <a key="w" href={l.website} target="_blank" rel="noopener noreferrer nofollow" className="break-all text-accent hover:underline">{l.website}</a> : ''],
          ]} />
        </Section>
        <Section title="Record">
          <Dl items={[
            ['Lead number', l.lead_number],
            ['Source', l.source_label],
            ['Created', formatWhen(l.created_at)],
            ['Created by', l.created_by?.name ?? (l.inquiry ? 'Website inquiry' : '')],
            ['Last contacted', formatWhen(l.last_contacted_at)],
            ['Last activity', formatWhen(l.last_activity_at)],
            ['Client organization', l.organization ? <Link key="o" to={`/admin/clients/organizations/${l.organization.id}`} className="text-accent hover:underline">{l.organization.name}</Link> : 'Not linked'],
          ]} />
        </Section>
      </div>
    </div>
  )
}

function StatusModal({ lead, onClose }: { lead: LeadDetail | null; onClose: () => void }) {
  const toast = useToast()
  const qc = useQueryClient()
  const [to, setTo] = useState('')
  const [reason, setReason] = useState('')
  useEffect(() => {
    setTo(lead?.allowed_transitions[0]?.value ?? '')
    setReason('')
  }, [lead])
  const reopening = lead?.status === 'WON' || lead?.status === 'LOST'
  const m = useMutation({
    mutationFn: () => api.post<LeadDetail>(`/admin/crm/leads/${lead!.id}/transition/`, { to_status: to, reason }),
    onSuccess: (d) => {
      toast.success(`Status changed to ${d.status_label}`)
      qc.invalidateQueries({ queryKey: ['admin', 'crm'] })
      onClose()
    },
    onError: (e) => toast.error('Could not change the status', errorMessage(e)),
  })
  const target = lead?.allowed_transitions.find((t) => t.value === to)
  return (
    <Modal
      open={!!lead}
      onClose={onClose}
      title="Change status"
      description={reopening ? `This lead is ${lead?.status_label.toLowerCase()}. Reopening it requires a reason; the earlier outcome stays in the history.` : 'Only the next valid stages are offered. Every change is recorded.'}
      size="sm"
      footer={<><Button variant="secondary" size="sm" onClick={onClose}>Cancel</Button><Button size="sm" loading={m.isPending} disabled={!to || (reopening && !reason.trim())} onClick={() => m.mutate()}>Save</Button></>}
    >
      <div className="space-y-4">
        <Labeled label="New status" htmlFor="st-to">
          <select id="st-to" value={to} onChange={(e) => setTo(e.target.value)} className={inputCls}>
            {lead?.allowed_transitions.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
          <FieldMessage error={fieldError(m.error, 'to_status')} />
        </Labeled>
        <Labeled label={reopening ? 'Reason (required)' : to === 'WON' || to === 'LOST' ? 'Reason (optional)' : 'Note (optional)'} htmlFor="st-reason">
          <textarea id="st-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} className={inputCls} aria-invalid={!!fieldError(m.error, 'reason')} />
          <FieldMessage error={fieldError(m.error, 'reason')} />
        </Labeled>
        {target?.value === 'WON' && <p className="rounded-lg bg-mist px-3 py-2 text-xs text-ink-2">Marking a lead won does not create a client account, organization or invitation. Onboarding stays manual.</p>}
      </div>
    </Modal>
  )
}

function toForm(l: LeadDetail): LeadFormValues {
  return { ...EMPTY_LEAD, contact_name: l.contact_name, email: l.email, phone: l.phone, company_name: l.company_name, website: l.website, subject: l.subject,
    service_interest: l.service_interest, description: l.description, budget_range: l.budget_range, timeline: l.timeline, priority: l.priority, source: l.source }
}

function EditModal({ lead, onClose }: { lead: LeadDetail | null; onClose: () => void }) {
  const toast = useToast()
  const qc = useQueryClient()
  const [form, setForm] = useState<LeadFormValues>(EMPTY_LEAD)
  useEffect(() => {
    if (lead) setForm(toForm(lead))
  }, [lead])
  const m = useMutation({
    mutationFn: () => {
      const body = leadPayload(form, 'edit') as Record<string, unknown>
      if (lead?.inquiry) delete body.source
      return api.patch<LeadDetail>(`/admin/crm/leads/${lead!.id}/`, body)
    },
    onSuccess: () => {
      toast.success('Lead updated')
      qc.invalidateQueries({ queryKey: ['admin', 'crm'] })
      onClose()
    },
    onError: (e) => toast.error('Could not save', errorMessage(e)),
  })
  return (
    <Modal open={!!lead} onClose={onClose} title="Edit lead" description="The original website inquiry is never changed; this edits the lead's own copy." size="lg"
      footer={<><Button variant="secondary" size="sm" onClick={onClose}>Cancel</Button><Button size="sm" loading={m.isPending} onClick={() => m.mutate()} disabled={!form.contact_name.trim() || !form.email.trim()}>Save</Button></>}>
      <LeadFields value={form} onChange={setForm} error={m.error} mode="edit" sourceLocked={!!lead?.inquiry} />
    </Modal>
  )
}

const KIND_ICON: Record<string, string> = { NOTE: 'file', CALL: 'phone', MEETING: 'users', EMAIL: 'mail', SYSTEM: 'info' }

function TimelineTab({ lead }: { lead: LeadDetail }) {
  const opts = useCrmOptions()
  const toast = useToast()
  const qc = useQueryClient()
  const [kind, setKind] = useState('')
  const [form, setForm] = useState({ kind: 'NOTE', summary: '', body: '', occurred_at: '' })
  const q = useQuery({
    queryKey: ['admin', 'crm', 'lead', String(lead.id), 'activities', kind],
    queryFn: () => api.get<Paginated<Activity>>(`/admin/crm/leads/${lead.id}/activities/`, { kind, page_size: 100 }),
  })
  const add = useMutation({
    mutationFn: () => api.post<Activity>(`/admin/crm/leads/${lead.id}/activities/`, {
      kind: form.kind, summary: form.summary, body: form.body, ...(form.occurred_at ? { occurred_at: new Date(form.occurred_at).toISOString() } : {}),
    }),
    onSuccess: () => {
      toast.success('Added to the timeline')
      setForm({ kind: form.kind, summary: '', body: '', occurred_at: '' })
      qc.invalidateQueries({ queryKey: ['admin', 'crm'] })
    },
    onError: (e) => toast.error('Could not add the activity', errorMessage(e)),
  })
  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <div className="lg:col-span-2">
        <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Filter activity">
          {[{ value: '', label: 'All' }, ...(opts.data?.activity_kinds ?? []), { value: 'SYSTEM', label: 'System' }].map((k) => (
            <button key={k.value} type="button" onClick={() => setKind(k.value)} aria-pressed={kind === k.value}
              className={`h-8 rounded-full border px-3 text-xs font-medium ${kind === k.value ? 'border-accent bg-accent-soft text-accent' : 'border-line bg-paper text-ink-2 hover:text-ink'}`}>{k.label}</button>
          ))}
        </div>
        {q.isLoading ? <Spinner /> : q.isError ? <ErrorState body={errorMessage(q.error)} onRetry={() => q.refetch()} /> : q.data!.results.length === 0 ? (
          <p className="rounded-xl border border-line bg-paper px-5 py-10 text-center text-sm text-ink-2">No activity yet. Record calls, meetings, emails and notes here.</p>
        ) : (
          <ol className="relative space-y-3 border-l border-line pl-5">
            {q.data!.results.map((a) => (
              <li key={a.id} className="relative rounded-xl border border-line bg-paper px-4 py-3">
                <span className={`absolute top-4 -left-[1.6rem] size-2.5 rounded-full ring-4 ring-canvas ${a.kind === 'SYSTEM' ? 'bg-line-strong' : 'bg-accent'}`} aria-hidden="true" />
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-sm"><span className="mr-1.5 text-xs font-semibold text-ink-3 uppercase" data-icon={KIND_ICON[a.kind]}>{a.kind_label}</span><span className="font-medium text-ink">{a.summary}</span></p>
                  <p className="text-xs text-ink-3">{formatWhen(a.occurred_at)}{a.created_by ? ` · ${a.created_by.name}` : ''}</p>
                </div>
                {a.body && <p className="mt-1.5 text-sm whitespace-pre-line text-ink-2">{a.body}</p>}
              </li>
            ))}
          </ol>
        )}
      </div>
      <Section title="Record an activity">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); add.mutate() }}>
          <Labeled label="Type" htmlFor="act-kind">
            <select id="act-kind" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })} className={inputCls}>
              {(opts.data?.activity_kinds ?? []).map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
            </select>
          </Labeled>
          <Labeled label="Summary" htmlFor="act-summary">
            <input id="act-summary" value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} className={inputCls} maxLength={200} required aria-invalid={!!fieldError(add.error, 'summary')} />
            <FieldMessage error={fieldError(add.error, 'summary')} />
          </Labeled>
          <Labeled label="Details (optional)" htmlFor="act-body">
            <textarea id="act-body" rows={4} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} className={inputCls} />
          </Labeled>
          <Labeled label="When (optional)" htmlFor="act-when" hint="Leave empty for now. Use follow-ups for future work.">
            <input id="act-when" type="datetime-local" value={form.occurred_at} onChange={(e) => setForm({ ...form, occurred_at: e.target.value })} className={inputCls} />
            <FieldMessage error={fieldError(add.error, 'occurred_at')} />
          </Labeled>
          <p className="text-xs text-ink-3">Internal only. Never shown to the prospect or client.</p>
          <Button type="submit" size="sm" loading={add.isPending} disabled={!form.summary.trim() || !!lead.archived_at}>Add to timeline</Button>
        </form>
      </Section>
    </div>
  )
}

function FollowUpsTab({ lead }: { lead: LeadDetail }) {
  const [editing, setEditing] = useState<FollowUp | null | 'new'>(null)
  const [closing, setClosing] = useState<{ fu: FollowUp; action: 'complete' | 'cancel' } | null>(null)
  const q = useQuery({ queryKey: ['admin', 'crm', 'lead', String(lead.id), 'follow-ups'], queryFn: () => api.get<FollowUp[]>(`/admin/crm/leads/${lead.id}/follow-ups/`) })
  const rows = q.data ?? []
  const pending = rows.filter((f) => f.status === 'PENDING')
  const closed = rows.filter((f) => f.status !== 'PENDING').reverse()
  return (
    <>
      <div className="mb-4 flex justify-end"><Button size="sm" icon="plus" onClick={() => setEditing('new')} disabled={!!lead.archived_at}>Schedule follow-up</Button></div>
      {q.isLoading ? <Spinner /> : q.isError ? <ErrorState body={errorMessage(q.error)} onRetry={() => q.refetch()} /> : (
        <div className="grid gap-5 lg:grid-cols-2">
          <Section title={`Pending (${pending.length})`}>
            {pending.length === 0 ? <p className="text-sm text-ink-2">No pending follow-ups.</p> : (
              <ul className="divide-y divide-line">
                {pending.map((f) => (
                  <li key={f.id} className="py-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm whitespace-pre-line text-ink">{f.description}</p>
                        <p className="mt-1 text-xs text-ink-3">{formatWhen(f.due_at)}{f.assigned_to ? ` · ${f.assigned_to.name}` : ''}</p>
                      </div>
                      <BucketBadge bucket={f.bucket} />
                    </div>
                    <div className="mt-2 flex gap-3 text-xs font-medium">
                      <button type="button" className="text-accent hover:underline" onClick={() => setClosing({ fu: f, action: 'complete' })}>Complete</button>
                      <button type="button" className="text-accent hover:underline" onClick={() => setEditing(f)}>Edit</button>
                      <button type="button" className="text-ink-2 hover:underline" onClick={() => setClosing({ fu: f, action: 'cancel' })}>Cancel</button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Section>
          <Section title="History">
            {closed.length === 0 ? <p className="text-sm text-ink-2">No completed or cancelled follow-ups.</p> : (
              <ul className="divide-y divide-line">
                {closed.map((f) => (
                  <li key={f.id} className="py-3">
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm text-ink-2">{f.description}</p>
                      <BucketBadge bucket={f.bucket} />
                    </div>
                    <p className="mt-1 text-xs text-ink-3">Due {formatWhen(f.due_at)}{f.completed_at ? ` · done ${formatWhen(f.completed_at)}` : ''}{f.completed_by ? ` by ${f.completed_by.name}` : ''}</p>
                    {f.outcome && <p className="mt-1 text-xs text-ink-2">{f.outcome}</p>}
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>
      )}
      <FollowUpModal open={editing !== null} onClose={() => setEditing(null)} leadId={lead.id} followUp={editing === 'new' ? null : editing} defaultAssignee={lead.assigned_to?.id} />
      <FollowUpCloseModal followUp={closing?.fu ?? null} action={closing?.action ?? 'complete'} onClose={() => setClosing(null)} />
    </>
  )
}

function ProposalsTab({ lead, onCreate }: { lead: LeadDetail; onCreate: () => void }) {
  const q = useQuery({ queryKey: ['admin', 'crm', 'proposals', { lead: lead.id }], queryFn: () => api.get<Paginated<ProposalRow>>('/admin/proposals/proposals/', { lead: lead.id, page_size: 100 }) })
  return (
    <>
      <div className="mb-4 flex justify-end"><Button size="sm" icon="plus" onClick={onCreate} disabled={!!lead.archived_at}>New proposal</Button></div>
      {q.isLoading ? <Spinner /> : q.isError ? <ErrorState body={errorMessage(q.error)} onRetry={() => q.refetch()} /> : q.data!.results.length === 0 ? (
        <p className="rounded-xl border border-line bg-paper px-5 py-10 text-center text-sm text-ink-2">No proposals for this lead yet.</p>
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line bg-paper">
          {q.data!.results.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
              <div className="min-w-0">
                <Link to={`/admin/crm/proposals/${p.id}`} className="font-medium hover:text-accent">{p.title}</Link>
                <p className="text-xs text-ink-3">{p.proposal_number} · version {p.version_number} · created {formatDay(p.created_at)}{p.valid_until ? ` · valid until ${formatDay(p.valid_until)}` : ''}</p>
              </div>
              <div className="flex items-center gap-3">
                {p.total && <span className="text-sm font-medium tabular-nums">{money(p.total, p.currency)}</span>}
                <ProposalStatusBadge status={p.status} label={p.status_label} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

function HistoryTab({ lead }: { lead: LeadDetail }) {
  const statuses = useQuery({ queryKey: ['admin', 'crm', 'lead', String(lead.id), 'status-history'], queryFn: () => api.get<StatusChange[]>(`/admin/crm/leads/${lead.id}/status-history/`) })
  const assignments = useQuery({ queryKey: ['admin', 'crm', 'lead', String(lead.id), 'assignments'], queryFn: () => api.get<AssignmentRow[]>(`/admin/crm/leads/${lead.id}/assignments/`) })
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Section title="Status history">
        {statuses.isLoading ? <Spinner /> : (
          <ul className="divide-y divide-line text-sm">
            {(statuses.data ?? []).map((s) => (
              <li key={s.id} className="py-2.5">
                <p><span className="text-ink-2">{s.from_label || 'Created as'}</span> → <strong className="font-medium">{s.to_label}</strong></p>
                <p className="text-xs text-ink-3">{formatWhen(s.created_at)} · {s.changed_by?.name ?? 'System'}</p>
                {s.reason && <p className="mt-0.5 text-xs text-ink-2">{s.reason}</p>}
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Section title="Assignment history">
        {assignments.isLoading ? <Spinner /> : (assignments.data ?? []).length === 0 ? <p className="text-sm text-ink-2">Never assigned.</p> : (
          <ul className="divide-y divide-line text-sm">
            {(assignments.data ?? []).map((a) => (
              <li key={a.id} className="py-2.5">
                <p><span className="text-ink-2">{a.from_user?.name ?? 'Unassigned'}</span> → <strong className="font-medium">{a.to_user?.name ?? 'Unassigned'}</strong></p>
                <p className="text-xs text-ink-3">{formatWhen(a.created_at)} · by {a.assigned_by?.name ?? 'System'}</p>
                {a.note && <p className="mt-0.5 text-xs text-ink-2">{a.note}</p>}
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  )
}

interface OrgMatch {
  id: number
  name: string
  primary_contact_name: string
  primary_contact_email: string
  status: string
  status_label: string
}

function OnboardingTab({ lead }: { lead: LeadDetail }) {
  const toast = useToast()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [unlinking, setUnlinking] = useState(false)
  const matches = useQuery({ queryKey: ['admin', 'crm', 'lead', String(lead.id), 'org-matches'], queryFn: () => api.get<OrgMatch[]>(`/admin/crm/leads/${lead.id}/organization-matches/`) })
  const link = useMutation({
    mutationFn: (organization: number | null) => api.post<LeadDetail>(`/admin/crm/leads/${lead.id}/link-organization/`, { organization }),
    onSuccess: (d) => {
      toast.success(d.organization ? `Linked to ${d.organization.name}` : 'Organization unlinked')
      setUnlinking(false)
      qc.invalidateQueries({ queryKey: ['admin', 'crm'] })
    },
    onError: (e) => toast.error('Could not update', errorMessage(e)),
  })
  const startNew = () =>
    navigate('/admin/clients/organizations?new=1', {
      state: {
        fromLead: lead.id,
        prefill: { organization_name: lead.company_name || lead.contact_name, primary_contact_name: lead.contact_name, primary_contact_email: lead.email, contact_phone: lead.phone, website: lead.website },
      },
    })
  const steps = [
    ['Confirm the engagement', lead.status === 'WON'],
    ['Create or link the client organization', !!lead.organization],
    ['Verify the primary contact', false],
    ['Approve the organization in Client Management', lead.organization?.status === 'ACTIVE'],
    ['Send the client invitation', false],
  ] as const
  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <Section title="Manual onboarding checklist" className="lg:col-span-1">
        <ol className="space-y-2.5 text-sm">
          {steps.map(([text, done], i) => (
            <li key={text} className="flex gap-2.5">
              <span className={`flex size-5 shrink-0 items-center justify-center rounded-full text-[0.6875rem] font-semibold ${done ? 'bg-success-soft text-success' : 'bg-mist text-ink-3'}`} aria-hidden="true">{done ? '✓' : i + 1}</span>
              <span className={done ? 'text-ink' : 'text-ink-2'}>{text}{done && <span className="sr-only"> (done)</span>}</span>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-xs text-ink-3">Nothing here creates accounts, approves organizations, sends invitations or creates projects automatically. Those steps happen in Client Management.</p>
      </Section>
      <div className="space-y-5 lg:col-span-2">
        <Section title="Client organization">
          {lead.organization ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <Link to={`/admin/clients/organizations/${lead.organization.id}`} className="font-medium text-accent hover:underline">{lead.organization.name}</Link>
                <p className="text-xs text-ink-3">{lead.organization.status_label}</p>
              </div>
              <Button size="sm" variant="ghost" onClick={() => setUnlinking(true)}>Unlink</Button>
            </div>
          ) : (
            <>
              <p className="text-sm text-ink-2">To avoid duplicates, check these existing organizations (matched by email, email domain and company name) before creating a new one.</p>
              {matches.isLoading ? <Spinner /> : (matches.data ?? []).length === 0 ? <p className="mt-3 text-sm text-ink-3">No possible matches found.</p> : (
                <ul className="mt-3 divide-y divide-line rounded-lg border border-line">
                  {matches.data!.map((o) => (
                    <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                      <div>
                        <p className="font-medium">{o.name} <span className="text-xs font-normal text-ink-3">· {o.status_label}</span></p>
                        <p className="text-xs text-ink-3">{o.primary_contact_name} · {o.primary_contact_email}</p>
                      </div>
                      <Button size="sm" variant="secondary" loading={link.isPending} onClick={() => link.mutate(o.id)}>Link this organization</Button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-4 border-t border-line pt-4">
                <Button size="sm" onClick={startNew}>Start a new organization</Button>
                <p className="mt-2 text-xs text-ink-3">Opens Client Management with the contact details filled in. The organization starts as Pending and must be approved there.</p>
              </div>
            </>
          )}
        </Section>
      </div>
      <ConfirmDialog open={unlinking} title="Unlink organization?" body="The organization itself is not changed. Only the association with this lead is removed." confirmLabel="Unlink" loading={link.isPending} onConfirm={() => link.mutate(null)} onClose={() => setUnlinking(false)} />
    </div>
  )
}
