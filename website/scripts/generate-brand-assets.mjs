/**
 * Generates every static logo asset from the single source of truth in
 * src/lib/brand.ts (run after changing the mark):
 *
 *   node scripts/generate-brand-assets.mjs
 *
 * Writes SVGs to public/ and public/brand/, and renders the PNG icons with the
 * Playwright Chromium already used by the end-to-end tests.
 * Requires Node 22.6+ (native TypeScript type stripping for brand.ts).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { chromium } from '@playwright/test'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const { BRAND, MARK_PATHS, MARK_VIEWBOX, markFills } = await import(pathToFileURL(join(root, 'src/lib/brand.ts')).href)

const pub = join(root, 'public')
const out = join(pub, 'brand')
mkdirSync(out, { recursive: true })

const paths = (tone) => {
  const f = markFills(tone)
  return Object.keys(MARK_PATHS)
    .map((k) => `<path fill="${f[k]}" d="${MARK_PATHS[k]}"/>`)
    .join('')
}
const svg = (viewBox, body, title = 'Tavqen Technology') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" role="img" aria-label="${title}"><title>${title}</title>${body}</svg>\n`

// Mark placed inside a square tile (app icon / favicon). The mark box is
// 1010 × 861 starting at y = 70; it is scaled to `fill` of the tile width.
function tile(size, { radius, fill = 0.68, bg = '#F4F8FA', tone = 'color-light' }) {
  const s = (size * fill) / 1010
  const tx = (size - 1010 * s) / 2
  const ty = (size - 861 * s) / 2 - 70 * s
  return (
    // Light tile like the supplied reference: near-white with a hairline edge.
    `<rect x="0.5" y="0.5" width="${size - 1}" height="${size - 1}" rx="${radius}" fill="${bg}" stroke="#DCE6ED" stroke-width="${Math.max(1, size / 128)}"/>` +
    `<g transform="translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${s.toFixed(5)})">${paths(tone)}</g>`
  )
}

// Horizontal lockup: mark + "Tavqen" + "TECHNOLOGY". Text uses the brand font
// stack; the website renders the same lockup in HTML with self-hosted Manrope.
function lockup(tone, textColor, subColor) {
  const markH = 120
  const s = markH / 861
  const g = `<g transform="translate(0 ${(-70 * s).toFixed(2)}) scale(${s.toFixed(5)})">${paths(tone)}</g>`
  const font = "Manrope, 'Segoe UI', Inter, Arial, sans-serif"
  const text =
    `<text x="166" y="72" font-family="${font}" font-size="74" font-weight="700" letter-spacing="-1.5" fill="${textColor}">Tavqen</text>` +
    `<text x="169" y="114" font-family="${font}" font-size="25" font-weight="600" letter-spacing="7.5" fill="${subColor}">TECHNOLOGY</text>`
  return svg('0 0 560 120', g + text)
}

const files = {
  'brand/tavqen-mark.svg': svg(MARK_VIEWBOX, paths('color')),
  'brand/tavqen-mark-on-light.svg': svg(MARK_VIEWBOX, paths('color-light')),
  'brand/tavqen-mark-mono-ice.svg': svg(MARK_VIEWBOX, paths('mono-light')),
  'brand/tavqen-mark-mono-navy.svg': svg(MARK_VIEWBOX, paths('mono-dark')),
  'brand/tavqen-app-icon.svg': svg('0 0 1024 1024', tile(1024, { radius: 224 })),
  'brand/tavqen-logo-horizontal-on-dark.svg': lockup('color', BRAND.ice, '#7FB4DE'),
  'brand/tavqen-logo-horizontal-on-light.svg': lockup('color-light', BRAND.ink, BRAND.ocean),
  // Favicon: slightly larger mark so it holds up at 16–32 px.
  'favicon.svg': svg('0 0 64 64', tile(64, { radius: 14, fill: 0.74 })),
}
for (const [name, content] of Object.entries(files)) {
  writeFileSync(join(pub, name), content)
  console.log('wrote', name)
}

// PNG renders (iOS home screen, PWA-size icons, and a social preview card).
const pngs = [
  { name: 'apple-touch-icon.png', size: 180, body: svg('0 0 180 180', tile(180, { radius: 0, fill: 0.66 })) },
  { name: 'brand/tavqen-icon-192.png', size: 192, body: svg('0 0 192 192', tile(192, { radius: 42 })) },
  { name: 'brand/tavqen-icon-512.png', size: 512, body: svg('0 0 512 512', tile(512, { radius: 112 })) },
]
const browser = await chromium.launch()
const page = await browser.newPage()
for (const { name, size, body } of pngs) {
  await page.setViewportSize({ width: size, height: size })
  await page.setContent(`<html><body style="margin:0;background:transparent">${body.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`)
  await page.screenshot({ path: join(pub, name), omitBackground: true })
  console.log('wrote', name)
}
// Open Graph fallback image (1200 × 630), used when a page has no image.
// Manrope is embedded so the wordmark renders in the brand typeface.
const manrope = readFileSync(join(root, 'node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2')).toString('base64')
await page.setViewportSize({ width: 1200, height: 630 })
await page.setContent(`<html><head><style>@font-face{font-family:Manrope;src:url(data:font/woff2;base64,${manrope}) format('woff2');font-weight:200 800}</style></head>
<body style="margin:0;width:1200px;height:630px;background:linear-gradient(160deg,#FFFFFF 0%,#F4F8FA 60%,#EAF4F8 100%);display:flex;align-items:center;justify-content:center;border-bottom:6px solid #00CFE8;box-sizing:border-box">
  ${lockup('color-light', BRAND.ink, BRAND.ocean).replace('<svg ', '<svg width="760" ')}
</body></html>`)
await page.evaluate(() => document.fonts.ready)
await page.screenshot({ path: join(out, 'tavqen-og.png') })
console.log('wrote brand/tavqen-og.png')
await browser.close()
