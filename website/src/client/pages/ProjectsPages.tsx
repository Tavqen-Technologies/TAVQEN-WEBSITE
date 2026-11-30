import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'

import { Icon } from '../../components/ui/Icon'
import { api } from '../../lib/api'
import type { Paginated } from '../../lib/types'
import { useClientAuth } from '../auth'
import type { ClientProject, Milestone, ProjectDetail } from '../types'
import {
  ActivityList,
  DownloadLink,
  Empty,
  FilterChips,
  InfoRow,
  LoadError,
  Loading,
  MilestoneProgress,
  Muted,
  PageSkeleton,
  PageTitle,
  Section,
  SectionLink,
  StatusPill,
  bytes,
  docDownload,
  formatDay,
  formatWhen,
  money,
} from '../ui'

const FILTERS = [
  { value: '', label: 'All' },
  { value: 'IN_PROGRESS', label: 'In progress' },
  { value: 'REVIEW', label: 'In review' },
  { value: 'PLANNING', label: 'Planning' },
  { value: 'ON_HOLD', label: 'On hold' },
  { value: 'COMPLETED', label: 'Completed' },
]

function ProjectCard({ p }: { p: ClientProject }) {
  return (
    <li className="flex flex-col rounded-xl border border-line bg-paper p-5 transition-colors hover:border-line-strong">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Link to={`/client/projects/${p.id}`} className="font-display font-semibold text-ink hover:text-accent">{p.project_name}</Link>
          <p className="text-xs text-ink-3">{[p.project_code, p.access === 'overview' ? 'Read-only overview' : ''].filter(Boolean).join(' · ') || ' '}</p>
        </div>
        <StatusPill status={p.project_status} label={p.status_label} />
      </div>
      {p.short_description && <p className="mt-2 line-clamp-2 text-sm text-ink-2">{p.short_description}</p>}
      <div className="mt-4"><MilestoneProgress done={p.milestones_completed} total={p.milestones_total} overdue={p.milestones_overdue} /></div>
      <div className="mt-auto pt-4">
        <dl className="grid grid-cols-2 gap-3 border-t border-line pt-3 text-xs">
          <div><dt className="text-ink-3">Started</dt><dd className="mt-0.5 text-ink">{formatDay(p.start_date, 'To be confirmed')}</dd></div>
          <div><dt className="text-ink-3">Expected completion</dt><dd className="mt-0.5 text-ink">{formatDay(p.actual_end_date ?? p.estimated_end_date, 'To be confirmed')}</dd></div>
        </dl>
        {p.next_milestone && (
          <p className={`mt-3 truncate text-xs ${p.next_milestone.overdue ? 'font-medium text-danger' : 'text-ink-2'}`}>
            Next: {p.next_milestone.title}{p.next_milestone.due_date ? ` · ${p.next_milestone.overdue ? 'was due' : 'due'} ${formatDay(p.next_milestone.due_date)}` : ''}
          </p>
        )}
      </div>
    </li>
  )
}

export function ProjectsPage() {
  const { session } = useClientAuth()
  const [status, setStatus] = useState('')
  const q = useQuery({
    queryKey: ['client', 'projects', session?.organization.id, status],
    queryFn: () => api.get<Paginated<ClientProject>>('/client/projects/', { project_status: status, page_size: 100 }),
  })
  return (
    <>
      <PageTitle title="Projects" description="Work Tavqen is delivering for your organization. Progress is based on milestones your Tavqen team has completed." />
      <div className="mb-5"><FilterChips label="Filter projects" value={status} onChange={setStatus} options={FILTERS} /></div>
      {q.isLoading ? (
        <Loading label="Loading projects" />
      ) : q.isError ? (
        <LoadError what="projects" onRetry={() => q.refetch()} />
      ) : q.data!.results.length === 0 ? (
        <Empty title={status ? 'No projects with this status.' : 'No projects yet.'} body="When Tavqen starts work with you, your projects will appear here." />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {q.data!.results.map((p) => <ProjectCard key={p.id} p={p} />)}
        </ul>
      )}
    </>
  )
}

const MILESTONE_DOT: Record<string, string> = {
  COMPLETED: 'bg-success border-success text-white',
  IN_PROGRESS: 'bg-paper border-accent text-accent',
  BLOCKED: 'bg-danger border-danger text-white',
  UPCOMING: 'bg-paper border-line-strong text-ink-3',
}

function milestoneDate(m: Milestone) {
  if (m.status === 'COMPLETED') return m.completed_at ? `Completed ${formatDay(m.completed_at)}` : 'Completed'
  if (!m.due_date) return 'Date to be confirmed'
  return `${m.overdue ? 'Delayed — was due' : 'Due'} ${formatDay(m.due_date)}`
}

