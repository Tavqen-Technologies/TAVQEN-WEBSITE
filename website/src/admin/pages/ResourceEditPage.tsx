import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'

import { Button } from '../../components/ui/Button'
import { Icon } from '../../components/ui/Icon'
import { ConfirmDialog } from '../../components/ui/Modal'
import { ErrorState, Spinner } from '../../components/ui/States'
import { useToast } from '../../components/ui/Toast'
import { ApiError, api } from '../../lib/api'
import { useCan } from '../auth'
import { FieldInput, toFormValue, toPayloadValue } from '../fields'
import { perm, type FieldDef, type ResourceDef } from '../resources'
import { Card, PageHeader, StatusBadge, errorMessage, formatDate } from '../ui'

type Row = Record<string, unknown>

export function groupFields(fields: FieldDef[]) {
  const groups: { name: string; fields: FieldDef[] }[] = []
  for (const f of fields) {
    const name = f.section ?? 'General'
    let g = groups.find((x) => x.name === name)
    if (!g) groups.push((g = { name, fields: [] }))
    g.fields.push(f)
  }
  return groups
}

export function FieldGrid({ fields, values, errors, onChange, disabled }: { fields: FieldDef[]; values: Row; errors: Record<string, string>; onChange: (name: string, v: unknown) => void; disabled?: boolean }) {
  return (
    <div className="grid gap-x-6 gap-y-6 md:grid-cols-2">
      {fields.map((f) => (
        <div key={f.name} className={f.wide || ['textarea', 'items', 'gallery', 'downloads', 'links', 'tags', 'relationMulti'].includes(f.type) ? 'md:col-span-2' : ''}>
          <FieldInput field={f} value={values[f.name]} onChange={(v) => onChange(f.name, v)} error={errors[f.name]} disabled={disabled} />
        </div>
      ))}
    </div>
  )
}

export function fieldErrors(err: unknown): Record<string, string> {
  if (!(err instanceof ApiError)) return {}
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(err.fields ?? {})) out[k] = Array.isArray(v) ? String(typeof v[0] === 'object' ? JSON.stringify(v[0]) : v[0]) : typeof v === 'string' ? v : JSON.stringify(v)
  return out
}

/** Resources whose slug is part of a public URL. */
const SLUG_PREFIX: Record<string, string> = { products: '/products/', projects: '/projects/', careers: '/careers/', legal: '/legal/' }

