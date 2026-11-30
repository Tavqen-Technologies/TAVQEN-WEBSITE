import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'

import { Button } from '../../components/ui/Button'
import { Icon } from '../../components/ui/Icon'
import { ConfirmDialog, Modal } from '../../components/ui/Modal'
import { ErrorState, Spinner } from '../../components/ui/States'
import { useToast } from '../../components/ui/Toast'
import { api } from '../../lib/api'
import type { Paginated } from '../../lib/types'
import { inputCls } from '../fields'
import { Card, PageHeader, errorMessage } from '../ui'
import { ApprovalHistory, ResubmitApprovalModal } from './ApprovalTools'
import { DocumentUploadModal } from './WorkPages'
import {
  EmptyRow,
  Labeled,
  StatusPill,
  Table,
  Toolbar,
  filterCls,
  formatDay,
  formatWhen,
  label,
  useClientOptions,
  useOrganizations,
  type StaffApproval,
  type StaffDocument,
  type StaffMembership,
  type StaffProject,
} from './shared'

type ProjectForm = Pick<StaffProject, 'project_name' | 'project_code' | 'short_description' | 'description' | 'project_status' | 'start_date' | 'estimated_end_date' | 'actual_end_date' | 'visibility' | 'internal_notes' | 'assigned_staff' | 'client_contact'> & { organization?: number }

