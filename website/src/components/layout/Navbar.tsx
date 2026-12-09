import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'

import { fitStyle, slotValue } from '../../lib/imageSlots'
import { useNavigation, useSiteSettings } from '../../lib/queries'
import { useUiText } from '../../lib/uiText'
import type { NavItem } from '../../lib/types'
import { Icon } from '../ui/Icon'
import tavqenLogo from '../../assets/brand/tavqen-logo.png'

/**
 * Public header (redesign C-01): floating white capsule with a scroll-progress
 * line, centred links and the "Start a Project" pill.
 *
 * Links come from the CMS (Navigation & footer -> Header); the item pointing at
 * /contact becomes the call-to-action pill. Existing URLs are unchanged; only the
 * labels follow the design. Keyboard: focus trap, Escape and outside click close
 * the mobile menu.
 */
export const DEFAULT_NAV: NavItem[] = [
  { id: 1, label: 'Home', url: '/', location: 'header', group: '', open_in_new_tab: false },
  { id: 2, label: 'Company', url: '/about', location: 'header', group: '', open_in_new_tab: false },
  { id: 3, label: 'Services', url: '/what-we-build', location: 'header', group: '', open_in_new_tab: false },
  { id: 4, label: 'Products', url: '/products', location: 'header', group: '', open_in_new_tab: false },
  { id: 5, label: 'Our Work', url: '/projects', location: 'header', group: '', open_in_new_tab: false },
  { id: 6, label: 'Careers', url: '/careers', location: 'header', group: '', open_in_new_tab: false },
  { id: 7, label: 'Start a Project', url: '/contact', location: 'header', group: '', open_in_new_tab: false },
]

/**
 * The brand lockup used across the public site: the reference design's own logo image
 * (Tavqen-Web/src/assits/Tavqen-logo.png). Reference heights: navbar h-6 (its sm:h-7.5 did
 * not exist in the v3 build), footer h-7 / sm:h-8.
 */
export function SiteLogo({ size = 'md', className, variant = 'header' }: { size?: 'md' | 'lg'; className?: string; variant?: 'header' | 'footer' }) {
  // Replaceable in Admin → Website images → Brand; the bundled reference logo is the default.
  const { data: site } = useSiteSettings()
  const [failed, setFailed] = useState<string | null>(null)
  const media = (variant === 'footer' ? site?.footer_logo || site?.header_logo : site?.header_logo) ?? null
  const cls = className ?? `${size === 'lg' ? 'h-7 sm:h-8' : 'h-6'} w-auto object-contain`
  if (media?.url && failed !== media.url) {
    // A replacement keeps the original logo's footprint (same height and width), fitted
    // inside it, so a wider or squarer logo never pushes the menu around.
    const slot = slotValue(site, variant === 'footer' && site?.footer_logo ? 'brand.footer_logo' : 'brand.header_logo')
    return (
      <span className={`inline-block aspect-[364/83] ${cls}`}>
        <img src={media.url} alt={media.alt_text || 'TAVQEN'} className="block h-full w-full" style={fitStyle(slot.fit, slot.position)} onError={() => setFailed(media.url)} />
      </span>
    )
  }
  return <img src={tavqenLogo} alt="TAVQEN" width={364} height={83} className={cls} />
}

function isActivePath(pathname: string, url: string) {
  if (url === '/') return pathname === '/'
  return pathname === url || pathname.startsWith(`${url}/`)
}

