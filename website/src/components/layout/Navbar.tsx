import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'

import { useMediaQuery } from '../../lib/hooks'
import { useNavigation, useSiteSettings } from '../../lib/queries'
import type { NavItem } from '../../lib/types'
import { LinkButton } from '../ui/Button'
import { Icon } from '../ui/Icon'
import { Logo } from './Logo'

export const DEFAULT_NAV: NavItem[] = [
  { id: 1, label: 'Home', url: '/', location: 'header', group: '', open_in_new_tab: false },
  { id: 2, label: 'What We Build', url: '/what-we-build', location: 'header', group: '', open_in_new_tab: false },
  { id: 3, label: 'Products', url: '/products', location: 'header', group: '', open_in_new_tab: false },
  { id: 4, label: 'Projects', url: '/projects', location: 'header', group: '', open_in_new_tab: false },
  { id: 5, label: 'About', url: '/about', location: 'header', group: '', open_in_new_tab: false },
  { id: 6, label: 'Careers', url: '/careers', location: 'header', group: '', open_in_new_tab: false },
  { id: 7, label: 'Contact', url: '/contact', location: 'header', group: '', open_in_new_tab: false },
]

/*
 * Breakpoint for the desktop navigation row: logo + five links + CTA need
 * roughly 50rem plus page padding. It was `lg` (1024px), which left no
 * margin, so larger text (browser zoom, a bigger default font size, a longer
 * CMS label) pushed the right-hand links off screen. A rem-based breakpoint
 * scales with the user's text size; below it the menu drawer holds every link.
 * Keep the Tailwind `min-[68rem]:` classes below in sync with this value.
 */
const DESKTOP_NAV_QUERY = '(min-width: 68rem)'

function NavAnchor({ item, className, onClick, children }: { item: NavItem; className?: string | ((a: { isActive: boolean }) => string); onClick?: () => void; children: React.ReactNode | ((a: { isActive: boolean }) => React.ReactNode) }) {
  if (/^https?:/.test(item.url)) {
    const cls = typeof className === 'function' ? className({ isActive: false }) : className
    return (
      <a href={item.url} className={cls} target={item.open_in_new_tab ? '_blank' : undefined} rel="noopener noreferrer" onClick={onClick}>
        {typeof children === 'function' ? children({ isActive: false }) : children}
      </a>
    )
  }
  return (
    <NavLink to={item.url} end={item.url === '/'} className={className} onClick={onClick}>
      {children}
    </NavLink>
  )
}

