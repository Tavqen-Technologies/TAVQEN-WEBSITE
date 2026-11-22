import { expect, test } from '@playwright/test'

const ROUTES = ['/', '/what-we-build', '/products', '/projects', '/about', '/careers', '/contact', '/admin/login']
const WIDTHS = [360, 390, 768, 1024, 1440]

test('mobile navigation opens, navigates and closes', async ({ page }) => {
  await page.goto('/')
  const toggle = page.getByRole('button', { name: 'Open menu' })
  await expect(toggle).toBeVisible()
  await toggle.click()
  const menu = page.locator('#mobile-menu')
  await expect(menu).toBeVisible()
  await menu.getByRole('link', { name: /About/ }).click()
  await expect(page).toHaveURL('/about')
  await expect(menu).toBeHidden()
})

for (const width of WIDTHS) {
  test(`no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    for (const route of ROUTES) {
      await page.goto(route)
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
      await page.waitForTimeout(300)
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      expect(overflow, `${route} overflows by ${overflow}px at ${width}px`).toBeLessThanOrEqual(0)
    }
  })
}
