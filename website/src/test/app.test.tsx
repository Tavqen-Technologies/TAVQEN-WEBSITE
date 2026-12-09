import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { ApiError, buildUrl } from '../lib/api'
import { ADMIN_GRANTS, EDITOR_GRANTS } from './grants'
import { mockApi, page, paginated, product, renderRoute } from './utils'

const base = {
  'GET /api/v1/site-settings/': { site_name: 'Tavqen Technology', social_links: [], contact_email: 'hello@example.com' },
  'GET /api/v1/navigation/': { header: [], footer: [], legal: [] },
  'GET /api/v1/product-categories/': [],
  'GET /api/v1/project-categories/': [],
}

describe('routing', () => {
  const routes: [string, string][] = [
    ['/', 'home'],
    ['/what-we-build', 'what-we-build'],
    ['/products', 'products'],
    ['/projects', 'projects'],
    ['/about', 'about'],
    ['/careers', 'careers'],
    ['/contact', 'contact'],
  ]
  it.each(routes)('renders %s with the redesigned hero and no 3D scene', async (path, key) => {
    mockApi({
      ...base,
      [`GET /api/v1/pages/${key}/`]: page(key, key === 'home' ? { services: [], featured_products: [], featured_projects: [] } : {}),
      'GET /api/v1/services/': [],
      'GET /api/v1/products/': paginated([]),
      'GET /api/v1/projects/': paginated([]),
      'GET /api/v1/team/': [],
      'GET /api/v1/careers/': [],
      'GET /api/v1/faqs/': [],
    })
    renderRoute(path)
    expect(await screen.findByRole('heading', { level: 1, name: `Hero ${key}` })).toBeInTheDocument()
    // Phase 3: public pages use the redesign (scoped by .tq-site) and no longer mount WebGL scenes.
    expect(document.querySelector('.tq-site')).toBeTruthy()
    expect(document.querySelector('[data-testid^="scene-"]')).toBeNull()
  })

  it('shows the 404 page for unknown routes', async () => {
    mockApi(base)
    renderRoute('/does-not-exist')
    expect(await screen.findByRole('heading', { name: /doesn’t exist/i })).toBeInTheDocument()
  })

  it('falls back to built-in hero copy when the API is down', async () => {
    mockApi({})
    renderRoute('/about')
    expect(await screen.findByRole('heading', { level: 1, name: /People, ideas/ })).toBeInTheDocument()
  })
})

describe('navigation', () => {
  it('renders default navigation and opens the mobile menu', async () => {
    mockApi({ ...base, 'GET /api/v1/pages/home/': page('home', { services: [] }) })
    renderRoute('/')
    const nav = screen.getByRole('navigation', { name: 'Primary' })
    expect(within(nav).getByRole('link', { name: 'Products' })).toHaveAttribute('href', '/products')
    const toggle = screen.getByRole('button', { name: 'Open menu' })
    await userEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(document.getElementById('mobile-menu')).toBeInTheDocument()
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(screen.getByRole('button', { name: 'Open menu' })).toHaveAttribute('aria-expanded', 'false'))
  })
})

describe('products', () => {
  it('shows an empty state when there are no products', async () => {
    mockApi({ ...base, 'GET /api/v1/pages/products/': page('products'), 'GET /api/v1/products/': paginated([]) })
    renderRoute('/products')
    expect(await screen.findByText(/first products are in development/i)).toBeInTheDocument()
  })

  it('lists products and sends search + filter params', async () => {
    const { calls } = mockApi({
      ...base,
      'GET /api/v1/pages/products/': page('products'),
      'GET /api/v1/products/': (url: URL) => paginated(url.searchParams.get('search') === 'zzz' ? [] : [product()]),
    })
    renderRoute('/products')
    expect(await screen.findByRole('heading', { name: 'Tavqen Notes' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /View Product/ }).some((a) => a.getAttribute('href') === '/products/tavqen-notes')).toBe(true)
    await userEvent.click(screen.getByRole('button', { name: 'Coming Soon' }))
    await waitFor(() => expect(calls.some((c) => c.url.searchParams.get('lifecycle') === 'coming_soon')).toBe(true))
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search products' }), 'zzz')
    expect(await screen.findByText(/No products match/i)).toBeInTheDocument()
  })

  it('product detail shows verified downloads only', async () => {
    mockApi({
      ...base,
      'GET /api/v1/products/tavqen-notes/': {
        ...product(),
        description: 'A notes app.',
        features: [{ title: 'Fast search', description: '' }],
        website_url: '',
        current_version: '1.0',
        screenshots: [],
        downloads: [{ platform: 'Windows', label: 'Download', url: 'https://example.com/n.exe' }],
        updates: [],
        related: [],
        seo_title: '',
        seo_description: '',
        status: 'published',
      },
    })
    renderRoute('/products/tavqen-notes')
    expect(await screen.findByRole('heading', { level: 1, name: 'Tavqen Notes' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Download for Windows/ })).toHaveAttribute('href', 'https://example.com/n.exe')
    expect(screen.getByText('Fast search')).toBeInTheDocument()
  })

  it('unknown product renders 404', async () => {
    mockApi(base)
    renderRoute('/products/nope')
    expect(await screen.findByRole('heading', { name: /doesn’t exist/i })).toBeInTheDocument()
  })
})

