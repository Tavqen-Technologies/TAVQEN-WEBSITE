import * as THREE from 'three'
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js'

import { MARK_CENTER, MARK_PATHS } from '../../../lib/brand'

/**
 * The Tavqen TQ symbol, extruded from the exact logo geometry (src/lib/brand.ts):
 * a lacquered cyan T and arc, a silver ring, and a light-silver tail that sits
 * slightly forward so it passes over the ring, as in the logo.
 */
export const MARK_SCALE = 1 / 250 // ≈ 4 units wide

export type MarkPart = keyof typeof MARK_PATHS
export const MARK_PARTS: { part: MarkPart; depth: number; z: number; mat: 'cyan' | 'silver' | 'silverLight' }[] = [
  { part: 'ring', depth: 96, z: -10, mat: 'silver' },
  { part: 'arc', depth: 120, z: 0, mat: 'cyan' },
  { part: 't', depth: 120, z: 0, mat: 'cyan' },
  { part: 'tail', depth: 120, z: 22, mat: 'silverLight' },
]

/** SVG path → bevelled extrusion, flipped to y-up and centred on the mark. */
export function extrudeMarkPart(part: MarkPart, depth: number, curveSegments = 28): THREE.ExtrudeGeometry {
  const d = MARK_PATHS[part]
  const svg = new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${d}"/></svg>`)
  const toV = (p: THREE.Vector2) => new THREE.Vector2(p.x - MARK_CENTER.x, -(p.y - MARK_CENTER.y))
  const shapes = svg.paths.flatMap((p) => SVGLoader.createShapes(p)).map((sh) => {
    const { shape, holes } = sh.extractPoints(curveSegments)
    const s = new THREE.Shape(shape.map(toV))
    s.holes = holes.map((h) => new THREE.Path(h.map(toV)))
    return s
  })
  // bevelOffset = -bevelSize keeps the silhouette exact, so the gaps between parts stay open.
  const geo = new THREE.ExtrudeGeometry(shapes, { depth, bevelEnabled: true, bevelThickness: 9, bevelSize: 6, bevelOffset: -6, bevelSegments: 5, curveSegments })
  geo.translate(0, 0, -depth / 2)
  geo.scale(MARK_SCALE, MARK_SCALE, MARK_SCALE)
  geo.computeVertexNormals()
  return geo
}
