import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { Badge, type BadgeTone } from '../../components/ui/States'
import { useToast } from '../../components/ui/Toast'
import { api } from '../../lib/api'
import type { ClientDocument } from '../../components/proposal/ProposalDocument'
import { inputCls } from '../fields'
import { errorMessage } from '../ui'
import { Labeled, type Choice, type StaffBrief } from '../crm/shared'

/* Types mirror backend/apps/proposals/serializers.py and views_staff.py. */

export interface ProposalRow {
  id: number
  proposal_number: string
  title: string
  status: string
  status_label: string
  lead: { id: number; lead_number: string; contact_name: string; company_name: string; email: string; status: string; status_label: string }
  version_number: number | null
  client_name: string
  client_company: string
  total: string | null
  currency: string
  valid_until: string | null
  sent_at: string | null
  created_at: string
  updated_at: string
}

export interface LineItem {
  name: string
  description: string
  category: string
  quantity: string
  unit: string
  unit_price: string
  /** Percent off this line, 0-100. */
  discount_percent: string
  /** Offered, but not part of the total. */
  is_optional: boolean
  /** ONE_TIME, or a recurring period (never part of the total). */
  billing: string
}
export interface Deliverable {
  title: string
  description: string
  quantity: string
}
export interface Phase {
  name: string
  description: string
  duration: string
  sequence: string
}
export interface ScheduleRow {
  description: string
  percentage: string | null
  amount: string | null
  due_condition: string
}

export interface Content {
  title: string
  project_description: string
  scope_of_work: string
  technical_approach: string
  assumptions: string
  client_responsibilities: string
  timeline_summary: string
  payment_terms: string
  terms_and_conditions: string
  /** Optional sections, keyed as in backend/apps/proposals/outline.py. Empty ones are left out of the document. */
  sections: Record<string, string>
  currency: string
  discount_type: string
  discount_value: string
  line_items: LineItem[]
  deliverables: Deliverable[]
  phases: Phase[]
  payment_schedule: ScheduleRow[]
  tax_rates: number[]
}

export interface DraftForm extends Content {
  client_name: string
  client_company: string
  client_email: string
  valid_until: string
}

export interface VersionSummary {
  id: number
  version_number: number
  revision_reason: string
  title: string
  total: string
  currency: string
  valid_until: string | null
  locked_at: string | null
  sent_at: string | null
  has_pdf: boolean
  /** A newer version exists: this one is history and can no longer be accepted. */
  is_superseded?: boolean
  response: { decision: string; decision_label: string; responder_name: string; responder_email: string; comment: string; created_at: string } | null
  created_by: StaffBrief | null
  created_at: string
}

export interface VersionDetail extends VersionSummary {
  client_name: string
  client_company: string
  client_email: string
  pricing: ClientDocument['pricing']
  content: Content
  schedule: { mode: string; balanced: boolean; allocated: string; percent_total?: string }
  pdf_sha256: string
  pdf_generated_at: string | null
}

export interface ProposalLink {
  id: number
  version_number: number
  recipient_email: string
  expires_at: string
  revoked_at: string | null
  revoke_reason: string
  delivery_status: string
  delivery_label: string
  send_count: number
  last_sent_at: string | null
  first_viewed_at: string | null
  last_viewed_at: string | null
  view_count: number
  is_active: boolean
  created_at: string
  /** What the mail provider last reported for this link's email; null when nothing was emailed. */
  email?: { status: string; label: string; error: string; at: string; attached_pdf: boolean } | null
}

export interface ProposalDetail extends Omit<ProposalRow, 'lead'> {
  lead: ProposalRow['lead'] & { organization: { id: number; name: string; status: string } | null }
  internal_notes: string
  created_by: { id: number; name: string } | null
  current_version: VersionDetail | null
  versions: VersionSummary[]
  /** What this user may do now: workflow state and their permissions, decided by the server. */
  actions: { can_edit: boolean; transitions: Choice[]; can_send: boolean; can_resend?: boolean; can_revise: boolean; can_delete: boolean; can_save_template?: boolean }
  readiness: string[]
  links: ProposalLink[]
  comments: { id: number; version_number: number; name: string; email: string; message: string; created_at: string }[]
  status_history: { id: number; version_number: number | null; from_status: string; to_status: string; to_label: string; reason: string; changed_by: StaffBrief | null; actor_label: string; created_at: string }[]
  delivery?: Delivery
}

