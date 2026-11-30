import { expect, test, type APIRequestContext } from '@playwright/test'

import { apiLogin } from './helpers'

/**
 * Phase 2 end to end: staff set up an organization, project, document, update,
 * approval and invoice; the client accepts the invitation and works through the
 * portal (dashboard, project, approval rounds, support with reopen, invoice PDF,
 * activity); a client of another organization cannot reach any of it.
 * Runs against the isolated e2e backend (no SMTP), so invitation links are returned to staff.
 */
const A = '/api/v1/admin/clients'
const C = '/api/v1/client'
const PASSWORD = 'Client-Portal-Pass-42!'
const PDF = Buffer.from('%PDF-1.4\n% e2e test document\n')
const today = new Date()
const day = (offset: number) => new Date(today.getTime() + offset * 86400000).toISOString().slice(0, 10)

function staff(request: APIRequestContext, csrf: string) {
  const headers = { 'X-CSRFToken': csrf, Referer: 'http://localhost:5174/' }
  return {
    post: async (url: string, data: unknown = {}) => {
      const res = await request.post(url, { data, headers })
      expect(res.ok(), `${url}: ${await res.text()}`).toBeTruthy()
      return res.json()
    },
    patch: async (url: string, data: unknown) => {
      const res = await request.patch(url, { data, headers })
      expect(res.ok(), `${url}: ${await res.text()}`).toBeTruthy()
      return res.json()
    },
    upload: async (data: Record<string, string>) => {
      const res = await request.post(`${A}/documents/`, { multipart: { ...data, file: { name: 'design.pdf', mimeType: 'application/pdf', buffer: PDF } }, headers })
      expect(res.ok(), await res.text()).toBeTruthy()
      return res.json()
    },
  }
}

async function setupOrganization(api: ReturnType<typeof staff>, name: string, owner: string) {
  const org = await api.post(`${A}/organizations/`, { organization_name: name, primary_contact_name: 'Owner', primary_contact_email: owner })
  await api.post(`${A}/organizations/${org.id}/approve/`)
  const inv = await api.post(`${A}/invitations/`, { organization: org.id, email: owner, invited_role: 'MEMBER' })
  expect(inv.manual_link, 'without SMTP the link is returned to staff').toBeTruthy()
  return { org, link: new URL(inv.manual_link).pathname }
}

