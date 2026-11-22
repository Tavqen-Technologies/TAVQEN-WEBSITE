import { RoundedBox } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import * as THREE from 'three'

import { Parallax, ResponsiveCamera, SoftShadow, Stage, useMaterials, type SceneProps } from '../common'

/**
 * CAREERS — "Ascent".
 * A spiral of steps rises from the ground, each a little taller than the
 * last. A small sphere climbs the spiral in a continuous loop, and the final
 * step glows in the brand accent — growth as a path you walk.
 */
const STEPS = 12

function stepPose(i: number) {
  const a = i * 0.52
  const r = 1.55
  return { x: Math.cos(a) * r, z: Math.sin(a) * r, a, h: 0.25 + i * 0.17 }
}

function Spiral({ progress, reducedMotion }: Pick<SceneProps, 'progress' | 'reducedMotion'>) {
  const m = useMaterials()
  const steps = useRef<(THREE.Mesh | null)[]>([])
  const climber = useRef<THREE.Mesh>(null)
  const root = useRef<THREE.Group>(null)

  useFrame((state, delta) => {
    const t = reducedMotion ? 4 : state.clock.elapsedTime
    // Steps grow in sequence on load, then breathe gently.
    steps.current.forEach((mesh, i) => {
      if (!mesh) return
      const grown = THREE.MathUtils.clamp((t * 1.6 - i * 0.18), 0, 1)
      const { h } = stepPose(i)
      const target = h * (reducedMotion ? 1 : grown) * (1 + Math.sin(t * 0.8 + i * 0.5) * 0.015)
      mesh.scale.y = THREE.MathUtils.damp(mesh.scale.y, Math.max(0.001, target / h), 6, delta)
      mesh.position.y = (h * mesh.scale.y) / 2 - 1.4
    })
    if (climber.current) {
      const cycle = reducedMotion ? 0.92 : (t * 0.12) % 1
      const f = cycle * (STEPS - 1)
      const i = Math.floor(f)
      const frac = f - i
      const p0 = stepPose(i)
      const p1 = stepPose(Math.min(STEPS - 1, i + 1))
      const hop = Math.sin(frac * Math.PI) * 0.22
      climber.current.position.set(
        THREE.MathUtils.lerp(p0.x, p1.x, frac),
        THREE.MathUtils.lerp(p0.h, p1.h, frac) - 1.4 + 0.15 + hop,
        THREE.MathUtils.lerp(p0.z, p1.z, frac),
      )
    }
    if (root.current) {
      root.current.rotation.y = THREE.MathUtils.damp(root.current.rotation.y, -t * 0.07 - progress.current * 0.8, 2, delta)
    }
  })

  return (
    <group ref={root}>
      {Array.from({ length: STEPS }).map((_, i) => {
        const { x, z, a, h } = stepPose(i)
        const last = i === STEPS - 1
        return (
          <RoundedBox
            key={i}
            ref={(el) => {
              steps.current[i] = el
            }}
            args={[0.62, h, 0.62]}
            radius={0.05}
            smoothness={3}
            position={[x, h / 2 - 1.4, z]}
            rotation-y={-a}
            castShadow
            receiveShadow
            material={last ? m.accent : i % 4 === 1 ? m.lavender : i === 5 ? m.ink : m.porcelain}
          />
        )
      })}
      <mesh ref={climber} castShadow material={m.accent}>
        <sphereGeometry args={[0.14, 40, 40]} />
      </mesh>
      <mesh position={[0, -1.4, 0]} rotation-x={-Math.PI / 2} material={m.line}>
        <ringGeometry args={[1.0, 1.015, 96]} />
      </mesh>
    </group>
  )
}

export default function CareersScene({ frameloop, quality, progress, reducedMotion }: SceneProps) {
  return (
    <Stage frameloop={frameloop} quality={quality} fov={34} label="A rising spiral of steps with a sphere climbing toward the top, representing growth">
      <ResponsiveCamera base={8.5} narrow={11.5} y={1.6} lookAt={[0, -0.3, 0]} />
      <Parallax reducedMotion={reducedMotion} strength={0.15}>
        <Spiral progress={progress} reducedMotion={reducedMotion} />
      </Parallax>
      <SoftShadow quality={quality} y={-1.41} opacity={0.28} />
    </Stage>
  )
}
