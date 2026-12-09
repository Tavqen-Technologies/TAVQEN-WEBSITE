import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

// Routes are lazy-loaded; under parallel workers the first chunk import can exceed the
// 1 s default of findBy*/waitFor. A longer ceiling only matters when a test is slow.
configure({ asyncUtilTimeout: 5000 })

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
