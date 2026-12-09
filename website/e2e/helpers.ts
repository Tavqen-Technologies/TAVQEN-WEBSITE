import { expect, type APIRequestContext, type Page } from '@playwright/test'

export const ADMIN = { email: 'e2e-admin@example.com', password: 'E2e-Super-Admin-Pass-1' }
export const EDITOR = { email: 'e2e-editor@example.com', password: 'E2e-Editor-Pass-1' }

export async function login(page: Page, who = ADMIN) {
  await page.goto('/admin/login')
  await page.getByLabel('Email').fill(who.email)
  await page.getByLabel('Password').fill(who.password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: /Welcome/ })).toBeVisible()
}

/** Log a fresh API client in (session + CSRF) for setting up data. */
export async function apiLogin(request: APIRequestContext, who = ADMIN) {
  await request.get('/api/v1/auth/csrf/')
  const state = await request.storageState()
  const csrf = state.cookies.find((c) => c.name === 'csrftoken')?.value ?? ''
  const res = await request.post('/api/v1/auth/login/', { data: who, headers: { 'X-CSRFToken': csrf, Referer: 'http://localhost:5174/' } })
  expect(res.ok()).toBeTruthy()
  const after = await request.storageState()
  return after.cookies.find((c) => c.name === 'csrftoken')?.value ?? ''
}

/**
 * Software WebGL for specs that assert real 3D canvases. Opt-in only (see
 * playwright.config.ts): forcing it globally stalled unrelated pages for minutes.
 */
export const SWIFTSHADER = { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }
