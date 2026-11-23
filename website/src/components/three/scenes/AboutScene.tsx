import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import * as THREE from 'three'

import { FitCamera, Parallax, SoftShadow, Stage, ease, useMaterials, type SceneProps } from '../common'
import { discGeometry, useGeometries, useGeometry } from '../geometry'
import { MARK_PARTS, MARK_SCALE, extrudeMarkPart } from '../models/mark'

/**
 * ABOUT — "Assembly".
 * The Tavqen TQ symbol, extruded from the exact logo geometry, made of four
 * distinct parts — each a different material, like the disciplines and people
 * on a team. The parts drift apart, each showing its own form, then come
 * together into one mark above a white-and-silver plinth. Scroll holds the
 * mark assembled; the pointer turns it gently.
 */
const SPREAD: { pos: [number, number, number]; rot: [number, number, number] }[] = [
  { pos: [0, 0.15, -0.9], rot: [0.12, 0.5, 0] }, // ring — pulled back
  { pos: [-1.0, 0.25, 0.35], rot: [0.1, -0.5, 0.18] }, // arc — left
  { pos: [0.75, 0.65, 0.55], rot: [-0.18, 0.4, -0.1] }, // T — up/right
  { pos: [1.05, -0.15, 0.9], rot: [0.2, -0.3, 0.25] }, // tail — forward/right
]

function Mark({ progress, reducedMotion, quality }: Pick<SceneProps, 'progress' | 'reducedMotion' | 'quality'>) {
  const m = useMaterials()
  const group = useRef<THREE.Group>(null)
  const parts = useRef<(THREE.Mesh | null)[]>([])
  const geometries = useGeometries(() => MARK_PARTS.map((p) => extrudeMarkPart(p.part, p.depth, quality === 'high' ? 28 : 16)), [quality])

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime
    // 0 = spread, 1 = assembled. Holds assembled most of the cycle; scroll forces assembly.
    const cycle = reducedMotion ? 1 : THREE.MathUtils.smoothstep(Math.sin(t * 0.32 + 1.2), -0.55, 0.15)
    const together = Math.min(1, cycle + progress.current * 1.6)
    parts.current.forEach((mesh, i) => {
      if (!mesh) return
      const s = SPREAD[i]
      const k = 1 - together
      const bob = reducedMotion ? 0 : Math.sin(t * 0.9 + i * 1.7) * 0.04 * k
      mesh.position.x = ease(mesh.position.x, s.pos[0] * k, 3, delta, reducedMotion)
      mesh.position.y = ease(mesh.position.y, s.pos[1] * k + bob, 3, delta, reducedMotion)
      mesh.position.z = ease(mesh.position.z, MARK_PARTS[i].z * MARK_SCALE + s.pos[2] * k, 3, delta, reducedMotion)
      mesh.rotation.x = ease(mesh.rotation.x, s.rot[0] * k, 3, delta, reducedMotion)
      mesh.rotation.y = ease(mesh.rotation.y, s.rot[1] * k, 3, delta, reducedMotion)
      mesh.rotation.z = ease(mesh.rotation.z, s.rot[2] * k, 3, delta, reducedMotion)
    })
    if (group.current) {
      const turn = reducedMotion ? -0.3 : -0.24 + Math.sin(t * 0.3) * 0.28
      group.current.rotation.y = ease(group.current.rotation.y, turn - progress.current * 0.4, 2.5, delta, reducedMotion)
      group.current.position.y = ease(group.current.position.y, 1.72 + (reducedMotion ? 0 : Math.sin(t * 0.7) * 0.05), 3, delta, reducedMotion)
    }
  })

  return (
    <group ref={group} position-y={1.72} scale={0.72}>
      {MARK_PARTS.map((p, i) => (
        <mesh
          key={p.part}
          ref={(el) => {
            parts.current[i] = el
          }}
          geometry={geometries[i]}
          position-z={p.z * MARK_SCALE}
          material={m[p.mat]}
          castShadow
          receiveShadow
        />
      ))}
    </group>
  )
}

function Plinth({ quality }: { quality: SceneProps['quality'] }) {
  const m = useMaterials()
  const seg = quality === 'high' ? 128 : 72
  const base = useGeometry(() => discGeometry(1.85, 0.16, 0.06, seg), [seg])
  const top = useGeometry(() => discGeometry(1.62, 0.08, 0.04, seg), [seg])
  return (
    <group position-y={-0.24}>
      <mesh geometry={base} material={m.brushed} castShadow receiveShadow />
      <mesh geometry={top} position-y={0.16} material={m.matte} receiveShadow />
      <mesh position-y={0.2408} rotation-x={-Math.PI / 2} material={m.inlay}>
        <ringGeometry args={[1.38, 1.392, seg]} />
      </mesh>
    </group>
  )
}

export default function AboutScene({ frameloop, quality, progress, reducedMotion }: SceneProps) {
  return (
    <Stage
      frameloop={frameloop}
      quality={quality}
      fov={30}
      shadowExtent={4}
      label="The four parts of the Tavqen TQ symbol coming together above a white plinth, representing collaboration"
    >
      <FitCamera width={4.8} height={4.0} target={[0, 1.45, 0]} pitch={0.2} margin={1.04} />
      <Parallax reducedMotion={reducedMotion} strength={0.18}>
        <Plinth quality={quality} />
        <Mark progress={progress} reducedMotion={reducedMotion} quality={quality} />
        <SoftShadow quality={quality} y={0.002} scale={3.4} opacity={0.42} blur={2.6} far={3} />
      </Parallax>
      <SoftShadow quality={quality} y={-0.24} scale={5.5} opacity={0.22} blur={2.6} far={0.6} frames={1} />
    </Stage>
  )
}
