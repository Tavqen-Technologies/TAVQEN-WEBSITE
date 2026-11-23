import type { PublicationStatus } from '../../lib/types'

/** Shown to CMS users previewing unpublished content (?preview=1). */
export function PreviewBanner({ status }: { status?: PublicationStatus }) {
  if (!status || status === 'published') return null
  return (
    <div role="status" className="fixed inset-x-0 bottom-0 z-40 bg-warning px-4 py-2.5 text-center text-sm font-semibold text-canvas">
      Preview — this {status} content is not visible to the public.
    </div>
  )
}
