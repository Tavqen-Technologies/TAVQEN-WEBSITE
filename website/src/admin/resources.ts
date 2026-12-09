/**
 * Declarative configuration for CMS modules. The generic list/edit screens
 * render tables and forms from these definitions; permissions are still
 * enforced by the Django API.
 */
import { SECTION_LAYOUTS } from '../lib/sectionKeys'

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
  | 'stats'
  | 'steps'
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
  /** Extra editable keys for 'items' rows (title + description are always shown). */
  itemFields?: ItemColumn[]
  /** media fields: library category to open/upload into, and what shows when empty. */
  mediaCategory?: string
  builtIn?: string
}

export interface ItemColumn {
  key: string
  label: string
  /** 'list' = one entry per line, stored as a string array */
  type?: 'text' | 'textarea' | 'url' | 'list'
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
}

/** Backend permission resource of each screen (backend/apps/core/access.py RESOURCES). */
const PERMISSION_RESOURCE: Record<string, string> = {
  products: 'products', 'product-updates': 'products', 'product-categories': 'product_categories',
  projects: 'projects', 'case-studies': 'projects', 'project-categories': 'project_categories',
  services: 'services', team: 'team', careers: 'careers', faqs: 'faqs', legal: 'legal', navigation: 'navigation',
}

/** `perm(def, 'edit')` -> "services.edit" */
export function perm(def: Pick<ResourceDef, 'key'>, action: 'view' | 'create' | 'edit' | 'delete' | 'publish'): string {
  return `${PERMISSION_RESOURCE[def.key] ?? def.key}.${action}`
}

const STATUS_COL: ColumnDef = { key: 'status', label: 'Status', kind: 'status' }
const UPDATED_COL: ColumnDef = { key: 'updated_at', label: 'Updated', kind: 'date' }
const seo: FieldDef[] = [
  { name: 'seo_title', label: 'SEO title', type: 'text', section: 'SEO', help: 'Default search title (falls back to the name). SEO → Page optimization can override it with a reviewed version.' },
  { name: 'seo_description', label: 'SEO description', type: 'textarea', section: 'SEO', help: 'Default meta description (falls back to the summary). SEO → Page optimization can override it.' },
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
      { name: 'features', label: 'Features', type: 'items', wide: true, section: 'Details', itemFields: [{ key: 'icon', label: 'Icon name (optional)' }, { key: 'benefit', label: 'User benefit (optional)' }] },
      { name: 'stats', label: 'Key facts', type: 'stats', wide: true, section: 'Details', help: 'Up to 6 short facts shown as tiles (e.g. "Android" / "Platform"). Verified facts only.' },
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
      { name: 'short_title', label: 'Short title', type: 'text', help: 'Used on selectors and chips. Falls back to the title.' },
      { name: 'slug', label: 'Slug', type: 'slug' },
      { name: 'summary', label: 'Summary', type: 'textarea', wide: true },
      { name: 'accent_color', label: 'Accent colour', type: 'color' },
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
      { name: 'impact', label: 'Impact statement', type: 'text', wide: true, section: 'Case study', help: 'One verified sentence shown in the hero. Leave blank if not verified.' },
      { name: 'stats', label: 'Key facts', type: 'stats', wide: true, section: 'Case study', help: 'Up to 6 verified facts shown as tiles.' },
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
    previewPath: (r) => `/what-we-build/${r.slug}`,
    fields: [
      { name: 'title', label: 'Title', type: 'text', required: true },
      { name: 'short_title', label: 'Short title', type: 'text', help: 'Used on tabs and the service switcher. Falls back to the title.' },
      { name: 'slug', label: 'Slug', type: 'slug', help: 'Detail page: /what-we-build/<slug>.' },
      { name: 'summary', label: 'Summary', type: 'textarea', wide: true },
      { name: 'description', label: 'Description', type: 'textarea', wide: true },
      { name: 'icon', label: 'Icon', type: 'select', options: ['web', 'mobile', 'software', 'game', 'design', 'api', 'cloud', 'product', 'ai'].map((v) => ({ value: v, label: v })) },
      { name: 'visual_type', label: 'Illustration', type: 'select', options: [{ value: 'mobile', label: 'Mobile app' }, { value: 'web', label: 'Web dashboard' }, { value: 'ai', label: 'AI / automation' }, { value: 'software', label: 'Software / terminal' }, { value: 'game', label: 'Game' }], help: 'Decorative illustration. Blank = chosen from the icon.' },
      { name: 'badge', label: 'Badge', type: 'text', help: 'Short label, e.g. "Most requested". No unverified claims.' },
      { name: 'tagline', label: 'Tagline', type: 'text', wide: true },
      { name: 'cta_label', label: 'Button label', type: 'text', help: 'Defaults to "Start a Project".' },
      { name: 'overview', label: 'Overview', type: 'textarea', wide: true, section: 'Detail page' },
      { name: 'challenge', label: 'The challenge', type: 'textarea', wide: true, section: 'Detail page' },
      { name: 'solution', label: 'How we engineer it', type: 'textarea', wide: true, section: 'Detail page' },
      { name: 'features', label: 'Highlights', type: 'tags', wide: true, section: 'Detail page', help: 'Short bullet points shown on service cards (max 4 are shown).' },
      { name: 'metrics', label: 'Key facts', type: 'stats', wide: true, section: 'Detail page', help: 'Up to 6 verified facts shown as tiles.' },
      { name: 'process', label: 'Process steps', type: 'steps', wide: true, section: 'Detail page' },
      { name: 'timeline', label: 'Typical timeline', type: 'text', section: 'Detail page', help: 'e.g. "6–12 weeks". Leave blank if it varies.' },
      { name: 'engagement_model', label: 'Engagement model', type: 'text', section: 'Detail page' },
      { name: 'related_services', label: 'Related services', type: 'relationMulti', endpoint: '/admin/services/', labelKey: 'title', wide: true, section: 'Detail page', help: 'Up to 3 are shown publicly.' },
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
      { name: 'code', label: 'Role code', type: 'text', help: 'Optional reference, e.g. ENG-01.' },
      { name: 'department', label: 'Department', type: 'text' },
      { name: 'experience', label: 'Experience', type: 'text', help: 'e.g. "2+ years".' },
      { name: 'compensation', label: 'Compensation', type: 'text', help: 'Only publish a range that has been approved.' },
      { name: 'tech_stack', label: 'Tech stack', type: 'tags', wide: true },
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
    columns: [{ key: 'label', label: 'Label' }, { key: 'url', label: 'URL' }, { key: 'location', label: 'Location', kind: 'badge' }, { key: 'group', label: 'Footer group' }, { key: 'display_order', label: 'Order' }, { key: 'is_active', label: 'Active', kind: 'bool' }],
    filters: [{ name: 'location', label: 'Location', options: [{ value: 'header', label: 'Header' }, { value: 'footer', label: 'Footer' }, { value: 'legal', label: 'Footer legal row' }] }],
    fields: [
      { name: 'label', label: 'Label', type: 'text', required: true },
      { name: 'url', label: 'URL', type: 'text', required: true, help: 'Internal path like /about, or a full https:// URL.' },
      { name: 'location', label: 'Location', type: 'select', options: [{ value: 'header', label: 'Header' }, { value: 'footer', label: 'Footer' }, { value: 'legal', label: 'Footer legal row' }] },
      { name: 'group', label: 'Footer group', type: 'text', help: 'Column heading for footer links.' },
      { name: 'badge', label: 'Badge', type: 'text', help: 'Optional small label next to the link (e.g. "Hiring").' },
      { name: 'display_order', label: 'Display order', type: 'number' },
      { name: 'is_active', label: 'Active', type: 'boolean' },
      { name: 'open_in_new_tab', label: 'Open in new tab', type: 'boolean' },
    ],
  },
}

