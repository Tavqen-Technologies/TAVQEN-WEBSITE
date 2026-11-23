import { useFrame } from '@react-three/fiber'
import { useRef, useState } from 'react'
import * as THREE from 'three'

import { FitCamera, Parallax, SoftShadow, Stage, ease, useMaterials, type SceneProps } from '../common'
import { bodyGeometry, panelGeometry, useGeometry } from '../geometry'
import { drawCodeCard, drawPhoneUI, drawTerminal, useCanvasTexture, useCardMaterial } from '../textures'

/**
 * WHAT WE BUILD — "Architecture stack".
 * Software architecture as a physical model: an infrastructure tier of
 * aluminium-and-white server modules, a services tier of porcelain modules,
 * and a frosted-glass application tier carrying a code editor, a terminal
 * running the build, and the mobile app it ships. Slim posts hold
 * the tiers; data travels up through fine conduits. On load the tiers settle
 * into place; scroll separates them like an exploded diagram. Service modules
 * lift on hover.
 */
const SLAB = { w: 4.4, d: 2.8, t: 0.12 }
const BASE_GAP = 1.05

const SERVERS: [number, number][] = [-1.38, -0.46, 0.46, 1.38].flatMap((x) => [[x, -0.55], [x, 0.55]] as [number, number][])
const SERVICES: { p: [number, number]; mat: 'ice' | 'ocean' | 'cyan' }[] = [
  { p: [-1.25, -0.5], mat: 'ice' },
  { p: [0, -0.5], mat: 'ocean' },
  { p: [1.25, -0.5], mat: 'ice' },
  { p: [-1.25, 0.55], mat: 'ice' },
  { p: [0, 0.55], mat: 'cyan' },
  { p: [1.25, 0.55], mat: 'ocean' },
]
/** Conduit x/z positions (between tiers 0→1 and 1→2). */
const CONDUITS: { x: number; z: number; tier: 0 | 1; phase: number }[] = [
  { x: -1.38, z: 0.0, tier: 0, phase: 0 },
  { x: 0.46, z: 0.0, tier: 0, phase: 0.35 },
  { x: 1.38, z: 0.0, tier: 0, phase: 0.7 },
  { x: -0.62, z: 0.02, tier: 1, phase: 0.2 },
  { x: 0.62, z: 0.02, tier: 1, phase: 0.55 },
  { x: 1.25, z: -0.02, tier: 1, phase: 0.85 },
]
const POSTS: [number, number][] = [
  [-SLAB.w / 2 + 0.16, -SLAB.d / 2 + 0.16],
  [SLAB.w / 2 - 0.16, -SLAB.d / 2 + 0.16],
  [-SLAB.w / 2 + 0.16, SLAB.d / 2 - 0.16],
  [SLAB.w / 2 - 0.16, SLAB.d / 2 - 0.16],
]

function Slab({ material }: { material: THREE.Material }) {
  const geo = useGeometry(() => bodyGeometry(SLAB.w, SLAB.d, SLAB.t, 0.32, 0.03, 12), [])
  return <mesh geometry={geo} rotation-x={-Math.PI / 2} position-y={-SLAB.t / 2} material={material} castShadow receiveShadow />
}

function ServerModule({ x, z }: { x: number; z: number }) {
  const m = useMaterials()
  const body = useGeometry(() => bodyGeometry(0.78, 0.46, 0.34, 0.06, 0.018), [])
  return (
    <group position={[x, 0, z]}>
      <mesh geometry={body} rotation-x={-Math.PI / 2} position-y={0.17} material={m.matte} castShadow receiveShadow />
      {/* Front face: vent seams and a status light */}
      {[0.1, 0.17, 0.24].map((y) => (
        <mesh key={y} position={[-0.08, y, 0.2301]} material={m.gunmetal}>
          <planeGeometry args={[0.48, 0.008]} />
        </mesh>
      ))}
      <mesh position={[0.29, 0.17, 0.2302]} material={m.inlay}>
        <planeGeometry args={[0.08, 0.016]} />
      </mesh>
    </group>
  )
}

