import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'

import { Button } from '../../components/ui/Button'
import { ConfirmDialog, Modal } from '../../components/ui/Modal'
import { Badge, ErrorState, Spinner, type BadgeTone } from '../../components/ui/States'
import { useToast } from '../../components/ui/Toast'
import { api } from '../../lib/api'
import type { Paginated } from '../../lib/types'
import { inputCls } from '../fields'
import { PageHeader, errorMessage, formatDate } from '../ui'
import { useTeam } from './SeoPagesPage'
import { Panel, SeoEmpty, SeverityBadge, editPath, selectCls, useSeoPerms } from './shared'

type TaskStatus = 'to_do' | 'in_progress' | 'in_review' | 'completed'

interface Task {
  id: number
  title: string
  description: string
  path: string
  issue: number | null
  issue_detail: { id: number; title: string; path: string; severity: string; status: string; status_label: string } | null
  status: TaskStatus
  status_label: string
  priority: 'low' | 'normal' | 'high'
  priority_label: string
  assigned_to: number | null
  assigned_to_detail: { id: number; name: string; email: string } | null
  due_date: string | null
  overdue: boolean
  created_by: { name: string } | null
  created_at: string
  submitted_at: string | null
  completed_at: string | null
  completed_by: { name: string } | null
  comment_count: number
}
interface TaskDetail extends Task {
  comments: { id: number; author: { name: string } | null; body: string; created_at: string }[]
  can_review: boolean
}
interface IssueBrief { id: number; path: string; message: string; check: { title: string } }

const STATUS: { value: TaskStatus; label: string; tone: BadgeTone }[] = [
  { value: 'to_do', label: 'To do', tone: 'muted' },
  { value: 'in_progress', label: 'In progress', tone: 'accent' },
  { value: 'in_review', label: 'In review', tone: 'warning' },
  { value: 'completed', label: 'Completed', tone: 'success' },
]
const COLS: Record<number, string> = { 2: 'md:grid-cols-2', 3: 'md:grid-cols-2 xl:grid-cols-3', 4: 'md:grid-cols-2 xl:grid-cols-4' }
const statusTone = (s: string) => STATUS.find((x) => x.value === s)?.tone ?? 'neutral'

function TaskForm({ task, onClose }: { task: Task | null; onClose: () => void }) {
  const [params] = useSearchParams()
  const issueId = task?.issue ?? (Number(params.get('issue')) || null)
  const issue = useQuery({ queryKey: ['admin', 'seo', 'issue', issueId], queryFn: () => api.get<IssueBrief>(`/admin/seo/issues/${issueId}/`), enabled: !!issueId && !task })
  if (issueId && !task && issue.isLoading) return <Modal open onClose={onClose} title="New SEO task"><Spinner /></Modal>
  // Prefill once from the linked finding (the form keeps its own state afterwards).
  const fromIssue = !task && issue.data ? { title: `${issue.data.check.title}: ${issue.data.path}`, description: issue.data.message, path: issue.data.path } : null
  return <TaskFormBody task={task} issueId={task ? null : issueId} issue={issue.data ?? null} initial={fromIssue} defaultPath={params.get('path') ?? ''} onClose={onClose} />
}

