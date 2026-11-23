import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import * as THREE from 'three'

import { ease, useMaterials, type Quality } from '../common'
import { bodyGeometry, discGeometry, panelGeometry, useGeometry } from '../geometry'
import { drawChartCard, drawCodeCard, drawDashboard, drawKpiCard, drawPhoneUI, drawTabletUI, drawTerminal, useCanvasTexture, useCardMaterial, useScreenMaterial } from '../textures'

/**
 * Product-render device models built from custom geometry: real proportions,
 * large plan radii with fine edge bevels, cover glass with bezels, keyboards,
 * hinges, buttons and stands. Screens show procedural, text-free interface art.
 */

const FLAT = -Math.PI / 2

/* ------------------------------------------------------------------ */
/* Laptop                                                              */
/* ------------------------------------------------------------------ */

const LAP = { w: 3.1, d: 2.1, t: 0.1, r: 0.13, lidH: 2.02, lidT: 0.055 }
const KEY_PITCH = 0.182
/** Row layouts in key units (each row sums to 15u). */
const KEY_ROWS: number[][] = [
  Array(15).fill(1),
  [...Array(13).fill(1), 2],
  [1.5, ...Array(12).fill(1), 1.5],
  [1.75, ...Array(11).fill(1), 2.25],
  [2.25, ...Array(10).fill(1), 2.75],
  [1, 1, 1, 1.25, 6, 1.25, 1, 1.5, 1],
]

function Keyboard({ y, z = 0 }: { y: number; z?: number }) {
  const m = useMaterials()
  const ref = useRef<THREE.InstancedMesh>(null)
  const geo = useGeometry(() => bodyGeometry(1, 1, 0.026, 0.18, 0.008, 4).rotateX(FLAT), [])
  const count = KEY_ROWS.reduce((n, r) => n + r.length, 0)
  useLayoutEffect(() => {
    if (!ref.current) return
    const o = new THREE.Object3D()
    const total = 15 * KEY_PITCH
    let i = 0
    KEY_ROWS.forEach((row, ri) => {
      let x = -total / 2
      const kz = z - 0.86 + ri * KEY_PITCH + (ri === 0 ? 0.03 : 0)
      const depth = ri === 0 ? KEY_PITCH * 0.6 - 0.024 : KEY_PITCH - 0.026
      row.forEach((u) => {
        const w = u * KEY_PITCH - 0.026
        o.position.set(x + (u * KEY_PITCH) / 2, y, kz)
        o.scale.set(w, 1, depth)
        o.updateMatrix()
        ref.current!.setMatrixAt(i++, o.matrix)
        x += u * KEY_PITCH
      })
    })
    ref.current.instanceMatrix.needsUpdate = true
    ref.current.computeBoundingSphere()
  }, [y, z])
  return <instancedMesh ref={ref} args={[geo, m.keycap, count]} castShadow receiveShadow />
}

