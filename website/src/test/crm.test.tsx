import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { ADMIN_GRANTS, EDITOR_GRANTS } from './grants'
import { mockApi, paginated, renderRoute } from './utils'

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

const adminMe = { id: 1, email: 'ann@example.com', first_name: 'Ann', last_name: 'Admin', role: 'ADMIN', grants: ADMIN_GRANTS, permissions: { publish: true, delete: true, submissions: true, settings: true, users: true, clients: true, crm: true }, last_login: null }
const editorMe = { ...adminMe, id: 2, email: 'ed@example.com', role: 'EDITOR', grants: EDITOR_GRANTS, permissions: { publish: false, delete: false, submissions: false, settings: false, users: false, clients: false, crm: false } }
const staff = { id: 1, name: 'Ann Admin', email: 'ann@example.com' }
const options = {
  statuses: [
    { value: 'NEW', label: 'New' }, { value: 'CONTACTED', label: 'Contacted' }, { value: 'QUALIFIED', label: 'Qualified' }, { value: 'WON', label: 'Won' }, { value: 'LOST', label: 'Lost' },
  ],
  sources: [{ value: 'WEBSITE_CONTACT_FORM', label: 'Website contact form' }, { value: 'REFERRAL', label: 'Referral' }],
  manual_sources: [{ value: 'REFERRAL', label: 'Referral' }],
  priorities: [{ value: 'NORMAL', label: 'Normal' }, { value: 'HIGH', label: 'High' }],
  service_interests: [{ value: 'web', label: 'Web application' }],
  activity_kinds: [{ value: 'NOTE', label: 'Note' }, { value: 'CALL', label: 'Call' }],
  staff: [staff],
  me: staff,
}

const leadRow = {
  id: 7, lead_number: 'LEAD-00007', contact_name: 'Ada Lovelace', email: 'ada@engines.test', phone: '', company_name: 'Analytical Engines', subject: 'Website',
  source: 'WEBSITE_CONTACT_FORM', source_label: 'Website contact form', status: 'NEW', status_label: 'New', priority: 'HIGH', priority_label: 'High',
  assigned_to: null, inquiry_reference: 'INQ-00003', next_follow_up_at: null, last_activity_at: null, last_contacted_at: null,
  created_at: '2026-11-01T10:00:00Z', updated_at: '2026-11-01T10:00:00Z', archived_at: null, proposal_count: 0,
}
const leadDetail = {
  ...leadRow, website: '', service_interest: 'web', service_interest_label: 'Web application', description: 'We need a new site.', budget_range: '$5k', timeline: '1 month',
  won_at: null, lost_at: null, outcome_reason: '', organization: null, created_by: null, archived_by: null,
  inquiry: { id: 3, reference: 'INQ-00003', inquiry_type: 'project', inquiry_type_label: 'Start a project', status: 'new', status_label: 'New', reference_url: '', preferred_contact: 'Email', received_at: '2026-11-01T10:00:00Z' },
  allowed_transitions: [{ value: 'CONTACTED', label: 'Contacted', requires_reason: false }, { value: 'LOST', label: 'Lost', requires_reason: false }],
}

const base = { 'GET /api/v1/auth/me/': adminMe, 'GET /api/v1/auth/csrf/': undefined, 'GET /api/v1/admin/crm/options/': options }

