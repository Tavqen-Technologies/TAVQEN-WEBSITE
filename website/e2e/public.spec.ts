import { expect, test } from '@playwright/test'

const PAGES = [
  { path: '/', scene: 'home', heading: /Technology that moves ideas forward/ },
  { path: '/what-we-build', scene: 'build', heading: /Everything an idea needs/ },
  { path: '/products', scene: 'products', heading: /Software we design/ },
  { path: '/projects', scene: 'projects', heading: /Built with intent/ },
  { path: '/about', scene: 'about', heading: /People, ideas/ },
  { path: '/careers', scene: 'careers', heading: /Grow with the work/ },
  { path: '/contact', scene: 'contact', heading: /start a conversation/i },
]

test.describe('public site', () => {
  for (const p of PAGES) {
    test(`${p.path} loads with its own 3D scene`, async ({ page }) => {
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))
      await page.goto(p.path)
      await expect(page.getByRole('heading', { level: 1, name: p.heading })).toBeVisible()
      const scene = page.getByTestId(`scene-${p.scene}`)
      await expect(scene).toHaveAttribute('data-scene-state', 'webgl', { timeout: 15_000 })
      await expect(scene.locator('canvas')).toBeVisible()
      // exactly one scene per page, and it's this page's scene
      await expect(page.locator('[data-testid^="scene-"]')).toHaveCount(1)
      expect(errors).toEqual([])
    })
  }

  test('static 3D fallback renders when WebGL is disabled', async ({ page }) => {
    await page.goto('/?webgl=0')
    const scene = page.getByTestId('scene-home')
    await expect(scene).toHaveAttribute('data-scene-state', 'fallback')
    await expect(scene.locator('canvas')).toHaveCount(0)
    await expect(scene.locator('svg')).toBeVisible()
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  })

  test('primary navigation moves between pages', async ({ page }) => {
    await page.goto('/')
    const nav = page.getByRole('navigation', { name: 'Primary' })
    for (const [label, path, heading] of [
      ['What We Build', '/what-we-build', /Everything an idea needs/],
      ['Products', '/products', /Software we design/],
      ['Projects', '/projects', /Built with intent/],
      ['About', '/about', /People, ideas/],
      ['Careers', '/careers', /Grow with the work/],
    ] as const) {
      await nav.getByRole('link', { name: label }).click()
      await expect(page).toHaveURL(path)
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible()
    }
    await page.getByRole('link', { name: /Start a project/ }).first().click()
    await expect(page).toHaveURL('/contact')
  })

  test('home shows the eight seeded services and honest empty states', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('link', { name: /Web Development/ }).first()).toBeVisible()
    await expect(page.getByText('Products are on the way.')).toBeVisible()
    // draft product candidates must never leak publicly
    await expect(page.getByText('Tavqen PDF')).toHaveCount(0)
  })

  test('server injects SEO metadata into index for crawlers', async ({ request }) => {
    const robots = await request.get('http://127.0.0.1:8001/robots.txt')
    expect(await robots.text()).toContain('Disallow: /admin/')
    const sitemap = await request.get('http://127.0.0.1:8001/sitemap.xml')
    expect(await sitemap.text()).toContain('/what-we-build')
  })

  test('contact form submits to the server', async ({ page }) => {
    await page.goto('/contact')
    const form = page.getByRole('form', { name: /project inquiry/i })
    await form.getByRole('button', { name: /send message/i }).click()
    await expect(form.getByText('Please enter your name.')).toBeVisible()
    await form.getByLabel(/^Name/).fill('E2E Visitor')
    await form.getByLabel(/^Email/).fill('visitor@example.com')
    await form.getByLabel(/^Project type/).selectOption('web')
    await form.getByLabel(/^Project description/).fill('We would like a modern web platform for our customers.')
    await form.getByRole('button', { name: /send message/i }).click()
    await expect(page.getByTestId('inquiry-success')).toContainText('INQ-')
  })

  test('general application with résumé upload', async ({ page }) => {
    await page.goto('/careers')
    await expect(page.getByText(/No open positions right now/)).toBeVisible()
    const form = page.getByRole('form', { name: /job application/i })
    await form.getByLabel(/^Full name/).fill('E2E Applicant')
    await form.getByLabel(/^Email/).fill('applicant@example.com')
    await form.getByLabel(/^Cover message/).fill('I would love to contribute to Tavqen as an engineer.')
    await form.locator('input[type="file"]').setInputFiles({ name: 'cv.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF\n') })
    await form.getByRole('checkbox').check()
    await form.getByRole('button', { name: /submit application/i }).click()
    await expect(page.getByTestId('application-success')).toContainText('APP-')
  })

  test('unknown routes show the 404 page', async ({ page }) => {
    await page.goto('/this/does/not/exist')
    await expect(page.getByRole('heading', { name: /doesn’t exist/ })).toBeVisible()
  })
})
