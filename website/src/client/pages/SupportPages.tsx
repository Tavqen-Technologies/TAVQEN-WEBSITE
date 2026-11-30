import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'

import { Button } from '../../components/ui/Button'
import { Icon } from '../../components/ui/Icon'
import { ConfirmDialog, Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { api } from '../../lib/api'
import type { Paginated } from '../../lib/types'
import { useClientAuth } from '../auth'
import type { ClientProject, Ticket } from '../types'
import {
  Empty,
  ErrorNote,
  Field,
  FilePicker,
  FilterChips,
  InfoRow,
  LoadError,
  Loading,
  PageTitle,
  ResponsiveTable,
  Section,
  StatusPill,
  attachmentDownload,
  bytes,
  clientInputCls,
  fieldError,
  formatWhen,
  friendlyError,
  relativeTime,
} from '../ui'

const CATEGORIES = [
  { value: 'GENERAL', label: 'General question' },
  { value: 'TECHNICAL', label: 'Technical issue' },
  { value: 'PROJECT', label: 'About a project' },
  { value: 'BILLING', label: 'Billing' },
  { value: 'OTHER', label: 'Something else' },
]
const PRIORITIES = [
  { value: 'LOW', label: 'Low — whenever you can' },
  { value: 'NORMAL', label: 'Normal' },
  { value: 'HIGH', label: 'High — affecting our work' },
  { value: 'URGENT', label: 'Urgent — something is down' },
]
const STATUS_FILTERS = [
  { value: '', label: 'All' },
  { value: 'WAITING_FOR_CLIENT', label: 'Waiting for you' },
  { value: 'OPEN', label: 'Open' },
  { value: 'IN_PROGRESS', label: 'In progress' },
  { value: 'WAITING_FOR_TAVQEN', label: 'Waiting for Tavqen' },
  { value: 'RESOLVED', label: 'Resolved' },
  { value: 'CLOSED', label: 'Closed' },
]

function NewTicketForm({ onDone, onCancel }: { onDone: (t: Ticket) => void; onCancel: () => void }) {
  const [params] = useSearchParams()
  const toast = useToast()
  const projects = useQuery({ queryKey: ['client', 'projects', 'options'], queryFn: () => api.get<Paginated<ClientProject>>('/client/projects/', { page_size: 100 }) })
  const [subject, setSubject] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState(params.get('project') ? 'PROJECT' : params.get('category') ?? 'GENERAL')
  const [priority, setPriority] = useState('NORMAL')
  const [project, setProject] = useState(params.get('project') ?? '')
  const [files, setFiles] = useState<File[]>([])
  const create = useMutation({
    mutationFn: () => {
      const fd = new FormData()
      fd.append('subject', subject)
      fd.append('description', description)
      fd.append('category', category)
      fd.append('priority', priority)
      if (project) fd.append('project', project)
      files.forEach((f) => fd.append('attachments', f))
      return api.post<Ticket>('/client/support/', fd)
    },
    onSuccess: (t) => {
      toast.success('Request sent', `Reference ${t.ticket_number}. We’ll reply here.`)
      onDone(t)
    },
  })
  return (
    <Section title="New support request">
      {create.isError && <ErrorNote>{friendlyError(create.error)}</ErrorNote>}
      <form className="grid gap-4 md:grid-cols-2" onSubmit={(e) => { e.preventDefault(); create.mutate() }} noValidate>
        <div className="md:col-span-2">
          <Field label="Subject" htmlFor="tk-subject" error={fieldError(create.error, 'subject')}>
            <input id="tk-subject" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} className={clientInputCls} placeholder="A short summary" />
          </Field>
        </div>
        <Field label="Topic" htmlFor="tk-cat">
          <select id="tk-cat" value={category} onChange={(e) => setCategory(e.target.value)} className={clientInputCls}>
            {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </Field>
        <Field label="Priority" htmlFor="tk-pri">
          <select id="tk-pri" value={priority} onChange={(e) => setPriority(e.target.value)} className={clientInputCls}>
            {PRIORITIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </Field>
        <div className="md:col-span-2">
          <Field label="Project (optional)" htmlFor="tk-project" error={fieldError(create.error, 'project')}>
            <select id="tk-project" value={project} onChange={(e) => setProject(e.target.value)} className={clientInputCls}>
              <option value="">Not about a specific project</option>
              {(projects.data?.results ?? []).map((p) => <option key={p.id} value={p.id}>{p.project_name}</option>)}
            </select>
          </Field>
        </div>
        <div className="md:col-span-2">
          <Field label="How can we help?" htmlFor="tk-desc" error={fieldError(create.error, 'description')}>
            <textarea id="tk-desc" rows={6} value={description} onChange={(e) => setDescription(e.target.value)} className={clientInputCls} placeholder="What happened, what you expected, and any steps to reproduce." />
          </Field>
        </div>
        <div className="md:col-span-2">
          <FilePicker id="tk-files" files={files} onChange={setFiles} />
          {fieldError(create.error, 'attachments') && <p className="mt-1.5 text-xs font-medium text-danger" role="alert">{fieldError(create.error, 'attachments')}</p>}
        </div>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end md:col-span-2">
          <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
          <Button type="submit" loading={create.isPending} disabled={!subject.trim() || !description.trim()}>Send request</Button>
        </div>
      </form>
    </Section>
  )
}

export function SupportListPage() {
  const { session, can } = useClientAuth()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const [status, setStatus] = useState('')
  const showNew = params.get('new') === '1' && can('submit_tickets')
  const q = useQuery({
    queryKey: ['client', 'tickets', session?.organization.id, status],
    queryFn: () => api.get<Paginated<Ticket>>('/client/support/', { status, page_size: 100 }),
  })
  const rows = q.data?.results ?? []
  return (
    <>
      <PageTitle
        title="Support"
        description="Questions, issues or requests for Tavqen. Every conversation is kept here."
        actions={can('submit_tickets') && !showNew ? <Button size="sm" icon="plus" onClick={() => setParams({ new: '1' })}>New request</Button> : undefined}
      />
      {showNew && <div className="mb-6"><NewTicketForm onDone={(t) => navigate(`/client/support/${t.id}`)} onCancel={() => setParams({})} /></div>}
      <div className="mb-4"><FilterChips label="Filter by status" value={status} onChange={setStatus} options={STATUS_FILTERS} /></div>
      {q.isLoading ? (
        <Loading label="Loading support requests" />
      ) : q.isError ? (
        <LoadError what="support requests" onRetry={() => q.refetch()} />
      ) : rows.length === 0 ? (
        <Empty title={status ? 'No requests with this status.' : 'No support requests yet.'} body="If you need anything from Tavqen, open a request and we’ll reply here." icon="chat" />
      ) : (
        <ResponsiveTable
          head={<tr><th className="px-4 py-3 font-medium">Request</th><th className="px-4 py-3 font-medium">Status</th><th className="px-4 py-3 font-medium">Priority</th><th className="px-4 py-3 font-medium">Last activity</th></tr>}
          cards={rows.map((t) => (
            <li key={t.id}>
              <Link to={`/client/support/${t.id}`} className="block rounded-xl border border-line bg-paper p-4 hover:border-line-strong">
                <div className="flex items-start justify-between gap-3">
                  <span className="font-medium text-ink">{t.subject}</span>
                  <StatusPill status={t.status} label={t.status_label} />
                </div>
                <p className="mt-1 text-xs text-ink-3">{t.ticket_number} · {t.category_label}{t.project ? ` · ${t.project.project_name}` : ''}</p>
                <p className="mt-2 text-xs text-ink-2">{t.priority_label} priority · updated {relativeTime(t.last_activity_at)}</p>
              </Link>
            </li>
          ))}
        >
          {rows.map((t) => (
            <tr key={t.id} className="border-t border-line hover:bg-mist/60">
              <td className="px-4 py-3">
                <Link to={`/client/support/${t.id}`} className="font-medium text-ink hover:text-accent">{t.subject}</Link>
                <p className="text-xs text-ink-3">{t.ticket_number} · {t.category_label}{t.project ? ` · ${t.project.project_name}` : ''} · by {t.created_by_name}</p>
              </td>
              <td className="px-4 py-3"><StatusPill status={t.status} label={t.status_label} /></td>
              <td className="px-4 py-3 text-ink-2">{t.priority_label}</td>
              <td className="px-4 py-3 text-xs text-ink-2" title={formatWhen(t.last_activity_at)}>{relativeTime(t.last_activity_at)}</td>
            </tr>
          ))}
        </ResponsiveTable>
      )}
    </>
  )
}

function ReopenDialog({ ticket, onClose }: { ticket: Ticket; onClose: () => void }) {
  const qc = useQueryClient()
  const toast = useToast()
  const [message, setMessage] = useState('')
  const reopen = useMutation({
    mutationFn: () => api.post<Ticket>(`/client/support/${ticket.id}/reopen/`, { message }),
    onSuccess: () => {
      toast.success('Request reopened', 'Tavqen has been notified.')
      qc.invalidateQueries({ queryKey: ['client'] })
      onClose()
    },
  })
  return (
    <Modal open onClose={onClose} title="Reopen this request?" description="Tell us what still needs attention. Your message is added to the conversation.">
      {reopen.isError && <ErrorNote>{friendlyError(reopen.error)}</ErrorNote>}
      <Field label="What still needs attention?" htmlFor="tk-reopen" error={fieldError(reopen.error, 'message')}>
        <textarea id="tk-reopen" rows={4} value={message} onChange={(e) => setMessage(e.target.value)} className={clientInputCls} />
      </Field>
      <div className="mt-5 flex justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={onClose}>Cancel</Button>
        <Button size="sm" loading={reopen.isPending} disabled={message.trim().length < 5} onClick={() => reopen.mutate()}>Reopen request</Button>
      </div>
    </Modal>
  )
}

export function SupportDetailPage() {
  const { ticketId } = useParams()
  const { can } = useClientAuth()
  const qc = useQueryClient()
  const toast = useToast()
  const [message, setMessage] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [confirmClose, setConfirmClose] = useState(false)
  const [reopening, setReopening] = useState(false)
  const key = ['client', 'ticket', ticketId]
  const q = useQuery({ queryKey: key, queryFn: () => api.get<Ticket>(`/client/support/${ticketId}/`) })
  const reply = useMutation({
    mutationFn: () => {
      const fd = new FormData()
      fd.append('message', message)
      files.forEach((f) => fd.append('attachments', f))
      return api.post(`/client/support/${ticketId}/reply/`, fd)
    },
    onSuccess: () => {
      setMessage('')
      setFiles([])
      toast.success('Reply sent')
      qc.invalidateQueries({ queryKey: key })
      qc.invalidateQueries({ queryKey: ['client', 'tickets'] })
    },
  })
  const close = useMutation({
    mutationFn: () => api.post(`/client/support/${ticketId}/close/`),
    onSuccess: () => {
      setConfirmClose(false)
      toast.success('Request closed')
      qc.invalidateQueries({ queryKey: ['client'] })
    },
    onError: (e) => toast.error('Could not close', friendlyError(e)),
  })
  if (q.isLoading) return <Loading label="Loading conversation" />
  if (q.isError || !q.data)
    return (
      <>
        <PageTitle title="Support request" crumbs={[{ to: '/client/support', label: 'Support' }]} />
        <LoadError what="support request" onRetry={() => q.refetch()} />
      </>
    )
  const t = q.data
  const closed = t.status === 'CLOSED'
  const done = closed || t.status === 'RESOLVED'
  return (
    <>
      <PageTitle
        title={t.subject}
        crumbs={[{ to: '/client/support', label: 'Support' }]}
        meta={<><StatusPill status={t.status} label={t.status_label} /><span className="text-xs text-ink-3">{t.ticket_number}</span></>}
        actions={
          <>
            {!closed && <Button size="sm" variant="secondary" onClick={() => setConfirmClose(true)}>Close request</Button>}
            {done && t.can_reopen && can('submit_tickets') && <Button size="sm" variant="secondary" onClick={() => setReopening(true)}>Reopen request</Button>}
          </>
        }
      />
      {t.status === 'WAITING_FOR_CLIENT' && (
        <p className="mb-5 flex items-center gap-2 rounded-xl border border-warning/30 bg-warning-soft px-4 py-3 text-sm text-ink"><Icon name="info" size={16} className="text-warning" /> Tavqen is waiting for your reply.</p>
      )}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2">
          <ol className="space-y-4" aria-label="Conversation">
            {(t.messages ?? []).map((m) => (
              <li key={m.id} className={`flex gap-3 ${m.from_staff ? '' : 'flex-row-reverse'}`}>
                <span className={`flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${m.from_staff ? 'bg-ice text-accent' : 'border border-line-strong bg-paper text-ink-2'}`} aria-hidden="true">
                  {m.from_staff ? 'T' : (m.sender_name[0] ?? '?').toUpperCase()}
                </span>
                <div className={`min-w-0 flex-1 rounded-xl border p-4 ${m.from_staff ? 'border-accent/20 bg-ice/50' : 'border-line bg-paper'}`}>
                  <p className="text-xs text-ink-3"><span className="font-semibold text-ink">{m.sender_name}</span> · <time dateTime={m.created_at}>{formatWhen(m.created_at)}</time></p>
                  <p className="mt-2 text-sm leading-relaxed break-words whitespace-pre-line text-ink">{m.message}</p>
                  {m.attachments.length > 0 && (
                    <ul className="mt-3 flex flex-wrap gap-2">
                      {m.attachments.map((a) => (
                        <li key={a.id}>
                          <a href={attachmentDownload(a.id)} className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-line bg-paper px-2.5 py-1.5 text-xs hover:border-accent hover:text-accent">
                            <Icon name="file" size={13} /> <span className="truncate">{a.original_filename}</span> <span className="text-ink-3">({bytes(a.size_bytes)})</span>
                          </a>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </li>
            ))}
          </ol>
          {closed ? (
            <p className="mt-6 rounded-xl border border-line bg-mist px-5 py-4 text-sm text-ink-2">
              This request is closed.{' '}
              {t.can_reopen && can('submit_tickets') ? 'Reopen it if the problem came back, or ' : ''}
              <Link to="/client/support?new=1" className="font-medium text-accent hover:underline">open a new request</Link>.
            </p>
          ) : can('submit_tickets') ? (
            <form className="mt-6 rounded-xl border border-line bg-paper p-5" onSubmit={(e) => { e.preventDefault(); reply.mutate() }}>
              {reply.isError && <ErrorNote>{friendlyError(reply.error)}</ErrorNote>}
              <Field label={t.status === 'RESOLVED' ? 'Reply (this reopens the request)' : 'Reply'} htmlFor="tk-reply">
                <textarea id="tk-reply" rows={4} value={message} onChange={(e) => setMessage(e.target.value)} className={clientInputCls} />
              </Field>
              <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <FilePicker id="tk-reply-files" files={files} onChange={setFiles} />
                <Button type="submit" size="sm" loading={reply.isPending} disabled={!message.trim()} className="shrink-0">Send reply</Button>
              </div>
            </form>
          ) : (
            <p className="mt-6 text-sm text-ink-3">Your role can read this conversation. Ask your organization owner if you need to reply.</p>
          )}
        </div>
        <aside className="min-w-0">
          <Section title="Details">
            <dl className="-my-2 divide-y divide-line">
              <InfoRow label="Status"><StatusPill status={t.status} label={t.status_label} /></InfoRow>
              <InfoRow label="Reference">{t.ticket_number}</InfoRow>
              <InfoRow label="Topic">{t.category_label}</InfoRow>
              <InfoRow label="Priority">{t.priority_label}</InfoRow>
              <InfoRow label="Project">{t.project ? <Link to={`/client/projects/${t.project.id}`} className="text-accent hover:underline">{t.project.project_name}</Link> : '—'}</InfoRow>
              <InfoRow label="Opened by">{t.created_by_name}</InfoRow>
              <InfoRow label="Opened">{formatWhen(t.created_at)}</InfoRow>
              <InfoRow label="Last activity">{relativeTime(t.last_activity_at)}</InfoRow>
              {t.closed_at && <InfoRow label={closed ? 'Closed' : 'Resolved'}>{formatWhen(t.closed_at)}</InfoRow>}
            </dl>
          </Section>
        </aside>
      </div>
      <ConfirmDialog open={confirmClose} tone="primary" title="Close this request?" body="Close it if your question has been answered. You can reopen it for a while afterwards if the problem comes back." confirmLabel="Close request" loading={close.isPending} onConfirm={() => close.mutate()} onClose={() => setConfirmClose(false)} />
      {reopening && <ReopenDialog ticket={t} onClose={() => setReopening(false)} />}
    </>
  )
}
