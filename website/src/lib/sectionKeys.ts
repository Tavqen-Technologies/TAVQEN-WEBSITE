import type { SectionLayout } from './types'

/**
 * Section keys each public page's design places itself (by key). Any other section
 * of the page is shown only if an administrator gives it one of the approved layouts
 * (components/content/CustomSections.tsx); the admin page editor uses this list to
 * label sections and to keep built-in sections on their designed layout.
 */
export const BUILT_IN_SECTIONS: Record<string, readonly string[]> = {
  home: ['hero_showcase', 'what_we_build', 'featured_products', 'featured_projects', 'why', 'approach', 'faq'],
  'what-we-build': ['overview', 'reasons', 'cta'],
  products: ['overview', 'empty', 'principles', 'lifecycle', 'cta'],
  projects: ['empty', 'cta'],
  about: ['introduction', 'story', 'mission', 'vision', 'direction', 'values', 'philosophy', 'team', 'journey', 'capabilities', 'future', 'cta'],
  careers: ['why', 'culture', 'approach', 'openings', 'internships', 'open_application'],
  contact: ['start_project', 'general', 'collaboration', 'details', 'call', 'faq'],
  'not-found': ['links'],
}

export const isBuiltInSection = (pageKey: string, sectionKey: string) => (BUILT_IN_SECTIONS[pageKey] ?? []).includes(sectionKey)

/** Approved reusable layouts (mirrors backend PageSection.Layout). */
export const SECTION_LAYOUTS: { value: Exclude<SectionLayout, ''>; label: string; hint: string }[] = [
  { value: 'text', label: 'Text', hint: 'Heading, paragraphs and buttons.' },
  { value: 'image_text', label: 'Image and text', hint: 'Image on the left, text (and optional checklist items) on the right.' },
  { value: 'text_image', label: 'Text and image', hint: 'Text on the left, image on the right.' },
  { value: 'cards', label: 'Card grid', hint: 'One card per item: icon, title, description, bullet points, link.' },
  { value: 'stats', label: 'Statistics', hint: 'Item title = the figure, description = its label. Verified figures only.' },
  { value: 'steps', label: 'Process steps / timeline', hint: 'Numbered steps from the items.' },
  { value: 'gallery', label: 'Image gallery', hint: 'Gallery images with captions.' },
  { value: 'logos', label: 'Logo collection', hint: 'Gallery images shown as a logo row. Only logos you may use.' },
  { value: 'faq', label: 'Questions and answers', hint: 'Item title = question, description = answer.' },
  { value: 'cta', label: 'Call to action', hint: 'Heading, text, buttons and a small note.' },
]

/** Plain-language names for each page's designed sections, in the order they appear on the page. */
export const SECTION_NAMES: Record<string, Record<string, string>> = {
  home: { hero_showcase: 'Hero image strip', what_we_build: 'Services section', featured_products: 'Products section', featured_projects: 'Project showcase', why: 'Why Tavqen (principles)', approach: 'Process section', faq: 'Questions section' },
  'what-we-build': { overview: 'Services overview', reasons: 'Why work with us', cta: 'Final call to action' },
  products: { overview: 'Product list', empty: 'Message when there are no products', principles: 'Principles timeline', lifecycle: 'How we build', cta: 'Final call to action' },
  projects: { empty: 'Message when there are no projects', cta: 'Final call to action' },
  about: { introduction: 'Introduction', story: 'Our story', mission: 'Mission', vision: 'Vision', direction: 'Direction', values: 'Values', philosophy: 'Philosophy', team: 'Team', journey: 'Journey', capabilities: 'Capabilities', future: 'Looking ahead', cta: 'Final call to action' },
  careers: { why: 'Why work with us', culture: 'Culture', approach: 'How we work', openings: 'Open positions', internships: 'Internships', open_application: 'General application' },
  contact: { start_project: 'Project inquiry form', general: 'General questions', collaboration: 'Collaboration', details: 'Direct contact details', call: 'Call or WhatsApp', faq: 'Questions section' },
  'not-found': { links: 'Suggested links' },
}

export const sectionName = (pageKey: string, sectionKey: string, title?: string) =>
  SECTION_NAMES[pageKey]?.[sectionKey] ?? (title?.trim() || sectionKey.replace(/[_-]+/g, ' ').replace(/^./, (c) => c.toUpperCase()))

/** Design order of a designed section (unknown sections sort after). */
export const sectionRank = (pageKey: string, sectionKey: string) => {
  const i = (BUILT_IN_SECTIONS[pageKey] ?? []).indexOf(sectionKey)
  return i < 0 ? 1000 : i
}
