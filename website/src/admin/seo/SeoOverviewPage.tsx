import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'

import { Button } from '../../components/ui/Button'
import { ErrorState, Skeleton } from '../../components/ui/States'
import { useToast } from '../../components/ui/Toast'
import { api } from '../../lib/api'
import { PageHeader, errorMessage, formatDate } from '../ui'
import { AuditTrend, Meter, Metric, SourceTag } from './insights'
import { Panel, SEVERITIES, SeverityBadge, WorkflowBadge, editPath, useSeoPerms } from './shared'

interface AttentionGroup {
  code: string
  title: string
  severity: string
  category: string
  fix: string
  count: number
  pages_affected: number
  pages: { path: string; label: string; admin_url: string }[]
  link: string
}

interface Overview {
  cards: Record<string, number>
  severity: Record<string, number>
  top_issues: { code: string; count: number; title: string; severity: string; category: string }[]
  health: { score: number | null; clean_pages: number; indexable_pages: number; formula: string }
  canonical_note: string
  last_audit: { id: number; finished_at: string; counts: Record<string, number>; triggered_by: string } | null
  open_issues: number
  assigned_to_me: number
  pending_review: { path: string; workflow_status: string; updated_by: { name: string } | null; updated_at: string }[]
  redirects: number
  limitations: string[]
  resolved_issues: number
  needs_attention: AttentionGroup[]
  progress: {
    period_days: number
    pages_optimized: { done: number; total: number }
    pages_reviewed: number
    issues_resolved: number
    issues_resolved_total: number
    issues_open: number
    issues_by_status: Record<string, number>
    content_audit_completion: { done: number; total: number; percent: number | null }
    pending_reviews: number
    audit_trend: { id: number; finished_at: string; critical: number; warning: number; improvement: number; info: number }[]
    definitions: Record<string, string>
  }
  my_work: {
    tasks_open: number
    tasks_overdue: number
    tasks_in_review: number
    issues_assigned: number
    pages_assigned: number
    next_tasks: { id: number; title: string; status_label: string; due_date: string | null; overdue: boolean; path: string }[]
  }
  image_seo: { done: number; total: number; percent: number | null }
  technical_notes: { level: string; message: string }[]
  data_sources: {
    saved_audit: { last: string | null }
    search_console: { connected: boolean; last_import: string | null; latest_period_end: string | null }
    unavailable: string[]
  }
}

const CARDS: { key: string; label: string; to?: string; help: string; bad?: boolean }[] = [
  { key: 'published_pages', label: 'Published pages', to: '/admin/seo/pages', help: 'Public URLs the site serves.' },
  { key: 'with_seo_metadata', label: 'With dedicated SEO metadata', to: '/admin/seo/pages', help: 'A published SEO record or a content SEO title.' },
  { key: 'missing_seo_title', label: 'Without a dedicated SEO title', to: '/admin/seo/audit?code=missing_seo_title', help: 'Using the plain page name.', bad: true },
  { key: 'missing_description', label: 'Missing own description', to: '/admin/seo/audit?code=duplicate_description', help: 'None at all, or only the site default.', bad: true },
  { key: 'custom_canonical', label: 'Custom canonical URLs', to: '/admin/seo/pages', help: 'All other pages get a self canonical automatically.' },
  { key: 'noindex', label: 'Excluded from search (noindex)', to: '/admin/seo/sitemap', help: 'Includes drafts and private pages.' },
  { key: 'missing_alt', label: 'Pages with images missing alt text', to: '/admin/seo/audit?code=missing_alt', help: 'Decorative images are excluded.', bad: true },
  { key: 'duplicate_titles', label: 'Pages with duplicate titles', to: '/admin/seo/audit?code=duplicate_title', help: 'Same title as another page.', bad: true },
  { key: 'duplicate_descriptions', label: 'Pages with duplicate descriptions', to: '/admin/seo/audit?code=duplicate_description', help: 'Same description as another page.', bad: true },
  { key: 'needs_attention', label: 'Pages needing attention', to: '/admin/seo/audit?severity=critical', help: 'Any critical or warning finding.', bad: true },
]

