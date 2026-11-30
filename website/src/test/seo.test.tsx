import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { mockApi, paginated, renderRoute } from './utils'

const SEO_GRANTS = ['seo.view', 'seo.edit', 'seo.publish', 'seo.export', 'seo.manage_settings', 'pages.view']
const me = (grants: string[], id = 7) => ({ id, email: 'sana@example.com', first_name: 'Sana', last_name: '', role: 'SEO_TEAM', role_label: 'SEO team', grants, permissions: {}, last_login: null })

const overview = {
  cards: { published_pages: 7, needs_attention: 1 },
  severity: { critical: 0, warning: 1, improvement: 6, info: 6 },
  top_issues: [],
  health: { score: 86, clean_pages: 6, indexable_pages: 7, formula: 'Indexable published pages with no critical or warning finding ÷ all indexable published pages × 100.' },
  canonical_note: 'Every page gets a self canonical.',
  last_audit: { id: 1, finished_at: '2026-11-25T10:00:00Z', counts: {}, triggered_by: 'admin@example.com' },
  open_issues: 13, assigned_to_me: 0, pending_review: [], redirects: 3, limitations: [],
  resolved_issues: 4,
  needs_attention: [
    { code: 'redirect_chain', title: 'Redirect chain', severity: 'warning', category: 'technical', fix: 'Use “Flatten chains”.', count: 1, pages_affected: 1, pages: [{ path: '/old-about', label: '/old-about', admin_url: '/admin/seo/redirects' }], link: '/admin/seo/redirects' },
  ],
  progress: {
    period_days: 30, pages_optimized: { done: 2, total: 7 }, pages_reviewed: 3, issues_resolved: 4, issues_resolved_total: 4, issues_open: 13,
    issues_by_status: { open: 13, in_progress: 0, resolved: 4, ignored: 0 }, content_audit_completion: { done: 4, total: 17, percent: 24 }, pending_reviews: 1,
    audit_trend: [{ id: 1, finished_at: '2026-11-20T10:00:00Z', critical: 1, warning: 2, improvement: 6, info: 6 }, { id: 2, finished_at: '2026-11-25T10:00:00Z', critical: 0, warning: 1, improvement: 6, info: 6 }],
    definitions: { pages_optimized: 'Published pages with a published page-specific SEO title and description.' },
  },
  my_work: { tasks_open: 2, tasks_overdue: 1, tasks_in_review: 1, issues_assigned: 0, pages_assigned: 2, next_tasks: [{ id: 5, title: 'Flatten chain', status_label: 'To do', due_date: '2026-11-24', overdue: true, path: '' }] },
  image_seo: { done: 3, total: 4, percent: 75 },
  technical_notes: [],
  data_sources: { saved_audit: { last: '2026-11-25T10:00:00Z' }, search_console: { connected: false, last_import: null, latest_period_end: null }, unavailable: ['Google’s actual index and crawl status.'] },
}

const issue = (id: number, code: string, title: string, path: string) => ({
  id, code, check: { title, why: `Why ${title}`, fix: `Fix ${title}`, category: 'editorial' }, severity: 'improvement', path, page_label: path, page_kind: 'page',
  page_status: 'published', message: `${title} on ${path}`, details: {}, status: 'open', ignore_reason: '', assigned_to: null, assigned_to_email: '', first_seen: '2026-11-25T10:00:00Z', last_seen: '2026-11-25T10:00:00Z',
})

function baseRoutes(grants = SEO_GRANTS) {
  return { 'GET /api/v1/auth/me/': me(grants), 'GET /api/v1/auth/csrf/': undefined, 'GET /api/v1/admin/seo/team/': [{ id: 7, name: 'Sana', email: 'sana@example.com', role: 'SEO_TEAM' }] }
}

describe('SEO overview', () => {
  it('keeps the existing score, shows actionable groups, progress definitions and data sources', async () => {
    mockApi({ ...baseRoutes(), 'GET /api/v1/admin/seo/overview/': overview })
    renderRoute('/admin/seo')
    expect(await screen.findByRole('heading', { name: 'SEO overview' })).toBeInTheDocument()
    expect(screen.getByText('86')).toBeInTheDocument()
    const attention = screen.getByRole('heading', { name: 'Needs attention' }).closest('section')!
    expect(within(attention).getByRole('link', { name: 'Redirect chain' })).toHaveAttribute('href', '/admin/seo/redirects')
    expect(within(attention).getByRole('link', { name: '/old-about' })).toBeInTheDocument()
    expect(screen.getByText(/Published pages with a published page-specific SEO title/)).toBeInTheDocument()
    expect(screen.getAllByText('Search Console import').length).toBeGreaterThan(0)
    expect(screen.getByText(/none imported/)).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /last 2 saved audits/ })).toBeInTheDocument()
    expect(screen.getByText(/Overdue/)).toBeInTheDocument()
  })
})

