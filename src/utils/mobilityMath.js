/**
 * Pure deterministic calculations for Adaptive Signal Simulation and Statistical Forecasting.
 */

export const SIGNAL_MIN_GREEN_SEC = 8
export const SIGNAL_MAX_GREEN_SEC = 28

/**
 * Computes deterministic adaptive green duration (seconds) based on queue ratio
 * bounded safely within [SIGNAL_MIN_GREEN_SEC, SIGNAL_MAX_GREEN_SEC].
 */
export function computeAdaptiveGreenSeconds(activeQueue, opposingQueue, mode = 'Adaptive') {
  if (mode === 'Fixed') return 14
  if (mode === 'Emergency Priority') return 20
  const total = Math.max(1, activeQueue + opposingQueue)
  const share = activeQueue / total
  return Math.max(
    SIGNAL_MIN_GREEN_SEC,
    Math.min(
      SIGNAL_MAX_GREEN_SEC,
      Math.round(SIGNAL_MIN_GREEN_SEC + share * (SIGNAL_MAX_GREEN_SEC - SIGNAL_MIN_GREEN_SEC))
    )
  )
}

/**
 * Pure statistical forecast helper derived strictly from recorded timestamps.
 * Never fabricates traffic measurements.
 */
export function computeStatisticalForecast(violations = [], incidents = []) {
  const datedEvents = [
    ...violations
      .filter((v) => v.violationDate)
      .map((v) => ({
        date: String(v.violationDate).slice(0, 10),
        hour: Number(String(v.violationTime || '12:00').split(':')[0]),
        kind: 'Violation',
      })),
    ...incidents
      .filter((i) => i.createdIsoDate)
      .map((i) => ({
        date: String(i.createdIsoDate).slice(0, 10),
        hour: null,
        kind: 'Incident',
      })),
  ].filter((e) => /^\d{4}-\d{2}-\d{2}$/.test(e.date))

  const sampleSize = datedEvents.length
  if (sampleSize === 0) {
    return {
      sufficient: false,
      sampleSize: 0,
      distinctDays: 0,
      dateRangeLabel: 'No recorded dates',
      dailyAverage: 0,
      projectedNextDay: 0,
      trendDirection: 'Insufficient Data',
      peakHourLabel: 'Unavailable',
    }
  }

  const datesSorted = datedEvents.map((e) => e.date).sort()
  const minDate = datesSorted[0]
  const maxDate = datesSorted[datesSorted.length - 1]

  const dayBuckets = new Map()
  const hourBuckets = new Map()
  for (const ev of datedEvents) {
    dayBuckets.set(ev.date, (dayBuckets.get(ev.date) || 0) + 1)
    if (Number.isInteger(ev.hour) && ev.hour >= 0 && ev.hour <= 23) {
      hourBuckets.set(ev.hour, (hourBuckets.get(ev.hour) || 0) + 1)
    }
  }

  const orderedDays = Array.from(dayBuckets.entries()).sort((a, b) =>
    a[0].localeCompare(b[0])
  )
  const dailyCounts = orderedDays.map((d) => d[1])
  const dailyAverage = Number(
    (dailyCounts.reduce((s, v) => s + v, 0) / Math.max(1, dailyCounts.length)).toFixed(2)
  )

  let projectedNextDay = dailyAverage
  let trendDirection = 'Stable Baseline'
  if (dailyCounts.length >= 2) {
    const n = dailyCounts.length
    const xs = dailyCounts.map((_, i) => i)
    const meanX = (n - 1) / 2
    const meanY = dailyAverage
    let num = 0
    let den = 0
    for (let i = 0; i < n; i += 1) {
      num += (xs[i] - meanX) * (dailyCounts[i] - meanY)
      den += (xs[i] - meanX) ** 2
    }
    const slope = den > 0 ? num / den : 0
    projectedNextDay = Math.max(0, Number((meanY + slope * (n - meanX)).toFixed(1)))
    trendDirection =
      slope > 0.15 ? 'Upward Trend' : slope < -0.15 ? 'Downward Trend' : 'Flat / Stable'
  }

  let peakHourLabel = 'No hourly timestamps'
  if (hourBuckets.size > 0) {
    const topHour = Array.from(hourBuckets.entries()).sort((a, b) => b[1] - a[1])[0]
    const h = String(topHour[0]).padStart(2, '0')
    peakHourLabel = `${h}:00–${h}:59 (${topHour[1]} events)`
  }

  return {
    sufficient: dailyCounts.length >= 2,
    sampleSize,
    distinctDays: dailyCounts.length,
    dateRangeLabel: minDate === maxDate ? minDate : `${minDate} to ${maxDate}`,
    dailyAverage,
    projectedNextDay,
    trendDirection,
    peakHourLabel,
  }
}
