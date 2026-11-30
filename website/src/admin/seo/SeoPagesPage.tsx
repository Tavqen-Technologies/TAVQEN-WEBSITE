import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'

import { Button } from '../../components/ui/Button'
import { ErrorState, Spinner } from '../../components/ui/States'
import { useToast } from '../../components/ui/Toast'
import { API_BASE, api } from '../../lib/api'
import { PageHeader, StatusBadge, errorMessage } from '../ui'
import { KIND_OPTIONS, SeverityBadge, WorkflowBadge, editPath, selectCls, useSeoPerms } from './shared'

export interface PageRow {
  path: string
  kind: string
  kind_label: string
  label: string
  status: string
  admin_url: string
  title: string
  description: string
  robots: string
  in_sitemap: boolean
  sitemap_reason: string
  has_record: boolean
  workflow_status: string
  has_unpublished_changes: boolean
  assigned_to: { id: number; name: string } | null
  focus_keyword: string
  issues: Record<string, number>
  /** Checklist derived from existing SEO fields (published pages only). */
  completeness: { done: number; total: number; missing: string[] } | null
}

export interface TeamUser {
  id: number
  name: string
  email: string
  role: string
}

export function useTeam() {
  return useQuery({ queryKey: ['admin', 'seo', 'team'], queryFn: () => api.get<TeamUser[]>('/admin/seo/team/'), staleTime: 300_000 })
}

