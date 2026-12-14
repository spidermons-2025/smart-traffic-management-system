import { useEffect, useRef } from 'react'

/**
 * Full-screen atmospheric backdrop with restrained ambient lighting orbs and
 * an isometric smart-city road intersection SVG grid with subtle pointer parallax.
 */
export function Login3DBackground() {
  const parallaxRef = useRef(null)

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    if (prefersReducedMotion || !parallaxRef.current) return undefined

    const handlePointerMove = (event) => {
      if (!parallaxRef.current) return
      const nx = (event.clientX / window.innerWidth - 0.5) * 14
      const ny = (event.clientY / window.innerHeight - 0.5) * 14
      parallaxRef.current.style.transform = `translate3d(${-nx}px, ${-ny}px, 0)`
    }

    window.addEventListener('pointermove', handlePointerMove)
    return () => window.removeEventListener('pointermove', handlePointerMove)
  }, [])

  return (
    <>
      {/* Ambient Atmospheric Lighting Orbs */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 -left-24 h-96 w-96 rounded-full bg-[#0F9F91]/15 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-32 -right-24 h-96 w-96 rounded-full bg-[#38BDF8]/15 blur-3xl"
      />

      {/* Subtle Isometric Smart-City Road Intersection & Connected Nodes */}
      <div
        ref={parallaxRef}
        aria-hidden="true"
        className="iso-scene pointer-events-none fixed inset-0 flex items-center justify-center opacity-25 transition-transform duration-150 ease-out"
      >
        <div className="iso-plane flex h-[900px] w-[900px] items-center justify-center">
          <svg
            viewBox="0 0 600 600"
            className="h-full w-full"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              <pattern
                id="stms-iso-grid"
                width="48"
                height="48"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M 48 0 L 0 0 0 48"
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth="0.6"
                  strokeOpacity="0.35"
                />
              </pattern>
            </defs>
            <rect width="600" height="600" fill="url(#stms-iso-grid)" />

            {/* Isometric Road Corridors */}
            <path d="M0 300 H600" stroke="#1D3145" strokeWidth="38" />
            <path d="M300 0 V600" stroke="#1D3145" strokeWidth="38" />
            <path
              d="M0 300 H600"
              stroke="#0F9F91"
              strokeWidth="2"
              strokeDasharray="10 10"
              strokeOpacity="0.8"
            />
            <path
              d="M300 0 V600"
              stroke="#38BDF8"
              strokeWidth="2"
              strokeDasharray="10 10"
              strokeOpacity="0.8"
            />

            {/* Secondary Connected Arterial Lines */}
            <path d="M120 0 V600" stroke="#263143" strokeWidth="14" />
            <path d="M480 0 V600" stroke="#263143" strokeWidth="14" />
            <path d="M0 140 H600" stroke="#263143" strokeWidth="14" />
            <path d="M0 460 H600" stroke="#263143" strokeWidth="14" />

            {/* Central Intersection Ring & Miniature Signal Nodes */}
            <circle
              cx="300"
              cy="300"
              r="46"
              fill="#0B1728"
              fillOpacity="0.85"
              stroke="#0F9F91"
              strokeWidth="2"
            />
            <circle cx="300" cy="300" r="10" fill="#38BDF8" className="animate-node-pulse" />
            <circle cx="120" cy="300" r="7" fill="#16A875" className="animate-node-pulse" />
            <circle cx="480" cy="300" r="7" fill="#16A875" className="animate-node-pulse" />
            <circle cx="300" cy="140" r="7" fill="#38BDF8" className="animate-node-pulse" />
            <circle cx="300" cy="460" r="7" fill="#38BDF8" className="animate-node-pulse" />
          </svg>
        </div>
      </div>
    </>
  )
}
