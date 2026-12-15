/**
 * Advanced Report Studio Engine for SmartTraffic 3.0.
 *
 * Covers all 9 operational domains with role-based permission checks,
 * multi-dimensional filtering, and standardized CSV/Print-PDF schemas.
 */

export const REPORT_DOMAINS = [
  { key: 'violations', label: 'Violation Reports', dataTier: 'LIVE FIRESTORE', roles: ['admin'] },
  { key: 'challans', label: 'E-Challan Reports', dataTier: 'LIVE FIRESTORE (DEMO FINES)', roles: ['admin'] },
  { key: 'payments', label: 'Payment Reports', dataTier: 'DEMO PAYMENT LEDGER', roles: ['admin'] },
  { key: 'incidents', label: 'Incident Reports', dataTier: 'LIVE FIRESTORE', roles: ['admin'] },
  { key: 'officers', label: 'Officer Activity Reports', dataTier: 'LIVE FIRESTORE', roles: ['admin'] },
  { key: 'junctions', label: 'Junction Performance Reports', dataTier: 'LIVE CONFIG + SIMULATED DENSITY', roles: ['admin'] },
  { key: 'emergencies', label: 'Emergency Operations Reports', dataTier: 'LIVE LOG + SIMULATED PRIORITY', roles: ['admin'] },
  { key: 'evidence', label: 'Evidence Audit Reports', dataTier: 'SHA-256 METADATA CHAIN', roles: ['admin'] },
  { key: 'audit', label: 'System Audit Reports', dataTier: 'APPEND-ONLY AUDIT TRAIL', roles: ['admin'] },
]

export function canAccessReportDomain(roleKey, domainKey) {
  const domain = REPORT_DOMAINS.find((d) => d.key === domainKey)
  if (!domain) return false
  return domain.roles.includes(roleKey)
}

function extractIsoDate(val) {
  const str = String(val || '').trim()
  const match = str.match(/(\d{4}-\d{2}-\d{2})/)
  return match ? match[1] : ''
}

function matchesDateRange(dateStr, dateFrom, dateTo) {
  if (!dateFrom && !dateTo) return true
  const iso = extractIsoDate(dateStr)
  if (!iso) return false
  if (dateFrom && iso < dateFrom) return false
  if (dateTo && iso > dateTo) return false
  return true
}

/**
 * Generates filtered, export-ready headers and rows for any of the 9 report domains.
 */
