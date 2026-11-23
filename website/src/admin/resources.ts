/**
 * Declarative configuration for CMS modules. The generic list/edit screens
 * render tables and forms from these definitions; permissions are still
 * enforced by the Django API.
 */

export type FieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'boolean'
  | 'select'
  | 'date'
  | 'url'
  | 'email'
  | 'color'
  | 'slug'
  | 'tags'
  | 'items'
  | 'links'
  | 'downloads'
  | 'media'
  | 'gallery'
  | 'relation'
  | 'relationMulti'

export interface FieldDef {
  name: string
  label: string
  type: FieldType
  required?: boolean
  help?: string
  options?: { value: string; label: string }[]
  /** relation endpoint (admin API path) and label key */
  endpoint?: string
  labelKey?: string
  /** read key for gallery values coming back from the API */
  readKey?: string
  section?: string
  wide?: boolean
  placeholder?: string
}

export interface ColumnDef {
  key: string
  label: string
  kind?: 'text' | 'status' | 'date' | 'bool' | 'badge' | 'media'
}

export interface ResourceDef {
  key: string
  label: string
  singular: string
  endpoint: string
  titleKey: string
  publishable: boolean
  columns: ColumnDef[]
  fields: FieldDef[]
  filters?: { name: string; label: string; options: { value: string; label: string }[] }[]
  /** Public URL for preview (slug placeholder) */
  previewPath?: (row: Record<string, unknown>) => string | null
  description?: string
  canCreate?: boolean
  adminOnlyWrite?: boolean
}

const STATUS_COL: ColumnDef = { key: 'status', label: 'Status', kind: 'status' }
const UPDATED_COL: ColumnDef = { key: 'updated_at', label: 'Updated', kind: 'date' }
const seo: FieldDef[] = [
  { name: 'seo_title', label: 'SEO title', type: 'text', section: 'SEO', help: 'Up to 70 characters. Defaults to the title.' },
  { name: 'seo_description', label: 'SEO description', type: 'textarea', section: 'SEO', help: 'Up to 180 characters.' },
]
const publishing: FieldDef[] = [{ name: 'display_order', label: 'Display order', type: 'number', section: 'Publishing', help: 'Lower numbers appear first.' }]

export const LIFECYCLE = [
  { value: 'in_development', label: 'In Development' },
  { value: 'coming_soon', label: 'Coming Soon' },
  { value: 'available', label: 'Available' },
  { value: 'discontinued', label: 'Discontinued' },
]
export const STATUS_OPTIONS = [
  { value: 'draft', label: 'Draft' },
  { value: 'published', label: 'Published' },
  { value: 'archived', label: 'Archived' },
]

