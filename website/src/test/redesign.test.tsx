/** Phase 3 redesign: new routes, CMS payload safety and form behaviour. */
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { toPayloadValue } from '../admin/fields'
import { SECTION_FIELDS, RESOURCES } from '../admin/resources'
import { mockApi, page, paginated, product, renderRoute } from './utils'

const base = {
  'GET /api/v1/site-settings/': { site_name: 'Tavqen Technology', social_links: [], contact_email: 'hello@example.com' },
  'GET /api/v1/navigation/': { header: [], footer: [], legal: [] },
  'GET /api/v1/product-categories/': [],
  'GET /api/v1/project-categories/': [],
}

const service = (over: Record<string, unknown> = {}) => ({
  id: 1,
  slug: 'web-development',
  title: 'Web Development',
  summary: 'Fast, accessible web apps.',
  description: 'We build web applications.',
  icon: 'web',
  image: null,
  technologies: ['React', 'Django'],
  deliverables: [{ title: 'Production web app', description: 'Deployed and monitored.' }],
  related_projects: [],
  related_services: [],
  display_order: 0,
  status: 'published',
  short_title: 'Web',
  badge: '',
  tagline: '',
  overview: '',
  challenge: '',
  solution: '',
  timeline: '',
  engagement_model: '',
  cta_label: '',
  features: [],
  metrics: [],
  process: [],
  visual_type: '',
  ...over,
})

describe('service detail page (/what-we-build/:slug)', () => {
  it('renders the service from the CMS and links related services to their detail pages', async () => {
    mockApi({
      ...base,
      'GET /api/v1/services/': [service(), service({ id: 2, slug: 'ai', title: 'AI Automation', icon: 'ai' })],
      'GET /api/v1/services/web-development/': service({
        challenge: 'Legacy systems slow teams down.',
        solution: 'We ship in small, tested increments.',
        metrics: [{ value: 'React', label: 'Frontend' }],
        process: [{ title: 'Discover', description: 'Scope the problem.' }],
        related_services: [{ id: 2, slug: 'ai', title: 'AI Automation', summary: 'Automate workflows.', tagline: '', badge: '', icon: 'ai' }],
      }),
    })
    renderRoute('/what-we-build/web-development')
    expect(await screen.findByRole('heading', { level: 1, name: 'Web Development' })).toBeInTheDocument()
    expect(screen.getByText('Legacy systems slow teams down.')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'What ships with this service' })).getByText('Production web app')).toBeInTheDocument()
    expect(screen.getByText('Discover')).toBeInTheDocument()
    expect(screen.getByText('Frontend')).toBeInTheDocument()
    const related = screen.getByRole('region', { name: 'Explore related services' })
    expect(within(related).getByRole('link', { name: /AI Automation/ })).toHaveAttribute('href', '/what-we-build/ai')
    // Switcher marks the current service
    expect(screen.getByRole('link', { name: /01 · Web/ })).toHaveAttribute('aria-current', 'page')
  })

  it('omits empty blocks instead of inventing content', async () => {
    mockApi({ ...base, 'GET /api/v1/services/': [service()], 'GET /api/v1/services/web-development/': service({ deliverables: [] }) })
    renderRoute('/what-we-build/web-development')
    expect(await screen.findByRole('heading', { level: 1, name: 'Web Development' })).toBeInTheDocument()
    expect(screen.queryByText('The challenge')).toBeNull()
    expect(screen.queryByText('What ships with this service')).toBeNull()
    expect(screen.queryByText('Explore related services')).toBeNull()
  })

  it('renders the 404 page for an unknown service', async () => {
    mockApi({ ...base, 'GET /api/v1/services/': [] })
    renderRoute('/what-we-build/nope')
    expect(await screen.findByRole('heading', { name: /doesn’t exist/i })).toBeInTheDocument()
  })
})

