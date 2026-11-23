import { Link } from 'react-router-dom'

import { useLegalPages, useNavigation, useSiteSettings } from '../../lib/queries'
import type { NavItem } from '../../lib/types'
import { Icon } from '../ui/Icon'
import { SocialLinks } from '../ui/SocialIcon'
import { Wordmark } from './Logo'

const DEFAULT_FOOTER: Record<string, { label: string; url: string }[]> = {
  Company: [
    { label: 'About', url: '/about' },
    { label: 'Careers', url: '/careers' },
    { label: 'Contact', url: '/contact' },
  ],
  Work: [
    { label: 'What We Build', url: '/what-we-build' },
    { label: 'Products', url: '/products' },
    { label: 'Projects', url: '/projects' },
  ],
}

function FooterLink({ item }: { item: { label: string; url: string; open_in_new_tab?: boolean } }) {
  const cls = 'text-sm text-ink-2 transition-colors hover:text-accent'
  if (/^(https?:|mailto:)/.test(item.url))
    return (
      <a href={item.url} className={cls} target={item.open_in_new_tab ? '_blank' : undefined} rel="noopener noreferrer">
        {item.label}
      </a>
    )
  return (
    <Link to={item.url} className={cls}>
      {item.label}
    </Link>
  )
}

/**
 * Legal links are shown only when the page they point to is published —
 * an active navigation item for a draft page is never exposed.
 */
function usePublishedLegalLinks(items: NavItem[]): NavItem[] {
  const { data: pages } = useLegalPages()
  const published = new Set((pages ?? []).map((p) => p.slug))
  return items.filter((l) => {
    const m = l.url.match(/^\/legal\/([^/?#]+)/)
    return m ? published.has(m[1]) : /^https?:/.test(l.url)
  })
}

export function Footer() {
  const { data: nav } = useNavigation()
  const { data: site } = useSiteSettings()
  const groups: Record<string, { label: string; url: string; open_in_new_tab?: boolean }[]> = nav?.footer?.length
    ? nav.footer.reduce<Record<string, NavItem[]>>((acc, item) => {
        ;(acc[item.group || 'Links'] ??= []).push(item)
        return acc
      }, {})
    : DEFAULT_FOOTER
  const legal = usePublishedLegalLinks(nav?.legal ?? [])
  const year = new Date().getFullYear()
  const name = site?.site_name ?? 'Tavqen Technology'

  return (
    <footer className="relative overflow-hidden border-t border-line bg-mist" aria-labelledby="footer-heading">
      <h2 id="footer-heading" className="sr-only">
        Footer
      </h2>
      <span className="absolute inset-x-0 top-0 h-[2px] bg-[linear-gradient(90deg,transparent,var(--color-cyan)_30%,var(--color-ocean)_70%,transparent)] opacity-60" aria-hidden="true" />
      <div className="container-page relative pt-16 pb-9 md:pt-20">
        <div className="grid gap-12 lg:grid-cols-12 lg:gap-16">
          <div className="lg:col-span-4">
            <Link to="/" aria-label={`${name} — home`} className="inline-flex rounded-md">
              <Wordmark size="lg" name={name.split(' ')[0]} />
            </Link>
            <p className="mt-5 max-w-xs text-[0.9375rem] leading-relaxed text-ink-2">
              {site?.footer_text || 'A software development studio and independent product company.'}
            </p>
            {site?.accepting_projects && (
              <p className="mt-6 inline-flex items-center gap-2 rounded-full border border-line bg-paper px-3.5 py-1.5 text-xs font-medium text-ink-2">
                <span className="size-1.5 rounded-full bg-success" aria-hidden="true" />
                Accepting new projects
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-x-8 gap-y-10 sm:grid-cols-3 sm:gap-x-12 lg:col-span-8">
            {Object.entries(groups).map(([group, items]) => (
              <div key={group}>
                <h3 className="font-sans text-[0.75rem] font-semibold tracking-[0.16em] text-ocean-light uppercase">{group}</h3>
                <ul className="mt-5 space-y-3.5">
                  {items.map((item) => (
                    <li key={item.label + item.url}>
                      <FooterLink item={item} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            <div className="col-span-2 sm:col-span-1">
              <h3 className="font-sans text-[0.75rem] font-semibold tracking-[0.16em] text-ocean-light uppercase">Contact</h3>
              <ul className="mt-5 space-y-3.5 text-sm text-ink-2">
                {site?.contact_email ? (
                  <li>
                    <a href={`mailto:${site.contact_email}`} className="break-all font-medium text-accent transition-colors hover:text-accent-hover">
                      {site.contact_email}
                    </a>
                  </li>
                ) : (
                  <li>
                    <Link to="/contact" className="transition-colors hover:text-accent">
                      Send us a message
                    </Link>
                  </li>
                )}
                {site?.phone && (
                  <li>
                    <a href={`tel:${site.phone.replace(/\s+/g, '')}`} className="transition-colors hover:text-accent">
                      {site.phone}
                    </a>
                  </li>
                )}
                {site?.address && <li className="whitespace-pre-line">{site.address}</li>}
                <li className="pt-1">
                  <Link to="/contact" className="group inline-flex items-center gap-1.5 font-semibold text-accent hover:text-accent-hover">
                    Start a project
                    <Icon name="arrowUpRight" size={15} className="transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </Link>
                </li>
              </ul>
              <SocialLinks links={site?.social_links} owner={name} className="mt-6" />
            </div>
          </div>
        </div>

        <div className="mt-14 flex flex-col gap-4 border-t border-line pt-7 text-xs text-ink-3 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {year} {name}. {site?.footer_note || 'All rights reserved.'}
          </p>
          {legal.length > 0 && (
            <ul className="flex flex-wrap gap-x-6 gap-y-2" aria-label="Legal">
              {legal.map((l) => (
                <li key={l.id}>
                  <Link to={l.url} className="transition-colors hover:text-accent">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </footer>
  )
}
