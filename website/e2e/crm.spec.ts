import { expect, test } from '@playwright/test'

import { EDITOR, apiLogin, login } from './helpers'

/**
 * Phase 1 end to end: website inquiry -> CRM lead -> activity + follow-up ->
 * proposal (draft, review, approve, send) -> client opens the secure link and
 * accepts -> lead is Won, with no client account or organization created.
 * Runs against the isolated e2e backend (no SMTP), so the link is shown to staff.
 */
test.describe.serial('Sales: CRM and proposals', () => {
  const visitor = `e2e-${Date.now()}@example.com`

  test('a website inquiry becomes a lead that staff work through to a sent proposal, which the client accepts', async ({ page, request }) => {
    test.setTimeout(180_000) // one long journey through many screens
    // 1. A visitor submits the public inquiry form (API used for speed; the form itself is covered in public.spec).
    const res = await request.post('/api/v1/inquiries/', {
      data: { inquiry_type: 'project', name: 'Erin Example', email: visitor, company: 'Example Labs', project_type: 'web', description: 'We need a new website with a customer area.', website: '' },
    })
    expect(res.status()).toBe(201)
    const { reference } = await res.json()

    // 2. Staff see the lead.
    await login(page)
    const cms = page.getByRole('navigation', { name: 'CMS' })
    await cms.getByRole('button', { name: 'Sales' }).click() // categories start collapsed
    await cms.getByRole('link', { name: 'Leads', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Leads' })).toBeVisible()
    await page.getByLabel('Search leads').fill(visitor)
    await page.getByRole('link', { name: 'Erin Example' }).click()
    await expect(page.getByRole('heading', { name: 'Erin Example' })).toBeVisible()
    await expect(page.getByText(`Website contact form (${reference})`)).toBeVisible()

    // 3. Record a call, qualify, schedule a follow-up.
    await page.getByRole('tab', { name: 'Activity timeline' }).click()
    await page.getByLabel('Type').selectOption('CALL')
    await page.getByLabel('Summary').fill('Discovery call')
    await page.getByRole('button', { name: 'Add to timeline' }).click()
    await expect(page.getByText('Discovery call')).toBeVisible()

    for (const to of ['Contacted', 'Qualified']) {
      await page.getByRole('button', { name: 'Change status' }).click()
      const dialog = page.getByRole('dialog', { name: 'Change status' })
      await dialog.getByLabel('New status').selectOption({ label: to })
      await dialog.getByRole('button', { name: 'Save' }).click()
      await expect(page.getByText(`Status changed to ${to}`)).toBeVisible()
    }

    await page.getByRole('tab', { name: 'Follow-ups' }).click()
    await page.getByRole('button', { name: 'Schedule follow-up' }).click()
    const fu = page.getByRole('dialog', { name: 'Schedule a follow-up' })
    await fu.getByLabel('What needs to happen').fill('Send the proposal')
    await fu.getByRole('button', { name: 'Save' }).click()
    await expect(page.getByText('Follow-up scheduled')).toBeVisible()

    // 4. Create and prepare a proposal.
    await page.getByRole('button', { name: 'New proposal' }).first().click()
    await page.getByRole('dialog', { name: 'New proposal' }).getByRole('button', { name: 'Create draft' }).click()
    await expect(page.getByRole('tab', { name: 'Edit draft' })).toBeVisible()
    await page.getByRole('button', { name: 'Add item' }).click()
    await page.getByLabel('Item 1 name').fill('Website design and build')
    await page.getByRole('textbox', { name: 'Unit price' }).fill('150000')
    await page.getByRole('button', { name: 'Add payment' }).click()
    await page.getByLabel('Payment 1 description').fill('Full payment')
    await page.getByLabel('Payment 1 percent').fill('100')
    await page.getByRole('button', { name: 'Save draft' }).first().click()
    await expect(page.getByText('Draft saved')).toBeVisible()
    await expect(page.getByLabel('Totals (last saved)')).toContainText(/1,?50,000/)

    await page.getByRole('tab', { name: 'Client preview' }).click()
    await expect(page.getByRole('article')).toContainText('Website design and build')

    await page.getByRole('button', { name: 'Submit for review' }).click()
    await page.getByRole('button', { name: 'Submit', exact: true }).click()
    await expect(page.getByText('Proposal is now internal review')).toBeVisible()
    await page.getByRole('button', { name: 'Approve to send' }).click()
    await page.getByRole('button', { name: 'Approve', exact: true }).click()
    await expect(page.getByText('Proposal is now approved to send')).toBeVisible()

    // 5. Send (no SMTP in e2e: the personal link is shown to staff once).
    await page.getByRole('button', { name: 'Send to client' }).click()
    const send = page.getByRole('dialog', { name: 'Send proposal to the client' })
    await send.getByRole('checkbox').check()
    await send.getByRole('button', { name: 'Send proposal' }).click()
    const result = page.getByRole('dialog', { name: 'Proposal ready to share' })
    await expect(result).toContainText('Email is not configured')
    const link = await result.getByLabel('Proposal link').inputValue()
    expect(link).toMatch(/\/proposal\/[A-Za-z0-9_-]{40,}$/)
    await result.getByRole('button', { name: 'Done' }).click()
    await expect(page.getByText('Sent', { exact: true })).toBeVisible()

    // 6. The client opens the link without an account and accepts. Same browser tab with the
    //    session cookies cleared, so the visit is genuinely anonymous.
    const proposalId = Number(page.url().split('/').pop())
    await page.context().clearCookies()
    expect((await page.request.get('/api/v1/admin/crm/leads/')).status()).toBe(403) // really signed out
    await page.goto(new URL(link).pathname)
    await expect(page.getByRole('heading', { level: 1, name: /Start a project/ })).toBeVisible({ timeout: 30_000 })
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
    await expect(page.getByText('Ann').or(page.getByText('internal'))).toHaveCount(0)
    await page.getByRole('button', { name: 'Accept proposal' }).click()
    const accept = page.getByRole('dialog', { name: 'Accept this proposal' })
    await accept.getByRole('checkbox').check()
    await accept.getByRole('button', { name: 'Confirm acceptance' }).click()
    await expect(page.getByRole('heading', { name: 'You accepted this proposal' })).toBeVisible()
    const pdf = await page.request.get(new URL(link).pathname.replace('/proposal/', '/api/v1/proposal-access/') + '/pdf/')
    expect(pdf.headers()['content-type']).toBe('application/pdf')

    // 7. The outcome, checked as staff through an authenticated API client: proposal accepted,
    //    lead won automatically, and nothing created in the Client Portal (onboarding stays manual).
    await apiLogin(request)
    const detail = await (await request.get(`/api/v1/admin/proposals/proposals/${proposalId}/`)).json()
    expect(detail.status).toBe('ACCEPTED')
    expect(detail.versions[0].response).toMatchObject({ decision: 'ACCEPTED', responder_name: 'Erin Example' })
    expect(JSON.stringify(detail.links)).not.toContain('token')
    const lead = await (await request.get(`/api/v1/admin/crm/leads/${detail.lead.id}/`)).json()
    expect(lead.status).toBe('WON')
    expect(lead.organization).toBeNull()
    const orgs = await request.get('/api/v1/admin/clients/organizations/', { params: { search: 'Example Labs' } })
    expect((await orgs.json()).count).toBe(0)
    const invites = await request.get('/api/v1/admin/clients/invitations/', { params: { search: visitor } })
    expect((await invites.json()).count).toBe(0)
  })

  test('editors cannot see or use the Sales section', async ({ page }) => {
    await login(page, EDITOR)
    await expect(page.getByRole('navigation', { name: 'CMS' }).getByRole('link', { name: 'Leads', exact: true })).toHaveCount(0)
    await page.goto('/admin/crm/leads')
    await expect(page.getByRole('heading', { name: /don’t have access/ })).toBeVisible()
    expect((await page.request.get('/api/v1/admin/crm/leads/')).status()).toBe(403)
  })
})
