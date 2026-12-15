import { dashboardDataService } from './dashboardDataService.js'
import { registerSessionCacheClearer } from './sessionCacheRegistry.js'

/**
 * Role-scoped, permission-aware Global Search Service for SmartTraffic 3.0.
 *
 * Security & Spark Efficiency:
 * - Never downloads unbounded collections; delegates strictly to role-scoped,
 *   Spark-limited service methods with a short per-user TTL cache (45s) so
 *   debounced keystrokes never spam Firestore reads.
 * - Strictly enforces role boundaries:
 *   - Citizen: only own vehicles, violations, challans, incidents.
 *   - Officer: authorized vehicles, own/assigned violations & challans, own/assigned
 *              incidents, junctions, officer directory (never citizen PII).
 *   - Admin: all operational categories within Spark bounds.
 */

const CACHE_TTL_MS = 45_000
const MAX_RESULTS_PER_GROUP = 5

const searchCache = new Map()

function getCacheKey(user) {
  return `${user?.roleKey || 'anon'}:${user?.uid || user?.id || 'none'}`
}

export function clearGlobalSearchCache() {
  searchCache.clear()
}

registerSessionCacheClearer(clearGlobalSearchCache)

export function getAuthorizedQuickActions(roleKey) {
  if (roleKey === 'admin') {
    return [
      { id: 'qa-admin-home', label: 'Open Command Center', category: 'Quick Actions', path: '/dashboard/admin', keywords: 'overview home dashboard command' },
      { id: 'qa-admin-map', label: 'Open Live Traffic Map', category: 'Quick Actions', path: '/dashboard/admin/traffic-map', keywords: 'gis map corridors traffic' },
      { id: 'qa-admin-twin', label: 'Open 3D Smart City Digital Twin', category: 'Quick Actions', path: '/dashboard/admin/digital-twin', keywords: '3d twin webgl city simulation' },
      { id: 'qa-admin-incidents', label: 'Create or Dispatch Incident', category: 'Quick Actions', path: '/dashboard/admin/incidents', keywords: 'incident dispatch triage hazard' },
      { id: 'qa-admin-vehicles', label: 'Open Vehicle Registry', category: 'Quick Actions', path: '/dashboard/admin/vehicles', keywords: 'vehicle registration plate verify' },
      { id: 'qa-admin-violations', label: 'Open Violation Management', category: 'Quick Actions', path: '/dashboard/admin/violations', keywords: 'violation offense queue' },
      { id: 'qa-admin-emergency', label: 'Open Emergency Operations', category: 'Quick Actions', path: '/dashboard/admin/emergency', keywords: 'ambulance green corridor priority' },
      { id: 'qa-admin-signals', label: 'Open Signal Simulator & Performance', category: 'Quick Actions', path: '/dashboard/admin/signal-simulator', keywords: 'adaptive signal timing benchmark' },
      { id: 'qa-admin-evidence', label: 'Open Evidence Vault', category: 'Quick Actions', path: '/dashboard/admin/evidence', keywords: 'sha256 custody hash evidence' },
      { id: 'qa-admin-analytics', label: 'Open Traffic Analytics', category: 'Quick Actions', path: '/dashboard/admin/analytics', keywords: 'charts hotspots forecasting' },
      { id: 'qa-admin-reports', label: 'Open Advanced Report Studio', category: 'Quick Actions', path: '/dashboard/admin/reports', keywords: 'export csv pdf report studio' },
      { id: 'qa-admin-audit', label: 'Open Audit Logs', category: 'Quick Actions', path: '/dashboard/admin/audit-logs', keywords: 'audit history trail security' },
    ]
  }

  if (roleKey === 'office') {
    return [
      { id: 'qa-off-home', label: 'Open Enforcement Desk', category: 'Quick Actions', path: '/dashboard/office', keywords: 'overview desk dashboard' },
      { id: 'qa-off-report', label: 'Report Violation', category: 'Quick Actions', path: '/dashboard/office/report-violation', keywords: 'manual violation report create' },
      { id: 'qa-off-pending', label: 'Open Pending Reviews', category: 'Quick Actions', path: '/dashboard/office/pending', keywords: 'review approve reject evidence' },
      { id: 'qa-off-incidents', label: 'Open Field Incidents', category: 'Quick Actions', path: '/dashboard/office/incidents', keywords: 'incident hazard dispatch' },
      { id: 'qa-off-twin', label: 'Open 3D Digital Twin View', category: 'Quick Actions', path: '/dashboard/office/digital-twin', keywords: '3d city twin junctions' },
      { id: 'qa-off-vehicles', label: 'Open Vehicle Lookup', category: 'Quick Actions', path: '/dashboard/office/vehicles', keywords: 'plate lookup registry' },
      { id: 'qa-off-evidence', label: 'Open Evidence Vault', category: 'Quick Actions', path: '/dashboard/office/evidence', keywords: 'sha256 evidence hash' },
      { id: 'qa-off-offline', label: 'Open Offline Field Queue', category: 'Quick Actions', path: '/dashboard/office/offline-queue', keywords: 'offline draft sync' },
      { id: 'qa-off-analytics', label: 'Open Performance Analytics', category: 'Quick Actions', path: '/dashboard/office/analytics', keywords: 'metrics turnaround' },
    ]
  }

  if (roleKey === 'citizen') {
    return [
      { id: 'qa-cit-home', label: 'Open Citizen Overview', category: 'Quick Actions', path: '/dashboard/citizen', keywords: 'overview home dashboard' },
      { id: 'qa-cit-vehicles', label: 'Open My Vehicles', category: 'Quick Actions', path: '/dashboard/citizen/vehicles', keywords: 'register vehicle plate' },
      { id: 'qa-cit-challans', label: 'Open My E-Challans', category: 'Quick Actions', path: '/dashboard/citizen/challans', keywords: 'challan fine notice' },
      { id: 'qa-cit-payments', label: 'Pay Challan (Demo Checkout)', category: 'Quick Actions', path: '/dashboard/citizen/payments', keywords: 'pay receipt transaction' },
      { id: 'qa-cit-incidents', label: 'Report Road Incident', category: 'Quick Actions', path: '/dashboard/citizen/incidents', keywords: 'report accident hazard pothole' },
      { id: 'qa-cit-appeals', label: 'Open Challan Appeals', category: 'Quick Actions', path: '/dashboard/citizen/appeals', keywords: 'dispute appeal challan' },
      { id: 'qa-cit-alerts', label: 'View City Road Alerts', category: 'Quick Actions', path: '/dashboard/citizen/road-alerts', keywords: 'advisory alerts closure' },
      { id: 'qa-cit-insights', label: 'Open Personal Insights', category: 'Quick Actions', path: '/dashboard/citizen/insights', keywords: 'analytics history' },
    ]
  }

  return []
}

