import { Suspense, useEffect, useLayoutEffect, useRef } from 'react'
import { Outlet, useLocation } from 'react-router-dom'

import { initSmoothWheelScroll, scrollToTopInstant, startSiteMotion } from '../../lib/motion'
import { useUiText } from '../../lib/uiText'
import { BrandLoader } from '../ui/States'
import { Footer } from './Footer'
import { Navbar } from './Navbar'

function ScrollManager() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    if (hash) {
      const el = document.getElementById(hash.slice(1))
      if (el) {
        el.scrollIntoView({ behavior: 'smooth' })
        return
      }
    }
    // Reference behaviour: every route opens at the top, also mid wheel-glide.
    scrollToTopInstant()
  }, [pathname, hash])
  return null
}

function PageFallback() {
  const t = useUiText()
  return (
    // Full viewport height so the footer never jumps into view while a route chunk loads (CLS).
    <div className="flex min-h-[100svh] items-center justify-center">
      <BrandLoader label={t('common.loading_page')} />
    </div>
  )
}

export function PublicLayout() {
  const t = useUiText()
  const { pathname } = useLocation()
  const siteRef = useRef<HTMLDivElement>(null)

  // Desktop inertial wheel scrolling, as in the reference (off for touch / reduced motion).
  useEffect(() => initSmoothWheelScroll(), [])

  // GSAP entrance animations, restarted per route like the reference's App effect.
  useLayoutEffect(() => startSiteMotion(siteRef.current), [pathname])

  return (
    // .tq-site scopes the redesign's typography and palette to the public site (index.css).
    <div ref={siteRef} className="tq-site flex min-h-screen flex-col">
      <a href="#main" className="skip-link">
        {t('common.skip_to_content')}
      </a>
      <ScrollManager />
      <Navbar />
      <main id="main" key={pathname} tabIndex={-1} className="min-h-[100svh] outline-none">
        <Suspense fallback={<PageFallback />}>
          <Outlet />
        </Suspense>
      </main>
      <Footer />
    </div>
  )
}
