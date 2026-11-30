import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'

import { Button } from '../../components/ui/Button'
import { ConfirmDialog, Modal } from '../../components/ui/Modal'
import { Badge, ErrorState } from '../../components/ui/States'
import { useToast } from '../../components/ui/Toast'
import { useDebounced } from '../../lib/hooks'
import { api } from '../../lib/api'
import type { Paginated } from '../../lib/types'
import { roleLabel, useAuth, type Role } from '../auth'
import { FieldShell, inputCls } from '../fields'
import { EmptyRow, PageHeader, TableSkeleton, errorMessage, formatDate } from '../ui'
import { fieldErrors } from './ResourceEditPage'

/* Staff accounts, team roles and individual permissions (/admin/users/).
   Everything here is validated again by the server (backend/apps/accounts). */

interface StaffUser {
  id: number
  email: string
  first_name: string
  last_name: string
  role: Role
  role_label: string
  is_active: boolean
  extra_permissions: string[]
  effective_permissions: string[]
  last_login: string | null
  date_joined: string
}

interface Catalogue {
  categories: {
    key: string
    label: string
    resources: { key: string; label: string; help: string; actions: { code: string; action: string; label: string; grantable: boolean }[] }[]
  }[]
  role_defaults: Record<string, string[]>
  roles: { value: Role; label: string }[]
}

const FULL_ACCESS: Role[] = ['SUPER_ADMIN', 'ADMIN']

const ROLE_SUMMARY: Record<Role, string> = {
  SUPER_ADMIN: 'Everything, including super-admin accounts.',
  ADMIN: 'Everything, including staff and permissions.',
  EDITOR: 'Prepares website content as drafts.',
  SEO_TEAM: 'SEO workspace; reads website content.',
  SALES_TEAM: 'Leads, proposals and client onboarding.',
  CONTENT_TEAM: 'Website content, products and portfolio; publishes.',
  SUPPORT_TEAM: 'Support tickets and assigned client projects.',
}

function useCatalogue() {
  return useQuery({ queryKey: ['admin', 'users', 'catalogue'], queryFn: () => api.get<Catalogue>('/admin/users/catalogue/'), staleTime: 5 * 60_000 })
}

/* ------------------------------------------------------------------ */
/* Permission matrix                                                   */
/* ------------------------------------------------------------------ */