async function loadScopedDataset(user) {
  const key = getCacheKey(user)
  const cached = searchCache.get(key)
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.data
  }

  const roleKey = user?.roleKey
  const uid = user?.uid || user?.id
  if (!roleKey || !uid) {
    return {
      vehicles: [],
      violations: [],
      challans: [],
      incidents: [],
      junctions: [],
      officers: [],
      citizens: [],
    }
  }

  let data
  if (roleKey === 'admin') {
    const [vehicles, violations, challans, incidents, junctions, officers, users] =
      await Promise.all([
        dashboardDataService.getAllVehicles().catch(() => []),
        dashboardDataService.getAllViolations().catch(() => []),
        dashboardDataService.getAllChallans().catch(() => []),
        dashboardDataService.getIncidents(user).catch(() => []),
        dashboardDataService.getJunctions().catch(() => []),
        dashboardDataService.getOfficers().catch(() => []),
        dashboardDataService.getUsers({ role: 'Citizen' }).catch(() => []),
      ])
    data = { vehicles, violations, challans, incidents, junctions, officers, citizens: users }
  } else if (roleKey === 'office') {
    const [officerBundle, vehicles, incidents, junctions, officers] = await Promise.all([
      dashboardDataService.getOfficerDashboardData(uid).catch(() => null),
      dashboardDataService.searchVehicles({ query: '' }).catch(() => []),
      dashboardDataService.getIncidents(user).catch(() => []),
      dashboardDataService.getJunctions().catch(() => []),
      dashboardDataService.getOfficers().catch(() => []),
    ])
    data = {
      vehicles: vehicles || [],
      violations: officerBundle?.assignedViolations || [],
      challans: officerBundle?.issuedChallans || [],
      incidents: incidents || [],
      junctions: junctions || [],
      officers: (officers || []).map((o) => ({
        id: o.id,
        name: o.name,
        assignedZone: o.assignedZone,
        badgeNumber: o.badgeNumber,
        status: o.status,
      })),
      citizens: [], // Strictly prohibited for officer role
    }
  } else {
    const [citizenBundle, incidents] = await Promise.all([
      dashboardDataService.getCitizenDashboardData(uid).catch(() => null),
      dashboardDataService.getIncidents(user).catch(() => []),
    ])
    data = {
      vehicles: citizenBundle?.vehicles || [],
      violations: citizenBundle?.violations || [],
      challans: citizenBundle?.challans || [],
      incidents: incidents || [],
      junctions: [],
      officers: [],
      citizens: [],
    }
  }

  searchCache.set(key, { fetchedAt: Date.now(), data })
  return data
}

