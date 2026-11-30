import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { needFor } from '../admin/access'
import { can } from '../admin/auth'
import { ADMIN_GRANTS } from './grants'
import { mockApi, paginated, renderRoute } from './utils'

const SALES = [
  'leads.view', 'leads.create', 'leads.edit', 'proposals.view', 'proposals.create', 'proposals.edit', 'proposals.delete', 'proposals.send',
  'proposal_templates.view', 'proposal_templates.create', 'proposal_templates.edit', 'proposal_templates.delete', 'proposal_settings.manage_settings',
  'client_organizations.view', 'client_users.view', 'client_invitations.view', 'client_projects.view', 'client_documents.view',
  'client_approvals.view', 'client_invoices.view', 'inquiries.view', 'services.view', 'products.view', 'projects.view', 'site_settings.view',
]
const SEO = ['seo.view', 'seo.edit', 'seo.publish', 'seo.export', 'seo.manage_settings', 'pages.view', 'services.view', 'site_settings.view']

const me = (role: string, grants: string[]) => ({ id: 7, email: 'staff@example.com', first_name: 'Sam', last_name: '', role, role_label: role, grants, permissions: {}, last_login: null })
const dashboard = { counts: {}, recent_activity: [], can_view_submissions: false }

async function sidebar(role: string, grants: string[]) {
  mockApi({ 'GET /api/v1/auth/me/': me(role, grants), 'GET /api/v1/auth/csrf/': undefined, 'GET /api/v1/admin/dashboard/': dashboard })
  renderRoute('/admin')
  return screen.findByRole('navigation', { name: 'CMS' })
}

const categories = (nav: HTMLElement) => within(nav).getAllByRole('button').map((b) => b.textContent)

describe('permission helpers', () => {
  it('maps screens (and their sub-pages) to permissions', () => {
    expect(needFor('/admin/crm/leads/12')).toBe('leads.view')
    expect(needFor('/admin/products/new')).toBe('products.view')
    expect(needFor('/admin/account')).toBeUndefined()
    expect(can({ grants: ['a.view'] }, ['b.view', 'a.view'])).toBe(true)
    expect(can({ grants: [] }, 'a.view')).toBe(false)
    expect(can(null, undefined)).toBe(true)
  })
})

describe('sidebar follows permissions, not teams', () => {
  it('shows a sales team member Sales and the relevant Client Portal links only', async () => {
    const nav = await sidebar('SALES_TEAM', SALES)
    expect(categories(nav)).toEqual(['Overview', 'Website content', 'Products', 'Portfolio', 'Inbox & careers', 'Sales', 'Client Portal', 'System'])
    await userEvent.click(within(nav).getByRole('button', { name: 'Client Portal' }))
    expect(within(nav).getByRole('link', { name: 'Organizations' })).toBeInTheDocument()
    expect(within(nav).queryByRole('link', { name: 'Support tickets' })).not.toBeInTheDocument()
    expect(within(nav).queryByRole('link', { name: 'Client activity' })).not.toBeInTheDocument()
    await userEvent.click(within(nav).getByRole('button', { name: 'System' }))
    expect(within(nav).getByRole('link', { name: 'Site settings' })).toBeInTheDocument()
    expect(within(nav).queryByRole('link', { name: 'Audit log' })).not.toBeInTheDocument()
    expect(within(nav).queryByRole('link', { name: 'Staff & permissions' })).not.toBeInTheDocument()
  })

  it('shows an SEO team member the SEO workspace but no Sales or Client Portal', async () => {
    const nav = await sidebar('SEO_TEAM', SEO)
    expect(categories(nav)).not.toContain('Sales')
    expect(categories(nav)).not.toContain('Client Portal')
    await userEvent.click(within(nav).getByRole('button', { name: 'SEO' }))
    expect(within(nav).getByRole('link', { name: 'SEO settings' })).toBeInTheDocument()
  })

  it('surfaces an individually granted link inside another team’s category', async () => {
    const nav = await sidebar('SEO_TEAM', [...SEO, 'leads.view'])
    await userEvent.click(within(nav).getByRole('button', { name: 'Sales' }))
    expect(within(nav).getByRole('link', { name: 'Leads' })).toBeInTheDocument()
    expect(within(nav).queryByRole('link', { name: 'Proposals' })).not.toBeInTheDocument()
  })

  it('refuses a screen the user cannot open, even by URL', async () => {
    mockApi({ 'GET /api/v1/auth/me/': me('SEO_TEAM', SEO), 'GET /api/v1/auth/csrf/': undefined })
    renderRoute('/admin/clients/invoices')
    expect(await screen.findByRole('heading', { name: /don’t have access/ })).toBeInTheDocument()
  })
})

describe('staff & permissions screen', () => {
  const catalogue = {
    categories: [
      { key: 'sales', label: 'Sales', resources: [{ key: 'proposals', label: 'Proposals', help: '', actions: [
        { code: 'proposals.view', action: 'view', label: 'View', grantable: true },
        { code: 'proposals.approve', action: 'approve', label: 'Approve', grantable: true },
      ] }] },
      { key: 'system', label: 'System', resources: [{ key: 'users', label: 'Staff & permissions', help: '', actions: [
        { code: 'users.manage', action: 'manage', label: 'Manage', grantable: false },
      ] }] },
    ],
    role_defaults: { SALES_TEAM: ['proposals.view'], ADMIN: ['proposals.view', 'proposals.approve', 'users.manage'] },
    roles: [{ value: 'ADMIN', label: 'Admin' }, { value: 'SALES_TEAM', label: 'Sales team' }],
  }
  const sam = { id: 9, email: 'sam@example.com', first_name: 'Sam', last_name: '', role: 'SALES_TEAM', role_label: 'Sales team', is_active: true,
    extra_permissions: [], effective_permissions: ['proposals.view'], last_login: null, date_joined: '2026-01-01T00:00:00Z' }

  it('grants an extra permission; role permissions and non-grantable ones are locked', async () => {
    const { calls } = mockApi({
      'GET /api/v1/auth/me/': { ...me('ADMIN', ADMIN_GRANTS), id: 1 },
      'GET /api/v1/auth/csrf/': undefined,
      'GET /api/v1/admin/users/catalogue/': catalogue,
      'GET /api/v1/admin/users/': paginated([sam]),
      'PATCH /api/v1/admin/users/9/': { ...sam, extra_permissions: ['proposals.approve'] },
    })
    renderRoute('/admin/users')
    expect(await screen.findByRole('heading', { name: 'Staff & permissions' })).toBeInTheDocument()
    await userEvent.click(await screen.findByRole('button', { name: 'Edit' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('checkbox', { name: /View/ })).toBeChecked()
    expect(within(dialog).getByRole('checkbox', { name: /View/ })).toBeDisabled() // from the role
    expect(within(dialog).getByRole('checkbox', { name: /Manage/ })).toBeDisabled() // never grantable
    await userEvent.click(within(dialog).getByRole('checkbox', { name: /Approve/ }))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    const patch = calls.find((c) => c.method === 'PATCH')
    expect(JSON.parse(String(patch?.init?.body)).extra_permissions).toEqual(['proposals.approve'])
  })
})
