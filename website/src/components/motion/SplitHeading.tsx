import { useGSAP } from '@gsap/react'
import gsap from 'gsap'
import { useRef, type ElementType } from 'react'

import { useReducedMotion } from '../../lib/hooks'

gsap.registerPlugin(useGSAP)

interface Props {
  text: string
  as?: ElementType
  className?: string
  delay?: number
  id?: string
}

/**
 * Hero headline reveal: each word rises from a mask. The full text is kept
 * in an sr-only node so screen readers read it naturally.
 */
export function SplitHeading({ text, as: Tag = 'h1', className = '', delay = 0.1, id }: Props) {
  const ref = useRef<HTMLElement>(null)
  const reduced = useReducedMotion()
  const words = text.split(/\s+/).filter(Boolean)

  useGSAP(
    () => {
      if (reduced || !ref.current) return
      gsap.fromTo(
        ref.current.querySelectorAll('[data-word]'),
        { yPercent: 110, rotate: 2 },
        { yPercent: 0, rotate: 0, duration: 1.1, ease: 'expo.out', stagger: 0.06, delay },
      )
    },
    { scope: ref, dependencies: [text, reduced] },
  )

  return (
    <Tag ref={ref} className={className} id={id}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {words.map((w, i) => (
          <span key={`${w}-${i}`} className="inline-block overflow-hidden pb-[0.08em] align-bottom">
            <span data-word className="inline-block will-change-transform">
              {w}
            </span>
            {i < words.length - 1 ? ' ' : ''}
          </span>
        ))}
      </span>
    </Tag>
  )
}
