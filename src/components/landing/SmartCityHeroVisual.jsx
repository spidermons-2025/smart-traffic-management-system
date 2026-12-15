import { useEffect, useState } from 'react'
import {
  Box,
  Compass,
  MapPin,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  Video,
} from 'lucide-react'
import { cn } from '../../utils/cn'
import { Badge } from '../ui/Badge'

const SIGNAL_PHASES = [
  { label: 'N/S GREEN • E/W RED', ns: 'green', ew: 'red' },
  { label: 'N/S AMBER • E/W RED', ns: 'amber', ew: 'red' },
  { label: 'N/S RED • E/W GREEN', ns: 'red', ew: 'green' },
  { label: 'N/S RED • E/W AMBER', ns: 'red', ew: 'amber' },
]

function SignalHead({ x, y, state }) {
  return (
    <g transform={`translate(${x}, ${y})`}>
      <rect
        x="-7"
        y="-17"
        width="14"
        height="34"
        rx="4"
        fill="#0B1220"
        stroke="#334155"
        strokeWidth="1.2"
      />
      <circle
        cx="0"
        cy="-9"
        r="3"
        fill={state === 'red' ? '#EF4444' : '#334155'}
        fillOpacity={state === 'red' ? 1 : 0.45}
      />
      <circle
        cx="0"
        cy="0"
        r="3"
        fill={state === 'amber' ? '#F59E0B' : '#334155'}
        fillOpacity={state === 'amber' ? 1 : 0.45}
      />
      <circle
        cx="0"
        cy="9"
        r="3"
        fill={state === 'green' ? '#10B981' : '#334155'}
        fillOpacity={state === 'green' ? 1 : 0.45}
      />
    </g>
  )
}

/**
 * Interactive 3D Isometric Smart City intersection showcase illustrating
 * sensors, signals, moving vehicles, CCTV coverage, and clickable/hoverable
 * sample violation hotspots.
 */