function OverviewSkeleton() {
  return (
    <div role="status" aria-label="Checking the site">
      <Skeleton className="mb-3 h-8 w-56" />
      <Skeleton className="mb-8 h-4 w-[28rem] max-w-full" />
      <div className="grid gap-5 lg:grid-cols-3 [&>*]:min-w-0">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-64" />)}</div>
      <div className="mt-5 grid gap-5 lg:grid-cols-3 [&>*]:min-w-0"><Skeleton className="h-80 lg:col-span-2" /><Skeleton className="h-80" /></div>
    </div>
  )
}

export function SeoOverviewPage() {
  const perms = useSeoPerms()
  const qc = useQueryClient()
  const toast = useToast()
  const q = useQuery({ queryKey: ['admin', 'seo', 'overview'], queryFn: () => api.get<Overview>('/admin/seo/overview/') })
  const run = useMutation({
    mutationFn: () => api.post<{ findings: number }>('/admin/seo/audit/runs/'),
    onSuccess: (d) => {
      toast.success('Audit saved', `${d.findings} findings recorded. Fixed issues were resolved automatically.`)
      qc.invalidateQueries({ queryKey: ['admin', 'seo'] })
    },
    onError: (e) => toast.error('Audit failed', errorMessage(e)),
  })

  if (q.isLoading) return <OverviewSkeleton />
  if (q.isError || !q.data) return <ErrorState body={errorMessage(q.error)} onRetry={() => q.refetch()} />
  const d = q.data
  const p = d.progress
  const w = d.my_work
  const gsc = d.data_sources.search_console

  return (
    <>
      <PageHeader
        title="SEO overview"
        description="The SEO condition of the site and the team’s work. Live figures are calculated from published content; nothing is estimated or sampled."
        actions={
          <>
            <Link to="/admin/seo/reports" className="inline-flex h-9 items-center rounded-full border border-line bg-paper px-3.5 text-[0.8125rem] font-medium hover:border-ink/30">Reports</Link>
            <Link to="/admin/seo/audit" className="inline-flex h-9 items-center rounded-full border border-line bg-paper px-3.5 text-[0.8125rem] font-medium hover:border-ink/30">Content audit</Link>
            {perms.publish && <Button size="sm" onClick={() => run.mutate()} loading={run.isPending}>Run & save audit</Button>}
          </>
        }
      />
      <p className="-mt-4 mb-6 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-ink-3">
        <span>Last saved audit: <strong className="font-medium text-ink-2">{d.last_audit ? formatDate(d.last_audit.finished_at, true) : 'never'}</strong></span>
        <span aria-hidden="true">·</span>
        <span>Search Console data: <strong className="font-medium text-ink-2">{gsc.last_import ? `imported ${formatDate(gsc.last_import, true)}, up to ${formatDate(gsc.latest_period_end)}` : 'none imported'}</strong></span>
      </p>

      <div className="grid gap-5 lg:grid-cols-3 [&>*]:min-w-0">
        <Panel title="Site hygiene" description="Share of indexable pages free of critical and warning findings. Not a Google ranking score." actions={<SourceTag source="engine" />}>
          <p className="font-display text-5xl font-bold text-ink tabular-nums">
            {d.health.score ?? '—'}{d.health.score !== null && <span className="text-2xl text-ink-3">/100</span>}
          </p>
          <p className="mt-2 text-sm text-ink-2">{d.health.clean_pages} of {d.health.indexable_pages} indexable pages have no critical or warning finding.</p>
          <details className="mt-3 rounded-lg bg-mist px-3 py-2 text-xs leading-relaxed text-ink-2">
            <summary className="cursor-pointer font-semibold">How it’s calculated</summary>
            <p className="mt-1">{d.health.formula}</p>
          </details>
        </Panel>

        <Panel title="Findings now" description="Live check of published pages. Select a severity to open the findings." actions={<SourceTag source="engine" />}>
          <ul className="space-y-2">
            {SEVERITIES.map((s) => (
              <li key={s.value}>
                <Link to={`/admin/seo/audit?severity=${s.value}`} className="flex items-center justify-between gap-3 rounded-lg border border-line px-3.5 py-2 hover:border-accent">
                  <span className="flex min-w-0 items-center gap-2.5"><SeverityBadge severity={s.value} /><span className="truncate text-xs text-ink-3">{s.help}</span></span>
                  <span className="font-display text-lg font-semibold tabular-nums">{d.severity[s.value] ?? 0}</span>
                </Link>
              </li>
            ))}
            <li>
              <Link to="/admin/seo/audit?status=resolved" className="flex items-center justify-between gap-3 rounded-lg border border-dashed border-line px-3.5 py-2 text-sm hover:border-accent">
                <span className="text-ink-2">Resolved tracked issues</span>
                <span className="font-display text-lg font-semibold tabular-nums text-success">{d.resolved_issues}</span>
              </Link>
            </li>
          </ul>
        </Panel>

        <Panel title="My work" actions={<Link to="/admin/seo/tasks?mine=1" className="text-xs font-medium text-accent hover:underline">My tasks →</Link>}>
          <div className="grid grid-cols-2 gap-2.5">
            <Metric label="Open tasks" value={w.tasks_open} hint={w.tasks_overdue ? `${w.tasks_overdue} overdue` : 'None overdue'} tone={w.tasks_overdue ? 'bad' : 'default'} to="/admin/seo/tasks?mine=1" />
            <Metric label="Issues assigned" value={w.issues_assigned} to={`/admin/seo/audit?assigned_to=${perms.userId ?? ''}`} />
            <Metric label="Pages assigned" value={w.pages_assigned} to="/admin/seo/pages" />
            <Metric label="Tasks in review" value={w.tasks_in_review} hint="Whole team" to="/admin/seo/tasks?status=in_review" />
          </div>
          {w.next_tasks.length > 0 && (
            <ul className="mt-4 space-y-2 border-t border-line pt-3 text-sm">
              {w.next_tasks.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-3">
                  <Link to={`/admin/seo/tasks?task=${t.id}`} className="min-w-0 truncate font-medium hover:text-accent">{t.title}</Link>
                  <span className={`shrink-0 text-xs ${t.overdue ? 'font-medium text-danger' : 'text-ink-3'}`}>{t.due_date ? `${t.overdue ? 'Overdue · ' : 'Due '}${formatDate(t.due_date)}` : t.status_label}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3 [&>*]:min-w-0">
        <Panel
          title="Needs attention"
          description="Live findings grouped by type, most serious first. Informational notes are in the content audit."
          className="lg:col-span-2"
          actions={<SourceTag source="engine" />}
        >
          {d.needs_attention.length === 0 ? (
            <p className="text-sm text-ink-2">No critical, warning or improvement findings right now.</p>
          ) : (
            <ul className="divide-y divide-line">
              {d.needs_attention.map((g) => (
                <li key={g.code} className="py-3.5 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <SeverityBadge severity={g.severity} />
                        <Link to={g.link} className="font-medium hover:text-accent">{g.title}</Link>
                        <span className="text-xs text-ink-3">{g.pages_affected} {g.pages_affected === 1 ? 'page' : 'pages'}</span>
                      </div>
                      <p className="mt-1 text-xs text-ink-2">{g.fix}</p>
                      <p className="mt-1.5 flex flex-wrap gap-1.5">
                        {g.pages.map((pg) => (
                          <Link key={pg.path} to={pg.admin_url || editPath(pg.path)} className="rounded-full border border-line px-2 py-0.5 font-mono text-[0.6875rem] text-ink-2 hover:border-accent hover:text-accent">{pg.path}</Link>
                        ))}
                        {g.pages_affected > g.pages.length && <span className="text-[0.6875rem] text-ink-3">+{g.pages_affected - g.pages.length} more</span>}
                      </p>
                    </div>
                    <Link to={g.link} className="shrink-0 text-xs font-medium text-accent hover:underline">Open →</Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Progress" description={`Team work from saved records. Counts “in period” cover the last ${p.period_days} days.`} actions={<SourceTag source="saved" />}>
          <div className="space-y-4">
            <Meter label="Pages optimized" done={p.pages_optimized.done} total={p.pages_optimized.total} />
            <Meter label="Content audit worked through" done={p.content_audit_completion.done} total={p.content_audit_completion.total} />
            <Meter label="Image SEO" done={d.image_seo.done} total={d.image_seo.total} />
          </div>
          <dl className="mt-5 grid grid-cols-2 gap-2.5">
            <Metric label="Issues resolved" value={p.issues_resolved} hint={`in period · ${p.issues_resolved_total} in total`} tone={p.issues_resolved ? 'good' : 'default'} to="/admin/seo/audit?status=resolved" />
            <Metric label="Issues remaining" value={p.issues_open} to="/admin/seo/audit" />
            <Metric label="Pages reviewed" value={p.pages_reviewed} hint="in period" />
            <Metric label="Pending reviews" value={p.pending_reviews} to="/admin/seo/pages?workflow=needs_review" tone={p.pending_reviews ? 'bad' : 'default'} />
          </dl>
          <details className="mt-4 text-xs text-ink-2">
            <summary className="cursor-pointer font-semibold">How these are counted</summary>
            <dl className="mt-2 space-y-1.5">
              {Object.entries(p.definitions).map(([k, v]) => (
                <div key={k}><dt className="inline font-medium text-ink">{k.replace(/_/g, ' ')}: </dt><dd className="inline">{v}</dd></div>
              ))}
            </dl>
          </details>
        </Panel>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3 [&>*]:min-w-0">
        <Panel title="Findings over time" description="Totals from each saved audit (most recent on the right)." className="lg:col-span-2" actions={<SourceTag source="saved" />}>
          <AuditTrend runs={p.audit_trend} />
        </Panel>
        <Panel title="Data sources">
          <ul className="space-y-3 text-sm">
            <li className="flex items-start justify-between gap-3"><span className="text-ink-2">Live checks of CMS content</span><SourceTag source="engine" /></li>
            <li className="flex items-start justify-between gap-3"><span className="text-ink-2">Saved audits, issues, reviews</span><SourceTag source="saved" /></li>
            <li className="flex items-start justify-between gap-3">
              <span className="text-ink-2">Clicks, impressions, positions<span className="block text-xs text-ink-3">{gsc.last_import ? `Last import ${formatDate(gsc.last_import)}` : 'Nothing imported yet'} · direct connection not set up</span></span>
              <SourceTag source="gsc" />
            </li>
          </ul>
          <p className="mt-4 text-xs font-semibold tracking-wide text-ink-2 uppercase">Not available here</p>
          <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-ink-2">
            {d.data_sources.unavailable.map((u) => <li key={u}>{u}</li>)}
          </ul>
          {d.technical_notes.length > 0 && (
            <div className="mt-4 rounded-lg border border-warning/30 bg-warning-soft px-3 py-2.5 text-xs text-ink">
              <p className="font-semibold">robots.txt</p>
              <ul className="mt-1 space-y-1">{d.technical_notes.map((n) => <li key={n.message}>{n.message}</li>)}</ul>
              <Link to="/admin/seo/sitemap" className="mt-1 inline-block font-medium text-accent hover:underline">Review sitemap & robots →</Link>
            </div>
          )}
        </Panel>
      </div>

      <h2 className="mt-8 mb-3 font-display text-base font-semibold">Page metadata at a glance</h2>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {CARDS.map((c) => {
          const value = d.cards[c.key] ?? 0
          return (
            <li key={c.key}>
              <Link to={c.to ?? '/admin/seo'} className="block h-full rounded-xl border border-line bg-paper p-4 transition-colors hover:border-accent">
                <p className="text-xs text-ink-2">{c.label}</p>
                <p className={`mt-1.5 font-display text-2xl font-semibold tabular-nums ${c.bad && value > 0 ? 'text-warning' : 'text-ink'}`}>{value}</p>
                <p className="mt-1 text-[0.6875rem] leading-snug text-ink-3">{c.help}</p>
              </Link>
            </li>
          )
        })}
      </ul>
      <p className="mt-3 text-xs text-ink-3">{d.canonical_note} Active redirects: <Link to="/admin/seo/redirects" className="text-accent hover:underline">{d.redirects}</Link>.</p>

      {d.pending_review.length > 0 && (
        <Panel title="Waiting for review" className="mt-6">
          <ul className="divide-y divide-line">
            {d.pending_review.map((pr) => (
              <li key={pr.path} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <span className="min-w-0">
                  <Link to={editPath(pr.path)} className="font-medium hover:text-accent">{pr.path}</Link>
                  <span className="ml-2 text-xs text-ink-3">{pr.updated_by ? `by ${pr.updated_by.name}` : ''} · {formatDate(pr.updated_at, true)}</span>
                </span>
                <WorkflowBadge status={pr.workflow_status} />
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  )
}