function HeaderLink({ item, pathname, onClick, mobile = false }: { item: NavItem; pathname: string; onClick?: () => void; mobile?: boolean }) {
  const t = useUiText()
  const active = isActivePath(pathname, item.url)
  const cls = mobile
    ? `w-full px-3 py-2.5 rounded-[12px] text-sm transition-colors flex items-center justify-between text-left ${active ? 'bg-[#E0F7FF] text-[#007DBC] font-semibold' : 'text-gray-700 hover:text-black hover:bg-gray-100 font-medium'}`
    : `text-[13px] lg:text-[13.5px] transition-colors relative py-1 whitespace-nowrap ${active ? 'font-semibold text-[#007DBC]' : 'font-normal text-[#121212]/80 hover:text-[#121212]'}`
  const inner = (
    <>
      <span>{item.label}</span>
      {active && mobile && <span className="w-1.5 h-1.5 rounded-full bg-[#0088CC]" aria-hidden="true" />}
      {active && !mobile && (
        <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-4 h-[2px] tq-accent-bg rounded-full shadow-[0_0_8px_rgba(0,196,255,0.8)]" aria-hidden="true" />
      )}
      {active && <span className="sr-only">{t('common.current_page')}</span>}
    </>
  )
  if (/^https?:/.test(item.url)) {
    return (
      <a href={item.url} className={cls} target={item.open_in_new_tab ? '_blank' : undefined} rel="noopener noreferrer" onClick={onClick}>
        {inner}
      </a>
    )
  }
  return (
    <NavLink to={item.url} end={item.url === '/'} className={cls} onClick={onClick} aria-current={active ? 'page' : undefined}>
      {inner}
    </NavLink>
  )
}

