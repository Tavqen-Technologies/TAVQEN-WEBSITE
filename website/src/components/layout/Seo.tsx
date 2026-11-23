import { useLocation } from 'react-router-dom'

import { useSiteSettings } from '../../lib/queries'

/**
 * Per-route document metadata (React 19 hoists these tags into <head>).
 * The server also injects equivalent tags into index.html for crawlers
 * that do not execute JavaScript (see backend/config/seo_views.py).
 */
export function Seo({
  title,
  description,
  image,
  noindex,
  type = 'website',
  jsonLd,
}: {
  title?: string
  description?: string
  image?: string | null
  noindex?: boolean
  type?: 'website' | 'article'
  jsonLd?: Record<string, unknown>
}) {
  const { data: site } = useSiteSettings()
  const { pathname } = useLocation()
  const siteName = site?.site_name ?? 'Tavqen Technology'
  const fullTitle = title ? (title.includes(siteName) ? title : `${title} | ${siteName}`) : site?.default_seo_title || siteName
  const desc = description || site?.default_seo_description || site?.description || ''
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  const canonical = `${origin}${pathname === '/' ? '/' : pathname.replace(/\/$/, '')}`
  // Falls back to the branded social card shipped in public/brand/.
  const img = image || site?.default_og_image?.url || '/brand/tavqen-og.png'
  const imgAbs = img ? (img.startsWith('http') ? img : `${origin}${img}`) : undefined

  return (
    <>
      <title>{fullTitle}</title>
      {desc && <meta name="description" content={desc} />}
      <link rel="canonical" href={canonical} />
      <meta property="og:title" content={fullTitle} />
      {desc && <meta property="og:description" content={desc} />}
      <meta property="og:type" content={type} />
      <meta property="og:url" content={canonical} />
      <meta property="og:site_name" content={siteName} />
      {imgAbs && <meta property="og:image" content={imgAbs} />}
      {noindex && <meta name="robots" content="noindex, nofollow" />}
      {jsonLd && <script type="application/ld+json">{JSON.stringify(jsonLd)}</script>}
    </>
  )
}
