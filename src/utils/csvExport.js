/**
 * Client-side CSV formatting and download utilities for Phase 6 demonstration reports.
 * Strictly exports the active filtered mock records and labels every export as
 * academic demonstration data.
 */

function escapeCsvCell(value) {
  const raw = value === null || value === undefined ? '' : String(value)
  // Guard against spreadsheet formula injection while keeping numeric negatives intact
  const safe = /^[=+@\t\r]/.test(raw) ? `'${raw}` : raw
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`
  }
  return safe
}

export function buildCsvContent({ title, headers, rows, filterSummary = '' }) {
  const lines = [
    `# Smart Traffic Violation & Road Safety Management System — DEMONSTRATION REPORT`,
    `# Report: ${title} (Sample Mock Data Only — Not Real-World Traffic or Revenue Records)`,
  ]
  if (filterSummary) {
    lines.push(`# Active Filters: ${filterSummary}`)
  }
  lines.push(headers.map((h) => escapeCsvCell(h.label)).join(','))
  for (const row of rows) {
    lines.push(headers.map((h) => escapeCsvCell(row[h.key])).join(','))
  }
  return lines.join('\n')
}

export function downloadCsvReport({
  filename,
  title,
  headers,
  rows,
  filterSummary = '',
}) {
  const csv = buildCsvContent({ title, headers, rows, filterSummary })
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.setAttribute('download', filename)
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
