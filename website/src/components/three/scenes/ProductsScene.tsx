import { Float, RoundedBox } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import * as THREE from 'three'

import { Parallax, ResponsiveCamera, SoftShadow, Stage, useMaterials, type SceneProps } from '../common'

/**
 * PRODUCTS — "Device constellation".
 * A laptop, tablet and phone rendered as pure geometric objects float above a
 * porcelain plinth. Their screens show abstract interface blocks in the brand
 * palette — no real product UI is implied.
 */
function Screen({ w, h, accent = false }: { w: number; h: number; accent?: boolean }) {
  const m = useMaterials()
  return (
    <group position={[0, 0, 0.011]}>
      <mesh>
        <planeGeometry args={[w, h]} />
        <meshStandardMaterial color="#f7f5fc" roughness={0.6} emissive="#ffffff" emissiveIntensity={0.15} />
      </mesh>
      <mesh position={[-w * 0.22, h * 0.3, 0.002]} material={accent ? m.accent : m.ink}>
        <planeGeometry args={[w * 0.36, h * 0.08]} />
      </mesh>
      <mesh position={[0, -h * 0.02, 0.002]} material={m.lavender}>
        <planeGeometry args={[w * 0.8, h * 0.34]} />
      </mesh>
      <mesh position={[-w * 0.2, -h * 0.34, 0.002]} material={m.lilac}>
        <planeGeometry args={[w * 0.38, h * 0.1]} />
      </mesh>
      <mesh position={[w * 0.22, -h * 0.34, 0.002]} material={m.lavender}>
        <planeGeometry args={[w * 0.32, h * 0.1]} />
      </mesh>
    </group>
  )
}

function Laptop() {
  const m = useMaterials()
  return (
    <group>
      <RoundedBox args={[2.4, 0.08, 1.6]} radius={0.04} smoothness={3} castShadow material={m.porcelain} />
      <mesh position={[0, 0.045, 0.25]} rotation-x={-Math.PI / 2} material={m.lavender}>
        <planeGeometry args={[1.9, 0.75]} />
      </mesh>
      <group position={[0, 0.04, -0.78]} rotation-x={-0.28}>
        <RoundedBox args={[2.4, 1.55, 0.06]} radius={0.04} smoothness={3} position={[0, 0.78, 0]} castShadow material={m.graphite} />
        <group position={[0, 0.78, 0.031]}>
          <Screen w={2.22} h={1.38} accent />
        </group>
      </group>
    </group>
  )
}

function Phone() {
  const m = useMaterials()
  return (
    <group>
      <RoundedBox args={[0.62, 1.28, 0.07]} radius={0.08} smoothness={4} castShadow material={m.ink} />
      <group position={[0, 0, 0.036]}>
        <Screen w={0.54} h={1.18} accent />
      </group>
    </group>
  )
}

function Tablet() {
  const m = useMaterials()
  return (
    <group>
      <RoundedBox args={[1.25, 1.65, 0.06]} radius={0.07} smoothness={4} castShadow material={m.porcelain} />
      <group position={[0, 0, 0.031]}>
        <Screen w={1.13} h={1.53} />
      </group>
    </group>
  )
}

function Constellation({ progress, reducedMotion }: Pick<SceneProps, 'progress' | 'reducedMotion'>) {
  const m = useMaterials()
  const group = useRef<THREE.Group>(null)
  useFrame((state, delta) => {
    if (!group.current) return
    const t = reducedMotion ? 0 : state.clock.elapsedTime
    group.current.rotation.y = THREE.MathUtils.damp(group.current.rotation.y, Math.sin(t * 0.15) * 0.15 - progress.current * 0.5, 2, delta)
  })
  const speed = reducedMotion ? 0 : 1
  return (
    <group ref={group}>
      <mesh position={[0, -1.25, 0]} receiveShadow material={m.porcelain}>
        <cylinderGeometry args={[2.7, 2.8, 0.18, 96]} />
      </mesh>
      <mesh position={[0, -1.15, 0]} rotation-x={-Math.PI / 2} material={m.lavender}>
        <ringGeometry args={[2.2, 2.24, 96]} />
      </mesh>
      <Float speed={speed * 1.2} rotationIntensity={0.15} floatIntensity={0.4}>
        <group position={[-0.2, -0.35, -0.2]} rotation={[0.1, 0.35, 0]} scale={0.95}>
          <Laptop />
        </group>
      </Float>
      <Float speed={speed * 1.6} rotationIntensity={0.3} floatIntensity={0.6}>
        <group position={[1.85, 0.25, 0.75]} rotation={[0.05, -0.45, 0.06]}>
          <Phone />
        </group>
      </Float>
      <Float speed={speed * 1.4} rotationIntensity={0.25} floatIntensity={0.5}>
        <group position={[-2.05, 0.35, 0.6]} rotation={[0.04, 0.55, -0.05]} scale={0.9}>
          <Tablet />
        </group>
      </Float>
      <Float speed={speed * 2} floatIntensity={1}>
        <mesh position={[1.2, 1.45, -0.6]} castShadow material={m.accent}>
          <icosahedronGeometry args={[0.18, 1]} />
        </mesh>
      </Float>
    </group>
  )
}

export default function ProductsScene({ frameloop, quality, progress, reducedMotion }: SceneProps) {
  return (
    <Stage frameloop={frameloop} quality={quality} fov={34} label="Floating abstract laptop, tablet and phone representing Tavqen products">
      <ResponsiveCamera base={8.5} narrow={12} y={1.4} lookAt={[0, -0.1, 0]} />
      <Parallax reducedMotion={reducedMotion} strength={0.16}>
        <Constellation progress={progress} reducedMotion={reducedMotion} />
      </Parallax>
      <SoftShadow quality={quality} y={-1.36} opacity={0.22} scale={9} />
    </Stage>
  )
}