export const RESOURCES: Record<string, ResourceDef> = {
  products: {
    key: 'products',
    label: 'Products',
    singular: 'Product',
    endpoint: '/admin/products/',
    titleKey: 'name',
    publishable: true,
    description:
      'Tavqen’s own software products. Publishing makes a product public; choosing it in Pages & sections → Home → featured_products shows it on the home page. Download buttons only show for Available products with verified links.',
    columns: [
      { key: 'cover', label: '', kind: 'media' },
      { key: 'name', label: 'Name' },
      { key: 'lifecycle', label: 'Lifecycle', kind: 'badge' },
      { key: 'category_name', label: 'Category' },
      // Mirrors the Home → featured_products selection (kept in sync by the server).
      { key: 'is_featured', label: 'On home page', kind: 'bool' },
      STATUS_COL,
      UPDATED_COL,
    ],
    filters: [{ name: 'lifecycle', label: 'Lifecycle', options: LIFECYCLE }],
    previewPath: (r) => `/products/${r.slug}`,
    fields: [
      { name: 'name', label: 'Name', type: 'text', required: true },
      { name: 'slug', label: 'Slug', type: 'slug', help: 'URL segment. Leave blank to generate from the name.' },
      { name: 'tagline', label: 'Tagline', type: 'text', wide: true },
      { name: 'summary', label: 'Summary', type: 'textarea', wide: true, help: 'Short description for cards and search results.' },
      { name: 'description', label: 'Description', type: 'textarea', wide: true },
      { name: 'category', label: 'Category', type: 'relation', endpoint: '/admin/product-categories/', labelKey: 'name' },
      { name: 'lifecycle', label: 'Lifecycle status', type: 'select', options: LIFECYCLE, required: true },
      { name: 'current_version', label: 'Current version', type: 'text' },
      { name: 'accent_color', label: 'Accent colour', type: 'color' },
      // Home page featuring is chosen in Pages & sections → Home → featured_products (one place, with ordering).
      { name: 'platforms', label: 'Supported platforms', type: 'tags', wide: true, placeholder: 'Windows, macOS…' },
      { name: 'features', label: 'Features', type: 'items', wide: true, section: 'Details' },
      { name: 'download_links', label: 'Official download links', type: 'downloads', wide: true, section: 'Details', help: 'Only links marked verified are ever shown publicly.' },
      { name: 'website_url', label: 'Product website', type: 'url', section: 'Details' },
      { name: 'logo', label: 'Logo', type: 'media', section: 'Media' },
      { name: 'cover', label: 'Cover image', type: 'media', section: 'Media' },
      { name: 'screenshots', label: 'Screenshots', type: 'gallery', readKey: 'screenshot_items', wide: true, section: 'Media' },
      { name: 'related_products', label: 'Related products', type: 'relationMulti', endpoint: '/admin/products/', labelKey: 'name', wide: true, section: 'Details' },
      ...publishing,
      ...seo,
    ],
  },
  'product-updates': {
    key: 'product-updates',
    label: 'Product updates',
    singular: 'Product update',
    endpoint: '/admin/product-updates/',
    titleKey: 'title',
    publishable: true,
    columns: [{ key: 'title', label: 'Title' }, { key: 'product_name', label: 'Product' }, { key: 'version', label: 'Version' }, { key: 'released_on', label: 'Released', kind: 'date' }, STATUS_COL],
    fields: [
      { name: 'product', label: 'Product', type: 'relation', endpoint: '/admin/products/', labelKey: 'name', required: true },
      { name: 'title', label: 'Title', type: 'text', required: true },
      { name: 'version', label: 'Version', type: 'text' },
      { name: 'released_on', label: 'Release date', type: 'date' },
      { name: 'body', label: 'Notes', type: 'textarea', wide: true },
    ],
  },
  'product-categories': {
    key: 'product-categories',
    label: 'Product categories',
    singular: 'Product category',
    endpoint: '/admin/product-categories/',
    titleKey: 'name',
    publishable: false,
    adminOnlyWrite: true,
    columns: [{ key: 'name', label: 'Name' }, { key: 'slug', label: 'Slug' }, { key: 'product_count', label: 'Products' }, { key: 'display_order', label: 'Order' }],
    fields: [
      { name: 'name', label: 'Name', type: 'text', required: true },
      { name: 'slug', label: 'Slug', type: 'slug' },
      { name: 'description', label: 'Description', type: 'textarea', wide: true },
      { name: 'display_order', label: 'Display order', type: 'number' },
    ],
  },
  projects: {
    key: 'projects',
    label: 'Projects',
    singular: 'Project',
    endpoint: '/admin/projects/',
    titleKey: 'title',
    publishable: true,
    description: 'Client, internal and experimental work. Only publish client names and results you are permitted to share.',
    columns: [
      { key: 'cover', label: '', kind: 'media' },
      { key: 'title', label: 'Title' },
      { key: 'kind', label: 'Type', kind: 'badge' },
      { key: 'progress', label: 'Stage', kind: 'badge' },
      { key: 'is_featured', label: 'Featured', kind: 'bool' },
      STATUS_COL,
      UPDATED_COL,
    ],
    filters: [
      { name: 'kind', label: 'Type', options: [{ value: 'client', label: 'Client' }, { value: 'internal', label: 'Internal' }, { value: 'experimental', label: 'Experimental' }] },
      { name: 'progress', label: 'Stage', options: [{ value: 'completed', label: 'Completed' }, { value: 'in_development', label: 'In development' }] },
    ],
    previewPath: (r) => `/projects/${r.slug}`,
    fields: [
      { name: 'title', label: 'Title', type: 'text', required: true },
      { name: 'slug', label: 'Slug', type: 'slug' },
      { name: 'summary', label: 'Summary', type: 'textarea', wide: true },
      { name: 'kind', label: 'Project type', type: 'select', options: [{ value: 'client', label: 'Client project' }, { value: 'internal', label: 'Internal project' }, { value: 'experimental', label: 'Experimental project' }] },
      { name: 'progress', label: 'Stage', type: 'select', options: [{ value: 'completed', label: 'Completed' }, { value: 'in_development', label: 'In development' }] },
      { name: 'category', label: 'Category', type: 'relation', endpoint: '/admin/project-categories/', labelKey: 'name' },
      { name: 'year', label: 'Year', type: 'number' },
      { name: 'client_name', label: 'Client name', type: 'text', help: 'Only with the client’s permission.' },
      { name: 'is_featured', label: 'Feature on home page', type: 'boolean' },
      { name: 'technologies', label: 'Technologies', type: 'tags', wide: true },
      { name: 'description', label: 'Overview', type: 'textarea', wide: true, section: 'Case study' },
      { name: 'challenge', label: 'Challenge', type: 'textarea', wide: true, section: 'Case study' },
      { name: 'solution', label: 'Solution', type: 'textarea', wide: true, section: 'Case study' },
      { name: 'results', label: 'Results', type: 'textarea', wide: true, section: 'Case study', help: 'Verified outcomes only.' },
      { name: 'live_url', label: 'Live demo URL', type: 'url', section: 'Links' },
      { name: 'repository_url', label: 'Repository URL', type: 'url', section: 'Links' },
      { name: 'cover', label: 'Cover image', type: 'media', section: 'Media' },
      { name: 'gallery', label: 'Gallery', type: 'gallery', readKey: 'gallery_items', wide: true, section: 'Media' },
      ...publishing,
      ...seo,
    ],
  },
  'case-studies': {
    key: 'case-studies',
    label: 'Case studies',
    singular: 'Case study',
    endpoint: '/admin/case-studies/',
    titleKey: 'title',
    publishable: true,
    columns: [{ key: 'title', label: 'Title' }, { key: 'project_title', label: 'Project' }, STATUS_COL, UPDATED_COL],
    fields: [
      { name: 'project', label: 'Project', type: 'relation', endpoint: '/admin/projects/', labelKey: 'title', required: true },
      { name: 'title', label: 'Title', type: 'text', required: true },
      { name: 'overview', label: 'Overview', type: 'textarea', wide: true },
      { name: 'sections', label: 'Sections', type: 'items', wide: true },
    ],
  },
  'project-categories': {
    key: 'project-categories',
    label: 'Project categories',
    singular: 'Project category',
    endpoint: '/admin/project-categories/',
    titleKey: 'name',
    publishable: false,
    adminOnlyWrite: true,
    columns: [{ key: 'name', label: 'Name' }, { key: 'slug', label: 'Slug' }, { key: 'project_count', label: 'Projects' }, { key: 'display_order', label: 'Order' }],
    fields: [
      { name: 'name', label: 'Name', type: 'text', required: true },
      { name: 'slug', label: 'Slug', type: 'slug' },
      { name: 'description', label: 'Description', type: 'textarea', wide: true },
      { name: 'display_order', label: 'Display order', type: 'number' },
    ],
  },
  services: {
    key: 'services',
    label: 'Services',
    singular: 'Service',
    endpoint: '/admin/services/',
    titleKey: 'title',
    publishable: true,
    columns: [{ key: 'title', label: 'Title' }, { key: 'icon', label: 'Icon', kind: 'badge' }, { key: 'display_order', label: 'Order' }, STATUS_COL, UPDATED_COL],
    previewPath: (r) => `/what-we-build#${r.slug}`,
    fields: [
      { name: 'title', label: 'Title', type: 'text', required: true },
      { name: 'slug', label: 'Slug', type: 'slug' },
      { name: 'summary', label: 'Summary', type: 'textarea', wide: true },
      { name: 'description', label: 'Description', type: 'textarea', wide: true },
      { name: 'icon', label: 'Icon', type: 'select', options: ['web', 'mobile', 'software', 'game', 'design', 'api', 'cloud', 'product'].map((v) => ({ value: v, label: v })) },
      { name: 'image', label: 'Image', type: 'media' },
      { name: 'technologies', label: 'Technologies', type: 'tags', wide: true },
      { name: 'deliverables', label: 'Deliverables', type: 'items', wide: true },
      { name: 'related_projects', label: 'Related projects', type: 'relationMulti', endpoint: '/admin/projects/', labelKey: 'title', wide: true },
      ...publishing,
      ...seo,
    ],
  },
  team: {
    key: 'team',
    label: 'Team members',
    singular: 'Team member',
    endpoint: '/admin/team/',
    titleKey: 'name',
    publishable: true,
    columns: [{ key: 'photo', label: '', kind: 'media' }, { key: 'name', label: 'Name' }, { key: 'position', label: 'Position' }, { key: 'is_founder', label: 'Founder', kind: 'bool' }, STATUS_COL],
    fields: [
      { name: 'name', label: 'Name', type: 'text', required: true },
      { name: 'position', label: 'Position', type: 'text', required: true },
      { name: 'slug', label: 'Slug', type: 'slug' },
      { name: 'is_founder', label: 'Founding team', type: 'boolean' },
      { name: 'biography', label: 'Biography', type: 'textarea', wide: true },
      { name: 'photo', label: 'Profile image', type: 'media' },
      { name: 'skills', label: 'Skills', type: 'tags', wide: true },
      { name: 'social_links', label: 'Social links', type: 'links', wide: true },
      ...publishing,
    ],
  },
  careers: {
    key: 'careers',
    label: 'Job openings',
    singular: 'Job opening',
    endpoint: '/admin/careers/',
    titleKey: 'title',
    publishable: true,
    columns: [{ key: 'title', label: 'Title' }, { key: 'employment_type', label: 'Type', kind: 'badge' }, { key: 'application_count', label: 'Applications' }, { key: 'closes_on', label: 'Closes', kind: 'date' }, STATUS_COL],
    filters: [{ name: 'employment_type', label: 'Type', options: [{ value: 'full_time', label: 'Full-time' }, { value: 'part_time', label: 'Part-time' }, { value: 'contract', label: 'Contract' }, { value: 'internship', label: 'Internship' }] }],
    previewPath: (r) => `/careers/${r.slug}`,
    fields: [
      { name: 'title', label: 'Title', type: 'text', required: true },
      { name: 'slug', label: 'Slug', type: 'slug' },
      { name: 'department', label: 'Department', type: 'text' },
      { name: 'location', label: 'Location', type: 'text' },
      { name: 'employment_type', label: 'Employment type', type: 'select', options: [{ value: 'full_time', label: 'Full-time' }, { value: 'part_time', label: 'Part-time' }, { value: 'contract', label: 'Contract' }, { value: 'internship', label: 'Internship' }] },
      { name: 'workplace', label: 'Workplace', type: 'select', options: [{ value: 'onsite', label: 'On-site' }, { value: 'hybrid', label: 'Hybrid' }, { value: 'remote', label: 'Remote' }] },
      { name: 'closes_on', label: 'Applications close', type: 'date' },
      { name: 'summary', label: 'Summary', type: 'textarea', wide: true },
      { name: 'description', label: 'Description', type: 'textarea', wide: true },
      { name: 'responsibilities', label: 'Responsibilities', type: 'tags', wide: true, help: 'Press Enter after each item.' },
      { name: 'requirements', label: 'Requirements', type: 'tags', wide: true },
      { name: 'nice_to_have', label: 'Nice to have', type: 'tags', wide: true },
      ...publishing,
      ...seo,
    ],
  },
  faqs: {
    key: 'faqs',
    label: 'FAQs',
    singular: 'FAQ',
    endpoint: '/admin/faqs/',
    titleKey: 'question',
    publishable: true,
    columns: [{ key: 'question', label: 'Question' }, { key: 'category', label: 'Category' }, { key: 'display_order', label: 'Order' }, STATUS_COL],
    fields: [
      { name: 'question', label: 'Question', type: 'text', required: true, wide: true },
      { name: 'answer', label: 'Answer', type: 'textarea', required: true, wide: true },
      { name: 'category', label: 'Category', type: 'text' },
      ...publishing,
    ],
  },
  legal: {
    key: 'legal',
    label: 'Legal pages',
    singular: 'Legal page',
    endpoint: '/admin/legal/',
    titleKey: 'title',
    publishable: true,
    adminOnlyWrite: true,
    columns: [{ key: 'title', label: 'Title' }, { key: 'slug', label: 'Slug' }, { key: 'effective_date', label: 'Effective', kind: 'date' }, STATUS_COL],
    previewPath: (r) => `/legal/${r.slug}`,
    fields: [
      { name: 'title', label: 'Title', type: 'text', required: true },
      { name: 'slug', label: 'Slug', type: 'slug' },
      { name: 'effective_date', label: 'Effective date', type: 'date' },
      { name: 'body', label: 'Body', type: 'textarea', wide: true, help: 'Blank lines separate paragraphs. Start a line with "# " for a heading, "- " for bullets.' },
      ...seo,
    ],
  },
  navigation: {
    key: 'navigation',
    label: 'Navigation & footer',
    singular: 'Navigation link',
    endpoint: '/admin/navigation/',
    titleKey: 'label',
    publishable: false,
    adminOnlyWrite: true,
    columns: [{ key: 'label', label: 'Label' }, { key: 'url', label: 'URL' }, { key: 'location', label: 'Location', kind: 'badge' }, { key: 'group', label: 'Footer group' }, { key: 'display_order', label: 'Order' }, { key: 'is_active', label: 'Active', kind: 'bool' }],
    filters: [{ name: 'location', label: 'Location', options: [{ value: 'header', label: 'Header' }, { value: 'footer', label: 'Footer' }, { value: 'legal', label: 'Footer legal row' }] }],
    fields: [
      { name: 'label', label: 'Label', type: 'text', required: true },
      { name: 'url', label: 'URL', type: 'text', required: true, help: 'Internal path like /about, or a full https:// URL.' },
      { name: 'location', label: 'Location', type: 'select', options: [{ value: 'header', label: 'Header' }, { value: 'footer', label: 'Footer' }, { value: 'legal', label: 'Footer legal row' }] },
      { name: 'group', label: 'Footer group', type: 'text', help: 'Column heading for footer links.' },
      { name: 'display_order', label: 'Display order', type: 'number' },
      { name: 'is_active', label: 'Active', type: 'boolean' },
      { name: 'open_in_new_tab', label: 'Open in new tab', type: 'boolean' },
    ],
  },
  seo: {
    key: 'seo',
    label: 'SEO overrides',
    singular: 'SEO override',
    endpoint: '/admin/seo/',
    titleKey: 'path',
    publishable: false,
    adminOnlyWrite: true,
    description: 'Override the title, description or social image for any URL path.',
    columns: [{ key: 'path', label: 'Path' }, { key: 'title', label: 'Title' }, { key: 'noindex', label: 'Noindex', kind: 'bool' }, UPDATED_COL],
    fields: [
      { name: 'path', label: 'Path', type: 'text', required: true, placeholder: '/products/tavqen-pdf' },
      { name: 'title', label: 'Title', type: 'text' },
      { name: 'description', label: 'Description', type: 'textarea', wide: true },
      { name: 'canonical_url', label: 'Canonical URL', type: 'url' },
      { name: 'og_image', label: 'Social image', type: 'media' },
      { name: 'noindex', label: 'Hide from search engines', type: 'boolean' },
    ],
  },
}

