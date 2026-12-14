/**
 * Dynamic local-date & timestamp utilities.
 * Keeps newly created records, daily metrics, analytics presets, and challan
 * reference numbers aligned with the user's current calendar date rather than a
 * frozen build constant. Historical seed records remain clearly marked as
 * illustrative demonstration fixtures.
 */

export function getTodayIsoDate(referenceDate = new Date()) {
  const year = referenceDate.getFullYear()
  const month = String(referenceDate.getMonth() + 1).padStart(2, '0')
  const day = String(referenceDate.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function getCurrentTimeHHMM(referenceDate = new Date()) {
  const hours = String(referenceDate.getHours()).padStart(2, '0')
  const minutes = String(referenceDate.getMinutes()).padStart(2, '0')
  return `${hours}:${minutes}`
}

export function getCurrentDateTimeLabel(referenceDate = new Date()) {
  return `${getTodayIsoDate(referenceDate)} ${getCurrentTimeHHMM(referenceDate)}`
}

export function getCurrentYear(referenceDate = new Date()) {
  return String(referenceDate.getFullYear())
}

export function addDaysToIsoDate(isoDate, deltaDays) {
  const match = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!match) return getTodayIsoDate()
  const [, y, m, d] = match
  const ms = Date.UTC(Number(y), Number(m) - 1, Number(d)) + Number(deltaDays) * 86400000
  const shifted = new Date(ms)
  const yyyy = shifted.getUTCFullYear()
  const mm = String(shifted.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(shifted.getUTCDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}
