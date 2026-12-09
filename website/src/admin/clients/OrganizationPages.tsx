import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'

import { Button } from '../../components/ui/Button'
import { Icon } from '../../components/ui/Icon'
import { ConfirmDialog, Modal } from '../../components/ui/Modal'
import { ErrorState, Spinner } from '../../components/ui/States'
import { useToast } from '../../components/ui/Toast'
import { api } from '../../lib/api'
import type { Paginated } from '../../lib/types'
import { useCan } from '../auth'
import { inputCls } from '../fields'
import { Card, PageHeader, errorMessage } from '../ui'
import {
  EmptyRow,
  Labeled,
  StatusPill,
  Table,
  Toolbar,
  filterCls,
  formatDay,
  formatWhen,
  useClientOptions,
  useOrganizations,
  type Organization,
  type StaffInvitation,
  type StaffMembership,
  type StaffProject,
} from './shared'

// ---------------------------------------------------------------------------
// Overview
// ---------------------------------------------------------------------------

/** Each figure is only present when the user may view that area (server-side). */
interface Overview {
  organizations?: { active: number; pending: number; suspended: number }
  pending_invitations?: number
  active_projects?: number
  open_tickets?: number
  waiting_for_tavqen?: number
  pending_approvals?: number
  outstanding_invoices?: number
  outstanding_by_currency?: Record<string, string>
  recent_tickets?: { id: number; ticket_number: string; subject: string; organization_name: string; status: string; status_label: string; priority: string }[]
  pending_organizations?: Organization[]
}

