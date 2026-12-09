/**
 * Rendering for image slots (lib/imageSlots.ts).
 *
 * A replacement picture is drawn inside the same frame the built-in art used, so
 * the layout, radius, animation wrappers and hover effects around it are kept.
 * With no replacement, or if the picture fails to load, the built-in art (the
 * children) is shown unchanged, including its animations.
 */
import { useState, type ReactNode } from 'react'

import { fitStyle, useImageSlot, type SlotKey, type SlotValue } from '../../lib/imageSlots'
import { MediaImage } from '../content/cards'

export function SlotPicture({ value, className = '', children, eager }: { value: SlotValue; className?: string; children?: ReactNode; eager?: boolean }) {
  const [failed, setFailed] = useState<string | null>(null)
  const img = value.image ?? value.mobile_image
  if (!img || failed === img.url) return <>{children}</>
  const mobile = value.image && value.mobile_image ? value.mobile_image : null
  return (
    <picture className="contents">
      {mobile && <source media="(max-width: 639px)" srcSet={mobile.url} />}
      <MediaImage media={img} eager={eager} className={className} style={value.fit ? fitStyle(value.fit, value.position) : undefined} onFail={() => setFailed(img.url)} />
    </picture>
  )
}

/** The slot's chosen picture, or `children` (the built-in default). */
export function SlotImage({ slot, className, children, eager }: { slot: SlotKey; className?: string; children?: ReactNode; eager?: boolean }) {
  const value = useImageSlot(slot)
  return (
    <SlotPicture value={value} className={className} eager={eager}>
      {children}
    </SlotPicture>
  )
}

/** True when an administrator chose a picture for the slot. */
export function useHasSlotImage(slot: SlotKey) {
  const v = useImageSlot(slot)
  return !!(v.image || v.mobile_image)
}

/**
 * Optional hero background picture. Renders nothing until one is chosen. "top"
 * confines it to the top of a page and fades it out; "section" fills its section.
 * A light veil keeps the existing text readable.
 */
export function SlotBackground({ slot, variant = 'section' }: { slot: SlotKey; variant?: 'section' | 'top' }) {
  const value = useImageSlot(slot)
  if (!value.image && !value.mobile_image) return null
  const frame = variant === 'top' ? 'absolute inset-x-0 top-0 h-[560px] sm:h-[680px] [mask-image:linear-gradient(to_bottom,black_55%,transparent)]' : 'absolute inset-0'
  return (
    <div aria-hidden="true" className={`${frame} pointer-events-none overflow-hidden`}>
      <SlotPicture value={value} eager className="w-full h-full object-cover" />
      <div className="absolute inset-0 bg-[#F8FAFC]/70" />
    </div>
  )
}
