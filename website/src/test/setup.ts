import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

// jsdom gaps
if (!window.matchMedia) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }),
  })
}
class IO {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return []
  }
}
;(globalThis as unknown as { IntersectionObserver: typeof IO }).IntersectionObserver ??= IO
;(globalThis as unknown as { ResizeObserver: typeof IO }).ResizeObserver ??= IO
window.scrollTo = (() => {}) as typeof window.scrollTo
// No WebGL in jsdom → scenes render their static fallbacks.
;(window as unknown as { __TAVQEN_NO_WEBGL__: boolean }).__TAVQEN_NO_WEBGL__ = true