function TaskFormBody({ task, issueId, issue, initial, defaultPath, onClose }: { task: Task | null; issueId: number | null; issue: IssueBrief | null; initial: { title: string; description: string; path: string } | null; defaultPath: string; onClose: () => void }) {
  const qc = useQueryClient()
  const toast = useToast()
  const team = useTeam()
  const [v, setV] = useState({
    title: task?.title ?? initial?.title ?? '', description: task?.description ?? initial?.description ?? '', path: task?.path ?? (initial?.path || defaultPath), priority: task?.priority ?? 'normal',
    assigned_to: task?.assigned_to ? String(task.assigned_to) : '', due_date: task?.due_date ?? '',
  })
  const save = useMutation({
    mutationFn: () => {
      const body = { ...v, assigned_to: v.assigned_to ? Number(v.assigned_to) : null, due_date: v.due_date || null, ...(task ? {} : { issue: issueId }) }
      return task ? api.patch(`/admin/seo/tasks/${task.id}/`, body) : api.post('/admin/seo/tasks/', body)
    },
    onSuccess: () => {
      toast.success(task ? 'Task updated' : 'Task created')
      qc.invalidateQueries({ queryKey: ['admin', 'seo'] })
      onClose()
    },
    onError: (e) => toast.error('Not saved', errorMessage(e)),
  })
  return (
    <Modal open onClose={onClose} title={task ? 'Edit task' : 'New SEO task'} description="Tasks track the team’s work. Completing a task does not mark an audit finding as fixed — the audit decides that." size="lg">
      {issueId && issue && (
        <p className="mb-4 rounded-lg bg-mist px-3.5 py-2.5 text-xs text-ink-2">Linked to the finding “{issue.check.title}” on <span className="font-mono">{issue.path}</span>.</p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="t-title" className="mb-1.5 block text-[0.8125rem] font-medium">Task</label>
          <input id="t-title" value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} maxLength={200} className={inputCls} />
        </div>
        <div>
          <label htmlFor="t-assignee" className="mb-1.5 block text-[0.8125rem] font-medium">Assign to</label>
          <select id="t-assignee" value={v.assigned_to} onChange={(e) => setV({ ...v, assigned_to: e.target.value })} className={inputCls}>
            <option value="">Unassigned</option>
            {(team.data ?? []).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="t-due" className="mb-1.5 block text-[0.8125rem] font-medium">Due date (optional)</label>
          <input id="t-due" type="date" value={v.due_date} onChange={(e) => setV({ ...v, due_date: e.target.value })} className={inputCls} />
        </div>
        <div>
          <label htmlFor="t-path" className="mb-1.5 block text-[0.8125rem] font-medium">Page (optional)</label>
          <input id="t-path" value={v.path} onChange={(e) => setV({ ...v, path: e.target.value })} placeholder="/about" className={inputCls} />
        </div>
        <div>
          <label htmlFor="t-priority" className="mb-1.5 block text-[0.8125rem] font-medium">Priority</label>
          <select id="t-priority" value={v.priority} onChange={(e) => setV({ ...v, priority: e.target.value as Task['priority'] })} className={inputCls}>
            <option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option>
          </select>
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="t-desc" className="mb-1.5 block text-[0.8125rem] font-medium">Details</label>
          <textarea id="t-desc" rows={4} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} className={inputCls} />
        </div>
      </div>
      {save.isError && <p role="alert" className="mt-3 text-sm text-danger">{errorMessage(save.error)}</p>}
      <div className="mt-6 flex justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={onClose}>Cancel</Button>
        <Button size="sm" loading={save.isPending} disabled={!v.title.trim()} onClick={() => save.mutate()}>{task ? 'Save' : 'Create task'}</Button>
      </div>
    </Modal>
  )
}

function TaskPanel({ id, onClose, onEdit }: { id: number; onClose: () => void; onEdit: (t: Task) => void }) {
  const perms = useSeoPerms()
  const qc = useQueryClient()
  const toast = useToast()
  const [comment, setComment] = useState('')
  const [note, setNote] = useState('')
  const [deleting, setDeleting] = useState(false)
  const q = useQuery({ queryKey: ['admin', 'seo', 'task', id], queryFn: () => api.get<TaskDetail>(`/admin/seo/tasks/${id}/`) })
  const refresh = () => { qc.invalidateQueries({ queryKey: ['admin', 'seo'] }) }
  const move = useMutation({
    mutationFn: (status: TaskStatus) => api.post(`/admin/seo/tasks/${id}/transition/`, { status, note }),
    onSuccess: () => { setNote(''); toast.success('Task updated'); refresh() },
    onError: (e) => toast.error('Not changed', errorMessage(e)),
  })
  const addComment = useMutation({
    mutationFn: () => api.post(`/admin/seo/tasks/${id}/comments/`, { body: comment }),
    onSuccess: () => { setComment(''); refresh() },
    onError: (e) => toast.error('Comment not added', errorMessage(e)),
  })
  const remove = useMutation({
    mutationFn: () => api.delete(`/admin/seo/tasks/${id}/`),
    onSuccess: () => { toast.success('Task deleted'); refresh(); onClose() },
    onError: (e) => toast.error('Not deleted', errorMessage(e)),
  })
  const t = q.data
  const mine = t?.assigned_to === perms.userId
  const moves: { to: TaskStatus; label: string }[] = !t ? [] : [
    ...(t.status === 'to_do' && (mine || t.can_review) ? [{ to: 'in_progress' as const, label: 'Start work' }] : []),
    ...(t.status === 'in_progress' && (mine || t.can_review) ? [{ to: 'in_review' as const, label: 'Send for review' }] : []),
    ...(t.status === 'in_review' && t.can_review ? [{ to: 'completed' as const, label: 'Approve & complete' }, { to: 'in_progress' as const, label: 'Request changes' }] : []),
    ...(t.status === 'in_review' && mine && !t.can_review ? [{ to: 'in_progress' as const, label: 'Withdraw from review' }] : []),
    ...(t.status === 'completed' && t.can_review ? [{ to: 'in_progress' as const, label: 'Reopen' }] : []),
  ]
  return (
    <Modal open onClose={onClose} title={t?.title ?? 'Task'} size="lg">
      {q.isLoading || !t ? (
        <Spinner />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-ink-2">
            <Badge tone={statusTone(t.status)}>{t.status_label}</Badge>
            <span>{t.priority_label} priority</span>
            <span>· {t.assigned_to_detail ? `Assigned to ${t.assigned_to_detail.name}` : 'Unassigned'}</span>
            {t.due_date && <span className={t.overdue ? 'font-medium text-danger' : ''}>· {t.overdue ? 'Overdue, was due' : 'Due'} {formatDate(t.due_date)}</span>}
            {t.created_by && <span>· created by {t.created_by.name} {formatDate(t.created_at)}</span>}
          </div>
          {t.description && <p className="text-sm whitespace-pre-line text-ink">{t.description}</p>}
          <div className="flex flex-wrap gap-2 text-sm">
            {t.path && <Link to={editPath(t.path)} className="rounded-full border border-line px-3 py-1 font-mono text-xs hover:border-accent">Page SEO: {t.path}</Link>}
          </div>
          {t.issue_detail && (
            <div className="rounded-lg border border-line px-3.5 py-3 text-sm">
              <p className="text-xs font-semibold tracking-wide text-ink-2 uppercase">Linked audit finding</p>
              <p className="mt-1 flex flex-wrap items-center gap-2"><SeverityBadge severity={t.issue_detail.severity} /> {t.issue_detail.title} <span className="font-mono text-xs text-ink-3">{t.issue_detail.path}</span></p>
              <p className="mt-1 text-xs text-ink-2">Audit status: <strong className={t.issue_detail.status === 'resolved' ? 'text-success' : ''}>{t.issue_detail.status_label}</strong>. This changes only when the audit no longer detects the problem.</p>
            </div>
          )}
          {t.completed_at && <p className="text-xs text-success">Completed {formatDate(t.completed_at, true)}{t.completed_by ? ` · reviewed by ${t.completed_by.name}` : ''}</p>}
          {moves.length > 0 && (
            <div className="rounded-lg bg-mist p-3.5">
              <label htmlFor="t-note" className="mb-1.5 block text-xs font-medium text-ink-2">Note with the status change (optional)</label>
              <textarea id="t-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} placeholder="What was done, or what should change" />
              <div className="mt-2.5 flex flex-wrap gap-2">
                {moves.map((m, i) => <Button key={m.to + m.label} size="sm" variant={i === 0 ? 'primary' : 'secondary'} loading={move.isPending && move.variables === m.to} onClick={() => move.mutate(m.to)}>{m.label}</Button>)}
              </div>
            </div>
          )}
          <div>
            <p className="text-xs font-semibold tracking-wide text-ink-2 uppercase">Comments</p>
            {t.comments.length === 0 ? <p className="mt-2 text-sm text-ink-3">No comments yet.</p> : (
              <ol className="mt-2 space-y-2.5">
                {t.comments.map((c) => (
                  <li key={c.id} className="rounded-lg border border-line px-3.5 py-2.5 text-sm">
                    <p className="text-xs text-ink-3"><span className="font-medium text-ink">{c.author?.name ?? 'Former staff'}</span> · {formatDate(c.created_at, true)}</p>
                    <p className="mt-1 whitespace-pre-line">{c.body}</p>
                  </li>
                ))}
              </ol>
            )}
            {perms.edit && (
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <textarea rows={2} value={comment} onChange={(e) => setComment(e.target.value)} aria-label="Add a comment" placeholder="Internal comment for the team" className={inputCls} />
                <Button size="sm" variant="secondary" className="shrink-0" disabled={!comment.trim()} loading={addComment.isPending} onClick={() => addComment.mutate()}>Comment</Button>
              </div>
            )}
          </div>
          {t.can_review && (
            <div className="flex justify-between border-t border-line pt-4">
              <button type="button" className="text-xs text-danger hover:underline" onClick={() => setDeleting(true)}>Delete task</button>
              <Button size="sm" variant="secondary" onClick={() => onEdit(t)}>Edit details</Button>
            </div>
          )}
          <ConfirmDialog open={deleting} title="Delete this task?" body="Its comments are deleted too. The deletion is recorded in the activity log." confirmLabel="Delete" loading={remove.isPending} onConfirm={() => remove.mutate()} onClose={() => setDeleting(false)} />
        </div>
      )}
    </Modal>
  )
}

export function SeoTasksPage() {
  const perms = useSeoPerms()
  const team = useTeam()
  const [params, setParams] = useSearchParams()
  const [editing, setEditing] = useState<Task | null | 'new'>(params.get('new') === '1' && perms.publish ? 'new' : null)
  const openId = Number(params.get('task')) || null
  const status = params.get('status') ?? 'open'
  const mine = params.get('mine') === '1'
  const assignee = params.get('assigned_to') ?? ''
  const set = (k: string, v: string) => {
    const next = new URLSearchParams(params)
    if (v) next.set(k, v)
    else next.delete(k)
    next.delete('new')
    setParams(next, { replace: true })
  }
  const query = { page_size: 200, status: status === 'open' || status === 'all' ? '' : status, open: status === 'open' ? 1 : undefined, mine: mine ? 1 : undefined, assigned_to: assignee, ordering: 'due_date' }
  const q = useQuery({ queryKey: ['admin', 'seo', 'tasks', query], queryFn: () => api.get<Paginated<Task>>('/admin/seo/tasks/', query) })
  const columns = STATUS.filter((s) => status === 'all' || status === 'open' ? (status === 'all' || s.value !== 'completed') : s.value === status)
  const tasks = q.data?.results ?? []

  return (
    <>
      <PageHeader
        title="SEO tasks"
        description="Assign SEO work, track it and review it. Tasks are separate from audit findings: a finished task means the work was reviewed, while the audit still decides whether a problem is gone."
        actions={perms.publish ? <Button size="sm" onClick={() => setEditing('new')}>New task</Button> : undefined}
      />
      <div className="mb-5 flex flex-wrap items-center gap-2.5">
        <select value={status} onChange={(e) => set('status', e.target.value)} className={selectCls} aria-label="Status">
          <option value="open">Open tasks</option>
          {STATUS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          <option value="all">All tasks</option>
        </select>
        <select value={mine ? 'me' : assignee} onChange={(e) => { const v = e.target.value; const next = new URLSearchParams(params); next.delete('mine'); next.delete('assigned_to'); if (v === 'me') next.set('mine', '1'); else if (v) next.set('assigned_to', v); setParams(next, { replace: true }) }} className={selectCls} aria-label="Assignee">
          <option value="">Everyone</option>
          <option value="me">Assigned to me</option>
          {(team.data ?? []).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </select>
        <span className="ml-auto text-xs text-ink-3">{q.data?.count ?? 0} tasks</span>
      </div>
      {q.isLoading ? (
        <Spinner />
      ) : q.isError ? (
        <ErrorState body={errorMessage(q.error)} onRetry={() => q.refetch()} />
      ) : tasks.length === 0 ? (
        <SeoEmpty title="No tasks here" body={perms.publish ? 'Create a task, or use “Create task” on a finding in the content audit.' : 'Tasks assigned to the team will appear here.'} />
      ) : (
        <div className={`grid gap-4 ${COLS[columns.length] ?? ''}`}>
          {columns.map((col) => {
            const items = tasks.filter((t) => t.status === col.value)
            return (
              <Panel key={col.value} title={`${col.label} · ${items.length}`} className="min-w-0">
                {items.length === 0 ? <p className="text-sm text-ink-3">Nothing here.</p> : (
                  <ul className="space-y-2.5">
                    {items.map((t) => (
                      <li key={t.id}>
                        <button type="button" onClick={() => set('task', String(t.id))} className="block w-full rounded-lg border border-line px-3.5 py-3 text-left transition-colors hover:border-accent">
                          <span className="flex items-start justify-between gap-2">
                            <span className="text-sm font-medium text-ink">{t.title}</span>
                            {t.priority === 'high' && <Badge tone="danger">High</Badge>}
                          </span>
                          <span className="mt-1 block text-xs text-ink-3">
                            {t.assigned_to_detail?.name ?? 'Unassigned'}
                            {t.due_date && <span className={t.overdue ? ' font-medium text-danger' : ''}> · {t.overdue ? 'overdue ' : 'due '}{formatDate(t.due_date)}</span>}
                            {t.comment_count > 0 && ` · ${t.comment_count} comment${t.comment_count === 1 ? '' : 's'}`}
                          </span>
                          {(t.path || t.issue_detail) && (
                            <span className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[0.6875rem]">
                              {t.path && <span className="rounded-full bg-mist px-2 py-0.5 font-mono text-ink-2">{t.path}</span>}
                              {t.issue_detail && <span className={`rounded-full px-2 py-0.5 ${t.issue_detail.status === 'resolved' ? 'bg-success-soft text-success' : 'bg-mist text-ink-2'}`}>Finding: {t.issue_detail.status_label}</span>}
                            </span>
                          )}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
            )
          })}
        </div>
      )}
      {editing && <TaskForm task={editing === 'new' ? null : editing} onClose={() => { setEditing(null); set('new', '') }} />}
      {openId && !editing && <TaskPanel id={openId} onClose={() => set('task', '')} onEdit={(t) => setEditing(t)} />}
    </>
  )
}
