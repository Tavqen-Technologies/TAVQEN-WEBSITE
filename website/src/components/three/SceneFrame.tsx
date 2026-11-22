import { Component, Suspense, lazy, useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react'

import { hasWebGL, useInView, useIsMobile, usePageVisible, useReducedMotion, useScrollProgress } from '../../lib/hooks'
import type { SceneProps } from './common'
import { SceneFallback } from './fallbacks'

export type SceneName = 'home' | 'build' | 'products' | 'projects' | 'about' | 'careers' | 'contact'

/** Each scene is its own dynamically imported chunk. */
const SCENES: Record<SceneName, React.LazyExoticComponent<ComponentType<SceneProps>>> = {
  home: lazy(() => import('./scenes/HomeScene')),
  build: lazy(() => import('./scenes/BuildScene')),
  products: lazy(() => import('./scenes/ProductsScene')),
  projects: lazy(() => import('./scenes/ProjectsScene')),
  about: lazy(() => import('./scenes/AboutScene')),
  careers: lazy(() => import('./scenes/CareersScene')),
  contact: lazy(() => import('./scenes/ContactScene')),
}

class SceneErrorBoundary extends Component<{ fallback: ReactNode; children: ReactNode; onError: () => void }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: unknown) {
    this.props.onError()
    if (import.meta.env.DEV) console.warn('3D scene failed, showing static fallback.', error)
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

function forceFallback(): boolean {
  if (typeof window === 'undefined') return true
  const q = new URLSearchParams(window.location.search)
  return q.get('webgl') === '0' || (window as unknown as { __TAVQEN_NO_WEBGL__?: boolean }).__TAVQEN_NO_WEBGL__ === true
}

/**
 * Defers WebGL until the page has loaded and the main thread is idle, so the
 * text content paints first (protects LCP / TBT). On low-power devices the
 * scene waits for the first interaction (or a few seconds) — the static
 * composition is shown meanwhile.
 */
function useDeferredReady(lowPower: boolean): boolean {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    if (ready) return
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void }
    const cleanups: (() => void)[] = []
    const go = () => setReady(true)
    const afterLoad = () => {
      if (lowPower) {
        const events = ['pointerdown', 'touchstart', 'scroll', 'keydown'] as const
        events.forEach((e) => window.addEventListener(e, go, { once: true, passive: true }))
        const t = window.setTimeout(go, 5000)
        cleanups.push(() => {
          events.forEach((e) => window.removeEventListener(e, go))
          window.clearTimeout(t)
        })
      } else if (w.requestIdleCallback) {
        const id = w.requestIdleCallback(go, { timeout: 1500 })
        cleanups.push(() => w.cancelIdleCallback?.(id))
      } else {
        const t = window.setTimeout(go, 300)
        cleanups.push(() => window.clearTimeout(t))
      }
    }
    if (document.readyState === 'complete') afterLoad()
    else {
      window.addEventListener('load', afterLoad, { once: true })
      cleanups.push(() => window.removeEventListener('load', afterLoad))
    }
    return () => cleanups.forEach((c) => c())
  }, [lowPower, ready])
  return ready
}

/**
 * Hosts a page's 3D scene:
 *  - lazy-loads the scene chunk only once near the viewport and idle;
 *  - pauses rendering when offscreen or the tab is hidden;
 *  - lowers quality on small/low-power devices;
 *  - renders a static composition when WebGL is unavailable, disabled
 *    (?webgl=0), or the scene throws. Content never depends on it.
 */
export function SceneFrame({ name, className = '' }: { name: SceneName; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, '200px')
  const visible = usePageVisible()
  const reducedMotion = useReducedMotion()
  const mobile = useIsMobile()
  const progress = useScrollProgress(ref)
  const lowPower =
    mobile ||
    (typeof navigator !== 'undefined' && (navigator.hardwareConcurrency ?? 8) <= 4) ||
    (typeof navigator !== 'undefined' && ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) <= 4)
  const idle = useDeferredReady(lowPower)
  const [supported] = useState(() => !forceFallback() && hasWebGL())
  const [failed, setFailed] = useState(false)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    if (inView && idle && supported) setMounted(true)
  }, [inView, idle, supported])

  const quality = lowPower ? 'low' : 'high'
  const frameloop: SceneProps['frameloop'] = !inView || !visible ? 'never' : reducedMotion ? 'demand' : 'always'
  const Scene = SCENES[name]
  const useWebGL = supported && !failed
  const fallback = <SceneFallback name={name} />

  return (
    <div
      ref={ref}
      className={`${/\b(absolute|fixed)\b/.test(className) ? '' : 'relative'} ${className}`}
      data-testid={`scene-${name}`}
      data-scene-state={useWebGL ? (mounted ? 'webgl' : 'pending') : 'fallback'}
    >
      {(!useWebGL || !mounted) && <div className="absolute inset-0">{fallback}</div>}
      {useWebGL && mounted && (
        <SceneErrorBoundary fallback={<div className="absolute inset-0">{fallback}</div>} onError={() => setFailed(true)}>
          <Suspense fallback={<div className="absolute inset-0">{fallback}</div>}>
            <div className="absolute inset-0 animate-[sceneIn_1.2s_var(--ease-out-expo)_both]">
              <Scene frameloop={frameloop} quality={quality} progress={progress} reducedMotion={reducedMotion} />
            </div>
          </Suspense>
        </SceneErrorBoundary>
      )}
    </div>
  )
}
