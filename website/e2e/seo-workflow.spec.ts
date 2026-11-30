import { expect, test } from '@playwright/test'

import { apiLogin, login } from './helpers'

/**
 * Phase 3: SEO team workflow on top of the existing engine.
 * Audit -> dashboard "Needs attention" -> a resolve attempt is refused while the
 * problem still exists -> task created from the finding -> worked, reviewed,
 * completed -> the finding stays open (only the audit resolves it) -> reports, links.
 */
test.describe.serial('SEO workflow', () => {
  test('dashboard, verified resolution and the task review cycle', async ({ page, request }) => {
    test.setTimeout(120_000)
    const csrf = await apiLogin(request)
    const headers = { 'X-CSRFToken': csrf, Referer: 'http://localhost:5174/' }
    expect((await request.post('/api/v1/admin/seo/audit/runs/', { headers })).ok()).toBeTruthy()

    await login(page)
    await page.goto('/admin/seo')
    await expect(page.getByRole('heading', { name: 'SEO overview' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Needs attention' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Progress' })).toBeVisible()
    await expect(page.getByText('Search Console import').first()).toBeVisible()

    // A finding cannot be marked resolved while the audit still detects it.
    await page.goto('/admin/seo/audit?code=missing_focus_keyword')
    const status = page.getByRole('combobox', { name: /Status of No target query planned on \// }).first()
    await status.selectOption('resolved')
    await expect(page.getByText(/still detects this issue/)).toBeVisible()
    await page.reload()
    await expect(page.getByRole('combobox', { name: /Status of No target query planned on \// }).first()).toHaveValue('open')

    // Create a task from the finding, work it through review.
    await page.getByRole('button', { name: 'Create task' }).first().click()
    const form = page.getByRole('dialog', { name: 'New SEO task' })
    await expect(form.getByLabel('Task')).toHaveValue(/No target query planned/)
    await form.getByLabel('Assign to').selectOption({ index: 1 })
    await form.getByRole('button', { name: 'Create task' }).click()
    await expect(page.getByText('Task created')).toBeVisible()

    await page.goto('/admin/seo/tasks')
    await page.getByRole('button', { name: /No target query planned/ }).first().click()
    const panel = page.getByRole('dialog')
    await panel.getByRole('button', { name: 'Start work' }).click()
    await expect(panel.getByText('In progress', { exact: true }).first()).toBeVisible()
    await panel.getByLabel(/Note with the status change/).fill('Focus query added to the brief')
    await panel.getByRole('button', { name: 'Send for review' }).click()
    await panel.getByRole('button', { name: 'Approve & complete' }).click()
    await expect(panel.getByText(/Completed .* reviewed by/)).toBeVisible()
    await expect(panel.getByText('Focus query added to the brief')).toBeVisible()
    // Completing the task did not resolve the audit finding.
    await expect(panel.getByText('Audit status:')).toContainText('Open')
  })

  test('reports, internal linking and search performance render real data views', async ({ page }) => {
    await login(page)
    await page.goto('/admin/seo/reports')
    await expect(page.getByRole('heading', { name: 'Audit activity in the period' })).toBeVisible()
    const csv = await page.request.get('/api/v1/admin/seo/reports/export/')
    expect(csv.status()).toBe(200)
    expect(await csv.text()).toContain('Tavqen SEO report')
    await page.goto('/admin/seo/links')
    await expect(page.getByRole('heading', { name: 'Internal linking' })).toBeVisible()
    await expect(page.getByRole('cell', { name: /Home/ }).first()).toBeVisible()
    await page.goto('/admin/seo/performance')
    await expect(page.getByText('No search performance data yet.')).toBeVisible()
  })

  test('SEO screens have no horizontal overflow on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 })
    await login(page)
    for (const route of ['seo', 'seo/audit', 'seo/tasks', 'seo/links', 'seo/reports', 'seo/performance', 'seo/pages']) {
      await page.goto(`/admin/${route}`)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await page.waitForTimeout(300)
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      expect(overflow, `/admin/${route} overflows by ${overflow}px`).toBeLessThanOrEqual(0)
    }
  })
})
