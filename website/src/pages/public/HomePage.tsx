import { sec } from '../../components/content/blocks'
import { CustomSections } from '../../components/content/CustomSections'
import { Seo } from '../../components/layout/Seo'
import { FaqExplorer, HomeHero, HowProcess, ProductRows, WhyPrinciples, WorkTimeline } from '../../components/sections/home'
import { ServicesSticky } from '../../components/sections/ServicesSticky'
import { useFaqs } from '../../lib/queries'
import { usePageContent } from './usePageContent'

/**
 * Home (redesign P1). Section order follows the design:
 * hero + showcase -> services -> products -> work -> why -> how -> FAQ.
 * Content: CMS page "home" (hero fields + sections), featured products/projects,
 * published services and FAQs. The design's testimonials section is not rendered:
 * no genuine, consented testimonials exist (Phase 2 BD-02). Older home sections
 * that the design does not use stay in the CMS untouched.
 */
export default function HomePage() {
  const { page, hero } = usePageContent('home')
  const faqs = useFaqs()
  const services = page?.services ?? []

  return (
    <>
      <Seo title={hero.seo_title || undefined} description={hero.seo_description || hero.hero_subtitle} />
      <HomeHero hero={hero} showcase={sec(page, 'hero_showcase')?.media} />
      <ServicesSticky services={services} section={sec(page, 'what_we_build')} limit={2} />
      <ProductRows products={page?.featured_products ?? []} section={sec(page, 'featured_products')} limit={2} />
      <WorkTimeline projects={page?.featured_projects ?? []} section={sec(page, 'featured_projects')} />
      <WhyPrinciples section={sec(page, 'why')} />
      <HowProcess section={sec(page, 'approach')} />
      <FaqExplorer faqs={faqs.data ?? []} section={sec(page, 'faq')} />
      <CustomSections page={page} />
    </>
  )
}
