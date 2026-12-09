export type PublicationStatus = 'draft' | 'published' | 'archived'

export interface Paginated<T> {
  count: number
  next: string | null
  previous: string | null
  results: T[]
}

export interface Media {
  id: number
  url: string
  alt_text: string
  caption: string
  width: number | null
  height: number | null
}

export interface ListItem {
  title: string
  description?: string
  /** Optional extra keys used by redesigned sections (set in the CMS items editor). */
  icon?: string
  tag?: string
  tagline?: string
  badge?: string
  category?: string
  eyebrow?: string
  url?: string
  points?: string[]
  tags?: string[]
  benefit?: string
}

export interface StatItem {
  value: string
  label: string
}

export interface LinkItem {
  label?: string
  url: string
  platform?: string
}

export interface PageSection {
  key: string
  eyebrow: string
  title: string
  body: string
  items: ListItem[]
  cta_label: string
  cta_url: string
  highlight?: string
  secondary_label?: string
  secondary_url?: string
  note?: string
  image: Media | null
  /** Optional small-screen version of `image`. */
  mobile_image?: Media | null
  media?: GalleryItem[]
  /** '' = placed by the page's own design; otherwise one of the approved reusable layouts. */
  layout?: SectionLayout
}

export type SectionLayout = '' | 'text' | 'image_text' | 'text_image' | 'cards' | 'stats' | 'steps' | 'gallery' | 'logos' | 'faq' | 'cta'

export interface PageContent {
  key: string
  title: string
  hero_eyebrow: string
  hero_title: string
  hero_highlight?: string
  hero_subtitle: string
  hero_cta_label: string
  hero_cta_url: string
  hero_secondary_label: string
  hero_secondary_url: string
  seo_title: string
  seo_description: string
  og_image: Media | null
  sections: Record<string, PageSection>
  updated_at: string
  featured_products?: ProductSummary[]
  featured_projects?: ProjectSummary[]
  services?: Service[]
}

export interface SiteSettings {
  site_name: string
  tagline: string
  description: string
  contact_email: string
  careers_email: string
  phone: string
  address: string
  social_links: LinkItem[]
  footer_text: string
  footer_note: string
  default_seo_title: string
  default_seo_description: string
  default_og_image: Media | null
  accepting_projects: boolean
  whatsapp_number?: string
  office_hours?: string
  availability_text?: string
  /** Registered legal name from SEO settings; empty until verified by the owner. */
  legal_name?: string
  /** Replaceable brand imagery; null = the built-in brand files. */
  header_logo?: Media | null
  footer_logo?: Media | null
  brand_mark?: Media | null
  /** Shown where a product, project or service has no image of its own. */
  fallback_image?: Media | null
  /** Interface wording edited in the CMS (see lib/uiText.ts). */
  ui_text?: Record<string, string>
  /** Replacement pictures for fixed visual locations (lib/imageSlots.ts). */
  image_slots?: Record<string, { image: Media | null; mobile_image: Media | null; fit?: '' | 'cover' | 'contain' | 'natural'; position?: string }>
}

export interface NavItem {
  id: number
  label: string
  url: string
  location: 'header' | 'footer' | 'legal'
  group: string
  open_in_new_tab: boolean
  badge?: string
}

export interface Navigation {
  header: NavItem[]
  footer: NavItem[]
  legal: NavItem[]
}

export interface CategoryRef {
  name: string
  slug: string
}

export interface Category extends CategoryRef {
  id: number
  description: string
  product_count?: number
  project_count?: number
}

export type Lifecycle = 'in_development' | 'coming_soon' | 'available' | 'discontinued'

export interface ProductSummary {
  id: number
  slug: string
  name: string
  tagline: string
  summary: string
  category: CategoryRef | null
  lifecycle: Lifecycle
  lifecycle_label: string
  platforms: string[]
  logo: Media | null
  cover: Media | null
  accent_color: string
  is_featured: boolean
  preview_screenshots?: GalleryItem[]
}

export interface GalleryItem {
  media: Media
  caption: string
}

export interface ProductDetail extends ProductSummary {
  description: string
  features: ListItem[]
  website_url: string
  current_version: string
  screenshots: GalleryItem[]
  downloads: { platform: string; label: string; url: string }[]
  updates: { id: number; title: string; version: string; body: string; released_on: string | null }[]
  related: ProductSummary[]
  stats?: StatItem[]
  seo_title: string
  seo_description: string
  status: PublicationStatus
}

export type ProjectKind = 'client' | 'internal' | 'experimental'
export type ProjectProgress = 'completed' | 'in_development'

export interface ProjectSummary {
  id: number
  slug: string
  title: string
  summary: string
  kind: ProjectKind
  kind_label: string
  progress: ProjectProgress
  progress_label: string
  category: CategoryRef | null
  year: number | null
  technologies: string[]
  cover: Media | null
  is_featured: boolean
  short_title?: string
  accent_color?: string
}

export interface ProjectDetail extends ProjectSummary {
  description: string
  client_name: string
  challenge: string
  solution: string
  results: string
  impact?: string
  stats?: StatItem[]
  live_url: string
  repository_url: string
  gallery: GalleryItem[]
  case_study: { title: string; overview: string; sections: ListItem[] } | null
  services: { title: string; slug: string }[]
  related: ProjectSummary[]
  seo_title: string
  seo_description: string
  status: PublicationStatus
}

export interface Service {
  id: number
  slug: string
  title: string
  summary: string
  description: string
  icon: string
  image: Media | null
  technologies: string[]
  deliverables: ListItem[]
  related_projects: ProjectSummary[]
  display_order: number
  short_title?: string
  badge?: string
  tagline?: string
  overview?: string
  challenge?: string
  solution?: string
  timeline?: string
  engagement_model?: string
  cta_label?: string
  features?: string[]
  metrics?: StatItem[]
  process?: ListItem[]
  visual_type?: '' | 'mobile' | 'web' | 'ai' | 'software' | 'game'
  related_services?: ServiceRef[]
  status?: PublicationStatus
}

export interface ServiceRef {
  id: number
  slug: string
  title: string
  short_title: string
  badge: string
  tagline: string
  summary: string
  icon: string
  display_order: number
}

export interface TeamMember {
  id: number
  slug: string
  name: string
  position: string
  biography: string
  photo: Media | null
  skills: string[]
  social_links: LinkItem[]
  is_founder: boolean
}

export interface JobSummary {
  id: number
  slug: string
  title: string
  department: string
  location: string
  employment_type: 'full_time' | 'part_time' | 'contract' | 'internship'
  employment_type_label: string
  workplace: string
  workplace_label: string
  summary: string
  closes_on: string | null
  published_at: string | null
  code?: string
  experience?: string
  compensation?: string
  tech_stack?: string[]
}

export interface JobDetail extends JobSummary {
  description: string
  responsibilities: string[]
  requirements: string[]
  nice_to_have: string[]
  seo_title: string
  seo_description: string
  status: PublicationStatus
}

export interface FAQ {
  id: number
  question: string
  answer: string
  category: string
}

export interface LegalPage {
  slug: string
  title: string
  body: string
  effective_date: string | null
  seo_title: string
  seo_description: string
  updated_at: string
}

export interface SubmissionResult {
  ok: boolean
  reference?: string
}