test.describe.serial('Client portal', () => {
  const stamp = Date.now()
  const ownerEmail = `owner-${stamp}@example.com`
  const otherEmail = `other-${stamp}@example.com`
  let projectId = 0
  let approvalId = 0
  let invoiceId = 0
  let link = ''
  let otherLink = ''

  test('staff prepare an engagement', async ({ request }) => {
    const api = staff(request, await apiLogin(request))
    const first = await setupOrganization(api, `Harbor Freight ${stamp}`, ownerEmail)
    link = first.link
    otherLink = (await setupOrganization(api, `Other Org ${stamp}`, otherEmail)).link
    const orgId = first.org.id
    const project = await api.post(`${A}/projects/`, {
      organization: orgId, project_name: 'Dispatch Platform', visibility: 'CLIENT', project_status: 'IN_PROGRESS',
      start_date: day(-30), estimated_end_date: day(60), description: 'Dispatcher web app.',
    })
    projectId = project.id
    await api.post(`${A}/milestones/`, { project: projectId, title: 'Discovery', status: 'COMPLETED', display_order: 1 })
    await api.post(`${A}/milestones/`, { project: projectId, title: 'Dashboard build', status: 'IN_PROGRESS', due_date: day(-2), display_order: 2 })
    const doc = await api.upload({ organization: String(orgId), project: String(projectId), title: 'Homepage design', category: 'DESIGN', visibility: 'PROJECT' })
    await api.upload({ organization: String(orgId), title: 'Internal estimate', category: 'OTHER', visibility: 'STAFF' })
    const update = await api.post(`${A}/updates/`, { project: projectId, title: 'Designs ready', message: 'The homepage design is ready.', documents: [doc.id] })
    await api.post(`${A}/updates/${update.id}/publish/`)
    approvalId = (await api.post(`${A}/approvals/`, { project: projectId, title: 'Approve homepage design', approval_type: 'DESIGN', document: doc.id, due_date: day(3) })).id
    const invoice = await api.post(`${A}/invoices/`, {
      organization: orgId, project: projectId, currency: 'USD', subtotal: '1000.00', tax_amount: '100.00', issue_date: day(-20), due_date: day(-5),
      payment_instructions: 'Bank transfer to Tavqen. Quote the invoice number.', internal_notes: 'E2E-INTERNAL-NOTE',
    })
    invoiceId = invoice.id
    await api.post(`${A}/invoices/${invoiceId}/issue/`)
    await api.post(`${A}/invoices/${invoiceId}/payments/`, { amount: '400.00', payment_date: day(0), payment_method: 'BANK_TRANSFER', transaction_reference: 'UTR-1' })
  })

  test('the client accepts the invitation and sees real work on the dashboard', async ({ page }) => {
    await page.goto(link)
    await page.getByLabel('First name').fill('Olivia')
    await page.getByLabel('Create a password').fill(PASSWORD)
    await page.getByLabel('Confirm password').fill(PASSWORD)
    await page.getByRole('checkbox').check()
    await page.getByRole('button', { name: 'Create my account' }).click()
    await expect(page).toHaveURL(/\/client\/dashboard/)
    await expect(page.getByRole('heading', { name: /Olivia/ })).toBeVisible()

    const attention = page.locator('section', { has: page.getByRole('heading', { name: 'Needs your attention' }) })
    await expect(attention.getByText('Approve homepage design')).toBeVisible()
    await expect(attention.getByText('5 days overdue')).toBeVisible() // the invoice
    await expect(page.getByText('$700.00').first()).toBeVisible() // outstanding balance = 1100 - 400
    await expect(page.getByText('1 delayed')).toBeVisible()
    await expect(page.getByText('Internal estimate')).toHaveCount(0)
  })

  test('project page shows the timeline, delays and the update attachment', async ({ page }) => {
    await clientLogin(page, ownerEmail)
    await page.goto(`/client/projects/${projectId}`)
    await expect(page.getByRole('heading', { name: 'Dispatch Platform' })).toBeVisible()
    await expect(page.getByText(/Delayed — was due/)).toBeVisible()
    const updates = page.locator('section', { has: page.getByRole('heading', { name: 'Project updates' }) })
    await expect(updates.getByRole('link', { name: /Homepage design/ })).toBeVisible()
  })

  test('approval: request changes, staff resubmit, client approves, history is kept', async ({ page, request }) => {
    await clientLogin(page, ownerEmail)
    await page.goto(`/client/approvals?focus=${approvalId}`)
    await page.getByRole('button', { name: 'Request changes' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('What needs to change?').fill('Make the logo bigger')
    await dialog.getByRole('button', { name: 'Request changes' }).click()
    await expect(page.getByText('Changes requested', { exact: true }).first()).toBeVisible()

    const api = staff(request, await apiLogin(request))
    await api.post(`${A}/approvals/${approvalId}/resubmit/`, { message: 'Logo enlarged' })

    await page.goto(`/client/approvals?focus=${approvalId}`)
    await expect(page.getByText(/· Revision 2/)).toBeVisible()
    await page.getByRole('button', { name: 'Approve', exact: true }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Approve' }).click()
    await page.getByRole('button', { name: 'All', exact: true }).click()
    const card = page.locator(`#approval-${approvalId}`)
    await expect(card.getByText('“Make the logo bigger”')).toBeVisible()
    await expect(card.getByText('Approved', { exact: true }).first()).toBeVisible()
  })

  test('support: open with attachment, staff reply, close and reopen', async ({ page, request }) => {
    await clientLogin(page, ownerEmail)
    await page.goto('/client/support?new=1')
    await page.getByLabel('Subject').fill('Login problem')
    await page.getByLabel('How can we help?').fill('Users cannot sign in since this morning.')
    await page.locator('#tk-files').setInputFiles({ name: 'screenshot.pdf', mimeType: 'application/pdf', buffer: PDF })
    await expect(page.getByText('screenshot.pdf')).toBeVisible()
    await page.getByRole('button', { name: 'Send request' }).click()
    await expect(page).toHaveURL(/\/client\/support\/\d+/)
    const ticketId = page.url().split('/').pop()

    const api = staff(request, await apiLogin(request))
    await api.post(`${A}/support/${ticketId}/reply/`, { message: 'Internal: check the auth service', is_internal: true })
    await api.post(`${A}/support/${ticketId}/reply/`, { message: 'Fixed - please try again.' })

    await page.reload()
    await expect(page.getByText('Fixed - please try again.')).toBeVisible()
    await expect(page.getByText('Internal: check the auth service')).toHaveCount(0)
    await page.getByRole('button', { name: 'Close request' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Close request' }).click()
    await expect(page.getByText('This request is closed.')).toBeVisible()
    await page.getByRole('button', { name: 'Reopen request' }).click()
    await page.getByRole('dialog').getByLabel('What still needs attention?').fill('Still failing for two users.')
    await page.getByRole('dialog').getByRole('button', { name: 'Reopen request' }).click()
    await expect(page.getByText('Still failing for two users.')).toBeVisible()
    await expect(page.getByText('Waiting for Tavqen').first()).toBeVisible()
  })

  test('invoice detail with payments, instructions and a PDF download', async ({ page }) => {
    await clientLogin(page, ownerEmail)
    await page.goto('/client/invoices')
    await page.getByRole('link', { name: /INV-/ }).first().click()
    await expect(page.getByText('Bank transfer to Tavqen. Quote the invoice number.')).toBeVisible()
    await expect(page.getByText('UTR-1')).toBeVisible()
    await expect(page.getByText(/This invoice was due on/)).toBeVisible()
    await expect(page.getByText('E2E-INTERNAL-NOTE')).toHaveCount(0)
    const pdf = await page.request.get(`${C}/invoices/${invoiceId}/pdf/`)
    expect(pdf.status()).toBe(200)
    expect(pdf.headers()['content-type']).toContain('application/pdf')
    expect((await pdf.body()).subarray(0, 4).toString()).toBe('%PDF')
  })

  test('activity and notifications reflect what happened', async ({ page }) => {
    await clientLogin(page, ownerEmail)
    await page.goto('/client/activity')
    await expect(page.getByText('Payment recorded').first()).toBeVisible()
    await expect(page.getByText(/Approved by Olivia/)).toBeVisible()
    await page.goto('/client/notifications')
    await expect(page.getByText(/Approval requested/).first()).toBeVisible()
    await page.getByRole('button', { name: 'Mark all as read' }).click()
    await expect(page.getByRole('button', { name: 'Mark all as read' })).toBeDisabled()
  })

  test('another organization cannot reach any of it', async ({ page }) => {
    await page.goto(otherLink)
    await page.getByLabel('First name').fill('Oscar')
    await page.getByLabel('Create a password').fill(PASSWORD)
    await page.getByLabel('Confirm password').fill(PASSWORD)
    await page.getByRole('checkbox').check()
    await page.getByRole('button', { name: 'Create my account' }).click()
    await expect(page).toHaveURL(/\/client\/dashboard/)
    for (const url of [`${C}/projects/${projectId}/`, `${C}/approvals/${approvalId}/`, `${C}/invoices/${invoiceId}/`, `${C}/invoices/${invoiceId}/pdf/`, `${C}/activity/?project=${projectId}`]) {
      expect((await page.request.get(url)).status(), url).toBe(404)
    }
    await expect(page.getByText('Dispatch Platform')).toHaveCount(0)
  })

  test('portal pages have no horizontal overflow on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 })
    await clientLogin(page, ownerEmail)
    for (const route of ['dashboard', 'projects', `projects/${projectId}`, 'approvals', 'documents', 'support', 'invoices', `invoices/${invoiceId}`, 'activity', 'organization', 'organization/members', 'notifications']) {
      await page.goto(`/client/${route}`)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await page.waitForTimeout(200)
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      expect(overflow, `/client/${route} overflows by ${overflow}px`).toBeLessThanOrEqual(0)
    }
  })
})

async function clientLogin(page: import('@playwright/test').Page, email: string) {
  await page.goto('/client/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByRole('button', { name: /sign in/i }).click()
  await expect(page).toHaveURL(/\/client\/dashboard/)
}
