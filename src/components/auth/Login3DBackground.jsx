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
      {/* Ambient Atmospheric Lighting Orbs (Electric Blue, Neon Cyan & Violet) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 -left-24 h-[420px] w-[420px] rounded-full bg-[#087BFF]/25 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/4 left-1/3 h-72 w-72 rounded-full bg-[#00E5FF]/12 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-32 -right-24 h-[440px] w-[440px] rounded-full bg-[#7047FF]/28 blur-3xl"
      />

      {/* Subtle Distant Smart City Skyline Silhouette (Top Right) */}
      <svg
        aria-hidden="true"
        viewBox="0 0 360 120"
        className="pointer-events-none fixed top-6 right-4 hidden h-28 w-72 opacity-30 lg:block"
        fill="none"
      >
        <defs>
          <linearGradient id="skyline-glow" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#087BFF" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#061A3A" stopOpacity="0" />
          </linearGradient>
        </defs>
        <rect x="20" y="55" width="26" height="65" rx="2" fill="url(#skyline-glow)" />
        <rect x="54" y="34" width="32" height="86" rx="2" fill="url(#skyline-glow)" />
        <rect x="94" y="48" width="22" height="72" rx="2" fill="url(#skyline-glow)" />
        <rect x="124" y="22" width="34" height="98" rx="2" fill="url(#skyline-glow)" />
        <rect x="166" y="42" width="28" height="78" rx="2" fill="url(#skyline-glow)" />
        <rect x="202" y="14" width="36" height="106" rx="2" fill="url(#skyline-glow)" />
        <rect x="246" y="38" width="26" height="82" rx="2" fill="url(#skyline-glow)" />
        <rect x="280" y="52" width="30" height="68" rx="2" fill="url(#skyline-glow)" />
      </svg>

      {/* Isometric Smart-City Road Grid, Glowing Intersections & Mini Vehicles */}
      <div
        ref={parallaxRef}
        aria-hidden="true"
        className="iso-scene pointer-events-none fixed inset-0 flex items-center justify-center opacity-40 transition-transform duration-150 ease-out"
      >
        <div className="iso-plane flex h-[960px] w-[960px] items-center justify-center">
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
                  stroke="#087BFF"
                  strokeWidth="0.7"
                  strokeOpacity="0.4"
                />
              </pattern>
            </defs>
            <rect width="600" height="600" fill="url(#stms-iso-grid)" />

            {/* Isometric Road Corridors */}
            <path d="M0 300 H600" stroke="#0B2758" strokeWidth="38" />
            <path d="M300 0 V600" stroke="#0B2758" strokeWidth="38" />
            <path
              d="M0 300 H600"
              stroke="#00E5FF"
              strokeWidth="2.2"
              strokeDasharray="10 10"
              strokeOpacity="0.85"
            />
            <path
              d="M300 0 V600"
              stroke="#7047FF"
              strokeWidth="2.2"
              strokeDasharray="10 10"
              strokeOpacity="0.85"
            />

            {/* Secondary Connected Arterial Lines */}
            <path d="M120 0 V600" stroke="#11326B" strokeWidth="14" />
            <path d="M480 0 V600" stroke="#11326B" strokeWidth="14" />
            <path d="M0 140 H600" stroke="#11326B" strokeWidth="14" />
            <path d="M0 460 H600" stroke="#11326B" strokeWidth="14" />

            {/* Central Intersection Ring & Sensor Nodes */}
            <circle
              cx="300"
              cy="300"
              r="46"
              fill="#061A3A"
              fillOpacity="0.88"
              stroke="#00E5FF"
              strokeWidth="2.2"
            />
            <circle cx="300" cy="300" r="10" fill="#00E5FF" className="animate-node-pulse" />
            <circle cx="120" cy="300" r="8" fill="#00E5FF" className="animate-node-pulse" />
            <circle cx="480" cy="300" r="8" fill="#7047FF" className="animate-node-pulse" />
            <circle cx="300" cy="140" r="8" fill="#087BFF" className="animate-node-pulse" />
            <circle cx="300" cy="460" r="8" fill="#7047FF" className="animate-node-pulse" />

            {/* Stylized Electric Blue & Violet Vehicles */}
            <rect x="78" y="293" width="22" height="14" rx="5" fill="#00E5FF" fillOpacity="0.9" />
            <rect x="492" y="293" width="22" height="14" rx="5" fill="#7047FF" fillOpacity="0.95" />
            <rect x="293" y="88" width="14" height="22" rx="5" fill="#087BFF" fillOpacity="0.9" />
            <rect x="293" y="495" width="14" height="22" rx="5" fill="#7047FF" fillOpacity="0.95" />
          </svg>
        </div>
      </div>
    </>
  )
}
