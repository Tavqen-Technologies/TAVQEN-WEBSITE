import { RoundedBox } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import * as THREE from 'three'

import { Parallax, ResponsiveCamera, SoftShadow, Stage, useMaterials, type SceneProps } from '../common'

/**
 * HOME — "The Tavqen Monolith".
 * Nine rounded slabs stacked into a tower that twists and breathes, like a
 * sculpture being turned by hand. A single accent slab marks the brand; an
 * accent sphere orbits on a thin chrome ring. Scroll increases the twist and
 * lowers the camera, pointer tilts the whole sculpture.
 */
const SLABS = 9

function Monolith({ progress, reducedMotion }: Pick<SceneProps, 'progress' | 'reducedMotion'>) {
  const m = useMaterials()
  const slabs = useRef<(THREE.Mesh | null)[]>([])
  const orbit = useRef<THREE.Group>(null)
  const tower = useRef<THREE.Group>(null)

  useFrame((state, delta) => {
    const t = reducedMotion ? 0.6 : state.clock.elapsedTime
    const p = progress.current
    const twist = 0.16 + p * 0.22
    slabs.current.forEach((mesh, i) => {
      if (!mesh) return
      const phase = i / (SLABS - 1)
      const target = phase * twist * SLABS * 0.9 + Math.sin(t * 0.55 + i * 0.45) * 0.12
      mesh.rotation.y = THREE.MathUtils.damp(mesh.rotation.y, target, 3, delta)
      mesh.position.y = (i - (SLABS - 1) / 2) * 0.36 + Math.sin(t * 0.8 + i * 0.6) * 0.012
    })
    if (tower.current) {
      tower.current.rotation.y = THREE.MathUtils.damp(tower.current.rotation.y, (reducedMotion ? 0 : t * 0.08) - p * 0.6, 2, delta)
      tower.current.position.y = THREE.MathUtils.damp(tower.current.position.y, p * 0.5, 3, delta)
    }
    if (orbit.current) {
      orbit.current.rotation.y = reducedMotion ? 1.2 : t * 0.35
      orbit.current.rotation.z = 0.28 + Math.sin(t * 0.3) * 0.04
    }
  })

  return (
    <group ref={tower}>
      {Array.from({ length: SLABS }).map((_, i) => {
        const isAccent = i === 6
        const isInk = i === 2
        const w = 1.7 - Math.abs(i - 4) * 0.06
        return (
          <RoundedBox
            key={i}
            ref={(el) => {
              slabs.current[i] = el
            }}
            args={[w, 0.3, w * 0.62]}
            radius={0.08}
            smoothness={4}
            castShadow
            receiveShadow
            material={isAccent ? m.accent : isInk ? m.ink : i % 3 === 0 ? m.lavender : m.porcelain}
          />
        )
      })}
      <group ref={orbit}>
        <mesh rotation-x={Math.PI / 2} material={m.chrome}>
          <torusGeometry args={[2.05, 0.008, 8, 160]} />
        </mesh>
        <mesh position={[2.05, 0, 0]} castShadow material={m.accent}>
          <sphereGeometry args={[0.16, 48, 48]} />
        </mesh>
        <mesh position={[-2.05, 0, 0]} material={m.porcelain}>
          <sphereGeometry args={[0.07, 32, 32]} />
        </mesh>
      </group>
    </group>
  )
}

export default function HomeScene({ frameloop, quality, progress, reducedMotion }: SceneProps) {
  return (
    <Stage frameloop={frameloop} quality={quality} label="Abstract sculpture of twisting stacked slabs representing the Tavqen brand">
      <ResponsiveCamera base={8.2} narrow={11} y={0.9} />
      <Parallax reducedMotion={reducedMotion} strength={0.22}>
        <group rotation={[0.08, -0.5, 0]}>
          <Monolith progress={progress} reducedMotion={reducedMotion} />
        </group>
      </Parallax>
      <SoftShadow quality={quality} y={-1.95} opacity={0.32} />
    </Stage>
  )
}