function ServiceModule({ x, z, mat, hovered, onHover, index, reducedMotion }: { x: number; z: number; mat: 'ice' | 'ocean' | 'cyan'; hovered: boolean; onHover: (i: number | null) => void; index: number; reducedMotion: boolean }) {
  const m = useMaterials()
  const ref = useRef<THREE.Group>(null)
  const geo = useGeometry(() => bodyGeometry(0.66, 0.66, 0.48, 0.12, 0.04), [])
  useFrame((state, delta) => {
    if (!ref.current) return
    const t = state.clock.elapsedTime
    ref.current.position.y = ease(ref.current.position.y, (hovered ? 0.2 : 0) + (reducedMotion ? 0 : Math.sin(t * 0.8 + index) * 0.015), 5, delta, reducedMotion)
  })
  return (
    <group ref={ref} position={[x, 0, z]}>
      <mesh
        geometry={geo}
        rotation-x={-Math.PI / 2}
        position-y={0.24}
        material={hovered && mat !== 'cyan' ? m.oceanLight : m[mat]}
        castShadow
        receiveShadow
        onPointerOver={(e) => {
          e.stopPropagation()
          onHover(index)
        }}
        onPointerOut={() => onHover(null)}
      />
    </group>
  )
}

function InterfaceTier() {
  const m = useMaterials()
  const kpiTex = useCanvasTexture(drawCodeCard, 512, 340, 'code')
  const chartTex = useCanvasTexture(drawTerminal, 512, 360, 'terminal')
  const phoneTex = useCanvasTexture(drawPhoneUI, 270, 589, 'phone')
  const kpi = useCardMaterial(kpiTex, 1)
  const chart = useCardMaterial(chartTex, 1)
  const phone = useCardMaterial(phoneTex, 1)
  const kpiGeo = useGeometry(() => panelGeometry(1.42, 0.94, 0.08), [])
  const chartGeo = useGeometry(() => panelGeometry(1.42, 1.0, 0.08), [])
  const phoneGeo = useGeometry(() => panelGeometry(0.62, 1.35, 0.1), [])
  const back = useGeometry(() => bodyGeometry(1.46, 1.04, 0.03, 0.1, 0.01), [])
  const phoneBack = useGeometry(() => bodyGeometry(0.68, 1.42, 0.04, 0.12, 0.012), [])
  // Panels lean back slightly so the screens face the viewer.
  return (
    <group>
      <group position={[-1.2, 0.5, -0.15]} rotation={[-0.35, 0.12, 0]}>
        <mesh geometry={back} position-z={-0.02} material={m.frost} castShadow />
        <mesh geometry={kpiGeo} material={kpi} />
      </group>
      <group position={[0.35, 0.52, -0.25]} rotation={[-0.35, -0.04, 0]}>
        <mesh geometry={back} position-z={-0.02} material={m.frost} castShadow />
        <mesh geometry={chartGeo} material={chart} />
      </group>
      <group position={[1.62, 0.7, 0.05]} rotation={[-0.3, -0.25, 0]}>
        <mesh geometry={phoneBack} position-z={-0.025} material={m.aluminum} castShadow />
        <mesh geometry={phoneGeo} material={phone} />
      </group>
    </group>
  )
}

function Conduit({ x, z, phase, gapRef, reducedMotion }: { x: number; z: number; phase: number; gapRef: React.RefObject<number>; reducedMotion: boolean }) {
  const m = useMaterials()
  const tube = useRef<THREE.Mesh>(null)
  const pulse = useRef<THREE.Mesh>(null)
  useFrame((state) => {
    const gap = gapRef.current
    if (tube.current) {
      tube.current.scale.y = gap
      tube.current.position.y = gap / 2
    }
    if (pulse.current) {
      const k = reducedMotion ? 0.5 : (state.clock.elapsedTime * 0.35 + phase) % 1
      pulse.current.position.y = k * gap
      pulse.current.scale.setScalar(0.5 + Math.sin(k * Math.PI) * 0.6)
    }
  })
  return (
    <group position={[x, 0, z]}>
      <mesh ref={tube} material={m.line}>
        <cylinderGeometry args={[0.01, 0.01, 1, 8]} />
      </mesh>
      <mesh ref={pulse} material={m.glow}>
        <sphereGeometry args={[0.035, 16, 16]} />
      </mesh>
    </group>
  )
}

