import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'

import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { ErrorState, Spinner } from '../../components/ui/States'
import { useToast } from '../../components/ui/Toast'
import { api } from '../../lib/api'
import type { Paginated } from '../../lib/types'
import { inputCls } from '../fields'
import { PageHeader, errorMessage } from '../ui'
import { InviteModal } from './OrganizationPages'
import { EmptyRow, StatusPill, Table, Toolbar, filterCls, formatDay, formatWhen, useOrganizations, type StaffInvitation, type StaffMembership } from './shared'

export function InvitationsPage() {
  const params = new URLSearchParams(window.location.search)
  const qc = useQueryClient()
  const toast = useToast()
  const orgs = useOrganizations()
  const [status, setStatus] = useState(params.get('status') ?? '')
  const [org, setOrg] = useState('')
  const [search, setSearch] = useState('')
  const [inviting, setInviting] = useState(false)
  const [link, setLink] = useState<StaffInvitation | null>(null)
  const q = useQuery({
    queryKey: ['admin', 'clients', 'invitations', status, org, search],
    queryFn: () => api.get<Paginated<StaffInvitation>>('/admin/clients/invitations/', { status, organization: org, search, page_size: 100 }),
  })
  const act = useMutation({
    mutationFn: ({ id, a }: { id: number; a: 'resend' | 'revoke' }) => api.post<StaffInvitation>(`/admin/clients/invitations/${id}/${a}/`),
    onSuccess: (r, v) => {
      qc.invalidateQueries({ queryKey: ['admin', 'clients'] })
      if (v.a === 'resend' && r.manual_link) setLink(r)
      else if (v.a === 'resend' && r.emailed) toast.success('Invitation resent', 'A fresh link was emailed; the previous link no longer works.')
      else if (v.a === 'resend') toast.error('Email failed', 'The mail server refused the message. Check email settings.')
      else toast.success('Invitation revoked')
    },
    onError: (e) => toast.error('Action failed', errorMessage(e)),
  })
  return (
    <>
      <PageHeader title="Invitations" description="Invitations are not accounts. An account is created only when the invited person accepts the secure, single-use link." actions={<Button size="sm" onClick={() => setInviting(true)}>New invitation</Button>} />
      <Toolbar>
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search email" aria-label="Search invitations" className={`${filterCls} w-56`} />
        <select value={status} onChange={(e) => setStatus(e.target.value)} className={filterCls} aria-label="Status">
          <option value="">All statuses</option><option value="PENDING">Pending</option><option value="ACCEPTED">Accepted</option><option value="EXPIRED">Expired</option><option value="REVOKED">Revoked</option>
        </select>
        <select value={org} onChange={(e) => setOrg(e.target.value)} className={filterCls} aria-label="Organization">
          <option value="">All organizations</option>
          {(orgs.data?.results ?? []).map((o) => <option key={o.id} value={o.id}>{o.organization_name}</option>)}
        </select>
      </Toolbar>
      {q.isLoading ? <Spinner /> : q.isError ? <ErrorState body={errorMessage(q.error)} onRetry={() => q.refetch()} /> : (
        <Table head={['Email', 'Organization', 'Role', 'Delivery', 'Status', 'Dates', '']} minWidth={900}>
          {q.data!.results.length === 0 && <EmptyRow cols={7} text="No invitations." />}
          {q.data!.results.map((i) => (
            <tr key={i.id} className="border-t border-line">
              <td className="px-4 py-3 font-medium">{i.email}{i.invited_by_client && <p className="text-xs font-normal text-ink-3">invited by client owner</p>}</td>
              <td className="px-4 py-3"><Link to={`/admin/clients/organizations/${i.organization}`} className="hover:text-accent">{i.organization_name}</Link></td>
              <td className="px-4 py-3 text-ink-2">{i.role_label}</td>
              <td className="px-4 py-3 text-xs text-ink-2">{i.delivery_label}<p className="text-ink-3">sent {i.send_count}×{i.last_sent_at ? `, last ${formatWhen(i.last_sent_at)}` : ''}</p></td>
              <td className="px-4 py-3"><StatusPill status={i.status} label={i.status.charAt(0) + i.status.slice(1).toLowerCase()} /></td>
              <td className="px-4 py-3 text-xs text-ink-2">Created {formatDay(i.created_at)}{i.invited_by ? ` by ${i.invited_by.name}` : ''}<p className="text-ink-3">{i.accepted_at ? `Accepted ${formatWhen(i.accepted_at)} (${i.accepted_user_email})` : i.revoked_at ? `Revoked ${formatWhen(i.revoked_at)}` : `Expires ${formatWhen(i.expires_at)}`}</p></td>
              <td className="px-4 py-3 text-right whitespace-nowrap">
                {(i.status === 'PENDING' || i.status === 'EXPIRED') && <button type="button" className="mr-3 text-xs font-medium text-accent hover:underline" onClick={() => act.mutate({ id: i.id, a: 'resend' })}>Resend</button>}
                {i.status === 'PENDING' && <button type="button" className="text-xs text-danger hover:underline" onClick={() => act.mutate({ id: i.id, a: 'revoke' })}>Revoke</button>}
              </td>
            </tr>
          ))}
        </Table>
      )}
      {inviting && <InviteModal onClose={() => setInviting(false)} />}
      <Modal open={!!link} onClose={() => setLink(null)} title="New invitation link (email not configured)">
        <p className="text-sm text-ink-2">Share this single-use link with <strong>{link?.email}</strong> through a trusted channel. The previous link no longer works. It is shown only once.</p>
        <input readOnly value={link?.manual_link ?? ''} onFocus={(e) => e.target.select()} className={`${inputCls} mt-3 font-mono text-xs`} aria-label="Invitation link" />
        <div className="mt-5 flex justify-end"><Button size="sm" onClick={() => setLink(null)}>Done</Button></div>
      </Modal>
    </>
  )
}