describe('projects', () => {
  it('filters by project type', async () => {
    const { calls } = mockApi({
      ...base,
      'GET /api/v1/pages/projects/': page('projects'),
      'GET /api/v1/projects/': paginated([
        { id: 1, slug: 'atlas', title: 'Atlas', summary: 'x', kind: 'client', kind_label: 'Client project', progress: 'completed', progress_label: 'Completed', category: null, year: 2026, technologies: ['React'], cover: null, is_featured: false },
      ]),
    })
    renderRoute('/projects')
    const cards = await screen.findAllByRole('link', { name: /Atlas/ })
    expect(cards.some((a) => a.getAttribute('href') === '/projects/atlas')).toBe(true)
    await userEvent.click(screen.getByRole('button', { name: 'Experimental' }))
    await waitFor(() => expect(calls.some((c) => c.url.searchParams.get('kind') === 'experimental')).toBe(true))
  })
})

describe('forms', () => {
  it('validates and submits the inquiry form', async () => {
    let body: Record<string, unknown> = {}
    mockApi({
      ...base,
      'GET /api/v1/pages/contact/': page('contact'),
      'GET /api/v1/faqs/': [{ id: 1, question: 'How do I start?', answer: 'Use the form.', category: '' }],
      'GET /api/v1/auth/csrf/': undefined,
      'POST /api/v1/inquiries/': (_u: URL, init?: RequestInit) => {
        body = JSON.parse(String(init?.body))
        return { ok: true, reference: 'INQ-00001' }
      },
    })
    renderRoute('/contact')
    const form = await screen.findByRole('form', { name: /project inquiry/i })
    await userEvent.click(within(form).getByRole('button', { name: /send message/i }))
    expect(await within(form).findByText('Please enter your name.')).toBeInTheDocument()
    expect(within(form).getByText('Select at least one service.')).toBeInTheDocument()
    // No service is preselected
    expect(within(form).getByRole('checkbox', { name: /Web application/ })).not.toBeChecked()

    await userEvent.type(within(form).getByLabelText(/^Name/), 'Ada Lovelace')
    await userEvent.type(within(form).getByLabelText(/^Email/), 'ada@example.com')
    await userEvent.click(within(form).getByRole('checkbox', { name: /Web application/ }))
    await userEvent.click(within(form).getByRole('checkbox', { name: /AI solutions & automation/ }))
    await userEvent.type(within(form).getByLabelText(/^Project description/), 'We need a customer portal with integrations.')
    await userEvent.click(within(form).getByRole('button', { name: /send message/i }))
    expect(await screen.findByTestId('inquiry-success')).toHaveTextContent('INQ-00001')
    expect(body).toMatchObject({ name: 'Ada Lovelace', project_type: 'web', services: ['web', 'ai'], inquiry_type: 'project', website: '' })
  })

  it('maps server field errors onto the inquiry form', async () => {
    mockApi({
      ...base,
      'GET /api/v1/pages/contact/': page('contact'),
      'GET /api/v1/faqs/': [],
      'POST /api/v1/inquiries/': () =>
        new Response(JSON.stringify({ error: { message: 'Please correct the highlighted fields.', code: 'invalid', fields: { email: ['Blocked domain.'] } } }), { status: 400, headers: { 'content-type': 'application/json' } }),
    })
    renderRoute('/contact')
    const form = await screen.findByRole('form', { name: /project inquiry/i })
    await userEvent.click(within(form).getByRole('radio', { name: /General inquiry/ }))
    await userEvent.type(within(form).getByLabelText(/^Name/), 'Ada')
    await userEvent.type(within(form).getByLabelText(/^Email/), 'ada@example.com')
    await userEvent.type(within(form).getByLabelText(/^Message/), 'Just a general question about you.')
    await userEvent.click(within(form).getByRole('button', { name: /send message/i }))
    expect(await within(form).findByText('Blocked domain.')).toBeInTheDocument()
  })

  it('requires a résumé and rejects bad file types on the application form', async () => {
    let sent: FormData | null = null
    mockApi({
      ...base,
      'GET /api/v1/pages/careers/': page('careers'),
      'GET /api/v1/careers/': [],
      'POST /api/v1/applications/': (_u: URL, init?: RequestInit) => {
        sent = init?.body as FormData
        return { ok: true, reference: 'APP-00001' }
      },
    })
    renderRoute('/careers')
    expect(await screen.findByText(/No open positions right now/i)).toBeInTheDocument()
    const form = screen.getByRole('form', { name: /job application/i })
    await userEvent.type(within(form).getByLabelText(/^Full name/), 'Grace Hopper')
    await userEvent.type(within(form).getByLabelText(/^Email/), 'grace@example.com')
    await userEvent.type(within(form).getByLabelText(/^Cover message/), 'I would love to join your engineering team.')
    await userEvent.click(within(form).getByRole('checkbox'))
    await userEvent.click(within(form).getByRole('button', { name: /submit application/i }))
    expect(await within(form).findByText('Please attach your résumé.')).toBeInTheDocument()

    const input = form.querySelector('input[type="file"]') as HTMLInputElement
    fireEvent.change(input, { target: { files: [new File(['MZ'], 'virus.exe', { type: 'application/octet-stream' })] } })
    expect(await within(form).findByText(/PDF, DOC or DOCX file/)).toBeInTheDocument()
    fireEvent.change(input, { target: { files: [new File(['%PDF-1.4'], 'cv.pdf', { type: 'application/pdf' })] } })
    await userEvent.click(within(form).getByRole('button', { name: /submit application/i }))
    expect(await screen.findByTestId('application-success')).toHaveTextContent('APP-00001')
    expect(sent).toBeInstanceOf(FormData)
    expect((sent as unknown as FormData).get('resume')).toBeInstanceOf(File)
    expect((sent as unknown as FormData).get('consent')).toBe('true')
  })
})

