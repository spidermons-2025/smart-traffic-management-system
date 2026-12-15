import {
  computeAdaptiveGreenSeconds,
  SIGNAL_MAX_GREEN_SEC,
  SIGNAL_MIN_GREEN_SEC,
} from './mobilityMath.js'

/**
 * Deterministic Traffic Signal Performance Intelligence Engine (Simulation-Only).
 *
 * Computes transparent comparative benchmarks across:
 * 1. Fixed Timing (12s N/S, 12s E/W)
 * 2. Adaptive Timing (queue-weighted proportional green allocation)
 * 3. Emergency Priority (22s N/S corridor priority, 8s E/W recovery)
 *
 * Uses a deterministic Webster-inspired uniform + saturation delay model so every
 * reported number can be verified mathematically from the configured arrival rates.
 */

const YELLOW_SEC = 3
const ALL_RED_SEC = 2
const PED_WALK_SEC = 7
const SATURATION_FLOW_VEH_PER_SEC = 0.85 // matches AdaptiveSignalSimulator drain rate

function computeSingleModeBenchmark({
  mode,
  nsArrivalPerMin,
  ewArrivalPerMin,
  includePedestrianPhase,
}) {
  const nsQ = Math.max(1, nsArrivalPerMin)
  const ewQ = Math.max(1, ewArrivalPerMin)

  let nsGreen
  let ewGreen
  let emergencyPriorityDurationSec = 0

  if (mode === 'Fixed') {
    nsGreen = 12
    ewGreen = 12
  } else if (mode === 'Emergency Priority') {
    nsGreen = 22
    ewGreen = SIGNAL_MIN_GREEN_SEC
    emergencyPriorityDurationSec = nsGreen
  } else {
    // Adaptive
    nsGreen = computeAdaptiveGreenSeconds(nsQ, ewQ, 'Adaptive')
    ewGreen = computeAdaptiveGreenSeconds(ewQ, nsQ, 'Adaptive')
  }

  const lostTimePerCycle =
    YELLOW_SEC * 2 + ALL_RED_SEC * (includePedestrianPhase ? 3 : 2)
  const pedTime = includePedestrianPhase ? PED_WALK_SEC : 0
  const cycleSec = nsGreen + ewGreen + lostTimePerCycle + pedTime

  // Arrival rates in vehicles per second (two approaches per axis combined)
  const lambdaNS = nsArrivalPerMin / 60
  const lambdaEW = ewArrivalPerMin / 60
  const totalLambda = lambdaNS + lambdaEW

  // Effective capacity per cycle per axis (veh/cycle)
  const capNS = nsGreen * SATURATION_FLOW_VEH_PER_SEC
  const capEW = ewGreen * SATURATION_FLOW_VEH_PER_SEC

  const arrivalsNSPerCycle = lambdaNS * cycleSec
  const arrivalsEWPerCycle = lambdaEW * cycleSec

  // Degree of saturation (x = arrivals / capacity), capped for numerical stability
  const xNS = capNS > 0 ? Math.min(1.4, arrivalsNSPerCycle / capNS) : 1.4
  const xEW = capEW > 0 ? Math.min(1.4, arrivalsEWPerCycle / capEW) : 1.4

  // Webster uniform delay: d1 = 0.5 * C * (1 - g/C)^2 / (1 - min(0.95, x) * (g/C))
  const gRatioNS = nsGreen / cycleSec
  const gRatioEW = ewGreen / cycleSec

  const dUniformNS =
    (0.5 * cycleSec * (1 - gRatioNS) ** 2) /
    Math.max(0.12, 1 - Math.min(0.92, xNS) * gRatioNS)
  const dUniformEW =
    (0.5 * cycleSec * (1 - gRatioEW) ** 2) /
    Math.max(0.12, 1 - Math.min(0.92, xEW) * gRatioEW)

  // Deterministic overflow delay penalty when x > 0.75
  const dOverflowNS = xNS > 0.75 ? Math.pow(xNS - 0.75, 2) * 48 : 0
  const dOverflowEW = xEW > 0.75 ? Math.pow(xEW - 0.75, 2) * 48 : 0

  const delayNS = dUniformNS + dOverflowNS
  const delayEW = dUniformEW + dOverflowEW

  // Volume-weighted intersection average waiting time & total delay
  const avgWaitingTimeSec =
    totalLambda > 0
      ? Number(((delayNS * lambdaNS + delayEW * lambdaEW) / totalLambda).toFixed(1))
      : 0

  // Intersection delay includes deceleration/startup lost time (~2.4s per stopped vehicle)
  const intersectionDelaySec = Number((avgWaitingTimeSec + 2.4).toFixed(1))

  // Maximum queue formed during red phase + residual overflow
  const redNS = cycleSec - nsGreen
  const redEW = cycleSec - ewGreen
  const maxQueueNS = lambdaNS * redNS + Math.max(0, arrivalsNSPerCycle - capNS)
  const maxQueueEW = lambdaEW * redEW + Math.max(0, arrivalsEWPerCycle - capEW)
  const maxQueueVehicles = Math.max(1, Math.round(Math.max(maxQueueNS, maxQueueEW)))

  // Served throughput per hour (bounded by capacity per cycle)
  const servedPerCycle =
    Math.min(arrivalsNSPerCycle, capNS) + Math.min(arrivalsEWPerCycle, capEW)
  const throughputVehPerHour = Math.round((servedPerCycle / cycleSec) * 3600)

  // Pedestrian average waiting time (half of non-walk time when walk phase enabled)
  const pedestrianWaitSec = includePedestrianPhase
    ? Number(((cycleSec - PED_WALK_SEC) / 2).toFixed(1))
    : null

  // Green utilization: ratio of demand served to available green capacity (0–100%)
  const totalCapPerCycle = capNS + capEW
  const greenUtilizationPct =
    totalCapPerCycle > 0
      ? Math.min(100, Math.round((servedPerCycle / totalCapPerCycle) * 100))
      : 0

  return {
    mode,
    nsGreenSec: nsGreen,
    ewGreenSec: ewGreen,
    cycleSec,
    avgWaitingTimeSec,
    maxQueueVehicles,
    throughputVehPerHour,
    intersectionDelaySec,
    pedestrianWaitSec,
    greenUtilizationPct,
    emergencyPriorityDurationSec,
  }
}

