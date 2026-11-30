/** Client Portal API types (mirror backend/apps/client_portal/serializers.py). */

export type Capability =
  | 'view_all_projects'
  | 'view_project_list'
  | 'view_documents'
  | 'view_invoices'
  | 'view_all_tickets'
  | 'submit_tickets'
  | 'respond_approvals'
  | 'invite_members'
  | 'manage_members'

export type ClientRoleKey = 'ORGANIZATION_OWNER' | 'PROJECT_MANAGER' | 'MEMBER' | 'FINANCE_CONTACT'

export interface ClientOrganization {
  id: number
  organization_name: string
  organization_slug: string
  organization_type: string
  type_label: string
  primary_contact_name: string
  primary_contact_email: string
  contact_phone: string
  website: string
  billing_address: string
  country: string
  allow_owner_invitations: boolean
}

export interface ClientSession {
  user: { id: number; email: string; first_name: string; last_name: string; last_login: string | null }
  membership: { id: number; role: ClientRoleKey; role_label: string; job_title: string; capabilities: Capability[] }
  organization: ClientOrganization
  organizations: { id: number; name: string; role_label: string }[]
  unread_notifications: number
}

export interface ProjectBrief {
  id: number
  project_name: string
  project_code: string
}

export interface Milestone {
  id: number
  title: string
  description: string
  status: 'UPCOMING' | 'IN_PROGRESS' | 'COMPLETED' | 'BLOCKED'
  status_label: string
  start_date: string | null
  due_date: string | null
  completed_at: string | null
  overdue: boolean
}

export interface DocumentRef {
  id: number
  title: string
  original_filename: string
  size_bytes: number
  download_url: string
}

export interface ProjectUpdate {
  id: number
  title: string
  message: string
  published_at: string | null
  author: string
  documents: DocumentRef[]
  project?: { id: number; project_name: string }
}

export interface ClientProject {
  id: number
  project_name: string
  project_code: string
  short_description: string
  description: string
  project_status: string
  status_label: string
  start_date: string | null
  estimated_end_date: string | null
  actual_end_date: string | null
  milestones_total: number
  milestones_completed: number
  milestones_overdue: number
  /** Share of milestones completed (null when no milestones are published). */
  progress: number | null
  next_milestone: { id: number; title: string; due_date: string | null; status: string; overdue: boolean } | null
  client_contact: { name: string } | null
  latest_update?: { id: number; title: string; published_at: string | null } | null
  /** 'overview' = read-only summary (e.g. finance contacts); 'full' = updates, documents, approvals. */
  access: 'full' | 'overview'
  updated_at: string
}

export interface ClientDocument {
  id: number
  title: string
  description: string
  category: string
  category_label: string
  project: ProjectBrief | null
  original_filename: string
  content_type: string
  size_bytes: number
  uploaded_at: string
  version_number: number
  uploaded_by_name: string
}

export interface Attachment {
  id: number
  original_filename: string
  size_bytes: number
  content_type: string
}

export interface SupportMessage {
  id: number
  sender_name: string
  from_staff: boolean
  message: string
  attachments: Attachment[]
  created_at: string
}

export interface Ticket {
  id: number
  ticket_number: string
  subject: string
  description: string
  category: string
  category_label: string
  priority: string
  priority_label: string
  status: string
  status_label: string
  project: ProjectBrief | null
  created_by_name: string
  created_at: string
  last_activity_at: string
  closed_at: string | null
  can_reopen: boolean
  messages?: SupportMessage[]
}

export interface Approval {
  id: number
  title: string
  description: string
  approval_type: string
  type_label: string
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED'
  status_label: string
  project: ProjectBrief
  document: { id: number; title: string; version_number: number; original_filename: string } | null
  milestone: { id: number; title: string } | null
  requested_at: string
  requested_by_name: string
  due_date: string | null
  responded_by_name: string
  responded_at: string | null
  response_comment: string
  can_respond: boolean
  round: number
  history: ApprovalResponse[]
}

export interface ApprovalResponse {
  id: number
  round: number
  decision: 'APPROVED' | 'REJECTED'
  decision_label: string
  comment: string
  responded_by_name: string
  document_version: number | null
  created_at: string
}

export interface Payment {
  id: number
  amount: string
  payment_date: string
  payment_method: string
  method_label: string
  transaction_reference: string
}

export interface Invoice {
  id: number
  invoice_number: string
  project: ProjectBrief | null
  issue_date: string | null
  due_date: string | null
  currency: string
  subtotal: string
  tax_amount: string
  total_amount: string
  amount_paid: string
  balance_due: string
  status: string
  status_label: string
  is_overdue: boolean
  days_overdue: number
  description: string
  payment_instructions: string
  document: { id: number } | null
  pdf_url: string
  payments: Payment[]
}

export interface ClientNotification {
  id: number
  kind: string
  title: string
  body: string
  link: string
  read: boolean
  created_at: string
}

export interface Member {
  id: number
  name: string
  email: string
  role: ClientRoleKey
  role_label: string
  status: string
  status_label: string
  job_title: string
  joined_at: string
  is_me: boolean
}

export interface Invitation {
  id: number
  email: string
  invited_role: ClientRoleKey
  role_label: string
  status: string
  expires_at: string
  created_at: string
  accepted_at: string | null
}

export interface ActivityItem {
  id: string
  kind: 'update_published' | 'milestone_completed' | 'document_shared' | 'approval_requested' | 'approval_response' | 'invoice_issued' | 'payment_recorded' | 'support_reply' | 'member_joined'
  title: string
  detail: string
  at: string
  link: string
  project: { id: number; project_name: string } | null
}

export interface ActionItem {
  kind: 'approval' | 'support_reply' | 'project_review' | 'invoice'
  id: number
  title: string
  detail: string
  due_date: string | null
  overdue: boolean
  link: string
}

export interface DashboardSummary {
  active_projects: number
  completed_projects: number
  pending_approvals: number
  open_tickets: number
  documents: number
  unpaid_invoices?: number
  outstanding_by_currency?: Record<string, string>
}

export interface Dashboard {
  summary: DashboardSummary
  action_required: ActionItem[]
  activity: ActivityItem[]
  projects: { active: ClientProject[]; total: number; attention: { id: number; project_name: string; reason: string }[] }
  upcoming_milestones: { id: number; title: string; due_date: string; status: string; status_label: string; overdue: boolean; project: { id: number; project_name: string } }[]
  recent_updates: ProjectUpdate[]
  pending_approvals: Approval[]
  pending_approvals_count: number
  open_tickets: Ticket[]
  open_tickets_count: number
  recent_documents: ClientDocument[]
  notifications: ClientNotification[]
  unpaid_invoices?: Invoice[]
  unpaid_invoices_count?: number
}

export interface ProjectDetail extends ClientProject {
  milestones: Milestone[]
  updates: ProjectUpdate[]
  documents: ClientDocument[]
  approvals: Approval[]
  open_tickets: Ticket[]
  activity: ActivityItem[]
  /** Present when the member can view invoices. */
  invoices?: Invoice[]
}