describe('admin', () => {
  it('redirects unauthenticated users to login and signs in', async () => {
    let authed = false
    const me = { id: 1, email: 'admin@example.com', first_name: 'Ada', last_name: '', role: 'ADMIN', grants: ADMIN_GRANTS, permissions: { publish: true, delete: true, submissions: true, settings: true, users: true }, last_login: null }
    mockApi({
      'GET /api/v1/auth/me/': () => (authed ? me : new Response(JSON.stringify({ error: { message: 'no' } }), { status: 403, headers: { 'content-type': 'application/json' } })),
      'GET /api/v1/auth/csrf/': undefined,
      'POST /api/v1/auth/login/': () => {
        authed = true
        return new Response(JSON.stringify(me), { status: 200, headers: { 'content-type': 'application/json' } })
      },
      'GET /api/v1/admin/dashboard/': {
        counts: { products: { total: 2, published: 1, draft: 1 }, projects: { total: 0, published: 0, draft: 0 }, services: { total: 8, published: 8, draft: 0 }, inquiries: { total: 3, new: 2 }, applications: { total: 1, new: 1 }, team: { total: 0 }, careers: { total: 0 }, media: { total: 0 } },
        recent_activity: [],
        recent_inquiries: [],
        can_view_submissions: true,
      },
    })
    renderRoute('/admin')
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Email'), 'admin@example.com')
    await userEvent.type(screen.getByLabelText('Password'), 'secret-password')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('heading', { name: 'Welcome, Ada' })).toBeInTheDocument()
    expect(screen.getByText('Published products').nextSibling).toHaveTextContent('1')
    const nav = screen.getByRole('navigation', { name: 'CMS' })
    await userEvent.click(within(nav).getByRole('button', { name: 'Inbox' })) // categories start collapsed
    expect(within(nav).getByRole('link', { name: 'Inquiries' })).toBeInTheDocument()
    await userEvent.click(within(nav).getByRole('button', { name: 'System' }))
    expect(within(nav).getByRole('link', { name: 'Staff & permissions' })).toBeInTheDocument() // admins manage staff
  })

  it('hides confidential modules from editors', async () => {
    mockApi({
      'GET /api/v1/auth/me/': { id: 2, email: 'ed@example.com', first_name: '', last_name: '', role: 'EDITOR', grants: EDITOR_GRANTS, permissions: { publish: false, delete: false, submissions: false, settings: false, users: false }, last_login: null },
      'GET /api/v1/admin/products/': paginated([{ id: 5, name: 'Draft thing', slug: 'draft-thing', status: 'draft', lifecycle: 'in_development', category_name: '', is_featured: false, cover: null, updated_at: '2026-01-01' }]),
    })
    renderRoute('/admin/products')
    expect(await screen.findByRole('link', { name: 'Draft thing' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Publish' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Inquiries' })).not.toBeInTheDocument()
  })
})

describe('api client', () => {
  it('builds query strings and skips empty values', () => {
    expect(buildUrl('/products/', { search: 'a b', page: 2, x: '', y: undefined })).toBe('/api/v1/products/?search=a+b&page=2')
  })
  it('ApiError exposes field messages', () => {
    const e = new ApiError(400, 'bad', 'invalid', { email: ['Nope'] })
    expect(e.fieldMessage('email')).toBe('Nope')
    expect(e.fieldMessage('name')).toBeUndefined()
  })
})
