import { expect, test } from '@playwright/test'

const PAGES = [
  { path: '/', heading: /Technology that moves ideas forward/ },
  { path: '/what-we-build', heading: /Everything an idea needs/ },
  { path: '/products', heading: /Software we design/ },
  { path: '/projects', heading: /Built with intent/ },
  { path: '/about', heading: /People, ideas/ },
  { path: '/careers', heading: /Grow with the work/ },
  { path: '/contact', heading: /start a conversation/i },
]

test.describe('public site', () => {
  for (const p of PAGES) {
    test(`${p.path} renders the redesign without errors`, async ({ page }) => {
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))
      await page.goto(p.path)
      await expect(page.getByRole('heading', { level: 1, name: p.heading })).toBeVisible()
      await expect(page.locator('.tq-site')).toHaveCount(1)
      // Phase 3: WebGL scenes are no longer mounted on public pages.
      await expect(page.locator('[data-testid^="scene-"]')).toHaveCount(0)
      expect(errors).toEqual([])
    })
  }

  test('primary navigation moves between pages', async ({ page }) => {
    await page.goto('/')
    const nav = page.getByRole('navigation', { name: 'Primary' })
    for (const [label, path, heading] of [
      ['Company', '/about', /People, ideas/],
      ['Services', '/what-we-build', /Everything an idea needs/],
      ['Products', '/products', /Software we design/],
      ['Our Work', '/projects', /Built with intent/],
      ['Careers', '/careers', /Grow with the work/],
    ] as const) {
      await nav.getByRole('link', { name: label, exact: true }).click()
      await expect(page).toHaveURL(path)
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible()
    }
    await page.getByRole('link', { name: /Start a Project/ }).first().click()
    await expect(page).toHaveURL('/contact')
  })

  test('service cards open the service detail page', async ({ page }) => {
    await page.goto('/what-we-build')
    await page.getByRole('link', { name: /Explore Web Development/ }).first().click()
    await expect(page).toHaveURL('/what-we-build/web-development')
    await expect(page.getByRole('heading', { level: 1, name: 'Web Development' })).toBeVisible()
    await page.goto('/what-we-build/not-a-service')
    await expect(page.getByRole('heading', { name: /doesn’t exist/ })).toBeVisible()
  })

  test('home shows the seeded services and honest empty states', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Web Development' }).first()).toBeVisible()
    await expect(page.getByText('Our first products will be listed here as they are announced.')).toBeVisible()
    // draft product candidates must never leak publicly
    await expect(page.getByText('Tavqen PDF')).toHaveCount(0)
  })

  test('server injects SEO metadata, sitemap and design redirects', async ({ request }) => {
    const robots = await request.get('http://127.0.0.1:8001/robots.txt')
    expect(await robots.text()).toContain('Disallow: /admin/')
    const sitemap = await request.get('http://127.0.0.1:8001/sitemap.xml')
    const xml = await sitemap.text()
    expect(xml).toContain('/what-we-build')
    expect(xml).toContain('/what-we-build/web-development')
    const detail = await request.get('http://127.0.0.1:8001/what-we-build/web-development')
    expect(detail.status()).toBe(200)
    expect(await detail.text()).toContain('Web Development | Tavqen Technology</title>')
    for (const [from, to] of [['/services', '/what-we-build'], ['/our-work', '/projects'], ['/company', '/about'], ['/start-a-project', '/contact']]) {
      const res = await request.get(`http://127.0.0.1:8001${from}`, { maxRedirects: 0 })
      expect(res.status(), from).toBe(301)
      expect(res.headers()['location'], from).toContain(to)
    }
  })

  test('contact form submits multiple services to the server', async ({ page }) => {
    await page.goto('/contact')
    const form = page.getByRole('form', { name: /project inquiry/i })
    await form.getByRole('button', { name: /send message/i }).click()
    await expect(form.getByText('Please enter your name.')).toBeVisible()
    await expect(form.getByText('Select at least one service.')).toBeVisible()
    await form.getByLabel(/^Name/).fill('E2E Visitor')
    await form.getByLabel(/^Email/).fill('visitor@example.com')
    await form.getByText('Web application', { exact: true }).click()
    await form.getByText('AI solutions & automation', { exact: true }).click()
    await form.getByLabel(/^Project description/).fill('We would like a modern web platform with AI-assisted support.')
    await form.getByRole('button', { name: /send message/i }).click()
    await expect(page.getByTestId('inquiry-success')).toContainText('INQ-')
  })

  test('general application with résumé upload and consent', async ({ page }) => {
    await page.goto('/careers')
    await expect(page.getByText(/No open positions right now/)).toBeVisible()
    const form = page.getByRole('form', { name: /job application/i })
    await form.getByLabel(/^Full name/).fill('E2E Applicant')
    await form.getByLabel(/^Email/).fill('applicant@example.com')
    await form.getByLabel(/^Cover message/).fill('I would love to contribute to Tavqen as an engineer.')
    await form.locator('input[type="file"]').setInputFiles({ name: 'cv.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF\n') })
    await form.getByRole('button', { name: /submit application/i }).click()
    await expect(form.getByText('Please confirm we may process your application.')).toBeVisible()
    await form.getByRole('checkbox').check()
    await form.getByRole('button', { name: /submit application/i }).click()
    await expect(page.getByTestId('application-success')).toContainText('APP-')
  })

  test('unknown routes show the 404 page', async ({ page }) => {
    await page.goto('/this/does/not/exist')
    await expect(page.getByRole('heading', { name: /doesn’t exist/ })).toBeVisible()
  })
})
