import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'

import { Parallax, ResponsiveCamera, SoftShadow, Stage, useMaterials, type SceneProps } from '../common'

/**
 * CONTACT — "Signal".
 * Two forms — you and us — sit apart on a quiet plane. A fine arc connects
 * them and a pulse travels across it; each arrival sends a soft ripple
 * outward. Minimal, calm, about a single connection.
 */
const RIPPLES = 3

function Ripples({ origin, phase, reducedMotion }: { origin: [number, number, number]; phase: number; reducedMotion: boolean }) {
  const refs = useRef<(THREE.Mesh | null)[]>([])
  const mats = useMemo(
    () => Array.from({ length: RIPPLES }, () => new THREE.MeshBasicMaterial({ color: '#7354d8', transparent: true, opacity: 0.3, depthWrite: false })),
    [],
  )
  useFrame((state) => {
    const t = reducedMotion ? 0.3 : state.clock.elapsedTime * 0.35 + phase
    refs.current.forEach((mesh, i) => {
      if (!mesh) return
      const k = (t + i / RIPPLES) % 1
      mesh.scale.setScalar(0.4 + k * 2.2)
      mats[i].opacity = (1 - k) * 0.28
    })
  })
  return (
    <group position={origin}>
      {mats.map((mat, i) => (
        <mesh
          key={i}
          ref={(el) => {
            refs.current[i] = el
          }}
          rotation-x={-Math.PI / 2}
          material={mat}
        >
          <ringGeometry args={[0.48, 0.5, 96]} />
        </mesh>
      ))}
    </group>
  )
}

function Connection({ progress, reducedMotion }: Pick<SceneProps, 'progress' | 'reducedMotion'>) {
  const m = useMaterials()
  const pulse = useRef<THREE.Mesh>(null)
  const trail = useRef<THREE.Mesh>(null)
  const left = useRef<THREE.Group>(null)
  const right = useRef<THREE.Group>(null)

  const { curve, tube } = useMemo(() => {
    const c = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-2.2, -0.45, 0),
      new THREE.Vector3(-1, 1.0, -0.4),
      new THREE.Vector3(1, 1.0, -0.4),
      new THREE.Vector3(2.2, -0.45, 0),
    ])
    return { curve: c, tube: new THREE.TubeGeometry(c, 120, 0.01, 8, false) }
  }, [])

  useFrame((state, delta) => {
    const t = reducedMotion ? 0.5 : state.clock.elapsedTime
    const k = reducedMotion ? 0.5 : (Math.sin(t * 0.6 - Math.PI / 2) + 1) / 2
    if (pulse.current) pulse.current.position.copy(curve.getPointAt(k))
    if (trail.current) trail.current.position.copy(curve.getPointAt(Math.max(0, Math.min(1, k - 0.04))))
    const lean = progress.current * 0.4
    if (left.current) {
      left.current.position.y = -0.9 + Math.sin(t * 0.9) * 0.05
      left.current.rotation.y = THREE.MathUtils.damp(left.current.rotation.y, t * 0.3 + lean, 3, delta)
    }
    if (right.current) {
      right.current.position.y = -0.9 + Math.sin(t * 0.9 + 1.4) * 0.05
      right.current.rotation.y = THREE.MathUtils.damp(right.current.rotation.y, -t * 0.3 - lean, 3, delta)
    }
  })

  return (
    <group>
      <mesh geometry={tube} material={m.lilac} />
      <mesh ref={pulse} material={m.glow}>
        <sphereGeometry args={[0.07, 24, 24]} />
      </mesh>
      <mesh ref={trail}>
        <sphereGeometry args={[0.045, 16, 16]} />
        <meshBasicMaterial color="#b9a8f2" transparent opacity={0.6} />
      </mesh>
      <group ref={left} position={[-2.2, -0.9, 0]}>
        <mesh castShadow material={m.porcelain}>
          <sphereGeometry args={[0.5, 64, 64]} />
        </mesh>
        <mesh position={[0, 0, 0]} rotation-x={Math.PI / 2} material={m.lavender}>
          <torusGeometry args={[0.72, 0.012, 8, 96]} />
        </mesh>
      </group>
      <group ref={right} position={[2.2, -0.9, 0]}>
        <mesh castShadow material={m.accent}>
          <octahedronGeometry args={[0.55, 0]} />
        </mesh>
        <mesh rotation-x={Math.PI / 2} material={m.lavender}>
          <torusGeometry args={[0.78, 0.012, 8, 96]} />
        </mesh>
      </group>
      <Ripples origin={[-2.2, -1.45, 0]} phase={0} reducedMotion={reducedMotion} />
      <Ripples origin={[2.2, -1.45, 0]} phase={0.5} reducedMotion={reducedMotion} />
    </group>
  )
}

export default function ContactScene({ frameloop, quality, progress, reducedMotion }: SceneProps) {
  return (
    <Stage frameloop={frameloop} quality={quality} fov={33} label="Two forms connected by an arc with a travelling pulse, representing connection">
      <ResponsiveCamera base={8.6} narrow={13} y={1.5} lookAt={[0, -0.2, 0]} />
      <Parallax reducedMotion={reducedMotion} strength={0.14}>
        <Connection progress={progress} reducedMotion={reducedMotion} />
      </Parallax>
      <SoftShadow quality={quality} y={-1.46} opacity={0.22} scale={12} />
    </Stage>
  )
}