export function Navbar() {
  const t = useUiText()
  const { data: nav } = useNavigation()
  const { data: site } = useSiteSettings() // also warms the cache for the footer
  const items = nav?.header?.length ? nav.header : DEFAULT_NAV
  const cta = items.find((i) => i.url === '/contact')
  const links = items.filter((i) => i.url !== '/contact')
  const ctaLabel = !cta || cta.label === 'Contact' ? t('common.start_project') : cta.label

  const { pathname } = useLocation()
  const [scrolled, setScrolled] = useState(false)
  const [progress, setProgress] = useState(0)
  const [open, setOpen] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let raf = 0
    const update = () => {
      raf = 0
      const y = window.scrollY
      setScrolled(y > 20)
      const max = document.documentElement.scrollHeight - window.innerHeight
      setProgress(max > 0 ? Math.min(100, Math.max(0, (y / max) * 100)) : 0)
    }
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      if (raf) window.cancelAnimationFrame(raf)
    }
  }, [])

  useEffect(() => setOpen(false), [pathname])

  // Close when the viewport grows past the mobile breakpoint.
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)')
    const onChange = () => mq.matches && setOpen(false)
    mq.addEventListener?.('change', onChange)
    return () => mq.removeEventListener?.('change', onChange)
  }, [])

  useEffect(() => {
    if (!open) return
    const focusTimer = window.setTimeout(() => panelRef.current?.querySelector<HTMLElement>('a')?.focus(), 30)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        menuButton.current?.focus()
      }
      if (e.key === 'Tab' && panelRef.current) {
        const all = [menuButton.current!, ...Array.from(panelRef.current.querySelectorAll<HTMLElement>('a,button'))]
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
    const onPointer = (e: PointerEvent) => {
      const t = e.target as Node
      if (!panelRef.current?.contains(t) && !menuButton.current?.contains(t)) setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointer)
    return () => {
      window.clearTimeout(focusTimer)
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointer)
    }
  }, [open])

  const onCta = isActivePath(pathname, cta?.url ?? '/contact')

  return (
    <>
      {/* Mask behind the floating pill so scrolled content does not peek above it. */}
      <div
        aria-hidden="true"
        className={`fixed top-0 left-0 right-0 h-16 sm:h-20 pointer-events-none z-40 transition-opacity duration-300 ${
          scrolled ? 'opacity-100 bg-gradient-to-b from-[#F8FAFC] via-[#F8FAFC]/95 to-transparent' : 'opacity-0'
        }`}
      />
      <header className="fixed top-3 sm:top-5 left-0 right-0 z-50 flex justify-center px-3 sm:px-6 lg:px-8 pointer-events-none">
        <div
          className={`pointer-events-auto w-full max-w-[1180px] rounded-full transition-all duration-500 ease-out px-3.5 sm:px-6 md:px-7 py-2 sm:py-2.5 md:py-3 flex items-center justify-between gap-3 border relative overflow-hidden ${
            scrolled
              ? 'translate-y-[2px] bg-white border-black/[0.08] shadow-[0_12px_36px_rgba(15,23,42,0.08)]'
              : 'translate-y-0 bg-white/95 backdrop-blur-md border-black/[0.05] shadow-[0_4px_24px_rgba(0,0,0,0.05)]'
          }`}
        >
          <div className="absolute top-0 left-6 right-6 h-[2.5px] bg-black/[0.03] rounded-full overflow-hidden pointer-events-none" aria-hidden="true">
            <div
              className="h-full bg-gradient-to-r from-[#00D4FF] via-[#0088CC] to-[#00D4FF] rounded-full transition-[width] duration-200 ease-out shadow-[0_0_8px_rgba(0,196,255,0.9)]"
              style={{ width: `${progress}%` }}
            />
          </div>

          <Link to="/" className="flex items-center shrink-0 hover:opacity-90 transition-opacity" aria-label={t('nav.home_label', { site: site?.site_name || 'Tavqen Technology' })}>
            <SiteLogo />
          </Link>

          <nav aria-label={t('nav.primary')} className="hidden md:flex items-center gap-4 lg:gap-7 xl:gap-8 min-w-0">
            {links.map((item) => (
              <HeaderLink key={item.id} item={item} pathname={pathname} />
            ))}
          </nav>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <Link
              to={cta?.url ?? '/contact'}
              className={`hidden sm:inline-flex items-center justify-center px-5 lg:px-7 py-2 sm:py-2.5 md:py-3 rounded-full text-white text-xs sm:text-[12.5px] lg:text-[13.5px] font-medium whitespace-nowrap shadow-[0_8px_25px_rgba(0,196,255,0.25)] hover:shadow-[0_10px_30px_rgba(0,196,255,0.35)] hover:scale-[1.02] active:scale-95 transition-all ${
                onCta ? 'bg-gradient-to-r from-[#0088CC] to-[#00C4FF] ring-2 ring-[#00C4FF]' : 'tq-gradient-bg'
              }`}
            >
              {ctaLabel}
            </Link>
            <button
              ref={menuButton}
              type="button"
              onClick={() => setOpen((o) => !o)}
              className="md:hidden p-2 rounded-full text-gray-700 hover:text-black hover:bg-gray-100 transition-colors"
              aria-label={open ? t('nav.close_menu') : t('nav.open_menu')}
              aria-expanded={open}
              aria-controls="mobile-menu"
            >
              <Icon name={open ? 'close' : 'menu'} size={20} strokeWidth={2} />
            </button>
          </div>
        </div>

        {open && (
          <div
            id="mobile-menu"
            ref={panelRef}
            role="dialog"
            aria-label={t('nav.menu')}
            className="pointer-events-auto absolute top-16 left-3 right-3 sm:left-4 sm:right-4 max-h-[calc(100vh-5rem)] overflow-y-auto bg-white/95 backdrop-blur-2xl rounded-2xl border border-black/[0.08] shadow-2xl p-4 sm:p-5 md:hidden"
          >
            <div className="flex flex-col gap-2">
              {links.map((item) => (
                <HeaderLink key={item.id} item={item} pathname={pathname} mobile onClick={() => setOpen(false)} />
              ))}
              <div className="pt-3 border-t border-gray-100 mt-1">
                <Link
                  to={cta?.url ?? '/contact'}
                  onClick={() => setOpen(false)}
                  className="w-full flex items-center justify-center py-3 rounded-full tq-gradient-bg text-white text-sm font-semibold"
                >
                  {ctaLabel}
                </Link>
              </div>
            </div>
          </div>
        )}
      </header>
    </>
  )
}
