import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'

import { AppRoutes } from '../App'
import { ToastProvider } from '../components/ui/Toast'

type Handler = (url: URL, init?: RequestInit) => unknown | Promise<unknown>

/** Mock fetch with a route table: { 'GET /api/v1/x/': payload | fn }. Unmatched → 404. */
export function mockApi(routes: Record<string, unknown | Handler>) {
  const calls: { method: string; url: URL; init?: RequestInit }[] = []
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost')
    const method = (init?.method ?? 'GET').toUpperCase()
    calls.push({ method, url, init })
    const key = `${method} ${url.pathname}`
    if (!(key in routes)) {
      return new Response(JSON.stringify({ error: { message: 'Not found.', code: 'not_found' } }), { status: 404, headers: { 'content-type': 'application/json' } })
    }
    const value = routes[key]
    const result = typeof value === 'function' ? await (value as Handler)(url, init) : value
    if (result instanceof Response) return result
    if (result === undefined) return new Response(null, { status: 204 })
    return new Response(JSON.stringify(result), { status: method === 'POST' ? 201 : 200, headers: { 'content-type': 'application/json' } })
  })
  vi.stubGlobal('fetch', fn)
  return { fn, calls }
}

export function renderRoute(path: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <MemoryRouter initialEntries={[path]}>
          <AppRoutes />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

export function renderWithProviders(ui: ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <MemoryRouter>{ui}</MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

export const page = (key: string, extra: Record<string, unknown> = {}) => ({
  key,
  title: key,
  hero_eyebrow: 'Eyebrow',
  hero_title: `Hero ${key}`,
  hero_subtitle: 'Subtitle',
  hero_cta_label: 'Start',
  hero_cta_url: '/contact',
  hero_secondary_label: '',
  hero_secondary_url: '',
  seo_title: '',
  seo_description: '',
  og_image: null,
  sections: {},
  updated_at: '2026-01-01T00:00:00Z',
  ...extra,
})

export const paginated = <T,>(results: T[]) => ({ count: results.length, next: null, previous: null, results })

export const product = (over: Record<string, unknown> = {}) => ({
  id: 1,
  slug: 'tavqen-notes',
  name: 'Tavqen Notes',
  tagline: 'Notes, simply.',
  summary: '',
  category: { name: 'Productivity', slug: 'productivity' },
  lifecycle: 'available',
  lifecycle_label: 'Available',
  platforms: ['Windows'],
  logo: null,
  cover: null,
  accent_color: '',
  is_featured: true,
  ...over,
})