export interface Delivery {
  link_id: number
  delivery_status: string
  emailed: boolean
  email_configured: boolean
  attached_pdf?: boolean
  error?: string
  manual_link?: string
}

export interface TaxRate {
  id: number
  name: string
  rate: string
  description: string
  is_active: boolean
}

export interface ProposalSettings {
  default_currency: string
  default_validity_days: number
  link_expiry_days: number
  default_payment_terms: string
  default_terms_and_conditions: string
  company_legal_name: string
  company_tax_id: string
  tax_note: string
  attach_pdf: boolean
}

export interface ProposalOptions {
  statuses: Choice[]
  discount_types: Choice[]
  line_item_categories: Choice[]
  billing_options?: Choice[]
  sections?: { key: string; title: string; hint: string }[]
  taxes: TaxRate[]
  templates: { id: number; name: string; service_type: string; description: string }[]
  settings: ProposalSettings
}

export interface Template {
  id: number
  name: string
  description: string
  service_type: string
  service_type_label: string
  is_active: boolean
  content: Partial<Content>
  created_by: StaffBrief | null
  updated_by: StaffBrief | null
  created_at: string
  updated_at: string
}

export function useProposalOptions() {
  return useQuery({ queryKey: ['admin', 'crm', 'proposal-options'], queryFn: () => api.get<ProposalOptions>('/admin/proposals/options/'), staleTime: 60_000 })
}

const TONES: Record<string, BadgeTone> = {
  DRAFT: 'muted',
  INTERNAL_REVIEW: 'warning',
  APPROVED: 'ocean',
  SENT: 'accent',
  VIEWED: 'accent',
  ACCEPTED: 'success',
  REJECTED: 'danger',
  EXPIRED: 'muted',
  WITHDRAWN: 'muted',
}

export function ProposalStatusBadge({ status, label }: { status: string; label: string }) {
  return (
    <Badge tone={TONES[status] ?? 'neutral'}>
      <span className="size-1.5 rounded-full bg-current opacity-70" aria-hidden="true" />
      {label}
    </Badge>
  )
}

export function CreateProposalModal({ open, onClose, leadId, leadLabel }: { open: boolean; onClose: () => void; leadId: number | null; leadLabel?: string }) {
  const opts = useProposalOptions()
  const toast = useToast()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [template, setTemplate] = useState('')
  const [title, setTitle] = useState('')
  const m = useMutation({
    mutationFn: () => api.post<ProposalDetail>('/admin/proposals/proposals/', { lead: leadId, template: template ? Number(template) : null, title }),
    onSuccess: (p) => {
      toast.success(`Proposal ${p.proposal_number} created`, 'Fill in the scope and pricing, then save the draft.')
      qc.invalidateQueries({ queryKey: ['admin', 'crm'] })
      onClose()
      navigate(`/admin/crm/proposals/${p.id}`)
    },
    onError: (e) => toast.error('Could not create the proposal', errorMessage(e)),
  })
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New proposal"
      description={leadLabel ? `For ${leadLabel}. Client details are copied from the lead and can be edited.` : undefined}
      footer={<><Button variant="secondary" size="sm" onClick={onClose}>Cancel</Button><Button size="sm" loading={m.isPending} disabled={!leadId} onClick={() => m.mutate()}>Create draft</Button></>}
    >
      <div className="space-y-4">
        <Labeled label="Template (optional)" htmlFor="np-template" hint="Copies its sections, items and terms into the new draft. Nothing stays linked.">
          <select id="np-template" value={template} onChange={(e) => setTemplate(e.target.value)} className={inputCls}>
            <option value="">Blank proposal</option>
            {opts.data?.templates.map((t) => <option key={t.id} value={String(t.id)}>{t.name}</option>)}
          </select>
        </Labeled>
        <Labeled label="Title (optional)" htmlFor="np-title" hint="Defaults to the template title or the lead's subject.">
          <input id="np-title" value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} maxLength={200} />
        </Labeled>
      </div>
    </Modal>
  )
}