export function SeoPagesPage() {
  const perms = useSeoPerms()
  const qc = useQueryClient()
  const toast = useToast()
  const [params] = useSearchParams()
  const [search, setSearch] = useState(params.get('search') ?? '')
  const [kind, setKind] = useState('')
  const [status, setStatus] = useState('published')
  const [workflow, setWorkflow] = useState(params.get('workflow') ?? '')
  const [problem, setProblem] = useState(params.get('filter') ?? '')
  const [selected, setSelected] = useState<string[]>([])
  const [assignee, setAssignee] = useState('')
  const team = useTeam()
  const q = useQuery({ queryKey: ['admin', 'seo', 'pages'], queryFn: () => api.get<{ results: PageRow[] }>('/admin/seo/pages/') })

  const rows = useMemo(() => {
    const s = search.trim().toLowerCase()
    return (q.data?.results ?? []).filter((r) => {
      if (kind && r.kind !== kind) return false
      if (status && r.status !== status) return false
      if (workflow === 'none' ? r.has_record && r.workflow_status : workflow && r.workflow_status !== workflow) return false
      if (problem === 'issues' && !Object.keys(r.issues).length) return false
      if (problem === 'critical' && !r.issues.critical) return false
      if (problem === 'no_focus' && r.focus_keyword) return false
      if (problem === 'not_in_sitemap' && r.in_sitemap) return false
      if (problem === 'mine' && r.assigned_to?.id !== perms.userId) return false
      if (problem === 'incomplete' && (!r.completeness || r.completeness.done === r.completeness.total)) return false
      if (s && !`${r.label} ${r.path} ${r.title} ${r.focus_keyword}`.toLowerCase().includes(s)) return false
      return true
    })
  }, [q.data, search, kind, status, workflow, problem, perms.userId])

  const assign = useMutation({
    mutationFn: () => api.post('/admin/seo/pages/assign/', { paths: selected, user_id: assignee ? Number(assignee) : null }),
    onSuccess: () => {
      toast.success(assignee ? 'Pages assigned' : 'Assignment cleared')
      setSelected([])
      qc.invalidateQueries({ queryKey: ['admin', 'seo', 'pages'] })
    },
    onError: (e) => toast.error('Could not assign', errorMessage(e)),
  })

  const allVisibleSelected = rows.length > 0 && rows.every((r) => selected.includes(r.path))
  const toggleAll = () => setSelected(allVisibleSelected ? selected.filter((p) => !rows.some((r) => r.path === p)) : [...new Set([...selected, ...rows.map((r) => r.path)])])

  return (
    <>
      <PageHeader
        title="Page optimization"
        description="Every public URL the site can serve, with the title and description search engines currently receive. Open a page to edit its search appearance, indexing, social sharing and structured data."
        actions={
          <>
            <a href={`${API_BASE}/admin/seo/bulk/export/`} className="inline-flex h-9 items-center rounded-full border border-line bg-paper px-3.5 text-[0.8125rem] font-medium hover:border-ink/30">
              Export CSV
            </a>
            <Link to="/admin/seo/bulk" className="inline-flex h-9 items-center rounded-full border border-line bg-paper px-3.5 text-[0.8125rem] font-medium hover:border-ink/30">
              Import CSV
            </Link>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2.5">
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search pages, titles, queries…" aria-label="Search pages" className={`${selectCls} w-64`} />
        <select value={kind} onChange={(e) => setKind(e.target.value)} className={selectCls} aria-label="Page type">
          <option value="">All types</option>
          {KIND_OPTIONS.map((k) => (
            <option key={k.value} value={k.value}>{k.label}</option>
          ))}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className={selectCls} aria-label="Content status">
          <option value="">Any status</option>
          <option value="published">Published</option>
          <option value="draft">Draft</option>
          <option value="archived">Archived</option>
        </select>
        <select value={workflow} onChange={(e) => setWorkflow(e.target.value)} className={selectCls} aria-label="SEO workflow">
          <option value="">Any SEO status</option>
          <option value="none">Using defaults</option>
          <option value="draft">SEO draft</option>
          <option value="needs_review">Needs review</option>
          <option value="approved">Approved</option>
          <option value="published">SEO published</option>
        </select>
        <select value={problem} onChange={(e) => setProblem(e.target.value)} className={selectCls} aria-label="Quick filter">
          <option value="">All pages</option>
          <option value="issues">With open issues</option>
          <option value="critical">With critical issues</option>
          <option value="no_focus">No focus query</option>
          <option value="not_in_sitemap">Not in sitemap</option>
          <option value="incomplete">Incomplete SEO</option>
          <option value="mine">Assigned to me</option>
        </select>
        <span className="ml-auto text-xs text-ink-3">{rows.length} pages</span>
      </div>

      {perms.publish && selected.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-accent/30 bg-accent-soft px-4 py-3 text-sm">
          <span className="font-medium text-accent">{selected.length} selected</span>
          <select value={assignee} onChange={(e) => setAssignee(e.target.value)} className={selectCls} aria-label="Assign to">
            <option value="">Nobody (clear)</option>
            {(team.data ?? []).map((u) => (
              <option key={u.id} value={u.id}>{u.name}</option>
            ))}
          </select>
          <Button size="sm" onClick={() => assign.mutate()} loading={assign.isPending}>
            Assign
          </Button>
          <button type="button" className="text-xs text-ink-2 underline" onClick={() => setSelected([])}>
            Clear selection
          </button>
        </div>
      )}

      {q.isLoading ? (
        <Spinner />
      ) : q.isError ? (
        <ErrorState body={errorMessage(q.error)} onRetry={() => q.refetch()} />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-line bg-paper">
          <table className="w-full min-w-[1020px] text-left text-sm">
            <thead className="border-b border-line bg-canvas text-xs text-ink-2">
              <tr>
                {perms.publish && (
                  <th className="w-10 px-4 py-3">
                    <input type="checkbox" checked={allVisibleSelected} onChange={toggleAll} aria-label="Select all visible pages" />
                  </th>
                )}
                <th className="px-4 py-3 font-medium">Page</th>
                <th className="px-4 py-3 font-medium">Search title & description</th>
                <th className="px-4 py-3 font-medium">Indexing</th>
                <th className="px-4 py-3 font-medium">Completeness</th>
                <th className="px-4 py-3 font-medium">SEO status</th>
                <th className="px-4 py-3 font-medium">Issues</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-6 py-14 text-center text-ink-2">No pages match these filters.</td>
                </tr>
              )}
              {rows.map((r) => (
                <tr key={r.path} className="border-t border-line align-top hover:bg-canvas/60">
                  {perms.publish && (
                    <td className="px-4 py-3.5">
                      <input
                        type="checkbox"
                        checked={selected.includes(r.path)}
                        onChange={(e) => setSelected((s) => (e.target.checked ? [...s, r.path] : s.filter((p) => p !== r.path)))}
                        aria-label={`Select ${r.label}`}
                      />
                    </td>
                  )}
                  <td className="px-4 py-3.5">
                    <Link to={editPath(r.path)} className="font-medium text-ink hover:text-accent">{r.label}</Link>
                    <p className="mt-0.5 font-mono text-[0.6875rem] text-ink-3">{r.path}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <span className="text-[0.6875rem] text-ink-3">{r.kind_label}</span>
                      {r.status !== 'unknown' && <StatusBadge status={r.status} />}
                    </div>
                  </td>
                  <td className="max-w-md px-4 py-3.5">
                    <p className="line-clamp-1 font-medium text-[#1a0dab]">{r.title}</p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-ink-2">{r.description || <em className="text-warning">No description</em>}</p>
                    {r.focus_keyword && <p className="mt-1 text-[0.6875rem] text-ink-3">Focus: {r.focus_keyword}</p>}
                  </td>
                  <td className="px-4 py-3.5 text-xs">
                    <p className={r.robots.startsWith('noindex') ? 'font-medium text-danger' : 'text-ink-2'}>{r.robots.split(',').slice(0, 2).join(',')}</p>
                    <p className="mt-1 text-ink-3" title={r.sitemap_reason}>{r.in_sitemap ? 'In sitemap' : `Not in sitemap: ${r.sitemap_reason}`}</p>
                  </td>
                  <td className="px-4 py-3.5">
                    {r.completeness ? (
                      <div className="w-28" title={r.completeness.missing.length ? `Missing: ${r.completeness.missing.join(', ')}` : 'All checks complete'}>
                        <p className="text-xs tabular-nums text-ink-2">{r.completeness.done}/{r.completeness.total} checks</p>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-ice" aria-hidden="true">
                          <div className={`h-full rounded-full ${r.completeness.done === r.completeness.total ? 'bg-success' : 'bg-accent'}`} style={{ width: `${(100 * r.completeness.done) / r.completeness.total}%` }} />
                        </div>
                        {r.completeness.missing[0] && <p className="mt-1 line-clamp-2 text-[0.6875rem] text-ink-3">Missing: {r.completeness.missing.join(', ')}</p>}
                      </div>
                    ) : (
                      <span className="text-xs text-ink-3">Not public</span>
                    )}
                  </td>
                  <td className="px-4 py-3.5">
                    <WorkflowBadge status={r.workflow_status} />
                    {r.has_unpublished_changes && <p className="mt-1 text-[0.6875rem] text-warning">Unpublished changes</p>}
                    {r.assigned_to && <p className="mt-1 text-[0.6875rem] text-ink-3">Assigned: {r.assigned_to.name}</p>}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex flex-wrap gap-1">
                      {(['critical', 'warning', 'improvement'] as const).map((s) =>
                        r.issues[s] ? (
                          <span key={s} className="inline-flex items-center gap-1">
                            <SeverityBadge severity={s} />
                            <span className="text-xs tabular-nums">{r.issues[s]}</span>
                          </span>
                        ) : null,
                      )}
                      {!Object.keys(r.issues).length && <span className="text-xs text-ink-3">—</span>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-3 text-xs text-ink-3">Issue counts come from the last saved audit. Run an audit from the overview to refresh them. Completeness checks own SEO title, own description, a recorded target query, indexability and (for products, projects, jobs and legal pages) a page-specific social image, using the published values.</p>
    </>
  )
}
