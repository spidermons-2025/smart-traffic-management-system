import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

/**
 * Ensures route changes reset scroll to top and hash links (#features, #about, etc.)
 * scroll smoothly to their target element with navbar offset.
 */
export function ScrollToHash() {
  const { pathname, hash } = useLocation()

  useEffect(() => {
    if (hash) {
      const targetId = hash.replace('#', '')
      const scrollToTarget = () => {
        const element = document.getElementById(targetId)
        if (element) {
          const yOffset = -76
          const y =
            element.getBoundingClientRect().top + window.pageYOffset + yOffset
          window.scrollTo({ top: y, behavior: 'smooth' })
        }
      }
      // Small delay allows route content to mount before scrolling
      const timer = setTimeout(scrollToTarget, 40)
      return () => clearTimeout(timer)
    }

    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [pathname, hash])

  return null
}
