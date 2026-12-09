/**
 * Page names exactly as visitors see them in the site menu, keyed by the page's
 * internal key (which, like the URL, never changes). Used everywhere in the admin
 * so the dashboard and the website speak the same language.
 */
export const PAGE_NAMES: Record<string, string> = {
  home: 'Home',
  about: 'Company',
  'what-we-build': 'Services',
  products: 'Products',
  projects: 'Our Work',
  careers: 'Careers',
  contact: 'Start a Project',
  'not-found': 'Page not found',
}

/** What each page controls, in one line. */
export const PAGE_DESCRIPTIONS: Record<string, string> = {
  home: 'The home page: hero, services, products, selected work, process and questions.',
  about: 'Who Tavqen is: story, mission, values, team and journey.',
  'what-we-build': 'The services overview. Each service’s own page is edited in Content lists → Services.',
  products: 'The products overview. Each product is edited in Content lists → Products.',
  projects: 'The portfolio overview. Each project is edited in Content lists → Projects.',
  careers: 'Why join, how we work and the general application. Jobs are in Content lists → Job openings.',
  contact: 'The project inquiry form, contact details and questions.',
  'not-found': 'Shown when someone opens an address that does not exist.',
}

export const pageName = (key: string, fallback?: string) => PAGE_NAMES[key] ?? fallback ?? key
