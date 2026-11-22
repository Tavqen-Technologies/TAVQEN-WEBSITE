import { RoundedBox } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef, useState } from 'react'
import * as THREE from 'three'

import { Parallax, ResponsiveCamera, SoftShadow, Stage, useMaterials, type SceneProps } from '../common'

/**
 * WHAT WE BUILD — "Capability lattice".
 * Eight modules (one per discipline) sit on an isometric lattice, joined by
 * fine conduits. Signals travel along the conduits, showing how capabilities
 * connect. Modules rise on hover; scroll rotates the lattice.
 */
const NODES: { p: [number, number, number]; s: number; mat: 'porcelain' | 'lavender' | 'accent' | 'ink' }[] = [
  { p: [0, 0, 0], s: 0.9, mat: 'accent' },
  { p: [-1.6, -0.2, 0.6], s: 0.62, mat: 'porcelain' },
  { p: [1.6, 0.25, 0.4], s: 0.7, mat: 'porcelain' },
  { p: [-0.7, 0.9, -1.3], s: 0.5, mat: 'lavender' },
  { p: [0.9, -0.6, 1.5], s: 0.55, mat: 'lavender' },
  { p: [-2.1, 0.7, -0.9], s: 0.42, mat: 'ink' },
  { p: [2.3, -0.4, -1.1], s: 0.5, mat: 'porcelain' },
  { p: [0.4, 1.3, 0.9], s: 0.4, mat: 'porcelain' },
]
const EDGES: [number, number][] = [
  [0, 1], [0, 2], [0, 3], [0, 4], [1, 5], [2, 6], [3, 5], [4, 2], [7, 0], [7, 3], [6, 4], [1, 4],
]

function Conduit({ a, b, offset, reducedMotion }: { a: THREE.Vector3; b: THREE.Vector3; offset: number; reducedMotion: boolean }) {
  const m = useMaterials()
  const pulse = useRef<THREE.Mesh>(null)
  const { curve, geometry } = useMemo(() => {
    const mid = a.clone().add(b).multiplyScalar(0.5)
    mid.y += 0.35
    const c = new THREE.QuadraticBezierCurve3(a, mid, b)
    return { curve: c, geometry: new THREE.TubeGeometry(c, 40, 0.012, 6, false) }
  }, [a, b])
  useFrame((state) => {
    if (!pulse.current) return
    const t = reducedMotion ? 0.5 : (state.clock.elapsedTime * 0.28 + offset) % 1
    pulse.current.position.copy(curve.getPointAt(t))
    const s = Math.sin(t * Math.PI)
    pulse.current.scale.setScalar(0.4 + s * 0.6)
  })
  return (
    <>
      <mesh geometry={geometry} material={m.line} />
      <mesh ref={pulse} material={m.glow}>
        <sphereGeometry args={[0.045, 16, 16]} />
      </mesh>
    </>
  )
}

function Lattice({ progress, reducedMotion }: Pick<SceneProps, 'progress' | 'reducedMotion'>) {
  const m = useMaterials()
  const group = useRef<THREE.Group>(null)
  const nodes = useRef<(THREE.Mesh | null)[]>([])
  const [hovered, setHovered] = useState<number | null>(null)
  const vecs = useMemo(() => NODES.map((n) => new THREE.Vector3(...n.p)), [])

  useFrame((state, delta) => {
    const t = reducedMotion ? 0 : state.clock.elapsedTime
    if (group.current) {
      group.current.rotation.y = THREE.MathUtils.damp(group.current.rotation.y, -0.4 + t * 0.05 + progress.current * 1.2, 2, delta)
    }
    nodes.current.forEach((mesh, i) => {
      if (!mesh) return
      const lift = hovered === i ? 0.25 : 0
      mesh.position.y = THREE.MathUtils.damp(mesh.position.y, NODES[i].p[1] + lift + Math.sin(t * 0.7 + i) * 0.05, 5, delta)
      mesh.rotation.y = THREE.MathUtils.damp(mesh.rotation.y, hovered === i ? Math.PI / 4 : 0, 4, delta)
    })
  })

  return (
    <group ref={group}>
      {NODES.map((n, i) => (
        <RoundedBox
          key={i}
          ref={(el) => {
            nodes.current[i] = el
          }}
          position={n.p}
          args={[n.s, n.s, n.s]}
          radius={n.s * 0.14}
          smoothness={4}
          castShadow
          material={hovered === i && n.mat !== 'accent' ? m.lilac : m[n.mat]}
          onPointerOver={(e) => {
            e.stopPropagation()
            setHovered(i)
          }}
          onPointerOut={() => setHovered((h) => (h === i ? null : h))}
        />
      ))}
      {EDGES.map(([a, b], i) => (
        <Conduit key={i} a={vecs[a]} b={vecs[b]} offset={i * 0.13} reducedMotion={reducedMotion} />
      ))}
    </group>
  )
}

export default function BuildScene({ frameloop, quality, progress, reducedMotion }: SceneProps) {
  return (
    <Stage frameloop={frameloop} quality={quality} fov={32} label="Connected geometric modules representing Tavqen's development capabilities">
      <ResponsiveCamera base={9} narrow={12.5} y={2.2} />
      <Parallax reducedMotion={reducedMotion} strength={0.15}>
        <Lattice progress={progress} reducedMotion={reducedMotion} />
      </Parallax>
      <SoftShadow quality={quality} y={-1.25} scale={12} opacity={0.25} />
    </Stage>
  )
}