export function Navbar() {
  const { data: nav } = useNavigation()
  const { data: site } = useSiteSettings()
  const allItems = nav?.header?.length ? nav.header : DEFAULT_NAV
  // On desktop the logo is the way home; the mobile menu lists Home explicitly.
  const items = allItems.filter((i) => i.url !== '/')
  const homeItem = allItems.find((i) => i.url === '/') ?? DEFAULT_NAV[0]
  const [scrolled, setScrolled] = useState(false)
  const [hidden, setHidden] = useState(false)
  const [menuRequested, setOpen] = useState(false)
  // Desktop layout only when the full row genuinely fits (see DESKTOP_NAV_QUERY).
  const desktop = useMediaQuery(DESKTOP_NAV_QUERY, true)
  // Widening the window past the breakpoint closes the drawer (and releases the scroll lock).
  const open = menuRequested && !desktop
  const lastY = useRef(0)
  const location = useLocation()
  const menuButton = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY
      setScrolled(y > 8)
      setHidden(y > 320 && y > lastY.current + 4)
      if (y < lastY.current - 4) setHidden(false)
      lastY.current = y
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => setOpen(false), [location.pathname])

  useEffect(() => {
    if (!open) return
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    // Move focus into the menu so keyboard and screen-reader users land on the links.
    const focusTimer = window.setTimeout(() => panelRef.current?.querySelector<HTMLElement>('a')?.focus(), 30)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        menuButton.current?.focus()
      }
      if (e.key === 'Tab' && panelRef.current) {
        const els = Array.from(panelRef.current.querySelectorAll<HTMLElement>('a,button'))
        const all = [menuButton.current!, ...els]
        const idx = all.indexOf(document.activeElement as HTMLElement)
        if (e.shiftKey && idx <= 0) {
          e.preventDefault()
          all[all.length - 1].focus()
        } else if (!e.shiftKey && idx === all.length - 1) {
          e.preventDefault()
          all[0].focus()
        }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      window.clearTimeout(focusTimer)
      document.body.style.overflow = overflow
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const contact = items.find((i) => i.url === '/contact')
  const links = items.filter((i) => i.url !== '/contact')
  const ctaLabel = contact?.label === 'Contact' || !contact ? 'Contact us' : contact.label

  return (
    <>
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-transform duration-500 ease-[var(--ease-out-expo)] ${hidden && !open ? '-translate-y-full' : 'translate-y-0'}`}
    >
      <div
        className={`border-b bg-canvas/95 backdrop-blur-xl backdrop-saturate-150 transition-[border-color,box-shadow] duration-500 ${
          scrolled || open ? 'border-line shadow-[0_6px_24px_-18px_rgb(18_97_160/0.35)]' : 'border-line/60'
        }`}
      >
        <nav aria-label="Primary" className="container-page flex h-[4.5rem] items-center justify-between gap-4 xl:gap-6">
          <Logo name={site?.site_name?.split(' ')[0] ?? 'Tavqen'} />

          {/* Only this list may shrink; links never wrap or overflow the bar. */}
          <ul className="hidden min-w-0 items-center gap-0.5 min-[68rem]:flex xl:gap-2">
            {links.map((item) => (
              <li key={item.id} className="shrink-0">
                <NavAnchor
                  item={item}
                  className={({ isActive }) =>
                    `group/nav relative flex h-[4.5rem] items-center px-3 text-[0.9rem] font-medium whitespace-nowrap transition-colors xl:px-3.5 ${
                      isActive ? 'text-accent' : 'text-ink hover:text-accent'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      {item.label}
                      {/* Cyan hover indicator; the active item keeps a solid ocean→cyan bar. */}
                      <span
                        className="absolute inset-x-3 bottom-[18px] xl:inset-x-3.5 h-[2px] origin-left scale-x-0 rounded-full bg-highlight transition-transform duration-300 ease-[var(--ease-out-expo)] group-hover/nav:scale-x-100"
                        aria-hidden="true"
                      />
                      {isActive && (
                        <motion.span
                          layoutId="nav-active"
                          className="absolute inset-x-3 bottom-[18px] xl:inset-x-3.5 h-[2px] rounded-full bg-[linear-gradient(90deg,var(--color-ocean),var(--color-cyan))]"
                          transition={{ type: 'spring', stiffness: 380, damping: 34 }}
                          aria-hidden="true"
                        />
                      )}
                    </>
                  )}
                </NavAnchor>
              </li>
            ))}
          </ul>

          <div className="flex shrink-0 items-center gap-3">
            <LinkButton to={contact?.url ?? '/contact'} size="md" icon="arrowUpRight" className="hidden sm:inline-flex">
              {ctaLabel}
            </LinkButton>
            <button
              ref={menuButton}
              type="button"
              className="inline-flex size-11 items-center justify-center rounded-[var(--radius-md)] border border-line-strong bg-paper text-ink transition-colors hover:bg-raised min-[68rem]:hidden"
              aria-expanded={open}
              aria-controls="mobile-menu"
              aria-label={open ? 'Close menu' : 'Open menu'}
              onClick={() => setOpen((o) => !o)}
            >
              <Icon name={open ? 'close' : 'menu'} size={20} />
            </button>
          </div>
        </nav>
      </div>
    </header>

      {/*
        The drawer is rendered OUTSIDE <header> on purpose. The header carries a
        `translate` (it slides away on scroll), and any transform makes an element
        the containing block for its `position: fixed` descendants. Inside the
        header, `top-[4.5rem] bottom-0` was measured against the 72px-tall header,
        so the drawer collapsed to zero height and no links were visible on mobile.
      */}
      <AnimatePresence>
        {open && (
          <motion.div
            id="mobile-menu"
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label="Site menu"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-x-0 top-[4.5rem] bottom-0 z-40 overflow-x-hidden overflow-y-auto overscroll-contain border-t border-line bg-canvas min-[68rem]:hidden"
          >
            <div className="container-page relative flex min-h-full flex-col pt-6 pb-10">
              <p className="eyebrow mb-3">Menu</p>
              <ul className="flex flex-col">
                {[homeItem, ...links, ...(contact ? [contact] : [])].map((item) => (
                  <li key={item.id} className="border-b border-line">
                    <NavAnchor
                      item={item}
                      onClick={() => setOpen(false)}
                      className={({ isActive }) =>
                        `flex min-h-14 items-center justify-between gap-4 py-3 font-display text-[1.25rem] font-semibold tracking-tight transition-colors ${isActive ? 'text-accent' : 'text-ink hover:text-accent'}`
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <span className="flex min-w-0 items-center gap-3">
                            <span className={`h-5 w-[3px] shrink-0 rounded-full ${isActive ? 'bg-highlight' : 'bg-line-strong'}`} aria-hidden="true" />
                            <span className="truncate">{item.label}</span>
                            {isActive && <span className="sr-only">(current page)</span>}
                          </span>
                          <Icon name="arrowRight" size={18} className="shrink-0 text-ink-3" />
                        </>
                      )}
                    </NavAnchor>
                  </li>
                ))}
              </ul>
              <div className="mt-auto pt-10">
                <LinkButton to={contact?.url ?? '/contact'} size="lg" icon="arrowRight" className="w-full" onClick={() => setOpen(false)}>
                  Start a project
                </LinkButton>
                {site?.contact_email && (
                  <a href={`mailto:${site.contact_email}`} className="mt-5 block text-center text-sm text-ink-2 hover:text-accent">
                    {site.contact_email}
                  </a>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
