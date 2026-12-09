import type { PageContent } from './types'

/**
 * Hero copy rendered before the CMS responds (and if it cannot be reached).
 * Kept identical to the seeded defaults (backend seed_site) so the first
 * paint matches the loaded content and nothing shifts.
 */
function page(key: string, title: string, eyebrow: string, heroTitle: string, subtitle: string, cta = ['', ''], secondary = ['', '']): PageContent {
  return {
    key,
    title,
    hero_eyebrow: eyebrow,
    hero_title: heroTitle,
    hero_subtitle: subtitle,
    hero_cta_label: cta[0],
    hero_cta_url: cta[1],
    hero_secondary_label: secondary[0],
    hero_secondary_url: secondary[1],
    seo_title: '',
    seo_description: subtitle,
    og_image: null,
    sections: {},
    updated_at: '',
  }
}

export const FALLBACK_PAGES: Record<string, PageContent> = {
  home: page(
    'home', 'Home', 'Software studio · Product company', 'Technology that moves ideas forward.',
    'We design and develop digital products and software solutions that turn meaningful ideas into reality.',
    ['Start a project', '/contact'], ['Explore our products', '/products'],
  ),
  'what-we-build': page(
    'what-we-build', 'What We Build', 'Capabilities', 'Everything an idea needs to become software.',
    'Design, engineering and delivery across web, mobile, games, backend systems and the cloud — connected into one coherent practice.',
    ['Discuss your project', '/contact'],
  ),
  products: page(
    'products', 'Products', 'Tavqen products', 'Software we design, build and maintain.',
    'Focused tools created in-house at Tavqen — built with the same care we bring to every client engagement.',
  ),
  projects: page(
    'projects', 'Projects', 'Work', 'Built with intent. Shipped with care.',
    'Client engagements, internal initiatives and experiments — each documented with the challenge, the approach and what we delivered.',
  ),
  about: page(
    'about', 'About', 'About Tavqen', 'People, ideas and the craft of building software.',
    'Tavqen Technology is a software development studio and an independent product company, united by one commitment: building useful technology properly.',
  ),
  careers: page(
    'careers', 'Careers', 'Careers', "Grow with the work you're proud of.",
    'Join a team that cares about craft, learning and building technology that\'s genuinely useful.',
    ['View open positions', '#openings'],
  ),
  contact: page(
    'contact', 'Contact', 'Contact', "Let's start a conversation.",
    'Tell us about your project, ask a question or propose a collaboration. Every message is read by our team.',
  ),
  'not-found': {
    ...page(
      'not-found', 'Page not found', 'Error 404', 'This page doesn’t exist.',
      'The link may be outdated, or the content may have been moved or unpublished. Try one of these instead:',
      ['Back to home', '/'], ['Start a Project', '/contact'],
    ),
    seo_title: 'Page not found',
    seo_description: '',
    sections: {
      links: {
        key: 'links', eyebrow: '', title: 'Main pages', body: '', cta_label: '', cta_url: '', image: null,
        items: [
          { title: 'Services', url: '/what-we-build' },
          { title: 'Products', url: '/products' },
          { title: 'Our Work', url: '/projects' },
          { title: 'Company', url: '/about' },
          { title: 'Careers', url: '/careers' },
        ],
      },
    },
  },
}
