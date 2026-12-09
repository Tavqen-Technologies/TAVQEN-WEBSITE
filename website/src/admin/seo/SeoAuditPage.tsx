import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'

import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { ErrorState, Spinner } from '../../components/ui/States'
import { useToast } from '../../components/ui/Toast'
import { api } from '../../lib/api'
import type { Paginated } from '../../lib/types'
import { inputCls } from '../fields'
import { PageHeader, StatusBadge, errorMessage, formatDate } from '../ui'
import { useTeam } from './SeoPagesPage'
import { KIND_OPTIONS, SEVERITIES, SeoEmpty, SeverityBadge, editPath, selectCls, useSeoPerms } from './shared'

interface Issue {
  id: number
  code: string
  check: { title: string; why: string; fix: string; category: string }
  severity: string
  path: string
  page_label: string
  page_kind: string
  page_status: string
  message: string
  details: { admin_url?: string; auto_resolved?: boolean; verified?: boolean }
  status: string
  ignore_reason: string
  assigned_to: number | null
  assigned_to_email: string
  first_seen: string
  last_seen: string | null
}

const STATUSES = [
  { value: 'open', label: 'Open' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'ignored', label: 'Ignored' },
]

export function SeoAuditPage() {
  const perms = useSeoPerms()
  const qc = useQueryClient()
  const toast = useToast()
  const team = useTeam()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [page, setPage] = useState(1)
  const [ignoring, setIgnoring] = useState<Issue | null>(null)
  const [reason, setReason] = useState('')
  const filter = (k: string) => params.get(k) ?? ''
  const setFilter = (k: string, v: string) => {
    const next = new URLSearchParams(params)
    if (v) next.set(k, v)
    else next.delete(k)
    setParams(next, { replace: true })
    setPage(1)
  }
  const status = params.has('status') ? filter('status') : 'open'
  const query = {
    page, page_size: 50, severity: filter('severity'), code: filter('code'), page_kind: filter('page_kind'), page_status: filter('page_status'),
    assigned_to: filter('assigned_to'), path: filter('path'), search: filter('search'), status: status === 'all' ? '' : status, ordering: 'severity_rank,code,path',
  }
  const q = useQuery({ queryKey: ['admin', 'seo', 'issues', query], queryFn: () => api.get<Paginated<Issue>>('/admin/seo/issues/', query) })
  const checks = useQuery({ queryKey: ['admin', 'seo', 'checks'], queryFn: () => api.get<Record<string, { title: string }>>('/admin/seo/issues/checks/'), staleTime: Infinity })
  const summary = useQuery({ queryKey: ['admin', 'seo', 'issues', 'summary'], queryFn: () => api.get<{ by_status: Record<string, number> }>('/admin/seo/issues/summary/') })
  const runs = useQuery({ queryKey: ['admin', 'seo', 'runs'], queryFn: () => api.get<{ id: number; finished_at: string; counts: Record<string, number>; triggered_by: string; pages_scanned: number }[]>('/admin/seo/audit/runs/') })

  const run = useMutation({
    mutationFn: () => api.post<{ findings: number }>('/admin/seo/audit/runs/'),
    onSuccess: (d) => {
      toast.success('Audit complete', `${d.findings} findings. Fixed issues were marked resolved automatically.`)
      qc.invalidateQueries({ queryKey: ['admin', 'seo'] })
    },
    onError: (e) => toast.error('Audit failed', errorMessage(e)),
  })
  const update = useMutation({
    mutationFn: ({ id, body }: { id: number; body: Record<string, unknown> }) => api.patch(`/admin/seo/issues/${id}/`, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'seo', 'issues'] })
      qc.invalidateQueries({ queryKey: ['admin', 'seo', 'overview'] })
      setIgnoring(null)
      setReason('')
    },
    onError: (e) => toast.error('Not changed', errorMessage(e)),
  })

  const latest = runs.data?.[0]
  const counts = summary.data?.by_status ?? {}
  const groups: { code: string; check: Issue['check']; severity: string; items: Issue[] }[] = []
  for (const i of q.data?.results ?? []) {
    const g = groups.find((x) => x.code === i.code)
    if (g) g.items.push(i)
    else groups.push({ code: i.code, check: i.check, severity: i.severity, items: [i] })
  }

  return (
    <>
      <PageHeader
        title="Content audit"
        description="Findings from the CMS’s own checks on published content. Each one explains what is wrong, why it matters and how to fix it."
        actions={
          perms.publish ? (
            <Button size="sm" onClick={() => run.mutate()} loading={run.isPending}>
              Run audit now
            </Button>
          ) : undefined
        }
      />
      <p className="-mt-4 mb-6 text-xs text-ink-3">
        {latest ? `Last audit ${formatDate(latest.finished_at, true)} by ${latest.triggered_by || 'system'} · ${latest.pages_scanned} published pages scanned.` : 'No audit has been saved yet.'}{' '}
        The audit reads CMS data directly. It does not fetch pages, test external links or know what Google has indexed. Marking a finding resolved re-checks it first; findings that are fixed disappear automatically on the next saved audit.
      </p>

      <div className="mb-4 -mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label="Issue status">
        {[{ value: 'open', label: 'Open' }, { value: 'in_progress', label: 'In progress' }, { value: 'resolved', label: 'Resolved' }, { value: 'ignored', label: 'Ignored' }, { value: 'all', label: 'All' }].map((t) => (
          <button
            key={t.value}
            type="button"
            aria-pressed={status === t.value}
            onClick={() => setFilter('status', t.value)}
            className={`inline-flex min-h-9 shrink-0 items-center gap-2 rounded-full border px-3.5 text-[0.8125rem] transition-colors ${status === t.value ? 'border-accent bg-accent-soft font-medium text-accent' : 'border-line bg-paper text-ink-2 hover:border-line-strong'}`}
          >
            {t.label}
            {t.value !== 'all' && <span className="rounded-full bg-paper/80 px-1.5 text-xs tabular-nums">{counts[t.value] ?? 0}</span>}
          </button>
        ))}
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-2.5">
        <input type="search" defaultValue={filter('search')} onKeyDown={(e) => e.key === 'Enter' && setFilter('search', (e.target as HTMLInputElement).value)} placeholder="Search and press Enter" aria-label="Search findings" className={`${selectCls} w-56`} />
        <select value={filter('severity')} onChange={(e) => setFilter('severity', e.target.value)} className={selectCls} aria-label="Severity">
          <option value="">All severities</option>
          {SEVERITIES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
        <select value={filter('code')} onChange={(e) => setFilter('code', e.target.value)} className={selectCls} aria-label="Issue type">
          <option value="">All issue types</option>
          {Object.entries(checks.data ?? {}).map(([code, c]) => <option key={code} value={code}>{c.title}</option>)}
        </select>
        <select value={filter('page_kind')} onChange={(e) => setFilter('page_kind', e.target.value)} className={selectCls} aria-label="Page type">
          <option value="">All page types</option>
          {KIND_OPTIONS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
          <option value="redirect">Redirects</option>
        </select>
        <select value={filter('assigned_to')} onChange={(e) => setFilter('assigned_to', e.target.value)} className={selectCls} aria-label="Assigned to">
          <option value="">Anyone</option>
          {(team.data ?? []).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </select>
        {filter('path') && (
          <button type="button" onClick={() => setFilter('path', '')} className="rounded-full bg-accent-soft px-3 py-1 text-xs text-accent">
            Page: {filter('path')} ✕
          </button>
        )}
        <span className="ml-auto text-xs text-ink-3">{q.data?.count ?? 0} findings</span>
      </div>

      {q.isLoading ? (
        <Spinner />
      ) : q.isError ? (
        <ErrorState body={errorMessage(q.error)} onRetry={() => q.refetch()} />
      ) : q.data!.results.length === 0 ? (
        <SeoEmpty title={latest ? 'Nothing matches these filters' : 'No audit yet'} body={latest ? 'Try another status or severity.' : perms.publish ? 'Run the audit to record findings for tracking.' : 'Ask an administrator to run the audit.'} />
      ) : (
        <ul className="space-y-4">
          {groups.map((g) => (
            <li key={g.code} className="overflow-hidden rounded-xl border border-line bg-paper">
              <div className="border-b border-line bg-mist/60 px-5 py-4">
                <div className="flex flex-wrap items-center gap-2">
                  <SeverityBadge severity={g.severity} />
                  <h2 className="font-display text-[0.9375rem] font-semibold">{g.check.title}</h2>
                  <span className="text-xs text-ink-3">{g.check.category} · {g.items.length} {g.items.length === 1 ? 'finding' : 'findings'}</span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-ink-2"><strong className="font-semibold">Why it matters:</strong> {g.check.why}</p>
                <p className="mt-1 text-xs leading-relaxed text-ink-2"><strong className="font-semibold">Recommended action:</strong> {g.check.fix}</p>
              </div>
              <ul className="divide-y divide-line">
                {g.items.map((i) => (
                  <li key={i.id} className="flex flex-col gap-3 px-5 py-3.5 lg:flex-row lg:items-center lg:justify-between">
                    <div className="min-w-0">
                      <p className="text-sm">
                        {i.page_kind === 'redirect' ? (
                          <span className="font-medium">{i.page_label}</span>
                        ) : (
                          <Link to={editPath(i.path)} className="font-medium hover:text-accent">{i.page_label}</Link>
                        )}
                        <span className="ml-2 font-mono text-xs text-ink-3">{i.path}</span>
                        {i.page_status && <span className="ml-2 inline-block align-middle"><StatusBadge status={i.page_status} /></span>}
                      </p>
                      <p className="mt-0.5 text-sm text-ink-2">{i.message}</p>
                      <p className="mt-0.5 text-xs text-ink-3">
                        First seen {formatDate(i.first_seen)}{i.last_seen ? ` · last detected ${formatDate(i.last_seen, true)}` : ''}
                        {i.status === 'ignored' && i.ignore_reason ? ` · Ignored: ${i.ignore_reason}` : ''}
                        {i.status === 'resolved' && (i.details.auto_resolved ? ' · No longer detected by a saved audit' : i.details.verified ? ' · Verified absent when resolved' : '')}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {i.details.admin_url && (
                        <Link to={i.details.admin_url} className="inline-flex h-8 items-center rounded-full border border-line px-3 text-xs font-medium hover:border-accent">Fix</Link>
                      )}
                      {i.page_kind !== 'redirect' && (
                        <Link to={editPath(i.path)} className="inline-flex h-8 items-center rounded-full border border-line px-3 text-xs font-medium hover:border-accent">Page SEO</Link>
                      )}
                      {perms.publish && i.status !== 'resolved' && (
                        <button type="button" onClick={() => navigate(`/admin/seo/tasks?new=1&issue=${i.id}`)} className="inline-flex h-8 items-center rounded-full border border-line px-3 text-xs font-medium hover:border-accent">Create task</button>
                      )}
                      <select
                        value={i.status}
                        onChange={(e) => (e.target.value === 'ignored' ? setIgnoring(i) : update.mutate({ id: i.id, body: { status: e.target.value } }))}
                        className={selectCls}
                        aria-label={`Status of ${g.check.title} on ${i.path}`}
                        title="Resolved is only accepted when the audit no longer detects the issue."
                      >
                        {STATUSES.filter((s) => s.value !== 'ignored' || perms.publish || i.status === 'ignored').map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                      </select>
                      {perms.publish ? (
                        <select value={i.assigned_to ?? ''} onChange={(e) => update.mutate({ id: i.id, body: { assigned_to: e.target.value ? Number(e.target.value) : null } })} className={selectCls} aria-label={`Assign ${i.path}`}>
                          <option value="">Unassigned</option>
                          {(team.data ?? []).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                        </select>
                      ) : (
                        i.assigned_to_email && <span className="text-xs text-ink-3">Assigned: {i.assigned_to_email}</span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
      {q.data && q.data.count > 50 && (
        <div className="mt-5 flex justify-center gap-3">
          <Button size="sm" variant="secondary" disabled={page === 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
          <Button size="sm" variant="secondary" disabled={!q.data.next} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      )}

      <Modal open={!!ignoring} onClose={() => setIgnoring(null)} title="Ignore this finding">
        <p className="text-sm text-ink-2">Ignored findings stay ignored in future audits. Record why, so the team understands the decision.</p>
        <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} className={`${inputCls} mt-4`} placeholder="e.g. Intentional: this page duplicates the PDF landing page." />
        <div className="mt-5 flex justify-end gap-2">
          <Button size="sm" variant="secondary" onClick={() => setIgnoring(null)}>Cancel</Button>
          <Button size="sm" disabled={!reason.trim()} loading={update.isPending} onClick={() => ignoring && update.mutate({ id: ignoring.id, body: { status: 'ignored', ignore_reason: reason.trim() } })}>
            Ignore finding
          </Button>
        </div>
      </Modal>
    </>
  )
}