export function ClientUsersPage() {
  const orgs = useOrganizations()
  const [org, setOrg] = useState('')
  const [status, setStatus] = useState('ACTIVE')
  const [search, setSearch] = useState('')
  const q = useQuery({
    queryKey: ['admin', 'clients', 'memberships', 'all', org, status, search],
    queryFn: () => api.get<Paginated<StaffMembership>>('/admin/clients/memberships/', { organization: org, status, search, page_size: 200 }),
  })
  return (
    <>
      <PageHeader title="Client users" description="Individual client accounts and their organization memberships. Each person has their own credentials; manage roles and access from the organization page." />
      <Toolbar>
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or email" aria-label="Search users" className={`${filterCls} w-56`} />
        <select value={org} onChange={(e) => setOrg(e.target.value)} className={filterCls} aria-label="Organization">
          <option value="">All organizations</option>
          {(orgs.data?.results ?? []).map((o) => <option key={o.id} value={o.id}>{o.organization_name}</option>)}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className={filterCls} aria-label="Status">
          <option value="">Any status</option><option value="ACTIVE">Active</option><option value="SUSPENDED">Suspended</option><option value="REVOKED">Removed</option>
        </select>
      </Toolbar>
      {q.isLoading ? <Spinner /> : q.isError ? <ErrorState body={errorMessage(q.error)} onRetry={() => q.refetch()} /> : (
        <Table head={['Person', 'Organization', 'Role', 'Status', 'Email verified', 'Last sign-in']}>
          {q.data!.results.length === 0 && <EmptyRow cols={6} text="No client users match." />}
          {q.data!.results.map((m) => (
            <tr key={m.id} className="border-t border-line">
              <td className="px-4 py-3"><p className="font-medium">{m.user.name || '—'}</p><p className="text-xs text-ink-3">{m.user.email}</p></td>
              <td className="px-4 py-3"><Link to={`/admin/clients/organizations/${m.organization}`} className="hover:text-accent">{m.organization_name}</Link></td>
              <td className="px-4 py-3 text-ink-2">{m.role_label}</td>
              <td className="px-4 py-3"><StatusPill status={m.status} label={m.status === 'REVOKED' ? 'Removed' : m.status.charAt(0) + m.status.slice(1).toLowerCase()} /></td>
              <td className="px-4 py-3 text-xs text-ink-2">{formatDay(m.email_verified_at)}</td>
              <td className="px-4 py-3 text-xs text-ink-2">{m.user.last_login ? formatWhen(m.user.last_login) : 'Never'}</td>
            </tr>
          ))}
        </Table>
      )}
    </>
  )
}