function includesQuery(fields, q) {
  return fields.some((f) => String(f || '').toLowerCase().includes(q))
}

/**
 * Filters a pre-fetched role-scoped dataset synchronously (pure & unit-testable).
 */
export function filterScopedSearchResults(dataset, rawQuery, roleKey) {
  const q = String(rawQuery || '').trim().toLowerCase()
  const basePortal =
    roleKey === 'admin'
      ? '/dashboard/admin'
      : roleKey === 'office'
        ? '/dashboard/office'
        : '/dashboard/citizen'

  const quickActions = getAuthorizedQuickActions(roleKey).filter(
    (act) => !q || includesQuery([act.label, act.keywords], q)
  )

  if (!q) {
    return {
      groups: [
        {
          key: 'quickActions',
          label: 'Quick Actions',
          items: quickActions.slice(0, 6),
        },
      ],
      totalCount: Math.min(6, quickActions.length),
    }
  }

  const groups = []

  if (quickActions.length > 0) {
    groups.push({
      key: 'quickActions',
      label: 'Quick Actions',
      items: quickActions.slice(0, MAX_RESULTS_PER_GROUP),
    })
  }

  const vehicles = (dataset.vehicles || [])
    .filter((v) =>
      includesQuery(
        [v.registrationNumber, v.normalizedRegistrationNumber, v.vehicleId, v.manufacturer, v.model],
        q
      )
    )
    .slice(0, MAX_RESULTS_PER_GROUP)
    .map((v) => ({
      id: `veh-${v.vehicleId || v.id}`,
      label: v.registrationNumber || v.vehicleId,
      subtitle: `${v.manufacturer || ''} ${v.model || ''} • ${v.vehicleId || ''}`.trim(),
      badge: v.status || 'Vehicle',
      path: `${basePortal}/vehicles`,
      category: 'Vehicles',
    }))
  if (vehicles.length) groups.push({ key: 'vehicles', label: 'Vehicles', items: vehicles })

  const violations = (dataset.violations || [])
    .filter((v) =>
      includesQuery(
        [v.violationId, v.id, v.violationType, v.registrationNumber, v.location],
        q
      )
    )
    .slice(0, MAX_RESULTS_PER_GROUP)
    .map((v) => ({
      id: `vio-${v.violationId || v.id}`,
      label: `${v.violationId || v.id} — ${v.violationType || 'Violation'}`,
      subtitle: `${v.registrationNumber || ''} • ${v.location || ''}`,
      badge: v.reviewStatus || 'Violation',
      path: roleKey === 'office' ? `${basePortal}/assigned` : `${basePortal}/violations`,
      category: 'Violations',
    }))
  if (violations.length) groups.push({ key: 'violations', label: 'Violations', items: violations })

  const challans = (dataset.challans || [])
    .filter((c) =>
      includesQuery(
        [c.challanNumber, c.challanId, c.id, c.registrationNumber, c.paymentId, c.violationType],
        q
      )
    )
    .slice(0, MAX_RESULTS_PER_GROUP)
    .map((c) => ({
      id: `chl-${c.challanId || c.id}`,
      label: c.challanNumber || c.challanId,
      subtitle: `${c.registrationNumber || ''} • ${c.violationType || ''}`,
      badge: c.status || 'Challan',
      path: `${basePortal}/challans`,
      category: 'Challans',
    }))
  if (challans.length) groups.push({ key: 'challans', label: 'Challans', items: challans })

  const incidents = (dataset.incidents || [])
    .filter((i) =>
      includesQuery([i.incidentId, i.id, i.category, i.location, i.severity], q)
    )
    .slice(0, MAX_RESULTS_PER_GROUP)
    .map((i) => ({
      id: `inc-${i.incidentId || i.id}`,
      label: `${i.incidentId || i.id} — ${i.category}`,
      subtitle: `${i.location || ''} • ${i.severity || ''}`,
      badge: i.status || 'Incident',
      path: `${basePortal}/incidents`,
      category: 'Incidents',
    }))
  if (incidents.length) groups.push({ key: 'incidents', label: 'Incidents', items: incidents })

  if (roleKey === 'admin' || roleKey === 'office') {
    const junctions = (dataset.junctions || [])
      .filter((j) => includesQuery([j.junctionId, j.name, j.corridor], q))
      .slice(0, MAX_RESULTS_PER_GROUP)
      .map((j) => ({
        id: `jnc-${j.junctionId}`,
        label: `${j.name} (${j.junctionId})`,
        subtitle: `${j.corridor || ''} • ${j.currentSignalState || ''}`,
        badge: j.operationalStatus || 'Junction',
        path: roleKey === 'admin' ? '/dashboard/admin/junctions' : '/dashboard/office/digital-twin',
        category: 'Junctions',
      }))
    if (junctions.length) groups.push({ key: 'junctions', label: 'Junctions', items: junctions })

    const officers = (dataset.officers || [])
      .filter((o) => includesQuery([o.name, o.id, o.badgeNumber, o.assignedZone], q))
      .slice(0, MAX_RESULTS_PER_GROUP)
      .map((o) => ({
        id: `off-${o.id}`,
        label: o.name || o.id,
        subtitle: `${o.badgeNumber || ''} • ${o.assignedZone || 'Unassigned Zone'}`,
        badge: o.status || 'Officer',
        path: roleKey === 'admin' ? '/dashboard/admin/officers' : '/dashboard/office/profile',
        category: 'Officers',
      }))
    if (officers.length) groups.push({ key: 'officers', label: 'Officers', items: officers })
  }

  if (roleKey === 'admin') {
    const citizens = (dataset.citizens || [])
      .filter((u) => includesQuery([u.fullName, u.email, u.id], q))
      .slice(0, MAX_RESULTS_PER_GROUP)
      .map((u) => ({
        id: `cit-${u.id}`,
        label: u.fullName || u.id,
        subtitle: `${u.email || ''} • ${u.id}`,
        badge: u.status || 'Citizen',
        path: '/dashboard/admin/users',
        category: 'Citizens',
      }))
    if (citizens.length) groups.push({ key: 'citizens', label: 'Citizens', items: citizens })
  }

  const totalCount = groups.reduce((acc, g) => acc + g.items.length, 0)
  return { groups, totalCount }
}

export const globalSearchService = {
  getAuthorizedQuickActions,
  clearCache: clearGlobalSearchCache,

  async search(query, user) {
    if (!user?.roleKey) {
      return { groups: [], totalCount: 0 }
    }
    const dataset = await loadScopedDataset(user)
    return filterScopedSearchResults(dataset, query, user.roleKey)
  },
}
