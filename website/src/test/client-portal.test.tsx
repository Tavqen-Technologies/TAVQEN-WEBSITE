import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'

import { ActivityList, FilePicker, daysUntil } from '../client/ui'
import { mockApi, paginated, renderRoute, renderWithProviders } from './utils'

const session = (role = 'ORGANIZATION_OWNER', capabilities: string[] = ['view_all_projects', 'view_documents', 'view_invoices', 'submit_tickets', 'respond_approvals', 'view_all_tickets', 'invite_members', 'manage_members']) => ({
  user: { id: 3, email: 'maya@client.test', first_name: 'Maya', last_name: 'Chen', last_login: null },
  membership: { id: 1, role, role_label: role === 'MEMBER' ? 'Member' : 'Organization owner', job_title: '', capabilities },
  organization: { id: 9, organization_name: 'Northwind', organization_slug: 'northwind', organization_type: 'COMPANY', type_label: 'Company', primary_contact_name: 'Maya', primary_contact_email: 'maya@client.test', contact_phone: '', website: '', billing_address: '', country: '', allow_owner_invitations: true },
  organizations: [{ id: 9, name: 'Northwind', role_label: 'Owner' }],
  unread_notifications: 2,
})

const project = {
  id: 5, project_name: 'Fleet Platform', project_slug: 'fleet', project_code: 'NW-1', short_description: '', description: '', project_status: 'IN_PROGRESS', status_label: 'In progress',
  start_date: '2026-10-01', estimated_end_date: '2027-02-01', actual_end_date: null, milestones_total: 4, milestones_completed: 1, milestones_overdue: 1, progress: 25,
  next_milestone: { id: 2, title: 'Dashboard build', due_date: '2026-11-01', status: 'IN_PROGRESS', overdue: true }, access: 'full', client_contact: { name: 'Asha Rao' },
  updated_at: '2026-11-20T10:00:00Z', latest_update: { id: 8, title: 'Map live on staging', published_at: '2026-11-24T10:00:00Z' },
}

const dashboard = (withInvoices = true) => ({
  summary: { active_projects: 1, completed_projects: 2, pending_approvals: 1, open_tickets: 0, documents: 3, ...(withInvoices ? { unpaid_invoices: 1, outstanding_by_currency: { USD: '700.00' } } : {}) },
  action_required: [
    { kind: 'invoice', id: 4, title: 'Invoice INV-2026-0001', detail: 'USD 700.00 overdue', due_date: '2020-01-01', overdue: true, link: '/client/invoices/4' },
    { kind: 'approval', id: 7, title: 'Approve homepage', detail: 'Fleet Platform', due_date: null, overdue: false, link: '/client/approvals?focus=7' },
  ],
  activity: [{ id: 'update_published:8', kind: 'update_published', title: 'Map live on staging', detail: 'Project update published', at: '2026-11-24T10:00:00Z', link: '/client/projects/5', project: { id: 5, project_name: 'Fleet Platform' } }],
  projects: { active: [project], total: 1, attention: [] },
  upcoming_milestones: [], recent_updates: [], pending_approvals: [], pending_approvals_count: 1, open_tickets: [], open_tickets_count: 0, recent_documents: [], notifications: [],
  ...(withInvoices ? { unpaid_invoices: [], unpaid_invoices_count: 1 } : {}),
})

describe('client dashboard', () => {
  it('shows real summary figures, action items, project progress and activity', async () => {
    mockApi({ 'GET /api/v1/client/auth/me/': session(), 'GET /api/v1/auth/csrf/': undefined, 'GET /api/v1/client/dashboard/': dashboard() })
    renderRoute('/client/dashboard')
    expect(await screen.findByRole('heading', { name: /Maya/ })).toBeInTheDocument()
    expect(screen.getByText('$700.00')).toBeInTheDocument()
    const attention = screen.getByRole('heading', { name: 'Needs your attention' }).closest('section')!
    const items = within(attention).getAllByRole('link')
    expect(items[0]).toHaveAttribute('href', '/client/invoices/4')
    expect(within(attention).getByText(/days overdue/)).toBeInTheDocument()
    expect(screen.getByText('1 delayed', { exact: false })).toBeInTheDocument()
    expect(screen.getAllByText('Map live on staging').length).toBeGreaterThan(0)
    expect(screen.getByRole('link', { name: /Notifications, 2 unread/ })).toBeInTheDocument()
  })

  it('hides financial figures and the invoices menu from members without invoice access', async () => {
    mockApi({ 'GET /api/v1/client/auth/me/': session('MEMBER', ['view_documents', 'submit_tickets']), 'GET /api/v1/auth/csrf/': undefined, 'GET /api/v1/client/dashboard/': dashboard(false) })
    renderRoute('/client/dashboard')
    await screen.findByRole('heading', { name: /Maya/ })
    expect(screen.queryByText('Outstanding balance')).not.toBeInTheDocument()
    expect(screen.getByText('Shared documents')).toBeInTheDocument()
    const nav = screen.getAllByRole('navigation', { name: 'Client portal' })[0]
    expect(within(nav).queryByRole('link', { name: 'Invoices' })).not.toBeInTheDocument()
    expect(within(nav).getByRole('link', { name: 'Activity' })).toBeInTheDocument()
  })
})