interface LogRow { id: number; actor_email: string; action: string; action_label: string; resource: string; object_id: string; object_repr: string; changes: Record<string, unknown>; ip_address: string | null; created_at: string }

const RESOURCES = [
  ['', 'All activity'], ['client-organization', 'Organizations'], ['client-invitation', 'Invitations'], ['client-membership', 'Memberships'],
  ['client-project', 'Projects'], ['client-milestone', 'Milestones'], ['client-update', 'Project updates'], ['client-document', 'Documents'],
  ['client-ticket', 'Support'], ['client-approval', 'Approvals'], ['client-invoice', 'Invoices'], ['client-payment', 'Payments'], ['client-auth', 'Client sign-ins'],
]

export function ClientActivityPage() {
  const params = new URLSearchParams(window.location.search)
  const [resource, setResource] = useState('')
  const [search, setSearch] = useState(params.get('search') ?? '')
  const [page, setPage] = useState(1)
  const q = useQuery({
    queryKey: ['admin', 'clients', 'activity', resource, search, page],
    queryFn: () => api.get<Paginated<LogRow>>('/admin/clients/activity/', { resource, search, page, page_size: 50 }),
  })
  return (
    <>
      <PageHeader title="Client activity log" description="Every important Client Portal action by staff and clients: onboarding, membership changes, documents, approvals, billing and sign-ins." />
      <Toolbar>
        <select value={resource} onChange={(e) => { setResource(e.target.value); setPage(1) }} className={filterCls} aria-label="Area">
          {RESOURCES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <input type="search" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1) }} placeholder="Search person or record" aria-label="Search activity" className={`${filterCls} w-60`} />
      </Toolbar>
      {q.isLoading ? <Spinner /> : q.isError ? <ErrorState body={errorMessage(q.error)} onRetry={() => q.refetch()} /> : (
        <>
          <Table head={['When', 'Who', 'Action', 'Record', 'Details']} minWidth={860}>
            {q.data!.results.length === 0 && <EmptyRow cols={5} text="No activity recorded yet." />}
            {q.data!.results.map((r) => (
              <tr key={r.id} className="border-t border-line align-top">
                <td className="px-4 py-3 text-xs whitespace-nowrap text-ink-2">{formatWhen(r.created_at)}</td>
                <td className="px-4 py-3 text-xs">{r.actor_email || '—'}{r.ip_address && <p className="text-ink-3">{r.ip_address}</p>}</td>
                <td className="px-4 py-3 text-xs">{r.action_label}<p className="text-ink-3">{r.resource.replace('client-', '')}</p></td>
                <td className="px-4 py-3 text-xs">{r.object_repr || '—'}</td>
                <td className="max-w-sm px-4 py-3 font-mono text-[0.6875rem] break-words text-ink-2">{Object.keys(r.changes).length ? JSON.stringify(r.changes) : ''}</td>
              </tr>
            ))}
          </Table>
          <div className="mt-4 flex justify-center gap-2">
            <Button size="sm" variant="secondary" disabled={page === 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
            <Button size="sm" variant="secondary" disabled={!q.data!.next} onClick={() => setPage((p) => p + 1)}>Next</Button>
          </div>
        </>
      )}
    </>
  )
}