function PermissionMatrix({
  catalogue,
  role,
  extra,
  onToggle,
  readOnly,
}: {
  catalogue: Catalogue
  role: Role
  extra: Set<string>
  onToggle: (code: string) => void
  readOnly: boolean
}) {
  const defaults = useMemo(() => new Set(catalogue.role_defaults[role] ?? []), [catalogue, role])
  const full = FULL_ACCESS.includes(role)
  return (
    <div className="space-y-5">
      <p className="text-xs text-ink-2">
        {full ? (
          <>This role has full access; individual permissions do not apply.</>
        ) : (
          <>
            <span className="font-medium text-ink">Role</span> permissions come with the {roleLabel[role].toLowerCase()} role. Tick other boxes to grant extra permissions to this person only. Where a permission sits in the menu does not limit who can be given it.
          </>
        )}
      </p>
      {catalogue.categories.map((cat) => (
        <fieldset key={cat.key} className="rounded-lg border border-line">
          <legend className="ml-3 px-1.5 text-[0.6875rem] font-semibold tracking-[0.12em] text-ink-3 uppercase">{cat.label}</legend>
          <ul className="divide-y divide-line">
            {cat.resources.map((res) => (
              <li key={res.key} className="grid gap-2 px-4 py-3 sm:grid-cols-[minmax(10rem,14rem)_1fr] sm:items-start">
                <div>
                  <p className="text-[0.8125rem] font-medium">{res.label}</p>
                  {res.help && <p className="mt-0.5 text-xs text-ink-3">{res.help}</p>}
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-2">
                  {res.actions.map((a) => {
                    const byRole = full || defaults.has(a.code)
                    const checked = byRole || extra.has(a.code)
                    const disabled = readOnly || byRole || !a.grantable
                    const id = `perm-${a.code}`
                    return (
                      <label key={a.code} htmlFor={id} className={`flex items-center gap-1.5 text-[0.8125rem] ${disabled && !checked ? 'text-ink-3' : ''}`}>
                        <input id={id} type="checkbox" className="size-4 accent-accent" checked={checked} disabled={disabled} onChange={() => onToggle(a.code)} aria-describedby={byRole ? `${id}-src` : undefined} />
                        {a.label}
                        {byRole && !full && (
                          <span id={`${id}-src`} className="rounded bg-raised px-1 text-[0.625rem] font-semibold tracking-wide text-ink-3 uppercase">
                            Role
                          </span>
                        )}
                        {!byRole && extra.has(a.code) && (
                          <span className="rounded bg-accent-soft px-1 text-[0.625rem] font-semibold tracking-wide text-accent uppercase">Extra</span>
                        )}
                      </label>
                    )
                  })}
                </div>
              </li>
            ))}
          </ul>
        </fieldset>
      ))}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Create / edit                                                       */
/* ------------------------------------------------------------------ */

function StaffForm({ user, catalogue, onClose }: { user: StaffUser | null; catalogue: Catalogue; onClose: () => void }) {
  const { user: me } = useAuth()
  const qc = useQueryClient()
  const toast = useToast()
  const self = !!user && user.id === me?.id
  const [v, setV] = useState({
    email: user?.email ?? '',
    first_name: user?.first_name ?? '',
    last_name: user?.last_name ?? '',
    role: (user?.role ?? 'CONTENT_TEAM') as Role,
    is_active: user?.is_active ?? true,
    password: '',
  })
  const [extra, setExtra] = useState<Set<string>>(() => new Set(user?.extra_permissions ?? []))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const lockedSuper = !!user && user.role === 'SUPER_ADMIN' && me?.role !== 'SUPER_ADMIN'
  const roles = catalogue.roles.filter((r) => r.value !== 'SUPER_ADMIN' || me?.role === 'SUPER_ADMIN' || user?.role === 'SUPER_ADMIN')

  const save = useMutation({
    mutationFn: () => {
      const defaults = new Set(catalogue.role_defaults[v.role] ?? [])
      const body: Record<string, unknown> = { ...v, extra_permissions: FULL_ACCESS.includes(v.role) ? [] : [...extra].filter((c) => !defaults.has(c)).sort() }
      if (!body.password) delete body.password
      if (self) delete body.extra_permissions // nobody changes their own permissions (the server refuses too)
      return user ? api.patch<StaffUser>(`/admin/users/${user.id}/`, body) : api.post<StaffUser>('/admin/users/', body)
    },
    onSuccess: () => {
      toast.success(user ? 'Staff member updated' : 'Staff member created')
      qc.invalidateQueries({ queryKey: ['admin', 'users'] })
      onClose()
    },
    onError: (e) => {
      setErrors(fieldErrors(e))
      toast.error('Could not save', errorMessage(e))
    },
  })
  const set = (k: keyof typeof v, val: unknown) => setV((s) => ({ ...s, [k]: val }))
  const toggle = (code: string) =>
    setExtra((s) => {
      const next = new Set(s)
      if (next.has(code)) next.delete(code)
      else next.add(code)
      return next
    })
  const readOnly = self || lockedSuper
  return (
    <Modal
      open
      size="xl"
      onClose={onClose}
      title={user ? `Edit ${user.email}` : 'New staff member'}
      description={lockedSuper ? 'Only a super administrator can change a super administrator account.' : self ? 'You cannot change your own role, permissions or status.' : undefined}
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          {!lockedSuper && (
            <Button size="sm" onClick={() => save.mutate()} loading={save.isPending}>
              Save
            </Button>
          )}
        </>
      }
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <FieldShell label="Email" required htmlFor="u-email" error={errors.email}>
            <input id="u-email" type="email" className={inputCls} value={v.email} disabled={lockedSuper} onChange={(e) => set('email', e.target.value)} />
          </FieldShell>
        </div>
        <FieldShell label="First name" htmlFor="u-fn">
          <input id="u-fn" className={inputCls} value={v.first_name} disabled={lockedSuper} onChange={(e) => set('first_name', e.target.value)} />
        </FieldShell>
        <FieldShell label="Last name" htmlFor="u-ln">
          <input id="u-ln" className={inputCls} value={v.last_name} disabled={lockedSuper} onChange={(e) => set('last_name', e.target.value)} />
        </FieldShell>
        <FieldShell label="Primary role" htmlFor="u-role" error={errors.role} help={ROLE_SUMMARY[v.role]}>
          <select id="u-role" className={inputCls} value={v.role} disabled={readOnly} onChange={(e) => set('role', e.target.value as Role)}>
            {roles.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </FieldShell>
        <label className="flex items-center gap-2 pt-6 text-sm">
          <input type="checkbox" className="size-4 accent-accent" checked={v.is_active} disabled={readOnly} onChange={(e) => set('is_active', e.target.checked)} /> Account active
        </label>
        {!lockedSuper && (
          <div className="sm:col-span-2">
            <FieldShell label={user ? 'New password' : 'Initial password'} required={!user} htmlFor="u-pw" error={errors.password} help="At least 10 characters; avoid common passwords.">
              <input id="u-pw" type="password" autoComplete="new-password" className={inputCls} value={v.password} onChange={(e) => set('password', e.target.value)} />
            </FieldShell>
          </div>
        )}
        {errors.non_field_errors && <p className="text-sm text-danger sm:col-span-2">{errors.non_field_errors}</p>}
        {errors.extra_permissions && <p className="text-sm text-danger sm:col-span-2">{errors.extra_permissions}</p>}
        <div className="sm:col-span-2">
          <h3 className="mb-3 text-sm font-semibold">Permissions</h3>
          <PermissionMatrix catalogue={catalogue} role={v.role} extra={extra} onToggle={toggle} readOnly={readOnly} />
        </div>
      </div>
    </Modal>
  )
}

/* ------------------------------------------------------------------ */
/* Effective permissions (read-only)                                   */
/* ------------------------------------------------------------------ */

function EffectiveView({ user, catalogue, onClose }: { user: StaffUser; catalogue: Catalogue; onClose: () => void }) {
  const granted = new Set(user.effective_permissions)
  const extra = new Set(user.extra_permissions)
  return (
    <Modal open size="lg" onClose={onClose} title={`Effective permissions: ${user.email}`} description={`${user.role_label}${user.is_active ? '' : ' · account inactive (no access while inactive)'}`}>
      {granted.size === 0 ? (
        <p className="text-sm text-ink-2">No staff permissions.</p>
      ) : (
        <div className="space-y-4">
          {catalogue.categories.map((cat) => {
            const rows = cat.resources.map((r) => ({ r, actions: r.actions.filter((a) => granted.has(a.code)) })).filter((x) => x.actions.length)
            if (!rows.length) return null
            return (
              <section key={cat.key}>
                <h3 className="mb-1.5 text-[0.6875rem] font-semibold tracking-[0.12em] text-ink-3 uppercase">{cat.label}</h3>
                <ul className="space-y-1 text-[0.8125rem]">
                  {rows.map(({ r, actions }) => (
                    <li key={r.key}>
                      <span className="font-medium">{r.label}:</span>{' '}
                      {actions.map((a, i) => (
                        <span key={a.code}>
                          {i > 0 && ', '}
                          {a.label.toLowerCase()}
                          {extra.has(a.code) && <span className="text-accent"> (extra)</span>}
                        </span>
                      ))}
                    </li>
                  ))}
                </ul>
              </section>
            )
          })}
        </div>
      )}
    </Modal>
  )
}

/* ------------------------------------------------------------------ */
/* List                                                                */
/* ------------------------------------------------------------------ */

export function UsersPage() {
  const { user: me } = useAuth()
  const qc = useQueryClient()
  const toast = useToast()
  const catalogue = useCatalogue()
  const [search, setSearch] = useState('')
  const [role, setRole] = useState('')
  const q = useDebounced(search, 300)
  const [editing, setEditing] = useState<StaffUser | null | 'new'>(null)
  const [viewing, setViewing] = useState<StaffUser | null>(null)
  const [deleting, setDeleting] = useState<StaffUser | null>(null)
  const list = useQuery({
    queryKey: ['admin', 'users', { q, role }],
    queryFn: () => api.get<Paginated<StaffUser>>('/admin/users/', { page_size: 100, search: q, role }),
  })
  const done = (msg: string) => {
    toast.success(msg)
    qc.invalidateQueries({ queryKey: ['admin', 'users'] })
  }
  const setActive = useMutation({
    mutationFn: (u: StaffUser) => api.patch(`/admin/users/${u.id}/`, { is_active: !u.is_active }),
    onSuccess: (_d, u) => done(u.is_active ? 'Account deactivated' : 'Account activated'),
    onError: (e) => toast.error('Could not change the account', errorMessage(e)),
  })
  const remove = useMutation({
    mutationFn: (u: StaffUser) => api.delete(`/admin/users/${u.id}/`),
    onSuccess: () => {
      setDeleting(null)
      done('Staff member deleted')
    },
    onError: (e) => toast.error('Delete failed', errorMessage(e)),
  })
  const canTouch = (u: StaffUser) => u.id !== me?.id && (u.role !== 'SUPER_ADMIN' || me?.role === 'SUPER_ADMIN')

  return (
    <>
      <PageHeader
        title="Staff & permissions"
        description="Internal Tavqen accounts. Each person has one primary role (their team) and can be granted extra permissions. Client Portal accounts are managed in Client Management."
        actions={
          <Button size="sm" icon="plus" onClick={() => setEditing('new')} disabled={!catalogue.data}>
            New staff member
          </Button>
        }
      />
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center">
        <input type="search" aria-label="Search staff" placeholder="Search name or email…" value={search} onChange={(e) => setSearch(e.target.value)} className={`${inputCls} sm:w-72`} />
        <select aria-label="Filter by role" value={role} onChange={(e) => setRole(e.target.value)} className={`${inputCls} sm:w-56`}>
          <option value="">All roles</option>
          {catalogue.data?.roles.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </select>
      </div>
      {catalogue.isError ? (
        <ErrorState body={errorMessage(catalogue.error)} onRetry={() => catalogue.refetch()} />
      ) : (
        <div className="overflow-hidden rounded-xl border border-line bg-paper">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-raised text-xs font-semibold tracking-wide text-ink-2 uppercase">
                <tr>
                  <th scope="col" className="px-5 py-3.5">Staff member</th>
                  <th scope="col" className="px-5 py-3.5">Role</th>
                  <th scope="col" className="px-5 py-3.5">Permissions</th>
                  <th scope="col" className="px-5 py-3.5">Status</th>
                  <th scope="col" className="px-5 py-3.5">Last login</th>
                  <th scope="col" className="px-5 py-3.5"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {list.isLoading ? (
                  <TableSkeleton cols={6} rows={3} />
                ) : !list.data?.results.length ? (
                  <EmptyRow colSpan={6} title="No staff accounts match." />
                ) : (
                  list.data.results.map((u) => (
                    <tr key={u.id} className="border-t border-line">
                      <td className="px-5 py-3.5">
                        <p className="font-medium">{[u.first_name, u.last_name].filter(Boolean).join(' ') || u.email}</p>
                        <p className="text-xs text-ink-2">{u.email}</p>
                      </td>
                      <td className="px-5 py-3.5">{u.role_label || roleLabel[u.role]}</td>
                      <td className="px-5 py-3.5">
                        <button className="text-left text-xs text-accent hover:underline" onClick={() => setViewing(u)} disabled={!catalogue.data}>
                          {FULL_ACCESS.includes(u.role) ? 'Full access' : `${u.effective_permissions.length} permissions`}
                        </button>
                        {u.extra_permissions.length > 0 && (
                          <Badge tone="accent" className="ml-2">
                            +{u.extra_permissions.length} extra
                          </Badge>
                        )}
                      </td>
                      <td className="px-5 py-3.5">{u.is_active ? <span className="text-success">Active</span> : <span className="text-ink-3">Inactive</span>}</td>
                      <td className="px-5 py-3.5 text-ink-2">{formatDate(u.last_login, true)}</td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <button className="rounded-md px-2.5 py-1.5 text-xs font-medium text-ink-2 hover:bg-mist disabled:opacity-50" onClick={() => setEditing(u)} disabled={!catalogue.data}>
                          {canTouch(u) ? 'Edit' : 'View'}
                        </button>
                        {canTouch(u) && (
                          <>
                            <button className="rounded-md px-2.5 py-1.5 text-xs font-medium text-ink-2 hover:bg-mist" onClick={() => setActive.mutate(u)} disabled={setActive.isPending}>
                              {u.is_active ? 'Deactivate' : 'Activate'}
                            </button>
                            <button className="rounded-md px-2.5 py-1.5 text-xs font-medium text-danger hover:bg-danger-soft" onClick={() => setDeleting(u)}>
                              Delete
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {editing && catalogue.data && <StaffForm user={editing === 'new' ? null : editing} catalogue={catalogue.data} onClose={() => setEditing(null)} />}
      {viewing && catalogue.data && <EffectiveView user={viewing} catalogue={catalogue.data} onClose={() => setViewing(null)} />}
      <ConfirmDialog
        open={!!deleting}
        title="Delete staff member?"
        body={`${deleting?.email} will lose access immediately. Deactivating keeps their history attached; prefer it unless the account was created by mistake.`}
        confirmLabel="Delete"
        loading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting)}
        onClose={() => setDeleting(null)}
      />
    </>
  )
}
