/**
 * Pure utilities for Mappls Web Maps JS SDK integration, XSS-safe popup rendering,
 * and transforming authentic Firestore incident/hotspot/junction records into map markers.
 */

const VALID_COORD_RANGE = {
  minLat: -90,
  maxLat: 90,
  minLng: -180,
  maxLng: 180,
}

export function getMapplsApiKey() {
  return String(import.meta.env?.VITE_MAPPLS_API_KEY || '').trim()
}

export function isMapplsTrafficEnabledByEnv() {
  return String(import.meta.env?.VITE_MAPPLS_ENABLE_TRAFFIC || '').trim().toLowerCase() === 'true'
}

export function isValidCoordinatePair(latitude, longitude) {
  if (typeof latitude !== 'number' || typeof longitude !== 'number') return false
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return false
  if (latitude === 0 && longitude === 0) return false
  return (
    latitude >= VALID_COORD_RANGE.minLat &&
    latitude <= VALID_COORD_RANGE.maxLat &&
    longitude >= VALID_COORD_RANGE.minLng &&
    longitude <= VALID_COORD_RANGE.maxLng
  )
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

const STATUS_STYLE_LOOKUP = {
  Submitted: { color: '#D97706', bg: '#FEF3C7', text: '#92400E', label: 'Submitted' },
  'Pending Review': { color: '#D97706', bg: '#FEF3C7', text: '#92400E', label: 'Pending Review' },
  Pending: { color: '#D97706', bg: '#FEF3C7', text: '#92400E', label: 'Pending' },
  Maintenance: { color: '#D97706', bg: '#FEF3C7', text: '#92400E', label: 'Maintenance' },
  'Under Review': { color: '#0284C7', bg: '#E0F2FE', text: '#075985', label: 'Under Review' },
  Assigned: { color: '#0284C7', bg: '#E0F2FE', text: '#075985', label: 'Assigned' },
  Operational: { color: '#0891B2', bg: '#CFFAFE', text: '#155E75', label: 'Operational' },
  'In Progress': { color: '#7C3AED', bg: '#EDE9FE', text: '#5B21B6', label: 'In Progress' },
  'Emergency Priority': { color: '#7C3AED', bg: '#EDE9FE', text: '#5B21B6', label: 'Emergency Priority' },
  Escalated: { color: '#DC2626', bg: '#FEE2E2', text: '#991B1B', label: 'Escalated' },
  Critical: { color: '#DC2626', bg: '#FEE2E2', text: '#991B1B', label: 'Critical' },
  Offline: { color: '#64748B', bg: '#F1F5F9', text: '#334155', label: 'Offline' },
  Resolved: { color: '#059669', bg: '#D1FAE5', text: '#065F46', label: 'Resolved' },
  Approved: { color: '#059669', bg: '#D1FAE5', text: '#065F46', label: 'Approved' },
  Closed: { color: '#059669', bg: '#D1FAE5', text: '#065F46', label: 'Closed' },
  'Violation Hotspot': { color: '#F5A623', bg: '#FEF3D9', text: '#8F5A00', label: 'Violation Hotspot' },
  'High Exposure': { color: '#DC2626', bg: '#FEE2E2', text: '#991B1B', label: 'High Exposure' },
}

export function getMarkerStatusAppearance(status) {
  return (
    STATUS_STYLE_LOOKUP[String(status || '').trim()] || {
      color: '#101B32',
      bg: '#E2E8F0',
      text: '#1E293B',
      label: String(status || 'Recorded'),
    }
  )
}

/**
 * Converts actual Firestore incidents, violation hotspot aggregates, and junctions
 * into standardized geo-marker items without fabricating any missing coordinates.
 */
export function buildFirestoreMapPoints({
  incidents = [],
  hotspotPoints = [],
  junctions = [],
} = {}) {
  const markers = []
  let unmappedIncidentsCount = 0

  for (const inc of incidents) {
    if (!isValidCoordinatePair(inc?.latitude, inc?.longitude)) {
      unmappedIncidentsCount += 1
      continue
    }
    const status = inc.status || 'Submitted'
    const appearance = getMarkerStatusAppearance(status)
    markers.push({
      id: `inc-${inc.incidentId || inc.id}`,
      recordId: inc.incidentId || inc.id,
      kind: 'incident',
      kindLabel: 'Traffic Incident',
      title: inc.category || 'Traffic Incident',
      location: inc.location || 'Recorded Location',
      details: inc.description || `${inc.severity || 'Reported'} severity incident`,
      severity: inc.severity || 'Medium',
      dateLabel: inc.createdAt || inc.createdIsoDate || inc.updatedAt || 'Timestamp unavailable',
      status,
      color: appearance.color,
      appearance,
      latitude: inc.latitude,
      longitude: inc.longitude,
      raw: inc,
    })
  }

  for (const pt of hotspotPoints) {
    if (!isValidCoordinatePair(pt?.latitude, pt?.longitude)) continue
    const status = pt.totalViolations >= 5 ? 'High Exposure' : 'Violation Hotspot'
    const appearance = getMarkerStatusAppearance(status)
    markers.push({
      id: `hot-${pt.location}`,
      recordId: pt.location,
      kind: 'hotspot',
      kindLabel: 'Violation Hotspot',
      title: `${pt.location} (${pt.totalViolations} recorded)`,
      location: pt.location,
      details: `Top violation: ${pt.topCategory || 'Mixed'} • Pending: ${pt.pendingCount || 0} • Approved: ${pt.approvedCount || 0}`,
      severity: pt.totalViolations >= 5 ? 'High' : 'Medium',
      dateLabel: `${pt.totalViolations} filtered Firestore violation(s)`,
      status,
      color: appearance.color,
      appearance,
      latitude: pt.latitude,
      longitude: pt.longitude,
      raw: pt,
    })
  }

  for (const jnc of junctions) {
    if (!isValidCoordinatePair(jnc?.latitude, jnc?.longitude)) continue
    const status =
      jnc.currentSignalState === 'Emergency Priority'
        ? 'Emergency Priority'
        : jnc.operationalStatus || 'Operational'
    const appearance = getMarkerStatusAppearance(status)
    markers.push({
      id: `jnc-${jnc.junctionId || jnc.id}`,
      recordId: jnc.junctionId || jnc.id,
      kind: 'junction',
      kindLabel: 'Monitored Junction',
      title: jnc.name || jnc.junctionId || 'Traffic Junction',
      location: jnc.corridor || jnc.zone || jnc.name || 'Corridor Junction',
      details: `Signal: ${jnc.currentSignalState || 'Normal'} • Mode: ${jnc.signalMode || 'Fixed'}`,
      severity: status === 'Offline' ? 'High' : 'Low',
      dateLabel: jnc.updatedAt || 'Active Registry Record',
      status,
      color: appearance.color,
      appearance,
      latitude: jnc.latitude,
      longitude: jnc.longitude,
      raw: jnc,
    })
  }

  return {
    markers,
    unmappedIncidentsCount,
    counts: {
      total: markers.length,
      incident: markers.filter((m) => m.kind === 'incident').length,
      hotspot: markers.filter((m) => m.kind === 'hotspot').length,
      junction: markers.filter((m) => m.kind === 'junction').length,
    },
  }
}

export function buildMarkerPinSvgHtml({ color = '#101B32', kind = 'incident' }) {
  const safeColor = escapeHtml(color)
  const glyph =
    kind === 'incident'
      ? '<path d="M12 7v4m0 3h.01" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/>'
      : kind === 'hotspot'
        ? '<circle cx="12" cy="10.5" r="3" fill="#FFFFFF"/>'
        : '<rect x="9.5" y="8" width="5" height="5" rx="1" fill="#FFFFFF"/>'

  return `<div style="cursor:pointer;transform:translate(-50%,-100%);filter:drop-shadow(0 3px 6px rgba(16,27,50,0.35));">
    <svg width="30" height="38" viewBox="0 0 24 30" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M12 1C6.48 1 2 5.48 2 11c0 7.2 8.7 16.5 9.48 17.32a.72.72 0 0 0 1.04 0C13.3 27.5 22 18.2 22 11c0-5.52-4.48-10-10-10z" fill="${safeColor}" stroke="#FFFFFF" stroke-width="1.6"/>
      ${glyph}
    </svg>
  </div>`
}

export function buildMarkerPopupHtml(point) {
  const appearance = point?.appearance || getMarkerStatusAppearance(point?.status)
  return `<div style="font-family:Inter,system-ui,sans-serif;min-width:220px;max-width:290px;padding:4px 2px;color:#17243A;line-height:1.45;">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;">
      <span style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:#64748B;">${escapeHtml(point.kindLabel)}</span>
      <span style="font-size:10px;font-weight:700;padding:2px 7px;border-radius:999px;background:${escapeHtml(appearance.bg)};color:${escapeHtml(appearance.text)};">${escapeHtml(point.status)}</span>
    </div>
    <p style="margin:0 0 4px 0;font-size:13px;font-weight:700;color:#101B2D;">${escapeHtml(point.title)}</p>
    <p style="margin:0 0 6px 0;font-size:11px;color:#475569;">${escapeHtml(point.details)}</p>
    <div style="border-top:1px solid #E2E8F0;padding-top:6px;font-size:11px;color:#334155;">
      <div><strong>Location:</strong> ${escapeHtml(point.location)}</div>
      <div><strong>Date / Scope:</strong> ${escapeHtml(point.dateLabel)}</div>
      <div style="font-family:ui-monospace,monospace;font-size:10px;color:#64748B;margin-top:2px;">${Number(point.latitude).toFixed(4)}, ${Number(point.longitude).toFixed(4)}</div>
    </div>
  </div>`
}
