import { Link } from 'react-router-dom'

import { LogoMark } from '../../components/layout/Logo'
import { Seo } from '../../components/layout/Seo'
import { LinkButton } from '../../components/ui/Button'

export default function NotFoundPage() {
  return (
    <>
      <Seo title="Page not found" noindex />
      <section className="relative flex min-h-[78vh] items-center overflow-hidden pt-24 pb-16">
        <div className="grid-lines pointer-events-none absolute inset-0 opacity-80 [mask-image:radial-gradient(ellipse_at_center,#000_10%,transparent_70%)]" aria-hidden="true" />
        <div className="hero-glow pointer-events-none absolute inset-0 [background-position:center]" aria-hidden="true" />
        <div className="container-page relative grid items-center gap-10 md:grid-cols-12">
          <div className="flex justify-center md:col-span-5 md:order-2" aria-hidden="true">
            <div className="relative">
              <LogoMark size={220} className="opacity-[0.16]" />
              <span className="absolute inset-0 flex items-center justify-center font-display text-[5rem] leading-none font-extrabold tracking-[-0.05em] text-accent select-none">404</span>
            </div>
          </div>
          <div className="text-center md:col-span-7 md:text-left">
            <p className="eyebrow md:justify-start">Error 404</p>
            <h1 className="mt-4 text-display-md">This page doesn’t exist.</h1>
            <p className="mx-auto mt-3.5 max-w-md text-ink-2 md:mx-0">The link may be outdated, or the content may have been moved or unpublished. Try one of these instead:</p>
            <div className="mt-7 flex flex-wrap justify-center gap-3 md:justify-start">
              <LinkButton to="/" icon="arrowRight">
                Back to home
              </LinkButton>
              <LinkButton to="/contact" variant="secondary">
                Contact us
              </LinkButton>
            </div>
            <nav aria-label="Main pages" className="mt-8 border-t border-line pt-6">
              <ul className="flex flex-wrap justify-center gap-x-6 gap-y-3 text-sm md:justify-start">
                {[
                  ['What we build', '/what-we-build'],
                  ['Products', '/products'],
                  ['Projects', '/projects'],
                  ['About', '/about'],
                  ['Careers', '/careers'],
                ].map(([label, to]) => (
                  <li key={to}>
                    <Link to={to} className="font-medium text-ink-2 underline decoration-line-strong underline-offset-4 transition-colors hover:text-accent hover:decoration-accent">
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
        </div>
      </section>
    </>
  )
}
