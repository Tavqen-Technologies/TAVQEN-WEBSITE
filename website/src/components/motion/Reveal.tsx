import { motion, type HTMLMotionProps } from 'framer-motion'
import type { ReactNode } from 'react'

import { useReducedMotion } from '../../lib/hooks'

export const EASE = [0.16, 1, 0.3, 1] as const

interface RevealProps extends Omit<HTMLMotionProps<'div'>, 'children'> {
  children: ReactNode
  delay?: number
  y?: number
  as?: 'div' | 'li' | 'section' | 'article'
}

/** Fades/slides content in once when it enters the viewport. */
export function Reveal({ children, delay = 0, y = 24, as = 'div', ...rest }: RevealProps) {
  const reduced = useReducedMotion()
  const Comp = motion[as] as typeof motion.div
  if (reduced) {
    return <Comp {...rest}>{children}</Comp>
  }
  return (
    <Comp
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '0px 0px -10% 0px' }}
      transition={{ duration: 0.9, ease: EASE, delay }}
      {...rest}
    >
      {children}
    </Comp>
  )
}

/** Image reveal: a clip-path wipe from bottom. */
export function ImageReveal({ children, className }: { children: ReactNode; className?: string }) {
  const reduced = useReducedMotion()
  if (reduced) return <div className={className}>{children}</div>
  return (
    <motion.div
      className={className}
      initial={{ clipPath: 'inset(18% 0% 0% 0% round 16px)', opacity: 0.4 }}
      whileInView={{ clipPath: 'inset(0% 0% 0% 0% round 16px)', opacity: 1 }}
      viewport={{ once: true, margin: '0px 0px -10% 0px' }}
      transition={{ duration: 1.2, ease: EASE }}
    >
      {children}
    </motion.div>
  )
}