describe('invoice detail', () => {
  it('shows totals, payments, payment instructions and the PDF link', async () => {
    mockApi({
      'GET /api/v1/client/auth/me/': session(), 'GET /api/v1/auth/csrf/': undefined,
      'GET /api/v1/client/invoices/4/': {
        id: 4, invoice_number: 'INV-2026-0001', project: null, issue_date: '2026-10-01', due_date: '2026-10-31', currency: 'USD', subtotal: '1000.00', tax_amount: '100.00',
        total_amount: '1100.00', amount_paid: '400.00', balance_due: '700.00', status: 'PARTIALLY_PAID', status_label: 'Partially paid', is_overdue: true, days_overdue: 25,
        description: '', payment_instructions: 'Pay to account 123', document: null, pdf_url: '/api/v1/client/invoices/4/pdf/',
        payments: [{ id: 1, amount: '400.00', payment_date: '2026-11-01', payment_method: 'BANK_TRANSFER', method_label: 'Bank transfer', transaction_reference: 'UTR-9' }],
      },
    })
    renderRoute('/client/invoices/4')
    expect(await screen.findByRole('heading', { name: 'Invoice INV-2026-0001' })).toBeInTheDocument()
    expect(screen.getByText('Pay to account 123')).toBeInTheDocument()
    expect(screen.getByText(/ref UTR-9/)).toBeInTheDocument()
    expect(screen.getByText(/25 days ago/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Download PDF/ })).toHaveAttribute('href', '/api/v1/client/invoices/4/pdf/')
  })
})

describe('approvals', () => {
  it('shows the decision history and lets the client respond', async () => {
    const approval = {
      id: 7, title: 'Approve homepage', description: '', approval_type: 'DESIGN', type_label: 'Design approval', status: 'PENDING', status_label: 'Waiting for your decision',
      project: { id: 5, project_name: 'Fleet Platform', project_code: '' }, document: { id: 3, title: 'Homepage', version_number: 2, original_filename: 'home.pdf' }, milestone: null,
      requested_at: '2026-11-20T10:00:00Z', requested_by_name: 'Asha · Tavqen', due_date: null, responded_by_name: '', responded_at: null, response_comment: '', can_respond: true, round: 2,
      history: [{ id: 1, round: 1, decision: 'REJECTED', decision_label: 'Changes requested', comment: 'Bigger logo', responded_by_name: 'Maya Chen', document_version: 1, created_at: '2026-11-21T10:00:00Z' }],
    }
    const { calls } = mockApi({
      'GET /api/v1/client/auth/me/': session(), 'GET /api/v1/auth/csrf/': undefined,
      'GET /api/v1/client/approvals/': paginated([approval]),
      'POST /api/v1/client/approvals/7/respond/': { ...approval, status: 'APPROVED' },
    })
    renderRoute('/client/approvals?focus=7')
    expect(await screen.findByText('“Bigger logo”')).toBeInTheDocument()
    expect(screen.getByText(/on version 1/)).toBeInTheDocument()
    expect(screen.getByText(/Revision 2/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Approve' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/version 2/)).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Approve' }))
    const post = calls.find((c) => c.method === 'POST' && c.url.pathname.endsWith('/respond/'))
    expect(JSON.parse(String(post?.init?.body))).toEqual({ decision: 'approve', comment: '' })
  })
})

describe('shared client UI', () => {
  it('daysUntil counts calendar days', () => {
    const d = new Date()
    const iso = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
    expect(daysUntil(iso(d))).toBe(0)
    expect(daysUntil(iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 3)))).toBe(3)
    expect(daysUntil(null)).toBeNull()
  })

  it('activity list links to each event and shows an empty state', () => {
    const { unmount } = renderWithProviders(<ActivityList items={[]} emptyText="Nothing yet" />)
    expect(screen.getByText('Nothing yet')).toBeInTheDocument()
    unmount()
    renderWithProviders(<ActivityList items={[{ id: 'x:1', kind: 'support_reply', title: 'Login issue', detail: 'Asha replied', at: new Date().toISOString(), link: '/client/support/1', project: null }]} />)
    expect(screen.getByRole('link', { name: 'Login issue' })).toHaveAttribute('href', '/client/support/1')
  })

  it('file picker adds, limits and removes files', async () => {
    function Harness() {
      const [files, setFiles] = useState<File[]>([])
      return <FilePicker id="fp" files={files} onChange={setFiles} max={2} />
    }
    renderWithProviders(<Harness />)
    const input = document.getElementById('fp') as HTMLInputElement
    await userEvent.upload(input, [new File(['a'], 'a.pdf', { type: 'application/pdf' }), new File(['b'], 'b.pdf', { type: 'application/pdf' }), new File(['c'], 'c.pdf', { type: 'application/pdf' })])
    expect(screen.getByText('a.pdf')).toBeInTheDocument()
    expect(screen.queryByText('c.pdf')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Attach files/ })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Remove a.pdf' }))
    expect(screen.queryByText('a.pdf')).not.toBeInTheDocument()
  })
})
