import { useGLTF } from '@react-three/drei'
import { Component, Suspense, useEffect, useMemo, type ReactNode } from 'react'
import * as THREE from 'three'

/**
 * Pre-built, licence-verified models stored locally under /public/models
 * (see docs/3D_ASSET_CREDITS.md). Each is loaded only by the scene that uses
 * it, never preloaded globally, and a missing or failed file simply leaves
 * the rest of the scene intact.
 */
export const ASSETS = {
  /** Poly Haven "Gaming Console" by Sean Buckley — CC0. Shell re-finished in matte white. */
  gamingConsole: '/models/gaming-console/gaming-console.gltf',
  /** Poly Haven "Potted Plant 04" by James Ray Cock — CC0. */
  pottedSucculent: '/models/potted-succulent/potted-succulent.gltf',
} as const

type AssetUrl = (typeof ASSETS)[keyof typeof ASSETS]

class AssetBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: unknown) {
    if (import.meta.env.DEV) console.warn('3D asset failed to load; continuing without it.', error)
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

function LoadedModel({ url, tune, ...group }: { url: AssetUrl; tune?: (mesh: THREE.Mesh) => void } & React.JSX.IntrinsicElements['group']) {
  const gltf = useGLTF(url)
  // Clone so the cached original stays pristine; materials are cloned too so tuning never leaks.
  const scene = useMemo(() => {
    const root = gltf.scene.clone(true)
    root.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      mesh.castShadow = true
      mesh.receiveShadow = true
      mesh.material = (mesh.material as THREE.Material).clone()
      tune?.(mesh)
    })
    return root
  }, [gltf, tune])
  useEffect(
    () => () => {
      scene.traverse((o) => {
        const mesh = o as THREE.Mesh
        if (mesh.isMesh) (mesh.material as THREE.Material).dispose()
      })
    },
    [scene],
  )
  // Release the cached GPU resources once the last user of this asset unmounts.
  useEffect(
    () => () => {
      gltf.scene.traverse((o) => {
        const mesh = o as THREE.Mesh
        if (!mesh.isMesh) return
        mesh.geometry.dispose()
        const mat = mesh.material as THREE.MeshStandardMaterial
        ;[mat.map, mat.normalMap, mat.emissiveMap, mat.roughnessMap, mat.metalnessMap, mat.aoMap].forEach((t) => t?.dispose())
        mat.dispose()
      })
      useGLTF.clear(url)
    },
    [gltf, url],
  )
  return <primitive object={scene} {...group} />
}

/**
 * Renders a local glTF asset. Suspends only itself (the surrounding scene
 * keeps rendering while it streams in) and fails silently.
 */
export function Asset(props: { url: AssetUrl; tune?: (mesh: THREE.Mesh) => void } & React.JSX.IntrinsicElements['group']) {
  return (
    <AssetBoundary>
      <Suspense fallback={null}>
        <LoadedModel {...props} />
      </Suspense>
    </AssetBoundary>
  )
}