function Timeline({ milestones }: { milestones: Milestone[] }) {
  if (milestones.length === 0) return <Muted>Milestones will appear here once your Tavqen team plans them.</Muted>
  return (
    <ol className="relative space-y-6">
      {milestones.map((m, i) => (
        <li key={m.id} className="relative flex gap-4">
          {i < milestones.length - 1 && <span className={`absolute top-7 bottom-[-1.5rem] left-[0.6875rem] w-px ${m.status === 'COMPLETED' ? 'bg-success/40' : 'bg-line'}`} aria-hidden="true" />}
          <span className={`relative z-10 mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border-2 ${m.overdue ? 'border-danger bg-paper text-danger' : MILESTONE_DOT[m.status]}`} aria-hidden="true">
            {m.status === 'COMPLETED' ? <Icon name="check" size={12} strokeWidth={2.5} /> : m.overdue ? <Icon name="alert" size={11} strokeWidth={2.2} /> : <span className="size-1.5 rounded-full bg-current" />}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-medium text-ink">{m.title}</p>
              <StatusPill status={m.overdue ? 'OVERDUE' : m.status} label={m.overdue ? 'Delayed' : m.status_label} />
            </div>
            <p className={`mt-0.5 text-xs ${m.overdue ? 'font-medium text-danger' : 'text-ink-3'}`}>{milestoneDate(m)}</p>
            {m.description && <p className="mt-1.5 text-sm whitespace-pre-line text-ink-2">{m.description}</p>}
          </div>
        </li>
      ))}
    </ol>
  )
}

