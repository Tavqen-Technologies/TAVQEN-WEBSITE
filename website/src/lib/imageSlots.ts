/**
 * Image slots: every fixed visual location of the public site whose picture an
 * administrator can replace (Admin → Website images).
 *
 * Each slot keeps its built-in default (an animated illustration, a decorative
 * gradient or a bundled file), so the site looks exactly as designed until a
 * replacement is chosen, and "Restore default" brings the original back. Chosen
 * images arrive with the site settings (`image_slots`), or, for brand images, as
 * the existing site-settings fields.
 */
import tavqenFav from '../assets/brand/tavqen-fav.webp'
import tavqenLogo from '../assets/brand/tavqen-logo.png'
import { useSiteSettings } from './queries'
import type { Media, SiteSettings } from './types'

export type SlotArea = 'Brand' | 'Home' | 'Company' | 'Services' | 'Products' | 'Our Work' | 'Careers' | 'Start a Project' | 'Page not found'

export type SlotFit = 'cover' | 'contain' | 'natural'

export interface SlotDef {
  label: string
  area: SlotArea
  /** Where it appears, in plain words. */
  where: string
  /** What shows when nothing is chosen. */
  builtIn: string
  /** Bundled default file, when the default is a picture (shown as the preview). */
  builtInSrc?: string
  /** Size guidance for the replacement. */
  size: string
  /** Design default: fill the frame (cover, may crop), show it whole (contain) or natural size. */
  fit: SlotFit
  /** Design default focal point (CSS object-position); centre when omitted. */
  position?: string
  /** Shape of the frame the picture is shown in (width / height), for previews and warnings. */
  ratio?: number
  mobile?: boolean
  /** Stored as a site-settings field instead of a slot. */
  setting?: 'header_logo' | 'footer_logo' | 'brand_mark' | 'fallback_image'
  /** Media-library category suggested when uploading for this slot. */
  category: string
}

const bg = (area: SlotArea, page: string): SlotDef => ({
  label: `${page} — hero background`,
  area,
  where: `Behind the top of the ${page} page.`,
  builtIn: 'Soft brand-colour gradient (no picture).',
  size: 'Wide landscape picture, at least 1920×900. A light veil keeps the text readable.',
  fit: 'cover',
  ratio: 16 / 9,
  mobile: true,
  category: 'backgrounds',
})

const visual = (name: string): SlotDef => ({
  label: `${name} illustration`,
  area: 'Services',
  where: `Services page showcase, the service overview and the ${name} service page, for every service using the “${name}” visual (unless the service has its own image).`,
  builtIn: `Animated ${name.toLowerCase()} illustration.`,
  size: 'Landscape picture about 1200×800. It fits inside the illustration frame.',
  fit: 'contain',
  ratio: 1.6,
  mobile: true,
  category: 'illustrations',
})

