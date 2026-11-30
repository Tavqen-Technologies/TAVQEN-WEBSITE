import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'

import { Button } from '../../components/ui/Button'
import { ConfirmDialog, Modal } from '../../components/ui/Modal'
import { ErrorState, Spinner } from '../../components/ui/States'
import { useToast } from '../../components/ui/Toast'
import { API_BASE, api } from '../../lib/api'
import type { Paginated } from '../../lib/types'
import { inputCls } from '../fields'
import { PageHeader, errorMessage } from '../ui'
import { ApprovalHistory, ResubmitApprovalModal } from './ApprovalTools'
import { EmptyRow, Labeled, StatusPill, Table, Toolbar, bytes, filterCls, formatDay, formatWhen, label, useClientOptions, useOrganizations, type StaffApproval, type StaffDocument, type StaffProject } from './shared'

export const staffDocDownload = (id: number) => `${API_BASE}/admin/clients/documents/${id}/download/`

export function DocumentUploadModal({ organizationId, projectId, onClose }: { organizationId?: number; projectId?: number; onClose: () => void }) {
  const opts = useClientOptions()
  const orgs = useOrganizations()
  const qc = useQueryClient()
  const toast = useToast()
  const [org, setOrg] = useState(organizationId ? String(organizationId) : '')
  const [project, setProject] = useState(projectId ? String(projectId) : '')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState('PROJECT')
  const [visibility, setVisibility] = useState(projectId ? 'PROJECT' : 'ORGANIZATION')
  const [file, setFile] = useState<File | null>(null)
  const projects = useQuery({ queryKey: ['admin', 'clients', 'projects', 'org', org], queryFn: () => api.get<Paginated<StaffProject>>('/admin/clients/projects/', { organization: org, page_size: 100 }), enabled: !!org })
  const upload = useMutation({
    mutationFn: () => {
      const fd = new FormData()
      fd.append('organization', org)
      if (project) fd.append('project', project)
      fd.append('title', title || file?.name || 'Document')
      fd.append('description', description)
      fd.append('category', category)
      fd.append('visibility', visibility)
      fd.append('file', file!)
      return api.post('/admin/clients/documents/', fd)
    },
    onSuccess: () => {
      toast.success('Document uploaded', visibility === 'STAFF' ? 'It is private to Tavqen staff.' : 'Clients with access have been notified.')
      qc.invalidateQueries({ queryKey: ['admin', 'clients'] })
      onClose()
    },
    onError: (e) => toast.error('Upload failed', errorMessage(e)),
  })
  return (
    <Modal open onClose={onClose} title="Upload a client document" description={`Stored privately and downloaded only through authorised links. Allowed: ${(opts.data?.allowed_file_types ?? []).map((t) => t.replace('.', '')).join(', ')} · max ${opts.data?.max_document_mb ?? 10} MB.`} size="lg">
      <div className="grid gap-4 sm:grid-cols-2">
        {!organizationId && (
          <Labeled label="Organization" htmlFor="d-org">
            <select id="d-org" value={org} onChange={(e) => { setOrg(e.target.value); setProject('') }} className={inputCls}>
              <option value="">Choose…</option>
              {(orgs.data?.results ?? []).map((o) => <option key={o.id} value={o.id}>{o.organization_name}</option>)}
            </select>
          </Labeled>
        )}
        <Labeled label="Project (optional)" htmlFor="d-project">
          <select id="d-project" value={project} disabled={!!projectId || !org} onChange={(e) => setProject(e.target.value)} className={inputCls}>
            <option value="">Organization-wide</option>
            {(projects.data?.results ?? []).map((p) => <option key={p.id} value={p.id}>{p.project_name}</option>)}
          </select>
        </Labeled>
        <Labeled label="Title" htmlFor="d-title"><input id="d-title" value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} placeholder="Defaults to the file name" /></Labeled>
        <Labeled label="Category" htmlFor="d-cat">
          <select id="d-cat" value={category} onChange={(e) => setCategory(e.target.value)} className={inputCls}>
            {(opts.data?.document_categories ?? []).map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </Labeled>
        <div className="sm:col-span-2">
          <Labeled label="Who can see it" htmlFor="d-vis">
            <select id="d-vis" value={visibility} onChange={(e) => setVisibility(e.target.value)} className={inputCls}>
              {(opts.data?.document_visibility ?? []).map((c) => <option key={c.value} value={c.value} disabled={c.value === 'PROJECT' && !project}>{c.label}</option>)}
            </select>
          </Labeled>
        </div>
        <div className="sm:col-span-2"><Labeled label="Description (optional, client-facing)" htmlFor="d-desc"><textarea id="d-desc" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className={inputCls} /></Labeled></div>
        <div className="sm:col-span-2"><Labeled label="File" htmlFor="d-file"><input id="d-file" type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="text-sm" /></Labeled></div>
      </div>
      <div className="mt-6 flex justify-end gap-2"><Button size="sm" variant="ghost" onClick={onClose}>Cancel</Button><Button size="sm" loading={upload.isPending} disabled={!org || !file} onClick={() => upload.mutate()}>Upload</Button></div>
    </Modal>
  )
}

