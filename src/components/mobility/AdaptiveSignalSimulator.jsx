import { useEffect, useMemo, useRef, useState } from 'react'
import {
  BarChart3,
  Info,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Sliders,
  TrafficCone,
} from 'lucide-react'
import {
  computeAdaptiveGreenSeconds,
  SIGNAL_MAX_GREEN_SEC as MAX_GREEN_SEC,
  SIGNAL_MIN_GREEN_SEC as MIN_GREEN_SEC,
} from '../../utils/mobilityMath'
import { computeTrafficPerformanceComparison } from '../../utils/trafficPerformanceMath'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { PageHeader } from '../ui/PageHeader'

const YELLOW_SEC = 3
const ALL_RED_SEC = 2
const PED_SEC = 7

export const SIMULATOR_SYNC_STORAGE_KEY = 'smarttraffic.signalSimulatorState.v1'
export const SIMULATOR_SYNC_EVENT = 'smarttraffic:signal-simulator-update'

/**
 * Interactive 4-way Adaptive Traffic Signal Simulator & Performance Intelligence Studio.
 * Conflicting approaches NEVER share a green state; yellow & all-red clearances
 * are enforced deterministically between transitions.
 *
 * Broadcasts live state via onSimulationStateChange + CustomEvent + localStorage
 * so the 3D Smart City Digital Twin stays synchronized with signal phase & queues.
 */