export const IMAGE_SLOTS = {
  'brand.header_logo': { ratio: 364 / 83, position: 'left', label: 'Header logo', area: 'Brand', where: 'Top of every page (and the footer, unless a footer logo is set).', builtIn: 'Tavqen logo.', builtInSrc: tavqenLogo, size: 'Transparent PNG or WebP, about 360×80.', fit: 'contain', setting: 'header_logo', category: 'brand' },
  'brand.footer_logo': { ratio: 364 / 83, position: 'left', label: 'Footer logo', area: 'Brand', where: 'Footer of every page.', builtIn: 'Same as the header logo.', builtInSrc: tavqenLogo, size: 'Transparent PNG or WebP, about 360×80.', fit: 'contain', setting: 'footer_logo', category: 'brand' },
  'brand.mark': { ratio: 1, label: 'Brand mark (symbol)', area: 'Brand', where: 'Company page logo card (unless replaced below), the “Who we are” badge and the page-not-found page.', builtIn: 'Tavqen “TQ” symbol.', builtInSrc: tavqenFav, size: 'Square transparent picture, at least 256×256.', fit: 'contain', setting: 'brand_mark', category: 'brand' },
  'brand.fallback': { ratio: 16 / 10, position: 'top', label: 'Fallback image', area: 'Brand', where: 'Shown wherever a picture is missing or fails to load (project covers, product screens…).', builtIn: 'Neutral brand placeholder.', size: 'Landscape picture about 1600×1000.', fit: 'cover', setting: 'fallback_image', category: 'defaults' },

  'home.hero.background': bg('Home', 'Home'),

  'services.hero.background': bg('Services', 'Services'),
  'services.visual.mobile': visual('Mobile app'),
  'services.visual.web': visual('Website'),
  'services.visual.ai': visual('AI'),
  'services.visual.software': visual('Software'),
  'services.visual.game': visual('Game'),

  'products.hero.background': bg('Products', 'Products'),
  'products.default.cover': { ratio: 16 / 11, label: 'Default product picture', area: 'Products', where: 'Product page showcase, for products without a cover or screenshots.', builtIn: '“Screenshots coming soon” note.', size: 'Landscape picture about 1600×1100.', fit: 'contain', category: 'defaults' },
  'products.default.logo': { ratio: 1, label: 'Default product icon', area: 'Products', where: 'Product lists, the products orbit and product pages, for products without a logo.', builtIn: 'Generic product icon.', size: 'Square picture, at least 256×256.', fit: 'cover', category: 'defaults' },

  'projects.hero.background': bg('Our Work', 'Our Work'),
  'projects.default.cover': { ratio: 16 / 10, position: 'top', label: 'Default project cover', area: 'Our Work', where: 'Project timeline, project pages and related projects, for projects without a cover.', builtIn: 'The fallback image if set, otherwise a decorative placeholder.', size: 'Landscape picture about 1600×1000.', fit: 'cover', category: 'defaults' },

  'company.hero.background': bg('Company', 'Company'),
  'company.hero.logo': { ratio: 1, label: 'Company logo card symbol', area: 'Company', where: 'The animated logo card at the top of the Company page.', builtIn: 'The brand mark if set, otherwise the Tavqen “TQ” symbol.', builtInSrc: tavqenFav, size: 'Square transparent picture, at least 256×256.', fit: 'contain', category: 'company' },
  'team.default.photo': { ratio: 1, position: 'top', label: 'Default team photo', area: 'Company', where: 'Team section, for members without a photo.', builtIn: 'The member’s initials.', size: 'Square picture, at least 400×400.', fit: 'cover', category: 'company' },

  'careers.hero.background': bg('Careers', 'Careers'),

  'contact.hero.background': bg('Start a Project', 'Start a Project'),
  'contact.hero.illustration': { ratio: 1.6, label: 'Start a Project illustration', area: 'Start a Project', where: 'Beside the heading of the Start a Project page.', builtIn: 'Animated “idea to launch” flow illustration (its labels are in Interface text).', size: 'Landscape picture about 1200×900, transparent background works best.', fit: 'contain', mobile: true, category: 'illustrations' },

  'notfound.illustration': { ratio: 1, label: 'Page-not-found illustration', area: 'Page not found', where: 'Large faded picture on the page-not-found page.', builtIn: 'Faded brand mark.', size: 'Square transparent picture, at least 400×400.', fit: 'contain', category: 'illustrations' },
} satisfies Record<string, SlotDef>

export type SlotKey = keyof typeof IMAGE_SLOTS
export const SLOT_AREAS: SlotArea[] = ['Brand', 'Home', 'Company', 'Services', 'Products', 'Our Work', 'Careers', 'Start a Project', 'Page not found']

export interface SlotValue {
  image: Media | null
  mobile_image: Media | null
  /** Resolved fitting: the administrator's choice, else the design default. */
  fit?: SlotFit
  position?: string
}

/** CSS for a fit/position pair ("natural" never enlarges the picture). */
export function fitStyle(fit?: SlotFit, position?: string) {
  return { objectFit: fit === 'natural' ? ('scale-down' as const) : fit, objectPosition: position || 'center' }
}

/** The replacement chosen for a slot (from site settings), or nulls for the built-in default. */
export function slotValue(site: SiteSettings | undefined, key: SlotKey): SlotValue {
  const def: SlotDef = IMAGE_SLOTS[key]
  const v = site?.image_slots?.[key]
  const fit = (v?.fit || def.fit) as SlotFit
  const position = v?.position || def.position || 'center'
  if (def.setting) return { image: (site?.[def.setting] as Media | null | undefined) ?? null, mobile_image: null, fit, position }
  return { image: v?.image ?? null, mobile_image: v?.mobile_image ?? null, fit, position }
}

export function useImageSlot(key: SlotKey): SlotValue {
  const { data } = useSiteSettings()
  return slotValue(data, key)
}

export const SERVICE_VISUAL_SLOT: Record<string, SlotKey> = {
  mobile: 'services.visual.mobile',
  web: 'services.visual.web',
  ai: 'services.visual.ai',
  software: 'services.visual.software',
  game: 'services.visual.game',
}
