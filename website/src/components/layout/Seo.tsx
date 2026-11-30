import { useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

import { api } from '../../lib/api'
import { useSiteSettings } from '../../lib/queries'

interface ResolvedMeta {
  title: string
  description: string
  canonical: string
  robots: string
  noindex: boolean
  site_name: string
  og: { title: string; description: string; type: string; url: string; image: string; image_alt: string; site_name: string }
  twitter: { card: string; title: string; description: string; image: string; site: string }
  json_ld: Record<string, unknown>[]
}

const SERVER_TAGS = 'head [data-seo="server"]'

function hasServerTags() {
  return typeof document !== 'undefined' && !!document.querySelector(SERVER_TAGS)
}

/**
 * Per-route document metadata.
 *
 * The server already puts the correct tags into the HTML for crawlers
 * (backend/config/seo_views.py, marked data-seo="server"). For in-app
 * navigation this component fetches the *same* resolved metadata from
 * /api/v1/seo/resolve/ - so titles, canonicals, robots and JSON-LD always
 * match what the CMS published - and then removes the server copies, so the
 * page never carries duplicate tags.
 *
 * Props are only a fallback while that request is in flight, and are used
 * directly for private screens (noindex: CMS, sign-in, not found).
 */
export function Seo({
  title,
  description,
  image,
  noindex,
  type = 'website',
}: {
  title?: string
  description?: string
  image?: string | null
  noindex?: boolean
  type?: 'website' | 'article'
}) {
  const { data: site } = useSiteSettings()
  const { pathname, search } = useLocation()
  const preview = /(?:^|[?&])preview=(?:1|true)\b/.test(search)
  const resolved = useQuery({
    queryKey: ['seo-resolve', pathname, preview],
    queryFn: () => api.get<ResolvedMeta>('/seo/resolve/', { path: pathname, preview: preview ? 1 : undefined }),
    enabled: !noindex,
    staleTime: 5 * 60_000,
    retry: false,
  })
  const meta = noindex ? undefined : resolved.data

  useEffect(() => {
    // React now owns the metadata; drop the server-rendered copies.
    if (meta || noindex) document.querySelectorAll(SERVER_TAGS).forEach((el) => el.remove())
  }, [meta, noindex])

  if (meta) {
    return (
      <>
        <title>{meta.title}</title>
        {meta.description && <meta name="description" content={meta.description} />}
        <link rel="canonical" href={meta.canonical} />
        <meta name="robots" content={meta.robots} />
        <meta property="og:title" content={meta.og.title} />
        {meta.og.description && <meta property="og:description" content={meta.og.description} />}
        <meta property="og:type" content={meta.og.type} />
        <meta property="og:url" content={meta.og.url} />
        <meta property="og:site_name" content={meta.og.site_name} />
        {meta.og.image && <meta property="og:image" content={meta.og.image} />}
        {meta.og.image_alt && <meta property="og:image:alt" content={meta.og.image_alt} />}
        <meta name="twitter:card" content={meta.twitter.card} />
        <meta name="twitter:title" content={meta.twitter.title} />
        {meta.twitter.description && <meta name="twitter:description" content={meta.twitter.description} />}
        {meta.twitter.image && <meta name="twitter:image" content={meta.twitter.image} />}
        {meta.twitter.site && <meta name="twitter:site" content={meta.twitter.site} />}
        {meta.json_ld.map((block, i) => (
          // JSON.stringify output is escaped so it cannot close the script element.
          <script key={i} type="application/ld+json">{JSON.stringify(block).replace(/</g, '\\u003c')}</script>
        ))}
      </>
    )
  }

  // While the first page's server tags are still in place, don't add a second set.
  if (!noindex && hasServerTags()) return null

  const siteName = site?.site_name ?? 'Tavqen Technology'
  const fullTitle = title ? (title.includes(siteName) ? title : `${title} | ${siteName}`) : site?.default_seo_title || siteName
  const desc = description || site?.default_seo_description || site?.description || ''
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  const canonical = `${origin}${pathname === '/' ? '/' : pathname.replace(/\/$/, '')}`
  const img = image || site?.default_og_image?.url || '/brand/tavqen-og.png'
  const imgAbs = img.startsWith('http') ? img : `${origin}${img}`
  return (
    <>
      <title>{fullTitle}</title>
      {desc && <meta name="description" content={desc} />}
      {!noindex && <link rel="canonical" href={canonical} />}
      <meta name="robots" content={noindex ? 'noindex, nofollow' : 'index, follow'} />
      <meta property="og:title" content={fullTitle} />
      {desc && <meta property="og:description" content={desc} />}
      <meta property="og:type" content={type} />
      <meta property="og:url" content={canonical} />
      <meta property="og:site_name" content={siteName} />
      <meta property="og:image" content={imgAbs} />
    </>
  )
}
