import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'

import { LinkButton } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/Modal'
import { Pagination } from '../../components/ui/Navigation'
import { Badge, ErrorState } from '../../components/ui/States'
import { useToast } from '../../components/ui/Toast'
import { useDebounced } from '../../lib/hooks'
import { api } from '../../lib/api'
import type { Media, Paginated } from '../../lib/types'
import { useCan } from '../auth'
import { STATUS_OPTIONS, perm, type ResourceDef } from '../resources'
import { inputCls } from '../fields'
import { EmptyRow, PageHeader, StatusBadge, TableSkeleton, errorMessage, formatDate, humanize } from '../ui'

type Row = Record<string, unknown> & { id: number }
const PAGE_SIZE = 25

function Cell({ row, col }: { row: Row; col: ResourceDef['columns'][number] }) {
  const v = row[col.key]
  switch (col.kind) {
    case 'status':
      return <StatusBadge status={String(v)} />
    case 'date':
      return <span className="text-ink-2">{formatDate(v)}</span>
    case 'bool':
      return v ? <Badge tone="accent">Yes</Badge> : <span className="text-ink-3">—</span>
    case 'badge':
      return v ? <Badge tone="muted">{humanize(v)}</Badge> : <span className="text-ink-3">—</span>
    case 'media': {
      const m = v as Media | null
      return m ? <img src={m.url} alt="" className="size-9 rounded-md object-cover" /> : <span className="block size-9 rounded-md bg-mist" />
    }
    default:
      return <span>{v == null || v === '' ? '—' : String(v)}</span>
  }
}