describe('CRM navigation and permissions', () => {
  it('shows the Sales section to administrators', async () => {
    mockApi({ ...base, 'GET /api/v1/admin/crm/leads/': paginated([]) })
    renderRoute('/admin/crm/leads')
    const nav = await screen.findByRole('navigation', { name: 'CMS' })
    for (const name of ['Sales overview', 'Leads', 'Follow-ups', 'Proposals', 'Proposal templates', 'Proposal settings']) {
      expect(within(nav).getByRole('link', { name })).toBeInTheDocument()
    }
    expect(await screen.findByText(/No leads yet/)).toBeInTheDocument()
  })

  it('hides CRM from editors and refuses the route', async () => {
    mockApi({ 'GET /api/v1/auth/me/': editorMe })
    renderRoute('/admin/crm/leads')
    expect(await screen.findByRole('heading', { name: /don’t have access/ })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Leads' })).not.toBeInTheDocument()
  })
})

describe('CRM overview', () => {
  it('renders real counts, charts and a table view', async () => {
    mockApi({
      ...base,
      'GET /api/v1/admin/crm/overview/': {
        range: { from: null, to: null }, total: 5,
        by_status: [{ status: 'NEW', label: 'New', count: 3 }, { status: 'WON', label: 'Won', count: 2 }],
        by_source: [{ source: 'REFERRAL', label: 'Referral', count: 5 }],
        follow_ups: { overdue: 1, today: 0, upcoming: 4 },
        trend: { unit: 'week', from: '2026-09-01', to: '2026-11-24', points: [{ period: '2026-11-16', count: 2 }, { period: '2026-11-23', count: 3 }] },
        won_lost: { unit: 'week', won: [{ period: '2026-11-16', count: 1 }, { period: '2026-11-23', count: 1 }], lost: [{ period: '2026-11-16', count: 0 }, { period: '2026-11-23', count: 0 }] },
        due_follow_ups: [], recent_activity: [],
      },
    })
    renderRoute('/admin/crm')
    expect(await screen.findByRole('heading', { name: 'Sales overview' })).toBeInTheDocument()
    const tiles = await screen.findByRole('list', { name: 'Lead counts' })
    expect(within(tiles).getByText('Total leads').nextSibling).toHaveTextContent('5')
    expect(within(tiles).getByText('Overdue follow-ups').nextSibling).toHaveTextContent('1')
    expect(screen.getByRole('img', { name: /Won: 2 in total/ })).toBeInTheDocument()
    const byStatus = screen.getByRole('region', { name: 'Leads by status' })
    await userEvent.click(within(byStatus).getByRole('button', { name: 'Show table' }))
    expect(within(byStatus).getByRole('cell', { name: '60%' })).toBeInTheDocument()
  })
})

describe('leads', () => {
  it('lists leads and sends search and filter params to the server', async () => {
    const { calls } = mockApi({ ...base, 'GET /api/v1/admin/crm/leads/': paginated([leadRow]) })
    renderRoute('/admin/crm/leads')
    expect(await screen.findByRole('link', { name: 'Ada Lovelace' })).toBeInTheDocument()
    expect(screen.getByText('INQ-00003')).toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('Status'), 'QUALIFIED')
    await userEvent.type(screen.getByLabelText('Search leads'), 'ada')
    await waitFor(() => {
      const last = calls.filter((c) => c.url.pathname === '/api/v1/admin/crm/leads/').at(-1)!
      expect(last.url.searchParams.get('status')).toBe('QUALIFIED')
      expect(last.url.searchParams.get('search')).toBe('ada')
    })
  })

  it('creates a manual lead and shows server validation errors', async () => {
    let attempts = 0
    const { calls } = mockApi({
      ...base,
      'GET /api/v1/admin/crm/leads/': paginated([]),
      'POST /api/v1/admin/crm/leads/': () => {
        attempts += 1
        return attempts === 1
          ? json({ error: { message: 'Please correct the highlighted fields.', code: 'invalid', fields: { email: ['Enter a valid email address.'] } } }, 400)
          : json({ ...leadDetail, id: 9, lead_number: 'LEAD-00009', source: 'REFERRAL' }, 201)
      },
      'GET /api/v1/admin/crm/leads/9/': { ...leadDetail, id: 9 },
    })
    renderRoute('/admin/crm/leads?new=1')
    const dialog = await screen.findByRole('dialog', { name: 'New lead' })
    const submit = within(dialog).getByRole('button', { name: 'Create lead' })
    expect(submit).toBeDisabled()
    await userEvent.type(within(dialog).getByLabelText('Contact name'), 'Grace Hopper')
    await userEvent.type(within(dialog).getByLabelText('Email'), 'grace@navy.test')
    await userEvent.selectOptions(within(dialog).getByLabelText('Source'), 'REFERRAL')
    expect(within(dialog).queryByRole('option', { name: 'Website contact form' })).not.toBeInTheDocument()
    await userEvent.click(submit)
    expect(await within(dialog).findByText('Enter a valid email address.')).toBeInTheDocument()
    await userEvent.click(submit)
    await waitFor(() => expect(attempts).toBe(2))
    const body = JSON.parse(String(calls.filter((c) => c.method === 'POST').at(-1)!.init!.body))
    expect(body).toMatchObject({ contact_name: 'Grace Hopper', email: 'grace@navy.test', source: 'REFERRAL', assigned_to: null })
  })
})

