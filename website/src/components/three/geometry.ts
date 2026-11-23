import { useEffect, useMemo } from 'react'
import * as THREE from 'three'

/**
 * Custom geometry used by the scenes instead of primitive boxes/cylinders:
 * product-style bodies with large plan radii and fine edge bevels, panels with
 * proper 0..1 UVs for crisp interface textures, and lathe-profiled discs with
 * rounded rims.
 */

/** Rounded rectangle centred on the origin. */
export function roundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const x = -w / 2
  const y = -h / 2
  const rr = Math.min(r, w / 2, h / 2)
  const s = new THREE.Shape()
  s.moveTo(x + rr, y)
  s.lineTo(x + w - rr, y)
  s.quadraticCurveTo(x + w, y, x + w, y + rr)
  s.lineTo(x + w, y + h - rr)
  s.quadraticCurveTo(x + w, y + h, x + w - rr, y + h)
  s.lineTo(x + rr, y + h)
  s.quadraticCurveTo(x, y + h, x, y + h - rr)
  s.lineTo(x, y + rr)
  s.quadraticCurveTo(x, y, x + rr, y)
  return s
}

/** Same outline as a Path (for holes). */
export function roundedRectPath(w: number, h: number, r: number): THREE.Path {
  const p = new THREE.Path()
  p.setFromPoints(roundedRectShape(w, h, r).getPoints(12))
  return p
}

/**
 * A device/product body: w × h plan with corner radius `r`, `d` thick, with a
 * small bevel on every edge. Faces +Z, centred on the origin.
 */
export function bodyGeometry(w: number, h: number, d: number, r: number, bevel = Math.min(0.02, d * 0.3), segments = 10): THREE.ExtrudeGeometry {
  const b = Math.min(bevel, d / 2 - 0.001)
  const shape = roundedRectShape(w - b * 2, h - b * 2, Math.max(0.001, r - b))
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.0001, d - b * 2),
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 4,
    curveSegments: segments,
  })
  geo.translate(0, 0, -(d - b * 2) / 2)
  geo.computeVertexNormals()
  return geo
}

/** Remaps a geometry's UVs to 0..1 over its XY bounding box. */
export function normalizeUVs(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  geo.computeBoundingBox()
  const bb = geo.boundingBox!
  const pos = geo.attributes.position
  const uv = new Float32Array(pos.count * 2)
  const sx = bb.max.x - bb.min.x || 1
  const sy = bb.max.y - bb.min.y || 1
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = (pos.getX(i) - bb.min.x) / sx
    uv[i * 2 + 1] = (pos.getY(i) - bb.min.y) / sy
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  return geo
}

/** Flat rounded panel facing +Z with 0..1 UVs (screens, cards, bezels). */
export function panelGeometry(w: number, h: number, r: number, segments = 8): THREE.ShapeGeometry {
  return normalizeUVs(new THREE.ShapeGeometry(roundedRectShape(w, h, r), segments)) as THREE.ShapeGeometry
}

/** Rounded frame (rectangle with a rectangular opening), bevelled, facing +Z. */
export function frameGeometry(w: number, h: number, border: number, d: number, r = 0.04, bevel = 0.012): THREE.ExtrudeGeometry {
  const shape = roundedRectShape(w, h, r)
  shape.holes.push(roundedRectPath(w - border * 2, h - border * 2, Math.max(0.005, r * 0.5)))
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.0001, d - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.8,
    bevelSegments: 3,
    curveSegments: 8,
  })
  geo.translate(0, 0, -(d - bevel * 2) / 2)
  geo.computeVertexNormals()
  return geo
}

/**
 * Disc / plinth with a rounded rim, from a lathe profile. Sits on y = 0 and
 * reaches y = height. `topInset` slightly lowers the centre to read as a
 * machined face.
 */
export function discGeometry(radius: number, height: number, rim = Math.min(0.06, height / 2), segments = 128): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = []
  const steps = 8
  pts.push(new THREE.Vector2(0, 0))
  pts.push(new THREE.Vector2(radius - rim, 0))
  for (let i = 1; i <= steps; i++) {
    const a = -Math.PI / 2 + (i / steps) * (Math.PI / 2)
    pts.push(new THREE.Vector2(radius - rim + Math.cos(a) * rim, rim + Math.sin(a) * rim))
  }
  pts.push(new THREE.Vector2(radius, height - rim))
  for (let i = 1; i <= steps; i++) {
    const a = (i / steps) * (Math.PI / 2)
    pts.push(new THREE.Vector2(radius - rim + Math.cos(a) * rim, height - rim + Math.sin(a) * rim))
  }
  pts.push(new THREE.Vector2(0, height))
  return new THREE.LatheGeometry(pts, segments)
}

/** Tapered column (pedestal) with rounded top rim and a small foot flare. */
export function pedestalGeometry(radiusTop: number, radiusBottom: number, height: number, rim = 0.05, segments = 96): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = []
  const steps = 6
  pts.push(new THREE.Vector2(0, 0))
  pts.push(new THREE.Vector2(radiusBottom + 0.04, 0))
  pts.push(new THREE.Vector2(radiusBottom + 0.04, 0.03))
  pts.push(new THREE.Vector2(radiusBottom, 0.07))
  pts.push(new THREE.Vector2(radiusTop, height - rim))
  for (let i = 1; i <= steps; i++) {
    const a = (i / steps) * (Math.PI / 2)
    pts.push(new THREE.Vector2(radiusTop - rim + Math.cos(a) * rim, height - rim + Math.sin(a) * rim))
  }
  pts.push(new THREE.Vector2(0, height))
  return new THREE.LatheGeometry(pts, segments)
}

/** Memoised geometry that is disposed when the component unmounts. */
export function useGeometry<T extends THREE.BufferGeometry>(factory: () => T, deps: unknown[] = []): T {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const geo = useMemo(factory, deps)
  useEffect(() => () => geo.dispose(), [geo])
  return geo
}

/** Memoised list of geometries, disposed on unmount. */
export function useGeometries<T extends THREE.BufferGeometry>(factory: () => T[], deps: unknown[] = []): T[] {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const geos = useMemo(factory, deps)
  useEffect(() => () => geos.forEach((g) => g.dispose()), [geos])
  return geos
}
