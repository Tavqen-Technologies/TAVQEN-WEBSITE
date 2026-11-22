import { useFrame, useThree } from '@react-three/fiber'
import { useRef, useState } from 'react'
import * as THREE from 'three'

import { SoftShadow, Stage, useMaterials, type SceneProps } from '../common'

/**
 * PROJECTS — "Architectural gallery".
 * A colonnade of portal frames recedes along a gentle curve, each framing a
 * suspended canvas. Scrolling dollies the camera through the gallery; hovering
 * a canvas turns it toward the viewer.
 */
const FRAMES = 7

function Portal({ index, reducedMotion }: { index: number; reducedMotion: boolean }) {
  const m = useMaterials()
  const panel = useRef<THREE.Group>(null)
  const [hover, setHover] = useState(false)
  const h = index % 2 === 0 ? 2.6 : 2.2
  const w = 1.5
  const side = index % 2 === 0 ? -1 : 1
  const z = -index * 1.9
  const x = side * 1.15 + Math.sin(index * 0.7) * 0.25
  const panelMat = index === 2 ? m.accent : index % 3 === 0 ? m.lavender : m.porcelain

  useFrame((state, delta) => {
    if (!panel.current) return
    const t = reducedMotion ? 0 : state.clock.elapsedTime
    const targetY = (hover ? -side * 0.55 : -side * 0.3) + Math.sin(t * 0.5 + index) * 0.04
    panel.current.rotation.y = THREE.MathUtils.damp(panel.current.rotation.y, targetY, 4, delta)
    panel.current.position.y = THREE.MathUtils.damp(panel.current.position.y, h / 2 - 0.15 + (hover ? 0.08 : 0) + Math.sin(t * 0.6 + index) * 0.03, 4, delta)
  })

  return (
    <group position={[x, -1.2, z]} rotation-y={-side * 0.35}>
      {/* posts + lintel */}
      <mesh position={[-w / 2, h / 2, 0]} castShadow receiveShadow material={m.porcelain}>
        <boxGeometry args={[0.1, h, 0.22]} />
      </mesh>
      <mesh position={[w / 2, h / 2, 0]} castShadow receiveShadow material={m.porcelain}>
        <boxGeometry args={[0.1, h, 0.22]} />
      </mesh>
      <mesh position={[0, h + 0.05, 0]} castShadow material={index === 0 ? m.ink : m.porcelain}>
        <boxGeometry args={[w + 0.1, 0.1, 0.22]} />
      </mesh>
      <group ref={panel} position={[0, h / 2, 0]}>
        <mesh
          castShadow
          material={panelMat}
          onPointerOver={(e) => {
            e.stopPropagation()
            setHover(true)
          }}
          onPointerOut={() => setHover(false)}
        >
          <boxGeometry args={[w * 0.7, h * 0.55, 0.035]} />
        </mesh>
      </group>
    </group>
  )
}

function Rig({ progress, reducedMotion }: Pick<SceneProps, 'progress' | 'reducedMotion'>) {
  const { camera, size } = useThree()
  const narrow = size.width / Math.max(1, size.height) < 0.9
  useFrame((state, delta) => {
    const p = progress.current
    const baseZ = narrow ? 9 : 6.4
    const tz = baseZ - p * 6
    camera.position.z = THREE.MathUtils.damp(camera.position.z, tz, 3, delta)
    // On wide screens the camera sits left of the colonnade so the gallery
    // occupies the right of the frame and the headline stays clear.
    const offset = narrow ? 0 : -3.1
    camera.position.x = THREE.MathUtils.damp(camera.position.x, offset + (reducedMotion ? 0 : state.pointer.x * 0.5), 3, delta)
    camera.position.y = THREE.MathUtils.damp(camera.position.y, 1.4 + (reducedMotion ? 0 : state.pointer.y * 0.2), 3, delta)
    camera.lookAt(offset + 0.5, 0.1, camera.position.z - 7)
  })
  return null
}

export default function ProjectsScene({ frameloop, quality, progress, reducedMotion }: SceneProps) {
  return (
    <Stage frameloop={frameloop} quality={quality} fov={42} label="A gallery of architectural frames displaying suspended canvases">
      {/* Fog matches the page canvas so the colonnade dissolves into the page. */}
      <fog attach="fog" args={['#fafaf8', 9, 22]} />
      <Rig progress={progress} reducedMotion={reducedMotion} />
      <group position={[0, 0, -1.5]}>
        {Array.from({ length: FRAMES }).map((_, i) => (
          <Portal key={i} index={i} reducedMotion={reducedMotion} />
        ))}
      </group>
      <group position={[0, 0, -6]}>
        <SoftShadow quality={quality} y={-1.18} scale={20} opacity={0.2} />
      </group>
    </Stage>
  )
}
