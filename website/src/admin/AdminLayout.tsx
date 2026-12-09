import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'

import { LogoMark } from '../components/layout/Logo'
import { LinkButton } from '../components/ui/Button'
import { Icon } from '../components/ui/Icon'
import { useToast } from '../components/ui/Toast'
import { needFor } from './access'
import { can, roleLabel, useAuth } from './auth'

interface NavEntry {
  to: string
  label: string
  icon: string
}

// Sidebar categories decide where a feature appears, not who may use it: each link is shown
// when the user holds the permission its screen needs (admin/access.ts), so a granted extra
// permission surfaces its link even inside another team's category. A category with no
// visible links is dropped (see `visible` below).
const NAV: { group: string; items: NavEntry[] }[] = [
  { group: 'Overview', items: [{ to: '/admin', label: 'Dashboard', icon: 'product' }] },
  {
    // Everything visitors read on the site, organised by task.
    group: 'Website pages',
    items: [
      { to: '/admin/pages', label: 'Pages', icon: 'web' },
      { to: '/admin/legal', label: 'Legal pages', icon: 'file' },
    ],
  },
  {
    group: 'Images',
    items: [
      { to: '/admin/media', label: 'Media library', icon: 'upload' },
      { to: '/admin/images', label: 'Website images', icon: 'design' },
    ],
  },
  {
    group: 'Website settings',
    items: [
      { to: '/admin/settings', label: 'Brand & contact details', icon: 'cloud' },
      { to: '/admin/navigation', label: 'Header & footer menus', icon: 'menu' },
      { to: '/admin/interface-text', label: 'Interface text', icon: 'file' },
    ],
  },
  {
    // Lists shown across several pages.
    group: 'Content lists',
    items: [
      { to: '/admin/services', label: 'Services', icon: 'software' },
      { to: '/admin/products', label: 'Products', icon: 'product' },
      { to: '/admin/product-categories', label: 'Product categories', icon: 'design' },
      { to: '/admin/product-updates', label: 'Product updates', icon: 'info' },
      { to: '/admin/projects', label: 'Projects (Our Work)', icon: 'design' },
      { to: '/admin/project-categories', label: 'Project categories', icon: 'design' },
      { to: '/admin/case-studies', label: 'Case studies', icon: 'file' },
      { to: '/admin/team', label: 'Team', icon: 'globe' },
      { to: '/admin/faqs', label: 'Questions (FAQs)', icon: 'info' },
      { to: '/admin/careers', label: 'Job openings', icon: 'api' },
    ],
  },
  {
    group: 'Inbox',
    items: [
      { to: '/admin/inquiries', label: 'Inquiries', icon: 'mail' },
      { to: '/admin/applications', label: 'Applications', icon: 'file' },
    ],
  },
  {
    // Lead management (CRM) and proposals.
    group: 'Sales',
    items: [
      { to: '/admin/crm', label: 'Sales overview', icon: 'product' },
      { to: '/admin/crm/leads', label: 'Leads', icon: 'users' },
      { to: '/admin/crm/follow-ups', label: 'Follow-ups', icon: 'check' },
      { to: '/admin/crm/proposals', label: 'Proposals', icon: 'file' },
      { to: '/admin/crm/templates', label: 'Proposal templates', icon: 'folder' },
      { to: '/admin/crm/settings', label: 'Proposal settings', icon: 'cloud' },
    ],
  },
  {
    // Client Portal management (staff).
    group: 'Client Portal',
    items: [
      { to: '/admin/clients', label: 'Client overview', icon: 'users' },
      { to: '/admin/clients/organizations', label: 'Organizations', icon: 'folder' },
      { to: '/admin/clients/invitations', label: 'Invitations', icon: 'mail' },
      { to: '/admin/clients/users', label: 'Client users', icon: 'users' },
      { to: '/admin/clients/projects', label: 'Client projects', icon: 'design' },
      { to: '/admin/clients/support', label: 'Support tickets', icon: 'info' },
      { to: '/admin/clients/documents', label: 'Client documents', icon: 'file' },
      { to: '/admin/clients/approvals', label: 'Approvals', icon: 'check' },
      { to: '/admin/clients/invoices', label: 'Invoices', icon: 'download' },
      { to: '/admin/clients/activity', label: 'Client activity', icon: 'search' },
    ],
  },
  {
    group: 'SEO',
    items: [
      { to: '/admin/seo', label: 'SEO overview', icon: 'search' },
      { to: '/admin/seo/pages', label: 'Page optimization', icon: 'web' },
      { to: '/admin/seo/bulk', label: 'Bulk import & export', icon: 'download' },
      { to: '/admin/seo/audit', label: 'Content audit', icon: 'check' },
      { to: '/admin/seo/tasks', label: 'SEO tasks', icon: 'calendar' },
      { to: '/admin/seo/redirects', label: 'Redirect manager', icon: 'arrowUpRight' },
      { to: '/admin/seo/sitemap', label: 'Sitemap & robots', icon: 'globe' },
      { to: '/admin/seo/structured-data', label: 'Structured data', icon: 'api' },
      { to: '/admin/seo/images', label: 'Image SEO', icon: 'upload' },
      { to: '/admin/seo/links', label: 'Internal linking', icon: 'external' },
      { to: '/admin/seo/performance', label: 'Search performance', icon: 'product' },
      { to: '/admin/seo/reports', label: 'SEO reports', icon: 'activity' },
      { to: '/admin/seo/settings', label: 'SEO settings', icon: 'cloud' },
    ],
  },
  {
    group: 'System',
    items: [
      { to: '/admin/users', label: 'Staff & permissions', icon: 'linkedin' },
      { to: '/admin/audit-log', label: 'Audit log', icon: 'check' },
      { to: '/admin/email-log', label: 'Email delivery', icon: 'activity' },
    ],
  },
]