function ProjectFields({ value, onChange }: { value: ProjectForm; onChange: (v: ProjectForm) => void }) {
  const opts = useClientOptions()
  const set = <K extends keyof ProjectForm>(k: K, v: ProjectForm[K]) => onChange({ ...value, [k]: v })
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Labeled label="Project name" htmlFor="p-name"><input id="p-name" value={value.project_name} onChange={(e) => set('project_name', e.target.value)} className={inputCls} /></Labeled>
      <Labeled label="Project code (optional)" htmlFor="p-code" hint="Unique, e.g. ABC-01"><input id="p-code" value={value.project_code} onChange={(e) => set('project_code', e.target.value)} className={inputCls} /></Labeled>
      <Labeled label="Status" htmlFor="p-status">
        <select id="p-status" value={value.project_status} onChange={(e) => set('project_status', e.target.value)} className={inputCls}>
          {(opts.data?.project_statuses ?? []).map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
      </Labeled>
      <Labeled label="Visibility" htmlFor="p-vis" hint="Keep it internal while you set it up.">
        <select id="p-vis" value={value.visibility} onChange={(e) => set('visibility', e.target.value as ProjectForm['visibility'])} className={inputCls}>
          <option value="INTERNAL">Internal — hidden from the client</option>
          <option value="CLIENT">Visible to the client</option>
        </select>
      </Labeled>
      <Labeled label="Start date" htmlFor="p-start"><input id="p-start" type="date" value={value.start_date ?? ''} onChange={(e) => set('start_date', e.target.value || null)} className={inputCls} /></Labeled>
      <Labeled label="Estimated end date" htmlFor="p-end"><input id="p-end" type="date" value={value.estimated_end_date ?? ''} onChange={(e) => set('estimated_end_date', e.target.value || null)} className={inputCls} /></Labeled>
      <Labeled label="Actual end date" htmlFor="p-actual"><input id="p-actual" type="date" value={value.actual_end_date ?? ''} onChange={(e) => set('actual_end_date', e.target.value || null)} className={inputCls} /></Labeled>
      <Labeled label="Client contact" htmlFor="p-contact" hint="Shown to the client by name only.">
        <select id="p-contact" value={value.client_contact ?? ''} onChange={(e) => set('client_contact', e.target.value ? Number(e.target.value) : null)} className={inputCls}>
          <option value="">Tavqen project team (no named contact)</option>
          {(opts.data?.project_staff ?? []).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </select>
      </Labeled>
      <div className="sm:col-span-2"><Labeled label="Short description" htmlFor="p-short"><input id="p-short" value={value.short_description} onChange={(e) => set('short_description', e.target.value)} maxLength={300} className={inputCls} /></Labeled></div>
      <div className="sm:col-span-2"><Labeled label="Description (client-facing)" htmlFor="p-desc"><textarea id="p-desc" rows={4} value={value.description} onChange={(e) => set('description', e.target.value)} className={inputCls} /></Labeled></div>
      <div className="sm:col-span-2"><Labeled label="Internal notes" htmlFor="p-notes" hint="Staff only."><textarea id="p-notes" rows={2} value={value.internal_notes} onChange={(e) => set('internal_notes', e.target.value)} className={inputCls} /></Labeled></div>
      <fieldset className="sm:col-span-2">
        <legend className="mb-1.5 text-[0.8125rem] font-medium">Assigned Tavqen staff</legend>
        <p className="mb-2 text-xs text-ink-3">Internal only. Staff with “assigned projects only” access (for example the support team) can see this project, its documents and approvals.</p>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {(opts.data?.project_staff ?? []).map((u) => (
            <label key={u.id} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-accent"
                checked={value.assigned_staff.includes(u.id)}
                onChange={(e) => set('assigned_staff', e.target.checked ? [...value.assigned_staff, u.id] : value.assigned_staff.filter((x) => x !== u.id))}
              />
              {u.name} <span className="text-xs text-ink-3">{u.role_label}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  )
}

const EMPTY_PROJECT: ProjectForm = { project_name: '', project_code: '', short_description: '', description: '', project_status: 'PLANNING', start_date: null, estimated_end_date: null, actual_end_date: null, visibility: 'INTERNAL', internal_notes: '', assigned_staff: [], client_contact: null }

export function ClientProjectsListPage() {
  const params = new URLSearchParams(window.location.search)
  const navigate = useNavigate()
  const toast = useToast()
  const orgs = useOrganizations()
  const opts = useClientOptions()
  const [org, setOrg] = useState(params.get('organization') ?? '')
  const [status, setStatus] = useState('')
  const [search, setSearch] = useState('')
  const [creating, setCreating] = useState(params.get('new') === '1')
  const [form, setForm] = useState<ProjectForm>({ ...EMPTY_PROJECT, organization: params.get('organization') ? Number(params.get('organization')) : undefined })
  const q = useQuery({
    queryKey: ['admin', 'clients', 'projects', org, status, search],
    queryFn: () => api.get<Paginated<StaffProject>>('/admin/clients/projects/', { organization: org, project_status: status, search, page_size: 100 }),
  })
  const create = useMutation({
    mutationFn: () => api.post<StaffProject>('/admin/clients/projects/', form),
    onSuccess: (p) => navigate(`/admin/clients/projects/${p.id}`),
    onError: (e) => toast.error('Could not create', errorMessage(e)),
  })
  return (
    <>
      <PageHeader title="Client projects" description="Client-facing project records. Updates are published here manually by Tavqen staff — no internal systems are connected." actions={<Button size="sm" onClick={() => setCreating(true)}>New project</Button>} />
      <Toolbar>
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search project or code" aria-label="Search projects" className={`${filterCls} w-56`} />
        <select value={org} onChange={(e) => setOrg(e.target.value)} className={filterCls} aria-label="Organization">
          <option value="">All organizations</option>
          {(orgs.data?.results ?? []).map((o) => <option key={o.id} value={o.id}>{o.organization_name}</option>)}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className={filterCls} aria-label="Status">
          <option value="">All statuses</option>
          {(opts.data?.project_statuses ?? []).map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
      </Toolbar>
      {q.isLoading ? <Spinner /> : q.isError ? <ErrorState body={errorMessage(q.error)} onRetry={() => q.refetch()} /> : (
        <Table head={['Project', 'Organization', 'Status', 'Visibility', 'Timeline', 'Milestones']}>
          {q.data!.results.length === 0 && <EmptyRow cols={6} text="No client projects yet." />}
          {q.data!.results.map((p) => (
            <tr key={p.id} className="border-t border-line">
              <td className="px-4 py-3"><Link to={`/admin/clients/projects/${p.id}`} className="font-medium hover:text-accent">{p.project_name}</Link>{p.project_code && <p className="text-xs text-ink-3">{p.project_code}</p>}</td>
              <td className="px-4 py-3"><Link to={`/admin/clients/organizations/${p.organization}`} className="hover:text-accent">{p.organization_name}</Link></td>
              <td className="px-4 py-3"><StatusPill status={p.project_status} label={p.status_label} /></td>
              <td className="px-4 py-3 text-xs">{p.visibility === 'CLIENT' ? 'Visible to client' : <span className="text-warning">Internal</span>}</td>
              <td className="px-4 py-3 text-xs text-ink-2">{formatDay(p.start_date)} → {formatDay(p.estimated_end_date)}</td>
              <td className="px-4 py-3 tabular-nums">{p.milestone_count}</td>
            </tr>
          ))}
        </Table>
      )}
      <Modal open={creating} onClose={() => setCreating(false)} title="New client project" size="lg">
        <div className="mb-4">
          <Labeled label="Organization" htmlFor="p-org">
            <select id="p-org" value={form.organization ?? ''} onChange={(e) => setForm({ ...form, organization: Number(e.target.value) || undefined })} className={inputCls}>
              <option value="">Choose…</option>
              {(orgs.data?.results ?? []).filter((o) => o.organization_status !== 'ARCHIVED').map((o) => <option key={o.id} value={o.id}>{o.organization_name}</option>)}
            </select>
          </Labeled>
        </div>
        <ProjectFields value={form} onChange={setForm} />
        <div className="mt-6 flex justify-end gap-2">
          <Button size="sm" variant="ghost" onClick={() => setCreating(false)}>Cancel</Button>
          <Button size="sm" loading={create.isPending} disabled={!form.organization || !form.project_name.trim()} onClick={() => create.mutate()}>Create project</Button>
        </div>
      </Modal>
    </>
  )
}

interface StaffMilestone { id: number; project: number; title: string; description: string; status: string; status_label: string; start_date: string | null; due_date: string | null; completed_at: string | null; display_order: number }
interface StaffUpdate { id: number; project: number; title: string; message: string; visibility: string; published_at: string | null; author: { name: string } | null; created_at: string; documents: number[]; document_details: { id: number; title: string; visibility: string; visibility_label: string }[] }

function MilestoneModal({ projectId, milestone, onClose }: { projectId: number; milestone: StaffMilestone | null; onClose: () => void }) {
  const opts = useClientOptions()
  const qc = useQueryClient()
  const toast = useToast()
  const [v, setV] = useState({ title: milestone?.title ?? '', description: milestone?.description ?? '', status: milestone?.status ?? 'UPCOMING', start_date: milestone?.start_date ?? '', due_date: milestone?.due_date ?? '', display_order: milestone?.display_order ?? 0 })
  const save = useMutation({
    mutationFn: () => {
      const body = { ...v, project: projectId, start_date: v.start_date || null, due_date: v.due_date || null }
      return milestone ? api.patch(`/admin/clients/milestones/${milestone.id}/`, body) : api.post('/admin/clients/milestones/', body)
    },
    onSuccess: () => { toast.success('Milestone saved'); qc.invalidateQueries({ queryKey: ['admin', 'clients', 'milestones', projectId] }); onClose() },
    onError: (e) => toast.error('Not saved', errorMessage(e)),
  })
  return (
    <Modal open onClose={onClose} title={milestone ? 'Edit milestone' : 'New milestone'} description="Changing the status notifies the client (when the project is visible to them).">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2"><Labeled label="Title" htmlFor="ms-title"><input id="ms-title" value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} className={inputCls} /></Labeled></div>
        <Labeled label="Status" htmlFor="ms-status">
          <select id="ms-status" value={v.status} onChange={(e) => setV({ ...v, status: e.target.value })} className={inputCls}>
            {(opts.data?.milestone_statuses ?? []).map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </Labeled>
        <Labeled label="Order" htmlFor="ms-order"><input id="ms-order" type="number" min={0} value={v.display_order} onChange={(e) => setV({ ...v, display_order: Number(e.target.value) })} className={inputCls} /></Labeled>
        <Labeled label="Start date" htmlFor="ms-start"><input id="ms-start" type="date" value={v.start_date} onChange={(e) => setV({ ...v, start_date: e.target.value })} className={inputCls} /></Labeled>
        <Labeled label="Due date" htmlFor="ms-due"><input id="ms-due" type="date" value={v.due_date} onChange={(e) => setV({ ...v, due_date: e.target.value })} className={inputCls} /></Labeled>
        <div className="sm:col-span-2"><Labeled label="Description (client-facing)" htmlFor="ms-desc"><textarea id="ms-desc" rows={3} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} className={inputCls} /></Labeled></div>
      </div>
      <div className="mt-6 flex justify-end gap-2"><Button size="sm" variant="ghost" onClick={onClose}>Cancel</Button><Button size="sm" loading={save.isPending} disabled={!v.title.trim()} onClick={() => save.mutate()}>Save</Button></div>
    </Modal>
  )
}

function UpdateModal({ projectId, organizationId, update, onClose }: { projectId: number; organizationId: number; update: StaffUpdate | null; onClose: () => void }) {
  const qc = useQueryClient()
  const toast = useToast()
  const [title, setTitle] = useState(update?.title ?? '')
  const [message, setMessage] = useState(update?.message ?? '')
  const [documents, setDocuments] = useState<number[]>(update?.documents ?? [])
  // Documents of this project plus organization-wide ones; clients only ever see those their membership can open.
  const docs = useQuery({
    queryKey: ['admin', 'clients', 'documents', 'org', organizationId],
    queryFn: () => api.get<Paginated<StaffDocument>>('/admin/clients/documents/', { organization: organizationId, page_size: 200 }),
  })
  const attachable = (docs.data?.results ?? []).filter((d) => (d.project === projectId || d.project === null) && d.visibility !== 'STAFF')
  const save = useMutation({
    mutationFn: async (publish: boolean) => {
      const body = { project: projectId, title, message, documents }
      const saved = update ? await api.patch<StaffUpdate>(`/admin/clients/updates/${update.id}/`, body) : await api.post<StaffUpdate>('/admin/clients/updates/', body)
      if (publish) await api.post(`/admin/clients/updates/${saved.id}/publish/`)
    },
    onSuccess: (_d, publish) => { toast.success(publish ? 'Update published to the client' : 'Draft saved'); qc.invalidateQueries({ queryKey: ['admin', 'clients', 'updates', projectId] }); onClose() },
    onError: (e) => toast.error('Not saved', errorMessage(e)),
  })
  return (
    <Modal open onClose={onClose} title={update ? 'Edit update' : 'New project update'} description="Write for the client. Drafts stay internal; publishing notifies the project’s client members." size="lg">
      <div className="space-y-4">
        <Labeled label="Title" htmlFor="up-title"><input id="up-title" value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} /></Labeled>
        <Labeled label="Message" htmlFor="up-msg"><textarea id="up-msg" rows={8} value={message} onChange={(e) => setMessage(e.target.value)} className={inputCls} /></Labeled>
        <fieldset>
          <legend className="mb-1.5 text-[0.8125rem] font-medium">Related documents (optional)</legend>
          <p className="mb-2 text-xs text-ink-3">Attaching never changes who can open a document: each client member only sees the documents their access allows. Staff-only files stay hidden.</p>
          {attachable.length === 0 ? <p className="text-xs text-ink-3">No documents for this project yet.</p> : (
            <ul className="max-h-44 space-y-1.5 overflow-y-auto">
              {attachable.map((d) => (
                <li key={d.id}>
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" className="size-4 accent-accent" checked={documents.includes(d.id)} onChange={(e) => setDocuments((s) => (e.target.checked ? [...s, d.id] : s.filter((x) => x !== d.id)))} />
                    {d.title} <span className="text-xs text-ink-3">· v{d.version_number} · {d.visibility_label}</span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </fieldset>
      </div>
      <div className="mt-6 flex justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={onClose}>Cancel</Button>
        <Button size="sm" variant="secondary" loading={save.isPending && save.variables === false} disabled={!title.trim() || !message.trim()} onClick={() => save.mutate(false)}>Save draft</Button>
        <Button size="sm" loading={save.isPending && save.variables === true} disabled={!title.trim() || !message.trim()} onClick={() => save.mutate(true)}>Publish</Button>
      </div>
    </Modal>
  )
}

function ApprovalModal({ project, onClose }: { project: StaffProject; onClose: () => void }) {
  const opts = useClientOptions()
  const qc = useQueryClient()
  const toast = useToast()
  const docs = useQuery({ queryKey: ['admin', 'clients', 'documents', 'project', project.id], queryFn: () => api.get<Paginated<StaffDocument>>('/admin/clients/documents/', { project: project.id, page_size: 100 }) })
  const milestones = useQuery({ queryKey: ['admin', 'clients', 'milestones', project.id], queryFn: () => api.get<Paginated<StaffMilestone>>('/admin/clients/milestones/', { project: project.id, page_size: 100 }) })
  const [v, setV] = useState({ title: '', description: '', approval_type: 'DELIVERABLE', document: '', milestone: '', due_date: '' })
  const create = useMutation({
    mutationFn: () => api.post('/admin/clients/approvals/', { project: project.id, title: v.title, description: v.description, approval_type: v.approval_type, document: v.document ? Number(v.document) : null, milestone: v.milestone ? Number(v.milestone) : null, due_date: v.due_date || null }),
    onSuccess: () => { toast.success('Approval requested'); qc.invalidateQueries({ queryKey: ['admin', 'clients'] }); onClose() },
    onError: (e) => toast.error('Not created', errorMessage(e)),
  })
  return (
    <Modal open onClose={onClose} title="Request client approval" description="Once issued, a request can’t be edited — only cancelled. The client’s decision is recorded with their name and time." size="lg">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2"><Labeled label="What needs approval?" htmlFor="ap-title"><input id="ap-title" value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} className={inputCls} /></Labeled></div>
        <Labeled label="Type" htmlFor="ap-type">
          <select id="ap-type" value={v.approval_type} onChange={(e) => setV({ ...v, approval_type: e.target.value })} className={inputCls}>
            {(opts.data?.approval_types ?? []).map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </Labeled>
        <Labeled label="Respond by (optional)" htmlFor="ap-due"><input id="ap-due" type="date" value={v.due_date} onChange={(e) => setV({ ...v, due_date: e.target.value })} className={inputCls} /></Labeled>
        <Labeled label="Document (optional)" htmlFor="ap-doc" hint="Must already be shared with the client.">
          <select id="ap-doc" value={v.document} onChange={(e) => setV({ ...v, document: e.target.value })} className={inputCls}>
            <option value="">None</option>
            {(docs.data?.results ?? []).filter((d) => d.visibility !== 'STAFF').map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}
          </select>
        </Labeled>
        <Labeled label="Milestone (optional)" htmlFor="ap-ms">
          <select id="ap-ms" value={v.milestone} onChange={(e) => setV({ ...v, milestone: e.target.value })} className={inputCls}>
            <option value="">None</option>
            {(milestones.data?.results ?? []).map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
          </select>
        </Labeled>
        <div className="sm:col-span-2"><Labeled label="Details for the client" htmlFor="ap-desc"><textarea id="ap-desc" rows={4} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} className={inputCls} /></Labeled></div>
      </div>
      {project.visibility !== 'CLIENT' && <p className="mt-4 rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning">This project is internal, so the client can’t see the request until you make the project visible.</p>}
      <div className="mt-6 flex justify-end gap-2"><Button size="sm" variant="ghost" onClick={onClose}>Cancel</Button><Button size="sm" loading={create.isPending} disabled={!v.title.trim()} onClick={() => create.mutate()}>Send request</Button></div>
    </Modal>
  )
}

export function ClientProjectDetailPage() {
  const { id } = useParams()
  const pid = Number(id)
  const qc = useQueryClient()
  const toast = useToast()
  const opts = useClientOptions()
  const [form, setFormState] = useState<ProjectForm | null>(null)
  const [memberIds, setMemberIdsState] = useState<number[]>([])
  // Unsaved edits survive refetches triggered by other actions on this page
  // (adding a milestone, publishing an update, uploading a document…).
  const formDirty = useRef(false)
  const membersDirty = useRef(false)
  const setForm = (next: ProjectForm) => {
    formDirty.current = true
    setFormState(next)
  }
  const setMemberIds = (update: (s: number[]) => number[]) => {
    membersDirty.current = true
    setMemberIdsState(update)
  }
  const [msModal, setMsModal] = useState<{ m: StaffMilestone | null } | null>(null)
  const [upModal, setUpModal] = useState<{ u: StaffUpdate | null } | null>(null)
  const [resubmitting, setResubmitting] = useState<StaffApproval | null>(null)
  const [uploading, setUploading] = useState(false)
  const [approving, setApproving] = useState(false)
  const [deleting, setDeleting] = useState<null | { kind: 'milestones' | 'updates'; id: number; title: string }>(null)
  const project = useQuery({ queryKey: ['admin', 'clients', 'project', pid], queryFn: () => api.get<StaffProject>(`/admin/clients/projects/${pid}/`) })
  const members = useQuery({ queryKey: ['admin', 'clients', 'memberships', 'for-project', project.data?.organization], queryFn: () => api.get<Paginated<StaffMembership>>('/admin/clients/memberships/', { organization: project.data!.organization, status: 'ACTIVE', page_size: 200 }), enabled: !!project.data })
  const milestones = useQuery({ queryKey: ['admin', 'clients', 'milestones', pid], queryFn: () => api.get<Paginated<StaffMilestone>>('/admin/clients/milestones/', { project: pid, page_size: 200 }) })
  const updates = useQuery({ queryKey: ['admin', 'clients', 'updates', pid], queryFn: () => api.get<Paginated<StaffUpdate>>('/admin/clients/updates/', { project: pid, page_size: 100 }) })
  const docs = useQuery({ queryKey: ['admin', 'clients', 'documents', 'project', pid], queryFn: () => api.get<Paginated<StaffDocument>>('/admin/clients/documents/', { project: pid, page_size: 100 }) })
  const approvals = useQuery({ queryKey: ['admin', 'clients', 'approvals', 'project', pid], queryFn: () => api.get<Paginated<StaffApproval>>('/admin/clients/approvals/', { project: pid, page_size: 100 }) })

  useEffect(() => {
    if (project.data) {
      const p = project.data
      if (!formDirty.current) setFormState({ project_name: p.project_name, project_code: p.project_code, short_description: p.short_description, description: p.description, project_status: p.project_status, start_date: p.start_date, estimated_end_date: p.estimated_end_date, actual_end_date: p.actual_end_date, visibility: p.visibility, internal_notes: p.internal_notes, assigned_staff: p.assigned_staff, client_contact: p.client_contact })
      if (!membersDirty.current) setMemberIdsState(p.member_ids)
    }
  }, [project.data])

  const save = useMutation({
    mutationFn: () => api.patch(`/admin/clients/projects/${pid}/`, form),
    onSuccess: () => { formDirty.current = false; toast.success('Project saved'); qc.invalidateQueries({ queryKey: ['admin', 'clients'] }) },
    onError: (e) => toast.error('Not saved', errorMessage(e)),
  })
  const saveMembers = useMutation({
    mutationFn: () => api.post(`/admin/clients/projects/${pid}/members/`, { membership_ids: memberIds }),
    onSuccess: () => { membersDirty.current = false; toast.success('Project access updated'); qc.invalidateQueries({ queryKey: ['admin', 'clients', 'project', pid] }) },
    onError: (e) => toast.error('Not saved', errorMessage(e)),
  })
  const publishUpdate = useMutation({
    mutationFn: ({ uid, act }: { uid: number; act: 'publish' | 'unpublish' }) => api.post(`/admin/clients/updates/${uid}/${act}/`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'clients', 'updates', pid] }),
    onError: (e) => toast.error('Action failed', errorMessage(e)),
  })
  const remove = useMutation({
    mutationFn: (d: { kind: string; id: number }) => api.delete(`/admin/clients/${d.kind}/${d.id}/`),
    onSuccess: () => { setDeleting(null); qc.invalidateQueries({ queryKey: ['admin', 'clients'] }) },
    onError: (e) => toast.error('Could not delete', errorMessage(e)),
  })
  const cancelApproval = useMutation({
    mutationFn: (aid: number) => api.post(`/admin/clients/approvals/${aid}/cancel/`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'clients', 'approvals'] }),
    onError: (e) => toast.error('Could not cancel', errorMessage(e)),
  })

  if (project.isLoading || !form) return project.isError ? <ErrorState body={errorMessage(project.error)} onRetry={() => project.refetch()} /> : <Spinner />
  const p = project.data!
  const owners = (members.data?.results ?? []).filter((m) => m.effective_capabilities.includes('view_all_projects'))
  const others = (members.data?.results ?? []).filter((m) => !m.effective_capabilities.includes('view_all_projects'))
  return (
    <>
      <PageHeader
        back={<Link to="/admin/clients/projects" className="mb-3 inline-flex items-center gap-1.5 text-xs text-ink-2 hover:text-ink"><Icon name="arrowLeft" size={14} /> Client projects</Link>}
        title={p.project_name}
        description={`${p.organization_name} · ${p.visibility === 'CLIENT' ? 'Visible to the client' : 'Internal — hidden from the client'}`}
        actions={<><Button size="sm" variant="secondary" onClick={() => setUploading(true)}>Upload document</Button><Button size="sm" variant="secondary" onClick={() => setApproving(true)}>Request approval</Button></>}
      />
      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <Card className="p-6">
            <h2 className="mb-4 text-sm font-semibold">Project</h2>
            <ProjectFields value={form} onChange={setForm} />
            <div className="mt-5 flex justify-end"><Button size="sm" loading={save.isPending} onClick={() => save.mutate()}>Save project</Button></div>
          </Card>
          <Card className="p-6">
            <div className="mb-4 flex items-center justify-between"><h2 className="text-sm font-semibold">Milestones</h2><Button size="sm" variant="secondary" onClick={() => setMsModal({ m: null })}>Add milestone</Button></div>
            {(milestones.data?.results ?? []).length === 0 ? <p className="text-sm text-ink-2">No milestones yet.</p> : (
              <ul className="divide-y divide-line text-sm">
                {milestones.data!.results.map((m) => (
                  <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                    <span><span className="font-medium">{m.title}</span> <span className="text-xs text-ink-3">· {m.due_date ? `due ${formatDay(m.due_date)}` : 'no date'}{m.completed_at ? ` · completed ${formatDay(m.completed_at)}` : ''}</span></span>
                    <span className="flex items-center gap-3"><StatusPill status={m.status} label={m.status_label} /><button type="button" className="text-xs text-accent hover:underline" onClick={() => setMsModal({ m })}>Edit</button><button type="button" className="text-xs text-danger hover:underline" onClick={() => setDeleting({ kind: 'milestones', id: m.id, title: m.title })}>Delete</button></span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card className="p-6">
            <div className="mb-4 flex items-center justify-between"><h2 className="text-sm font-semibold">Client-facing updates</h2><Button size="sm" variant="secondary" onClick={() => setUpModal({ u: null })}>New update</Button></div>
            {(updates.data?.results ?? []).length === 0 ? <p className="text-sm text-ink-2">No updates yet.</p> : (
              <ul className="space-y-4">
                {updates.data!.results.map((u) => (
                  <li key={u.id} className="rounded-lg border border-line p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-medium">{u.title}</p>
                      <span className="flex items-center gap-3 text-xs">
                        {u.visibility === 'CLIENT' ? <span className="text-success">Published {formatWhen(u.published_at)}</span> : <span className="text-warning">Internal draft</span>}
                        <button type="button" className="text-accent hover:underline" onClick={() => setUpModal({ u })}>Edit</button>
                        <button type="button" className="text-accent hover:underline" onClick={() => publishUpdate.mutate({ uid: u.id, act: u.visibility === 'CLIENT' ? 'unpublish' : 'publish' })}>{u.visibility === 'CLIENT' ? 'Unpublish' : 'Publish'}</button>
                        <button type="button" className="text-danger hover:underline" onClick={() => setDeleting({ kind: 'updates', id: u.id, title: u.title })}>Delete</button>
                      </span>
                    </div>
                    <p className="mt-1.5 line-clamp-3 text-sm whitespace-pre-line text-ink-2">{u.message}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
        <div className="space-y-6">
          <Card className="p-6">
            <h2 className="mb-1 text-sm font-semibold">Client access</h2>
            <p className="mb-4 text-xs text-ink-3">Owners (and anyone with “see every project”) have full access to all visible projects. Finance contacts automatically get a read-only overview (status, timeline, invoices, financial documents). Tick people below to give them full access to this project: updates, documents and approvals.</p>
            {owners.length > 0 && <p className="mb-3 text-xs text-ink-2">Always: {owners.map((m) => m.user.name || m.user.email).join(', ')}</p>}
            {others.length === 0 ? <p className="text-sm text-ink-2">No other active members in this organization.</p> : (
              <ul className="space-y-2">
                {others.map((m) => (
                  <li key={m.id}>
                    <label className="flex items-center gap-2.5 text-sm">
                      <input type="checkbox" checked={memberIds.includes(m.id)} onChange={(e) => setMemberIds((s) => (e.target.checked ? [...s, m.id] : s.filter((x) => x !== m.id)))} />
                      <span>{m.user.name || m.user.email} <span className="text-xs text-ink-3">· {m.role_label}</span></span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
            <Button size="sm" className="mt-4" variant="secondary" loading={saveMembers.isPending} onClick={() => saveMembers.mutate()}>Save access</Button>
          </Card>
          <Card className="p-6">
            <h2 className="mb-3 text-sm font-semibold">Documents</h2>
            {(docs.data?.results ?? []).length === 0 ? <p className="text-sm text-ink-2">No documents.</p> : (
              <ul className="space-y-2 text-sm">
                {docs.data!.results.map((d) => (
                  <li key={d.id}><span className="font-medium">{d.title}</span><p className="text-xs text-ink-3">{d.category_label} · v{d.version_number} · {d.visibility_label}</p></li>
                ))}
              </ul>
            )}
          </Card>
          <Card className="p-6">
            <h2 className="mb-3 text-sm font-semibold">Approvals</h2>
            {(approvals.data?.results ?? []).length === 0 ? <p className="text-sm text-ink-2">No approval requests.</p> : (
              <ul className="space-y-3 text-sm">
                {approvals.data!.results.map((a) => (
                  <li key={a.id}>
                    <div className="flex items-center justify-between gap-2"><span className="font-medium">{a.title}</span><StatusPill status={a.status} label={a.status_label} /></div>
                    <p className="text-xs text-ink-3">{label(opts.data?.approval_types, a.approval_type)} · requested {formatDay(a.requested_at)}</p>
                    <ApprovalHistory approval={a} />
                    {a.status === 'PENDING' && <button type="button" className="text-xs text-danger hover:underline" onClick={() => cancelApproval.mutate(a.id)}>Cancel request</button>}
                    {a.status === 'REJECTED' && <button type="button" className="text-xs font-medium text-accent hover:underline" onClick={() => setResubmitting(a)}>Resubmit for approval</button>}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
      {msModal && <MilestoneModal projectId={pid} milestone={msModal.m} onClose={() => setMsModal(null)} />}
      {upModal && <UpdateModal projectId={pid} organizationId={p.organization} update={upModal.u} onClose={() => setUpModal(null)} />}
      {resubmitting && <ResubmitApprovalModal approval={resubmitting} onClose={() => setResubmitting(null)} />}
      {uploading && <DocumentUploadModal organizationId={p.organization} projectId={pid} onClose={() => setUploading(false)} />}
      {approving && <ApprovalModal project={p} onClose={() => setApproving(false)} />}
      <ConfirmDialog open={!!deleting} title={`Delete “${deleting?.title ?? ''}”?`} body="This cannot be undone. The deletion is recorded in the activity log." confirmLabel="Delete" loading={remove.isPending} onConfirm={() => deleting && remove.mutate(deleting)} onClose={() => setDeleting(null)} />
    </>
  )
}
