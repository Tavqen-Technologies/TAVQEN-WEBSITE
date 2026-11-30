import { expect, test } from '@playwright/test'

import { ADMIN, EDITOR, apiLogin, login } from './helpers'

test.describe.serial('CMS', () => {
  test('rejects bad credentials', async ({ page }) => {
    await page.goto('/admin/login')
    await page.getByLabel('Email').fill(ADMIN.email)
    await page.getByLabel('Password').fill('wrong-password')
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByRole('alert')).toContainText('Invalid email or password')
  })

  test('admin creates a product draft, which stays private, then publishes it', async ({ page, browser }) => {
    await login(page)
    const cms = page.getByRole('navigation', { name: 'CMS' })
    await cms.getByRole('button', { name: 'Products' }).click() // categories start collapsed
    await cms.getByRole('link', { name: 'Products', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Products' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Tavqen PDF' })).toBeVisible() // seeded draft candidate

    await page.getByRole('link', { name: /New product/ }).click()
    await page.getByLabel(/^Name/).fill('E2E Lens')
    await page.getByLabel('Tagline').fill('An image utility built for testing.')
    await page.getByLabel('Lifecycle status').selectOption('available')
    await page.getByRole('button', { name: 'Save draft' }).click()
    await expect(page.getByText('Product saved')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'E2E Lens' })).toBeVisible()

    // Drafts remain private for anonymous visitors
    const anon = await browser.newPage()
    await anon.goto('/products/e2e-lens')
    await expect(anon.getByRole('heading', { name: /doesn’t exist/ })).toBeVisible()
    const listRes = await anon.request.get('/api/v1/products/')
    expect(JSON.stringify(await listRes.json())).not.toContain('E2E Lens')

    // Publish → visible
    await page.getByRole('button', { name: 'Save & publish' }).click()
    await expect(page.getByText('Product published')).toBeVisible()
    await anon.goto('/products/e2e-lens')
    await expect(anon.getByRole('heading', { level: 1, name: 'E2E Lens' })).toBeVisible()
    await anon.goto('/products')
    await expect(anon.getByRole('link', { name: 'E2E Lens' })).toBeVisible()

    // Unpublish → hidden again
    await page.getByRole('button', { name: 'Unpublish' }).click()
    await expect(page.getByText('Moved to draft')).toBeVisible()
    await anon.goto('/products/e2e-lens')
    await expect(anon.getByRole('heading', { name: /doesn’t exist/ })).toBeVisible()
    await anon.close()
  })

  test('admin edits and deletes a FAQ with confirmation', async ({ page }) => {
    await login(page)
    await page.goto('/admin/faqs/new')
    await page.getByLabel(/^Question/).fill('Is this an E2E question?')
    await page.getByLabel(/^Answer/).fill('Yes.')
    await page.getByRole('button', { name: 'Create & publish' }).click()
    await expect(page.getByText('FAQ published')).toBeVisible()
    await page.goto('/contact')
    await expect(page.getByRole('button', { name: 'Is this an E2E question?' })).toBeVisible()

    await page.goto('/admin/faqs')
    const row = page.getByRole('row', { name: /Is this an E2E question/ })
    await row.getByRole('button', { name: 'Delete' }).click()
    await expect(page.getByRole('dialog')).toContainText('cannot be undone')
    await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
    await expect(page.getByText('FAQ deleted')).toBeVisible()
    await expect(page.getByRole('row', { name: /Is this an E2E question/ })).toHaveCount(0)
  })

  test('admin sees inquiries and updates status', async ({ page, request }) => {
    const csrf = await apiLogin(request) // ensure at least one inquiry exists
    void csrf
    await request.post('/api/v1/inquiries/', {
      data: { inquiry_type: 'general', name: 'Inbox Test', email: 'inbox@example.com', description: 'Testing the inquiries inbox end to end.', preferred_contact: 'email' },
    })
    await login(page)
    await page.goto('/admin/inquiries')
    await page.getByRole('link', { name: /Inbox Test/ }).first().click()
    await expect(page.getByText('Testing the inquiries inbox end to end.')).toBeVisible()
    await page.getByLabel('Status').selectOption('in_progress')
    await page.getByLabel('Internal notes').fill('Replied by email.')
    await page.getByRole('button', { name: 'Save changes' }).click()
    await expect(page.getByText('Saved', { exact: true })).toBeVisible()
  })

  test('editor permissions are enforced in UI and API', async ({ page, request }) => {
    await login(page, EDITOR)
    const nav = page.getByRole('navigation', { name: 'CMS' })
    await nav.getByRole('button', { name: 'Inbox & careers' }).click()
    await nav.getByRole('button', { name: 'System' }).click()
    await expect(nav.getByRole('link', { name: 'Job openings' })).toBeVisible() // category open, item hidden
    await expect(nav.getByRole('link', { name: 'Inquiries' })).toHaveCount(0)
    await expect(nav.getByRole('link', { name: 'Staff & permissions' })).toHaveCount(0)
    await page.goto('/admin/inquiries')
    await expect(page.getByText(/don’t have access/)).toBeVisible()

    await page.goto('/admin/projects/new')
    await expect(page.getByRole('button', { name: /publish/i })).toHaveCount(0)
    await page.getByLabel(/^Title/).fill('Editor Draft Project')
    await page.getByRole('button', { name: 'Save draft' }).click()
    await expect(page.getByText('Project saved')).toBeVisible()

    // Server-side enforcement, independent of the UI
    const csrf = await apiLogin(request, EDITOR)
    const headers = { 'X-CSRFToken': csrf, Referer: 'http://localhost:5174/' }
    expect((await request.get('/api/v1/admin/inquiries/')).status()).toBe(403)
    expect((await request.get('/api/v1/admin/users/')).status()).toBe(403)
    const created = await request.post('/api/v1/admin/projects/', { data: { title: 'Sneaky', status: 'published' }, headers })
    expect(created.status()).toBe(403)
    const list = await (await request.get('/api/v1/admin/projects/?search=Editor')).json()
    const id = list.results[0].id
    expect((await request.post(`/api/v1/admin/projects/${id}/publish/`, { headers })).status()).toBe(403)
    expect((await request.delete(`/api/v1/admin/projects/${id}/`, { headers })).status()).toBe(403)
  })

  test('super admin can open user management and media library', async ({ page }) => {
    await login(page)
    await page.goto('/admin/users')
    await expect(page.getByRole('cell', { name: new RegExp(EDITOR.email) })).toBeVisible()
    await page.goto('/admin/media')
    await page.locator('input[type="file"]').setInputFiles({
      name: 'pixel.png',
      mimeType: 'image/png',
      buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'),
    })
    await expect(page.getByText('1 image uploaded')).toBeVisible()
    await expect(page.getByText('Missing alt text').first()).toBeVisible()
  })
})
