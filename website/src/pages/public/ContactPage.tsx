import { useEffect, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'

import { PageHero, sec } from '../../components/content/blocks'
import { InquiryForm } from '../../components/forms/InquiryForm'
import { Seo } from '../../components/layout/Seo'
import { Reveal } from '../../components/motion/Reveal'
import { AccordionItem } from '../../components/ui/Disclosure'
import { Icon } from '../../components/ui/Icon'
import { SocialLinks, usableSocialLinks } from '../../components/ui/SocialIcon'
import { contactHref, readContactParams, type ContactTopic } from '../../lib/contact'
import { useReducedMotion } from '../../lib/hooks'
import { useFaqs, useSiteSettings } from '../../lib/queries'
import { usePageContent } from './usePageContent'

/** What a visitor can expect after pressing "Send" — only facts the site already states. */
const NEXT_STEPS = [
  'Your message goes straight to the Tavqen team. Every message is read by a person.',
  'You get a reference number on screen as soon as it is sent.',
  'We reply using the contact method you choose in the form.',
]

export default function ContactPage() {
  const { page, hero } = usePageContent('contact')
  const { data: site } = useSiteSettings()
  const faqs = useFaqs()
  const [params] = useSearchParams()
  const { hash } = useLocation()
  const reduced = useReducedMotion()
  const [openFaq, setOpenFaq] = useState<number | null>(0)
  const deep = readContactParams(params)
  const start = sec(page, 'start_project')
  const general = sec(page, 'general')
  const collab = sec(page, 'collaboration')
  const details = sec(page, 'details')
  const faqSec = sec(page, 'faq')
  const channels: { topic: ContactTopic; s: NonNullable<typeof start> }[] = (
    [
      ['project', start],
      ['general', general],
      ['collaboration', collab],
    ] as const
  )
    .filter(([, s]) => !!s)
    .map(([topic, s]) => ({ topic, s: s! }))
  const topic = deep.topic ?? 'project'

  // Deep links (/contact?topic=general#message) arrive before this lazy page has
  // rendered, so the layout's hash scroll can miss the form. Scroll once it exists.
  useEffect(() => {
    if (hash !== '#message') return
    const id = requestAnimationFrame(() => document.getElementById('message')?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' }))
    return () => cancelAnimationFrame(id)
  }, [hash, params, reduced])

  return (
    <>
      <Seo title={hero.seo_title || hero.title} description={hero.seo_description || hero.hero_subtitle} />

      <PageHero
        eyebrow={hero.hero_eyebrow}
        title={hero.hero_title}
        subtitle={hero.hero_subtitle}
        scene="contact"
        sceneClassName="h-[220px] sm:h-[300px] lg:h-[400px]"
        aside={
          channels.length > 0 && (
            <nav aria-label="Choose a topic">
              <p className="mb-3 text-sm font-medium text-ink">What would you like to talk about?</p>
              <ul className="grid gap-px overflow-hidden rounded-[var(--radius-lg)] border border-line bg-line sm:grid-cols-3">
                {channels.map(({ topic: t, s }) => (
                  <li key={t} className="bg-paper">
                    <Link
                      to={contactHref({ topic: t })}
                      replace
                      aria-current={deep.topic === t ? 'true' : undefined}
                      className={`group flex h-full flex-col p-5 transition-colors hover:bg-raised/70 ${deep.topic === t ? 'bg-accent-soft/60' : ''}`}
                    >
                      <span className="flex items-center justify-between gap-3 text-[0.6875rem] font-semibold tracking-[0.14em] text-ocean-light uppercase">
                        {s.eyebrow}
                        <Icon name="arrowRight" size={14} className="shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5 group-hover:text-accent" />
                      </span>
                      <span className="mt-2 text-sm leading-snug font-semibold text-ink">{s.title}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              {site?.contact_email && (
                <p className="mt-4 text-sm text-ink-2">
                  Prefer email?{' '}
                  <a href={`mailto:${site.contact_email}`} className="font-medium break-all text-accent hover:underline">
                    {site.contact_email}
                  </a>
                </p>
              )}
            </nav>
          )
        }
      />

      {/* Inquiry form + what happens next + direct details */}
      <section id="message" className="container-page section scroll-mt-24" aria-labelledby="start-heading">
        <div className="grid gap-10 lg:grid-cols-12 lg:gap-14">
          <div className="space-y-9 lg:col-span-4">
            <Reveal>
              <p className="eyebrow mb-4">{start?.eyebrow ?? 'Start a project'}</p>
              <h2 id="start-heading" className="text-display-sm">
                {start?.title ?? 'Tell us what you want to build.'}
              </h2>
              {start?.body && <p className="mt-4 text-[0.9375rem] leading-relaxed text-ink-2">{start.body}</p>}
              {[general, collab].filter(Boolean).map((s) => (
                <p key={s!.key} className="mt-3 text-sm leading-relaxed text-ink-2">
                  {s!.body}
                </p>
              ))}
            </Reveal>

            <Reveal className="border-t border-line pt-7">
              <h3 className="text-base font-semibold">What happens next</h3>
              <ol className="mt-4 space-y-3.5">
                {NEXT_STEPS.map((step, i) => (
                  <li key={step} className="flex gap-3.5 text-sm leading-relaxed text-ink-2">
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent-soft font-display text-xs font-bold text-accent">{i + 1}</span>
                    {step}
                  </li>
                ))}
              </ol>
              {site?.accepting_projects && (
                <p className="mt-5 inline-flex items-center gap-2 rounded-full border border-line bg-paper px-3.5 py-1.5 text-xs font-medium text-ink-2">
                  <span className="size-1.5 rounded-full bg-success" aria-hidden="true" />
                  Currently accepting new projects
                </p>
              )}
            </Reveal>

            <Reveal className="border-t border-line pt-7">
              <h3 className="text-base font-semibold">{details?.title ?? 'Reach us directly.'}</h3>
              <ul className="mt-4 space-y-3.5 text-sm">
                {site?.contact_email && (
                  <li>
                    <a href={`mailto:${site.contact_email}`} className="flex items-center gap-3.5 text-ink-2 hover:text-accent">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-accent-soft text-accent">
                        <Icon name="mail" size={16} />
                      </span>
                      <span className="break-all">{site.contact_email}</span>
                    </a>
                  </li>
                )}
                {site?.phone && (
                  <li>
                    <a href={`tel:${site.phone.replace(/\s+/g, '')}`} className="flex items-center gap-3.5 text-ink-2 hover:text-accent">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-accent-soft text-accent">
                        <Icon name="phone" size={16} />
                      </span>
                      {site.phone}
                    </a>
                  </li>
                )}
                {site?.address && (
                  <li className="flex gap-3.5 text-ink-2">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-accent-soft text-accent">
                      <Icon name="pin" size={16} />
                    </span>
                    <span className="whitespace-pre-line">{site.address}</span>
                  </li>
                )}
                {!site?.contact_email && !site?.phone && <li className="text-ink-2">Use the form — it goes straight to our team.</li>}
                <li className="pt-1 text-ink-2">
                  Looking for a job?{' '}
                  <Link to="/careers" className="font-medium text-accent hover:underline">
                    Apply on the Careers page
                  </Link>
                </li>
              </ul>
              {usableSocialLinks(site?.social_links).length > 0 && (
                <div className="mt-6">
                  <p className="mb-3 text-xs font-medium text-ink-3">Follow Tavqen</p>
                  <SocialLinks links={site?.social_links} owner={site?.site_name || 'Tavqen Technology'} />
                </div>
              )}
            </Reveal>
          </div>
          <div className="lg:col-span-8">
            <InquiryForm
              key={`${topic}|${deep.type ?? ''}|${deep.about ?? ''}`}
              defaultType={topic}
              defaultProjectType={deep.type}
              defaultMessage={deep.about ? `Regarding ${deep.about}: ` : ''}
            />
          </div>
        </div>
      </section>

      {/* FAQs */}
      {!!faqs.data?.length && (
        <section className="container-page section pt-0" aria-labelledby="faq-heading">
          <div className="grid gap-8 lg:grid-cols-12 lg:gap-14">
            <Reveal className="lg:col-span-4">
              <p className="eyebrow mb-4">{faqSec?.eyebrow ?? 'FAQ'}</p>
              <h2 id="faq-heading" className="text-display-sm">
                {faqSec?.title ?? 'Frequently asked questions.'}
              </h2>
            </Reveal>
            <div className="border-b border-line lg:col-span-8">
              {faqs.data.map((f, i) => (
                <AccordionItem key={f.id} title={f.question} open={openFaq === i} onToggle={() => setOpenFaq(openFaq === i ? null : i)}>
                  <p className="max-w-2xl leading-relaxed text-ink-2">{f.answer}</p>
                </AccordionItem>
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  )
}
