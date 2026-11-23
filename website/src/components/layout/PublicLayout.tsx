import { motion } from 'framer-motion'
import { Suspense, useEffect } from 'react'
import { Outlet, useLocation } from 'react-router-dom'

import { useReducedMotion } from '../../lib/hooks'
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
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior })
  }, [pathname, hash])
  return null
}

function PageFallback() {
  return (
    // Full viewport height so the footer never jumps into view while a route chunk loads (CLS).
    <div className="flex min-h-[100svh] items-center justify-center">
      <BrandLoader label="Loading page" />
    </div>
  )
}

export function PublicLayout() {
  const { pathname } = useLocation()
  const reduced = useReducedMotion()
  return (
    <>
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <ScrollManager />
      <Navbar />
      <motion.main
        id="main"
        key={pathname}
        tabIndex={-1}
        className="min-h-[100svh] outline-none"
        initial={reduced ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      >
        <Suspense fallback={<PageFallback />}>
          <Outlet />
        </Suspense>
      </motion.main>
      <Footer />
    </>
  )
}