export function SmartCityHeroVisual({ hotspots = [] }) {
  const [prefersReducedMotion] = useState(() =>
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
  const [isPaused, setIsPaused] = useState(false)
  const [viewMode, setViewMode] = useState('iso') // 'iso' | 'top'
  const [tilt, setTilt] = useState({ x: 0, y: 0 })
  const [phaseIdx, setPhaseIdx] = useState(0)
  const [activeHotspotId, setActiveHotspotId] = useState(hotspots[0]?.id || null)

  const motionPaused = isPaused || prefersReducedMotion

  useEffect(() => {
    if (motionPaused) return undefined
    const timer = window.setInterval(() => {
      setPhaseIdx((prev) => (prev + 1) % SIGNAL_PHASES.length)
    }, 2800)
    return () => window.clearInterval(timer)
  }, [motionPaused])

  const activePhase = SIGNAL_PHASES[phaseIdx]
  const activeHotspot =
    hotspots.find((h) => h.id === activeHotspotId) || hotspots[0] || null

  const handlePointerMove = (event) => {
    if (prefersReducedMotion || viewMode !== 'iso') return
    if (typeof window !== 'undefined' && window.innerWidth < 768) return
    const rect = event.currentTarget.getBoundingClientRect()
    const nx = (event.clientX - rect.left) / rect.width - 0.5
    const ny = (event.clientY - rect.top) / rect.height - 0.5
    setTilt({
      x: Number((nx * 10).toFixed(2)),
      y: Number((-ny * 8).toFixed(2)),
    })
  }

  const handleResetView = () => {
    setTilt({ x: 0, y: 0 })
    setViewMode('iso')
    setIsPaused(false)
    setActiveHotspotId(hotspots[0]?.id || null)
  }

  return (
    <div className="clay-dark-card overflow-hidden !rounded-[24px] border border-[#087BFF]/35">
      {/* Top Smart City Command Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#087BFF]/25 bg-[#061A3A]/90 px-4 py-3">
        <div className="flex items-center gap-2">
          <span
            className={cn(
              'h-2 w-2 rounded-full',
              motionPaused ? 'bg-[#9BB5E0]' : 'bg-[#00E5FF] animate-pulse'
            )}
            aria-hidden="true"
          />
          <span className="font-mono text-[11px] font-medium tracking-wider text-[#F4F8FF]">
            COMMAND GRID • SAMPLE 3D VIEW
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="darkCyan" className="hidden sm:inline-flex font-mono text-[10px]">
            {activePhase.label}
          </Badge>

          <button
            type="button"
            onClick={() => setViewMode((v) => (v === 'iso' ? 'top' : 'iso'))}
            aria-label="Toggle 3D isometric or top-down view"
            className="hidden md:inline-flex items-center gap-1 rounded-lg border border-[#087BFF]/35 bg-[#0A193C] px-2.5 py-1 text-[11px] font-medium text-[#B8CCF0] hover:border-[#00E5FF]/60 hover:text-[#F4F8FF] transition-colors cursor-pointer"
          >
            <Box className="h-3 w-3 text-[#00E5FF]" aria-hidden="true" />
            <span>{viewMode === 'iso' ? 'Isometric' : 'Top-Down'}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsPaused((p) => !p)}
            aria-label={isPaused ? 'Resume simulation motion' : 'Pause simulation motion'}
            disabled={prefersReducedMotion}
            className="inline-flex items-center gap-1 rounded-lg border border-[#087BFF]/35 bg-[#0A193C] px-2.5 py-1 text-[11px] font-medium text-[#B8CCF0] hover:border-[#00E5FF]/60 hover:text-[#F4F8FF] disabled:opacity-50 transition-colors cursor-pointer"
          >
            {motionPaused ? (
              <Play className="h-3 w-3 text-[#00E5FF]" aria-hidden="true" />
            ) : (
              <Pause className="h-3 w-3 text-[#00E5FF]" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">{motionPaused ? 'Play' : 'Pause'}</span>
          </button>

          <button
            type="button"
            onClick={handleResetView}
            aria-label="Reset camera angle and selection"
            className="inline-flex items-center gap-1 rounded-lg border border-[#087BFF]/35 bg-[#0A193C] px-2.5 py-1 text-[11px] font-medium text-[#B8CCF0] hover:border-[#00E5FF]/60 hover:text-[#F4F8FF] transition-colors cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span className="hidden sm:inline">Reset</span>
          </button>
        </div>
      </div>

      {/* Interactive 3D Isometric Stage */}
      <div
        onMouseMove={handlePointerMove}
        onMouseLeave={() => setTilt({ x: 0, y: 0 })}
        className={cn(
          'relative overflow-hidden bg-gradient-to-b from-[#061A3A] via-[#092452] to-[#061A3A] px-3 pt-4 pb-3 sm:px-5',
          motionPaused && 'st-city-paused'
        )}
      >
        {/* Subtle Ambient Glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 left-1/2 h-48 w-72 -translate-x-1/2 rounded-full bg-[#00E5FF]/15 blur-3xl"
        />

        <div className="st-city-scene relative mx-auto max-w-[540px] pb-3 md:pb-6">
          <div
            className={cn(
              'st-city-stage relative rounded-xl border border-[#00E5FF]/25 bg-[#061A3A]/95 shadow-[0_20px_50px_rgba(2,8,24,0.75)]',
              viewMode === 'iso' && 'st-city-iso'
            )}
            style={
              viewMode === 'iso'
                ? {
                    '--st-rx': `${36 + tilt.y}deg`,
                    '--st-rz': `${-14 + tilt.x}deg`,
                  }
                : undefined
            }
          >
            <svg
              viewBox="0 0 500 380"
              className="block h-auto w-full rounded-xl"
              role="img"
              aria-label="3D isometric smart city traffic intersection visualization with sample violation hotspots"
            >
              <defs>
                <pattern
                  id="smart-city-grid"
                  width="28"
                  height="28"
                  patternUnits="userSpaceOnUse"
                >
                  <path
                    d="M 28 0 L 0 0 0 28"
                    fill="none"
                    stroke="#22D3EE"
                    strokeWidth="0.5"
                    strokeOpacity="0.16"
                  />
                </pattern>
                <radialGradient id="cctv-cone" cx="0%" cy="0%" r="100%">
                  <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#22D3EE" stopOpacity="0" />
                </radialGradient>
              </defs>

              {/* Base Urban Grid */}
              <rect width="500" height="380" fill="#061A3A" />
              <rect width="500" height="380" fill="url(#smart-city-grid)" />

              {/* Four Isometric City Quadrant Blocks with 3D Rooftop Layers */}
              <g>
                {/* Top-Left Block */}
                <rect x="20" y="18" width="166" height="110" rx="8" fill="#092149" stroke="#143A78" />
                <rect x="34" y="32" width="64" height="44" rx="4" fill="#0E2E63" stroke="#00E5FF" strokeOpacity="0.3" />
                <rect x="40" y="26" width="64" height="44" rx="4" fill="#133A7A" stroke="#00E5FF" strokeOpacity="0.55" />
                <rect x="114" y="42" width="54" height="62" rx="4" fill="#0E2E63" stroke="#143A78" />

                {/* Top-Right Block */}
                <rect x="314" y="18" width="166" height="110" rx="8" fill="#092149" stroke="#143A78" />
                <rect x="334" y="34" width="70" height="50" rx="4" fill="#0E2E63" stroke="#7047FF" strokeOpacity="0.35" />
                <rect x="340" y="28" width="70" height="50" rx="4" fill="#133A7A" stroke="#7047FF" strokeOpacity="0.55" />
                <rect x="420" y="44" width="44" height="62" rx="4" fill="#0E2E63" stroke="#143A78" />

                {/* Bottom-Left Block */}
                <rect x="20" y="252" width="166" height="110" rx="8" fill="#092149" stroke="#143A78" />
                <rect x="38" y="270" width="84" height="54" rx="4" fill="#0E2E63" stroke="#143A78" />
                <rect x="134" y="268" width="38" height="72" rx="4" fill="#133A7A" stroke="#00E5FF" strokeOpacity="0.35" />

                {/* Bottom-Right Block */}
                <rect x="314" y="252" width="166" height="110" rx="8" fill="#092149" stroke="#143A78" />
                <rect x="332" y="272" width="60" height="58" rx="4" fill="#133A7A" stroke="#7047FF" strokeOpacity="0.4" />
                <rect x="408" y="266" width="54" height="68" rx="4" fill="#0E2E63" stroke="#143A78" />
              </g>

              {/* Asphalt Roads */}
              <rect x="206" y="0" width="88" height="380" fill="#0A2756" />
              <rect x="0" y="146" width="500" height="88" fill="#0A2756" />

                {/* Curbs */}
              <line x1="206" y1="0" x2="206" y2="146" stroke="#334155" strokeWidth="2" />
              <line x1="294" y1="0" x2="294" y2="146" stroke="#334155" strokeWidth="2" />
              <line x1="206" y1="234" x2="206" y2="380" stroke="#334155" strokeWidth="2" />
              <line x1="294" y1="234" x2="294" y2="380" stroke="#334155" strokeWidth="2" />
              <line x1="0" y1="146" x2="206" y2="146" stroke="#334155" strokeWidth="2" />
              <line x1="294" y1="146" x2="500" y2="146" stroke="#334155" strokeWidth="2" />
              <line x1="0" y1="234" x2="206" y2="234" stroke="#334155" strokeWidth="2" />
              <line x1="294" y1="234" x2="500" y2="234" stroke="#334155" strokeWidth="2" />

              {/* Smart Streetlights along approach medians */}
              {[
                { x: 196, y: 80 },
                { x: 304, y: 80 },
                { x: 196, y: 300 },
                { x: 304, y: 300 },
                { x: 112, y: 138 },
                { x: 388, y: 242 },
              ].map((lamp, idx) => (
                <g key={`lamp-${idx}`}>
                  <circle cx={lamp.x} cy={lamp.y} r="10" fill="#20C6D7" fillOpacity="0.14" />
                  <circle cx={lamp.x} cy={lamp.y} r="2.6" fill="#FFB547" />
                </g>
              ))}

              {/* Center Lane Markings */}
              <line x1="250" y1="0" x2="250" y2="128" stroke="#475569" strokeWidth="1.5" strokeDasharray="8 8" />
              <line x1="250" y1="252" x2="250" y2="380" stroke="#475569" strokeWidth="1.5" strokeDasharray="8 8" />
              <line x1="0" y1="190" x2="188" y2="190" stroke="#475569" strokeWidth="1.5" strokeDasharray="8 8" />
              <line x1="312" y1="190" x2="500" y2="190" stroke="#475569" strokeWidth="1.5" strokeDasharray="8 8" />

              {/* Crosswalk Zebra Stripes */}
              {[214, 228, 242, 256, 270, 282].map((cx) => (
                <g key={`cw-ns-${cx}`}>
                  <rect x={cx - 3} y="132" width="6" height="12" fill="#94A3B8" fillOpacity="0.45" rx="1" />
                  <rect x={cx - 3} y="236" width="6" height="12" fill="#94A3B8" fillOpacity="0.45" rx="1" />
                </g>
              ))}
              {[154, 168, 182, 196, 210, 222].map((cy) => (
                <g key={`cw-ew-${cy}`}>
                  <rect x="191" y={cy - 3} width="12" height="6" fill="#94A3B8" fillOpacity="0.45" rx="1" />
                  <rect x="297" y={cy - 3} width="12" height="6" fill="#94A3B8" fillOpacity="0.45" rx="1" />
                </g>
              ))}

              {/* Connected Smart City Sensor Data Paths */}
              <path
                d="M 186 128 L 250 190 L 314 128 M 186 252 L 250 190 L 314 252"
                fill="none"
                stroke="#22D3EE"
                strokeWidth="1.4"
                strokeOpacity="0.5"
                className="st-data-flow"
              />

              {/* Central Intersection Telemetry Hub */}
              <circle
                cx="250"
                cy="190"
                r="14"
                fill="#0B1220"
                fillOpacity="0.85"
                stroke="#22D3EE"
                strokeOpacity="0.55"
                strokeWidth="1.2"
              />
              <circle cx="250" cy="190" r="4" fill="#22D3EE" className="animate-node-pulse" />

              {/* Corner Inductive Sensor & CCTV Nodes */}
              <g>
                {/* CCTV North-West */}
                <polygon points="196,136 244,162 214,186" fill="url(#cctv-cone)" />
                <rect x="182" y="122" width="16" height="12" rx="3" fill="#0B1220" stroke="#22D3EE" strokeWidth="1.2" />
                <circle cx="195" cy="128" r="2.2" fill="#22D3EE" className="animate-node-pulse" />

                {/* CCTV South-East */}
                <polygon points="304,244 260,218 292,196" fill="url(#cctv-cone)" />
                <rect x="302" y="246" width="16" height="12" rx="3" fill="#0B1220" stroke="#14B8A6" strokeWidth="1.2" />
                <circle cx="305" cy="252" r="2.2" fill="#14B8A6" className="animate-node-pulse" />

                {/* Sensor Nodes NE & SW */}
                <circle cx="310" cy="132" r="4.5" fill="#14B8A6" fillOpacity="0.85" className="animate-node-pulse" />
                <circle cx="190" cy="248" r="4.5" fill="#22D3EE" fillOpacity="0.85" className="animate-node-pulse" />
              </g>

              {/* Moving Miniature Vehicles (Centered around 0,0 for lane transforms) */}
              {/* Southbound Sedan */}
              <g className="st-veh-south">
                <rect x="-8" y="-13" width="16" height="26" rx="4" fill="#061A3A" stroke="#00E5FF" strokeWidth="1.2" />
                <rect x="-5.5" y="-5" width="11" height="11" rx="2" fill="#00E5FF" fillOpacity="0.85" />
              </g>

              {/* Northbound Sedan */}
              <g className="st-veh-north">
                <rect x="-8" y="-13" width="16" height="26" rx="4" fill="#061A3A" stroke="#7047FF" strokeWidth="1.2" />
                <rect x="-5.5" y="-6" width="11" height="11" rx="2" fill="#7047FF" fillOpacity="0.9" />
              </g>

              {/* Eastbound Transit Bus */}
              <g className="st-veh-east">
                <rect x="-20" y="-9" width="40" height="18" rx="4" fill="#0A193C" stroke="#087BFF" strokeWidth="1.3" />
                <rect x="-14" y="-6" width="28" height="12" rx="2" fill="#087BFF" fillOpacity="0.85" />
                <line x1="-2" y1="-5" x2="-2" y2="5" stroke="#061A3A" strokeWidth="1.5" />
                <line x1="8" y1="-5" x2="8" y2="5" stroke="#061A3A" strokeWidth="1.5" />
              </g>

              {/* Westbound Compact Car */}
              <g className="st-veh-west">
                <rect x="-13" y="-8" width="26" height="16" rx="4" fill="#0F172A" stroke="#F8FAFC" strokeOpacity="0.75" strokeWidth="1.1" />
                <rect x="-6" y="-5.5" width="11" height="11" rx="2" fill="#F8FAFC" fillOpacity="0.8" />
              </g>

              {/* 4 Synchronized Intersection Traffic Signal Heads */}
              <SignalHead x={194} y={114} state={activePhase.ns} />
              <SignalHead x={306} y={266} state={activePhase.ns} />
              <SignalHead x={324} y={132} state={activePhase.ew} />
              <SignalHead x={176} y={248} state={activePhase.ew} />

              {/* Interactive Sample Violation Hotspot Indicators */}
              {hotspots.map((spot) => {
                const isActive = activeHotspot?.id === spot.id
                return (
                  <g
                    key={spot.id}
                    transform={`translate(${spot.x}, ${spot.y})`}
                    role="button"
                    tabIndex={0}
                    aria-label={`${spot.id}: ${spot.category} at ${spot.location}`}
                    onMouseEnter={() => setActiveHotspotId(spot.id)}
                    onFocus={() => setActiveHotspotId(spot.id)}
                    onClick={() => setActiveHotspotId(spot.id)}
                    className="cursor-pointer outline-none"
                  >
                    <circle
                      cx="0"
                      cy="0"
                      r={isActive ? 17 : 13}
                      fill="#F59E0B"
                      fillOpacity={isActive ? 0.28 : 0.16}
                      stroke="#F59E0B"
                      strokeOpacity={isActive ? 0.95 : 0.55}
                      strokeWidth="1.5"
                    />
                    <circle
                      cx="0"
                      cy="0"
                      r="5.5"
                      fill={isActive ? '#22D3EE' : '#F59E0B'}
                    />
                    <rect
                      x="10"
                      y="-10"
                      width="42"
                      height="18"
                      rx="4"
                      fill="#0B1220"
                      fillOpacity="0.92"
                      stroke={isActive ? '#22D3EE' : '#334155'}
                      strokeWidth="1"
                    />
                    <text
                      x="31"
                      y="2"
                      textAnchor="middle"
                      fill="#F8FAFC"
                      fontSize="8.5"
                      fontWeight="600"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {spot.id}
                    </text>
                  </g>
                )
              })}
            </svg>
          </div>
        </div>

        {/* Interactive Hotspot Selector Pills & Live Telemetry Panel */}
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-[#94A3B8]">
              <Compass className="h-3.5 w-3.5 text-[#22D3EE]" aria-hidden="true" />
              Inspect Sample Hotspots
            </span>
            <div className="flex flex-wrap gap-1.5">
              {hotspots.map((spot) => {
                const selected = activeHotspot?.id === spot.id
                return (
                  <button
                    key={spot.id}
                    type="button"
                    onClick={() => setActiveHotspotId(spot.id)}
                    className={cn(
                      'rounded-md border px-2.5 py-1 font-mono text-[11px] font-medium transition-colors cursor-pointer',
                      selected
                        ? 'border-[#22D3EE] bg-[#22D3EE]/15 text-[#22D3EE]'
                        : 'border-slate-700 bg-[#0B1220] text-[#94A3B8] hover:border-slate-500 hover:text-[#F8FAFC]'
                    )}
                  >
                    {spot.id}: {spot.shortLabel}
                  </button>
                )
              })}
            </div>
          </div>

          {activeHotspot && (
            <div className="clay-dark-inset border border-[#00E5FF]/25 p-3.5 backdrop-blur-md">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-[#00E5FF]">
                      {activeHotspot.id}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#F4F8FF]">
                      <MapPin className="h-3.5 w-3.5 text-[#087BFF]" aria-hidden="true" />
                      {activeHotspot.location}
                    </span>
                  </div>
                  <p className="text-xs text-[#B8CCF0]">{activeHotspot.note}</p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="darkAmber" className="text-[11px]">
                    <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                    {activeHotspot.category}
                  </Badge>
                  <Badge variant="darkTeal" className="text-[11px]">
                    {activeHotspot.status}
                  </Badge>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Honest Academic Disclaimer Footer */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#087BFF]/20 pt-2.5 text-[11px] text-[#9BB5E0]">
          <span className="inline-flex items-center gap-1.5">
            <Video className="h-3.5 w-3.5 text-[#00E5FF]" aria-hidden="true" />
            Illustrative 3D sample simulation — no live CCTV or real-time city sensors connected
          </span>
          <span className="font-mono text-[#00E5FF]">Academic Prototype</span>
        </div>
      </div>
    </div>
  )
}
