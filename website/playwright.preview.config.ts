import { defineConfig } from '@playwright/test'

import base from './playwright.config'

/**
 * Same end-to-end suite against the production build (`vite build` + `vite preview`)
 * instead of the dev server: no on-the-fly transforms, closer to how the site is served.
 *   npx playwright test -c playwright.preview.config.ts
 */
export default defineConfig({
  ...base,
  webServer: [
    (base.webServer as NonNullable<typeof base.webServer> & unknown[])[0],
    {
      command: 'npx vite build --logLevel warn && npx vite preview --port 5174 --strictPort',
      url: 'http://localhost:5174',
      env: { VITE_BACKEND_URL: 'http://127.0.0.1:8001' },
      reuseExistingServer: false,
      timeout: 240_000,
    },
  ],
})