export function AdaptiveSignalSimulator({
  junctions = [],
  compact = false,
  onSimulationStateChange,
}) {
  const [selectedJunctionId, setSelectedJunctionId] = useState(
    junctions[0]?.junctionId || 'SIM-JNC-01'
  )
  const [mode, setMode] = useState('Adaptive') // 'Fixed' | 'Adaptive' | 'Emergency Priority' | 'Manual Demo'
  const [running, setRunning] = useState(true)
  const [includePedestrianPhase, setIncludePedestrianPhase] = useState(true)
  const [manualAxisTarget, setManualAxisTarget] = useState('NS')
  const [showFormulas, setShowFormulas] = useState(false)

  const [density, setDensity] = useState({
    north: 12,
    south: 10,
    east: 6,
    west: 7,
  })

  // Phase machine: 'NS_GREEN' -> 'NS_YELLOW' -> 'ALL_RED_TO_EW' -> 'EW_GREEN' -> 'EW_YELLOW' -> 'ALL_RED_TO_PED' -> 'PED_WALK' -> 'ALL_RED_TO_NS'
  const [phase, setPhase] = useState('NS_GREEN')
  const [remainingSec, setRemainingSec] = useState(14)
  const [queues, setQueues] = useState({ N: 8, S: 7, E: 5, W: 5 })
  const [cyclesCompleted, setCyclesCompleted] = useState(0)

  const stateRef = useRef({
    mode,
    density,
    includePedestrianPhase,
    manualAxisTarget,
    queues,
  })

  useEffect(() => {
    stateRef.current = {
      mode,
      density,
      includePedestrianPhase,
      manualAxisTarget,
      queues,
    }
  }, [mode, density, includePedestrianPhase, manualAxisTarget, queues])

  // Deterministic 1Hz simulation tick
  useEffect(() => {
    if (!running) return undefined
    const interval = window.setInterval(() => {
      const snap = stateRef.current
      setQueues((prevQ) => {
        const arriveN = snap.density.north * 0.08
        const arriveS = snap.density.south * 0.08
        const arriveE = snap.density.east * 0.08
        const arriveW = snap.density.west * 0.08

        const drainNS = phase === 'NS_GREEN' ? 0.85 : 0
        const drainEW = phase === 'EW_GREEN' ? 0.85 : 0

        return {
          N: Math.max(0, Math.min(30, Number((prevQ.N + arriveN - drainNS).toFixed(1)))),
          S: Math.max(0, Math.min(30, Number((prevQ.S + arriveS - drainNS).toFixed(1)))),
          E: Math.max(0, Math.min(30, Number((prevQ.E + arriveE - drainEW).toFixed(1)))),
          W: Math.max(0, Math.min(30, Number((prevQ.W + arriveW - drainEW).toFixed(1)))),
        }
      })

      setRemainingSec((prevSec) => {
        if (prevSec > 1) return prevSec - 1

        const nsQ = snap.queues.N + snap.queues.S
        const ewQ = snap.queues.E + snap.queues.W

        if (phase === 'NS_GREEN') {
          setPhase('NS_YELLOW')
          return YELLOW_SEC
        }
        if (phase === 'NS_YELLOW') {
          setPhase('ALL_RED_TO_EW')
          return ALL_RED_SEC
        }
        if (phase === 'ALL_RED_TO_EW') {
          if (
            snap.mode === 'Emergency Priority' ||
            (snap.mode === 'Manual Demo' && snap.manualAxisTarget === 'NS')
          ) {
            setPhase('NS_GREEN')
            return computeAdaptiveGreenSeconds(nsQ, ewQ, snap.mode)
          }
          setPhase('EW_GREEN')
          return computeAdaptiveGreenSeconds(ewQ, nsQ, snap.mode)
        }
        if (phase === 'EW_GREEN') {
          setPhase('EW_YELLOW')
          return YELLOW_SEC
        }
        if (phase === 'EW_YELLOW') {
          setPhase(snap.includePedestrianPhase ? 'ALL_RED_TO_PED' : 'ALL_RED_TO_NS')
          return ALL_RED_SEC
        }
        if (phase === 'ALL_RED_TO_PED') {
          setPhase('PED_WALK')
          return PED_SEC
        }
        if (phase === 'PED_WALK') {
          setPhase('ALL_RED_TO_NS')
          return ALL_RED_SEC
        }
        setCyclesCompleted((c) => c + 1)
        if (snap.mode === 'Manual Demo' && snap.manualAxisTarget === 'EW') {
          setPhase('EW_GREEN')
          return computeAdaptiveGreenSeconds(ewQ, nsQ, snap.mode)
        }
        setPhase('NS_GREEN')
        return computeAdaptiveGreenSeconds(nsQ, ewQ, snap.mode)
      })
    }, 1000)
    return () => window.clearInterval(interval)
  }, [running, phase])

  const nsSignal =
    phase === 'NS_GREEN' ? 'green' : phase === 'NS_YELLOW' ? 'amber' : 'red'
  const ewSignal =
    phase === 'EW_GREEN' ? 'green' : phase === 'EW_YELLOW' ? 'amber' : 'red'
  const pedActive = phase === 'PED_WALK'

  // Broadcast live simulation state for 3D Digital Twin synchronization
  useEffect(() => {
    const snapshot = {
      selectedJunctionId,
      mode,
      running,
      phase,
      nsSignal,
      ewSignal,
      pedActive,
      remainingSec,
      queues,
      density,
      cyclesCompleted,
      updatedAtMs: Date.now(),
    }
    onSimulationStateChange?.(snapshot)
    try {
      localStorage.setItem(SIMULATOR_SYNC_STORAGE_KEY, JSON.stringify(snapshot))
      window.dispatchEvent(new CustomEvent(SIMULATOR_SYNC_EVENT, { detail: snapshot }))
    } catch {
      // ignore storage errors
    }
  }, [
    selectedJunctionId,
    mode,
    running,
    phase,
    nsSignal,
    ewSignal,
    pedActive,
    remainingSec,
    queues,
    density,
    cyclesCompleted,
    onSimulationStateChange,
  ])

  const safetyInterlockOk = !(nsSignal === 'green' && ewSignal === 'green')

  const nextAdaptiveEstimate = useMemo(() => {
    const nsTotal = Math.round(queues.N + queues.S)
    const ewTotal = Math.round(queues.E + queues.W)
    return {
      nsGreen: computeAdaptiveGreenSeconds(nsTotal, ewTotal, mode),
      ewGreen: computeAdaptiveGreenSeconds(ewTotal, nsTotal, mode),
      nsTotal,
      ewTotal,
    }
  }, [queues, mode])

  const performanceComparison = useMemo(
    () => computeTrafficPerformanceComparison(density, includePedestrianPhase),
    [density, includePedestrianPhase]
  )

  const handleReset = () => {
    setRunning(false)
    setPhase('NS_GREEN')
    setRemainingSec(14)
    setQueues({ N: 8, S: 7, E: 5, W: 5 })
    setCyclesCompleted(0)
  }

  const handleManualRequest = (axis) => {
    setMode('Manual Demo')
    setManualAxisTarget(axis)
    if (axis === 'EW' && phase === 'NS_GREEN') {
      setPhase('NS_YELLOW')
      setRemainingSec(YELLOW_SEC)
    } else if (axis === 'NS' && phase === 'EW_GREEN') {
      setPhase('EW_YELLOW')
      setRemainingSec(YELLOW_SEC)
    }
  }

  const selectedJunction =
    junctions.find((j) => j.junctionId === selectedJunctionId) || null

  const maxWaitSec = Math.max(
    1,
    ...(performanceComparison.benchmarks || []).map((b) => b.avgWaitingTimeSec)
  )
  const maxThroughput = Math.max(
    1,
    ...(performanceComparison.benchmarks || []).map((b) => b.throughputVehPerHour)
  )

  return (
    <div className="space-y-5">
      {!compact && (
        <PageHeader
          eyebrow="Intelligent Signal Control & Performance"
          title="Adaptive Traffic Signal Simulator"
          description="Deterministic intersection controller comparing Fixed Timing, Queue-Weighted Adaptive Timing, Emergency Priority, and Manual Interlock transitions."
          badges={
            <>
              <Badge variant="amber">SIMULATION MODE — Synthetic Queues</Badge>
              <Badge variant={safetyInterlockOk ? 'green' : 'red'}>
                <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                Conflict Interlock Verified
              </Badge>
            </>
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant={running ? 'secondary' : 'primary'}
                size="sm"
                onClick={() => setRunning((r) => !r)}
              >
                {running ? (
                  <>
                    <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                    Pause
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    Start Simulation
                  </>
                )}
              </Button>
              <Button type="button" variant="secondary" size="sm" onClick={handleReset}>
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset
              </Button>
            </div>
          }
        />
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Live SVG Intersection Simulation */}
        <div className="lg:col-span-7 rounded-xl border border-[#DDE5F0] bg-[#0B1220] p-5 text-[#F4F8FF] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#20C6D7]/25 pb-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#20C6D7]">
                {selectedJunction
                  ? `${selectedJunction.name} (${selectedJunction.junctionId})`
                  : 'Standard 4-Way Urban Intersection'}
              </p>
              <p className="text-sm font-bold text-[#F4F8FF]">
                Active Phase: <span className="font-mono text-[#FFB547]">{phase}</span> •{' '}
                <span className="font-mono text-[#37D6A0]">{remainingSec}s</span>
              </p>
            </div>
            <div className="flex items-center gap-2">
              {compact && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setRunning((r) => !r)}
                >
                  {running ? 'Pause' : 'Resume'}
                </Button>
              )}
              <Badge variant="darkAmber">Mode: {mode}</Badge>
            </div>
          </div>

          <svg
            viewBox="0 0 460 360"
            className="w-full h-auto rounded-lg bg-[#091529] border border-[#20C6D7]/20"
            role="img"
            aria-label="Interactive 4-way traffic signal and vehicle queue simulator"
          >
            {/* Roads */}
            <rect x="180" y="0" width="100" height="360" fill="#182A46" />
            <rect x="0" y="130" width="460" height="100" fill="#182A46" />
            {/* Lane dashes */}
            <line x1="230" y1="0" x2="230" y2="112" stroke="#64748B" strokeDasharray="6 6" strokeWidth="1.5" />
            <line x1="230" y1="248" x2="230" y2="360" stroke="#64748B" strokeDasharray="6 6" strokeWidth="1.5" />
            <line x1="0" y1="180" x2="162" y2="180" stroke="#64748B" strokeDasharray="6 6" strokeWidth="1.5" />
            <line x1="298" y1="180" x2="460" y2="180" stroke="#64748B" strokeDasharray="6 6" strokeWidth="1.5" />

            {/* Crosswalks */}
            {[190, 206, 222, 238, 254, 268].map((x) => (
              <g key={`px-${x}`}>
                <rect x={x - 3} y="116" width="6" height="12" fill={pedActive ? '#37D6A0' : '#94A3B8'} fillOpacity={pedActive ? 0.95 : 0.45} rx="1" />
                <rect x={x - 3} y="232" width="6" height="12" fill={pedActive ? '#37D6A0' : '#94A3B8'} fillOpacity={pedActive ? 0.95 : 0.45} rx="1" />
              </g>
            ))}

            {/* Queued Vehicles North Approach */}
            {Array.from({ length: Math.min(6, Math.ceil(queues.N / 2)) }).map((_, idx) => (
              <rect
                key={`q-n-${idx}`}
                x="196"
                y={90 - idx * 16}
                width="18"
                height={idx === 2 ? 14 : 11}
                rx="2.5"
                fill={mode === 'Emergency Priority' && idx === 0 ? '#F46B78' : idx === 2 ? '#FFB547' : '#20C6D7'}
              />
            ))}
            {/* Queued Vehicles South Approach */}
            {Array.from({ length: Math.min(6, Math.ceil(queues.S / 2)) }).map((_, idx) => (
              <rect
                key={`q-s-${idx}`}
                x="246"
                y={255 + idx * 16}
                width="18"
                height={idx === 1 ? 14 : 11}
                rx="2.5"
                fill={idx === 1 ? '#FFB547' : '#38BDF8'}
              />
            ))}
            {/* Queued Vehicles West Approach */}
            {Array.from({ length: Math.min(6, Math.ceil(queues.W / 2)) }).map((_, idx) => (
              <rect
                key={`q-w-${idx}`}
                x={142 - idx * 20}
                y="194"
                width="15"
                height="16"
                rx="2.5"
                fill="#A78BFA"
              />
            ))}
            {/* Queued Vehicles East Approach */}
            {Array.from({ length: Math.min(6, Math.ceil(queues.E / 2)) }).map((_, idx) => (
              <rect
                key={`q-e-${idx}`}
                x={304 + idx * 20}
                y="150"
                width="15"
                height="16"
                rx="2.5"
                fill="#37D6A0"
              />
            ))}

            {/* Signal Lamps: NS */}
            <g transform="translate(154, 98)">
              <rect x="-10" y="-22" width="20" height="44" rx="4" fill="#061A3A" stroke="#334155" />
              <circle cx="0" cy="-12" r="4.5" fill={nsSignal === 'red' ? '#F46B78' : '#334155'} />
              <circle cx="0" cy="0" r="4.5" fill={nsSignal === 'amber' ? '#FFB547' : '#334155'} />
              <circle cx="0" cy="12" r="4.5" fill={nsSignal === 'green' ? '#37D6A0' : '#334155'} />
              <text x="0" y="34" textAnchor="middle" fill="#94A3B8" fontSize="9" fontWeight="bold">N/S</text>
            </g>

            {/* Signal Lamps: EW */}
            <g transform="translate(306, 260)">
              <rect x="-10" y="-22" width="20" height="44" rx="4" fill="#061A3A" stroke="#334155" />
              <circle cx="0" cy="-12" r="4.5" fill={ewSignal === 'red' ? '#F46B78' : '#334155'} />
              <circle cx="0" cy="0" r="4.5" fill={ewSignal === 'amber' ? '#FFB547' : '#334155'} />
              <circle cx="0" cy="12" r="4.5" fill={ewSignal === 'green' ? '#37D6A0' : '#334155'} />
              <text x="0" y="34" textAnchor="middle" fill="#94A3B8" fontSize="9" fontWeight="bold">E/W</text>
            </g>

            {/* Pedestrian Indicator */}
            <rect x="192" y="166" width="76" height="28" rx="6" fill="#061A3A" fillOpacity="0.92" stroke="#20C6D7" strokeOpacity="0.5" />
            <text x="230" y="183" textAnchor="middle" fill={pedActive ? '#37D6A0' : '#F4F8FF'} fontSize="10" fontFamily="monospace" fontWeight="bold">
              {pedActive ? 'PED WALK' : `${remainingSec}s`}
            </text>
          </svg>

          <div className="grid grid-cols-4 gap-2 text-center text-xs">
            {[
              { label: 'North Q', val: Math.round(queues.N) },
              { label: 'South Q', val: Math.round(queues.S) },
              { label: 'East Q', val: Math.round(queues.E) },
              { label: 'West Q', val: Math.round(queues.W) },
            ].map((q) => (
              <div key={q.label} className="rounded-lg border border-[#20C6D7]/25 bg-[#101B32] p-2.5">
                <p className="text-[11px] text-[#74839A]">{q.label}</p>
                <p className="font-mono text-base font-bold text-[#F4F8FF]">{q.val} veh</p>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Deterministic Adaptive Controls */}
        <div className="lg:col-span-5 rounded-xl border border-[#DDE5F0] bg-white p-5 space-y-5">
          {junctions.length > 0 && (
            <div className="space-y-1.5">
              <label
                htmlFor="sim-junction-select"
                className="block text-xs font-semibold uppercase tracking-wider text-[#74839A]"
              >
                Target Registered Junction (Visual Context)
              </label>
              <select
                id="sim-junction-select"
                value={selectedJunctionId}
                onChange={(e) => setSelectedJunctionId(e.target.value)}
                className="h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
              >
                {junctions.map((j) => (
                  <option key={j.junctionId} value={j.junctionId}>
                    {j.name} ({j.junctionId})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-2">
            <span className="block text-xs font-semibold uppercase tracking-wider text-[#74839A]">
              Signal Operating Mode
            </span>
            <div className="grid grid-cols-2 gap-2">
              {['Fixed', 'Adaptive', 'Emergency Priority', 'Manual Demo'].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={`rounded-lg border px-3 py-2 text-xs font-semibold text-left transition-colors cursor-pointer ${
                    mode === m
                      ? 'border-[#101B32] bg-[#101B32] text-white'
                      : 'border-slate-200 bg-[#F5F7FB] text-[#17243A] hover:bg-slate-100'
                  }`}
                >
                  <TrafficCone className="inline h-3.5 w-3.5 mr-1 text-[#20C6D7]" aria-hidden="true" />
                  {m}
                </button>
              ))}
            </div>
          </div>

          {mode === 'Manual Demo' && (
            <div className="rounded-lg border border-sky-200 bg-sky-50 p-3 space-y-2">
              <p className="text-xs font-semibold text-sky-900">
                Manual Phase Request (Clearance Interlock Enforced)
              </p>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" onClick={() => handleManualRequest('NS')}>
                  Switch to N/S Green
                </Button>
                <Button variant="secondary" size="sm" onClick={() => handleManualRequest('EW')}>
                  Switch to E/W Green
                </Button>
              </div>
            </div>
          )}

          <div className="space-y-3 border-t border-slate-100 pt-4">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#74839A]">
              <Sliders className="h-3.5 w-3.5 text-[#20C6D7]" aria-hidden="true" />
              Simulated Approach Arrival Density
            </p>
            {[
              { key: 'north', label: 'Northbound Arrival Rate' },
              { key: 'south', label: 'Southbound Arrival Rate' },
              { key: 'east', label: 'Eastbound Arrival Rate' },
              { key: 'west', label: 'Westbound Arrival Rate' },
            ].map((item) => (
              <div key={item.key} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <label htmlFor={`density-${item.key}`} className="text-[#17243A] font-medium">
                    {item.label}
                  </label>
                  <span className="font-mono font-semibold text-[#101B32]">
                    {density[item.key]} units/min
                  </span>
                </div>
                <input
                  id={`density-${item.key}`}
                  type="range"
                  min={1}
                  max={25}
                  value={density[item.key]}
                  onChange={(e) =>
                    setDensity((p) => ({ ...p, [item.key]: Number(e.target.value) }))
                  }
                  className="w-full accent-[#101B32]"
                />
              </div>
            ))}
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={includePedestrianPhase}
              onChange={(e) => setIncludePedestrianPhase(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300"
            />
            <span>Include Pedestrian Walk Interval ({PED_SEC}s after All-Red clearance)</span>
          </label>

          <div className="rounded-lg border border-slate-200 bg-[#F5F7FB] p-3.5 text-xs space-y-1">
            <p className="font-semibold text-[#17243A]">
              Deterministic Adaptive Allocation Readout (Cycles: {cyclesCompleted})
            </p>
            <p className="text-[#74839A]">
              Min/Max Green: {MIN_GREEN_SEC}s–{MAX_GREEN_SEC}s • Yellow: {YELLOW_SEC}s • All-Red Clearance: {ALL_RED_SEC}s
            </p>
            <p className="font-mono text-[#101B32]">
              Next N/S Green: {nextAdaptiveEstimate.nsGreen}s (Q={nextAdaptiveEstimate.nsTotal}) • Next E/W Green: {nextAdaptiveEstimate.ewGreen}s (Q={nextAdaptiveEstimate.ewTotal})
            </p>
          </div>
        </div>
      </div>

      {/* Stage 3: Traffic Performance Intelligence Comparison */}
      {!compact && (
        <div className="rounded-xl border border-[#DDE5F0] bg-white p-5 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-[#20C6D7]" aria-hidden="true" />
                <h2 className="text-base font-bold text-[#101B2D]">
                  Traffic Performance Intelligence — Timing Mode Comparison
                </h2>
              </div>
              <p className="text-xs text-[#74839A]">
                Side-by-side deterministic benchmark of Fixed Timing vs. Adaptive Timing vs.
                Emergency Priority under your current approach arrival sliders (N/S demand share:{' '}
                <strong>{performanceComparison.deltaSummary?.nsDemandRatioPct ?? 0}%</strong>).
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="amber">SIMULATION METRIC — Not Physical Hardware</Badge>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setShowFormulas((v) => !v)}
              >
                <Info className="h-3.5 w-3.5" aria-hidden="true" />
                {showFormulas ? 'Hide Formulas' : 'View Formulas'}
              </Button>
            </div>
          </div>

          {!performanceComparison.sufficient ? (
            <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
              Insufficient arrival demand configured to compute signal performance metrics.
            </p>
          ) : (
            <>
              {/* Visual Comparative Bar Charts */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div className="rounded-lg border border-slate-200 bg-[#F5F7FB] p-4 space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#17243A]">
                    Average Waiting Time (Seconds — Lower is Better)
                  </p>
                  {performanceComparison.benchmarks.map((b) => (
                    <div key={`wait-${b.mode}`} className="space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span className="font-medium text-slate-700">{b.mode}</span>
                        <span className="font-mono font-semibold text-[#101B2D]">
                          {b.avgWaitingTimeSec}s
                        </span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-slate-200 overflow-hidden">
                        <div
                          style={{
                            width: `${Math.max(8, Math.round((b.avgWaitingTimeSec / maxWaitSec) * 100))}%`,
                          }}
                          className={`h-full rounded-full ${
                            b.mode === 'Adaptive'
                              ? 'bg-emerald-600'
                              : b.mode === 'Emergency Priority'
                                ? 'bg-amber-500'
                                : 'bg-[#101B2D]'
                          }`}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="rounded-lg border border-slate-200 bg-[#F5F7FB] p-4 space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#17243A]">
                    Simulated Throughput (Vehicles / Hour — Higher is Better)
                  </p>
                  {performanceComparison.benchmarks.map((b) => (
                    <div key={`tp-${b.mode}`} className="space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span className="font-medium text-slate-700">{b.mode}</span>
                        <span className="font-mono font-semibold text-[#101B2D]">
                          {b.throughputVehPerHour.toLocaleString('en-IN')} veh/hr
                        </span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-slate-200 overflow-hidden">
                        <div
                          style={{
                            width: `${Math.max(8, Math.round((b.throughputVehPerHour / maxThroughput) * 100))}%`,
                          }}
                          className={`h-full rounded-full ${
                            b.mode === 'Adaptive'
                              ? 'bg-[#20C6D7]'
                              : b.mode === 'Emergency Priority'
                                ? 'bg-amber-500'
                                : 'bg-[#101B2D]'
                          }`}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Full Comparative Metrics Table */}
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-600">
                    <tr>
                      <th className="px-3 py-2.5">Timing Mode</th>
                      <th className="px-3 py-2.5">Green Split (N/S · E/W)</th>
                      <th className="px-3 py-2.5">Avg Wait</th>
                      <th className="px-3 py-2.5">Intersection Delay</th>
                      <th className="px-3 py-2.5">Max Queue</th>
                      <th className="px-3 py-2.5">Throughput</th>
                      <th className="px-3 py-2.5">Pedestrian Wait</th>
                      <th className="px-3 py-2.5">Green Util.</th>
                      <th className="px-3 py-2.5">Emergency Priority</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {performanceComparison.benchmarks.map((b) => (
                      <tr
                        key={b.mode}
                        className={b.mode === mode ? 'bg-sky-50/60 font-semibold' : 'bg-white'}
                      >
                        <td className="px-3 py-2.5 font-semibold text-[#101B2D]">
                          {b.mode}
                          {b.mode === mode && (
                            <span className="ml-1.5 rounded bg-[#101B2D] px-1.5 py-0.5 text-[9px] text-white">
                              Active
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 font-mono">
                          {b.nsGreenSec}s · {b.ewGreenSec}s (C={b.cycleSec}s)
                        </td>
                        <td className="px-3 py-2.5 font-mono">{b.avgWaitingTimeSec}s</td>
                        <td className="px-3 py-2.5 font-mono">{b.intersectionDelaySec}s</td>
                        <td className="px-3 py-2.5 font-mono">{b.maxQueueVehicles} veh</td>
                        <td className="px-3 py-2.5 font-mono">
                          {b.throughputVehPerHour.toLocaleString('en-IN')}/hr
                        </td>
                        <td className="px-3 py-2.5 font-mono">
                          {b.pedestrianWaitSec != null ? `${b.pedestrianWaitSec}s` : 'Disabled'}
                        </td>
                        <td className="px-3 py-2.5 font-mono">{b.greenUtilizationPct}%</td>
                        <td className="px-3 py-2.5 font-mono">
                          {b.emergencyPriorityDurationSec > 0
                            ? `${b.emergencyPriorityDurationSec}s hold`
                            : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {showFormulas && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2 text-xs">
                  <p className="font-semibold text-[#101B2D]">
                    Deterministic Performance Formulas (Webster-Inspired Simulation Model)
                  </p>
                  <ul className="space-y-1.5 text-slate-600">
                    {performanceComparison.formulas.map((f) => (
                      <li key={f.metric}>
                        <strong className="text-[#17243A]">{f.metric}:</strong> {f.formula}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}
