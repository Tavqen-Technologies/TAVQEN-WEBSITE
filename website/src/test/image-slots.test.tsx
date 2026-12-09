/** Image slots: resolution, built-in defaults and load-failure fallbacks. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'

import { MediaImage } from '../components/content/cards'
import { SlotBackground, SlotImage } from '../components/site/SlotImage'
import { IMAGE_SLOTS, fitStyle, slotValue } from '../lib/imageSlots'
import type { Media, SiteSettings } from '../lib/types'

const media = (id: number, url = `/media/${id}.webp`): Media => ({ id, url, alt_text: `Image ${id}`, caption: '', width: 100, height: 100 })

function withSite(site: Partial<SiteSettings>, ui: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  qc.setQueryData(['site-settings'], { site_name: 'Tavqen', social_links: [], ...site })
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>)
}

describe('image slot resolution', () => {
  it('reads brand slots from site settings and others from image_slots', () => {
    const site = { header_logo: media(1), image_slots: { 'home.hero.background': { image: media(2), mobile_image: media(3) } } } as unknown as SiteSettings
    expect(slotValue(site, 'brand.header_logo').image?.id).toBe(1)
    expect(slotValue(site, 'home.hero.background')).toEqual({ image: media(2), mobile_image: media(3), fit: 'cover', position: 'center' })
    expect(slotValue(site, 'contact.hero.illustration')).toEqual({ image: null, mobile_image: null, fit: 'contain', position: 'center' })
    expect(slotValue(undefined, 'brand.mark').image).toBeNull()
  })

  it('uses the administrator’s fit and position, else the design defaults', () => {
    const site = { image_slots: { 'projects.default.cover': { image: media(4), mobile_image: null, fit: 'contain', position: '30% 70%' }, 'brand.header_logo': { image: null, mobile_image: null, fit: 'cover', position: '' } } } as unknown as SiteSettings
    expect(slotValue(site, 'projects.default.cover')).toMatchObject({ fit: 'contain', position: '30% 70%' })
    expect(slotValue(site, 'brand.header_logo')).toMatchObject({ fit: 'cover', position: 'left' })
    expect(slotValue(undefined, 'projects.default.cover')).toMatchObject({ fit: 'cover', position: 'top' })
    expect(fitStyle('natural', 'top')).toEqual({ objectFit: 'scale-down', objectPosition: 'top' })
  })

  it('every slot has a name, location, built-in default and category', () => {
    for (const [key, def] of Object.entries(IMAGE_SLOTS)) {
      expect(def.label, key).toBeTruthy()
      expect(def.where, key).toBeTruthy()
      expect(def.builtIn, key).toBeTruthy()
      expect(def.category, key).toBeTruthy()
      expect(def.ratio, key).toBeGreaterThan(0)
    }
  })
})

describe('slot rendering', () => {
  it('shows the built-in art until a replacement is chosen', () => {
    withSite({}, <SlotImage slot="contact.hero.illustration"><span>animated flow</span></SlotImage>)
    expect(screen.getByText('animated flow')).toBeInTheDocument()
    expect(screen.queryByRole('img')).toBeNull()
  })

  it('uses the chosen picture with a phone source, and falls back to the built-in art if it fails', () => {
    const site = { image_slots: { 'contact.hero.illustration': { image: media(5), mobile_image: media(6) } } }
    const { container } = withSite(site, <SlotImage slot="contact.hero.illustration"><span>animated flow</span></SlotImage>)
    const img = screen.getByRole('img', { name: 'Image 5' })
    expect(container.querySelector('source')?.getAttribute('srcset')).toBe('/media/6.webp')
    expect(img.style.objectFit).toBe('contain')
    expect(screen.queryByText('animated flow')).toBeNull()
    fireEvent.error(img)
    expect(screen.getByText('animated flow')).toBeInTheDocument()
  })

  it('renders no background until one is chosen', () => {
    const { container } = withSite({}, <SlotBackground slot="home.hero.background" />)
    expect(container).toBeEmptyDOMElement()
  })
})

describe('broken images', () => {
  it('switches to the fallback image, then renders nothing rather than a broken icon', () => {
    const { container } = withSite({ fallback_image: media(9) }, <MediaImage media={media(1)} />)
    fireEvent.error(screen.getByRole('img'))
    const fallback = container.querySelector('img')!
    expect(fallback.getAttribute('src')).toBe('/media/9.webp')
    fireEvent.error(fallback)
    expect(container.querySelector('img')).toBeNull()
  })
})