describe('lead detail', () => {
  it('offers only valid transitions and requires a reason to reopen', async () => {
    const { calls } = mockApi({
      ...base,
      'GET /api/v1/admin/crm/leads/7/': leadDetail,
      'POST /api/v1/admin/crm/leads/7/transition/': { ...leadDetail, status: 'CONTACTED', status_label: 'Contacted' },
    })
    renderRoute('/admin/crm/leads/7')
    expect(await screen.findByRole('heading', { name: 'Ada Lovelace' })).toBeInTheDocument()
    expect(screen.getByText(/Created from website inquiry/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Change status' }))
    const dialog = await screen.findByRole('dialog', { name: 'Change status' })
    expect(within(dialog).getAllByRole('option').map((o) => o.textContent)).toEqual(['Contacted', 'Lost'])
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.url.pathname.endsWith('/transition/'))).toBe(true))
    const body = JSON.parse(String(calls.find((c) => c.method === 'POST')!.init!.body))
    expect(body.to_status).toBe('CONTACTED')
  })

  it('requires a reason when reopening a lost lead', async () => {
    mockApi({
      ...base,
      'GET /api/v1/admin/crm/leads/7/': { ...leadDetail, status: 'LOST', status_label: 'Lost', allowed_transitions: [{ value: 'QUALIFIED', label: 'Qualified', requires_reason: true }] },
    })
    renderRoute('/admin/crm/leads/7')
    await userEvent.click(await screen.findByRole('button', { name: 'Change status' }))
    const dialog = await screen.findByRole('dialog', { name: 'Change status' })
    const save = within(dialog).getByRole('button', { name: 'Save' })
    expect(save).toBeDisabled()
    await userEvent.type(within(dialog).getByLabelText('Reason (required)'), 'Budget approved')
    expect(save).toBeEnabled()
  })
})

describe('follow-ups', () => {
  it('lists pending follow-ups and completes one', async () => {
    const fu = { id: 4, lead: { id: 7, lead_number: 'LEAD-00007', contact_name: 'Ada Lovelace', company_name: '', status: 'NEW' }, due_at: '2026-11-20T05:00:00Z', description: 'Send portfolio', assigned_to: staff, status: 'PENDING', status_label: 'Pending', bucket: 'overdue', outcome: '', completed_at: null, completed_by: null, cancelled_at: null, reminder_sent_at: null, created_by: staff, created_at: '2026-11-19T05:00:00Z' }
    const { calls } = mockApi({ ...base, 'GET /api/v1/admin/crm/follow-ups/': paginated([fu]), 'POST /api/v1/admin/crm/follow-ups/4/complete/': { ...fu, status: 'COMPLETED', bucket: 'completed' } })
    renderRoute('/admin/crm/follow-ups')
    expect(await screen.findByText('Send portfolio')).toBeInTheDocument()
    expect(within(screen.getByRole('row', { name: /Send portfolio/ })).getByText('Overdue')).toBeInTheDocument()
    expect(calls[calls.length - 1].url.searchParams.get('bucket')).toBe('pending')
    await userEvent.click(screen.getByRole('button', { name: 'Complete' }))
    const dialog = await screen.findByRole('dialog', { name: 'Complete follow-up' })
    await userEvent.type(within(dialog).getByLabelText('Outcome (optional)'), 'Sent by email')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Mark complete' }))
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.url.pathname.endsWith('/complete/'))).toBe(true))
  })
})

const doc = {
  proposal_number: 'PRO-2026-00001', version_number: 1, title: 'Website rebuild', issued_on: null, valid_until: '2026-12-31',
  client: { name: 'Ada Lovelace', company: 'Analytical Engines', email: 'ada@engines.test' },
  sections: [{ key: 'project_description', text: 'A new marketing site.' }, { key: 'scope_of_work', text: '' }],
  deliverables: [{ title: 'Responsive website', description: '', quantity: '8 pages' }], phases: [],
  pricing: {
    currency: 'INR', line_items: [{ name: 'Design', description: '', category: 'DESIGN', category_label: 'Design', quantity: '1.00', unit: 'project', unit_price: '50000.00', line_total: '50000.00' }],
    subtotal: '50000.00', discount_type: 'NONE', discount_value: '0.00', discount_amount: '0.00', taxable_amount: '50000.00',
    taxes: [{ name: 'GST', rate: '18', amount: '9000.00' }], tax_total: '9000.00', total: '59000.00',
    payment_schedule: [{ description: 'Advance', percentage: '100', amount: '59000.00', due_condition: 'On signing' }],
  },
  payment_terms: '', terms_and_conditions: 'Scope changes are quoted separately.',
  company: { name: 'Tavqen Technology', email: 'hello@tavqen.test', phone: '', address: '', website: 'https://tavqen.test' },
  acknowledgement_text: 'I confirm that I have read this proposal and accept it. This is not a digital signature.',
}

