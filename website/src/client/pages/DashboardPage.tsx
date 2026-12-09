import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'

import { Icon } from '../../components/ui/Icon'
import { api } from '../../lib/api'
import { useClientAuth } from '../auth'
import type { ActionItem, Dashboard } from '../types'
import {
  ActivityList,
  DownloadLink,
  Empty,
  LoadError,
  MilestoneProgress,
  Muted,
  PageSkeleton,
  PageTitle,
  Section,
  SectionLink,
  StatTile,
  StatusPill,
  daysUntil,
  docDownload,
  formatDay,
  money,
  relativeTime,
} from '../ui'

const ACTION_ICON: Record<ActionItem['kind'], string> = { approval: 'check', support_reply: 'chat', project_review: 'folder', invoice: 'invoice' }

function dueText(item: ActionItem) {
  if (!item.due_date) return null
  const d = daysUntil(item.due_date)
  if (d === null) return null
  if (d < 0) return `${Math.abs(d)} day${d === -1 ? '' : 's'} overdue`
  if (d === 0) return 'Due today'
  if (d === 1) return 'Due tomorrow'
  return `Due ${formatDay(item.due_date)}`
}

function ActionRequired({ items }: { items: ActionItem[] }) {
  return (
    <Section title="Needs your attention" action={items.length > 0 ? <span className="text-xs text-ink-3">{items.length} item{items.length === 1 ? '' : 's'}</span> : undefined} flush>
      {items.length === 0 ? (
        <div className="flex items-center gap-3 px-5 py-5 text-sm text-ink-2">
          <span className="flex size-8 items-center justify-center rounded-full bg-success-soft text-success"><Icon name="check" size={15} /></span>
          You’re all caught up. Nothing needs your action right now.
        </div>
      ) : (
        <ul className="divide-y divide-line">
          {items.map((a) => (
            <li key={`${a.kind}-${a.id}`}>
              <Link to={a.link} className="flex items-center gap-3.5 px-5 py-3.5 transition-colors hover:bg-mist">
                <span className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${a.overdue ? 'bg-danger-soft text-danger' : 'bg-ice text-accent'}`}>
                  <Icon name={ACTION_ICON[a.kind]} size={16} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-ink">{a.title}</span>
                  <span className="block truncate text-xs text-ink-3">{a.detail}</span>
                </span>
                {dueText(a) && <span className={`shrink-0 text-xs font-medium ${a.overdue ? 'text-danger' : 'text-ink-2'}`}>{dueText(a)}</span>}
                <Icon name="arrowRight" size={15} className="shrink-0 text-ink-3" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Section>
  )
}

export function DashboardPage() {
  const { session, can } = useClientAuth()
  const q = useQuery({ queryKey: ['client', 'dashboard', session?.organization.id], queryFn: () => api.get<Dashboard>('/client/dashboard/') })
  if (q.isLoading) return <PageSkeleton label="Loading your workspace" />
  if (q.isError || !q.data) return <LoadError what="dashboard" onRetry={() => q.refetch()} />
  const d = q.data
  const s = d.summary
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const outstanding = Object.entries(s.outstanding_by_currency ?? {})

  return (
    <>
      <PageTitle title={`${greeting}, ${session?.user.first_name || 'there'}`} description={`${session?.organization.organization_name} · Your work with Tavqen at a glance.`} />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatTile label="Active projects" icon="folder" value={s.active_projects} hint={s.completed_projects ? `${s.completed_projects} completed` : 'Across your organization'} to="/client/projects" />
        <StatTile label="Pending approvals" icon="check" value={s.pending_approvals} tone={s.pending_approvals ? 'attention' : 'default'} hint={s.pending_approvals ? 'Waiting for a decision' : 'Nothing waiting'} to="/client/approvals" />
        <StatTile label="Open support requests" icon="chat" value={s.open_tickets} hint="Conversations with Tavqen" to="/client/support" />
        {can('view_invoices') ? (
          <StatTile
            label="Outstanding balance"
            icon="invoice"
            tone={d.unpaid_invoices?.some((i) => i.is_overdue) ? 'attention' : 'default'}
            value={outstanding.length === 0 ? 'Nothing due' : outstanding.length === 1 ? money(outstanding[0][1], outstanding[0][0]) : outstanding.map(([c, v]) => money(v, c)).join(' + ')}
            hint={s.unpaid_invoices ? `${s.unpaid_invoices} unpaid invoice${s.unpaid_invoices === 1 ? '' : 's'}` : 'All invoices settled'}
            to="/client/invoices"
          />
        ) : (
          <StatTile label="Shared documents" icon="file" value={s.documents} hint="Available to you" to={can('view_documents') ? '/client/documents' : undefined} />
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <ActionRequired items={d.action_required} />

          <Section title="Your projects" action={<SectionLink to="/client/projects">All projects</SectionLink>} flush>
            {d.projects.active.length === 0 ? (
              <div className="p-5">
                <Empty compact title="No active projects yet." body="Your Tavqen team will share project progress here when work begins." />
              </div>
            ) : (
              <ul className="divide-y divide-line">
                {d.projects.active.map((p) => (
                  <li key={p.id} className="px-5 py-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <Link to={`/client/projects/${p.id}`} className="font-display font-semibold text-ink hover:text-accent">{p.project_name}</Link>
                        <p className="mt-0.5 text-xs text-ink-3">
                          {p.start_date ? `Started ${formatDay(p.start_date)}` : 'Start date to be confirmed'}
                          {' · '}
                          {p.estimated_end_date ? `Expected ${formatDay(p.estimated_end_date)}` : 'Delivery date to be confirmed'}
                        </p>
                      </div>
                      <StatusPill status={p.project_status} label={p.status_label} />
                    </div>
                    <div className="mt-3"><MilestoneProgress done={p.milestones_completed} total={p.milestones_total} overdue={p.milestones_overdue} /></div>
                    <dl className="mt-3 grid gap-x-6 gap-y-1.5 text-xs sm:grid-cols-2">
                      <div className="flex min-w-0 gap-1.5">
                        <dt className="shrink-0 text-ink-3">Next milestone:</dt>
                        <dd className={`truncate ${p.next_milestone?.overdue ? 'font-medium text-danger' : 'text-ink-2'}`}>
                          {p.next_milestone ? `${p.next_milestone.title}${p.next_milestone.due_date ? ` · ${formatDay(p.next_milestone.due_date)}` : ''}` : '—'}
                        </dd>
                      </div>
                      <div className="flex min-w-0 gap-1.5">
                        <dt className="shrink-0 text-ink-3">Latest update:</dt>
                        <dd className="truncate text-ink-2">{p.latest_update ? `${p.latest_update.title} · ${relativeTime(p.latest_update.published_at)}` : p.access === 'overview' ? 'Shared with project members' : '—'}</dd>
                      </div>
                    </dl>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="Recent project updates">
            {d.recent_updates.length === 0 ? (
              <Muted>No project updates have been published yet.</Muted>
            ) : (
              <ul className="space-y-5">
                {d.recent_updates.map((u) => (
                  <li key={u.id}>
                    <p className="text-xs text-ink-3">
                      <Link to={`/client/projects/${u.project?.id}`} className="hover:text-accent">{u.project?.project_name}</Link> · {relativeTime(u.published_at)} · {u.author}
                    </p>
                    <p className="mt-0.5 font-medium text-ink">{u.title}</p>
                    <p className="mt-1 line-clamp-2 text-sm whitespace-pre-line text-ink-2">{u.message}</p>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>

        <div className="min-w-0 space-y-6">
          <Section title="Recent activity" action={<SectionLink to="/client/activity">View all</SectionLink>}>
            <ActivityList items={d.activity} emptyText="Activity on your projects will appear here." />
          </Section>

          <Section title="Upcoming milestones">
            {d.upcoming_milestones.length === 0 ? (
              <Muted>No dated milestones coming up.</Muted>
            ) : (
              <ul className="space-y-3.5">
                {d.upcoming_milestones.map((m) => (
                  <li key={m.id} className="flex gap-3 text-sm">
                    <span className={`mt-1.5 size-2 shrink-0 rounded-full ${m.overdue ? 'bg-danger' : m.status === 'IN_PROGRESS' ? 'bg-accent' : 'bg-line-strong'}`} aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="block font-medium text-ink">{m.title}</span>
                      <span className={`text-xs ${m.overdue ? 'font-medium text-danger' : 'text-ink-3'}`}>
                        {m.project.project_name} · {m.overdue ? 'delayed, was due' : 'due'} {formatDay(m.due_date)}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          {d.unpaid_invoices !== undefined && (
            <Section title="Unpaid invoices" action={<SectionLink to="/client/invoices">All invoices</SectionLink>}>
              {d.unpaid_invoices.length === 0 ? (
                <Muted>No unpaid invoices.</Muted>
              ) : (
                <ul className="space-y-3 text-sm">
                  {d.unpaid_invoices.map((i) => (
                    <li key={i.id}>
                      <Link to={`/client/invoices/${i.id}`} className="flex items-center justify-between gap-2 rounded-lg hover:text-accent">
                        <span>
                          <span className="font-medium">{i.invoice_number}</span>
                          <span className={`block text-xs ${i.is_overdue ? 'font-medium text-danger' : 'text-ink-3'}`}>{i.is_overdue ? `Overdue by ${i.days_overdue} day${i.days_overdue === 1 ? '' : 's'}` : i.due_date ? `Due ${formatDay(i.due_date)}` : 'No due date'}</span>
                        </span>
                        <span className="font-semibold tabular-nums">{money(i.balance_due, i.currency)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          )}

          <Section title="Support" action={<SectionLink to="/client/support">View all</SectionLink>}>
            {d.open_tickets.length === 0 ? (
              <Muted>No open support requests.</Muted>
            ) : (
              <ul className="space-y-3">
                {d.open_tickets.map((t) => (
                  <li key={t.id} className="flex items-start justify-between gap-3 text-sm">
                    <Link to={`/client/support/${t.id}`} className="min-w-0 font-medium text-ink hover:text-accent"><span className="line-clamp-2">{t.subject}</span></Link>
                    <StatusPill status={t.status} label={t.status_label} />
                  </li>
                ))}
              </ul>
            )}
            {can('submit_tickets') && (
              <Link to="/client/support?new=1" className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:underline">
                <Icon name="plus" size={14} /> New support request
              </Link>
            )}
          </Section>

          {d.recent_documents.length > 0 && (
            <Section title="Recent documents" action={can('view_documents') ? <SectionLink to="/client/documents">All documents</SectionLink> : undefined}>
              <ul className="space-y-3 text-sm">
                {d.recent_documents.map((doc) => (
                  <li key={doc.id} className="flex items-center justify-between gap-3">
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-ink">{doc.title}</span>
                      <span className="text-xs text-ink-3">{doc.category_label}{doc.version_number > 1 ? ` · v${doc.version_number}` : ''} · {formatDay(doc.uploaded_at)}</span>
                    </span>
                    <DownloadLink variant="text" href={docDownload(doc.id)} />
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