export function ClientDocumentsPage() {
  const params = new URLSearchParams(window.location.search)
  const opts = useClientOptions()
  const orgs = useOrganizations()
  const qc = useQueryClient()
  const toast = useToast()
  const [org, setOrg] = useState(params.get('organization') ?? '')
  const [visibility, setVisibility] = useState('')
  const [search, setSearch] = useState('')
  const [uploading, setUploading] = useState(false)
  const [deleting, setDeleting] = useState<StaffDocument | null>(null)
  const [versionFor, setVersionFor] = useState<StaffDocument | null>(null)
  const [versionFile, setVersionFile] = useState<File | null>(null)
  const q = useQuery({
    queryKey: ['admin', 'clients', 'documents', org, visibility, search],
    queryFn: () => api.get<Paginated<StaffDocument>>('/admin/clients/documents/', { organization: org, visibility, search, page_size: 100 }),
  })
  const remove = useMutation({
    mutationFn: (id: number) => api.delete(`/admin/clients/documents/${id}/`),
    onSuccess: () => { toast.success('Document deleted'); setDeleting(null); qc.invalidateQueries({ queryKey: ['admin', 'clients', 'documents'] }) },
    onError: (e) => toast.error('Could not delete', errorMessage(e)),
  })
  const newVersion = useMutation({
    mutationFn: () => { const fd = new FormData(); fd.append('file', versionFile!); return api.post(`/admin/clients/documents/${versionFor!.id}/new-version/`, fd) },
    onSuccess: () => { toast.success('New version uploaded', 'The previous file is kept in history.'); setVersionFor(null); setVersionFile(null); qc.invalidateQueries({ queryKey: ['admin', 'clients', 'documents'] }) },
    onError: (e) => toast.error('Upload failed', errorMessage(e)),
  })
  const changeVisibility = useMutation({
    mutationFn: ({ id, v }: { id: number; v: string }) => api.patch(`/admin/clients/documents/${id}/`, { visibility: v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'clients', 'documents'] }),
    onError: (e) => toast.error('Not changed', errorMessage(e)),
  })
  return (
    <>
      <PageHeader title="Client documents" description="Private files shared with client organizations. Nothing here is reachable through public media URLs." actions={<Button size="sm" onClick={() => setUploading(true)}>Upload document</Button>} />
      <Toolbar>
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search title or file" aria-label="Search documents" className={`${filterCls} w-56`} />
        <select value={org} onChange={(e) => setOrg(e.target.value)} className={filterCls} aria-label="Organization">
          <option value="">All organizations</option>
          {(orgs.data?.results ?? []).map((o) => <option key={o.id} value={o.id}>{o.organization_name}</option>)}
        </select>
        <select value={visibility} onChange={(e) => setVisibility(e.target.value)} className={filterCls} aria-label="Visibility">
          <option value="">Any visibility</option>
          {(opts.data?.document_visibility ?? []).map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
      </Toolbar>
      {q.isLoading ? <Spinner /> : q.isError ? <ErrorState body={errorMessage(q.error)} onRetry={() => q.refetch()} /> : (
        <Table head={['Document', 'Organization / project', 'Visibility', 'Uploaded', '']} minWidth={900}>
          {q.data!.results.length === 0 && <EmptyRow cols={5} text="No documents." />}
          {q.data!.results.map((d) => (
            <tr key={d.id} className="border-t border-line">
              <td className="px-4 py-3"><a href={staffDocDownload(d.id)} className="font-medium hover:text-accent">{d.title}</a><p className="text-xs text-ink-3">{d.category_label} · {d.original_filename} · {bytes(d.size_bytes)}</p></td>
              <td className="px-4 py-3 text-ink-2"><Link to={`/admin/clients/organizations/${d.organization}`} className="hover:text-accent">{d.organization_name}</Link>{d.project_name && <p className="text-xs text-ink-3">{d.project_name}</p>}</td>
              <td className="px-4 py-3">
                <select aria-label={`Visibility of ${d.title}`} value={d.visibility} onChange={(e) => changeVisibility.mutate({ id: d.id, v: e.target.value })} className="max-w-[14rem] rounded-lg border border-line bg-paper px-2 py-1.5 text-xs">
                  {(opts.data?.document_visibility ?? []).map((c) => <option key={c.value} value={c.value} disabled={c.value === 'PROJECT' && !d.project}>{c.label}</option>)}
                </select>
              </td>
              <td className="px-4 py-3 text-xs text-ink-2">{formatWhen(d.uploaded_at)}{d.uploaded_by && <p className="text-ink-3">{d.uploaded_by.name}</p>}</td>
              <td className="px-4 py-3 text-right whitespace-nowrap">
                <button type="button" className="mr-3 text-xs font-medium text-accent hover:underline" onClick={() => setVersionFor(d)}>New version</button>
                <button type="button" className="text-xs text-danger hover:underline" onClick={() => setDeleting(d)}>Delete</button>
              </td>
            </tr>
          ))}
        </Table>
      )}
      {uploading && <DocumentUploadModal onClose={() => setUploading(false)} />}
      <Modal open={!!versionFor} onClose={() => setVersionFor(null)} title={`New version of “${versionFor?.title ?? ''}”`} description="The current file is kept in history (hidden from clients). Pending approvals and linked invoices move to the new version.">
        <input type="file" onChange={(e) => setVersionFile(e.target.files?.[0] ?? null)} aria-label="New file" className="text-sm" />
        <div className="mt-5 flex justify-end gap-2"><Button size="sm" variant="ghost" onClick={() => setVersionFor(null)}>Cancel</Button><Button size="sm" loading={newVersion.isPending} disabled={!versionFile} onClick={() => newVersion.mutate()}>Upload version</Button></div>
      </Modal>
      <ConfirmDialog open={!!deleting} title={`Delete “${deleting?.title ?? ''}”?`} body="The file is permanently removed from storage and clients lose access. The deletion is recorded in the activity log." confirmLabel="Delete document" loading={remove.isPending} onConfirm={() => deleting && remove.mutate(deleting.id)} onClose={() => setDeleting(null)} />
    </>
  )
}

