/**
 * Shared formatting helpers for currency, dates, and display values across portals.
 */

export function formatInr(amount) {
  return `₹${Number(amount || 0).toLocaleString('en-IN')}`
}

export function formatRecordId(id) {
  return String(id || '—')
}

export function safeVehicleText(value, fallback = '—') {
  if (value === null || value === undefined) return fallback
  if (typeof value === 'object') return fallback
  const trimmed = String(value).trim()
  return trimmed.length > 0 ? trimmed : fallback
}

export function formatVehicleTimestamp(value, fallback = 'Not recorded') {
  if (value === null || value === undefined || value === '') return fallback
  if (typeof value === 'string' || typeof value === 'number') {
    const str = String(value).trim()
    return str || fallback
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? fallback : value.toLocaleString('en-IN')
  }
  if (typeof value === 'object') {
    if (typeof value.toDate === 'function') {
      try {
        const dt = value.toDate()
        return dt instanceof Date && !Number.isNaN(dt.getTime())
          ? dt.toLocaleString('en-IN')
          : fallback
      } catch {
        return fallback
      }
    }
    if (typeof value.seconds === 'number') {
      const dt = new Date(value.seconds * 1000)
      return Number.isNaN(dt.getTime()) ? fallback : dt.toLocaleString('en-IN')
    }
  }
  return fallback
}
