import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'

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
  const items = (nav?.header?.length ? nav.header : DEFAULT_NAV).filter((i) => i.url !== '/')
  const [scrolled, setScrolled] = useState(false)
  const [hidden, setHidden] = useState(false)
  const [open, setOpen] = useState(false)
  const lastY = useRef(0)
  const location = useLocation()
  const menuButton = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY
      setScrolled(y > 12)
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
      document.body.style.overflow = overflow
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const contact = items.find((i) => i.url === '/contact')
  const links = items.filter((i) => i.url !== '/contact')

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-transform duration-500 ease-[var(--ease-out-expo)] ${hidden && !open ? '-translate-y-full' : 'translate-y-0'}`}
    >
      <div
        className={`transition-[background-color,border-color,backdrop-filter] duration-500 ${
          scrolled || open ? 'border-b border-line/80 bg-canvas/85 backdrop-blur-xl backdrop-saturate-150' : 'border-b border-transparent'
        }`}
      >
        <nav aria-label="Primary" className="container-page flex h-[72px] items-center justify-between gap-6">
          <Logo name={site?.site_name?.split(' ')[0] ?? 'Tavqen'} />
          <ul className="hidden items-center gap-1 lg:flex">
            {links.map((item) => (
              <li key={item.id}>
                <NavAnchor
                  item={item}
                  className={({ isActive }) =>
                    `relative rounded-full px-3.5 py-2 text-[0.875rem] font-medium transition-colors ${isActive ? 'text-ink' : 'text-ink-2 hover:text-ink'}`
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && (
                        <motion.span layoutId="nav-active" className="absolute inset-0 -z-10 rounded-full bg-mist" transition={{ type: 'spring', stiffness: 380, damping: 32 }} />
                      )}
                      {item.label}
                    </>
                  )}
                </NavAnchor>
              </li>
            ))}
          </ul>
          <div className="flex items-center gap-2">
            <LinkButton to={contact?.url ?? '/contact'} size="sm" icon="arrowUpRight" className="hidden sm:inline-flex">
              {contact?.label === 'Contact' || !contact ? 'Start a project' : contact.label}
            </LinkButton>
            <button
              ref={menuButton}
              type="button"
              className="inline-flex size-11 items-center justify-center rounded-full border border-line bg-paper text-ink lg:hidden"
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

      <AnimatePresence>
        {open && (
          <motion.div
            id="mobile-menu"
            ref={panelRef}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="fixed inset-x-0 top-[72px] bottom-0 overflow-y-auto bg-canvas lg:hidden"
          >
            <div className="container-page flex min-h-full flex-col pt-6 pb-10">
              <ul className="flex flex-col">
                {[...links, ...(contact ? [contact] : [])].map((item, i) => (
                  <motion.li
                    key={item.id}
                    initial={{ opacity: 0, y: 18 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.04 * i + 0.05, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                    className="border-b border-line"
                  >
                    <NavAnchor
                      item={item}
                      onClick={() => setOpen(false)}
                      className={({ isActive }) =>
                        `flex items-center justify-between py-4 font-display text-[1.75rem] font-semibold tracking-tight ${isActive ? 'text-accent' : 'text-ink'}`
                      }
                    >
                      {item.label}
                      <Icon name="arrowUpRight" size={20} className="text-ink-3" />
                    </NavAnchor>
                  </motion.li>
                ))}
              </ul>
              <div className="mt-auto pt-10">
                <LinkButton to="/contact" size="lg" icon="arrowRight" className="w-full">
                  Start a project
                </LinkButton>
                {site?.contact_email && (
                  <a href={`mailto:${site.contact_email}`} className="mt-5 block text-center text-sm text-ink-2">
                    {site.contact_email}
                  </a>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  )
}