export const PAGE_FIELDS: FieldDef[] = [
  { name: 'title', label: 'Page name', type: 'text', required: true },
  { name: 'hero_eyebrow', label: 'Hero eyebrow', type: 'text' },
  { name: 'hero_title', label: 'Hero headline', type: 'text', wide: true },
  { name: 'hero_subtitle', label: 'Hero supporting text', type: 'textarea', wide: true },
  { name: 'hero_cta_label', label: 'Primary button label', type: 'text' },
  { name: 'hero_cta_url', label: 'Primary button link', type: 'text' },
  { name: 'hero_secondary_label', label: 'Secondary button label', type: 'text' },
  { name: 'hero_secondary_url', label: 'Secondary button link', type: 'text' },
  { name: 'og_image', label: 'Social sharing image', type: 'media', section: 'SEO' },
  ...seo,
]

export const SECTION_FIELDS: FieldDef[] = [
  { name: 'eyebrow', label: 'Eyebrow', type: 'text' },
  { name: 'title', label: 'Title', type: 'text', wide: true },
  { name: 'body', label: 'Body', type: 'textarea', wide: true },
  { name: 'items', label: 'Items', type: 'items', wide: true },
  { name: 'cta_label', label: 'Button label', type: 'text' },
  { name: 'cta_url', label: 'Button link', type: 'text' },
  { name: 'image', label: 'Image', type: 'media' },
  { name: 'display_order', label: 'Order', type: 'number' },
  { name: 'is_visible', label: 'Visible on site', type: 'boolean' },
]
