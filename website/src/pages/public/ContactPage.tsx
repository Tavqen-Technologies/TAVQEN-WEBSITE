import { AnimatePresence, motion } from 'framer-motion'
import { useId, useState } from 'react'

import { sec } from '../../components/content/blocks'
import { InquiryForm } from '../../components/forms/InquiryForm'
import { Seo } from '../../components/layout/Seo'
import { Reveal } from '../../components/motion/Reveal'
import { SplitHeading } from '../../components/motion/SplitHeading'
import { SceneFrame } from '../../components/three/SceneFrame'
import { Icon, socialIcon } from '../../components/ui/Icon'
import { useFaqs, useSiteSettings } from '../../lib/queries'
import type { FAQ } from '../../lib/types'
import { usePageContent } from './usePageContent'

function FaqItem({ faq, open, onToggle }: { faq: FAQ; open: boolean; onToggle: () => void }) {
  const id = useId()
  return (
    <li className="border-t border-line">
      <h3>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={`${id}-panel`}
          id={`${id}-btn`}
          onClick={onToggle}
          className="flex w-full items-center justify-between gap-6 py-6 text-left text-lg font-semibold tracking-tight transition-colors hover:text-accent"
        >
          {faq.question}
          <span className={`flex size-8 shrink-0 items-center justify-center rounded-full border border-line transition-transform duration-500 ${open ? 'rotate-45 border-accent bg-accent text-white' : ''}`}>
            <Icon name="plus" size={16} />
          </span>
        </button>
      </h3>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={`${id}-panel`}
            role="region"
            aria-labelledby={`${id}-btn`}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden"
          >
            <p className="max-w-2xl pb-6 leading-relaxed text-ink-2">{faq.answer}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  )
}

export default function ContactPage() {
  const { page, hero } = usePageContent('contact')
  const { data: site } = useSiteSettings()
  const faqs = useFaqs()
  const [openFaq, setOpenFaq] = useState<number | null>(0)
  const start = sec(page, 'start_project')
  const general = sec(page, 'general')
  const collab = sec(page, 'collaboration')
  const details = sec(page, 'details')
  const faqSec = sec(page, 'faq')

  return (
    <>
      <Seo title={hero.seo_title || hero.title} description={hero.seo_description || hero.hero_subtitle} />

      {/* Hero — compact, connection scene as a wide band */}
      <section className="relative overflow-hidden pt-32 md:pt-40" aria-labelledby="hero-heading">
        <div className="container-page grid gap-8 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7">
            <Reveal>
              <p className="eyebrow">{hero.hero_eyebrow}</p>
            </Reveal>
            <SplitHeading text={hero.hero_title} id="hero-heading" className="mt-7 text-display-xl" />
          </div>
          <Reveal delay={0.3} className="lg:col-span-5 lg:pb-3">
            <p className="text-lead text-ink-2">{hero.hero_subtitle}</p>
          </Reveal>
        </div>
        <div className="relative mt-2 h-[300px] sm:h-[360px] md:h-[420px]">
          <SceneFrame name="contact" className="h-full w-full" />
        </div>
      </section>

      {/* Inquiry */}
      <section className="container-page pb-20 md:pb-28" aria-labelledby="start-heading">
        <div className="grid gap-12 lg:grid-cols-12">
          <div className="space-y-10 lg:col-span-4">
            {start && (
              <Reveal>
                <p className="eyebrow">{start.eyebrow}</p>
                <h2 id="start-heading" className="mt-4 text-display-sm">
                  {start.title}
                </h2>
                <p className="mt-3 text-ink-2">{start.body}</p>
              </Reveal>
            )}
            {[general, collab].filter(Boolean).map((s) => (
              <Reveal key={s!.key} className="border-t border-line pt-6">
                <p className="eyebrow">{s!.eyebrow}</p>
                <h3 className="mt-3 text-lg font-semibold">{s!.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-2">{s!.body}</p>
              </Reveal>
            ))}
            <Reveal className="rounded-[var(--radius-xl)] bg-ink p-7 text-white">
              <p className="eyebrow !text-white/65">{details?.eyebrow ?? 'Contact details'}</p>
              <h3 className="mt-3 text-lg font-semibold !text-white">{details?.title ?? 'Reach us directly.'}</h3>
              <ul className="mt-5 space-y-3 text-sm">
                {site?.contact_email && (
                  <li>
                    <a href={`mailto:${site.contact_email}`} className="flex items-center gap-3 text-white/80 hover:text-white">
                      <Icon name="mail" size={18} className="text-accent" />
                      <span className="break-all">{site.contact_email}</span>
                    </a>
                  </li>
                )}
                {site?.phone && (
                  <li>
                    <a href={`tel:${site.phone.replace(/\s+/g, '')}`} className="flex items-center gap-3 text-white/80 hover:text-white">
                      <Icon name="phone" size={18} className="text-accent" />
                      {site.phone}
                    </a>
                  </li>
                )}
                {site?.address && (
                  <li className="flex gap-3 text-white/80">
                    <Icon name="pin" size={18} className="shrink-0 text-accent" />
                    <span className="whitespace-pre-line">{site.address}</span>
                  </li>
                )}
                {!site?.contact_email && !site?.phone && <li className="text-white/60">Use the form — it goes straight to our team.</li>}
              </ul>
              {!!site?.social_links?.length && (
                <ul className="mt-6 flex gap-2 border-t border-white/10 pt-5" aria-label="Social media">
                  {site.social_links.map((s) => (
                    <li key={s.url}>
                      <a href={s.url} target="_blank" rel="noopener noreferrer" aria-label={s.label || s.url} className="inline-flex size-10 items-center justify-center rounded-full border border-white/15 text-white/70 hover:border-white/40 hover:text-white">
                        <Icon name={socialIcon(s.label ?? '')} size={16} />
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </Reveal>
          </div>
          <div className="lg:col-span-8">
            <InquiryForm />
          </div>
        </div>
      </section>

      {/* FAQs */}
      {!!faqs.data?.length && (
        <section className="container-page pb-24 md:pb-32" aria-labelledby="faq-heading">
          <div className="grid gap-10 lg:grid-cols-12">
            <Reveal className="lg:col-span-4">
              <p className="eyebrow">{faqSec?.eyebrow ?? 'FAQ'}</p>
              <h2 id="faq-heading" className="mt-5 text-display-md">
                {faqSec?.title ?? 'Frequently asked questions.'}
              </h2>
            </Reveal>
            <ul className="border-b border-line lg:col-span-8">
              {faqs.data.map((f, i) => (
                <FaqItem key={f.id} faq={f} open={openFaq === i} onToggle={() => setOpenFaq(openFaq === i ? null : i)} />
              ))}
            </ul>
          </div>
        </section>
      )}
    </>
  )
}