function Post({ x, z, gapRef }: { x: number; z: number; gapRef: React.RefObject<number> }) {
  const m = useMaterials()
  const ref = useRef<THREE.Mesh>(null)
  useFrame(() => {
    if (!ref.current) return
    const h = gapRef.current * 2
    ref.current.scale.y = h
    ref.current.position.y = h / 2
  })
  return (
    <mesh ref={ref} position={[x, 0, z]} material={m.aluminum} castShadow>
      <cylinderGeometry args={[0.035, 0.035, 1, 24]} />
    </mesh>
  )
}

function Stack({ progress, reducedMotion, quality }: Pick<SceneProps, 'progress' | 'reducedMotion' | 'quality'>) {
  const m = useMaterials()
  const root = useRef<THREE.Group>(null)
  const tier1 = useRef<THREE.Group>(null)
  const tier2 = useRef<THREE.Group>(null)
  const startGap = reducedMotion ? BASE_GAP : 1.7
  const gap = useRef(startGap)
  const [hovered, setHovered] = useState<number | null>(null)

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime
    gap.current = ease(gap.current, BASE_GAP + progress.current * 0.55, 1.8, delta, reducedMotion)
    if (tier1.current) tier1.current.position.y = gap.current
    if (tier2.current) tier2.current.position.y = gap.current * 2
    if (root.current) {
      const sway = reducedMotion ? 0 : Math.sin(t * 0.12) * 0.1
      root.current.rotation.y = ease(root.current.rotation.y, -0.62 + sway + progress.current * 0.4, 2, delta, reducedMotion)
    }
  })

  return (
    <group ref={root}>
      {/* Tier 0 — infrastructure */}
      <group>
        <Slab material={m.brushed} />
        {SERVERS.map(([x, z], i) => (
          <ServerModule key={i} x={x} z={z} />
        ))}
        {quality === 'high' && <SoftShadow quality={quality} y={0.002} scale={4.6} opacity={0.35} blur={1.8} far={0.6} />}
      </group>
      {CONDUITS.filter((c) => c.tier === 0).map((c, i) => (
        <Conduit key={`a${i}`} x={c.x} z={c.z} phase={c.phase} gapRef={gap} reducedMotion={reducedMotion} />
      ))}
      {POSTS.map(([x, z], i) => (
        <Post key={i} x={x} z={z} gapRef={gap} />
      ))}
      {/* Tier 1 — services */}
      <group ref={tier1} position-y={startGap}>
        <Slab material={m.matte} />
        {SERVICES.map((s, i) => (
          <ServiceModule key={i} index={i} x={s.p[0]} z={s.p[1]} mat={s.mat} hovered={hovered === i} onHover={setHovered} reducedMotion={reducedMotion} />
        ))}
        {CONDUITS.filter((c) => c.tier === 1).map((c, i) => (
          <Conduit key={`b${i}`} x={c.x} z={c.z} phase={c.phase} gapRef={gap} reducedMotion={reducedMotion} />
        ))}
        {quality === 'high' && <SoftShadow quality={quality} y={0.002} scale={4.6} opacity={0.3} blur={1.8} far={0.7} />}
      </group>
      {/* Tier 2 — interface */}
      <group ref={tier2} position-y={startGap * 2}>
        <Slab material={m.iceGlass} />
        <InterfaceTier />
      </group>
    </group>
  )
}

export default function BuildScene({ frameloop, quality, progress, reducedMotion }: SceneProps) {
  return (
    <Stage
      frameloop={frameloop}
      quality={quality}
      fov={30}
      shadowExtent={5}
      label="A layered software architecture model: server modules, service modules, and a code editor, terminal and mobile app on three connected tiers, representing Tavqen's engineering"
    >
      <FitCamera width={6.2} height={5.4} target={[0, 1.2, 0]} pitch={0.46} margin={1.0} />
      <Parallax reducedMotion={reducedMotion} strength={0.12}>
        <Stack progress={progress} reducedMotion={reducedMotion} quality={quality} />
      </Parallax>
      <SoftShadow quality={quality} y={-0.125} scale={8} opacity={0.3} blur={2.6} far={1.2} frames={quality === 'high' ? undefined : 1} />
    </Stage>
  )
}
