import { RoundedBox } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import * as THREE from 'three'

import { Parallax, ResponsiveCamera, SoftShadow, Stage, useMaterials, type SceneProps } from '../common'

/**
 * ABOUT — "Collaborative composition".
 * Six different forms — each with its own shape and material, like the people
 * and ideas on a team — orbit a shared centre and periodically gather into a
 * balanced cluster before drifting apart again.
 */
type Form = 'sphere' | 'box' | 'cone' | 'torus' | 'capsule' | 'cylinder'
const MEMBERS: { form: Form; mat: 'porcelain' | 'lavender' | 'accent' | 'ink' | 'lilac'; r: number; home: [number, number, number] }[] = [
  { form: 'sphere', mat: 'accent', r: 2.1, home: [0, 0.15, 0] },
  { form: 'box', mat: 'porcelain', r: 2.4, home: [-0.62, -0.42, 0.1] },
  { form: 'cone', mat: 'ink', r: 2.0, home: [0.6, -0.4, 0.15] },
  { form: 'torus', mat: 'lavender', r: 2.6, home: [0.05, 0.85, -0.2] },
  { form: 'capsule', mat: 'porcelain', r: 2.2, home: [-0.55, 0.55, -0.35] },
  { form: 'cylinder', mat: 'lilac', r: 2.5, home: [0.62, 0.42, -0.3] },
]

function Shape({ form, material }: { form: Form; material: THREE.Material }) {
  switch (form) {
    case 'sphere':
      return (
        <mesh castShadow material={material}>
          <sphereGeometry args={[0.42, 64, 64]} />
        </mesh>
      )
    case 'box':
      return <RoundedBox args={[0.62, 0.62, 0.62]} radius={0.09} smoothness={4} castShadow material={material} />
    case 'cone':
      return (
        <mesh castShadow material={material}>
          <coneGeometry args={[0.36, 0.7, 64]} />
        </mesh>
      )
    case 'torus':
      return (
        <mesh castShadow material={material}>
          <torusGeometry args={[0.3, 0.11, 32, 96]} />
        </mesh>
      )
    case 'capsule':
      return (
        <mesh castShadow material={material}>
          <capsuleGeometry args={[0.18, 0.42, 16, 32]} />
        </mesh>
      )
    default:
      return (
        <mesh castShadow material={material}>
          <cylinderGeometry args={[0.26, 0.26, 0.5, 64]} />
        </mesh>
      )
  }
}

function Composition({ progress, reducedMotion }: Pick<SceneProps, 'progress' | 'reducedMotion'>) {
  const m = useMaterials()
  const refs = useRef<(THREE.Group | null)[]>([])
  const root = useRef<THREE.Group>(null)

  useFrame((state, delta) => {
    const t = reducedMotion ? 0 : state.clock.elapsedTime
    // 0 = spread out, 1 = gathered. Cycles slowly; scroll biases toward gathered.
    const cycle = reducedMotion ? 1 : (Math.sin(t * 0.35) + 1) / 2
    const gather = Math.min(1, cycle * 0.85 + progress.current * 0.8)
    refs.current.forEach((g, i) => {
      if (!g) return
      const mem = MEMBERS[i]
      const a = t * 0.25 + (i / MEMBERS.length) * Math.PI * 2
      const ox = Math.cos(a) * mem.r
      const oz = Math.sin(a) * mem.r * 0.6
      const oy = Math.sin(a * 1.3 + i) * 0.6
      g.position.x = THREE.MathUtils.damp(g.position.x, THREE.MathUtils.lerp(ox, mem.home[0], gather), 3, delta)
      g.position.y = THREE.MathUtils.damp(g.position.y, THREE.MathUtils.lerp(oy, mem.home[1], gather), 3, delta)
      g.position.z = THREE.MathUtils.damp(g.position.z, THREE.MathUtils.lerp(oz, mem.home[2], gather), 3, delta)
      g.rotation.x += delta * 0.2 * (1 - gather)
      g.rotation.y += delta * (0.3 + i * 0.05)
    })
    if (root.current) root.current.rotation.y = t * 0.06
  })

  return (
    <group ref={root}>
      {MEMBERS.map((mem, i) => (
        <group
          key={i}
          ref={(el) => {
            refs.current[i] = el
          }}
          position={mem.home}
        >
          <Shape form={mem.form} material={m[mem.mat]} />
        </group>
      ))}
    </group>
  )
}

export default function AboutScene({ frameloop, quality, progress, reducedMotion }: SceneProps) {
  return (
    <Stage frameloop={frameloop} quality={quality} label="Different geometric forms gathering into a balanced cluster, representing collaboration">
      <ResponsiveCamera base={8} narrow={11} y={0.5} />
      <Parallax reducedMotion={reducedMotion} strength={0.2}>
        <Composition progress={progress} reducedMotion={reducedMotion} />
      </Parallax>
      <SoftShadow quality={quality} y={-1.8} opacity={0.25} />
    </Stage>
  )
}
