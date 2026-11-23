import { ContactShadows, Environment, Lightformer } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef, type MutableRefObject, type ReactNode } from 'react'
import * as THREE from 'three'

export type Quality = 'high' | 'low'

export interface SceneProps {
  /** 'always' while visible, 'never' while offscreen, 'demand' for reduced motion */
  frameloop: 'always' | 'never' | 'demand'
  quality: Quality
  /** Normalized scroll progress through the hero (0..1). */
  progress: MutableRefObject<number>
  reducedMotion: boolean
}

/** Tavqen brand palette for 3D (mirrors the light CSS tokens). */
export const palette = {
  /** Deep ocean lacquer: the darkest form colour allowed (no navy). */
  oceanDeep: '#0e5289',
  ocean: '#1261a0',
  oceanLight: '#4f97d6',
  cyan: '#00cfe8',
  cyanDeep: '#00a9c4',
  ice: '#eaf4f8',
  mist: '#f4f8fa',
  line: '#e5edf2',
  porcelain: '#eef3f7',
  silver: '#afc3d4',
  silverDeep: '#93a8bb',
  steel: '#c9d5df',
  white: '#ffffff',
  /** Display glass / bezels: a graphite that reads as glass, never as a background. */
  graphite: '#1b232b',
  ink: '#17212b',
}

export type Materials = ReturnType<typeof createMaterials>

/**
 * Shared PBR library. Every surface is a controlled mix of matte white,
 * satin porcelain, soft silver, brushed aluminium, frosted glass, ocean
 * lacquer and a sparing cyan accent.
 */
