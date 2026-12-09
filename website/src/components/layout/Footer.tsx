import { Link } from 'react-router-dom'

import { useLegalPages, useNavigation, useProducts, useServices, useSiteSettings } from '../../lib/queries'
import { useUiText } from '../../lib/uiText'
import type { NavItem } from '../../lib/types'
import { Icon } from '../ui/Icon'
import { SocialLinks } from '../ui/SocialIcon'
import { SiteLogo } from './Navbar'

/**
 * Public footer (redesign C-02). Every value comes from the CMS:
 *  - brand text, status line, contact details, socials: Site settings
 *  - link columns: Navigation & footer (footer items grouped by "Footer group", optional badge)
 *  - Services / Products columns: published Service and Product records
 *  - legal row: legal links whose page is published (drafts are never linked)
 * The registered legal name is shown only once it is entered (SEO settings ->
 * Organization); otherwise the public brand name is used.
 */
const DEFAULT_FOOTER: Record<string, { label: string; url: string; badge?: string }[]> = {
  Company: [
    { label: 'Home', url: '/' },
    { label: 'About Tavqen', url: '/about' },
    { label: 'Careers', url: '/careers' },
    { label: 'Start a Project', url: '/contact' },
  ],
}

const linkCls = 'text-[#64748B] hover:text-[#0088CC] transition-colors'
const headCls = 'text-xs font-bold uppercase tracking-wider text-[#0B132B] mb-4'

