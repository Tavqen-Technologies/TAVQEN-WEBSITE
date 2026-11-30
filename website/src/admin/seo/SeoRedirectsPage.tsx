import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

import { Button } from '../../components/ui/Button'
import { ConfirmDialog, Modal } from '../../components/ui/Modal'
import { ErrorState, Spinner } from '../../components/ui/States'
import { useToast } from '../../components/ui/Toast'
import { ApiError, api } from '../../lib/api'
import type { Paginated } from '../../lib/types'
import { inputCls } from '../fields'
import { PageHeader, errorMessage, formatDate } from '../ui'
import { Help, SeoEmpty, selectCls, useSeoPerms } from './shared'

interface Rule {
  id: number
  source_path: string
  destination: string
  redirect_type: number
  type_label: string
  is_active: boolean
  note: string
  hit_count: number
  last_hit_at: string | null
  created_by_email: string
  updated_by_email: string
  created_at: string
  updated_at: string
}

interface HistoryRow { id: number; actor_email: string; action_label: string; changes: Record<string, unknown>; created_at: string; object_repr: string }

const blank = { id: 0, source_path: '', destination: '', redirect_type: 301, is_active: true, note: '' }

export function SeoRedirectsPage() {
  const perms = useSeoPerms()
  const qc = useQueryClient()
  const toast = useToast()
  const [search, setSearch] = useState('')
  const [type, setType] = useState('')
  const [active, setActive] = useState('')
  const [editing, setEditing] = useState<typeof blank | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [warnings, setWarnings] = useState<string[]>([])
  const [confirmLive, setConfirmLive] = useState('')
  const [deleting, setDeleting] = useState<{ rule: Rule; message?: string } | null>(null)
  const [historyFor, setHistoryFor] = useState<Rule | null>(null)
  const query = { search, redirect_type: type, is_active: active, page_size: 200, ordering: 'source_path' }
  const q = useQuery({ queryKey: ['admin', 'seo', 'redirects', query], queryFn: () => api.get<Paginated<Rule>>('/admin/seo/redirects/', query) })
  const history = useQuery({
    queryKey: ['admin', 'seo', 'history', 'redirect', historyFor?.id],
    queryFn: () => api.get<HistoryRow[]>('/admin/seo/history/', { resource: 'seo-redirect', object_id: historyFor!.id }),
    enabled: !!historyFor,
  })

  // Live validation while typing (debounced).
  useEffect(() => {
    if (!editing || !editing.source_path) return
    const t = window.setTimeout(async () => {
      try {
        const r = await api.post<{ valid: boolean; errors: Record<string, string[]>; warnings: string[] }>('/admin/seo/redirects/check/', editing.id ? editing : { ...editing, id: undefined })
        setWarnings(r.warnings)
        const e: Record<string, string> = {}
        for (const [k, v] of Object.entries(r.errors)) if (k !== 'confirm') e[k] = Array.isArray(v) ? String(v[0]) : String(v)
        setErrors(e)
      } catch {
        /* validation is advisory; the save call validates again */
      }
    }, 450)
    return () => window.clearTimeout(t)
  }, [editing])

  const save = useMutation({
    mutationFn: (confirm: boolean) => {
      const body = { ...editing!, destination: editing!.redirect_type === 410 ? '' : editing!.destination, confirm }
      return editing!.id ? api.patch<{ warnings: string[] }>(`/admin/seo/redirects/${editing!.id}/`, body) : api.post<{ warnings: string[] }>('/admin/seo/redirects/', body)
    },
    onSuccess: (d) => {
      toast.success('Redirect saved', d.warnings?.length ? d.warnings[0] : 'It is active on the live site immediately.')
      setEditing(null)
      setConfirmLive('')
      qc.invalidateQueries({ queryKey: ['admin', 'seo'] })
    },
    onError: (e) => {
      if (e instanceof ApiError && e.fields?.confirm) {
        setConfirmLive(String(Array.isArray(e.fields.confirm) ? e.fields.confirm[0] : e.fields.confirm))
        return
      }
      const f: Record<string, string> = {}
      if (e instanceof ApiError) for (const [k, v] of Object.entries(e.fields ?? {})) f[k] = Array.isArray(v) ? String(v[0]) : String(v)
      setErrors(f)
      toast.error('Could not save redirect', errorMessage(e))
    },
  })

  const remove = useMutation({
    mutationFn: ({ rule, confirm }: { rule: Rule; confirm: boolean }) => api.delete(`/admin/seo/redirects/${rule.id}/${confirm ? '?confirm=1' : ''}`),
    onSuccess: () => {
      toast.success('Redirect deleted')
      setDeleting(null)
      qc.invalidateQueries({ queryKey: ['admin', 'seo'] })
    },
    onError: (e, vars) => {
      if (e instanceof ApiError && e.code === 'confirmation_required') {
        const items = e.fields?.confirm
        setDeleting({ rule: vars.rule, message: `${e.message} ${Array.isArray(items) ? items.join(' ') : ''}` })
        return
      }
      toast.error('Could not delete', errorMessage(e))
    },
  })

  const flatten = useMutation({
    mutationFn: () => api.post<{ updated: { source: string; destination: string }[] }>('/admin/seo/redirects/flatten/'),
    onSuccess: (d) => {
      toast.success(d.updated.length ? `${d.updated.length} redirect chain(s) flattened` : 'No chains to flatten')
      qc.invalidateQueries({ queryKey: ['admin', 'seo'] })
    },
    onError: (e) => toast.error('Could not flatten', errorMessage(e)),
  })

  const open = (r?: Rule) => {
    setErrors({})
    setWarnings([])
    setEditing(r ? { id: r.id, source_path: r.source_path, destination: r.destination, redirect_type: r.redirect_type, is_active: r.is_active, note: r.note } : { ...blank })
  }

  return (
    <>
      <PageHeader
        title="Redirect manager"
        description="Server-side redirects handled by Django before the page loads, so search engines and visitors both follow them. Changes take effect immediately."
        actions={
          perms.publish ? (
            <>
              <Button size="sm" variant="secondary" onClick={() => flatten.mutate()} loading={flatten.isPending}>
                Flatten chains
              </Button>
              <Button size="sm" onClick={() => open()}>
                New redirect
              </Button>
            </>
          ) : undefined
        }
      />
      {!perms.publish && <p className="-mt-3 mb-5 text-xs text-ink-3">Only administrators can change redirects.</p>}

      <div className="mb-4 flex flex-wrap items-center gap-2.5">
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search paths or notes" aria-label="Search redirects" className={`${selectCls} w-60`} />
        <select value={type} onChange={(e) => setType(e.target.value)} className={selectCls} aria-label="Redirect type">
          <option value="">All types</option>
          <option value="301">301 Permanent</option>
          <option value="302">302 Temporary</option>
          <option value="410">410 Gone</option>
        </select>
        <select value={active} onChange={(e) => setActive(e.target.value)} className={selectCls} aria-label="Status">
          <option value="">Active and inactive</option>
          <option value="true">Active</option>
          <option value="false">Inactive</option>
        </select>
        <span className="ml-auto text-xs text-ink-3">{q.data?.count ?? 0} redirects</span>
      </div>

      {q.isLoading ? (
        <Spinner />
      ) : q.isError ? (
        <ErrorState body={errorMessage(q.error)} onRetry={() => q.refetch()} />
      ) : q.data!.results.length === 0 ? (
        <SeoEmpty title="No redirects" body="Add one when a page moves or is removed, so old links and search results keep working." />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-line bg-paper">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead className="border-b border-line bg-canvas text-xs text-ink-2">
              <tr>
                <th className="px-4 py-3 font-medium">From</th>
                <th className="px-4 py-3 font-medium">To</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium">Used</th>
                <th className="px-4 py-3 font-medium">Changed</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {q.data!.results.map((r) => (
                <tr key={r.id} className={`border-t border-line ${r.is_active ? '' : 'opacity-60'}`}>
                  <td className="px-4 py-3 font-mono text-xs">{r.source_path}</td>
                  <td className="px-4 py-3 font-mono text-xs">{r.redirect_type === 410 ? <span className="text-ink-3">— removed (410)</span> : r.destination}</td>
                  <td className="px-4 py-3 text-xs">
                    {r.type_label}
                    {!r.is_active && <span className="ml-2 text-ink-3">inactive</span>}
                    {r.note && <p className="mt-0.5 text-ink-3">{r.note}</p>}
                  </td>
                  <td className="px-4 py-3 text-xs tabular-nums">{r.hit_count}{r.last_hit_at && <p className="text-ink-3">last {formatDate(r.last_hit_at)}</p>}</td>
                  <td className="px-4 py-3 text-xs text-ink-2">{formatDate(r.updated_at)}<p className="text-ink-3">{r.updated_by_email || r.created_by_email}</p></td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <button type="button" className="mr-3 text-xs text-ink-2 hover:text-accent" onClick={() => setHistoryFor(r)}>History</button>
                    {perms.publish && (
                      <>
                        <button type="button" className="mr-3 text-xs font-medium text-accent hover:underline" onClick={() => open(r)}>Edit</button>
                        <button type="button" className="text-xs text-danger hover:underline" onClick={() => setDeleting({ rule: r })}>Delete</button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? 'Edit redirect' : 'New redirect'}>
        {editing && (
          <div className="space-y-4">
            <div>
              <label htmlFor="rd-src" className="mb-1.5 block text-[0.8125rem] font-medium">Old path</label>
              <input id="rd-src" value={editing.source_path} onChange={(e) => setEditing({ ...editing, source_path: e.target.value })} className={inputCls} placeholder="/old-page" />
              {errors.source_path && <p className="mt-1 text-xs text-danger">{errors.source_path}</p>}
            </div>
            <div>
              <label htmlFor="rd-type" className="mb-1.5 block text-[0.8125rem] font-medium">Type</label>
              <select id="rd-type" value={editing.redirect_type} onChange={(e) => setEditing({ ...editing, redirect_type: Number(e.target.value) })} className={inputCls}>
                <option value={301}>301 Permanent — the page has moved for good</option>
                <option value={302}>302 Temporary — it will come back</option>
                <option value={410}>410 Gone — removed, no replacement</option>
              </select>
            </div>
            {editing.redirect_type !== 410 && (
              <div>
                <label htmlFor="rd-dst" className="mb-1.5 block text-[0.8125rem] font-medium">Destination</label>
                <input id="rd-dst" value={editing.destination} onChange={(e) => setEditing({ ...editing, destination: e.target.value })} className={inputCls} placeholder="/new-page or https://allowed-host.com/page" />
                <Help>A path on this site, or an https:// address on a host allowed in SEO settings.</Help>
                {errors.destination && <p className="mt-1 text-xs text-danger">{errors.destination}</p>}
              </div>
            )}
            <div>
              <label htmlFor="rd-note" className="mb-1.5 block text-[0.8125rem] font-medium">Note</label>
              <input id="rd-note" value={editing.note} onChange={(e) => setEditing({ ...editing, note: e.target.value })} className={inputCls} placeholder="Why this redirect exists" maxLength={240} />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={editing.is_active} onChange={(e) => setEditing({ ...editing, is_active: e.target.checked })} /> Active
            </label>
            {warnings.length > 0 && (
              <ul className="space-y-1.5">
                {warnings.map((w) => <li key={w} className="rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning">{w}</li>)}
              </ul>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <Button size="sm" variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
              <Button size="sm" onClick={() => save.mutate(false)} loading={save.isPending}>Save redirect</Button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={!!confirmLive}
        title="Redirect a live page?"
        body={confirmLive}
        confirmLabel="Redirect it"
        onClose={() => setConfirmLive('')}
        onConfirm={() => save.mutate(true)}
        loading={save.isPending}
      />
      <ConfirmDialog
        open={!!deleting}
        title="Delete this redirect?"
        body={deleting?.message ?? `${deleting?.rule.source_path ?? ''} will stop redirecting. Old links to it may break.`}
        confirmLabel="Delete redirect"
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && remove.mutate({ rule: deleting.rule, confirm: !!deleting.message })}
        loading={remove.isPending}
      />
      <Modal open={!!historyFor} onClose={() => setHistoryFor(null)} title={`History · ${historyFor?.source_path ?? ''}`}>
        {history.isLoading ? (
          <Spinner />
        ) : (history.data ?? []).length === 0 ? (
          <p className="text-sm text-ink-2">No changes recorded.</p>
        ) : (
          <ol className="space-y-2.5 text-sm">
            {history.data!.map((h) => (
              <li key={h.id} className="rounded-lg border border-line px-3.5 py-2.5">
                <p><span className="font-medium">{h.actor_email}</span> {h.action_label.toLowerCase()} <span className="text-xs text-ink-3">{formatDate(h.created_at, true)}</span></p>
                {Object.keys(h.changes).length > 0 && <p className="mt-1 font-mono text-[0.6875rem] text-ink-2">{JSON.stringify(h.changes)}</p>}
              </li>
            ))}
          </ol>
        )}
      </Modal>
    </>
  )
}
