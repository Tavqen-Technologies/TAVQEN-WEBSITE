import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'

import { LogoMark } from '../components/layout/Logo'
import { Icon } from '../components/ui/Icon'
import { useToast } from '../components/ui/Toast'
import { roleLabel, useAuth } from './auth'

interface NavEntry {
  to: string
  label: string
  icon: string
  need?: 'submissions' | 'settings' | 'users'
}

const NAV: { group: string; items: NavEntry[] }[] = [
  { group: 'Overview', items: [{ to: '/admin', label: 'Dashboard', icon: 'product' }] },
  {
    group: 'Content',
    items: [
      { to: '/admin/pages', label: 'Pages & sections', icon: 'web' },
      { to: '/admin/services', label: 'Services', icon: 'software' },
      { to: '/admin/products', label: 'Products', icon: 'product' },
      { to: '/admin/product-categories', label: 'Product categories', icon: 'design' },
      { to: '/admin/product-updates', label: 'Product updates', icon: 'info' },
      { to: '/admin/projects', label: 'Projects', icon: 'design' },
      { to: '/admin/project-categories', label: 'Project categories', icon: 'design' },
      { to: '/admin/case-studies', label: 'Case studies', icon: 'file' },
      { to: '/admin/team', label: 'Team', icon: 'globe' },
      { to: '/admin/careers', label: 'Job openings', icon: 'api' },
      { to: '/admin/faqs', label: 'FAQs', icon: 'info' },
      { to: '/admin/media', label: 'Media library', icon: 'upload' },
    ],
  },
  {
    group: 'Inbox',
    items: [
      { to: '/admin/inquiries', label: 'Inquiries', icon: 'mail', need: 'submissions' },
      { to: '/admin/applications', label: 'Applications', icon: 'file', need: 'submissions' },
    ],
  },
  {
    group: 'Site',
    items: [
      { to: '/admin/settings', label: 'Site settings', icon: 'cloud' },
      { to: '/admin/navigation', label: 'Navigation & footer', icon: 'menu' },
      { to: '/admin/seo', label: 'SEO', icon: 'search' },
      { to: '/admin/legal', label: 'Legal pages', icon: 'file' },
      { to: '/admin/users', label: 'Administrators', icon: 'linkedin', need: 'users' },
      { to: '/admin/audit-log', label: 'Audit log', icon: 'check', need: 'submissions' },
    ],
  },
]

export function AdminLayout() {
  const { user, logout } = useAuth()
  const [open, setOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const toast = useToast()
  useEffect(() => setOpen(false), [location.pathname])

  const visible = NAV.map((g) => ({ ...g, items: g.items.filter((i) => !i.need || user?.permissions[i.need]) })).filter((g) => g.items.length)

  const sidebar = (
    <nav aria-label="CMS" className="flex h-full flex-col">
      <div className="flex h-[4.5rem] items-center gap-3.5 border-b border-line px-6">
        <LogoMark size={30} />
        <div className="leading-tight">
          <p className="font-display text-sm font-bold text-ink">Tavqen CMS</p>
          <p className="text-[0.6875rem] tracking-[0.12em] text-ocean uppercase">Content studio</p>
        </div>
      </div>
      <div className="flex-1 space-y-7 overflow-y-auto px-4 py-6">
        {visible.map((g) => (
          <div key={g.group}>
            <p className="px-3 pb-2.5 text-[0.6875rem] font-semibold tracking-[0.12em] text-ink-3 uppercase">{g.group}</p>
            <ul className="space-y-1">
              {g.items.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.to === '/admin'}
                    className={({ isActive }) =>
                      `relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-[0.8125rem] font-medium transition-colors ${isActive ? 'bg-accent-soft font-semibold text-accent before:absolute before:top-2 before:bottom-2 before:left-0 before:w-[3px] before:rounded-full before:bg-highlight' : 'text-ink-2 hover:bg-raised hover:text-ink'}`
                    }
                  >
                    <Icon name={item.icon} size={16} />
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-line p-4">
        <a href="/" target="_blank" rel="noopener" className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-[0.8125rem] text-ink-2 hover:bg-raised hover:text-accent">
          <Icon name="external" size={16} /> View website
        </a>
      </div>
    </nav>
  )

  return (
    <div className="min-h-screen bg-mist font-sans text-ink">
      <a href="#admin-main" className="skip-link">
        Skip to content
      </a>
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[17rem] border-r border-line bg-paper lg:block">{sidebar}</aside>
      <AnimatePresence>
        {open && (
          <>
            <motion.div className="fixed inset-0 z-40 bg-scrim/30 backdrop-blur-[2px] lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
            <motion.aside
              className="fixed inset-y-0 left-0 z-50 w-72 border-r border-line bg-paper shadow-lift lg:hidden"
              initial={{ x: -300 }}
              animate={{ x: 0 }}
              exit={{ x: -300 }}
              transition={{ type: 'spring', stiffness: 400, damping: 40 }}
            >
              {sidebar}
            </motion.aside>
          </>
        )}
      </AnimatePresence>
      <div className="lg:pl-[17rem]">
        <header className="sticky top-0 z-30 flex h-[4.5rem] items-center justify-between gap-6 border-b border-line bg-paper/95 px-5 backdrop-blur md:px-10">
          <button className="rounded-lg p-2 hover:bg-raised lg:hidden" onClick={() => setOpen(true)} aria-label="Open navigation">
            <Icon name="menu" size={20} />
          </button>
          <div className="hidden text-sm text-ink-2 lg:block">
            Signed in as <span className="font-medium text-ink">{user?.email}</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden rounded-full bg-accent-soft px-2.5 py-1 text-xs font-semibold text-accent sm:inline">{user ? roleLabel[user.role] : ''}</span>
            <NavLink to="/admin/account" className="rounded-lg px-3.5 py-2 text-sm text-ink-2 hover:bg-raised hover:text-ink">
              Account
            </NavLink>
            <button
              className="rounded-lg px-3.5 py-2 text-sm text-ink-2 hover:bg-raised hover:text-ink"
              onClick={async () => {
                await logout()
                toast.success('Signed out')
                navigate('/admin/login')
              }}
            >
              Sign out
            </button>
          </div>
        </header>
        <main id="admin-main" className="mx-auto max-w-[1440px] px-5 py-10 md:px-10 md:py-12">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