/** Overview pages whose link should only be active on their exact path, not on sub-pages. */
const EXACT_MATCH = new Set(['/admin', '/admin/seo', '/admin/clients', '/admin/crm'])

/** The category containing `pathname` (longest matching link wins), if any. */
function groupFor(pathname: string): string | undefined {
  let best: { group: string; length: number } | undefined
  for (const g of NAV) {
    for (const { to } of g.items) {
      const matches = pathname === to || (to !== '/admin' && pathname.startsWith(`${to}/`))
      if (matches && (!best || to.length > best.length)) best = { group: g.group, length: to.length }
    }
  }
  return best?.group
}

export function AdminLayout() {
  const { user, logout } = useAuth()
  const [open, setOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const toast = useToast()
  useEffect(() => setOpen(false), [location.pathname])

  const visible = NAV.map((g) => ({ ...g, items: g.items.filter((i) => can(user, needFor(i.to))) })).filter((g) => g.items.length)

  // Expanded categories. The category holding the current page opens on load and on every
  // navigation (state is adjusted during render, not in an effect); others keep the user's choice.
  const activeGroup = groupFor(location.pathname)
  const [expanded, setExpanded] = useState<Record<string, boolean>>(() => (activeGroup ? { [activeGroup]: true } : {}))
  const [seenPath, setSeenPath] = useState(location.pathname)
  if (seenPath !== location.pathname) {
    setSeenPath(location.pathname)
    if (activeGroup && !expanded[activeGroup]) setExpanded((s) => ({ ...s, [activeGroup]: true }))
  }
  const toggle = (group: string) => setExpanded((s) => ({ ...s, [group]: !s[group] }))
  const reduceMotion = useReducedMotion()

  // Rendered twice (desktop aside and mobile drawer); the prefix keeps element ids unique.
  const renderSidebar = (idPrefix: string) => (
    <nav aria-label="CMS" className="flex h-full flex-col">
      <div className="flex h-[4.5rem] shrink-0 items-center gap-3.5 border-b border-line px-6">
        <LogoMark size={30} />
        <div className="leading-tight">
          <p className="font-display text-sm font-bold text-ink">Tavqen CMS</p>
          <p className="text-[0.6875rem] tracking-[0.12em] text-ocean uppercase">Content studio</p>
        </div>
      </div>
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain px-4 py-6">
        {visible.map((g) => {
          const isOpen = !!expanded[g.group]
          const listId = `${idPrefix}-nav-${g.group.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
          return (
            <div key={g.group}>
              <button
                type="button"
                onClick={() => toggle(g.group)}
                aria-expanded={isOpen}
                aria-controls={listId}
                className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-[0.6875rem] font-semibold tracking-[0.12em] text-ink-3 uppercase transition-colors hover:bg-raised hover:text-ink"
              >
                <span>{g.group}</span>
                <svg viewBox="0 0 24 24" width={14} height={14} aria-hidden="true" className={`shrink-0 transition-transform duration-200 motion-reduce:transition-none ${isOpen ? 'rotate-90' : ''}`}>
                  <path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.ul
                    id={listId}
                    key="items"
                    className="space-y-1 overflow-hidden"
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: reduceMotion ? 0 : 0.2, ease: 'easeOut' }}
                  >
                    {/* Spacer instead of padding so the height animation stays smooth. */}
                    <li aria-hidden="true" className="h-0.5" />
                    {g.items.map((item) => (
                      <li key={item.to}>
                        <NavLink
                          to={item.to}
                          end={EXACT_MATCH.has(item.to)}
                          className={({ isActive }) =>
                            `relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-[0.8125rem] font-medium transition-colors ${isActive ? 'bg-accent-soft font-semibold text-accent before:absolute before:top-2 before:bottom-2 before:left-0 before:w-[3px] before:rounded-full before:bg-highlight' : 'text-ink-2 hover:bg-raised hover:text-ink'}`
                          }
                        >
                          <Icon name={item.icon} size={16} />
                          {item.label}
                        </NavLink>
                      </li>
                    ))}
                    <li aria-hidden="true" className="h-2" />
                  </motion.ul>
                )}
              </AnimatePresence>
            </div>
          )
        })}
      </div>
      <div className="shrink-0 border-t border-line p-4">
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
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[17rem] border-r border-line bg-paper lg:block">{renderSidebar('desktop')}</aside>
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
              {renderSidebar('mobile')}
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
          {can(user, needFor(location.pathname)) ? (
            <Outlet />
          ) : (
            <div className="py-20 text-center">
              <h1 className="font-display text-xl font-semibold">You don’t have access to this area.</h1>
              <p className="mt-2 text-sm text-ink-2">Ask an administrator if you need it.</p>
              <LinkButton to="/admin" variant="secondary" size="sm" className="mt-6">
                Back to dashboard
              </LinkButton>
            </div>
          )}
        </main>
      </div>
    </div>
  )
}
