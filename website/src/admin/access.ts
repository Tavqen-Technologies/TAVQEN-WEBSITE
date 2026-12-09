import type { Need } from './auth'

/**
 * What each admin screen needs (any one code is enough). Used by both the sidebar and the
 * route guards, so a link is shown exactly when its page can be opened. The server enforces
 * every action independently (backend/apps/core/access.py); this only avoids offering
 * screens that would be refused.
 */
const CLIENT_VIEW = [
  'client_organizations.view', 'client_users.view', 'client_invitations.view', 'client_projects.view', 'client_projects.view_assigned',
  'client_support.view', 'client_documents.view', 'client_documents.view_assigned', 'client_approvals.view', 'client_approvals.view_assigned',
  'client_invoices.view', 'client_activity.view',
] as const

export const SCREEN_NEEDS: Record<string, Need> = {
  '/admin/pages': 'pages.view',
  '/admin/interface-text': 'pages.view',
  '/admin/images': 'pages.view',
  '/admin/services': 'services.view',
  '/admin/team': 'team.view',
  '/admin/faqs': 'faqs.view',
  '/admin/legal': 'legal.view',
  '/admin/navigation': 'navigation.view',
  '/admin/media': 'media.view',
  '/admin/products': 'products.view',
  '/admin/product-categories': 'product_categories.view',
  '/admin/product-updates': 'products.view',
  '/admin/projects': 'projects.view',
  '/admin/project-categories': 'project_categories.view',
  '/admin/case-studies': 'projects.view',
  '/admin/inquiries': 'inquiries.view',
  '/admin/careers': 'careers.view',
  '/admin/applications': 'applications.view',
  '/admin/crm': 'leads.view',
  '/admin/crm/leads': 'leads.view',
  '/admin/crm/follow-ups': 'leads.view',
  '/admin/crm/proposals': 'proposals.view',
  '/admin/crm/templates': 'proposal_templates.view',
  '/admin/crm/settings': 'proposal_settings.manage_settings',
  '/admin/clients': CLIENT_VIEW,
  '/admin/clients/organizations': 'client_organizations.view',
  '/admin/clients/invitations': 'client_invitations.view',
  '/admin/clients/users': 'client_users.view',
  '/admin/clients/projects': ['client_projects.view', 'client_projects.view_assigned'],
  '/admin/clients/support': 'client_support.view',
  '/admin/clients/documents': ['client_documents.view', 'client_documents.view_assigned'],
  '/admin/clients/approvals': ['client_approvals.view', 'client_approvals.view_assigned'],
  '/admin/clients/invoices': 'client_invoices.view',
  '/admin/clients/activity': 'client_activity.view',
  '/admin/seo': 'seo.view',
  '/admin/seo/pages': 'seo.view',
  '/admin/seo/bulk': ['seo.export', 'seo.edit'],
  '/admin/seo/audit': 'seo.view',
  '/admin/seo/tasks': 'seo.view',
  '/admin/seo/links': 'seo.view',
  '/admin/seo/reports': 'seo.view',
  '/admin/seo/redirects': 'seo.view',
  '/admin/seo/sitemap': 'seo.view',
  '/admin/seo/structured-data': 'seo.view',
  '/admin/seo/images': 'seo.view',
  '/admin/seo/performance': 'seo.view',
  '/admin/seo/settings': 'seo.view',
  '/admin/settings': 'site_settings.view',
  '/admin/users': 'users.manage',
  '/admin/audit-log': 'audit_log.view',
  '/admin/email-log': 'email_log.view',
}

/** The requirement for an admin path (exact screen, else its closest listed parent). */
export function needFor(path: string): Need | undefined {
  let p = path.replace(/\/+$/, '')
  while (p.startsWith('/admin/')) {
    if (p in SCREEN_NEEDS) return SCREEN_NEEDS[p]
    p = p.slice(0, p.lastIndexOf('/'))
  }
  return undefined
}