export function ResourceEditPage({ def }: { def: ResourceDef }) {
  const { id } = useParams()
  const isNew = id === 'new'
  const navigate = useNavigate()
  const qc = useQueryClient()
  const toast = useToast()
  const allowed = useCan()
  const [values, setValues] = useState<Row>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [dirty, setDirty] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  // Public URL changes: offer a 301 from the old address (see SLUG_PREFIX).
  const [slugMove, setSlugMove] = useState<{ from: string; to: string } | null>(null)
  const canPublish = allowed(perm(def, 'publish'))
  const canWrite = allowed(perm(def, isNew ? 'create' : 'edit'))

  const record = useQuery({
    queryKey: ['admin', def.key, 'detail', id],
    queryFn: () => api.get<Row>(`${def.endpoint}${id}/`),
    enabled: !isNew,
  })

  useEffect(() => {
    if (isNew) {
      const init: Row = {}
      for (const f of def.fields) {
        if (f.type === 'boolean') init[f.name] = f.name === 'is_active'
        else if (f.type === 'select' && f.options?.length) init[f.name] = f.options[0].value
        else if (f.type === 'number' && f.name === 'display_order') init[f.name] = 0
      }
      setValues(init)
    } else if (record.data) {
      const v: Row = {}
      for (const f of def.fields) v[f.name] = toFormValue(f, record.data)
      setValues(v)
    }
  }, [isNew, record.data, def.fields])

  useEffect(() => {
    if (!dirty) return
    const h = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [dirty])

  const payload = useMemo(() => {
    const p: Row = {}
    for (const f of def.fields) p[f.name] = toPayloadValue(f, values[f.name])
    return p
  }, [values, def.fields])

  const save = useMutation({
    mutationFn: async (status?: string) => {
      const body = status ? { ...payload, status } : payload
      return isNew ? api.post<Row>(def.endpoint, body) : api.patch<Row>(`${def.endpoint}${id}/`, body)
    },
    onSuccess: (data, status) => {
      const before = record.data
      const prefix = SLUG_PREFIX[def.key]
      if (prefix && !isNew && before?.status === 'published' && before.slug && data.slug && before.slug !== data.slug && allowed('seo.publish')) {
        setSlugMove({ from: `${prefix}${String(before.slug)}`, to: `${prefix}${String(data.slug)}` })
      }
      setErrors({})
      setDirty(false)
      qc.invalidateQueries({ queryKey: ['admin', def.key] })
      qc.invalidateQueries({ queryKey: ['admin-options'] })
      toast.success(status === 'published' ? `${def.singular} published` : `${def.singular} saved`)
      if (isNew) navigate(`/admin/${def.key}/${data.id}`, { replace: true })
      else qc.setQueryData(['admin', def.key, 'detail', id], data)
    },
    onError: (e) => {
      setErrors(fieldErrors(e))
      toast.error('Could not save', errorMessage(e))
    },
  })

  const workflow = useMutation({
    mutationFn: (act: 'publish' | 'unpublish' | 'archive') => api.post<Row>(`${def.endpoint}${id}/${act}/`),
    onSuccess: (data, act) => {
      qc.setQueryData(['admin', def.key, 'detail', id], data)
      qc.invalidateQueries({ queryKey: ['admin', def.key] })
      toast.success(act === 'publish' ? 'Published' : act === 'archive' ? 'Archived' : 'Moved to draft')
    },
    onError: (e) => toast.error('Action failed', errorMessage(e)),
  })

  const createRedirect = useMutation({
    mutationFn: (move: { from: string; to: string }) =>
      api.post('/admin/seo/redirects/', { source_path: move.from, destination: move.to, redirect_type: 301, is_active: true, note: 'URL slug changed' }),
    onSuccess: () => {
      setSlugMove(null)
      toast.success('Redirect created', 'Old links now lead to the new address.')
    },
    onError: (e) => toast.error('Redirect not created', `${errorMessage(e)} You can add it in SEO → Redirect manager.`),
  })

  const remove = useMutation({
    mutationFn: () => api.delete(`${def.endpoint}${id}/`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', def.key] })
      toast.success(`${def.singular} deleted`)
      navigate(`/admin/${def.key}`)
    },
    onError: (e) => toast.error('Delete failed', errorMessage(e)),
  })

  if (!isNew && record.isLoading)
    return (
      <div className="flex justify-center py-20">
        <Spinner />
      </div>
    )
  if (!isNew && record.isError) return <ErrorState title="Could not load this record." body={errorMessage(record.error)} onRetry={() => record.refetch()} />

  const status = String(record.data?.status ?? 'draft')
  const editorLocked = def.publishable && !canPublish && !isNew && status !== 'draft'
  const disabled = !canWrite || editorLocked
  const title = isNew ? `New ${def.singular.toLowerCase()}` : String(record.data?.[def.titleKey] ?? def.singular)
  const preview = !isNew && def.previewPath && record.data?.slug ? def.previewPath(record.data) : null

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        save.mutate(undefined)
      }}
      noValidate
    >
      <PageHeader
        back={
          <Link to={`/admin/${def.key}`} className="mb-3 inline-flex items-center gap-1.5 text-xs text-ink-2 hover:text-ink">
            <Icon name="arrowLeft" size={14} /> {def.label}
          </Link>
        }
        title={title}
        actions={
          <>
            {preview && (
              <a href={`${preview}${preview.includes('#') ? '' : '?preview=1'}`} target="_blank" rel="noopener" className="inline-flex h-9 items-center rounded-full border border-line bg-paper px-3.5 text-[0.8125rem] font-medium hover:border-ink/30">
                Preview
              </a>
            )}
            {!disabled && (
              <Button type="submit" size="sm" variant="secondary" loading={save.isPending && save.variables === undefined}>
                {def.publishable && status !== 'published' ? 'Save draft' : 'Save'}
              </Button>
            )}
            {def.publishable && canPublish && canWrite && status !== 'published' && (
              <Button type="button" size="sm" onClick={() => save.mutate('published')} loading={save.isPending && save.variables === 'published'}>
                {isNew ? 'Create & publish' : 'Save & publish'}
              </Button>
            )}
          </>
        }
      />
      {editorLocked && (
        <p role="status" className="mb-6 rounded-lg border border-warning/30 bg-warning-soft px-5 py-3.5 text-sm text-warning">
          This item is {status}. Editors can only edit drafts — ask an administrator to unpublish it first.
        </p>
      )}
      {!canWrite && (
        <p role="status" className="mb-6 rounded-lg border border-line bg-mist px-5 py-3.5 text-sm text-ink-2">
          You can view this module, but only administrators can change it.
        </p>
      )}
      {Boolean(SLUG_PREFIX[def.key] && !isNew && status === 'published' && typeof values.slug === 'string' && values.slug.trim() && record.data?.slug && values.slug !== record.data.slug) && (
        <p role="status" className="mb-6 rounded-lg border border-warning/30 bg-warning-soft px-5 py-3.5 text-sm text-warning">
          You are changing the public URL from {SLUG_PREFIX[def.key]}{String(record.data?.slug ?? '')} to {SLUG_PREFIX[def.key]}{String(values.slug)}. Existing links and search results use the old address — after saving you’ll be offered a 301 redirect. The page’s SEO settings move with it.
        </p>
      )}
      <div className="grid gap-7 xl:grid-cols-[1fr_320px] xl:gap-8">
        <div className="space-y-7">
          {groupFields(def.fields).map((g) => (
            <Card key={g.name} className="p-6 md:p-8">
              <h2 className="mb-6 text-sm font-semibold tracking-wide text-ink-2 uppercase">{g.name}</h2>
              <FieldGrid
                fields={g.fields}
                values={values}
                errors={errors}
                disabled={disabled}
                onChange={(name, v) => {
                  setValues((s) => ({ ...s, [name]: v }))
                  setDirty(true)
                }}
              />
            </Card>
          ))}
        </div>
        <aside className="space-y-5">
          {!isNew && (
            <Card className="p-6 text-sm">
              {def.publishable && (
                <div className="flex items-center justify-between">
                  <span className="text-ink-2">Status</span>
                  <StatusBadge status={status} />
                </div>
              )}
              <dl className="mt-3 space-y-2 text-xs">
                {record.data?.published_at ? (
                  <div className="flex justify-between">
                    <dt className="text-ink-3">First published</dt>
                    <dd>{formatDate(record.data.published_at, true)}</dd>
                  </div>
                ) : null}
                <div className="flex justify-between">
                  <dt className="text-ink-3">Created</dt>
                  <dd>{formatDate(record.data?.created_at, true)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-ink-3">Updated</dt>
                  <dd>{formatDate(record.data?.updated_at, true)}</dd>
                </div>
              </dl>
              {def.publishable && canPublish && (
                <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
                  {status === 'published' && (
                    <Button type="button" size="sm" variant="secondary" onClick={() => workflow.mutate('unpublish')}>
                      Unpublish
                    </Button>
                  )}
                  {status !== 'archived' && (
                    <Button type="button" size="sm" variant="ghost" onClick={() => workflow.mutate('archive')}>
                      Archive
                    </Button>
                  )}
                </div>
              )}
            </Card>
          )}
          {!isNew && allowed(perm(def, 'delete')) && (
            <Card className="p-6">
              <p className="text-sm font-medium">Danger zone</p>
              <p className="mt-1 text-xs text-ink-2">Deleting is permanent.</p>
              <Button type="button" size="sm" variant="danger" className="mt-3" onClick={() => setConfirmDelete(true)}>
                Delete {def.singular.toLowerCase()}
              </Button>
            </Card>
          )}
        </aside>
      </div>
      <ConfirmDialog
        open={!!slugMove}
        tone="primary"
        title="Redirect the old URL?"
        body={slugMove ? `The address changed from ${slugMove.from} to ${slugMove.to}. Create a permanent (301) redirect so existing links and search results keep working?` : ''}
        confirmLabel="Create redirect"
        loading={createRedirect.isPending}
        onConfirm={() => slugMove && createRedirect.mutate(slugMove)}
        onClose={() => setSlugMove(null)}
      />
      <ConfirmDialog
        open={confirmDelete}
        title={`Delete ${def.singular.toLowerCase()}?`}
        body={`“${title}” will be permanently deleted. This cannot be undone.`}
        confirmLabel="Delete"
        loading={remove.isPending}
        onConfirm={() => remove.mutate()}
        onClose={() => setConfirmDelete(false)}
      />
    </form>
  )
}
