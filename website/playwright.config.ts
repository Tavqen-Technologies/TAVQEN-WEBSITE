import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://localhost:5174',
    trace: 'retain-on-failure',
    // No forced software GPU here: SwiftShader made headless Chromium stall for minutes on
    // ordinary pages (e.g. the client proposal page sat on "Loading proposal" for 125-158 s
    // in crm.spec while the API answered in <100 ms). Specs that need WebGL opt in with
    // `test.use({ launchOptions: SWIFTSHADER })` from e2e/helpers.ts.
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } }, testIgnore: /responsive.spec.ts/ },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, testMatch: /responsive\.spec\.ts/ },
  ],
  webServer: [
    {
      command: 'node e2e/start-backend.mjs',
      url: 'http://127.0.0.1:8001/api/v1/health/',
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: 'npx vite --port 5174 --strictPort',
      url: 'http://localhost:5174',
      env: { VITE_BACKEND_URL: 'http://127.0.0.1:8001' },
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
})