const content = {
  title: 'Website rebuild', project_description: 'A new marketing site.', scope_of_work: '', technical_approach: '', assumptions: '', client_responsibilities: '',
  timeline_summary: '', payment_terms: '', terms_and_conditions: '', currency: 'INR', discount_type: 'NONE', discount_value: '0.00',
  line_items: [{ name: 'Design', description: '', category: 'DESIGN', quantity: '1.00', unit: 'project', unit_price: '50000.00' }],
  deliverables: [], phases: [], payment_schedule: [{ description: 'Advance', percentage: '100', amount: null, due_condition: '' }], tax_rates: [3],
}
const proposal = {
  id: 11, proposal_number: 'PRO-2026-00001', title: 'Website rebuild', status: 'DRAFT', status_label: 'Draft',
  lead: { id: 7, lead_number: 'LEAD-00007', contact_name: 'Ada Lovelace', company_name: 'Analytical Engines', email: 'ada@engines.test', status: 'PROPOSAL_PREP', status_label: 'Proposal in preparation', organization: null },
  version_number: 1, client_name: 'Ada Lovelace', client_company: 'Analytical Engines', total: '59000.00', currency: 'INR', valid_until: '2026-12-31', sent_at: null,
  created_at: '2026-11-20T05:00:00Z', updated_at: '2026-11-20T05:00:00Z', internal_notes: 'SECRET-MARGIN', created_by: { id: 1, name: 'Ann Admin' },
  current_version: {
    id: 21, version_number: 1, revision_reason: '', title: 'Website rebuild', total: '59000.00', currency: 'INR', valid_until: '2026-12-31', locked_at: null, sent_at: null,
    has_pdf: false, response: null, created_by: staff, created_at: '2026-11-20T05:00:00Z', client_name: 'Ada Lovelace', client_company: 'Analytical Engines', client_email: 'ada@engines.test',
    pricing: doc.pricing, content, schedule: { mode: 'percentage', balanced: true, allocated: '59000.00', percent_total: '100' }, pdf_sha256: '', pdf_generated_at: null,
  },
  versions: [], actions: { can_edit: true, transitions: [{ value: 'INTERNAL_REVIEW', label: 'Internal review' }, { value: 'WITHDRAWN', label: 'Withdrawn' }], can_send: false, can_revise: false, can_delete: true },
  readiness: [], links: [], comments: [], status_history: [],
}
const proposalOptions = {
  statuses: [{ value: 'DRAFT', label: 'Draft' }], discount_types: [{ value: 'NONE', label: 'No discount' }, { value: 'PERCENT', label: 'Percentage' }],
  line_item_categories: [{ value: 'DESIGN', label: 'Design' }, { value: 'SERVICE', label: 'Service' }],
  taxes: [{ id: 3, name: 'GST', rate: '18.000', description: '', is_active: true }], templates: [],
  settings: { default_currency: 'INR', default_validity_days: 30, link_expiry_days: 30, default_payment_terms: '', default_terms_and_conditions: '' },
}

describe('proposal editor', () => {
  it('saves drafts without sending client-side totals and shows the server total', async () => {
    const { calls } = mockApi({
      ...base,
      'GET /api/v1/admin/proposals/options/': proposalOptions,
      'GET /api/v1/admin/proposals/proposals/11/': proposal,
      'PUT /api/v1/admin/proposals/proposals/11/draft/': { ...proposal, current_version: { ...proposal.current_version, pricing: { ...doc.pricing, total: '118000.00' } } },
      'GET /api/v1/admin/proposals/proposals/11/preview/': doc,
    })
    renderRoute('/admin/crm/proposals/11')
    expect(await screen.findByRole('heading', { name: 'Website rebuild' })).toBeInTheDocument()
    const qty = await screen.findByRole('textbox', { name: 'Quantity' })
    await userEvent.clear(qty)
    await userEvent.type(qty, '2')
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument()
    await userEvent.click(screen.getAllByRole('button', { name: 'Save draft' })[0])
    await waitFor(() => expect(calls.some((c) => c.method === 'PUT')).toBe(true))
    const body = JSON.parse(String(calls.find((c) => c.method === 'PUT')!.init!.body))
    expect(body.line_items[0].quantity).toBe('2')
    expect(body).not.toHaveProperty('total')
    expect(body).not.toHaveProperty('subtotal')
    expect((await screen.findAllByText(/1,18,000|118,000/)).length).toBeGreaterThan(0)

    await userEvent.click(screen.getByRole('tab', { name: 'Client preview' }))
    const article = await screen.findByRole('article', { name: 'Proposal PRO-2026-00001' })
    expect(within(article).getByText('Responsive website')).toBeInTheDocument()
    expect(within(article).getByText(/draft preview/i)).toBeInTheDocument()
    expect(article.textContent).not.toContain('SECRET-MARGIN')
  })
})

