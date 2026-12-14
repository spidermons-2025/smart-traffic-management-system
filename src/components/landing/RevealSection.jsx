import { useEffect, useRef, useState } from 'react'
import { cn } from '../../utils/cn'

/**
 * Lightweight IntersectionObserver reveal wrapper that respects prefers-reduced-motion
 * and falls back cleanly when IntersectionObserver is unavailable.
 */
export function RevealSection({ children, className }) {
  const ref = useRef(null)
  const [visible, setVisible] = useState(() => {
    if (typeof window === 'undefined') return true
    if (
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return true
    }
    return typeof IntersectionObserver === 'undefined'
  })

  useEffect(() => {
    if (visible || !ref.current || typeof IntersectionObserver === 'undefined') {
      return undefined
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true)
          observer.disconnect()
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -30px 0px' }
    )
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [visible])

  return (
    <div ref={ref} className={cn('st-reveal', visible && 'is-visible', className)}>
      {children}
    </div>
  )
}