function FooterLink({ item }: { item: { label: string; url: string; open_in_new_tab?: boolean; badge?: string } }) {
  const content = (
    <>
      <span>{item.label}</span>
      {item.badge && <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-[2px] bg-emerald-50 text-emerald-800 font-semibold">{item.badge}</span>}
    </>
  )
  // Reference: the "Start a Project" link is the highlighted blue entry of its column.
  const cls =
    item.url === '/contact'
      ? 'text-[#007DBC] font-semibold hover:text-[#00C4FF] transition-colors inline-flex items-center gap-2 text-left'
      : `${linkCls} inline-flex items-center gap-2 text-left`
  if (/^(https?:|mailto:|tel:)/.test(item.url))
    return (
      <a href={item.url} className={cls} target={item.open_in_new_tab ? '_blank' : undefined} rel="noopener noreferrer">
        {content}
      </a>
    )
  return (
    <Link to={item.url} className={cls}>
      {content}
    </Link>
  )
}

function usePublishedLegalLinks(items: NavItem[]): NavItem[] {
  const { data: pages } = useLegalPages()
  const published = new Set((pages ?? []).map((p) => p.slug))
  return items.filter((l) => {
    const m = l.url.match(/^\/legal\/([^/?#]+)/)
    return m ? published.has(m[1]) : /^https?:/.test(l.url)
  })
}

export function Footer() {
  const t = useUiText()
  const { data: nav } = useNavigation()
  const { data: site } = useSiteSettings()
  const { data: services } = useServices()
  const { data: products } = useProducts()
  const groups: Record<string, { label: string; url: string; open_in_new_tab?: boolean; badge?: string }[]> = nav?.footer?.length
    ? nav.footer.reduce<Record<string, NavItem[]>>((acc, item) => {
        ;(acc[item.group || t('footer.links_heading')] ??= []).push(item)
        return acc
      }, {})
    : DEFAULT_FOOTER
  const legal = usePublishedLegalLinks(nav?.legal ?? [])
  const year = new Date().getFullYear()
  const brand = site?.site_name || 'Tavqen Technology'
  const owner = site?.legal_name || brand
  const status = site?.accepting_projects ? site.availability_text || t('footer.accepting') : ''
  const productList = (products?.results ?? []).slice(0, 5)
  const serviceList = (services ?? []).slice(0, 6)

  return (
    <footer className="bg-white border-t border-[#E2E8F0] relative overflow-hidden" aria-labelledby="footer-heading">
      <h2 id="footer-heading" className="sr-only">
        {t('footer.heading')}
      </h2>
      <div data-motion="fade-up" className="w-full max-w-[1180px] mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-[1.25fr_0.7fr_0.7fr_1.25fr_1.35fr] gap-10 lg:gap-8">
          <div className="flex flex-col justify-between">
            <div>
              <Link to="/" className="inline-block mb-5" aria-label={`${brand} — home`}>
                <SiteLogo size="lg" variant="footer" />
              </Link>
              <p className="text-sm text-[#64748B] leading-relaxed max-w-sm mb-6">
                {site?.footer_text || site?.description || t('footer.description')}
              </p>
              {status && (
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#F8FAFC] border border-[#E2E8F0] text-xs text-[#475569] font-medium">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 motion-safe:animate-pulse" aria-hidden="true" />
                  <span>{status}</span>
                </div>
              )}
            </div>
            <SocialLinks links={site?.social_links} owner={brand} className="mt-8" round />
          </div>

          {Object.entries(groups).map(([group, items]) => (
            <div key={group}>
              <h3 className={headCls}>{group}</h3>
              <ul className="space-y-2.5 text-sm">
                {items.map((item) => (
                  <li key={item.label + item.url}>
                    <FooterLink item={item} />
                  </li>
                ))}
              </ul>
            </div>
          ))}

          {serviceList.length > 0 && (
            <div>
              <h3 className={headCls}>{t('footer.services_heading')}</h3>
              <ul className="space-y-2.5 text-sm">
                {serviceList.map((s) => (
                  <li key={s.id}>
                    <Link to={`/what-we-build/${s.slug}`} className={`${linkCls} text-left`}>
                      {s.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <h3 className={headCls}>{t('footer.products_heading')}</h3>
            <ul className="space-y-2.5 text-sm mb-6">
              {productList.map((p) => (
                <li key={p.id}>
                  <Link to={`/products/${p.slug}`} className={`w-full ${linkCls} flex items-center justify-between gap-3`}>
                    <span>{p.name}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded-[2px] shrink-0 ${p.lifecycle === 'available' ? 'bg-[#E0F7FF] text-[#007DBC]' : 'bg-[#F0F9FF] text-[#0369A1]'}`}
                    >
                      {p.lifecycle === 'available' ? t('footer.app_badge') : p.lifecycle_label}
                    </span>
                  </Link>
                </li>
              ))}
              <li>
                <Link to="/contact" className="w-full text-[#007DBC] font-semibold hover:text-[#00C4FF] transition-colors flex items-center justify-between pt-1">
                  <span>{t('footer.inquire')}</span>
                  <Icon name="arrowUpRight" size={14} strokeWidth={2} />
                </Link>
              </li>
            </ul>
            {(site?.contact_email || site?.address || site?.phone) && (
              <div className="pt-4 border-t border-[#E2E8F0] space-y-2 text-xs text-[#64748B]">
                {site?.contact_email && (
                  <div className="flex items-center gap-2">
                    <Icon name="mail" size={14} strokeWidth={2} className="text-[#007DBC] shrink-0" />
                    <a href={`mailto:${site.contact_email}`} className="hover:text-[#0B132B] transition-colors font-medium break-all">
                      {site.contact_email}
                    </a>
                  </div>
                )}
                {site?.phone && (
                  <div className="flex items-center gap-2">
                    <Icon name="phone" size={14} strokeWidth={2} className="text-[#007DBC] shrink-0" />
                    <a href={`tel:${site.phone.replace(/\s+/g, '')}`} className="hover:text-[#0B132B] transition-colors font-medium">
                      {site.phone}
                    </a>
                  </div>
                )}
                {site?.address && (
                  <div className="flex items-start gap-2">
                    <Icon name="pin" size={14} strokeWidth={2} className="text-[#007DBC] shrink-0 mt-0.5" />
                    <span className="whitespace-pre-line">{site.address}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="mt-16 pt-8 border-t border-[#E2E8F0] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#64748B]">
          <p>
            © {year} {owner}. {site?.footer_note || t('footer.rights')}
          </p>
          {legal.length > 0 && (
            <ul className="flex items-center gap-6 font-medium" aria-label={t('footer.legal_label')}>
              {legal.map((l) => (
                <li key={l.id}>
                  <Link to={l.url} className="hover:text-[#0B132B] transition-colors">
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