describe('public proposal page', () => {
  it('requires acknowledgement to accept and records the response', async () => {
    const state = { status: 'VIEWED', can_respond: true, reason: '', link_expires_at: '2026-12-24T00:00:00Z', response: null }
    const { calls } = mockApi({
      'GET /api/v1/auth/csrf/': undefined,
      'GET /api/v1/proposal-access/tok123/': { document: doc, state },
      'POST /api/v1/proposal-access/tok123/respond/': () => json({ state: { ...state, status: 'ACCEPTED', can_respond: false, reason: 'responded', response: { decision: 'ACCEPTED', decision_label: 'Accepted', responder_name: 'Ada Lovelace', created_at: '2026-11-24T10:00:00Z' } } }, 201),
    })
    renderRoute('/proposal/tok123')
    expect(await screen.findByRole('heading', { level: 1, name: 'Website rebuild' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Download PDF' })).toHaveAttribute('href', '/api/v1/proposal-access/tok123/pdf/')
    await userEvent.click(screen.getByRole('button', { name: 'Accept proposal' }))
    const dialog = await screen.findByRole('dialog', { name: 'Accept this proposal' })
    const confirm = within(dialog).getByRole('button', { name: 'Confirm acceptance' })
    expect(confirm).toBeDisabled()
    await userEvent.click(within(dialog).getByRole('checkbox'))
    await userEvent.click(confirm)
    expect(await screen.findByRole('heading', { name: 'You accepted this proposal' })).toBeInTheDocument()
    const body = JSON.parse(String(calls.find((c) => c.method === 'POST' && c.url.pathname.endsWith('/respond/'))!.init!.body))
    expect(body).toMatchObject({ decision: 'ACCEPTED', name: 'Ada Lovelace', email: 'ada@engines.test', acknowledged: true })
    expect(screen.queryByRole('button', { name: 'Accept proposal' })).not.toBeInTheDocument()
  })

  // Regression (Phase 3, T-1): the e2e journey sends a proposal straight from an inquiry, so
  // every text section is empty and there are no deliverables, phases or payment schedule.
  // The page must leave "Loading proposal" and render the document with that shape too.
  it('renders a minimal proposal (empty sections) and leaves the loading state', async () => {
    const minimal = {
      ...doc,
      title: 'Start a project: Web application',
      sections: ['project_description', 'scope_of_work', 'technical_approach', 'assumptions', 'client_responsibilities', 'timeline_summary'].map((key) => ({ key, text: '' })),
      deliverables: [],
      phases: [],
      pricing: { ...doc.pricing, taxes: [], tax_total: '0.00', total: '150000.00', payment_schedule: [] },
      terms_and_conditions: '',
    }
    const state = { status: 'VIEWED', can_respond: true, reason: '', link_expires_at: '2026-12-30T00:00:00Z', response: null }
    mockApi({ 'GET /api/v1/proposal-access/tokmin/': { document: minimal, state } })
    renderRoute('/proposal/tokmin')
    expect(await screen.findByRole('heading', { level: 1, name: 'Start a project: Web application' })).toBeInTheDocument()
    expect(screen.queryByText('Loading proposal')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Accept proposal' })).toBeEnabled()
  })

  it('shows a clear message for invalid links', async () => {
    mockApi({ 'GET /api/v1/proposal-access/bad/': json({ error: { message: 'This proposal link is invalid.', code: 'not_found' } }, 404) })
    renderRoute('/proposal/bad')
    expect(await screen.findByRole('heading', { name: 'This proposal link is not available' })).toBeInTheDocument()
  })
})