export function ClientsOverviewPage() {
  const allowed = useCan()
  const q = useQuery({ queryKey: ['admin', 'clients', 'overview'], queryFn: () => api.get<Overview>('/admin/clients/overview/') })
  if (q.isLoading) return <Spinner />
  if (q.isError || !q.data) return <ErrorState body={errorMessage(q.error)} onRetry={() => q.refetch()} />
  const d = q.data
  const cards: { label: string; value: number | undefined; to: string; note?: string }[] = [
    { label: 'Active organizations', value: d.organizations?.active, to: '/admin/clients/organizations?status=ACTIVE' },
    { label: 'Awaiting approval', value: d.organizations?.pending, to: '/admin/clients/organizations?status=PENDING' },
    { label: 'Pending invitations', value: d.pending_invitations, to: '/admin/clients/invitations?status=PENDING' },
    { label: 'Active client projects', value: d.active_projects, to: '/admin/clients/projects' },
    { label: 'Open support tickets', value: d.open_tickets, to: '/admin/clients/support', note: `${d.waiting_for_tavqen ?? 0} waiting for us` },
    { label: 'Pending approvals', value: d.pending_approvals, to: '/admin/clients/approvals?status=PENDING' },
    { label: 'Outstanding invoices', value: d.outstanding_invoices, to: '/admin/clients/invoices', note: Object.entries(d.outstanding_by_currency ?? {}).map(([c, v]) => `${c} ${v}`).join(' · ') || undefined },
  ]
  const visibleCards = cards.filter((c) => c.value !== undefined)
  return (
    <>
      <PageHeader
        title="Client Management"
        description="Organizations, onboarding, client projects, support and billing for the Client Portal. Client accounts are only ever created by accepting an invitation sent from here — never from website inquiries."
        actions={allowed('client_organizations.create') ? <Link to="/admin/clients/organizations?new=1" className="inline-flex h-9 items-center rounded-full bg-accent px-4 text-[0.8125rem] font-semibold text-on-accent">New organization</Link> : undefined}
      />
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {visibleCards.map((c) => (
          <li key={c.label}>
            <Link to={c.to} className="block h-full rounded-xl border border-line bg-paper p-5 hover:border-accent">
              <p className="text-xs text-ink-2">{c.label}</p>
              <p className="mt-2 font-display text-3xl font-semibold tabular-nums">{c.value}</p>
              {c.note && <p className="mt-1 text-xs text-ink-3">{c.note}</p>}
            </Link>
          </li>
        ))}
      </ul>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        {d.recent_tickets && <Card className="p-5">
          <h2 className="mb-3 text-sm font-semibold">Open tickets</h2>
          {d.recent_tickets.length === 0 ? <p className="text-sm text-ink-2">No open tickets.</p> : (
            <ul className="divide-y divide-line text-sm">
              {d.recent_tickets.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-3 py-2">
                  <Link to={`/admin/clients/support/${t.id}`} className="min-w-0 truncate hover:text-accent"><span className="font-medium">{t.subject}</span> <span className="text-xs text-ink-3">· {t.organization_name}</span></Link>
                  <StatusPill status={t.status} label={t.status_label} />
                </li>
              ))}
            </ul>
          )}
        </Card>}
        {d.pending_organizations && <Card className="p-5">
          <h2 className="mb-3 text-sm font-semibold">Organizations awaiting approval</h2>
          {d.pending_organizations.length === 0 ? <p className="text-sm text-ink-2">None.</p> : (
            <ul className="divide-y divide-line text-sm">
              {d.pending_organizations.map((o) => (
                <li key={o.id} className="flex items-center justify-between gap-3 py-2">
                  <Link to={`/admin/clients/organizations/${o.id}`} className="font-medium hover:text-accent">{o.organization_name}</Link>
                  <span className="text-xs text-ink-3">created {formatDay(o.created_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>}
      </div>
    </>
  )
}

// ---------------------------------------------------------------------------
// Organization form
// ---------------------------------------------------------------------------

type OrgForm = Pick<Organization, 'organization_name' | 'organization_type' | 'primary_contact_name' | 'primary_contact_email' | 'contact_phone' | 'website' | 'billing_address' | 'country' | 'internal_notes' | 'allow_owner_invitations'>
const EMPTY_ORG: OrgForm = { organization_name: '', organization_type: 'COMPANY', primary_contact_name: '', primary_contact_email: '', contact_phone: '', website: '', billing_address: '', country: '', internal_notes: '', allow_owner_invitations: true }

function OrganizationFields({ value, onChange }: { value: OrgForm; onChange: (v: OrgForm) => void }) {
  const opts = useClientOptions()
  const set = <K extends keyof OrgForm>(k: K, v: OrgForm[K]) => onChange({ ...value, [k]: v })
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Labeled label="Organization name" htmlFor="o-name"><input id="o-name" value={value.organization_name} onChange={(e) => set('organization_name', e.target.value)} className={inputCls} /></Labeled>
      <Labeled label="Type" htmlFor="o-type">
        <select id="o-type" value={value.organization_type} onChange={(e) => set('organization_type', e.target.value)} className={inputCls}>
          {(opts.data?.organization_types ?? []).map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
      </Labeled>
      <Labeled label="Primary contact name" htmlFor="o-cname"><input id="o-cname" value={value.primary_contact_name} onChange={(e) => set('primary_contact_name', e.target.value)} className={inputCls} /></Labeled>
      <Labeled label="Primary contact email" htmlFor="o-cemail"><input id="o-cemail" type="email" value={value.primary_contact_email} onChange={(e) => set('primary_contact_email', e.target.value)} className={inputCls} /></Labeled>
      <Labeled label="Phone (optional)" htmlFor="o-phone"><input id="o-phone" value={value.contact_phone} onChange={(e) => set('contact_phone', e.target.value)} className={inputCls} /></Labeled>
      <Labeled label="Website (optional)" htmlFor="o-web"><input id="o-web" type="url" value={value.website} onChange={(e) => set('website', e.target.value)} className={inputCls} placeholder="https://" /></Labeled>
      <Labeled label="Country" htmlFor="o-country"><input id="o-country" value={value.country} onChange={(e) => set('country', e.target.value)} className={inputCls} /></Labeled>
      <Labeled label="Billing address (optional)" htmlFor="o-bill"><textarea id="o-bill" rows={2} value={value.billing_address} onChange={(e) => set('billing_address', e.target.value)} className={inputCls} /></Labeled>
      <div className="sm:col-span-2">
        <Labeled label="Internal notes" htmlFor="o-notes" hint="Staff only. Never shown to the client or included in emails.">
          <textarea id="o-notes" rows={3} value={value.internal_notes} onChange={(e) => set('internal_notes', e.target.value)} className={inputCls} />
        </Labeled>
      </div>
      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input type="checkbox" checked={value.allow_owner_invitations} onChange={(e) => set('allow_owner_invitations', e.target.checked)} />
        Organization owners may invite colleagues (project manager, member, finance contact)
      </label>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Organizations list
// ---------------------------------------------------------------------------

export function OrganizationsListPage() {
  const params = new URLSearchParams(window.location.search)
  const navigate = useNavigate()
  const toast = useToast()
  const qc = useQueryClient()
  const [status, setStatus] = useState(params.get('status') ?? '')
  const [search, setSearch] = useState('')
  const [creating, setCreating] = useState(params.get('new') === '1')
  // Arriving from a CRM lead ("Start a new organization"): contact details are pre-filled and,
  // once created, the organization is linked to that lead. Approval and invitations stay manual.
  const fromLead = (useLocation().state as { fromLead?: number; prefill?: Partial<OrgForm> } | null) ?? null
  const [form, setForm] = useState<OrgForm>(() => ({ ...EMPTY_ORG, ...Object.fromEntries(Object.entries(fromLead?.prefill ?? {}).filter(([, v]) => v)) }))
  const q = useQuery({
    queryKey: ['admin', 'clients', 'organizations', status, search],
    queryFn: () => api.get<Paginated<Organization>>('/admin/clients/organizations/', { organization_status: status, search, page_size: 100 }),
  })
  const create = useMutation({
    mutationFn: async () => {
      const o = await api.post<Organization>('/admin/clients/organizations/', form)
      if (fromLead?.fromLead) {
        try {
          await api.post(`/admin/crm/leads/${fromLead.fromLead}/link-organization/`, { organization: o.id })
        } catch {
          toast.error('Organization created, but not linked to the lead', 'Link it from the lead’s Client onboarding tab.')
        }
      }
      return o
    },
    onSuccess: (o) => {
      toast.success('Organization created', fromLead?.fromLead ? 'Linked to the lead. Approve it to start inviting people.' : 'Approve it to start inviting people.')
      qc.invalidateQueries({ queryKey: ['admin', 'crm'] })
      qc.invalidateQueries({ queryKey: ['admin', 'clients'] })
      navigate(`/admin/clients/organizations/${o.id}`)
    },
    onError: (e) => toast.error('Could not create', errorMessage(e)),
  })
  return (
    <>
      <PageHeader title="Client organizations" description="Every client account belongs to an organization. New organizations start as Pending until approved." actions={<Button size="sm" onClick={() => setCreating(true)}>New organization</Button>} />
      <Toolbar>
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or contact" aria-label="Search organizations" className={`${filterCls} w-60`} />
        <select value={status} onChange={(e) => setStatus(e.target.value)} className={filterCls} aria-label="Status">
          <option value="">All statuses</option>
          <option value="PENDING">Pending approval</option>
          <option value="ACTIVE">Active</option>
          <option value="SUSPENDED">Suspended</option>
          <option value="ARCHIVED">Archived</option>
        </select>
      </Toolbar>
      {q.isLoading ? <Spinner /> : q.isError ? <ErrorState body={errorMessage(q.error)} onRetry={() => q.refetch()} /> : (
        <Table head={['Organization', 'Primary contact', 'Members', 'Projects', 'Status', 'Created']}>
          {q.data!.results.length === 0 && <EmptyRow cols={6} text="No organizations yet. Create one after an engagement is confirmed." />}
          {q.data!.results.map((o) => (
            <tr key={o.id} className="border-t border-line">
              <td className="px-4 py-3"><Link to={`/admin/clients/organizations/${o.id}`} className="font-medium hover:text-accent">{o.organization_name}</Link><p className="text-xs text-ink-3">{o.country}</p></td>
              <td className="px-4 py-3 text-ink-2">{o.primary_contact_name}<p className="text-xs text-ink-3">{o.primary_contact_email}</p></td>
              <td className="px-4 py-3 tabular-nums">{o.member_count}</td>
              <td className="px-4 py-3 tabular-nums">{o.project_count}</td>
              <td className="px-4 py-3"><StatusPill status={o.organization_status} label={o.status_label} /></td>
              <td className="px-4 py-3 text-xs text-ink-2">{formatDay(o.created_at)}</td>
            </tr>
          ))}
        </Table>
      )}
      <Modal open={creating} onClose={() => setCreating(false)} title="New client organization" description="Create the organization once the engagement is confirmed. No one gets access until you approve it and send an invitation." size="lg">
        <OrganizationFields value={form} onChange={setForm} />
        <div className="mt-6 flex justify-end gap-2">
          <Button size="sm" variant="ghost" onClick={() => setCreating(false)}>Cancel</Button>
          <Button size="sm" loading={create.isPending} disabled={!form.organization_name.trim() || !form.primary_contact_name.trim() || !form.primary_contact_email.includes('@')} onClick={() => create.mutate()}>Create organization</Button>
        </div>
      </Modal>
    </>
  )
}

// ---------------------------------------------------------------------------
// Invite modal (shared with the invitations page)
// ---------------------------------------------------------------------------

export function InviteModal({ organizationId, defaultEmail = '', onClose }: { organizationId?: number; defaultEmail?: string; onClose: () => void }) {
  const opts = useClientOptions()
  const orgs = useOrganizations()
  const qc = useQueryClient()
  const toast = useToast()
  const [org, setOrg] = useState(organizationId ? String(organizationId) : '')
  const [email, setEmail] = useState(defaultEmail)
  const [role, setRole] = useState('ORGANIZATION_OWNER')
  const [result, setResult] = useState<StaffInvitation | null>(null)
  const send = useMutation({
    mutationFn: () => api.post<StaffInvitation>('/admin/clients/invitations/', { organization: Number(org), email, invited_role: role }),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ['admin', 'clients'] })
      if (r.emailed) {
        toast.success('Invitation emailed', `${r.email} has 48 hours to accept.`)
        onClose()
      } else setResult(r)
    },
    onError: (e) => toast.error('Invitation not created', errorMessage(e)),
  })
  const active = (orgs.data?.results ?? []).filter((o) => o.organization_status === 'ACTIVE')
  if (result)
    return (
      <Modal open onClose={onClose} title={result.delivery_status === 'manual' ? 'Email is not configured' : 'The email could not be sent'}>
        {result.manual_link ? (
          <>
            <p className="text-sm text-ink-2">The invitation was created but not emailed. Send this single-use link to <strong>{result.email}</strong> through a trusted channel. It is shown only now and expires {formatWhen(result.expires_at)}.</p>
            <div className="mt-3 flex gap-2">
              <input readOnly value={result.manual_link} className={`${inputCls} font-mono text-xs`} onFocus={(e) => e.target.select()} aria-label="Invitation link" />
              <Button size="sm" variant="secondary" onClick={() => navigator.clipboard?.writeText(result.manual_link ?? '').then(() => toast.success('Link copied'))}>Copy</Button>
            </div>
          </>
        ) : (
          <p className="text-sm text-ink-2">The invitation exists but the mail server refused the message. Check the email settings, then use “Resend” on the invitation.</p>
        )}
        <div className="mt-5 flex justify-end"><Button size="sm" onClick={onClose}>Done</Button></div>
      </Modal>
    )
  return (
    <Modal open onClose={onClose} title="Invite a client user" description="The invitation is tied to this email, organization and role. It is single-use and expires.">
      <div className="space-y-4">
        {!organizationId && (
          <Labeled label="Organization" htmlFor="iv-org" hint="Only approved (active) organizations can receive invitations.">
            <select id="iv-org" value={org} onChange={(e) => setOrg(e.target.value)} className={inputCls}>
              <option value="">Choose…</option>
              {active.map((o) => <option key={o.id} value={o.id}>{o.organization_name}</option>)}
            </select>
          </Labeled>
        )}
        <Labeled label="Email" htmlFor="iv-email"><input id="iv-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} /></Labeled>
        <Labeled label="Initial role" htmlFor="iv-role" hint="If the organization has no owner yet, the first person to accept becomes the organization owner.">
          <select id="iv-role" value={role} onChange={(e) => setRole(e.target.value)} className={inputCls}>
            {(opts.data?.roles ?? []).map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </select>
        </Labeled>
      </div>
      <div className="mt-6 flex justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={onClose}>Cancel</Button>
        <Button size="sm" loading={send.isPending} disabled={!org || !email.includes('@')} onClick={() => send.mutate()}>Send invitation</Button>
      </div>
    </Modal>
  )
}

// ---------------------------------------------------------------------------
// Organization detail
// ---------------------------------------------------------------------------

function MemberEditor({ member, onClose }: { member: StaffMembership; onClose: () => void }) {
  const opts = useClientOptions()
  const qc = useQueryClient()
  const toast = useToast()
  const [role, setRole] = useState(member.role)
  const [status, setStatus] = useState(member.status)
  const [overrides, setOverrides] = useState<Record<string, boolean>>(member.permission_overrides ?? {})
  const save = useMutation({
    mutationFn: () => api.patch(`/admin/clients/memberships/${member.id}/`, { role, status, permission_overrides: overrides }),
    onSuccess: () => { toast.success('Member updated'); qc.invalidateQueries({ queryKey: ['admin', 'clients'] }); onClose() },
    onError: (e) => toast.error('Not saved', errorMessage(e)),
  })
  const defaults = new Set(opts.data?.role_defaults[role] ?? [])
  return (
    <Modal open onClose={onClose} title={`${member.user.name || member.user.email}`} description={member.user.email} size="lg">
      <div className="grid gap-4 sm:grid-cols-2">
        <Labeled label="Role" htmlFor="m-role">
          <select id="m-role" value={role} onChange={(e) => setRole(e.target.value)} className={inputCls}>
            {(opts.data?.roles ?? []).map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </select>
        </Labeled>
        <Labeled label="Membership status" htmlFor="m-status" hint="Suspended or removed members lose access immediately.">
          <select id="m-status" value={status} onChange={(e) => setStatus(e.target.value)} className={inputCls}>
            <option value="ACTIVE">Active</option>
            <option value="SUSPENDED">Suspended</option>
            <option value="REVOKED">Removed</option>
          </select>
        </Labeled>
      </div>
      <p className="mt-6 mb-2 text-xs font-semibold tracking-wide text-ink-2 uppercase">Capabilities</p>
      <p className="mb-3 text-xs text-ink-3">Defaults come from the role. Override individual capabilities only when needed.</p>
      <ul className="space-y-2">
        {(opts.data?.capabilities ?? []).map((c) => {
          const has = c.key in overrides ? overrides[c.key] : defaults.has(c.key)
          return (
            <li key={c.key} className="flex items-center justify-between gap-3 rounded-lg border border-line px-3 py-2 text-sm">
              <span>{c.label}{c.key in overrides && <span className="ml-2 text-xs text-warning">overridden</span>}</span>
              <span className="flex items-center gap-2">
                <input type="checkbox" checked={has} aria-label={c.label} onChange={(e) => {
                  const next = { ...overrides }
                  if (e.target.checked === defaults.has(c.key)) delete next[c.key]
                  else next[c.key] = e.target.checked
                  setOverrides(next)
                }} />
              </span>
            </li>
          )
        })}
      </ul>
      <div className="mt-6 flex justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={onClose}>Cancel</Button>
        <Button size="sm" loading={save.isPending} onClick={() => save.mutate()}>Save member</Button>
      </div>
    </Modal>
  )
}

export function OrganizationDetailPage() {
  const { id } = useParams()
  const qc = useQueryClient()
  const toast = useToast()
  const [form, setFormState] = useState<OrgForm | null>(null)
  // Once the user edits, refetches (e.g. after inviting someone) must not overwrite unsaved input.
  const dirty = useRef(false)
  const setForm = (next: OrgForm) => {
    dirty.current = true
    setFormState(next)
  }
  const [inviting, setInviting] = useState(false)
  const [editing, setEditing] = useState<StaffMembership | null>(null)
  const [confirm, setConfirm] = useState<null | { act: string; title: string; body: string }>(null)
  const org = useQuery({ queryKey: ['admin', 'clients', 'organization', id], queryFn: () => api.get<Organization>(`/admin/clients/organizations/${id}/`) })
  const members = useQuery({ queryKey: ['admin', 'clients', 'memberships', id], queryFn: () => api.get<Paginated<StaffMembership>>('/admin/clients/memberships/', { organization: id, page_size: 200 }) })
  const invitations = useQuery({ queryKey: ['admin', 'clients', 'invitations', 'org', id], queryFn: () => api.get<Paginated<StaffInvitation>>('/admin/clients/invitations/', { organization: id, page_size: 100 }) })
  const projects = useQuery({ queryKey: ['admin', 'clients', 'projects', 'org', id], queryFn: () => api.get<Paginated<StaffProject>>('/admin/clients/projects/', { organization: id, page_size: 100 }) })
  useEffect(() => {
    if (org.data && !dirty.current) {
      const { organization_name, organization_type, primary_contact_name, primary_contact_email, contact_phone, website, billing_address, country, internal_notes, allow_owner_invitations } = org.data
      setFormState({ organization_name, organization_type, primary_contact_name, primary_contact_email, contact_phone, website, billing_address, country, internal_notes, allow_owner_invitations })
    }
  }, [org.data])
  const save = useMutation({
    mutationFn: () => api.patch(`/admin/clients/organizations/${id}/`, form),
    onSuccess: () => { dirty.current = false; toast.success('Organization saved'); qc.invalidateQueries({ queryKey: ['admin', 'clients'] }) },
    onError: (e) => toast.error('Not saved', errorMessage(e)),
  })
  const statusAct = useMutation({
    mutationFn: (act: string) => api.post(`/admin/clients/organizations/${id}/${act}/`),
    onSuccess: () => { toast.success('Status updated'); setConfirm(null); qc.invalidateQueries({ queryKey: ['admin', 'clients'] }) },
    onError: (e) => toast.error('Action failed', errorMessage(e)),
  })
  const invAct = useMutation({
    mutationFn: ({ inv, act }: { inv: number; act: 'resend' | 'revoke' }) => api.post<StaffInvitation>(`/admin/clients/invitations/${inv}/${act}/`),
    onSuccess: (r, v) => {
      qc.invalidateQueries({ queryKey: ['admin', 'clients'] })
      if (v.act === 'resend' && r.manual_link) toast.success('New link generated', 'Email is not configured — open the Invitations page to copy it.')
      else toast.success(v.act === 'resend' ? (r.emailed ? 'Invitation resent' : 'Resend failed to email') : 'Invitation revoked')
    },
    onError: (e) => toast.error('Action failed', errorMessage(e)),
  })
  if (org.isLoading || !form) return org.isError ? <ErrorState body={errorMessage(org.error)} onRetry={() => org.refetch()} /> : <Spinner />
  const o = org.data!
  const actions: { act: string; label: string; show: boolean; title: string; body: string }[] = [
    { act: 'approve', label: 'Approve onboarding', show: o.organization_status === 'PENDING', title: 'Approve this organization?', body: 'You can then invite the primary contact. Approval is recorded with your name.' },
    { act: 'suspend', label: 'Suspend', show: o.organization_status === 'ACTIVE', title: 'Suspend portal access?', body: 'Every member of this organization loses access immediately. Data is kept and access can be restored.' },
    { act: 'reactivate', label: 'Reactivate', show: o.organization_status === 'SUSPENDED' || o.organization_status === 'ARCHIVED', title: 'Reactivate this organization?', body: 'Active members regain access immediately.' },
    { act: 'archive', label: 'Archive', show: o.organization_status !== 'ARCHIVED', title: 'Archive this organization?', body: 'Members lose access. Projects, documents, tickets and invoices are preserved.' },
  ]
  return (
    <>
      <PageHeader
        back={<Link to="/admin/clients/organizations" className="mb-3 inline-flex items-center gap-1.5 text-xs text-ink-2 hover:text-ink"><Icon name="arrowLeft" size={14} /> Organizations</Link>}
        title={o.organization_name}
        description={`${o.status_label}${o.approved_at ? ` · approved ${formatDay(o.approved_at)}${o.approved_by ? ` by ${o.approved_by.name}` : ''}` : ''}`}
        actions={
          <>
            {actions.filter((a) => a.show).map((a) => (
              <Button key={a.act} size="sm" variant={a.act === 'approve' || a.act === 'reactivate' ? 'primary' : 'secondary'} onClick={() => setConfirm(a)}>{a.label}</Button>
            ))}
          </>
        }
      />
      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <Card className="p-6">
            <div className="mb-4 flex items-center justify-between"><h2 className="text-sm font-semibold">Details</h2><StatusPill status={o.organization_status} label={o.status_label} /></div>
            <OrganizationFields value={form} onChange={setForm} />
            <div className="mt-5 flex justify-end"><Button size="sm" loading={save.isPending} onClick={() => save.mutate()}>Save details</Button></div>
          </Card>
          <Card className="p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold">Members</h2>
              <Button size="sm" variant="secondary" disabled={o.organization_status !== 'ACTIVE'} onClick={() => setInviting(true)}>Invite</Button>
            </div>
            {o.organization_status !== 'ACTIVE' && <p className="mb-3 text-xs text-warning">Approve or reactivate the organization to send invitations.</p>}
            {members.isLoading ? <Spinner /> : (members.data?.results ?? []).length === 0 ? <p className="text-sm text-ink-2">No members yet. Invite the primary contact ({o.primary_contact_email}).</p> : (
              <ul className="divide-y divide-line text-sm">
                {members.data!.results.map((m) => (
                  <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                    <span><span className="font-medium">{m.user.name || m.user.email}</span> <span className="text-xs text-ink-3">· {m.user.email} · {m.role_label}{m.user.last_login ? ` · last sign-in ${formatDay(m.user.last_login)}` : ' · never signed in'}</span></span>
                    <span className="flex items-center gap-3"><StatusPill status={m.status} label={m.status === 'REVOKED' ? 'Removed' : m.status.charAt(0) + m.status.slice(1).toLowerCase()} /><button type="button" className="text-xs font-medium text-accent hover:underline" onClick={() => setEditing(m)}>Manage</button></span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card className="p-6">
            <h2 className="mb-4 text-sm font-semibold">Invitations</h2>
            {(invitations.data?.results ?? []).length === 0 ? <p className="text-sm text-ink-2">No invitations yet.</p> : (
              <ul className="divide-y divide-line text-sm">
                {invitations.data!.results.map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                    <span><span className="font-medium">{i.email}</span> <span className="text-xs text-ink-3">· {i.role_label} · {i.delivery_label} · sent {i.send_count}× · {i.status === 'PENDING' ? `expires ${formatWhen(i.expires_at)}` : i.accepted_at ? `accepted ${formatWhen(i.accepted_at)}` : ''}{i.invited_by_client ? ' · invited by client owner' : ''}</span></span>
                    <span className="flex items-center gap-3">
                      <StatusPill status={i.status} label={i.status.charAt(0) + i.status.slice(1).toLowerCase()} />
                      {(i.status === 'PENDING' || i.status === 'EXPIRED') && <button type="button" className="text-xs font-medium text-accent hover:underline" onClick={() => invAct.mutate({ inv: i.id, act: 'resend' })}>Resend</button>}
                      {i.status === 'PENDING' && <button type="button" className="text-xs text-danger hover:underline" onClick={() => invAct.mutate({ inv: i.id, act: 'revoke' })}>Revoke</button>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
        <div className="space-y-6">
          <Card className="p-6">
            <div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-semibold">Projects</h2><Link to={`/admin/clients/projects?new=1&organization=${o.id}`} className="text-xs font-medium text-accent hover:underline">New project</Link></div>
            {(projects.data?.results ?? []).length === 0 ? <p className="text-sm text-ink-2">No projects yet.</p> : (
              <ul className="space-y-2 text-sm">
                {projects.data!.results.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-2">
                    <Link to={`/admin/clients/projects/${p.id}`} className="font-medium hover:text-accent">{p.project_name}</Link>
                    <StatusPill status={p.project_status} label={p.status_label} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card className="p-6 text-sm">
            <h2 className="mb-3 font-semibold">Shortcuts</h2>
            <ul className="space-y-1.5">
              <li><Link to={`/admin/clients/support?organization=${o.id}`} className="text-accent hover:underline">Support tickets</Link></li>
              <li><Link to={`/admin/clients/documents?organization=${o.id}`} className="text-accent hover:underline">Documents</Link></li>
              <li><Link to={`/admin/clients/invoices?organization=${o.id}`} className="text-accent hover:underline">Invoices</Link></li>
              <li><Link to={`/admin/clients/activity?search=${encodeURIComponent(o.organization_name)}`} className="text-accent hover:underline">Activity log</Link></li>
            </ul>
            <p className="mt-4 text-xs text-ink-3">Created {formatDay(o.created_at)}{o.created_by ? ` by ${o.created_by.name}` : ''}. Organizations are archived, never deleted.</p>
          </Card>
        </div>
      </div>
      {inviting && <InviteModal organizationId={o.id} defaultEmail={(members.data?.results ?? []).length === 0 ? o.primary_contact_email : ''} onClose={() => setInviting(false)} />}
      {editing && <MemberEditor member={editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog open={!!confirm} tone={confirm?.act === 'approve' || confirm?.act === 'reactivate' ? 'primary' : 'danger'} title={confirm?.title ?? ''} body={confirm?.body ?? ''} confirmLabel="Confirm" loading={statusAct.isPending} onConfirm={() => confirm && statusAct.mutate(confirm.act)} onClose={() => setConfirm(null)} />
    </>
  )
}