export function ProjectDetailPage() {
  const { projectId } = useParams()
  const { can } = useClientAuth()
  const q = useQuery({ queryKey: ['client', 'project', projectId], queryFn: () => api.get<ProjectDetail>(`/client/projects/${projectId}/`) })
  if (q.isLoading) return <PageSkeleton label="Loading project" />
  if (q.isError || !q.data)
    return (
      <>
        <PageTitle title="Project" crumbs={[{ to: '/client/projects', label: 'Projects' }]} />
        <LoadError what="project information" onRetry={() => q.refetch()} />
      </>
    )
  const p = q.data
  const overview = p.access === 'overview'
  const pending = p.approvals.filter((a) => a.status === 'PENDING')
  const deliverables = p.documents.filter((d) => d.category === 'DELIVERABLE' || d.category === 'DESIGN')
  const otherDocs = p.documents.filter((d) => !deliverables.includes(d))
  const decided = p.approvals.filter((a) => a.status === 'APPROVED')

  return (
    <>
      <PageTitle
        title={p.project_name}
        description={p.short_description || undefined}
        crumbs={[{ to: '/client/projects', label: 'Projects' }]}
        meta={
          <>
            <StatusPill status={p.project_status} label={p.status_label} />
            {p.project_code && <span className="text-xs text-ink-3">{p.project_code}</span>}
            {p.milestones_overdue > 0 && <span className="text-xs font-medium text-danger">{p.milestones_overdue} milestone{p.milestones_overdue === 1 ? '' : 's'} delayed</span>}
          </>
        }
        actions={can('submit_tickets') ? (
          <Link to={`/client/support?new=1&project=${p.id}`} className="inline-flex h-10 items-center gap-1.5 rounded-[var(--radius-md)] border border-line bg-paper px-4 text-sm font-medium hover:border-accent hover:text-accent">
            <Icon name="chat" size={15} /> Ask about this project
          </Link>
        ) : undefined}
      />
      {overview && (
        <p className="mb-6 rounded-xl border border-line bg-mist px-5 py-3.5 text-sm text-ink-2">
          You’re viewing a read-only overview of this project with its invoices and financial documents. Project updates, approvals and working documents are shared with the project’s members.
        </p>
      )}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          {p.description && (
            <Section title="About this project">
              <p className="text-sm leading-relaxed whitespace-pre-line text-ink-2">{p.description}</p>
            </Section>
          )}
          <Section title="Timeline"><Timeline milestones={p.milestones} /></Section>

          {overview && p.invoices !== undefined && (
            <Section title="Invoices for this project" action={<SectionLink to="/client/invoices">All invoices</SectionLink>}>
              {p.invoices.length === 0 ? (
                <Muted>No invoices have been issued for this project.</Muted>
              ) : (
                <ul className="divide-y divide-line text-sm">
                  {p.invoices.map((i) => (
                    <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                      <Link to={`/client/invoices/${i.id}`} className="hover:text-accent"><span className="font-medium">{i.invoice_number}</span><span className="block text-xs text-ink-3">Issued {formatDay(i.issue_date)} · {i.due_date ? `due ${formatDay(i.due_date)}` : 'no due date'}</span></Link>
                      <span className="flex items-center gap-3"><span className="tabular-nums">{money(i.balance_due, i.currency)} due</span><StatusPill status={i.is_overdue ? 'OVERDUE' : i.status} label={i.is_overdue ? 'Overdue' : i.status_label} /></span>
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          )}

          {!overview && (
            <Section title="Project updates">
              {p.updates.length === 0 ? (
                <Muted>No project updates have been published yet.</Muted>
              ) : (
                <ul className="divide-y divide-line">
                  {p.updates.map((u) => (
                    <li key={u.id} className="py-5 first:pt-0 last:pb-0">
                      <p className="text-xs text-ink-3">{formatWhen(u.published_at)} · {u.author}</p>
                      <p className="mt-0.5 font-semibold text-ink">{u.title}</p>
                      <p className="mt-1.5 text-sm leading-relaxed whitespace-pre-line text-ink-2">{u.message}</p>
                      {u.documents.length > 0 && (
                        <ul className="mt-3 flex flex-wrap gap-2">
                          {u.documents.map((d) => (
                            <li key={d.id}>
                              <a href={docDownload(d.id)} className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-paper px-2.5 py-1.5 text-xs hover:border-accent hover:text-accent">
                                <Icon name="file" size={13} /> {d.title} <span className="text-ink-3">({bytes(d.size_bytes)})</span>
                              </a>
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          )}

          {!overview && (deliverables.length > 0 || decided.length > 0) && (
            <Section title="Deliverables">
              {deliverables.length > 0 && (
                <ul className="divide-y divide-line text-sm">
                  {deliverables.map((doc) => (
                    <li key={doc.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0">
                      <span className="min-w-0">
                        <span className="block truncate font-medium text-ink">{doc.title}</span>
                        <span className="text-xs text-ink-3">{doc.category_label} · v{doc.version_number} · {formatDay(doc.uploaded_at)}</span>
                      </span>
                      <DownloadLink variant="text" href={docDownload(doc.id)} />
                    </li>
                  ))}
                </ul>
              )}
              {decided.length > 0 && (
                <p className="mt-4 border-t border-line pt-3 text-xs text-ink-3">
                  Signed off: {decided.map((a) => a.title).join(', ')}.{' '}
                  <Link to="/client/approvals?status=APPROVED" className="text-accent hover:underline">Approval history</Link>
                </p>
              )}
            </Section>
          )}

          <Section title="Project activity">
            <ActivityList items={p.activity} showProject={false} emptyText="Activity on this project will appear here." />
          </Section>
        </div>

        <div className="min-w-0 space-y-6">
          <Section title="Overview">
            <dl className="-my-2 divide-y divide-line">
              <InfoRow label="Status"><StatusPill status={p.project_status} label={p.status_label} /></InfoRow>
              <InfoRow label="Start date">{formatDay(p.start_date, 'To be confirmed')}</InfoRow>
              <InfoRow label="Expected delivery">{formatDay(p.estimated_end_date, 'To be confirmed')}</InfoRow>
              {p.actual_end_date && <InfoRow label="Completed">{formatDay(p.actual_end_date)}</InfoRow>}
              <InfoRow label="Your Tavqen contact">{p.client_contact?.name ?? 'Tavqen project team'}</InfoRow>
            </dl>
            <div className="mt-4 border-t border-line pt-4"><MilestoneProgress done={p.milestones_completed} total={p.milestones_total} overdue={p.milestones_overdue} /></div>
          </Section>
          {!overview && (
            <Section title="Waiting for your approval">
              {pending.length === 0 ? (
                <Muted>Nothing waiting for approval.</Muted>
              ) : (
                <ul className="space-y-2.5 text-sm">
                  {pending.map((a) => (
                    <li key={a.id}>
                      <Link to={`/client/approvals?focus=${a.id}`} className="font-medium text-accent hover:underline">{a.title}</Link>
                      {a.due_date && <span className="block text-xs text-ink-3">Respond by {formatDay(a.due_date)}</span>}
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          )}
          <Section title={overview ? 'Financial documents' : 'Documents'}>
            {otherDocs.length === 0 ? (
              <Muted>{overview ? 'No financial documents for this project yet.' : 'No other documents shared for this project yet.'}</Muted>
            ) : (
              <ul className="space-y-3 text-sm">
                {otherDocs.map((doc) => (
                  <li key={doc.id} className="flex items-center justify-between gap-2">
                    <span className="min-w-0"><span className="block truncate font-medium">{doc.title}</span><span className="text-xs text-ink-3">{doc.category_label}{doc.version_number > 1 ? ` · v${doc.version_number}` : ''} · {bytes(doc.size_bytes)}</span></span>
                    <DownloadLink variant="text" href={docDownload(doc.id)} />
                  </li>
                ))}
              </ul>
            )}
          </Section>
          {p.open_tickets.length > 0 && (
            <Section title="Open support requests">
              <ul className="space-y-2.5 text-sm">
                {p.open_tickets.map((t) => (
                  <li key={t.id} className="flex items-start justify-between gap-2">
                    <Link to={`/client/support/${t.id}`} className="min-w-0 font-medium text-accent hover:underline">{t.subject}</Link>
                    <StatusPill status={t.status} label={t.status_label} />
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </div>
      </div>
    </>
  )
}