export function buildReportDataset(
  domainKey,
  datasets = {},
  filters = {},
  roleKey = 'admin'
) {
  if (!canAccessReportDomain(roleKey, domainKey)) {
    return {
      authorized: false,
      domain: null,
      headers: [],
      rows: [],
      error: 'Unauthorized: your current role does not permit exporting this report domain.',
    }
  }

  const domain = REPORT_DOMAINS.find((d) => d.key === domainKey)
  const {
    dateFrom = '',
    dateTo = '',
    officerId = 'all',
    junctionId = 'all',
    status = 'all',
    category = 'all',
    search = '',
  } = filters
  const q = String(search || '').trim().toLowerCase()

  const applyCommonText = (row) =>
    !q ||
    Object.values(row).some((v) => String(v ?? '').toLowerCase().includes(q))

  if (domainKey === 'violations') {
    const headers = [
      { key: 'violationId', label: 'Violation ID' },
      { key: 'registrationNumber', label: 'Vehicle Plate' },
      { key: 'violationType', label: 'Category' },
      { key: 'location', label: 'Location' },
      { key: 'dateTime', label: 'Date & Time' },
      { key: 'assignedOfficerName', label: 'Assigned Officer' },
      { key: 'reviewStatus', label: 'Status' },
      { key: 'fineAmountSnapshot', label: 'Fine Snapshot (INR)' },
    ]
    const rows = (datasets.violations || [])
      .filter((v) => {
        if (!matchesDateRange(v.violationDate || v.dateTime, dateFrom, dateTo)) return false
        if (officerId !== 'all' && v.assignedOfficerId !== officerId) return false
        if (status !== 'all' && v.reviewStatus !== status) return false
        if (category !== 'all' && v.violationType !== category) return false
        return true
      })
      .map((v) => ({
        violationId: v.violationId || v.id,
        registrationNumber: v.registrationNumber || '',
        violationType: v.violationType || '',
        location: v.location || '',
        dateTime: v.dateTime || v.violationDate || '',
        assignedOfficerName: v.assignedOfficerName || 'Unassigned',
        reviewStatus: v.reviewStatus || '',
        fineAmountSnapshot: Number(v.fineAmountSnapshot ?? v.fineAmount ?? 0),
      }))
      .filter(applyCommonText)
    return { authorized: true, domain, headers, rows }
  }

  if (domainKey === 'challans') {
    const headers = [
      { key: 'challanNumber', label: 'Challan Number' },
      { key: 'registrationNumber', label: 'Vehicle Plate' },
      { key: 'ownerName', label: 'Owner Name' },
      { key: 'violationType', label: 'Category' },
      { key: 'issuedAt', label: 'Issued At' },
      { key: 'fineAmount', label: 'Fine (INR)' },
      { key: 'status', label: 'Challan Status' },
      { key: 'paymentStatus', label: 'Payment Status' },
    ]
    const rows = (datasets.challans || [])
      .filter((c) => {
        if (!matchesDateRange(c.issuedAt, dateFrom, dateTo)) return false
        if (status !== 'all' && c.status !== status) return false
        if (category !== 'all' && c.violationType !== category) return false
        return true
      })
      .map((c) => ({
        challanNumber: c.challanNumber || c.challanId,
        registrationNumber: c.registrationNumber || '',
        ownerName: c.ownerName || '',
        violationType: c.violationType || '',
        issuedAt: c.issuedAt || '',
        fineAmount: Number(c.fineAmount ?? 0),
        status: c.status || '',
        paymentStatus: c.paymentStatus || 'Unpaid',
      }))
      .filter(applyCommonText)
    return { authorized: true, domain, headers, rows }
  }

  if (domainKey === 'payments') {
    const headers = [
      { key: 'transactionId', label: 'Transaction ID' },
      { key: 'challanNumber', label: 'Challan No' },
      { key: 'registrationNumber', label: 'Vehicle Plate' },
      { key: 'paymentMethod', label: 'Method' },
      { key: 'amount', label: 'Amount (INR)' },
      { key: 'paymentStatus', label: 'Status' },
      { key: 'completedAt', label: 'Timestamp' },
    ]
    const rows = (datasets.payments || [])
      .filter((p) => {
        if (!matchesDateRange(p.completedAt || p.initiatedAt, dateFrom, dateTo)) return false
        if (status !== 'all' && p.paymentStatus !== status) return false
        return true
      })
      .map((p) => ({
        transactionId: p.transactionId || p.paymentId,
        challanNumber: p.challanNumber || '',
        registrationNumber: p.registrationNumber || '',
        paymentMethod: p.paymentMethod || '',
        amount: Number(p.amount ?? 0),
        paymentStatus: p.paymentStatus || '',
        completedAt: p.completedAt || p.initiatedAt || '',
      }))
      .filter(applyCommonText)
    return { authorized: true, domain, headers, rows }
  }

  if (domainKey === 'incidents') {
    const headers = [
      { key: 'incidentId', label: 'Incident ID' },
      { key: 'category', label: 'Category' },
      { key: 'severity', label: 'Severity' },
      { key: 'location', label: 'Location' },
      { key: 'status', label: 'Status' },
      { key: 'assignedOfficerName', label: 'Assigned Officer' },
      { key: 'createdAt', label: 'Reported At' },
    ]
    const rows = (datasets.incidents || [])
      .filter((i) => {
        if (!matchesDateRange(i.createdIsoDate || i.createdAt, dateFrom, dateTo)) return false
        if (officerId !== 'all' && i.assignedOfficerId !== officerId) return false
        if (status !== 'all' && i.status !== status) return false
        if (category !== 'all' && i.category !== category) return false
        return true
      })
      .map((i) => ({
        incidentId: i.incidentId || i.id,
        category: i.category || '',
        severity: i.severity || '',
        location: i.location || '',
        status: i.status || '',
        assignedOfficerName: i.assignedOfficerName || 'Unassigned',
        createdAt: i.createdAt || i.createdIsoDate || '',
      }))
      .filter(applyCommonText)
    return { authorized: true, domain, headers, rows }
  }

  if (domainKey === 'officers') {
    const headers = [
      { key: 'officerId', label: 'Officer ID' },
      { key: 'name', label: 'Officer Name' },
      { key: 'badgeNumber', label: 'Badge' },
      { key: 'assignedZone', label: 'Assigned Zone' },
      { key: 'status', label: 'Account Status' },
      { key: 'assignedCases', label: 'Assigned Violations' },
      { key: 'pendingCases', label: 'Pending Reviews' },
    ]
    const rows = (datasets.officers || [])
      .filter((o) => {
        if (officerId !== 'all' && o.id !== officerId) return false
        if (status !== 'all' && o.status !== status) return false
        return true
      })
      .map((o) => ({
        officerId: o.id,
        name: o.name || o.fullName || '',
        badgeNumber: o.badgeNumber || '',
        assignedZone: o.assignedZone || '',
        status: o.status || '',
        assignedCases: Number(o.assignedCases ?? 0),
        pendingCases: Number(o.pendingCases ?? 0),
      }))
      .filter(applyCommonText)
    return { authorized: true, domain, headers, rows }
  }

  if (domainKey === 'junctions') {
    const headers = [
      { key: 'junctionId', label: 'Junction ID' },
      { key: 'name', label: 'Junction Name' },
      { key: 'corridor', label: 'Corridor' },
      { key: 'operationalStatus', label: 'Operational Status' },
      { key: 'currentSignalState', label: 'Signal Mode' },
      { key: 'trafficDensity', label: 'Density (Simulated)' },
      { key: 'updatedAt', label: 'Last Update' },
    ]
    const rows = (datasets.junctions || [])
      .filter((j) => {
        if (junctionId !== 'all' && j.junctionId !== junctionId) return false
        if (status !== 'all' && j.operationalStatus !== status) return false
        return true
      })
      .map((j) => ({
        junctionId: j.junctionId || j.id,
        name: j.name || '',
        corridor: j.corridor || '',
        operationalStatus: j.operationalStatus || 'Unknown',
        currentSignalState: j.currentSignalState || '',
        trafficDensity: j.trafficDensity || 'Unavailable',
        updatedAt: j.updatedAt || '',
      }))
      .filter(applyCommonText)
    return { authorized: true, domain, headers, rows }
  }

  if (domainKey === 'emergencies') {
    const headers = [
      { key: 'emergencyId', label: 'Emergency ID' },
      { key: 'vehicleCategory', label: 'Vehicle Category' },
      { key: 'originName', label: 'Origin' },
      { key: 'destinationName', label: 'Destination' },
      { key: 'distanceKm', label: 'Distance (km)' },
      { key: 'estimatedMinutes', label: 'Est. Time (min)' },
      { key: 'status', label: 'Status' },
      { key: 'createdAt', label: 'Created At' },
    ]
    const rows = (datasets.emergencies || [])
      .filter((e) => {
        if (!matchesDateRange(e.createdAt, dateFrom, dateTo)) return false
        if (status !== 'all' && e.status !== status) return false
        if (category !== 'all' && e.vehicleCategory !== category) return false
        return true
      })
      .map((e) => ({
        emergencyId: e.emergencyId || e.id,
        vehicleCategory: e.vehicleCategory || '',
        originName: e.originName || '',
        destinationName: e.destinationName || '',
        distanceKm: Number(e.distanceKm ?? 0),
        estimatedMinutes: Number(e.estimatedMinutes ?? 0),
        status: e.status || '',
        createdAt: e.createdAt || '',
      }))
      .filter(applyCommonText)
    return { authorized: true, domain, headers, rows }
  }

  if (domainKey === 'evidence') {
    const headers = [
      { key: 'evidenceId', label: 'Evidence ID' },
      { key: 'relatedType', label: 'Linked Type' },
      { key: 'relatedId', label: 'Linked ID' },
      { key: 'fileName', label: 'File Name' },
      { key: 'sha256Hash', label: 'SHA-256 Digest' },
      { key: 'uploadedByName', label: 'Uploaded By' },
      { key: 'accessCount', label: 'Audited Views' },
      { key: 'createdAt', label: 'Logged At' },
    ]
    const rows = (datasets.evidence || [])
      .filter((ev) => {
        if (!matchesDateRange(ev.createdAt, dateFrom, dateTo)) return false
        if (category !== 'all' && ev.relatedType !== category) return false
        return true
      })
      .map((ev) => ({
        evidenceId: ev.evidenceId || ev.id,
        relatedType: ev.relatedType || '',
        relatedId: ev.relatedId || '',
        fileName: ev.fileName || '',
        sha256Hash: ev.sha256Hash || '',
        uploadedByName: ev.uploadedByName || '',
        accessCount: Number(ev.accessCount ?? 0),
        createdAt: ev.createdAt || '',
      }))
      .filter(applyCommonText)
    return { authorized: true, domain, headers, rows }
  }

  // audit
  const headers = [
    { key: 'id', label: 'Activity ID' },
    { key: 'actorName', label: 'Actor' },
    { key: 'actorRole', label: 'Role' },
    { key: 'action', label: 'Action' },
    { key: 'targetType', label: 'Module' },
    { key: 'targetId', label: 'Target ID' },
    { key: 'description', label: 'Description' },
    { key: 'timestamp', label: 'Timestamp' },
  ]
  const rows = (datasets.auditLogs || [])
    .filter((a) => {
      if (!matchesDateRange(a.timestamp, dateFrom, dateTo)) return false
      if (category !== 'all' && a.targetType !== category) return false
      return true
    })
    .map((a) => ({
      id: a.id || '',
      actorName: a.actorName || '',
      actorRole: a.actorRole || '',
      action: a.action || '',
      targetType: a.targetType || '',
      targetId: a.targetId || '',
      description: a.description || '',
      timestamp: a.timestamp || '',
    }))
    .filter(applyCommonText)

  return { authorized: true, domain, headers, rows }
}
