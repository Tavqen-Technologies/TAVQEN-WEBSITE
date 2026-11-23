import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { Button, LinkButton } from '../../components/ui/Button'
import { Icon } from '../../components/ui/Icon'
import { ConfirmDialog, Modal } from '../../components/ui/Modal'
import { Pagination } from '../../components/ui/Navigation'
import { ErrorState, Spinner } from '../../components/ui/States'
import { useToast } from '../../components/ui/Toast'
import { api } from '../../lib/api'
import type { Paginated } from '../../lib/types'
import { roleLabel, useAuth, type Role } from '../auth'
import { FieldShell, inputCls } from '../fields'
import type { FieldDef } from '../resources'
import { Card, EmptyRow, PageHeader, StatusBadge, TableSkeleton, errorMessage, formatDate, humanize } from '../ui'
import { FieldGrid, fieldErrors, groupFields } from './ResourceEditPage'

/* ------------------------------------------------------------------ */
/* Dashboard                                                           */
/* ------------------------------------------------------------------ */

interface Dashboard {
  counts: Record<string, { total: number; published?: number; draft?: number; new?: number }>
  recent_activity: { id: number; actor_email: string; action: string; action_label: string; resource: string; object_repr: string; created_at: string }[]
  recent_inquiries?: { id: number; name: string; type: string; status: string; created_at: string }[]
  can_view_submissions: boolean
}

function Stat({ label, value, sub, to }: { label: string; value: number; sub?: string; to: string }) {
  return (
    <Link to={to} className="group rounded-xl border border-line bg-paper p-6 transition-shadow hover:shadow-[var(--shadow-soft)]">
      <p className="text-xs font-medium tracking-wide text-ink-2 uppercase">{label}</p>
      <p className="mt-4 font-display text-3xl font-semibold tabular-nums">{value}</p>
      {sub && <p className="mt-1.5 text-xs text-ink-3">{sub}</p>}
    </Link>
  )
}

