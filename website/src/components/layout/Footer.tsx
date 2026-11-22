import { Link } from 'react-router-dom'

import { useNavigation, useSiteSettings } from '../../lib/queries'
import type { NavItem } from '../../lib/types'
import { Icon, socialIcon } from '../ui/Icon'
import { LogoMark } from './Logo'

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
  const cls = 'text-sm text-white/60 transition-colors hover:text-white'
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

export function Footer() {
  const { data: nav } = useNavigation()
  const { data: site } = useSiteSettings()
  const groups: Record<string, { label: string; url: string; open_in_new_tab?: boolean }[]> = nav?.footer?.length
    ? nav.footer.reduce<Record<string, NavItem[]>>((acc, item) => {
        ;(acc[item.group || 'Links'] ??= []).push(item)
        return acc
      }, {})
    : DEFAULT_FOOTER
  const legal = nav?.legal ?? []
  const year = new Date().getFullYear()
  const name = site?.site_name ?? 'Tavqen Technology'

  return (
    <footer className="relative overflow-hidden bg-ink text-white" aria-labelledby="footer-heading">
      <h2 id="footer-heading" className="sr-only">
        Footer
      </h2>
      <div className="pointer-events-none absolute -top-40 right-[-10%] size-[520px] rounded-full bg-accent/20 blur-[120px]" aria-hidden="true" />
      <div className="container-page relative pt-20 pb-10">
        <div className="grid gap-14 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <div className="flex items-center gap-3">
              <LogoMark inverted size={34} />
              <span className="font-display text-xl font-bold tracking-tight text-white">{name}</span>
            </div>
            <p className="mt-6 max-w-sm text-[0.9375rem] leading-relaxed text-white/60">
              {site?.footer_text || 'A software development studio and independent product company.'}
            </p>
            <Link
              to="/contact"
              className="group mt-10 inline-flex items-end gap-4 font-display text-[clamp(1.75rem,1.2rem+2vw,2.75rem)] leading-none font-semibold tracking-[-0.03em] text-white"
            >
              Start a project
              <span className="mb-1 inline-flex size-10 items-center justify-center rounded-full bg-accent transition-transform duration-500 group-hover:rotate-45">
                <Icon name="arrowUpRight" size={18} />
              </span>
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-10 sm:grid-cols-3 lg:col-span-7">
            {Object.entries(groups).map(([group, items]) => (
              <div key={group}>
                <h3 className="font-sans text-xs font-semibold tracking-[0.14em] text-white/60 uppercase">{group}</h3>
                <ul className="mt-5 space-y-3">
                  {items.map((item) => (
                    <li key={item.label + item.url}>
                      <FooterLink item={item} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            <div className="col-span-2 sm:col-span-1">
              <h3 className="font-sans text-xs font-semibold tracking-[0.14em] text-white/60 uppercase">Contact</h3>
              <ul className="mt-5 space-y-3 text-sm text-white/60">
                {site?.contact_email ? (
                  <li>
                    <a href={`mailto:${site.contact_email}`} className="break-all transition-colors hover:text-white">
                      {site.contact_email}
                    </a>
                  </li>
                ) : (
                  <li>
                    <Link to="/contact" className="transition-colors hover:text-white">
                      Send us a message
                    </Link>
                  </li>
                )}
                {site?.phone && (
                  <li>
                    <a href={`tel:${site.phone.replace(/\s+/g, '')}`} className="transition-colors hover:text-white">
                      {site.phone}
                    </a>
                  </li>
                )}
                {site?.address && <li className="whitespace-pre-line">{site.address}</li>}
              </ul>
              {!!site?.social_links?.length && (
                <ul className="mt-6 flex gap-2" aria-label="Social media">
                  {site.social_links.map((s) => (
                    <li key={s.url}>
                      <a
                        href={s.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={s.label || s.url}
                        className="inline-flex size-10 items-center justify-center rounded-full border border-white/15 text-white/70 transition-colors hover:border-white/40 hover:text-white"
                      >
                        <Icon name={socialIcon(s.label ?? '')} size={16} />
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>

        <div className="mt-20 flex flex-col gap-4 border-t border-white/10 pt-8 text-xs text-white/60 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {year} {name}. {site?.footer_note || 'All rights reserved.'}
          </p>
          {legal.length > 0 && (
            <ul className="flex flex-wrap gap-5">
              {legal.map((l) => (
                <li key={l.id}>
                  <Link to={l.url} className="transition-colors hover:text-white">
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