export function Laptop({ openRef, quality }: { openRef?: React.RefObject<number>; quality: Quality }) {
  const m = useMaterials()
  const lid = useRef<THREE.Group>(null)
  const base = useGeometry(() => bodyGeometry(LAP.w, LAP.d, LAP.t, LAP.r, 0.028, quality === 'high' ? 12 : 8), [quality])
  const well = useGeometry(() => panelGeometry(2.86, 1.16, 0.05), [])
  const pad = useGeometry(() => panelGeometry(1.28, 0.74, 0.06), [])
  const lidGeo = useGeometry(() => bodyGeometry(LAP.w, LAP.lidH, LAP.lidT, LAP.r, 0.02, quality === 'high' ? 12 : 8), [quality])
  const bezel = useGeometry(() => panelGeometry(LAP.w - 0.05, LAP.lidH - 0.05, LAP.r - 0.025), [])
  const screenGeo = useGeometry(() => panelGeometry(2.88, 1.8, 0.02), [])
  const tex = useCanvasTexture(drawDashboard, 1280, 800)
  const screen = useScreenMaterial(tex)

  useFrame(() => {
    if (lid.current && openRef) lid.current.rotation.x = -openRef.current
  })

  return (
    <group>
      {/* Base */}
      <mesh geometry={base} rotation-x={FLAT} position-y={LAP.t / 2} material={m.aluminum} castShadow receiveShadow />
      <mesh geometry={well} rotation-x={FLAT} position={[0, LAP.t + 0.0012, -0.38]} material={m.steel} receiveShadow />
      <Keyboard y={LAP.t + 0.014} />
      <mesh geometry={pad} rotation-x={FLAT} position={[0, LAP.t + 0.0015, 0.6]} material={m.chrome} receiveShadow />
      {/* Hinge */}
      <mesh position={[0, LAP.t + 0.012, -LAP.d / 2 + 0.05]} rotation-z={Math.PI / 2} material={m.gunmetal} castShadow>
        <cylinderGeometry args={[0.042, 0.042, LAP.w - 0.5, 32]} />
      </mesh>
      {/* Lid */}
      <group ref={lid} position={[0, LAP.t + 0.012, -LAP.d / 2 + 0.05]} rotation-x={-0.26}>
        <group position={[0, LAP.lidH / 2 - 0.03, -0.012]}>
          <mesh geometry={lidGeo} material={m.aluminum} castShadow receiveShadow />
          <mesh geometry={bezel} position-z={LAP.lidT / 2 + 0.0008} material={m.graphite} />
          <mesh geometry={screenGeo} position={[0, 0.035, LAP.lidT / 2 + 0.0016]} material={screen} />
          <mesh position={[0, LAP.lidH / 2 - 0.045, LAP.lidT / 2 + 0.0016]} material={m.gunmetal}>
            <circleGeometry args={[0.012, 16]} />
          </mesh>
        </group>
      </group>
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Tablet on a stand                                                    */
/* ------------------------------------------------------------------ */

const TAB = { w: 1.62, h: 2.24, t: 0.06, r: 0.15, lean: 0.3 }

export function Tablet({ quality }: { quality: Quality }) {
  const m = useMaterials()
  const body = useGeometry(() => bodyGeometry(TAB.w, TAB.h, TAB.t, TAB.r, 0.015, quality === 'high' ? 12 : 8), [quality])
  const bezel = useGeometry(() => panelGeometry(TAB.w - 0.035, TAB.h - 0.035, TAB.r - 0.02), [])
  const screenGeo = useGeometry(() => panelGeometry(1.44, 2.04, 0.06), [])
  const tex = useCanvasTexture(drawTabletUI, 768, 1088)
  const screen = useScreenMaterial(tex)

  // Stand pieces
  const plate = useGeometry(() => bodyGeometry(1.2, 0.86, 0.05, 0.12, 0.015), [])
  const back = useGeometry(() => bodyGeometry(0.8, 1.55, 0.04, 0.08, 0.012), [])
  const lip = useGeometry(() => bodyGeometry(1.12, 0.07, 0.08, 0.03, 0.012), [])

  const { center, backCenter } = useMemo(() => {
    const up = new THREE.Vector3(0, Math.cos(TAB.lean), -Math.sin(TAB.lean))
    const normal = new THREE.Vector3(0, Math.sin(TAB.lean), Math.cos(TAB.lean))
    const bottom = new THREE.Vector3(0, 0.075, 0.26)
    const c = bottom.clone().addScaledVector(up, TAB.h / 2)
    const gap = TAB.t / 2 + 0.024
    // Slide the support down its own axis until its foot (half-height 0.775) rests on the plate (y ≈ 0.05).
    const reach = (c.y - normal.y * gap - 0.05) / up.y
    const b = c.clone().addScaledVector(normal, -gap).addScaledVector(up, -(reach - 0.775))
    return { center: c, backCenter: b }
  }, [])

  return (
    <group>
      <mesh geometry={plate} rotation-x={FLAT} position-y={0.025} material={m.brushed} castShadow receiveShadow />
      <mesh geometry={lip} position={[0, 0.085, 0.335]} material={m.brushed} castShadow />
      <mesh geometry={back} position={backCenter} rotation-x={-TAB.lean} material={m.brushed} castShadow />
      <group position={center} rotation-x={-TAB.lean}>
        <mesh geometry={body} material={m.aluminum} castShadow receiveShadow />
        <mesh geometry={bezel} position-z={TAB.t / 2 + 0.0008} material={m.graphite} />
        <mesh geometry={screenGeo} position-z={TAB.t / 2 + 0.0016} material={screen} />
        <mesh position={[0, TAB.h / 2 - 0.05, TAB.t / 2 + 0.0016]} material={m.gunmetal}>
          <circleGeometry args={[0.011, 16]} />
        </mesh>
      </group>
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Phone in a dock                                                      */
/* ------------------------------------------------------------------ */

const PH = { w: 0.74, h: 1.52, t: 0.08, r: 0.15, lean: 0.2 }

export function Phone({ quality, docked = true }: { quality: Quality; docked?: boolean }) {
  const m = useMaterials()
  const body = useGeometry(() => bodyGeometry(PH.w, PH.h, PH.t, PH.r, 0.022, quality === 'high' ? 14 : 8), [quality])
  const bezel = useGeometry(() => panelGeometry(PH.w - 0.03, PH.h - 0.03, PH.r - 0.015), [])
  const screenGeo = useGeometry(() => panelGeometry(0.66, 1.44, 0.11), [])
  const island = useGeometry(() => panelGeometry(0.17, 0.048, 0.024), [])
  const button = useGeometry(() => bodyGeometry(0.03, 0.16, 0.024, 0.012, 0.006), [])
  const buttonSm = useGeometry(() => bodyGeometry(0.03, 0.1, 0.024, 0.012, 0.006), [])
  const dock = useGeometry(() => bodyGeometry(0.66, 0.5, 0.13, 0.1, 0.03), [])
  const tex = useCanvasTexture(drawPhoneUI, 540, 1178)
  const screen = useScreenMaterial(tex)

  const center = useMemo(() => {
    const up = new THREE.Vector3(0, Math.cos(PH.lean), -Math.sin(PH.lean))
    return new THREE.Vector3(0, docked ? 0.085 : 0, docked ? 0.06 : 0).addScaledVector(up, PH.h / 2)
  }, [docked])

  return (
    <group>
      {docked && <mesh geometry={dock} rotation-x={FLAT} position-y={0.065} material={m.brushed} castShadow receiveShadow />}
      <group position={center} rotation-x={docked ? -PH.lean : 0}>
        <mesh geometry={body} material={m.aluminum} castShadow receiveShadow />
        <mesh geometry={bezel} position-z={PH.t / 2 + 0.0008} material={m.graphite} />
        <mesh geometry={screenGeo} position-z={PH.t / 2 + 0.0016} material={screen} />
        <mesh geometry={island} position={[0, PH.h / 2 - 0.085, PH.t / 2 + 0.0022]} material={m.graphite} />
        {/* Side buttons */}
        <mesh geometry={button} position={[PH.w / 2 + 0.004, 0.28, 0]} rotation-y={Math.PI / 2} material={m.aluminum} />
        <mesh geometry={buttonSm} position={[-PH.w / 2 - 0.004, 0.36, 0]} rotation-y={Math.PI / 2} material={m.aluminum} />
        <mesh geometry={buttonSm} position={[-PH.w / 2 - 0.004, 0.22, 0]} rotation-y={Math.PI / 2} material={m.aluminum} />
      </group>
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Platform                                                             */
/* ------------------------------------------------------------------ */

/**
 * Two-tier presentation platform: a brushed-aluminium base with a satin
 * white top and a fine cyan inlay. Top surface at y = 0.
 */
export function Platform({ radius = 3.6, quality, inlay = true }: { radius?: number; quality: Quality; inlay?: boolean }) {
  const m = useMaterials()
  const seg = quality === 'high' ? 160 : 96
  const baseGeo = useGeometry(() => discGeometry(radius, 0.2, 0.07, seg), [radius, seg])
  const topGeo = useGeometry(() => discGeometry(radius - 0.24, 0.1, 0.05, seg), [radius, seg])
  return (
    <group position-y={-0.3}>
      <mesh geometry={baseGeo} material={m.brushed} castShadow receiveShadow />
      <mesh geometry={topGeo} position-y={0.2} material={m.matte} receiveShadow />
      {inlay && (
        <mesh position-y={0.3008} rotation-x={FLAT} material={m.inlay}>
          <ringGeometry args={[radius - 0.52, radius - 0.505, seg]} />
        </mesh>
      )}
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Floating interface panel                                             */
/* ------------------------------------------------------------------ */

export type PanelKind = 'kpi' | 'chart' | 'code' | 'terminal'
const PANEL_ART = { kpi: drawKpiCard, chart: drawChartCard, code: drawCodeCard, terminal: drawTerminal }

export function InterfacePanel({
  kind,
  width = 1.3,
  height = 0.9,
  floatPhase = 0,
  reducedMotion,
  children,
  ...group
}: {
  kind: PanelKind
  width?: number
  height?: number
  floatPhase?: number
  reducedMotion: boolean
  children?: ReactNode
} & Omit<React.JSX.IntrinsicElements['group'], 'children'>) {
  const m = useMaterials()
  const ref = useRef<THREE.Group>(null)
  const tex = useCanvasTexture(PANEL_ART[kind], 512, Math.round((512 * height) / width), kind)
  const mat = useCardMaterial(tex)
  const face = useGeometry(() => panelGeometry(width, height, 0.075), [width, height])
  const slab = useGeometry(() => bodyGeometry(width + 0.05, height + 0.05, 0.028, 0.1, 0.01), [width, height])
  const baseY = (group.position as [number, number, number] | undefined)?.[1] ?? 0
  useFrame((state, delta) => {
    if (!ref.current) return
    const t = state.clock.elapsedTime
    ref.current.position.y = ease(ref.current.position.y, baseY + (reducedMotion ? 0 : Math.sin(t * 0.6 + floatPhase) * 0.06), 3, delta, reducedMotion)
  })
  return (
    <group ref={ref} {...group}>
      <mesh geometry={slab} position-z={-0.018} material={m.frost} />
      <mesh geometry={face} material={mat} />
      {children}
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Desktop monitor                                                      */
/* ------------------------------------------------------------------ */

type Draw = (ctx: CanvasRenderingContext2D, w: number, h: number) => void

/**
 * A slim 24-inch class display on a brushed column stand. Units follow the
 * other devices (1 unit ≈ 10 cm). Base sits on y = 0, screen faces +Z.
 * `powerRef` (0..1) fades the screen on, for entrance animations.
 */
export function Monitor({
  draw,
  artKey,
  quality,
  width = 5.2,
  height = 3.05,
  lift = 1.15,
  powerRef,
}: {
  draw: Draw
  artKey: string
  quality: Quality
  width?: number
  height?: number
  /** Height of the panel's bottom edge above the base. */
  lift?: number
  powerRef?: React.RefObject<number>
}) {
  const m = useMaterials()
  const seg = quality === 'high' ? 12 : 8
  const shell = useGeometry(() => bodyGeometry(width, height, 0.1, 0.1, 0.022, seg), [width, height, seg])
  const hump = useGeometry(() => bodyGeometry(width * 0.42, height * 0.5, 0.16, 0.18, 0.04, seg), [width, height, seg])
  const glass = useGeometry(() => panelGeometry(width - 0.04, height - 0.04, 0.085), [width, height])
  const screenGeo = useGeometry(() => panelGeometry(width - 0.2, height - 0.2, 0.02), [width, height])
  const neckH = lift + height * 0.4
  const neck = useGeometry(() => bodyGeometry(0.5, neckH, 0.12, 0.08, 0.02), [neckH])
  const foot = useGeometry(() => bodyGeometry(1.7, 1.15, 0.07, 0.3, 0.025, seg), [seg])
  const texW = 1280
  const tex = useCanvasTexture(draw, texW, Math.round((texW * (height - 0.2)) / (width - 0.2)), artKey)
  const screen = useScreenMaterial(tex)
  const screenMesh = useRef<THREE.Mesh>(null)

  useFrame(() => {
    const mat = screenMesh.current?.material as THREE.MeshStandardMaterial | undefined
    if (powerRef && mat) mat.emissiveIntensity = 0.96 * powerRef.current
  })

  return (
    <group>
      <mesh geometry={foot} rotation-x={FLAT} position={[0, 0.035, 0.05]} material={m.brushed} castShadow receiveShadow />
      <mesh geometry={neck} position={[0, neckH / 2 + 0.05, -0.36]} rotation-x={-0.05} material={m.brushed} castShadow />
      <group position={[0, lift + height / 2, -0.16]}>
        <mesh geometry={shell} material={m.aluminum} castShadow receiveShadow />
        <mesh geometry={hump} position={[0, -height * 0.08, -0.1]} material={m.aluminum} castShadow />
        <mesh geometry={glass} position-z={0.0508} material={m.graphite} />
        <mesh ref={screenMesh} geometry={screenGeo} position-z={0.0516} material={screen} />
      </group>
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Desk peripherals                                                     */
/* ------------------------------------------------------------------ */

/** Low-profile aluminium keyboard with instanced keycaps. Centre at origin, on y = 0. */
export function DeskKeyboard({ quality }: { quality: Quality }) {
  const m = useMaterials()
  const base = useGeometry(() => bodyGeometry(2.92, 1.0, 0.07, 0.07, 0.02, quality === 'high' ? 8 : 6), [quality])
  return (
    <group>
      <mesh geometry={base} rotation-x={FLAT} position-y={0.035} material={m.aluminum} castShadow receiveShadow />
      <Keyboard y={0.075} z={0.4} />
    </group>
  )
}

/** A soft, rounded mouse. */
export function Mouse() {
  const m = useMaterials()
  return (
    <group>
      <mesh position-y={0.03} scale={[0.32, 0.14, 0.52]} material={m.gloss} castShadow receiveShadow>
        <sphereGeometry args={[1, 32, 20, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
      <mesh position-y={0.015} scale={[0.32, 0.03, 0.52]} material={m.steel}>
        <cylinderGeometry args={[1, 1, 1, 32]} />
      </mesh>
    </group>
  )
}

/** Ceramic mug with an ocean-blue interior. */
export function Mug() {
  const m = useMaterials()
  const body = useGeometry(() => {
    const pts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.33, 0),
      new THREE.Vector2(0.36, 0.03),
      new THREE.Vector2(0.37, 0.85),
      new THREE.Vector2(0.34, 0.86),
      new THREE.Vector2(0.33, 0.12),
      new THREE.Vector2(0, 0.12),
    ]
    return new THREE.LatheGeometry(pts, 48)
  }, [])
  return (
    <group>
      <mesh geometry={body} material={m.gloss} castShadow receiveShadow />
      <mesh position={[0.36, 0.45, 0]} rotation-z={-Math.PI / 2} material={m.gloss} castShadow>
        <torusGeometry args={[0.2, 0.045, 12, 32, Math.PI]} />
      </mesh>
      <mesh position-y={0.7} rotation-x={FLAT} material={m.ocean}>
        <circleGeometry args={[0.335, 40]} />
      </mesh>
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Desk and chair                                                       */
/* ------------------------------------------------------------------ */

/** Sit-stand desk: satin white top, brushed aluminium T-legs and a cross rail. Top surface at y = height. */
export function Desk({ width = 14, depth = 6.6, height = 7.3, quality }: { width?: number; depth?: number; height?: number; quality: Quality }) {
  const m = useMaterials()
  const top = useGeometry(() => bodyGeometry(width, depth, 0.28, 0.4, 0.06, quality === 'high' ? 12 : 8), [width, depth, quality])
  const column = useGeometry(() => bodyGeometry(0.62, height - 0.5, 0.42, 0.08, 0.02), [height])
  const foot = useGeometry(() => bodyGeometry(0.62, depth - 0.8, 0.22, 0.1, 0.03), [depth])
  const rail = useGeometry(() => bodyGeometry(width - 2.4, 0.36, 0.3, 0.06, 0.02), [width])
  const legX = width / 2 - 1.1
  return (
    <group>
      <mesh geometry={top} rotation-x={FLAT} position-y={height - 0.14} material={m.matte} castShadow receiveShadow />
      {[-legX, legX].map((x) => (
        <group key={x} position-x={x}>
          <mesh geometry={column} position-y={(height - 0.5) / 2 + 0.2} material={m.brushed} castShadow />
          <mesh geometry={foot} rotation-x={FLAT} position-y={0.11} material={m.brushed} castShadow receiveShadow />
        </group>
      ))}
      <mesh geometry={rail} position={[0, height - 0.6, -0.6]} material={m.brushed} castShadow />
    </group>
  )
}

/**
 * Task chair: five-star aluminium base on casters, gas lift, upholstered
 * seat and backrest in the given fabric. Seat front faces +Z; floor at y = 0.
 */
export function OfficeChair({ quality, fabric }: { quality: Quality; fabric: THREE.Material }) {
  const m = useMaterials()
  const seg = quality === 'high' ? 10 : 6
  const seat = useGeometry(() => bodyGeometry(4.4, 4.2, 0.55, 1.0, 0.2, seg), [seg])
  const pan = useGeometry(() => bodyGeometry(3.6, 3.2, 0.25, 0.6, 0.06, seg), [seg])
  const back = useGeometry(() => bodyGeometry(4.0, 4.0, 0.36, 1.2, 0.16, seg), [seg])
  const spine = useGeometry(() => bodyGeometry(0.5, 3.0, 0.22, 0.12, 0.05), [])
  const arm = useGeometry(() => bodyGeometry(0.36, 2.6, 0.2, 0.1, 0.05), [])
  const armPost = useGeometry(() => bodyGeometry(0.26, 1.7, 0.2, 0.08, 0.04), [])
  const spoke = useGeometry(() => bodyGeometry(2.3, 0.34, 0.24, 0.1, 0.05), [])
  return (
    <group>
      {/* Five-star base + casters */}
      {Array.from({ length: 5 }, (_, i) => (
        <group key={i} rotation-y={(i / 5) * Math.PI * 2 + Math.PI / 2}>
          <mesh geometry={spoke} position={[1.15, 0.62, 0]} rotation-z={-0.08} material={m.aluminum} castShadow />
          <mesh position={[2.2, 0.26, 0]} material={m.gunmetal} castShadow>
            <sphereGeometry args={[0.26, 20, 14]} />
          </mesh>
        </group>
      ))}
      <mesh position-y={0.7} material={m.aluminum} castShadow>
        <cylinderGeometry args={[0.42, 0.5, 0.36, 32]} />
      </mesh>
      {/* Gas lift */}
      <mesh position-y={2.0} material={m.chrome} castShadow>
        <cylinderGeometry args={[0.17, 0.17, 2.4, 24]} />
      </mesh>
      <mesh position-y={1.4} material={m.gunmetal} castShadow>
        <cylinderGeometry args={[0.26, 0.26, 1.2, 24]} />
      </mesh>
      {/* Seat */}
      <mesh geometry={pan} rotation-x={FLAT} position-y={3.25} material={m.gunmetal} castShadow />
      <mesh geometry={seat} rotation-x={FLAT} position-y={3.6} material={fabric} castShadow receiveShadow />
      {/* Back */}
      <mesh geometry={spine} position={[0, 4.9, -2.0]} rotation-x={0.12} material={m.aluminum} castShadow />
      <mesh geometry={back} position={[0, 6.3, -2.3]} rotation-x={0.14} material={fabric} castShadow receiveShadow />
      {/* Arms */}
      {[-1, 1].map((sx) => (
        <group key={sx} position-x={sx * 2.05}>
          <mesh geometry={armPost} position={[0, 4.65, -0.35]} material={m.aluminum} castShadow />
          <mesh geometry={arm} rotation-x={FLAT} position={[0, 5.5, -0.1]} material={m.gunmetal} castShadow />
        </group>
      ))}
    </group>
  )
}
