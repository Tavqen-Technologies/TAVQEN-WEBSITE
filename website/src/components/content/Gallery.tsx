import { useState } from 'react'

import type { GalleryItem } from '../../lib/types'
import { Modal } from '../ui/Modal'
import { MediaImage } from './cards'

/** Image gallery with an accessible lightbox. */
export function Gallery({ items, title }: { items: GalleryItem[]; title: string }) {
  const [open, setOpen] = useState<number | null>(null)
  if (!items.length) return null
  const current = open !== null ? items[open] : null
  return (
    <>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item, i) => (
          <li key={item.media.id} className={i === 0 && items.length > 2 ? 'sm:col-span-2 lg:row-span-2' : ''}>
            <button
              type="button"
              onClick={() => setOpen(i)}
              className="group block h-full w-full overflow-hidden rounded-[var(--radius-lg)] border border-line bg-mist"
              aria-label={`Open image ${i + 1}${item.caption ? `: ${item.caption}` : ''}`}
            >
              <MediaImage media={item.media} className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]" />
            </button>
            {item.caption && <p className="mt-2 text-xs text-ink-2">{item.caption}</p>}
          </li>
        ))}
      </ul>
      <Modal open={open !== null} onClose={() => setOpen(null)} title={current?.caption || `${title} — image ${(open ?? 0) + 1} of ${items.length}`} size="xl">
        {current && (
          <div>
            <MediaImage media={current.media} eager className="mx-auto max-h-[70vh] w-auto rounded-[var(--radius-md)]" />
            {items.length > 1 && (
              <div className="mt-4 flex justify-between">
                <button className="rounded-[var(--radius-md)] border border-line px-4 py-2 text-sm font-medium text-ink-2 hover:border-line-strong hover:bg-raised hover:text-ink" onClick={() => setOpen(((open ?? 0) - 1 + items.length) % items.length)}>
                  Previous
                </button>
                <button className="rounded-[var(--radius-md)] border border-line px-4 py-2 text-sm font-medium text-ink-2 hover:border-line-strong hover:bg-raised hover:text-ink" onClick={() => setOpen(((open ?? 0) + 1) % items.length)}>
                  Next
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>
    </>
  )
}
