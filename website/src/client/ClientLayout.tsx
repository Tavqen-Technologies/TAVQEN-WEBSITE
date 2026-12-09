import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'

import { LogoMark } from '../components/layout/Logo'
import { Icon } from '../components/ui/Icon'
import { useToast } from '../components/ui/Toast'
import { useClientAuth } from './auth'
import type { Capability } from './types'

interface NavEntry {
  to: string
  label: string
  icon: string
  need?: Capability
}

const NAV: NavEntry[] = [
  { to: '/client/dashboard', label: 'Dashboard', icon: 'product' },
  { to: '/client/projects', label: 'Projects', icon: 'folder' },
  { to: '/client/approvals', label: 'Approvals', icon: 'check' },
  { to: '/client/documents', label: 'Documents', icon: 'file', need: 'view_documents' },
  { to: '/client/support', label: 'Support', icon: 'chat' },
  { to: '/client/invoices', label: 'Invoices', icon: 'invoice', need: 'view_invoices' },
  { to: '/client/activity', label: 'Activity', icon: 'activity' },
  { to: '/client/organization', label: 'Organization', icon: 'users' },
]

export function ClientLayout() {
  const { session, can, logout, switchOrganization } = useClientAuth()
  const [open, setOpen] = useState(false)
  const [menu, setMenu] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const toast = useToast()
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setOpen(false)
    setMenu(false)
  }, [location.pathname])

  useEffect(() => {
    if (!menu) return
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenu(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [menu])

  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  if (!session) return null
  const items = NAV.filter((n) => !n.need || can(n.need))
  const name = session.user.first_name || session.user.email
  const initials = (session.user.first_name?.[0] ?? session.user.email[0]).toUpperCase() + (session.user.last_name?.[0] ?? '').toUpperCase()

  const signOut = async () => {
    await logout()
    toast.success('Signed out')
    navigate('/client/login', { replace: true })
  }

  const sidebar = (
    <nav aria-label="Client portal" className="flex h-full flex-col">
      <div className="flex h-[4.25rem] items-center gap-3 border-b border-line px-5">
        <LogoMark size={30} />
        <div className="leading-tight">
          <p className="font-display text-sm font-bold text-ink">Tavqen</p>
          <p className="text-[0.625rem] tracking-[0.14em] text-ocean uppercase">Client Portal</p>
        </div>
      </div>
      <div className="border-b border-line px-5 py-4">
        <p className="text-[0.6875rem] font-semibold tracking-[0.12em] text-ink-3 uppercase">Organization</p>
        {session.organizations.length > 1 ? (
          <select
            aria-label="Switch organization"
            value={session.organization.id}
            onChange={async (e) => {
              await switchOrganization(Number(e.target.value))
              navigate('/client/dashboard')
            }}
            className="mt-1.5 w-full rounded-lg border border-line bg-paper px-2.5 py-2 text-sm font-medium text-ink focus:border-accent focus:outline-none"
          >
            {session.organizations.map((o) => (
              <option key={o.id} value={o.id}>{o.name}</option>
            ))}
          </select>
        ) : (
          <p className="mt-1 truncate text-sm font-semibold text-ink">{session.organization.organization_name}</p>
        )}
        <p className="mt-1 text-xs text-ink-2">{session.membership.role_label}</p>
      </div>
      <ul className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {items.map((item) => (
          <li key={item.to}>
            <NavLink
              to={item.to}
              className={({ isActive }) =>
                `relative flex min-h-11 items-center gap-3 rounded-lg px-3 text-[0.875rem] font-medium transition-colors ${
                  isActive ? 'bg-accent-soft font-semibold text-accent before:absolute before:top-2 before:bottom-2 before:left-0 before:w-[3px] before:rounded-full before:bg-highlight' : 'text-ink-2 hover:bg-raised hover:text-ink'
                }`
              }
            >
              <Icon name={item.icon} size={17} />
              {item.label}
            </NavLink>
          </li>
        ))}
      </ul>
      <div className="border-t border-line p-4 text-xs text-ink-3">
        Need help? <Link to="/client/support?new=1" className="font-medium text-accent hover:underline">Contact Tavqen</Link>
      </div>
    </nav>
  )

  return (
    <div className="min-h-screen bg-mist text-ink">
      <a href="#client-main" className="skip-link">Skip to content</a>
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 border-r border-line bg-paper lg:block">{sidebar}</aside>
      {open && (
        <>
          <div className="fixed inset-0 z-40 bg-scrim/30 lg:hidden" onClick={() => setOpen(false)} aria-hidden="true" />
          <aside className="fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] border-r border-line bg-paper shadow-lift lg:hidden" role="dialog" aria-modal="true" aria-label="Client portal menu">
            {sidebar}
          </aside>
        </>
      )}
      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-[4.25rem] items-center justify-between gap-4 border-b border-line bg-paper/95 px-4 backdrop-blur sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button type="button" className="inline-flex size-10 items-center justify-center rounded-lg border border-line lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu" aria-expanded={open}>
              <Icon name="menu" size={19} />
            </button>
            <p className="truncate text-sm text-ink-2 lg:hidden">{session.organization.organization_name}</p>
          </div>
          <div className="flex items-center gap-2">
            <NavLink to="/client/notifications" className="relative inline-flex size-10 items-center justify-center rounded-lg text-ink-2 hover:bg-raised hover:text-ink" aria-label={`Notifications${session.unread_notifications ? `, ${session.unread_notifications} unread` : ''}`}>
              <Icon name="bell" size={19} />
              {session.unread_notifications > 0 && (
                <span className="absolute top-1.5 right-1.5 min-w-4 rounded-full bg-accent px-1 text-center text-[0.625rem] leading-4 font-bold text-on-accent">
                  {session.unread_notifications > 9 ? '9+' : session.unread_notifications}
                </span>
              )}
            </NavLink>
            <div className="relative" ref={menuRef}>
              <button type="button" onClick={() => setMenu((m) => !m)} aria-expanded={menu} aria-haspopup="menu" className="flex items-center gap-2.5 rounded-lg py-1.5 pr-2 pl-1.5 hover:bg-raised">
                <span className="flex size-8 items-center justify-center rounded-full bg-accent-soft text-xs font-bold text-accent">{initials}</span>
                <span className="hidden text-sm font-medium text-ink sm:block">{name}</span>
              </button>
              {menu && (
                <div role="menu" className="absolute right-0 mt-2 w-60 rounded-xl border border-line bg-paper p-1.5 shadow-lift">
                  <p className="truncate px-3 py-2 text-xs text-ink-3">{session.user.email}</p>
                  <Link role="menuitem" to="/client/account" className="block rounded-lg px-3 py-2 text-sm hover:bg-raised">My account</Link>
                  <Link role="menuitem" to="/client/organization/members" className="block rounded-lg px-3 py-2 text-sm hover:bg-raised">Organization members</Link>
                  <button role="menuitem" type="button" onClick={signOut} className="block w-full rounded-lg px-3 py-2 text-left text-sm text-danger hover:bg-danger-soft">Sign out</button>
                </div>
              )}
            </div>
          </div>
        </header>
        <main id="client-main" tabIndex={-1} className="mx-auto max-w-[1200px] px-4 py-8 outline-none sm:px-8 sm:py-10">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