export function ResourceListPage({ def }: { def: ResourceDef }) {
  const allowed = useCan()
  const qc = useQueryClient()
  const toast = useToast()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [filters, setFilters] = useState<Record<string, string>>({})
  const [page, setPage] = useState(1)
  const [deleting, setDeleting] = useState<Row | null>(null)
  const q = useDebounced(search, 300)
  const canWrite = allowed(perm(def, 'edit'))
  const canCreate = allowed(perm(def, 'create'))
  const canDelete = allowed(perm(def, 'delete'))
  const canPublish = allowed(perm(def, 'publish'))

  const list = useQuery({
    queryKey: ['admin', def.key, { q, status, filters, page }],
    queryFn: () => api.get<Paginated<Row>>(def.endpoint, { search: q, status: def.publishable ? status : undefined, page, page_size: PAGE_SIZE, ...filters }),
    placeholderData: keepPreviousData,
  })

  const invalidate = () => qc.invalidateQueries({ queryKey: ['admin', def.key] })
  const action = useMutation({
    mutationFn: ({ row, act }: { row: Row; act: 'publish' | 'unpublish' | 'archive' }) => api.post<Row>(`${def.endpoint}${row.id}/${act}/`),
    onSuccess: (_d, { act }) => {
      toast.success(act === 'publish' ? 'Published' : act === 'archive' ? 'Archived' : 'Moved to draft')
      invalidate()
    },
    onError: (e) => toast.error('Action failed', errorMessage(e)),
  })
  const remove = useMutation({
    mutationFn: (row: Row) => api.delete(`${def.endpoint}${row.id}/`),
    onSuccess: () => {
      toast.success(`${def.singular} deleted`)
      setDeleting(null)
      invalidate()
    },
    onError: (e) => toast.error('Delete failed', errorMessage(e)),
  })

  const cols = def.columns.length + 1
  const rows = list.data?.results ?? []
  const anyFilter = !!(q || status || Object.values(filters).some(Boolean))

  return (
    <>
      <PageHeader
        title={def.label}
        description={def.description}
        actions={
          canCreate && def.canCreate !== false ? (
            <LinkButton to={`/admin/${def.key}/new`} size="sm" icon="plus">
              New {def.singular.toLowerCase()}
            </LinkButton>
          ) : undefined
        }
      />
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <input type="search" aria-label={`Search ${def.label}`} placeholder="Search…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1) }} className={`${inputCls} sm:w-72`} />
        {def.publishable && (
          <select aria-label="Filter by status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }} className={`${inputCls} sm:w-44`}>
            <option value="">All statuses</option>
            {STATUS_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        )}
        {def.filters?.map((f) => (
          <select key={f.name} aria-label={`Filter by ${f.label}`} value={filters[f.name] ?? ''} onChange={(e) => { setFilters({ ...filters, [f.name]: e.target.value }); setPage(1) }} className={`${inputCls} sm:w-44`}>
            <option value="">All {f.label.toLowerCase()}</option>
            {f.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        ))}
      </div>

      {list.isError ? (
        <ErrorState onRetry={() => list.refetch()} body={errorMessage(list.error)} />
      ) : (
        <div className="overflow-hidden rounded-xl border border-line bg-paper">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-raised text-xs font-semibold tracking-wide text-ink-2 uppercase">
                <tr>
                  {def.columns.map((c) => (
                    <th key={c.key} scope="col" className="px-5 py-3.5 font-semibold">
                      {c.label}
                    </th>
                  ))}
                  <th scope="col" className="px-5 py-3.5 text-right">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.isLoading ? (
                  <TableSkeleton cols={cols} />
                ) : rows.length === 0 ? (
                  <EmptyRow
                    colSpan={cols}
                    title={anyFilter ? 'No results match your filters.' : `No ${def.label.toLowerCase()} yet.`}
                    body={anyFilter ? undefined : 'Records you create will appear here.'}
                    action={!anyFilter && canCreate && def.canCreate !== false ? <LinkButton to={`/admin/${def.key}/new`} size="sm" variant="secondary" icon="plus">Create the first one</LinkButton> : undefined}
                  />
                ) : (
                  rows.map((row) => (
                    <tr key={row.id} className="border-t border-line transition-colors hover:bg-raised">
                      {def.columns.map((c, i) => (
                        <td key={c.key} className="px-5 py-3.5">
                          {i === 0 && c.kind !== 'media' ? (
                            <Link to={`/admin/${def.key}/${row.id}`} className="font-medium hover:text-accent">
                              <Cell row={row} col={c} />
                            </Link>
                          ) : c.key === def.titleKey ? (
                            <Link to={`/admin/${def.key}/${row.id}`} className="font-medium hover:text-accent">
                              <Cell row={row} col={c} />
                            </Link>
                          ) : (
                            <Cell row={row} col={c} />
                          )}
                        </td>
                      ))}
                      <td className="px-5 py-3.5">
                        <div className="flex justify-end gap-1.5 whitespace-nowrap">
                          {def.publishable && canPublish && (
                            row.status === 'published' ? (
                              <button className="rounded-md px-2.5 py-1.5 text-xs font-medium text-ink-2 hover:bg-mist hover:text-ink" onClick={() => action.mutate({ row, act: 'unpublish' })}>
                                Unpublish
                              </button>
                            ) : (
                              <button className="rounded-md px-2.5 py-1.5 text-xs font-medium text-success hover:bg-success-soft" onClick={() => action.mutate({ row, act: 'publish' })}>
                                Publish
                              </button>
                            )
                          )}
                          {def.previewPath && row.slug ? (
                            <a href={`${def.previewPath(row)}${String(def.previewPath(row)).includes('#') ? '' : '?preview=1'}`} target="_blank" rel="noopener" className="rounded-md px-2.5 py-1.5 text-xs font-medium text-ink-2 hover:bg-mist hover:text-ink">
                              Preview
                            </a>
                          ) : null}
                          <Link to={`/admin/${def.key}/${row.id}`} className="rounded-md px-2.5 py-1.5 text-xs font-medium text-ink-2 hover:bg-mist hover:text-ink">
                            {canWrite ? 'Edit' : 'View'}
                          </Link>
                          {canDelete && (
                            <button className="rounded-md px-2.5 py-1.5 text-xs font-medium text-danger hover:bg-danger-soft" onClick={() => setDeleting(row)}>
                              Delete
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {(list.data?.count ?? 0) > PAGE_SIZE && (
            <div className="border-t border-line p-4">
              <Pagination page={page} count={list.data!.count} pageSize={PAGE_SIZE} onChange={setPage} />
            </div>
          )}
        </div>
      )}
      <p className="mt-4 text-xs text-ink-3">{list.data ? `${list.data.count} total` : ''}</p>
      <ConfirmDialog
        open={!!deleting}
        title={`Delete ${def.singular.toLowerCase()}?`}
        body={`“${String(deleting?.[def.titleKey] ?? '')}” will be permanently deleted. This cannot be undone.`}
        confirmLabel="Delete"
        loading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting)}
        onClose={() => setDeleting(null)}
      />
    </>
  )
}