describe('content audit', () => {
  it('groups findings by check and explains each check once', async () => {
    mockApi({
      ...baseRoutes(),
      'GET /api/v1/admin/seo/issues/': paginated([issue(1, 'missing_seo_title', 'No dedicated SEO title', '/about'), issue(2, 'missing_seo_title', 'No dedicated SEO title', '/careers'), issue(3, 'title_short', 'Very short title', '/contact')]),
      'GET /api/v1/admin/seo/issues/summary/': { by_status: { open: 3, in_progress: 0, resolved: 4, ignored: 1 } },
      'GET /api/v1/admin/seo/issues/checks/': {},
      'GET /api/v1/admin/seo/audit/runs/': [],
    })
    renderRoute('/admin/seo/audit')
    expect(await screen.findByRole('heading', { name: 'No dedicated SEO title' })).toBeInTheDocument()
    expect(screen.getAllByText(/Why No dedicated SEO title/)).toHaveLength(1)
    expect(screen.getByText('2 findings', { exact: false })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Resolved\s*4/ })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Create task' })).toHaveLength(3)
  })

  it('shows the server’s refusal when a finding is still detected', async () => {
    mockApi({
      ...baseRoutes(),
      'GET /api/v1/admin/seo/issues/': paginated([issue(1, 'missing_seo_title', 'No dedicated SEO title', '/about')]),
      'GET /api/v1/admin/seo/issues/summary/': { by_status: { open: 1 } },
      'GET /api/v1/admin/seo/issues/checks/': {},
      'GET /api/v1/admin/seo/audit/runs/': [],
      'PATCH /api/v1/admin/seo/issues/1/': () => new Response(JSON.stringify({ error: { message: 'Invalid input.', code: 'invalid', fields: { status: ['The audit still detects this issue.'] } } }), { status: 400, headers: { 'content-type': 'application/json' } }),
    })
    renderRoute('/admin/seo/audit')
    const select = await screen.findByRole('combobox', { name: /Status of No dedicated SEO title on \/about/ })
    await userEvent.selectOptions(select, 'resolved')
    expect(await screen.findByText(/still detects this issue/)).toBeInTheDocument()
  })
})

describe('SEO tasks', () => {
  const task = { id: 5, title: 'Flatten chain', description: '', path: '', issue: null, issue_detail: null, status: 'to_do', status_label: 'To do', priority: 'high', priority_label: 'High',
    assigned_to: 7, assigned_to_detail: { id: 7, name: 'Sana', email: 'sana@example.com' }, due_date: '2020-01-01', overdue: true, created_by: null, created_at: '2026-11-20T10:00:00Z',
    submitted_at: null, completed_at: null, completed_by: null, comment_count: 0 }

  it('lists tasks by status; staff without publish cannot create', async () => {
    mockApi({ ...baseRoutes(['seo.view', 'seo.edit']), 'GET /api/v1/admin/seo/tasks/': paginated([task]) })
    renderRoute('/admin/seo/tasks')
    expect(await screen.findByRole('button', { name: /Flatten chain/ })).toBeInTheDocument()
    expect(screen.getByText(/overdue/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'New task' })).not.toBeInTheDocument()
  })

  it('an assignee can start work but not complete', async () => {
    mockApi({
      ...baseRoutes(['seo.view', 'seo.edit']),
      'GET /api/v1/admin/seo/tasks/': paginated([task]),
      'GET /api/v1/admin/seo/tasks/5/': { ...task, comments: [], can_review: false },
    })
    renderRoute('/admin/seo/tasks?task=5')
    const dialog = await screen.findByRole('dialog')
    expect(await within(dialog).findByRole('button', { name: 'Start work' })).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: /Approve & complete/ })).not.toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Edit details' })).not.toBeInTheDocument()
  })
})
