/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const BACKEND = process.env.VITE_BACKEND_URL ?? 'http://127.0.0.1:8000'
const proxied = ['/api', '/media', '/sitemap.xml', '/robots.txt', '/django-admin', '/static']

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: Object.fromEntries(proxied.map((p) => [p, { target: BACKEND, changeOrigin: false }])),
  },
  preview: {
    port: 4173,
    proxy: Object.fromEntries(proxied.map((p) => [p, { target: BACKEND, changeOrigin: false }])),
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    // three.js (~1 MB raw) only ever loads with a scene chunk, after first paint.
    chunkSizeWarningLimit: 1100,
    // No manualChunks: grouping vendor libraries made the entry preload
    // three.js and form libraries on every page. Dynamic imports split better.
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    css: false,
  },
})
