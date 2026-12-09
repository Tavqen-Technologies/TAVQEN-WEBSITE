/**
 * Admin → Interface text: every fixed label, button, message and form text on the
 * public site. Each entry shows the built-in wording; saving a different wording
 * overrides it, clearing it restores the default. Changes are live immediately, so
 * saving needs the "publish pages" permission (enforced by the API).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'

import { Button } from '../../components/ui/Button'
import { ErrorState, Spinner } from '../../components/ui/States'
import { useToast } from '../../components/ui/Toast'
import { api } from '../../lib/api'
import { UI_TEXT, type UiTextDef } from '../../lib/uiText'
import { can, useAuth } from '../auth'
import { inputCls } from '../fields'
import { Card, PageHeader, errorMessage } from '../ui'

const ENTRIES = Object.entries(UI_TEXT as Record<string, UiTextDef>)
const GROUPS = Array.from(new Set(ENTRIES.map(([, d]) => d.group)))

export default function InterfaceTextPage() {
  const { user } = useAuth()
  const qc = useQueryClient()
  const toast = useToast()
  const canEdit = can(user, 'pages.publish')
  const [values, setValues] = useState<Record<string, string>>({})
  const [search, setSearch] = useState('')
  const [group, setGroup] = useState('')
  const [onlyChanged, setOnlyChanged] = useState(false)
  const q = useQuery({ queryKey: ['admin', 'interface-text'], queryFn: () => api.get<{ values: Record<string, string> }>('/admin/interface-text/') })
  useEffect(() => {
    if (q.data) setValues(q.data.values)
  }, [q.data])

  const saved = q.data?.values ?? {}
  const dirtyKeys = ENTRIES.map(([k]) => k).filter((k) => (values[k] ?? '').trim() !== (saved[k] ?? '').trim())

  const save = useMutation({
    // Send only what changed; an empty value removes the override.
    mutationFn: () => api.put<{ values: Record<string, string> }>('/admin/interface-text/', { values: Object.fromEntries(dirtyKeys.map((k) => [k, values[k] ?? ''])) }),
    onSuccess: (d) => {
      qc.setQueryData(['admin', 'interface-text'], d)
      qc.invalidateQueries({ queryKey: ['site-settings'] })
      toast.success('Interface text saved', 'Changes are live on the site.')
    },
    onError: (e) => toast.error('Could not save', errorMessage(e)),
  })

  const visible = useMemo(() => {
    const s = search.trim().toLowerCase()
    return ENTRIES.filter(([k, d]) => {
      if (group && d.group !== group) return false
      if (onlyChanged && !(values[k] ?? '').trim()) return false
      if (!s) return true
      return [k, d.label, d.text, values[k] ?? ''].some((x) => x.toLowerCase().includes(s))
    })
  }, [search, group, onlyChanged, values])

  if (q.isLoading)
    return (
      <div className="flex justify-center py-20">
        <Spinner />
      </div>
    )
  if (q.isError) return <ErrorState body={errorMessage(q.error)} onRetry={() => q.refetch()} />

  const byGroup = GROUPS.map((g) => ({ g, rows: visible.filter(([, d]) => d.group === g) })).filter((x) => x.rows.length)
  const changedCount = ENTRIES.filter(([k]) => (values[k] ?? '').trim()).length

  return (
    <form onSubmit={(e) => { e.preventDefault(); save.mutate() }}>
      <PageHeader
        title="Interface text"
        description="Buttons, labels, filters, form fields and messages used across the website. Leave a field empty to use the default wording."
        actions={canEdit ? <Button type="submit" size="sm" loading={save.isPending} disabled={!dirtyKeys.length}>{dirtyKeys.length ? `Save ${dirtyKeys.length} change${dirtyKeys.length === 1 ? '' : 's'}` : 'Saved'}</Button> : undefined}
      />
      {!canEdit && <p className="mb-6 rounded-lg border border-line bg-mist px-5 py-3.5 text-sm text-ink-2">Changes here go live immediately, so only users who can publish pages can edit them.</p>}
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center">
        <input type="search" aria-label="Search interface text" placeholder="Search wording or label…" value={search} onChange={(e) => setSearch(e.target.value)} className={`${inputCls} sm:w-80`} />
        <select aria-label="Filter by area" value={group} onChange={(e) => setGroup(e.target.value)} className={`${inputCls} sm:w-60`}>
          <option value="">All areas</option>
          {GROUPS.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-sm text-ink-2">
          <input type="checkbox" className="size-4 accent-accent" checked={onlyChanged} onChange={(e) => setOnlyChanged(e.target.checked)} />
          Customised only ({changedCount})
        </label>
      </div>
      {!byGroup.length && <p className="py-10 text-center text-sm text-ink-2">No text matches your filters.</p>}
      <div className="space-y-7">
        {byGroup.map(({ g, rows }) => (
          <Card key={g} className="p-6 md:p-8">
            <h2 className="mb-5 text-sm font-semibold tracking-wide text-ink-2 uppercase">{g}</h2>
            <ul className="divide-y divide-line">
              {rows.map(([k, d]) => {
                const v = values[k] ?? ''
                const id = `ui-${k}`
                return (
                  <li key={k} className="grid gap-2 py-4 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:gap-6">
                    <div>
                      <label htmlFor={id} className="text-sm font-medium">
                        {d.label}
                      </label>
                      <p className="mt-0.5 font-mono text-[0.6875rem] text-ink-3">{k}</p>
                      {d.vars?.length ? <p className="mt-1 text-xs text-ink-3">Keep the placeholders: {d.vars.map((x) => `{${x}}`).join(', ')}</p> : null}
                    </div>
                    <div>
                      {d.multiline || d.text.length > 90 ? (
                        <textarea id={id} rows={3} maxLength={2000} disabled={!canEdit} className={inputCls} placeholder={d.text} value={v} onChange={(e) => setValues((x) => ({ ...x, [k]: e.target.value }))} />
                      ) : (
                        <input id={id} maxLength={2000} disabled={!canEdit} className={inputCls} placeholder={d.text} value={v} onChange={(e) => setValues((x) => ({ ...x, [k]: e.target.value }))} />
                      )}
                      <div className="mt-1 flex items-center justify-between gap-3 text-xs text-ink-3">
                        <span className="truncate">Default: {d.text}</span>
                        {v && canEdit && (
                          <button type="button" className="shrink-0 font-medium text-accent hover:underline" onClick={() => setValues((x) => ({ ...x, [k]: '' }))}>
                            Use default
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          </Card>
        ))}
      </div>
    </form>
  )
}
