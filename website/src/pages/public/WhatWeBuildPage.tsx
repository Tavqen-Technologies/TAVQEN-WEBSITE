import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

import { sec } from '../../components/content/blocks'
import { CustomSections } from '../../components/content/CustomSections'
import { Seo } from '../../components/layout/Seo'
import { ServicesSticky } from '../../components/sections/ServicesSticky'
import { FounderReasons, ServicesShowcase } from '../../components/sections/services'
import { CtaBanner } from '../../components/site/primitives'
import { useServices } from '../../lib/queries'
import { usePageContent } from './usePageContent'

/**
 * Services (/what-we-build — existing URL kept; the design's /services redirects here).
 * Showcase hero -> all services -> why founders choose Tavqen -> CTA banner.
 * Each service links to its detail page /what-we-build/<slug>. Old deep links
 * (/what-we-build#<slug>) still scroll to the matching service card.
 */
export default function WhatWeBuildPage() {
  const { page, hero } = usePageContent('what-we-build')
  const services = useServices()
  const list = services.data ?? []
  const { hash } = useLocation()

  useEffect(() => {
    if (!hash || !list.length) return
    const el = document.getElementById(decodeURIComponent(hash.slice(1)))
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [hash, list.length])

  const cta = sec(page, 'cta')
  return (
    <>
      <Seo title={hero.seo_title || hero.title} description={hero.seo_description || hero.hero_subtitle} />
      <ServicesShowcase hero={hero} services={list} />
      <ServicesSticky services={list} section={sec(page, 'overview')} fullPage />
      <FounderReasons section={sec(page, 'reasons')} />
      <CustomSections page={page} />
      <CtaBanner
        eyebrow={cta?.eyebrow}
        title={cta?.title}
        highlight={cta?.highlight}
        body={cta?.body}
        cta={cta?.cta_label ? { label: cta.cta_label, to: cta.cta_url || '/contact' } : undefined}
        secondary={cta?.secondary_label ? { label: cta.secondary_label, to: cta.secondary_url || '/projects' } : undefined}
        note={cta?.note}
      />
    </>
  )
}
