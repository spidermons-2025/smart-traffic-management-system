/**
 * Shared formatting helpers for currency, dates, and display values across portals.
 */

export function formatInr(amount) {
  return `₹${Number(amount || 0).toLocaleString('en-IN')}`
}

export function formatRecordId(id) {
  return String(id || '—')
}