/**
 * Compares Fixed Timing, Adaptive Timing, and Emergency Priority using the
 * current approach densities configured in the simulator.
 */
export function computeTrafficPerformanceComparison(
  density = { north: 12, south: 10, east: 6, west: 7 },
  includePedestrianPhase = true
) {
  const north = Math.max(0, Number(density.north || 0))
  const south = Math.max(0, Number(density.south || 0))
  const east = Math.max(0, Number(density.east || 0))
  const west = Math.max(0, Number(density.west || 0))

  const nsArrivalPerMin = north + south
  const ewArrivalPerMin = east + west

  if (nsArrivalPerMin + ewArrivalPerMin <= 0) {
    return {
      sufficient: false,
      benchmarks: [],
      deltaSummary: null,
      formulas: PERFORMANCE_FORMULA_EXPLANATIONS,
    }
  }

  const fixed = computeSingleModeBenchmark({
    mode: 'Fixed',
    nsArrivalPerMin,
    ewArrivalPerMin,
    includePedestrianPhase,
  })
  const adaptive = computeSingleModeBenchmark({
    mode: 'Adaptive',
    nsArrivalPerMin,
    ewArrivalPerMin,
    includePedestrianPhase,
  })
  const emergency = computeSingleModeBenchmark({
    mode: 'Emergency Priority',
    nsArrivalPerMin,
    ewArrivalPerMin,
    includePedestrianPhase,
  })

  const waitChangePct =
    fixed.avgWaitingTimeSec > 0
      ? Number(
          (
            ((fixed.avgWaitingTimeSec - adaptive.avgWaitingTimeSec) /
              fixed.avgWaitingTimeSec) *
            100
          ).toFixed(1)
        )
      : 0

  const queueDelta = fixed.maxQueueVehicles - adaptive.maxQueueVehicles

  return {
    sufficient: true,
    benchmarks: [fixed, adaptive, emergency],
    deltaSummary: {
      adaptiveWaitReductionPct: waitChangePct,
      adaptiveQueueReduction: queueDelta,
      nsDemandRatioPct: Math.round(
        (nsArrivalPerMin / (nsArrivalPerMin + ewArrivalPerMin)) * 100
      ),
      maxGreenBoundSec: SIGNAL_MAX_GREEN_SEC,
      minGreenBoundSec: SIGNAL_MIN_GREEN_SEC,
    },
    formulas: PERFORMANCE_FORMULA_EXPLANATIONS,
  }
}

export const PERFORMANCE_FORMULA_EXPLANATIONS = [
  {
    metric: 'Average Waiting Time (s)',
    formula:
      'Webster uniform delay 0.5·C·(1 - g/C)² / (1 - x·g/C) + overflow penalty when saturation x > 0.75, weighted by axis arrival rate.',
  },
  {
    metric: 'Maximum Queue Length (veh)',
    formula: 'Peak red-interval arrivals (λ · R) plus residual overflow beyond cycle green capacity (g · 0.85 veh/s).',
  },
  {
    metric: 'Throughput (veh/hr)',
    formula: '(min(arrivals_NS, cap_NS) + min(arrivals_EW, cap_EW)) / C × 3600.',
  },
  {
    metric: 'Signal Green Utilization (%)',
    formula: 'Served vehicles per cycle ÷ total green capacity per cycle × 100.',
  },
  {
    metric: 'Pedestrian Waiting Time (s)',
    formula: '(Cycle Length − 7s Walk Interval) ÷ 2 when pedestrian phase is enabled.',
  },
]