function createMaterials() {
  return {
    /** Satin porcelain: primary light forms (shaped by shadow, not colour). */
    ice: new THREE.MeshPhysicalMaterial({ color: palette.porcelain, roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.28 }),
    /** Soft matte white: large surfaces such as plinths and platforms. */
    matte: new THREE.MeshPhysicalMaterial({ color: '#f6f9fb', roughness: 0.62, clearcoat: 0.18, clearcoatRoughness: 0.6, sheen: 0.25, sheenColor: new THREE.Color('#eaf4f8') }),
    /** Gloss white for small accents that should catch a highlight. */
    gloss: new THREE.MeshPhysicalMaterial({ color: '#fbfdfe', roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08 }),
    /** Ocean Blue lacquer: secondary forms. */
    ocean: new THREE.MeshPhysicalMaterial({ color: palette.ocean, roughness: 0.32, clearcoat: 0.85, clearcoatRoughness: 0.16 }),
    oceanLight: new THREE.MeshPhysicalMaterial({ color: palette.oceanLight, roughness: 0.36, clearcoat: 0.6, clearcoatRoughness: 0.2 }),
    /** Electric Cyan: the highlight — used sparingly. */
    cyan: new THREE.MeshPhysicalMaterial({
      color: palette.cyan,
      roughness: 0.22,
      metalness: 0.04,
      clearcoat: 1,
      clearcoatRoughness: 0.1,
      emissive: palette.cyan,
      emissiveIntensity: 0.06,
    }),
    cyanDeep: new THREE.MeshStandardMaterial({ color: palette.cyanDeep, roughness: 0.3 }),
    /** Deep ocean lacquer: the accent form colour. */
    deep: new THREE.MeshPhysicalMaterial({ color: palette.oceanDeep, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.12 }),
    /** Soft grey satin metal. */
    steel: new THREE.MeshStandardMaterial({ color: palette.steel, roughness: 0.42, metalness: 0.35 }),
    /** Soft silver (anodised aluminium, bead-blasted). */
    aluminum: new THREE.MeshPhysicalMaterial({ color: '#d3dce4', metalness: 1, roughness: 0.34, clearcoat: 0.15, clearcoatRoughness: 0.4 }),
    /** Brushed aluminium with anisotropic highlights. */
    brushed: new THREE.MeshPhysicalMaterial({ color: '#c6d1db', metalness: 1, roughness: 0.4, anisotropy: 0.75, anisotropyRotation: Math.PI / 2 }),
    /** Darker anodised metal for hinges, feet and seams. */
    gunmetal: new THREE.MeshStandardMaterial({ color: '#8d9cab', metalness: 1, roughness: 0.38 }),
    /** Brushed silver, as in the Q of the logo (deepened to hold on white). */
    silver: new THREE.MeshPhysicalMaterial({ color: palette.silverDeep, roughness: 0.26, metalness: 0.85, clearcoat: 0.4, clearcoatRoughness: 0.2 }),
    /** Lighter silver for the Q tail. */
    silverLight: new THREE.MeshPhysicalMaterial({ color: palette.silver, roughness: 0.28, metalness: 0.75, clearcoat: 0.4, clearcoatRoughness: 0.2 }),
    chrome: new THREE.MeshStandardMaterial({ color: '#dfe7ee', roughness: 0.1, metalness: 1 }),
    /** Display glass: black cover glass that still reflects the studio. */
    graphite: new THREE.MeshPhysicalMaterial({ color: palette.graphite, roughness: 0.16, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05 }),
    /** Keycaps / soft-touch parts. */
    keycap: new THREE.MeshStandardMaterial({ color: '#e8eef3', roughness: 0.58, metalness: 0 }),
    /** Frosted glass for floating interface panels (no transmission pass needed on a transparent canvas). */
    frost: new THREE.MeshPhysicalMaterial({
      color: '#f3f9fc',
      roughness: 0.18,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    /** Thin edge glass in ice blue (panel rims, layered plates). */
    iceGlass: new THREE.MeshPhysicalMaterial({
      color: '#d8ecf5',
      roughness: 0.12,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    }),
    line: new THREE.MeshBasicMaterial({ color: palette.oceanLight }),
    /** Fine light lines (inlays, rails): un-lit so they stay crisp. */
    inlay: new THREE.MeshBasicMaterial({ color: palette.cyan, toneMapped: false, transparent: true, opacity: 0.85 }),
    glow: new THREE.MeshBasicMaterial({ color: palette.cyan, toneMapped: false }),
  }
}

let shared: Materials | null = null
/**
 * Shared brand materials. Created once and reused by every scene, so shader
 * programs compile once and nothing is allocated per component.
 */
export function useMaterials(): Materials {
  return useMemo(() => (shared ??= createMaterials()), [])
}

/**
 * White studio environment built from light-formers (no network HDR fetch).
 * Large soft boxes for broad reflections plus thin strips that draw crisp
 * highlights along bevels and aluminium edges.
 */
export function StudioEnvironment({ quality }: { quality: Quality }) {
  return (
    <Environment resolution={quality === 'high' ? 256 : 128} frames={1}>
      {/* Env-map only (never visible): a mid-tone keeps reflections from washing colours out on the white page. */}
      <color attach="background" args={['#a3b6c6']} />
      {/* Overhead soft box */}
      <Lightformer form="rect" intensity={2.4} position={[0, 6, 0]} scale={[12, 8, 1]} />
      {/* Key strip (front-right) — the long highlight on bevels */}
      <Lightformer form="rect" intensity={3} position={[5, 2.5, 4]} scale={[1.2, 8, 1]} />
      {/* Fill (front-left), slightly cool */}
      <Lightformer form="rect" intensity={1.3} color="#e3f1fa" position={[-6, 1.5, 3]} scale={[4, 6, 1]} />
      {/* Rim strips (behind) — define silhouettes */}
      <Lightformer form="rect" intensity={1.6} color="#d4f6fb" position={[-4, 2, -6]} scale={[1, 8, 1]} />
      <Lightformer form="rect" intensity={1.1} color="#ffffff" position={[4.5, 2, -6]} scale={[1, 8, 1]} />
      {/* Low bounce from the white floor */}
      <Lightformer form="rect" intensity={0.7} color="#f1f6f9" position={[0, -4, 2]} scale={[12, 4, 1]} />
    </Environment>
  )
}

/** Key / fill / rim set-up with a soft shadow-casting key. */
export function StudioLights({ quality, shadowExtent = 6 }: { quality: Quality; shadowExtent?: number }) {
  const high = quality === 'high'
  return (
    <>
      <hemisphereLight args={['#ffffff', '#d3e0e9', 0.55]} />
      <directionalLight
        position={[5, 9, 6]}
        intensity={1.9}
        color="#fffaf3"
        castShadow={high}
        shadow-mapSize={[2048, 2048]}
        shadow-radius={5}
        shadow-bias={-0.00025}
        shadow-normalBias={0.025}
        shadow-camera-near={1}
        shadow-camera-far={30}
        shadow-camera-left={-shadowExtent}
        shadow-camera-right={shadowExtent}
        shadow-camera-top={shadowExtent}
        shadow-camera-bottom={-shadowExtent}
      />
      {/* Cool fill from the left keeps the shadow side open, never black. */}
      <directionalLight position={[-7, 3.5, 4]} intensity={0.55} color="#e4f0fa" />
      {/* Rim lights from behind: a faint cyan edge and a neutral one. */}
      <directionalLight position={[-4, 5, -7]} intensity={0.9} color="#bdf3fb" />
      <directionalLight position={[6, 3, -6]} intensity={0.45} color="#ffffff" />
    </>
  )
}

/**
 * Soft contact shadow (ambient-occlusion style grounding). Objects below `y`
 * are ignored, so it can sit directly on a platform's top surface.
 */
export function SoftShadow({
  quality,
  y = -1.2,
  scale = 10,
  opacity = 0.35,
  blur = 2.4,
  far = 3,
  x = 0,
  z = 0,
  frames,
}: {
  quality: Quality
  y?: number
  scale?: number
  opacity?: number
  blur?: number
  far?: number
  x?: number
  z?: number
  /** Frames to render before freezing (default: live on high quality, once on low). */
  frames?: number
}) {
  return (
    <ContactShadows
      position={[x, y, z]}
      scale={scale}
      opacity={opacity}
      blur={blur}
      far={far}
      resolution={quality === 'high' ? 1024 : 384}
      frames={frames ?? (quality === 'high' ? Infinity : 1)}
      color="#16466d"
    />
  )
}

/** Smoothly tilts children toward the pointer. */
export function Parallax({
  children,
  strength = 0.18,
  reducedMotion,
}: {
  children: ReactNode
  strength?: number
  reducedMotion: boolean
}) {
  const group = useRef<THREE.Group>(null)
  useFrame((state, delta) => {
    if (!group.current || reducedMotion) return
    const k = 1 - Math.pow(0.004, delta)
    group.current.rotation.y = THREE.MathUtils.lerp(group.current.rotation.y, state.pointer.x * strength, k)
    group.current.rotation.x = THREE.MathUtils.lerp(group.current.rotation.x, -state.pointer.y * strength * 0.4, k)
  })
  return <group ref={group}>{children}</group>
}

/**
 * Frames a composition of the given world size so it always fits the canvas,
 * whatever its aspect ratio (desktop column, tablet, phone). The camera looks
 * at `target` from a fixed elevation angle (`pitch`, radians).
 */
export function FitCamera({
  width,
  height,
  target = [0, 0, 0],
  pitch = 0.22,
  margin = 1.06,
  depth = 0,
}: {
  width: number
  height: number
  target?: [number, number, number]
  pitch?: number
  margin?: number
  /** Extra distance for compositions with depth toward the camera. */
  depth?: number
}) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const size = useThree((s) => s.size)
  const [tx, ty, tz] = target
  useLayoutEffect(() => {
    const aspect = size.width / Math.max(1, size.height)
    const v = THREE.MathUtils.degToRad(camera.fov)
    const h = 2 * Math.atan(Math.tan(v / 2) * aspect)
    const dist = Math.max(height / 2 / Math.tan(v / 2), width / 2 / Math.tan(h / 2)) * margin + depth
    camera.position.set(tx, ty + Math.sin(pitch) * dist, tz + Math.cos(pitch) * dist)
    camera.lookAt(tx, ty, tz)
    camera.updateProjectionMatrix()
  }, [camera, size.width, size.height, width, height, tx, ty, tz, pitch, margin, depth])
  return null
}

/** Legacy responsive camera (distance by aspect band). Kept for compatibility. */
export function ResponsiveCamera({ base = 8, narrow = 11, y = 0.6, lookAt = [0, 0, 0] as [number, number, number] }) {
  const { camera, size } = useThree()
  const aspect = size.width / Math.max(1, size.height)
  const z = aspect < 0.8 ? narrow : aspect < 1.2 ? (base + narrow) / 2 : base
  useLayoutEffect(() => {
    camera.position.set(0, y, z)
    camera.lookAt(...lookAt)
    camera.updateProjectionMatrix()
  }, [camera, z, y, lookAt])
  return null
}

/** Canvas preset shared by all seven scenes. */
export function Stage({
  children,
  frameloop,
  quality,
  fov = 32,
  label,
  shadowExtent,
}: {
  children: ReactNode
  frameloop: SceneProps['frameloop']
  quality: Quality
  fov?: number
  label: string
  shadowExtent?: number
}) {
  const high = quality === 'high'
  return (
    <Canvas
      frameloop={frameloop}
      shadows={high ? { type: THREE.PCFShadowMap } : false}
      // Crisp on retina without paying for 3x: capped at 2 (desktop) / 1.5 (low power).
      dpr={high ? [1, 2] : [1, 1.5]}
      gl={{
        antialias: true,
        alpha: true,
        stencil: false,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
        // Neutral tone mapping keeps brand colours true (ACES shifts blues and greys).
        toneMapping: THREE.NeutralToneMapping,
        toneMappingExposure: 1.0,
        outputColorSpace: THREE.SRGBColorSpace,
      }}
      camera={{ fov, near: 0.1, far: 100, position: [0, 0.6, 8] }}
      aria-label={label}
      role="img"
      style={{ touchAction: 'pan-y' }}
    >
      <StudioEnvironment quality={quality} />
      <StudioLights quality={quality} shadowExtent={shadowExtent} />
      {children}
    </Canvas>
  )
}

/** Damped value helper for frame loops. */
export const damp = THREE.MathUtils.damp

/**
 * Damps toward a target, or snaps straight to it when motion is reduced (the
 * 'demand' frameloop renders too few frames for damping to settle).
 */
export function ease(current: number, target: number, lambda: number, delta: number, snap: boolean): number {
  return snap ? target : THREE.MathUtils.damp(current, target, lambda, Math.min(delta, 0.1))
}
