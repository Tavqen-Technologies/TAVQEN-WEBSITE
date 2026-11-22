import { FALLBACK_PAGES } from '../../lib/fallback'
import { usePage } from '../../lib/queries'

/** Page content from the CMS, falling back to built-in hero copy offline. */
export function usePageContent(key: string) {
  const q = usePage(key)
  const page = q.data ?? (q.isError ? FALLBACK_PAGES[key] : undefined)
  return { ...q, page, hero: page ?? FALLBACK_PAGES[key] }
}
