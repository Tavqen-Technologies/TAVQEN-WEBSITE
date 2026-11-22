import { ContactShadows, Environment, Lightformer } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef, type MutableRefObject, type ReactNode } from 'react'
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

export const palette = {
  porcelain: '#ffffff',
  canvas: '#fafaf8',
  lavender: '#eae4fc',
  lilac: '#c9bbf5',
  accent: '#7354d8',
  accentDeep: '#4f33b3',
  ink: '#1c1b1f',
  graphite: '#3a3840',
}

/** Shared material factory (memoized per scene). */
export function useMaterials() {
  return useMemo(
    () => ({
      porcelain: new THREE.MeshPhysicalMaterial({ color: palette.porcelain, roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.25 }),
      lavender: new THREE.MeshPhysicalMaterial({ color: palette.lavender, roughness: 0.45, sheen: 0.6, sheenColor: new THREE.Color('#ffffff') }),
      lilac: new THREE.MeshStandardMaterial({ color: palette.lilac, roughness: 0.4 }),
      accent: new THREE.MeshPhysicalMaterial({ color: palette.accent, roughness: 0.22, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.12 }),
      accentDeep: new THREE.MeshStandardMaterial({ color: palette.accentDeep, roughness: 0.3 }),
      ink: new THREE.MeshPhysicalMaterial({ color: palette.ink, roughness: 0.28, clearcoat: 0.8, clearcoatRoughness: 0.2 }),
      graphite: new THREE.MeshStandardMaterial({ color: palette.graphite, roughness: 0.5, metalness: 0.2 }),
      chrome: new THREE.MeshStandardMaterial({ color: '#d8d6dc', roughness: 0.12, metalness: 1 }),
      line: new THREE.MeshBasicMaterial({ color: '#cfc7e8' }),
      glow: new THREE.MeshBasicMaterial({ color: palette.accent, toneMapped: false }),
    }),
    [],
  )
}

/** Local studio environment built from light-formers (no network HDR fetch). */
export function StudioEnvironment() {
  return (
    <Environment resolution={128} frames={1}>
      <color attach="background" args={['#f4f2f8']} />
      <Lightformer form="rect" intensity={2.2} position={[0, 5, -2]} scale={[10, 3, 1]} rotation-x={Math.PI / 2} />
      <Lightformer form="rect" intensity={1.4} position={[-5, 1, 1]} scale={[3, 6, 1]} rotation-y={Math.PI / 2} />
      <Lightformer form="rect" intensity={1.1} color="#e6dcff" position={[5, 1, 1]} scale={[3, 6, 1]} rotation-y={-Math.PI / 2} />
      <Lightformer form="ring" intensity={0.8} color="#ffffff" position={[0, 0, 6]} scale={4} />
    </Environment>
  )
}

export function StudioLights({ quality }: { quality: Quality }) {
  return (
    <>
      <ambientLight intensity={0.45} />
      <directionalLight
        position={[4, 7, 5]}
        intensity={1.6}
        castShadow={quality === 'high'}
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0004}
        shadow-camera-left={-6}
        shadow-camera-right={6}
        shadow-camera-top={6}
        shadow-camera-bottom={-6}
      />
      <directionalLight position={[-6, 3, -4]} intensity={0.6} color="#d9ccff" />
    </>
  )
}

export function SoftShadow({ quality, y = -1.2, scale = 10, opacity = 0.35, blur = 2.6 }: { quality: Quality; y?: number; scale?: number; opacity?: number; blur?: number }) {
  return (
    <ContactShadows
      position={[0, y, 0]}
      scale={scale}
      opacity={opacity}
      blur={blur}
      far={4}
      resolution={quality === 'high' ? 512 : 256}
      frames={quality === 'high' ? Infinity : 1}
      color="#2b2140"
    />
  )
}

/** Smoothly tilts children toward the pointer and exposes scroll progress. */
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
    const k = 1 - Math.pow(0.002, delta)
    group.current.rotation.y = THREE.MathUtils.lerp(group.current.rotation.y, state.pointer.x * strength, k)
    group.current.rotation.x = THREE.MathUtils.lerp(group.current.rotation.x, -state.pointer.y * strength * 0.5, k)
  })
  return <group ref={group}>{children}</group>
}

/** Adjust camera distance responsively so compositions fit narrow screens. */
export function ResponsiveCamera({ base = 8, narrow = 11, y = 0.6, lookAt = [0, 0, 0] as [number, number, number] }) {
  const { camera, size } = useThree()
  const aspect = size.width / Math.max(1, size.height)
  const z = aspect < 0.8 ? narrow : aspect < 1.2 ? (base + narrow) / 2 : base
  useMemo(() => {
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
  fov = 35,
  label,
}: {
  children: ReactNode
  frameloop: SceneProps['frameloop']
  quality: Quality
  fov?: number
  label: string
}) {
  return (
    <Canvas
      frameloop={frameloop}
      shadows={quality === 'high' ? { type: THREE.PCFShadowMap } : false}
      dpr={quality === 'high' ? [1, 1.75] : [1, 1.25]}
      gl={{ antialias: quality === 'high', alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: false }}
      camera={{ fov, near: 0.1, far: 100, position: [0, 0.6, 8] }}
      aria-label={label}
      role="img"
      style={{ touchAction: 'pan-y' }}
    >
      <StudioEnvironment />
      <StudioLights quality={quality} />
      {children}
    </Canvas>
  )
}

/** Damped value helper for frame loops. */
export const damp = THREE.MathUtils.damp
