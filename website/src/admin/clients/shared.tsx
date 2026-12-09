import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'

import { api } from '../../lib/api'

export { StatusPill, bytes, formatDay, formatWhen, money } from '../../client/ui'

export interface Choice {
  value: string
  label: string
}

export interface ClientOptions {
  roles: Choice[]
  capabilities: { key: string; label: string }[]
  role_defaults: Record<string, string[]>
  organization_types: Choice[]
  project_statuses: Choice[]
  milestone_statuses: Choice[]
  document_categories: Choice[]
  document_visibility: Choice[]
  ticket_statuses: Choice[]
  ticket_priorities: Choice[]
  ticket_categories: Choice[]
  approval_types: Choice[]
  invoice_statuses: Choice[]
  payment_methods: Choice[]
  staff: { id: number; name: string; email: string }[]
  /** Active staff who can be assigned to client projects. */
  project_staff?: { id: number; name: string; email: string; role_label: string }[]
  allowed_file_types: string[]
  max_document_mb: number
}

export function useClientOptions() {
  return useQuery({ queryKey: ['admin', 'clients', 'options'], queryFn: () => api.get<ClientOptions>('/admin/clients/options/'), staleTime: 300_000 })
}

export interface StaffBrief {
  id: number
  email: string
  name: string
}

export interface Organization {
  id: number
  organization_name: string
  organization_slug: string
  organization_type: string
  primary_contact_name: string
  primary_contact_email: string
  contact_phone: string
  website: string
  billing_address: string
  country: string
  organization_status: 'PENDING' | 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED'
  status_label: string
  allow_owner_invitations: boolean
  internal_notes: string
  member_count: number
  project_count: number
  created_by: StaffBrief | null
  approved_by: StaffBrief | null
  approved_at: string | null
  created_at: string
}

export interface StaffMembership {
  id: number
  organization: number
  organization_name: string
  user: { id: number; email: string; name: string; is_active: boolean; last_login: string | null }
  role: string
  role_label: string
  status: string
  permission_overrides: Record<string, boolean>
  effective_capabilities: string[]
  job_title: string
  email_verified_at: string | null
  joined_at: string
}

export interface StaffInvitation {
  id: number
  organization: number
  organization_name: string
  email: string
  invited_role: string
  role_label: string
  status: string
  delivery_status: string
  delivery_label: string
  send_count: number
  last_sent_at: string | null
  expires_at: string
  accepted_at: string | null
  accepted_user_email: string
  revoked_at: string | null
  invited_by: StaffBrief | null
  invited_by_client: boolean
  created_at: string
  manual_link?: string
  emailed?: boolean
}

export interface StaffProject {
  id: number
  organization: number
  organization_name: string
  project_name: string
  project_code: string
  short_description: string
  description: string
  project_status: string
  status_label: string
  start_date: string | null
  estimated_end_date: string | null
  actual_end_date: string | null
  visibility: 'CLIENT' | 'INTERNAL'
  internal_notes: string
  member_ids: number[]
  /** Internal: Tavqen staff responsible for the project. */
  assigned_staff: number[]
  /** Client-facing contact; the client only sees the name. */
  client_contact: number | null
  milestone_count: number
  created_at: string
  updated_at: string
}

export interface StaffDocument {
  id: number
  organization: number
  organization_name: string
  project: number | null
  project_name: string
  title: string
  description: string
  category: string
  category_label: string
  visibility: string
  visibility_label: string
  original_filename: string
  size_bytes: number
  is_current: boolean
  version_number: number
  uploaded_by: StaffBrief | null
  uploaded_at: string
}

export interface StaffApproval {
  id: number
  organization: number
  organization_name: string
  project: number
  project_name: string
  title: string
  description: string
  approval_type: string
  document: number | null
  milestone: number | null
  status: string
  status_label: string
  due_date: string | null
  requested_by: StaffBrief | null
  requested_at: string
  responded_by: { name: string; email: string } | null
  responded_at: string | null
  response_comment: string
  round: number
  document_title: string
  history: {
    id: number
    round: number
    decision: 'APPROVED' | 'REJECTED'
    decision_label: string
    comment: string
    responded_by: { name: string; email: string } | null
    document: number | null
    document_version: number | null
    created_at: string
  }[]
}

export function label(choices: Choice[] | undefined, value: string) {
  return choices?.find((c) => c.value === value)?.label ?? value
}

export function Toolbar({ children }: { children: ReactNode }) {
  return <div className="mb-4 flex flex-wrap items-center gap-2.5">{children}</div>
}

export const filterCls = 'h-9 rounded-lg border border-line bg-paper px-3 text-[0.8125rem] text-ink focus:border-accent focus:outline-none'

export function Table({ head, children, minWidth = 760 }: { head: string[]; children: ReactNode; minWidth?: number }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-line bg-paper">
      <table className="w-full text-left text-sm" style={{ minWidth }}>
        <thead className="border-b border-line bg-canvas text-xs text-ink-2">
          <tr>
            {head.map((h, i) => (
              <th key={i} className="px-4 py-3 font-medium">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}

export function EmptyRow({ cols, text }: { cols: number; text: string }) {
  return (
    <tr>
      <td colSpan={cols} className="px-6 py-12 text-center text-sm text-ink-2">{text}</td>
    </tr>
  )
}

export function Labeled({ label: text, htmlFor, children, hint }: { label: string; htmlFor?: string; children: ReactNode; hint?: string }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 block text-[0.8125rem] font-medium text-ink">{text}</label>
      {children}
      {hint && <p className="mt-1 text-xs text-ink-3">{hint}</p>}
    </div>
  )
}

export function useOrganizations() {
  return useQuery({
    queryKey: ['admin', 'clients', 'organizations', 'all'],
    queryFn: () => api.get<{ results: Organization[] }>('/admin/clients/organizations/', { page_size: 200, ordering: 'organization_name' }),
    staleTime: 30_000,
  })
}