export function ClientApprovalsPage() {
  const params = new URLSearchParams(window.location.search)
  const opts = useClientOptions()
  const qc = useQueryClient()
  const toast = useToast()
  const [status, setStatus] = useState(params.get('status') ?? '')
  const [resubmitting, setResubmitting] = useState<StaffApproval | null>(null)
  const q = useQuery({ queryKey: ['admin', 'clients', 'approvals', status], queryFn: () => api.get<Paginated<StaffApproval>>('/admin/clients/approvals/', { status, page_size: 100 }) })
  const cancel = useMutation({
    mutationFn: (id: number) => api.post(`/admin/clients/approvals/${id}/cancel/`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'clients', 'approvals'] }),
    onError: (e) => toast.error('Could not cancel', errorMessage(e)),
  })
  return (
    <>
      <PageHeader title="Client approvals" description="Requests for client sign-off and the recorded decisions. Create new requests from a client project." />
      <Toolbar>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className={filterCls} aria-label="Status">
          <option value="">All</option><option value="PENDING">Pending</option><option value="APPROVED">Approved</option><option value="REJECTED">Changes requested</option><option value="CANCELLED">Cancelled</option>
        </select>
      </Toolbar>
      {q.isLoading ? <Spinner /> : q.isError ? <ErrorState body={errorMessage(q.error)} onRetry={() => q.refetch()} /> : (
        <Table head={['Request', 'Project', 'Status', 'Decision', '']} minWidth={860}>
          {q.data!.results.length === 0 && <EmptyRow cols={5} text="No approval requests." />}
          {q.data!.results.map((a) => (
            <tr key={a.id} className="border-t border-line align-top">
              <td className="px-4 py-3"><p className="font-medium">{a.title}</p><p className="text-xs text-ink-3">{label(opts.data?.approval_types, a.approval_type)} · requested {formatDay(a.requested_at)}{a.requested_by ? ` by ${a.requested_by.name}` : ''}</p></td>
              <td className="px-4 py-3 text-ink-2"><Link to={`/admin/clients/projects/${a.project}`} className="hover:text-accent">{a.project_name}</Link><p className="text-xs text-ink-3">{a.organization_name}</p></td>
              <td className="px-4 py-3"><StatusPill status={a.status} label={a.status_label} /></td>
              <td className="px-4 py-3 text-xs text-ink-2">{a.history.length ? <ApprovalHistory approval={a} /> : '—'}{a.round > 1 && a.status === 'PENDING' && <p className="mt-1 text-ink-3">Round {a.round} waiting for the client</p>}</td>
              <td className="px-4 py-3 text-right">
                {a.status === 'PENDING' && <button type="button" className="text-xs text-danger hover:underline" onClick={() => cancel.mutate(a.id)}>Cancel</button>}
                {a.status === 'REJECTED' && <button type="button" className="text-xs font-medium text-accent hover:underline" onClick={() => setResubmitting(a)}>Resubmit</button>}
              </td>
            </tr>
          ))}
        </Table>
      )}
      {resubmitting && <ResubmitApprovalModal approval={resubmitting} onClose={() => setResubmitting(null)} />}
    </>
  )
}
