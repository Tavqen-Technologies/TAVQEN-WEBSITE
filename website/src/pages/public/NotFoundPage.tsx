import { Seo } from '../../components/layout/Seo'
import { LinkButton } from '../../components/ui/Button'

export default function NotFoundPage() {
  return (
    <>
      <Seo title="Page not found" noindex />
      <section className="relative flex min-h-[80vh] items-center overflow-hidden pt-24">
        <div className="grid-lines pointer-events-none absolute inset-0 opacity-60 [mask-image:radial-gradient(ellipse_at_center,#000_10%,transparent_70%)]" aria-hidden="true" />
        <div className="container-page relative text-center">
          <p className="font-display text-[clamp(6rem,4rem+10vw,12rem)] leading-none font-bold tracking-[-0.06em] text-lavender select-none" aria-hidden="true">
            404
          </p>
          <h1 className="mt-2 text-display-md">This page doesn’t exist.</h1>
          <p className="mx-auto mt-4 max-w-md text-ink-2">The link may be outdated, or the content may have been moved or unpublished.</p>
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            <LinkButton to="/" icon="arrowRight">
              Back to home
            </LinkButton>
            <LinkButton to="/contact" variant="secondary">
              Contact us
            </LinkButton>
          </div>
        </div>
      </section>
    </>
  )
}