export const PAGE_FIELDS: FieldDef[] = [
  { name: 'title', label: 'Browser-tab title', type: 'text', required: true, section: 'SEO', help: 'Used in the browser tab and search results when no SEO title is set. The page’s name in the site menu is set in Header & footer menus.' },
  { name: 'hero_eyebrow', label: 'Small label above the heading', type: 'text' },
  { name: 'hero_title', label: 'Main heading', type: 'text', wide: true },
  { name: 'hero_highlight', label: 'Highlighted words', type: 'text', wide: true, help: 'Shown after the main heading in the blue brand colour.' },
  { name: 'hero_subtitle', label: 'Description', type: 'textarea', wide: true },
  { name: 'hero_cta_label', label: 'Button text', type: 'text' },
  { name: 'hero_cta_url', label: 'Button link', type: 'text', help: 'A page such as /contact, or a full https:// address.' },
  { name: 'hero_secondary_label', label: 'Second button text', type: 'text' },
  { name: 'hero_secondary_url', label: 'Second button link', type: 'text' },
  { name: 'og_image', label: 'Social sharing image', type: 'media', section: 'SEO' },
  ...seo,
]

export const SECTION_FIELDS: FieldDef[] = [
  {
    name: 'layout',
    label: 'Layout',
    type: 'select',
    options: [{ value: '', label: 'Not shown (no layout chosen)' }, ...SECTION_LAYOUTS.map((l) => ({ value: l.value, label: l.label }))],
    help: SECTION_LAYOUTS.map((l) => `${l.label}: ${l.hint}`).join(' · '),
    wide: true,
  },
  { name: 'eyebrow', label: 'Small label above the heading', type: 'text' },
  { name: 'title', label: 'Heading', type: 'text', wide: true },
  { name: 'highlight', label: 'Highlighted words', type: 'text', wide: true, help: 'Shown after the heading in the blue brand colour.' },
  { name: 'body', label: 'Description', type: 'textarea', wide: true },
  {
    name: 'items',
    label: 'List items (cards, steps, questions…)',
    type: 'items',
    wide: true,
    itemFields: [
      { key: 'icon', label: 'Icon (e.g. check, globe, sparkles)' },
      { key: 'eyebrow', label: 'Small label' },
      { key: 'badge', label: 'Badge' },
      { key: 'category', label: 'Category' },
      { key: 'url', label: 'Link (optional)' },
      { key: 'tag', label: 'Tag / link label' },
      { key: 'points', label: 'Bullet points', type: 'list' },
    ],
    help: 'Optional fields are used only by layouts that show them.',
  },
  { name: 'cta_label', label: 'Button text', type: 'text' },
  { name: 'cta_url', label: 'Button link', type: 'text' },
  { name: 'secondary_label', label: 'Second button text', type: 'text' },
  { name: 'secondary_url', label: 'Second button link', type: 'text' },
  { name: 'note', label: 'Small note', type: 'text', wide: true, help: 'Short caption under the buttons.' },
  { name: 'image', label: 'Desktop image', type: 'media', help: 'Used by layouts that show an image. Its alternative text is set in the media library.', mediaCategory: 'illustrations' },
  { name: 'mobile_image', label: 'Mobile image', type: 'media', help: 'Optional version for phones (under 640 px wide). If empty, the desktop image is used.', mediaCategory: 'illustrations' },
  { name: 'media', label: 'Gallery', type: 'gallery', readKey: 'media_items', wide: true, help: 'Images for layouts that show a gallery (e.g. the home showcase). Use genuine Tavqen screenshots only.' },
  { name: 'is_visible', label: 'Show section', type: 'boolean' },
]
