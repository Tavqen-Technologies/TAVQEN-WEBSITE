/** Test fixtures mirroring backend/apps/core/access.py (role defaults returned by /auth/me/ as `grants`). */
const CONTENT = ['view', 'create', 'edit', 'delete', 'publish']
const CRUD = ['view', 'create', 'edit', 'delete']
const codes = (resource: string, actions: string[]) => actions.map((a) => `${resource}.${a}`)

export const ADMIN_GRANTS: string[] = [
  ...['pages', 'services', 'team', 'faqs', 'legal', 'products', 'projects', 'careers'].flatMap((r) => codes(r, CONTENT)),
  ...['navigation', 'media', 'product_categories', 'project_categories', 'proposal_templates'].flatMap((r) => codes(r, CRUD)),
  ...codes('inquiries', ['view', 'edit', 'delete']),
  ...codes('applications', ['view', 'edit', 'delete']),
  ...codes('leads', ['view', 'create', 'edit']),
  ...codes('proposals', ['view', 'create', 'edit', 'delete', 'approve', 'send']),
  'proposal_settings.manage_settings',
  ...codes('client_organizations', ['view', 'create', 'edit', 'approve']),
  ...codes('client_users', ['view', 'edit']),
  ...codes('client_invitations', ['view', 'send']),
  ...codes('client_projects', ['view', 'view_assigned', 'create', 'edit', 'delete']),
  ...codes('client_support', ['view', 'edit']),
  ...codes('client_documents', ['view', 'view_assigned', 'create', 'edit', 'delete']),
  ...codes('client_approvals', ['view', 'view_assigned', 'create', 'edit']),
  ...codes('client_invoices', ['view', 'create', 'edit', 'delete', 'send']),
  'client_activity.view',
  ...codes('seo', ['view', 'edit', 'publish', 'export', 'manage_settings']),
  ...codes('site_settings', ['view', 'manage_settings']),
  'audit_log.view',
  'email_log.view', 'email_log.manage_settings',
  'users.manage',
]

export const EDITOR_GRANTS: string[] = [
  'pages.view', 'pages.edit',
  ...['services', 'team', 'faqs', 'products', 'projects', 'careers'].flatMap((r) => codes(r, ['view', 'create', 'edit'])),
  ...codes('media', ['view', 'create', 'edit']),
  'legal.view', 'navigation.view', 'product_categories.view', 'project_categories.view', 'site_settings.view',
  ...codes('seo', ['view', 'edit', 'export']),
]