export function DashboardPage() {
  const { user } = useAuth()
  const d = useQuery({ queryKey: ['admin', 'dashboard'], queryFn: () => api.get<Dashboard>('/admin/dashboard/') })
  if (d.isLoading)
    return (
      <div className="flex justify-center py-20">
        <Spinner />
      </div>
    )
  if (d.isError || !d.data) return <ErrorState body={errorMessage(d.error)} onRetry={() => d.refetch()} />
  const c = d.data.counts
  const pub = (k: string) => `${c[k]?.published ?? 0} published · ${c[k]?.draft ?? 0} draft`
  return (
    <>
      <PageHeader
        title={`Welcome${user?.first_name ? `, ${user.first_name}` : ''}`}
        description="All figures are live counts from the database."
        actions={
          <>
            <LinkButton to="/admin/products/new" size="sm" variant="secondary" icon="plus">
              Product
            </LinkButton>
            <LinkButton to="/admin/projects/new" size="sm" icon="plus">
              Project
            </LinkButton>
          </>
        }
      />
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Published products" value={c.products?.published ?? 0} sub={pub('products')} to="/admin/products" />
        <Stat label="Published projects" value={c.projects?.published ?? 0} sub={pub('projects')} to="/admin/projects" />
        <Stat label="Services" value={c.services?.total ?? 0} sub={pub('services')} to="/admin/services" />
        {d.data.can_view_submissions ? (
          <>
            <Stat label="Inquiries" value={c.inquiries?.total ?? 0} sub={`${c.inquiries?.new ?? 0} new`} to="/admin/inquiries" />
            <Stat label="New inquiries" value={c.inquiries?.new ?? 0} sub="Awaiting a reply" to="/admin/inquiries" />
            <Stat label="Applications" value={c.applications?.total ?? 0} sub={`${c.applications?.new ?? 0} new`} to="/admin/applications" />
          </>
        ) : null}
        <Stat label="Team members" value={c.team?.published ?? 0} sub={pub('team')} to="/admin/team" />
        <Stat label="Job openings" value={c.careers?.published ?? 0} sub={pub('careers')} to="/admin/careers" />
        <Stat label="Media files" value={c.media?.total ?? 0} to="/admin/media" />
      </div>
      <div className="mt-10 grid gap-7 xl:grid-cols-2">
        <Card>
          <div className="flex items-center justify-between gap-4 border-b border-line px-6 py-5">
            <h2 className="text-sm font-semibold">Recent content activity</h2>
            {user?.permissions.submissions && (
              <Link to="/admin/audit-log" className="text-xs text-accent hover:underline">
                Full audit log
              </Link>
            )}
          </div>
          {d.data.recent_activity.length === 0 ? (
            <p className="px-6 py-12 text-center text-sm text-ink-2">No activity yet.</p>
          ) : (
            <ul className="divide-y divide-line">
              {d.data.recent_activity.map((a) => (
                <li key={a.id} className="flex items-start justify-between gap-6 px-6 py-4 text-sm">
                  <div className="min-w-0">
                    <p className="truncate">
                      <span className="font-medium">{a.action_label}</span> {humanize(a.resource).toLowerCase()} <span className="text-ink-2">“{a.object_repr}”</span>
                    </p>
                    <p className="text-xs text-ink-3">{a.actor_email || 'System'}</p>
                  </div>
                  <span className="shrink-0 text-xs text-ink-3">{formatDate(a.created_at, true)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        {d.data.recent_inquiries && (
          <Card>
            <div className="flex items-center justify-between gap-4 border-b border-line px-6 py-5">
              <h2 className="text-sm font-semibold">Latest inquiries</h2>
              <Link to="/admin/inquiries" className="text-xs text-accent hover:underline">
                View all
              </Link>
            </div>
            {d.data.recent_inquiries.length === 0 ? (
              <p className="px-6 py-12 text-center text-sm text-ink-2">No inquiries yet.</p>
            ) : (
              <ul className="divide-y divide-line">
                {d.data.recent_inquiries.map((i) => (
                  <li key={i.id}>
                    <Link to={`/admin/inquiries/${i.id}`} className="flex items-center justify-between gap-6 px-6 py-4 text-sm hover:bg-raised">
                      <span>
                        <span className="font-medium">{i.name}</span>
                        <span className="block text-xs text-ink-2">{i.type}</span>
                      </span>
                      <span className="flex items-center gap-3">
                        <StatusBadge status={i.status} />
                        <span className="hidden text-xs text-ink-3 sm:inline">{formatDate(i.created_at)}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
      </div>
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Site settings                                                       */
/* ------------------------------------------------------------------ */

const SETTINGS_FIELDS: FieldDef[] = [
  { name: 'site_name', label: 'Site name', type: 'text', required: true, section: 'Brand' },
  { name: 'tagline', label: 'Tagline', type: 'text', section: 'Brand' },
  { name: 'description', label: 'Company description', type: 'textarea', wide: true, section: 'Brand' },
  { name: 'accepting_projects', label: 'Currently accepting new projects', type: 'boolean', section: 'Brand' },
  { name: 'contact_email', label: 'Contact email', type: 'email', section: 'Contact details', help: 'Shown publicly and used for inquiry notifications.' },
  { name: 'careers_email', label: 'Careers email', type: 'email', section: 'Contact details' },
  { name: 'phone', label: 'Phone', type: 'text', section: 'Contact details' },
  { name: 'address', label: 'Business address', type: 'textarea', wide: true, section: 'Contact details', help: 'Only publish a verified address.' },
  { name: 'social_links', label: 'Social links', type: 'links', wide: true, section: 'Contact details' },
  { name: 'footer_text', label: 'Footer description', type: 'textarea', wide: true, section: 'Footer' },
  { name: 'footer_note', label: 'Footer note', type: 'text', wide: true, section: 'Footer', help: 'Shown after the copyright line.' },
  { name: 'default_seo_title', label: 'Default SEO title', type: 'text', section: 'SEO defaults' },
  { name: 'default_seo_description', label: 'Default SEO description', type: 'textarea', wide: true, section: 'SEO defaults' },
  { name: 'default_og_image', label: 'Default social image', type: 'media', section: 'SEO defaults', help: 'Recommended 1200×630.' },
  { name: 'google_site_verification', label: 'Google site verification token', type: 'text', section: 'SEO defaults' },
]

export function SettingsPage() {
  const { user } = useAuth()
  const qc = useQueryClient()
  const toast = useToast()
  const canEdit = !!user?.permissions.settings
  const [values, setValues] = useState<Record<string, unknown>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const s = useQuery({ queryKey: ['admin', 'settings'], queryFn: () => api.get<Record<string, unknown>>('/admin/settings/') })
  useEffect(() => {
    if (s.data) setValues(s.data)
  }, [s.data])
  const save = useMutation({
    mutationFn: () => {
      const og = values.default_og_image as { id: number } | null
      return api.patch<Record<string, unknown>>('/admin/settings/', {
        ...values,
        default_og_image: og ? og.id : null,
        social_links: ((values.social_links as { url?: string }[]) ?? []).filter((l) => l.url),
      })
    },
    onSuccess: (d) => {
      setErrors({})
      qc.setQueryData(['admin', 'settings'], d)
      qc.invalidateQueries({ queryKey: ['site-settings'] })
      toast.success('Settings saved')
    },
    onError: (e) => {
      setErrors(fieldErrors(e))
      toast.error('Could not save', errorMessage(e))
    },
  })
  if (s.isLoading)
    return (
      <div className="flex justify-center py-20">
        <Spinner />
      </div>
    )
  if (s.isError) return <ErrorState body={errorMessage(s.error)} onRetry={() => s.refetch()} />
  return (
    <form onSubmit={(e) => { e.preventDefault(); save.mutate() }}>
      <PageHeader
        title="Site settings"
        description="Global brand, contact and SEO defaults."
        actions={canEdit ? <Button type="submit" size="sm" loading={save.isPending}>Save settings</Button> : undefined}
      />
      {!canEdit && <p className="mb-6 rounded-lg border border-line bg-mist px-5 py-3.5 text-sm text-ink-2">Only administrators can change site settings.</p>}
      <div className="space-y-7">
        {groupFields(SETTINGS_FIELDS).map((g) => (
          <Card key={g.name} className="p-6 md:p-8">
            <h2 className="mb-6 text-sm font-semibold tracking-wide text-ink-2 uppercase">{g.name}</h2>
            <FieldGrid fields={g.fields} values={values} errors={errors} disabled={!canEdit} onChange={(n, v) => setValues((x) => ({ ...x, [n]: v }))} />
          </Card>
        ))}
      </div>
    </form>
  )
}

/* ------------------------------------------------------------------ */
/* Users (SUPER_ADMIN)                                                 */
/* ------------------------------------------------------------------ */

interface AdminUser {
  id: number
  email: string
  first_name: string
  last_name: string
  role: Role
  is_active: boolean
  last_login: string | null
  date_joined: string
}

function UserForm({ user, onClose }: { user: AdminUser | null; onClose: () => void }) {
  const qc = useQueryClient()
  const toast = useToast()
  const [v, setV] = useState({ email: user?.email ?? '', first_name: user?.first_name ?? '', last_name: user?.last_name ?? '', role: user?.role ?? 'EDITOR', is_active: user?.is_active ?? true, password: '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const save = useMutation({
    mutationFn: () => {
      const body: Record<string, unknown> = { ...v }
      if (!body.password) delete body.password
      return user ? api.patch(`/admin/users/${user.id}/`, body) : api.post('/admin/users/', body)
    },
    onSuccess: () => {
      toast.success(user ? 'User updated' : 'User created')
      qc.invalidateQueries({ queryKey: ['admin', 'users'] })
      onClose()
    },
    onError: (e) => {
      setErrors(fieldErrors(e))
      toast.error('Could not save', errorMessage(e))
    },
  })
  const set = (k: string, val: unknown) => setV((s) => ({ ...s, [k]: val }))
  return (
    <Modal
      open
      onClose={onClose}
      title={user ? 'Edit administrator' : 'New administrator'}
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button size="sm" onClick={() => save.mutate()} loading={save.isPending}>
            Save
          </Button>
        </>
      }
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <FieldShell label="Email" required htmlFor="u-email" error={errors.email}>
            <input id="u-email" type="email" className={inputCls} value={v.email} onChange={(e) => set('email', e.target.value)} />
          </FieldShell>
        </div>
        <FieldShell label="First name" htmlFor="u-fn">
          <input id="u-fn" className={inputCls} value={v.first_name} onChange={(e) => set('first_name', e.target.value)} />
        </FieldShell>
        <FieldShell label="Last name" htmlFor="u-ln">
          <input id="u-ln" className={inputCls} value={v.last_name} onChange={(e) => set('last_name', e.target.value)} />
        </FieldShell>
        <FieldShell label="Role" htmlFor="u-role" error={errors.role}>
          <select id="u-role" className={inputCls} value={v.role} onChange={(e) => set('role', e.target.value)}>
            {(['EDITOR', 'ADMIN', 'SUPER_ADMIN'] as Role[]).map((r) => (
              <option key={r} value={r}>
                {roleLabel[r]}
              </option>
            ))}
          </select>
        </FieldShell>
        <label className="flex items-center gap-2 pt-6 text-sm">
          <input type="checkbox" className="size-4 accent-accent" checked={v.is_active} onChange={(e) => set('is_active', e.target.checked)} /> Active
        </label>
        <div className="sm:col-span-2">
          <FieldShell label={user ? 'New password' : 'Initial password'} required={!user} htmlFor="u-pw" error={errors.password} help="At least 10 characters; avoid common passwords.">
            <input id="u-pw" type="password" autoComplete="new-password" className={inputCls} value={v.password} onChange={(e) => set('password', e.target.value)} />
          </FieldShell>
        </div>
        {errors.non_field_errors && <p className="text-sm text-danger sm:col-span-2">{errors.non_field_errors}</p>}
      </div>
    </Modal>
  )
}

export function UsersPage() {
  const { user: me } = useAuth()
  const qc = useQueryClient()
  const toast = useToast()
  const [editing, setEditing] = useState<AdminUser | null | 'new'>(null)
  const [deleting, setDeleting] = useState<AdminUser | null>(null)
  const list = useQuery({ queryKey: ['admin', 'users'], queryFn: () => api.get<Paginated<AdminUser>>('/admin/users/', { page_size: 100 }) })
  const remove = useMutation({
    mutationFn: (u: AdminUser) => api.delete(`/admin/users/${u.id}/`),
    onSuccess: () => {
      toast.success('User deleted')
      setDeleting(null)
      qc.invalidateQueries({ queryKey: ['admin', 'users'] })
    },
    onError: (e) => toast.error('Delete failed', errorMessage(e)),
  })
  return (
    <>
      <PageHeader
        title="Administrators"
        description="Super admins manage everything. Admins manage content and submissions. Editors prepare drafts."
        actions={<Button size="sm" icon="plus" onClick={() => setEditing('new')}>New user</Button>}
      />
      <div className="overflow-hidden rounded-xl border border-line bg-paper">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-raised text-xs font-semibold tracking-wide text-ink-2 uppercase">
              <tr>
                <th scope="col" className="px-5 py-3.5">User</th>
                <th scope="col" className="px-5 py-3.5">Role</th>
                <th scope="col" className="px-5 py-3.5">Status</th>
                <th scope="col" className="px-5 py-3.5">Last login</th>
                <th scope="col" className="px-5 py-3.5"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {list.isLoading ? (
                <TableSkeleton cols={5} rows={3} />
              ) : (
                list.data?.results.map((u) => (
                  <tr key={u.id} className="border-t border-line">
                    <td className="px-5 py-3.5">
                      <p className="font-medium">{[u.first_name, u.last_name].filter(Boolean).join(' ') || u.email}</p>
                      <p className="text-xs text-ink-2">{u.email}</p>
                    </td>
                    <td className="px-5 py-3.5">{roleLabel[u.role]}</td>
                    <td className="px-5 py-3.5">{u.is_active ? <span className="text-success">Active</span> : <span className="text-ink-3">Inactive</span>}</td>
                    <td className="px-5 py-3.5 text-ink-2">{formatDate(u.last_login, true)}</td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <button className="rounded-md px-2.5 py-1.5 text-xs font-medium text-ink-2 hover:bg-mist" onClick={() => setEditing(u)}>
                        Edit
                      </button>
                      {u.id !== me?.id && (
                        <button className="rounded-md px-2.5 py-1.5 text-xs font-medium text-danger hover:bg-danger-soft" onClick={() => setDeleting(u)}>
                          Delete
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      {editing && <UserForm user={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog open={!!deleting} title="Delete user?" body={`${deleting?.email} will lose access immediately.`} confirmLabel="Delete" loading={remove.isPending} onConfirm={() => deleting && remove.mutate(deleting)} onClose={() => setDeleting(null)} />
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Audit log                                                           */
/* ------------------------------------------------------------------ */

export function AuditLogPage() {
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [action, setAction] = useState('')
  const list = useQuery({
    queryKey: ['admin', 'audit', { page, search, action }],
    queryFn: () => api.get<Paginated<Dashboard['recent_activity'][number] & { ip_address: string | null; changes: Record<string, unknown> }>>('/admin/audit-log/', { page, search, action, page_size: 50 }),
    placeholderData: keepPreviousData,
  })
  return (
    <>
      <PageHeader title="Audit log" description="Every content change, publication and sign-in, newest first." />
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center">
        <input type="search" aria-label="Search audit log" placeholder="Search user or item…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1) }} className={`${inputCls} sm:w-72`} />
        <select aria-label="Filter by action" value={action} onChange={(e) => { setAction(e.target.value); setPage(1) }} className={`${inputCls} sm:w-48`}>
          <option value="">All actions</option>
          {['create', 'update', 'delete', 'publish', 'unpublish', 'archive', 'login', 'login_failed', 'logout', 'password_change', 'password_reset'].map((a) => (
            <option key={a} value={a}>
              {humanize(a)}
            </option>
          ))}
        </select>
      </div>
      <div className="overflow-hidden rounded-xl border border-line bg-paper">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="bg-raised text-xs font-semibold tracking-wide text-ink-2 uppercase">
              <tr>
                <th scope="col" className="px-5 py-3.5">When</th>
                <th scope="col" className="px-5 py-3.5">User</th>
                <th scope="col" className="px-5 py-3.5">Action</th>
                <th scope="col" className="px-5 py-3.5">Item</th>
                <th scope="col" className="px-5 py-3.5">IP</th>
              </tr>
            </thead>
            <tbody>
              {list.isLoading ? (
                <TableSkeleton cols={5} />
              ) : !list.data?.results.length ? (
                <EmptyRow colSpan={5} title="No entries." />
              ) : (
                list.data.results.map((a) => (
                  <tr key={a.id} className="border-t border-line align-top">
                    <td className="px-4 py-2.5 whitespace-nowrap text-ink-2">{formatDate(a.created_at, true)}</td>
                    <td className="px-4 py-2.5">{a.actor_email || '—'}</td>
                    <td className="px-4 py-2.5">{a.action_label}</td>
                    <td className="px-4 py-2.5">
                      <span className="text-ink-2">{humanize(a.resource)}</span> {a.object_repr}
                      {Object.keys(a.changes ?? {}).length > 0 && <span className="block text-xs text-ink-3">Fields: {Object.keys(a.changes).join(', ')}</span>}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-ink-3">{a.ip_address ?? ''}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {(list.data?.count ?? 0) > 50 && (
          <div className="border-t border-line p-4">
            <Pagination page={page} count={list.data!.count} pageSize={50} onChange={setPage} />
          </div>
        )}
      </div>
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Account                                                             */
/* ------------------------------------------------------------------ */

export function AccountPage() {
  const { user } = useAuth()
  const toast = useToast()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const change = useMutation({
    mutationFn: () => api.post('/auth/password/change/', { current_password: current, new_password: next }),
    onSuccess: () => {
      toast.success('Password changed')
      setCurrent('')
      setNext('')
      setConfirm('')
      setErrors({})
    },
    onError: (e) => setErrors(fieldErrors(e)),
  })
  return (
    <>
      <PageHeader title="Your account" description={user ? `${user.email} · ${roleLabel[user.role]}` : undefined} />
      <Card className="max-w-lg p-7 md:p-8">
        <h2 className="text-sm font-semibold tracking-wide text-ink-2 uppercase">Change password</h2>
        <form
          className="mt-5 space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (next !== confirm) return setErrors({ confirm: 'Passwords do not match.' })
            change.mutate()
          }}
        >
          <FieldShell label="Current password" htmlFor="pw-cur" error={errors.current_password}>
            <input id="pw-cur" type="password" autoComplete="current-password" className={inputCls} value={current} onChange={(e) => setCurrent(e.target.value)} required />
          </FieldShell>
          <FieldShell label="New password" htmlFor="pw-new" error={errors.new_password} help="At least 10 characters; avoid common or purely numeric passwords.">
            <input id="pw-new" type="password" autoComplete="new-password" className={inputCls} value={next} onChange={(e) => setNext(e.target.value)} required />
          </FieldShell>
          <FieldShell label="Confirm new password" htmlFor="pw-conf" error={errors.confirm}>
            <input id="pw-conf" type="password" autoComplete="new-password" className={inputCls} value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
          </FieldShell>
          <Button type="submit" size="sm" loading={change.isPending}>
            Update password
          </Button>
        </form>
      </Card>
      <p className="mt-6 flex items-center gap-2 text-xs text-ink-3">
        <Icon name="info" size={14} /> Last sign-in: {formatDate(user?.last_login, true)}
      </p>
    </>
  )
}
