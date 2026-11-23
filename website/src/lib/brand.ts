/**
 * Tavqen Technology — brand constants shared by the UI, the static SVG assets
 * and the 3D scenes. Keep this file free of React/three imports.
 *
 * The TQ mark is traced from the supplied logo (brand/reference/) and rebuilt
 * on a clean construction so it stays crisp at every size:
 *  - one ring, centre (540, 510), outer radius 410, inner radius 276;
 *  - the ring is split into a cyan arc (left/bottom) and a silver arc (right);
 *  - the T has the original slanted left terminal and swept right terminal,
 *    and its stem ends in the curved blade of the reference;
 *  - the Q tail runs at 45°; every cut on the ring is on a 45° line and the
 *    tail is separated from both arcs by the same 16-unit gap, so it reads as
 *    passing over the ring (the "intertwined" T and Q).
 * Coordinates are in a 1010 × 861 box (x 0–1010, y 70–931).
 */

export const BRAND = {
  /** Charcoal: primary text colour of the light theme. */
  ink: '#17212B',
  /** Kept only for the legacy on-dark artwork (social card, app icon tile). */
  navy: '#081B33',
  ocean: '#1261A0',
  cyan: '#00CFE8',
  ice: '#EAF4F8',
  /** Q ring silver — the cool grey of the reference. */
  silver: '#AFC3D4',
  /** Silver tuned to hold on white: ring (deeper) and tail (lighter), as in the reference. */
  silverRing: '#93A8BB',
  silverTail: '#B3C3D1',
} as const

export const MARK_PATHS = {
  /** T: crossbar + stem (cyan). */
  t: 'M0 211L103.6 84Q115 70 133 70H795C740 150 680 211 605 211H467V728C390 700 327 640 327 556V211Z',
  /** Q ring, left and bottom (cyan) — tapers into the vertical terminal. */
  arc: 'M231.5 240A410 410 0 0 0 736.1 870.1L635.1 769.1A276 276 0 0 1 280 417.4V252Q280 240 268 240Z',
  /** Q ring, right (silver). */
  ring: 'M768.5 169.5A410 410 0 0 1 863.7 761.7L767.8 665.8A276 276 0 0 0 671 267Z',
  /** Q tail (ice) — passes over the ring. */
  tail: 'M500 611L595 516L1010 931H840Q820 931 806 917Z',
} as const

/** Tight box around the mark, with a small optical margin. */
export const MARK_VIEWBOX = '-10 60 1030 881'
/** Square box centred on the mark (icons, favicons, 3D). */
export const MARK_VIEWBOX_SQUARE = '-5 -9.5 1020 1020'
/** Visual centre of the mark in path units. */
export const MARK_CENTER = { x: 505, y: 500.5 } as const

export type MarkTone = 'color' | 'color-light' | 'mono-light' | 'mono-dark'

/**
 * Fills per part for each logo variant:
 *  - color-light: for white/ice surfaces — the primary variant of the light theme.
 *                 Cyan T and arc, silver ring and tail, exactly as the reference;
 *                 the silvers are a touch deeper so they hold on white.
 *  - color:       original palette for dark artwork (social card / app tile)
 *  - mono-light:  single white for coloured artwork
 *  - mono-dark:   single ocean blue for light surfaces (watermarks, print)
 */
export function markFills(tone: MarkTone): Record<keyof typeof MARK_PATHS, string> {
  switch (tone) {
    case 'color-light':
      return { t: BRAND.cyan, arc: BRAND.cyan, ring: BRAND.silverRing, tail: BRAND.silverTail }
    case 'mono-light':
      return { t: '#FFFFFF', arc: '#FFFFFF', ring: '#FFFFFF', tail: '#FFFFFF' }
    case 'mono-dark':
      return { t: BRAND.ocean, arc: BRAND.ocean, ring: BRAND.ocean, tail: BRAND.ocean }
    default:
      return { t: BRAND.cyan, arc: BRAND.cyan, ring: BRAND.silver, tail: BRAND.ice }
  }
}

/** Standalone SVG markup for the mark (used to generate the static assets). */
export function markSvg(tone: MarkTone = 'color-light', viewBox: string = MARK_VIEWBOX): string {
  const f = markFills(tone)
  const parts = (Object.keys(MARK_PATHS) as (keyof typeof MARK_PATHS)[])
    .map((k) => `<path fill="${f[k]}" d="${MARK_PATHS[k]}"/>`)
    .join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${parts}</svg>`
}
