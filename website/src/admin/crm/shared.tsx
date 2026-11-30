import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'

import { Badge, type BadgeTone } from '../../components/ui/States'
import { ApiError, api } from '../../lib/api'

export { EmptyRow, Labeled, Table, Toolbar, filterCls } from '../clients/shared'
export { formatDay, formatWhen, money } from '../../client/ui'

/* Types mirror backend/apps/crm/serializers.py. */

export interface Choice {
  value: string
  label: string
}

export interface StaffBrief {
  id: number
  name: string
  email: string
}

export interface CrmOptions {
  statuses: Choice[]
  sources: Choice[]
  manual_sources: Choice[]
  priorities: Choice[]
  service_interests: Choice[]
  activity_kinds: Choice[]
  staff: StaffBrief[]
  me: StaffBrief
}

export interface LeadRow {
  id: number
  lead_number: string
  contact_name: string
  email: string
  phone: string
  company_name: string
  subject: string
  source: string
  source_label: string
  status: string
  status_label: string
  priority: string
  priority_label: string
  assigned_to: StaffBrief | null
  inquiry_reference: string | null
  next_follow_up_at: string | null
  last_activity_at: string | null
  last_contacted_at: string | null
  created_at: string
  updated_at: string
  archived_at: string | null
  proposal_count: number
}

export interface LeadDetail extends LeadRow {
  website: string
  service_interest: string
  service_interest_label: string
  description: string
  budget_range: string
  timeline: string
  won_at: string | null
  lost_at: string | null
  outcome_reason: string
  inquiry: {
    id: number
    reference: string
    inquiry_type: string
    inquiry_type_label: string
    status: string
    status_label: string
    reference_url: string
    preferred_contact: string
    received_at: string
  } | null
  organization: { id: number; name: string; status: string; status_label: string } | null
  created_by: StaffBrief | null
  archived_by: StaffBrief | null
  allowed_transitions: { value: string; label: string; requires_reason: boolean }[]
}

export interface Activity {
  id: number
  kind: string
  kind_label: string
  summary: string
  body: string
  occurred_at: string
  created_by: StaffBrief | null
  created_at: string
}

export interface FollowUp {
  id: number
  lead: { id: number; lead_number: string; contact_name: string; company_name: string; status: string }
  due_at: string
  description: string
  assigned_to: StaffBrief | null
  status: 'PENDING' | 'COMPLETED' | 'CANCELLED'
  status_label: string
  bucket: 'overdue' | 'today' | 'upcoming' | 'completed' | 'cancelled'
  outcome: string
  completed_at: string | null
  completed_by: StaffBrief | null
  cancelled_at: string | null
  reminder_sent_at: string | null
  created_by: StaffBrief | null
  created_at: string
}

export interface StatusChange {
  id: number
  from_status: string
  from_label: string
  to_status: string
  to_label: string
  reason: string
  changed_by: StaffBrief | null
  created_at: string
}

export interface AssignmentRow {
  id: number
  from_user: StaffBrief | null
  to_user: StaffBrief | null
  assigned_by: StaffBrief | null
  note: string
  created_at: string
}

export function useCrmOptions() {
  return useQuery({ queryKey: ['admin', 'crm', 'options'], queryFn: () => api.get<CrmOptions>('/admin/crm/options/'), staleTime: 300_000 })
}

const LEAD_TONES: Record<string, BadgeTone> = {
  NEW: 'accent',
  CONTACTED: 'ocean',
  QUALIFIED: 'ocean',
  PROPOSAL_PREP: 'warning',
  PROPOSAL_SENT: 'accent',
  NEGOTIATION: 'warning',
  WON: 'success',
  LOST: 'muted',
}

export function LeadStatusBadge({ status, label }: { status: string; label: string }) {
  return (
    <Badge tone={LEAD_TONES[status] ?? 'neutral'}>
      <span className="size-1.5 rounded-full bg-current opacity-70" aria-hidden="true" />
      {label}
    </Badge>
  )
}

const PRIORITY: Record<string, { tone: BadgeTone; bars: number }> = {
  LOW: { tone: 'muted', bars: 1 },
  NORMAL: { tone: 'neutral', bars: 2 },
  HIGH: { tone: 'warning', bars: 3 },
  URGENT: { tone: 'danger', bars: 4 },
}

/** Priority shown as a label plus a 4-step meter, so it is never colour alone. */
export function PriorityBadge({ priority, label }: { priority: string; label: string }) {
  const p = PRIORITY[priority] ?? PRIORITY.NORMAL
  return (
    <Badge tone={p.tone}>
      <span className="flex items-end gap-px" aria-hidden="true">
        {[1, 2, 3, 4].map((n) => (
          <span key={n} className={`w-[3px] rounded-sm ${n <= p.bars ? 'bg-current' : 'bg-current opacity-25'}`} style={{ height: 3 + n * 2 }} />
        ))}
      </span>
      {label}
    </Badge>
  )
}

export function BucketBadge({ bucket }: { bucket: FollowUp['bucket'] }) {
  const map: Record<FollowUp['bucket'], [BadgeTone, string]> = {
    overdue: ['danger', 'Overdue'],
    today: ['warning', 'Due today'],
    upcoming: ['ocean', 'Upcoming'],
    completed: ['success', 'Completed'],
    cancelled: ['muted', 'Cancelled'],
  }
  const [tone, text] = map[bucket]
  return <Badge tone={tone}>{text}</Badge>
}

/** First server error for a field (supports DRF list/dict nesting: "line_items.0.quantity"). */
export function fieldError(err: unknown, path: string): string | undefined {
  if (!(err instanceof ApiError)) return undefined
  let node: unknown = err.fields
  for (const part of path.split('.')) {
    if (node == null) return undefined
    if (Array.isArray(node)) node = /^\d+$/.test(part) ? node[Number(part)] : undefined
    else if (typeof node === 'object') node = (node as Record<string, unknown>)[part]
    else return undefined
  }
  if (Array.isArray(node)) return node.length && typeof node[0] === 'string' ? node[0] : undefined
  return typeof node === 'string' ? node : undefined
}

export function FieldMessage({ error }: { error?: string }) {
  if (!error) return null
  return (
    <p className="mt-1 text-xs font-medium text-danger" role="alert">
      {error}
    </p>
  )
}

export function Section({ title, action, children, className = '' }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border border-line bg-paper p-5 ${className}`} aria-label={title}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-ink">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

export function Dl({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
      {items.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-xs text-ink-3">{k}</dt>
          <dd className="mt-0.5 break-words text-ink">{v || '—'}</dd>
        </div>
      ))}
    </dl>
  )
}

/** Converts an ISO datetime to the value of an <input type="datetime-local"> (browser local time). */
export function toLocalInput(iso?: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function fromLocalInput(v: string): string {
  return new Date(v).toISOString()
}