describe('CMS payloads', () => {
  const items = SECTION_FIELDS.find((f) => f.name === 'items')!

  it('keeps extra item keys (icon, tag, points) when a section is saved', () => {
    const out = toPayloadValue(items, [
      { title: ' Product-first ', description: 'x', icon: 'box', tag: 'Product-first', points: ['One', ' ', 'Two '] },
      { title: '   ', description: 'dropped' },
    ]) as Record<string, unknown>[]
    expect(out).toEqual([{ title: 'Product-first', description: 'x', icon: 'box', tag: 'Product-first', points: ['One', 'Two'] }])
  })

  it('cleans stats rows and requires both value and label', () => {
    const stats = RESOURCES.products.fields.find((f) => f.name === 'stats')!
    expect(toPayloadValue(stats, [{ value: ' Android ', label: 'Platform' }, { value: '5' }])).toEqual([{ value: 'Android', label: 'Platform' }])
  })

  it('previews services on their detail page', () => {
    expect(RESOURCES.services.previewPath?.({ slug: 'web-development' })).toBe('/what-we-build/web-development')
  })
})

describe('Start a Project deep links', () => {
  it('preselects the AI service only when the link asks for it', async () => {
    mockApi({ ...base, 'GET /api/v1/pages/contact/': page('contact'), 'GET /api/v1/faqs/': [] })
    renderRoute('/contact?topic=project&type=ai')
    const form = await screen.findByRole('form', { name: /project inquiry/i })
    expect(within(form).getByRole('checkbox', { name: /AI solutions & automation/ })).toBeChecked()
    expect(within(form).getByRole('checkbox', { name: /Web application/ })).not.toBeChecked()
    await userEvent.click(within(form).getByRole('checkbox', { name: /AI solutions & automation/ }))
    expect(within(form).getByRole('checkbox', { name: /AI solutions & automation/ })).not.toBeChecked()
  })
})

describe('careers role board', () => {
  it('links each opening to its detail page and offers a general application', async () => {
    mockApi({
      ...base,
      'GET /api/v1/pages/careers/': page('careers'),
      'GET /api/v1/careers/': [
        { id: 1, slug: 'ui-dev', title: 'UI Developer', department: 'Design', location: 'Remote', employment_type: 'full_time', employment_type_label: 'Full-time', workplace: 'remote', workplace_label: 'Remote', summary: 'Build interfaces.', closes_on: null, published_at: null },
      ],
    })
    renderRoute('/careers')
    const board = await screen.findByRole('list', { name: 'Open roles' })
    expect(within(board).getByRole('link', { name: /Details.*UI Developer/ })).toHaveAttribute('href', '/careers/ui-dev')
    // Duplicate facts (workplace = location) are shown once
    expect(within(board).getByText('Design · Full-time · Remote')).toBeInTheDocument()
    const form = screen.getByRole('form', { name: /job application/i })
    expect(within(form).getByRole('checkbox', { name: /I consent/ })).not.toBeChecked()
  })
})

describe('legacy design product links', () => {
  it('opens the matching product for /products?id=imagetool (design showed Tavqen PDF)', async () => {
    const summary = (slug: string, name: string) => ({ ...product({ slug, name, id: name.length }) })
    mockApi({
      ...base,
      'GET /api/v1/pages/products/': page('products'),
      'GET /api/v1/products/': paginated([summary('tavqen-pdf', 'Tavqen PDF'), summary('tavqen-imagetool', 'Tavqen ImageTool')]),
      'GET /api/v1/products/tavqen-imagetool/': {
        ...summary('tavqen-imagetool', 'Tavqen ImageTool'),
        description: '', features: [], website_url: '', current_version: '', screenshots: [], downloads: [], updates: [], related: [], seo_title: '', seo_description: '', status: 'published',
      },
    })
    renderRoute('/products?id=imagetool')
    expect(await screen.findByRole('heading', { level: 1, name: 'Tavqen ImageTool' })).toBeInTheDocument()
  })
})
