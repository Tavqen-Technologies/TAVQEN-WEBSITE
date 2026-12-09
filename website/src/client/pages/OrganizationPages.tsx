import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'

import { Button } from '../../components/ui/Button'
import { ConfirmDialog, Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { api } from '../../lib/api'
import { useClientAuth } from '../auth'
import { Icon } from '../../components/ui/Icon'
import type { Capability, ClientSession, Invitation, Member } from '../types'
import { Empty, Field, LoadError, Loading, PageTitle, ResponsiveTable, Section, StatusPill, clientInputCls, fieldError, formatDay, formatWhen, friendlyError } from '../ui'

const CAPABILITY_TEXT: { key: Capability; label: string }[] = [
  { key: 'view_all_projects', label: 'See all of the organization’s projects' },
  { key: 'view_project_list', label: 'See a read-only overview of every project' },
  { key: 'view_documents', label: 'View and download shared documents' },
  { key: 'respond_approvals', label: 'Approve deliverables or request changes' },
  { key: 'submit_tickets', label: 'Open and reply to support requests' },
  { key: 'view_all_tickets', label: 'See all support requests of the organization' },
  { key: 'view_invoices', label: 'View invoices and payments' },
  { key: 'invite_members', label: 'Invite colleagues' },
  { key: 'manage_members', label: 'Change roles of and remove members' },
]

const ASSIGNABLE = [
  { value: 'PROJECT_MANAGER', label: 'Project manager', help: 'Sees all tickets, can approve deliverables on their projects.' },
  { value: 'MEMBER', label: 'Member', help: 'Sees projects they are added to and shared documents.' },
  { value: 'FINANCE_CONTACT', label: 'Finance contact', help: 'Sees invoices, payments and financial documents.' },
]

export function OrganizationPage() {
  const { session } = useClientAuth()
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [message, setMessage] = useState('')
  const request = useMutation({
    mutationFn: () => api.post<{ ticket_number: string; id: number }>('/client/organization/change-request/', { message }),
    onSuccess: (t) => {
      toast.success('Request sent', `Reference ${t.ticket_number}.`)
      setOpen(false)
      setMessage('')
    },
  })
  if (!session) return null
  const o = session.organization
  return (
    <>
      <PageTitle
        title={o.organization_name}
        description="Your organization’s details as Tavqen has them. Ask us to change anything that’s out of date."
        actions={
          <>
            <Link to="/client/organization/members" className="inline-flex h-10 items-center rounded-[var(--radius-md)] border border-line bg-paper px-4 text-sm font-medium hover:border-accent">Members</Link>
            <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>Request a change</Button>
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
      <Section title="Details" className="lg:col-span-2">
        <dl className="grid gap-5 text-sm sm:grid-cols-2">
          <div><dt className="text-xs text-ink-3">Organization type</dt><dd className="mt-0.5">{o.type_label}</dd></div>
          <div><dt className="text-xs text-ink-3">Country</dt><dd className="mt-0.5">{o.country || '—'}</dd></div>
          <div><dt className="text-xs text-ink-3">Primary contact</dt><dd className="mt-0.5">{o.primary_contact_name}<span className="block text-ink-2">{o.primary_contact_email}</span></dd></div>
          <div><dt className="text-xs text-ink-3">Phone</dt><dd className="mt-0.5">{o.contact_phone || '—'}</dd></div>
          <div><dt className="text-xs text-ink-3">Website</dt><dd className="mt-0.5">{o.website ? <a href={o.website} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">{o.website}</a> : '—'}</dd></div>
          <div><dt className="text-xs text-ink-3">Billing address</dt><dd className="mt-0.5 whitespace-pre-line">{o.billing_address || '—'}</dd></div>
          <div><dt className="text-xs text-ink-3">Your role</dt><dd className="mt-0.5">{session.membership.role_label}</dd></div>
        </dl>
      </Section>
      <Section title="Your access">
        <p className="mb-3 text-xs text-ink-3">What your role as {session.membership.role_label.toLowerCase()} allows. Tavqen can adjust access for individual members.</p>
        <ul className="space-y-2 text-sm">
          {CAPABILITY_TEXT.map((c) => {
            const yes = session.membership.capabilities.includes(c.key)
            return (
              <li key={c.key} className={`flex items-start gap-2 ${yes ? 'text-ink' : 'text-ink-3'}`}>
                <Icon name={yes ? 'check' : 'minus'} size={15} className={`mt-0.5 shrink-0 ${yes ? 'text-success' : ''}`} />
                <span>{c.label}<span className="sr-only">{yes ? ' (allowed)' : ' (not included)'}</span></span>
              </li>
            )
          })}
        </ul>
      </Section>
      </div>
      <Modal open={open} onClose={() => setOpen(false)} title="Request a change to your organization details" description="Tavqen reviews changes to organization records. We’ll reply in Support.">
        {request.isError && <p role="alert" className="mb-3 rounded-lg bg-danger-soft px-3.5 py-2.5 text-sm text-danger">{friendlyError(request.error)}</p>}
        <Field label="What should change?" htmlFor="org-change" error={fieldError(request.error, 'message')}>
          <textarea id="org-change" rows={5} value={message} onChange={(e) => setMessage(e.target.value)} className={clientInputCls} placeholder="e.g. Our billing address moved to …" />
        </Field>
        <div className="mt-5 flex justify-end gap-2">
          <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
          <Button size="sm" loading={request.isPending} disabled={message.trim().length < 10} onClick={() => request.mutate()}>Send request</Button>
        </div>
      </Modal>
    </>
  )
}

function InviteDialog({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient()
  const toast = useToast()
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('MEMBER')
  const invite = useMutation({
    mutationFn: () => api.post<{ emailed: boolean }>('/client/organization/invitations/', { email, invited_role: role }),
    onSuccess: (r) => {
      if (r.emailed) toast.success('Invitation sent', `${email} will receive an email with a secure link.`)
      else toast.error('Invitation created but not emailed', 'Email delivery isn’t available right now. Tavqen has the invitation and can resend it.')
      qc.invalidateQueries({ queryKey: ['client', 'org-invitations'] })
      onClose()
    },
  })
  return (
    <Modal open onClose={onClose} title="Invite a colleague" description="They get their own sign-in. Invitations expire and work once.">
      {invite.isError && <p role="alert" className="mb-3 rounded-lg bg-danger-soft px-3.5 py-2.5 text-sm text-danger">{friendlyError(invite.error)}</p>}
      <div className="space-y-4">
        <Field label="Work email" htmlFor="inv-email-new" error={fieldError(invite.error, 'email')}>
          <input id="inv-email-new" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={clientInputCls} />
        </Field>
        <fieldset>
          <legend className="mb-2 text-[0.8125rem] font-medium">Role</legend>
          <div className="space-y-2">
            {ASSIGNABLE.map((r) => (
              <label key={r.value} className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm ${role === r.value ? 'border-accent bg-accent-soft/50' : 'border-line'}`}>
                <input type="radio" name="inv-role" className="mt-1" checked={role === r.value} onChange={() => setRole(r.value)} />
                <span><span className="font-medium">{r.label}</span><span className="block text-xs text-ink-2">{r.help}</span></span>
              </label>
            ))}
          </div>
        </fieldset>
        <p className="text-xs text-ink-3">New members only see projects Tavqen adds them to. Owners are set up by Tavqen.</p>
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={onClose}>Cancel</Button>
        <Button size="sm" loading={invite.isPending} disabled={!email.includes('@')} onClick={() => invite.mutate()}>Send invitation</Button>
      </div>
    </Modal>
  )
}

export function MembersPage() {
  const { session, can } = useClientAuth()
  const qc = useQueryClient()
  const toast = useToast()
  const [inviting, setInviting] = useState(false)
  const [removing, setRemoving] = useState<Member | null>(null)
  const canInvite = can('invite_members') && !!session?.organization.allow_owner_invitations
  const members = useQuery({ queryKey: ['client', 'members', session?.organization.id], queryFn: () => api.get<Member[]>('/client/organization/members/') })
  const invitations = useQuery({ queryKey: ['client', 'org-invitations', session?.organization.id], queryFn: () => api.get<Invitation[]>('/client/organization/invitations/'), enabled: canInvite })
  const changeRole = useMutation({
    mutationFn: ({ id, role }: { id: number; role: string }) => api.post(`/client/organization/members/${id}/role/`, { role }),
    onSuccess: () => { toast.success('Role updated'); qc.invalidateQueries({ queryKey: ['client', 'members'] }) },
    onError: (e) => toast.error('Could not change role', friendlyError(e)),
  })
  const remove = useMutation({
    mutationFn: (id: number) => api.post(`/client/organization/members/${id}/remove/`),
    onSuccess: () => { toast.success('Member removed'); setRemoving(null); qc.invalidateQueries({ queryKey: ['client', 'members'] }) },
    onError: (e) => toast.error('Could not remove', friendlyError(e)),
  })
  const invAction = useMutation({
    mutationFn: ({ id, act }: { id: number; act: 'resend' | 'revoke' }) => api.post<{ emailed?: boolean }>(`/client/organization/invitations/${id}/${act}/`),
    onSuccess: (_r, v) => { toast.success(v.act === 'resend' ? 'Invitation resent' : 'Invitation revoked'); qc.invalidateQueries({ queryKey: ['client', 'org-invitations'] }) },
    onError: (e) => toast.error('Action failed', friendlyError(e)),
  })
  const manage = can('manage_members')
  return (
    <>
      <PageTitle
        title="Organization members"
        description="Everyone at your organization with access to the portal. Each person has their own sign-in."
        crumbs={[{ to: '/client/organization', label: 'Organization' }]}
        actions={canInvite ? <Button size="sm" onClick={() => setInviting(true)}>Invite a colleague</Button> : undefined}
      />
      {members.isLoading ? (
        <Loading label="Loading members" />
      ) : members.isError ? (
        <LoadError what="members" onRetry={() => members.refetch()} />
      ) : (
        <ResponsiveTable
          minWidth={620}
          head={<tr><th className="px-4 py-3 font-medium">Name</th><th className="px-4 py-3 font-medium">Role</th><th className="px-4 py-3 font-medium">Status</th><th className="px-4 py-3 font-medium">Joined</th>{manage && <th className="px-4 py-3" />}</tr>}
          cards={members.data!.map((m) => {
            const editable = manage && !m.is_me && m.role !== 'ORGANIZATION_OWNER' && m.status === 'ACTIVE'
            return (
              <li key={m.id} className="rounded-xl border border-line bg-paper p-4">
                <div className="flex items-start justify-between gap-3">
                  <span className="min-w-0"><span className="block font-medium">{m.name}{m.is_me && <span className="ml-1.5 text-xs text-ink-3">(you)</span>}</span><span className="block truncate text-xs text-ink-3">{m.email}</span></span>
                  <StatusPill status={m.status} label={m.status_label} />
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                  {editable ? (
                    <select aria-label={`Role for ${m.name}`} value={m.role} onChange={(e) => changeRole.mutate({ id: m.id, role: e.target.value })} className="rounded-lg border border-line bg-paper px-2 py-1.5 text-sm">
                      {ASSIGNABLE.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                    </select>
                  ) : <span className="text-ink-2">{m.role_label}</span>}
                  <span className="text-xs text-ink-3">Joined {formatDay(m.joined_at)}</span>
                </div>
                {editable && <button type="button" className="mt-3 text-xs font-medium text-danger hover:underline" onClick={() => setRemoving(m)}>Remove from organization</button>}
              </li>
            )
          })}
        >
          {members.data!.map((m) => {
            const editable = manage && !m.is_me && m.role !== 'ORGANIZATION_OWNER' && m.status === 'ACTIVE'
            return (
              <tr key={m.id} className="border-t border-line">
                <td className="px-4 py-3"><p className="font-medium">{m.name}{m.is_me && <span className="ml-1.5 text-xs text-ink-3">(you)</span>}</p><p className="text-xs text-ink-3">{m.email}{m.job_title ? ` · ${m.job_title}` : ''}</p></td>
                <td className="px-4 py-3">
                  {editable ? (
                    <select aria-label={`Role for ${m.name}`} value={m.role} onChange={(e) => changeRole.mutate({ id: m.id, role: e.target.value })} className="rounded-lg border border-line bg-paper px-2 py-1.5 text-sm">
                      {ASSIGNABLE.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                    </select>
                  ) : m.role_label}
                </td>
                <td className="px-4 py-3"><StatusPill status={m.status} label={m.status_label} /></td>
                <td className="px-4 py-3 text-ink-2">{formatDay(m.joined_at)}</td>
                {manage && <td className="px-4 py-3 text-right">{editable && <button type="button" className="text-xs text-danger hover:underline" onClick={() => setRemoving(m)}>Remove</button>}</td>}
              </tr>
            )
          })}
        </ResponsiveTable>
      )}
      {canInvite && (
        <Section title="Invitations" className="mt-6">
          {invitations.isLoading ? (
            <Loading />
          ) : (invitations.data ?? []).length === 0 ? (
            <p className="text-sm text-ink-2">No invitations sent yet.</p>
          ) : (
            <ul className="divide-y divide-line text-sm">
              {invitations.data!.map((i) => (
                <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                  <span><span className="font-medium">{i.email}</span> <span className="text-xs text-ink-3">· {i.role_label} · sent {formatWhen(i.created_at)}{i.status === 'PENDING' ? ` · expires ${formatWhen(i.expires_at)}` : ''}</span></span>
                  <span className="flex items-center gap-3">
                    <StatusPill status={i.status} label={i.status.charAt(0) + i.status.slice(1).toLowerCase()} />
                    {(i.status === 'PENDING' || i.status === 'EXPIRED') && i.invited_role !== 'ORGANIZATION_OWNER' && (
                      <button type="button" className="text-xs font-medium text-accent hover:underline" onClick={() => invAction.mutate({ id: i.id, act: 'resend' })}>Resend</button>
                    )}
                    {i.status === 'PENDING' && i.invited_role !== 'ORGANIZATION_OWNER' && (
                      <button type="button" className="text-xs text-danger hover:underline" onClick={() => invAction.mutate({ id: i.id, act: 'revoke' })}>Revoke</button>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>
      )}
      {!canInvite && can('invite_members') && <p className="mt-5 text-sm text-ink-2">Tavqen manages invitations for your organization. Contact your account manager to add people.</p>}
      {members.data && members.data.length === 0 && <Empty title="No members yet." />}
      {inviting && <InviteDialog onClose={() => setInviting(false)} />}
      <ConfirmDialog open={!!removing} title={`Remove ${removing?.name ?? ''}?`} body="They will lose access to the portal for this organization immediately. Their past messages and approvals are kept." confirmLabel="Remove member" loading={remove.isPending} onConfirm={() => removing && remove.mutate(removing.id)} onClose={() => setRemoving(null)} />
    </>
  )
}

export function AccountPage() {
  const { session, setSession } = useClientAuth()
  const toast = useToast()
  const [first, setFirst] = useState(session?.user.first_name ?? '')
  const [last, setLast] = useState(session?.user.last_name ?? '')
  const [title, setTitle] = useState(session?.membership.job_title ?? '')
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const profile = useMutation({
    mutationFn: () => api.patch<ClientSession>('/client/auth/account/', { first_name: first, last_name: last, job_title: title }),
    onSuccess: (s) => { setSession(s); toast.success('Profile saved') },
  })
  const password = useMutation({
    mutationFn: () => api.post('/client/auth/password/change/', { current_password: current, new_password: next }),
    onSuccess: () => { setCurrent(''); setNext(''); setConfirm(''); toast.success('Password changed') },
  })
  if (!session) return null
  return (
    <>
      <PageTitle title="My account" description={`Signed in as ${session.user.email}`} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Profile">
          {profile.isError && <p role="alert" className="mb-3 rounded-lg bg-danger-soft px-3.5 py-2.5 text-sm text-danger">{friendlyError(profile.error)}</p>}
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); profile.mutate() }}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="First name" htmlFor="ac-first"><input id="ac-first" value={first} onChange={(e) => setFirst(e.target.value)} className={clientInputCls} /></Field>
              <Field label="Last name" htmlFor="ac-last"><input id="ac-last" value={last} onChange={(e) => setLast(e.target.value)} className={clientInputCls} /></Field>
            </div>
            <Field label={`Job title at ${session.organization.organization_name}`} htmlFor="ac-title"><input id="ac-title" value={title} onChange={(e) => setTitle(e.target.value)} className={clientInputCls} /></Field>
            <Field label="Email" htmlFor="ac-email" hint="Your sign-in address. Contact Tavqen to change it."><input id="ac-email" value={session.user.email} readOnly className={`${clientInputCls} bg-canvas text-ink-2`} /></Field>
            <Button type="submit" size="sm" loading={profile.isPending} disabled={!first.trim()}>Save profile</Button>
          </form>
        </Section>
        <Section title="Password">
          {password.isError && <p role="alert" className="mb-3 rounded-lg bg-danger-soft px-3.5 py-2.5 text-sm text-danger">{friendlyError(password.error)}</p>}
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); password.mutate() }}>
            <Field label="Current password" htmlFor="ac-cur" error={fieldError(password.error, 'current_password')}><input id="ac-cur" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} className={clientInputCls} /></Field>
            <Field label="New password" htmlFor="ac-new" hint="At least 10 characters." error={fieldError(password.error, 'new_password')}><input id="ac-new" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} className={clientInputCls} /></Field>
            <Field label="Confirm new password" htmlFor="ac-conf" error={confirm && confirm !== next ? 'The passwords do not match.' : undefined}><input id="ac-conf" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className={clientInputCls} /></Field>
            <Button type="submit" size="sm" loading={password.isPending} disabled={!current || !next || next !== confirm}>Change password</Button>
          </form>
        </Section>
      </div>
    </>
  )
}
