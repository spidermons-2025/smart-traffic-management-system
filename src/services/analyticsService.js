import { getAllDemoUsers } from './authService'
import { getMockDbSnapshot } from './dashboardDataService'
import { firebaseDashboardProvider } from './providers/firebase/firebaseDashboardProvider'
import { SERVICE_CONFIG } from './serviceConfig'

const APPROVED_REVIEW_STATUSES = new Set(['Approved', 'Challan Issued'])
const PENDING_REVIEW_STATUSES = new Set([
  'Pending Review',
  'Assigned',
  'Under Review',
])

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTH_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]

function round1(num) {
  return Math.round(Number(num || 0) * 10) / 10
}

function safeRate(numerator, denominator) {
  if (!denominator || denominator <= 0) return 0
  return round1((numerator / denominator) * 100)
}

function extractIsoDate(value) {
  const match = String(value || '').trim().match(/^(\d{4}-\d{2}-\d{2})/)
  return match ? match[1] : ''
}

function extractHour(violation) {
  const explicitTime = String(violation?.violationTime || '').trim()
  const timeMatch = explicitTime.match(/^(\d{1,2}):(\d{2})/)
  if (timeMatch) {
    const h = Number(timeMatch[1])
    const m = Number(timeMatch[2])
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) return h
  }
  const dtMatch = String(violation?.dateTime || '').trim().match(/\s(\d{1,2}):(\d{2})$/)
  if (dtMatch) {
    const h = Number(dtMatch[1])
    const m = Number(dtMatch[2])
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) return h
  }
  return null
}

function parseTimestampMs(value) {
  const match = String(value || '')
    .trim()
    .match(/^(\d{4})-(\d{2})-(\d{2})(?:[\sT](\d{2}):(\d{2}))?/)
  if (!match) return null
  const [, y, m, d, hh = '00', mm = '00'] = match
  const ms = Date.UTC(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm))
  return Number.isFinite(ms) ? ms : null
}

function shiftIsoDate(isoDate, deltaDays) {
  const ms = parseTimestampMs(isoDate)
  if (ms === null) return ''
  const shifted = new Date(ms + deltaDays * 86400000)
  const yyyy = shifted.getUTCFullYear()
  const mm = String(shifted.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(shifted.getUTCDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

export function resolveAnalyticsDateRange({
  timeRange = 'all',
  dateFrom = '',
  dateTo = '',
} = {}) {
  const ref = SERVICE_CONFIG.TODAY_DATE_PREFIX
  switch (timeRange) {
    case '7d':
      return { from: shiftIsoDate(ref, -6), to: ref }
    case '30d':
      return { from: shiftIsoDate(ref, -29), to: ref }
    case '90d':
      return { from: shiftIsoDate(ref, -89), to: ref }
    case 'year':
      return { from: `${ref.slice(0, 4)}-01-01`, to: ref }
    case 'custom':
      return { from: dateFrom || '', to: dateTo || '' }
    case 'all':
    default:
      return { from: '', to: '' }
  }
}

function matchesIsoRange(dateStr, { from, to }) {
  if (!from && !to) return true
  if (!dateStr) return false
  if (from && dateStr < from) return false
  if (to && dateStr > to) return false
  return true
}

function formatDurationMinutes(minutes) {
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes)) {
    return 'N/A'
  }
  const rounded = Math.max(0, Math.round(minutes))
  const hrs = Math.floor(rounded / 60)
  const mins = rounded % 60
  if (hrs === 0) return `${mins}m`
  if (mins === 0) return `${hrs}h`
  return `${hrs}h ${mins}m`
}

function formatMonthLabel(ym) {
  const match = String(ym || '').match(/^(\d{4})-(\d{2})$/)
  if (!match) return ym || 'Unknown'
  const monthIdx = Number(match[2]) - 1
  return `${MONTH_LABELS[monthIdx] || match[2]} ${match[1].slice(2)}`
}

function getWeekStartIso(isoDate) {
  const ms = parseTimestampMs(isoDate)
  if (ms === null) return ''
  const day = new Date(ms).getUTCDay()
  const diffToMonday = day === 0 ? -6 : 1 - day
  return shiftIsoDate(isoDate, diffToMonday)
}

function getSnapshot(snapshotOverride) {
  const raw = snapshotOverride || getMockDbSnapshot() || {}
  return {
    violations: Array.isArray(raw.violations) ? raw.violations : [],
    violationTypes: Array.isArray(raw.violationTypes) ? raw.violationTypes : [],
    vehicles: Array.isArray(raw.vehicles) ? raw.vehicles : [],
    officers: Array.isArray(raw.officers) ? raw.officers : [],
    challans: Array.isArray(raw.challans) ? raw.challans : [],
    payments: Array.isArray(raw.payments) ? raw.payments : [],
    users: Array.isArray(raw.users) ? raw.users : null,
  }
}

async function resolveSnapshotAndUsers(actingUser, snapshotOverride) {
  if (snapshotOverride) {
    const db = getSnapshot(snapshotOverride)
    const users = db.users || getAllDemoUsers()
    return { db, usersMap: new Map(users.map((u) => [u.id, u])) }
  }
  if (SERVICE_CONFIG.IS_FIREBASE_MODE) {
    // Strictly read Firestore data; never silently fall back to mock data
    const raw = await firebaseDashboardProvider.getAnalyticsSnapshot(actingUser)
    const db = getSnapshot(raw)
    const users = db.users || []
    return { db, usersMap: new Map(users.map((u) => [u.id, u])) }
  }
  const db = getSnapshot(null)
  const users = getAllDemoUsers()
  return { db, usersMap: new Map(users.map((u) => [u.id, u])) }
}

function applyGlobalFilters(db, usersMap, filters = {}) {
  const {
    timeRange = 'all',
    dateFrom = '',
    dateTo = '',
    violationTypeId = 'all',
    vehicleType = 'all',
    location = 'all',
    reviewStatus = 'all',
    challanStatus = 'all',
    ownerId = 'all',
  } = filters

  const dateRange = resolveAnalyticsDateRange({ timeRange, dateFrom, dateTo })
  const vehiclesMap = new Map(
    db.vehicles.map((veh) => [veh.vehicleId || veh.id, veh])
  )
  const violationsMap = new Map(
    db.violations.map((v) => [v.violationId || v.id, v])
  )
  const challansByViolationId = new Map(
    db.challans.map((c) => [c.violationId, c])
  )

  const filteredViolations = db.violations.filter((v) => {
    if (ownerId !== 'all' && v.ownerId !== ownerId) return false
    const vDate = extractIsoDate(v.violationDate || v.dateTime || v.createdAt)
    if (!matchesIsoRange(vDate, dateRange)) return false

    if (
      violationTypeId !== 'all' &&
      v.violationTypeId !== violationTypeId &&
      v.violationType !== violationTypeId
    ) {
      return false
    }

    const linkedVehicle = vehiclesMap.get(v.vehicleId)
    if (vehicleType !== 'all' && linkedVehicle?.vehicleType !== vehicleType) {
      return false
    }

    const cleanLocation = String(v.location || '').trim()
    if (location !== 'all' && cleanLocation !== location) return false

    if (reviewStatus !== 'all' && v.reviewStatus !== reviewStatus) return false

    if (challanStatus !== 'all') {
      const linkedChallan = challansByViolationId.get(v.violationId || v.id)
      if (!linkedChallan || linkedChallan.status !== challanStatus) return false
    }

    return true
  })

  const filteredChallans = db.challans.filter((c) => {
    if (ownerId !== 'all' && c.ownerId !== ownerId) return false
    const cDate = extractIsoDate(c.issuedAt || c.createdAt)
    if (!matchesIsoRange(cDate, dateRange)) return false

    if (
      violationTypeId !== 'all' &&
      c.violationTypeId !== violationTypeId &&
      c.violationType !== violationTypeId
    ) {
      return false
    }

    const linkedVehicle = vehiclesMap.get(c.vehicleId)
    if (vehicleType !== 'all' && linkedVehicle?.vehicleType !== vehicleType) {
      return false
    }

    const linkedViolation = violationsMap.get(c.violationId)
    const cleanLocation = String(c.location || linkedViolation?.location || '').trim()
    if (location !== 'all' && cleanLocation !== location) return false

    if (challanStatus !== 'all' && c.status !== challanStatus) return false
    if (reviewStatus !== 'all' && linkedViolation?.reviewStatus !== reviewStatus) {
      return false
    }

    return true
  })

  const hasAttributeFilters =
    violationTypeId !== 'all' ||
    vehicleType !== 'all' ||
    location !== 'all' ||
    reviewStatus !== 'all' ||
    challanStatus !== 'all'

  const filteredChallanIdsByAttributes = new Set(
    db.challans
      .filter((c) => {
        if (ownerId !== 'all' && c.ownerId !== ownerId) return false
        if (
          violationTypeId !== 'all' &&
          c.violationTypeId !== violationTypeId &&
          c.violationType !== violationTypeId
        ) {
          return false
        }
        const linkedVehicle = vehiclesMap.get(c.vehicleId)
        if (vehicleType !== 'all' && linkedVehicle?.vehicleType !== vehicleType) {
          return false
        }
        const linkedViolation = violationsMap.get(c.violationId)
        const cleanLocation = String(
          c.location || linkedViolation?.location || ''
        ).trim()
        if (location !== 'all' && cleanLocation !== location) return false
        if (challanStatus !== 'all' && c.status !== challanStatus) return false
        if (
          reviewStatus !== 'all' &&
          linkedViolation?.reviewStatus !== reviewStatus
        ) {
          return false
        }
        return true
      })
      .map((c) => c.challanId || c.id)
  )

  const filteredPayments = db.payments.filter((p) => {
    if (ownerId !== 'all' && p.ownerId !== ownerId) return false
    const challan = db.challans.find(
      (c) => (c.challanId || c.id) === p.challanId
    )
    if (!challan) return false
    if (hasAttributeFilters && !filteredChallanIdsByAttributes.has(p.challanId)) {
      return false
    }
    const paymentDate =
      p.paymentStatus === 'Successful'
        ? extractIsoDate(p.completedAt || p.initiatedAt)
        : extractIsoDate(p.completedAt || p.initiatedAt)
    return matchesIsoRange(paymentDate, dateRange)
  })

  // Build filter dropdown options from the full dataset
  const locations = Array.from(
    new Set(
      db.violations
        .map((v) => String(v.location || '').trim())
        .filter(Boolean)
    )
  ).sort()

  const vehicleTypes = Array.from(
    new Set(db.vehicles.map((veh) => veh.vehicleType).filter(Boolean))
  ).sort()

  return {
    dateRange,
    vehiclesMap,
    violationsMap,
    challansByViolationId,
    filteredViolations,
    filteredChallans,
    filteredPayments,
    filterOptions: {
      locations,
      vehicleTypes,
      violationTypes: db.violationTypes,
    },
    usersMap,
  }
}

function buildTrendSeries(violations, granularity = 'monthly') {
  const buckets = new Map()

  for (const v of violations) {
    const iso = extractIsoDate(v.violationDate || v.dateTime || v.createdAt)
    if (!iso) continue

    let key = ''
    let label = ''
    if (granularity === 'daily') {
      key = iso
      label = iso.slice(5) // MM-DD
    } else if (granularity === 'weekly') {
      key = getWeekStartIso(iso)
      label = key ? `Wk ${key.slice(5)}` : 'Unknown'
    } else {
      key = iso.slice(0, 7)
      label = formatMonthLabel(key)
    }

    if (!buckets.has(key)) {
      buckets.set(key, {
        key,
        label,
        total: 0,
        approved: 0,
        rejected: 0,
        pending: 0,
      })
    }
    const bucket = buckets.get(key)
    bucket.total += 1
    if (APPROVED_REVIEW_STATUSES.has(v.reviewStatus)) {
      bucket.approved += 1
    } else if (v.reviewStatus === 'Rejected') {
      bucket.rejected += 1
    } else if (PENDING_REVIEW_STATUSES.has(v.reviewStatus)) {
      bucket.pending += 1
    }
  }

  return Array.from(buckets.values()).sort((a, b) =>
    a.key.localeCompare(b.key)
  )
}

function buildCategoryAnalytics(violations, violationTypes, challans) {
  const challanByViolation = new Map(challans.map((c) => [c.violationId, c]))
  const map = new Map()

  // Seed all configured violation types so zero-count categories still appear cleanly
  for (const vt of violationTypes) {
    map.set(vt.typeId, {
      violationTypeId: vt.typeId,
      name: vt.name,
      defaultFineAmount: Number(vt.defaultFineAmount || 0),
      severity: vt.severity || 'Medium',
      count: 0,
      percentage: 0,
      approvedCount: 0,
      rejectedCount: 0,
      pendingCount: 0,
      approvalRate: 0,
      rejectionRate: 0,
      violationFineVolume: 0,
      issuedChallanFineAmount: 0,
    })
  }

  for (const v of violations) {
    const key = v.violationTypeId || v.violationType || 'UNKNOWN'
    if (!map.has(key)) {
      map.set(key, {
        violationTypeId: key,
        name: v.violationType || 'Uncategorized',
        defaultFineAmount: Number(v.fineAmountSnapshot ?? v.fineAmount ?? 0),
        severity: 'Medium',
        count: 0,
        percentage: 0,
        approvedCount: 0,
        rejectedCount: 0,
        pendingCount: 0,
        approvalRate: 0,
        rejectionRate: 0,
        violationFineVolume: 0,
        issuedChallanFineAmount: 0,
      })
    }
    const entry = map.get(key)
    entry.count += 1
    if (APPROVED_REVIEW_STATUSES.has(v.reviewStatus)) {
      entry.approvedCount += 1
      entry.violationFineVolume += Number(
        v.fineAmountSnapshot ?? v.fineAmount ?? 0
      )
      const linkedChallan = challanByViolation.get(v.violationId || v.id)
      if (linkedChallan && linkedChallan.status !== 'Cancelled') {
        entry.issuedChallanFineAmount += Number(
          linkedChallan.fineAmount ?? linkedChallan.amount ?? 0
        )
      }
    } else if (v.reviewStatus === 'Rejected') {
      entry.rejectedCount += 1
    } else if (PENDING_REVIEW_STATUSES.has(v.reviewStatus)) {
      entry.pendingCount += 1
    }
  }

  const total = violations.length
  return Array.from(map.values())
    .map((item) => {
      const reviewed = item.approvedCount + item.rejectedCount
      return {
        ...item,
        percentage: safeRate(item.count, total),
        approvalRate: safeRate(item.approvedCount, reviewed),
        rejectionRate: safeRate(item.rejectedCount, reviewed),
      }
    })
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
}

function buildPeakHoursAnalytics(violations) {
  const hourly = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    label: `${String(hour).padStart(2, '0')}:00`,
    shortLabel: String(hour).padStart(2, '0'),
    count: 0,
    percentage: 0,
  }))

  const dayOfWeekMap = new Map(
    WEEKDAY_LABELS.map((day) => ({ day, count: 0 })).map((d) => [d.day, d])
  )

  const periodBuckets = [
    { id: 'morning', label: 'Morning (06:00–11:59)', count: 0, percentage: 0 },
    { id: 'afternoon', label: 'Afternoon (12:00–17:59)', count: 0, percentage: 0 },
    { id: 'evening', label: 'Evening (18:00–21:59)', count: 0, percentage: 0 },
    { id: 'night', label: 'Night (22:00–05:59)', count: 0, percentage: 0 },
  ]

  let validTimeCount = 0
  let missingTimestampCount = 0

  for (const v of violations) {
    const hour = extractHour(v)
    if (hour === null) {
      missingTimestampCount += 1
    } else {
      validTimeCount += 1
      hourly[hour].count += 1
      if (hour >= 6 && hour <= 11) periodBuckets[0].count += 1
      else if (hour >= 12 && hour <= 17) periodBuckets[1].count += 1
      else if (hour >= 18 && hour <= 21) periodBuckets[2].count += 1
      else periodBuckets[3].count += 1
    }

    const iso = extractIsoDate(v.violationDate || v.dateTime)
    const ms = parseTimestampMs(iso)
    if (ms !== null) {
      const dayLabel = WEEKDAY_LABELS[new Date(ms).getUTCDay()]
      if (dayOfWeekMap.has(dayLabel)) {
        dayOfWeekMap.get(dayLabel).count += 1
      }
    }
  }

  for (const h of hourly) {
    h.percentage = safeRate(h.count, validTimeCount)
  }
  for (const p of periodBuckets) {
    p.percentage = safeRate(p.count, validTimeCount)
  }

  const peakHour =
    validTimeCount > 0
      ? hourly.reduce((best, cur) => (cur.count > best.count ? cur : best), hourly[0])
      : null

  return {
    hourlyDistribution: hourly,
    peakHour,
    timeOfDayBuckets: periodBuckets,
    dayOfWeekDistribution: Array.from(dayOfWeekMap.values()),
    validTimeCount,
    missingTimestampCount,
  }
}

function buildHotspotAnalytics(violations, allChallans) {
  const challanByViolation = new Map(allChallans.map((c) => [c.violationId, c]))
  const grouped = new Map()
  let missingLocationCount = 0

  for (const v of violations) {
    const loc = String(v.location || '').trim()
    if (!loc) {
      missingLocationCount += 1
      continue
    }

    if (!grouped.has(loc)) {
      grouped.set(loc, {
        location: loc,
        zone: v.zone || '',
        totalViolations: 0,
        approvedCount: 0,
        rejectedCount: 0,
        pendingCount: 0,
        approvalRate: 0,
        totalChallanAmount: 0,
        categories: new Map(),
        coords: [],
      })
    }

    const entry = grouped.get(loc)
    entry.totalViolations += 1
    if (APPROVED_REVIEW_STATUSES.has(v.reviewStatus)) {
      entry.approvedCount += 1
    } else if (v.reviewStatus === 'Rejected') {
      entry.rejectedCount += 1
    } else if (PENDING_REVIEW_STATUSES.has(v.reviewStatus)) {
      entry.pendingCount += 1
    }

    const catName = v.violationType || 'Unknown'
    entry.categories.set(catName, (entry.categories.get(catName) || 0) + 1)

    const linkedChallan = challanByViolation.get(v.violationId || v.id)
    if (linkedChallan && linkedChallan.status !== 'Cancelled') {
      entry.totalChallanAmount += Number(
        linkedChallan.fineAmount ?? linkedChallan.amount ?? 0
      )
    }

    if (
      typeof v.latitude === 'number' &&
      Number.isFinite(v.latitude) &&
      typeof v.longitude === 'number' &&
      Number.isFinite(v.longitude)
    ) {
      entry.coords.push({ latitude: v.latitude, longitude: v.longitude })
    }
  }

  const locations = Array.from(grouped.values())
    .map((item) => {
      const categoryBreakdown = Array.from(item.categories.entries())
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count)
      const hasCoordinates = item.coords.length > 0
      const avgLat = hasCoordinates
        ? round1(
            (item.coords.reduce((s, c) => s + c.latitude, 0) /
              item.coords.length) *
              1000
          ) / 1000
        : null
      const avgLng = hasCoordinates
        ? round1(
            (item.coords.reduce((s, c) => s + c.longitude, 0) /
              item.coords.length) *
              1000
          ) / 1000
        : null

      return {
        location: item.location,
        zone: item.zone,
        totalViolations: item.totalViolations,
        approvedCount: item.approvedCount,
        rejectedCount: item.rejectedCount,
        pendingCount: item.pendingCount,
        approvalRate: safeRate(
          item.approvedCount,
          item.approvedCount + item.rejectedCount
        ),
        topCategory: categoryBreakdown[0]?.name || '—',
        categoryBreakdown,
        totalChallanAmount: item.totalChallanAmount,
        hasCoordinates,
        latitude: avgLat,
        longitude: avgLng,
      }
    })
    .sort((a, b) => b.totalViolations - a.totalViolations)

  const coordinatePoints = locations.filter((l) => l.hasCoordinates)

  return {
    locations,
    coordinatePoints,
    unmappedLocationsCount: locations.length - coordinatePoints.length,
    missingLocationCount,
  }
}

function buildRepeatOffenderAnalytics(
  violations,
  challans,
  vehiclesMap,
  usersMap,
  { mode = 'vehicles', minViolations = 2 } = {}
) {
  const challanByViolation = new Map(challans.map((c) => [c.violationId, c]))
  // Strictly include ONLY Approved / Challan Issued violations
  const approvedViolations = violations.filter((v) =>
    APPROVED_REVIEW_STATUSES.has(v.reviewStatus)
  )

  const grouped = new Map()

  for (const v of approvedViolations) {
    const key = mode === 'owners' ? v.ownerId : v.vehicleId
    if (!key) continue
    const owner = usersMap.get(v.ownerId)
    const vehicle = vehiclesMap.get(v.vehicleId)

    if (!grouped.has(key)) {
      grouped.set(key, {
        key,
        mode,
        vehicleId: v.vehicleId,
        registrationNumber:
          mode === 'owners'
            ? new Set()
            : v.registrationNumber || vehicle?.registrationNumber || key,
        ownerId: v.ownerId,
        ownerName: owner?.fullName || 'Registered Citizen',
        approvedViolationsCount: 0,
        totalFineAmount: 0,
        categories: new Map(),
        mostRecentViolationDate: '',
        paidCount: 0,
        pendingCount: 0,
        cancelledCount: 0,
        unissuedCount: 0,
      })
    }

    const entry = grouped.get(key)
    entry.approvedViolationsCount += 1
    if (mode === 'owners' && v.registrationNumber) {
      entry.registrationNumber.add(v.registrationNumber)
    }

    const cat = v.violationType || 'Unknown'
    entry.categories.set(cat, (entry.categories.get(cat) || 0) + 1)

    const vDate = extractIsoDate(v.violationDate || v.dateTime)
    if (vDate && vDate > entry.mostRecentViolationDate) {
      entry.mostRecentViolationDate = vDate
    }

    const linkedChallan = challanByViolation.get(v.violationId || v.id)
    if (linkedChallan) {
      if (linkedChallan.status !== 'Cancelled') {
        entry.totalFineAmount += Number(
          linkedChallan.fineAmount ?? linkedChallan.amount ?? 0
        )
      }
      if (linkedChallan.status === 'Paid') entry.paidCount += 1
      else if (linkedChallan.status === 'Pending Payment') entry.pendingCount += 1
      else if (linkedChallan.status === 'Cancelled') entry.cancelledCount += 1
    } else {
      entry.totalFineAmount += Number(
        v.fineAmountSnapshot ?? v.fineAmount ?? 0
      )
      entry.unissuedCount += 1
    }
  }

  const threshold = Math.max(2, Number(minViolations) || 2)

  return Array.from(grouped.values())
    .filter((item) => item.approvedViolationsCount >= threshold)
    .map((item) => {
      const topCat = Array.from(item.categories.entries()).sort(
        (a, b) => b[1] - a[1]
      )[0]?.[0]
      const regDisplay =
        item.registrationNumber instanceof Set
          ? Array.from(item.registrationNumber).join(', ')
          : item.registrationNumber
      return {
        ...item,
        registrationNumber: regDisplay,
        mostFrequentCategory: topCat || '—',
        paymentStatusSummary: `${item.paidCount} Paid • ${item.pendingCount} Pending${
          item.cancelledCount > 0 ? ` • ${item.cancelledCount} Cancelled` : ''
        }`,
      }
    })
    .sort(
      (a, b) =>
        b.approvedViolationsCount - a.approvedViolationsCount ||
        b.totalFineAmount - a.totalFineAmount
    )
}

function buildChallanPaymentAnalytics(challans, payments) {
  const validChallans = challans.filter((c) => c.status !== 'Cancelled')
  const pendingChallans = challans.filter((c) => c.status === 'Pending Payment')
  const paidChallans = challans.filter((c) => c.status === 'Paid')
  const cancelledChallans = challans.filter((c) => c.status === 'Cancelled')

  const successfulPayments = payments.filter(
    (p) => p.paymentStatus === 'Successful'
  )
  const failedPayments = payments.filter((p) => p.paymentStatus === 'Failed')
  const initiatedPayments = payments.filter(
    (p) => p.paymentStatus === 'Initiated'
  )

  const totalFineIssued = validChallans.reduce(
    (sum, c) => sum + Number(c.fineAmount ?? c.amount ?? 0),
    0
  )
  const totalCollected = successfulPayments.reduce(
    (sum, p) => sum + Number(p.amount || 0),
    0
  )
  const outstandingBalance = pendingChallans.reduce(
    (sum, c) => sum + Number(c.fineAmount ?? c.amount ?? 0),
    0
  )

  // A & B. Monthly Challans Issued vs Paid + Monthly Fine Collection
  const monthlyMap = new Map()
  const ensureMonth = (ym) => {
    if (!ym) return null
    if (!monthlyMap.has(ym)) {
      monthlyMap.set(ym, {
        monthKey: ym,
        label: formatMonthLabel(ym),
        challansIssued: 0,
        challansPaid: 0,
        collectedAmount: 0,
      })
    }
    return monthlyMap.get(ym)
  }

  for (const c of validChallans) {
    const issuedMonth = extractIsoDate(c.issuedAt || c.createdAt).slice(0, 7)
    const row = ensureMonth(issuedMonth)
    if (row) row.challansIssued += 1
    if (c.status === 'Paid' && c.paidAt) {
      const paidMonth = extractIsoDate(c.paidAt).slice(0, 7)
      const paidRow = ensureMonth(paidMonth)
      if (paidRow) paidRow.challansPaid += 1
    }
  }

  for (const p of successfulPayments) {
    const paidMonth = extractIsoDate(p.completedAt || p.initiatedAt).slice(0, 7)
    const row = ensureMonth(paidMonth)
    if (row) row.collectedAmount += Number(p.amount || 0)
  }

  const monthlySeries = Array.from(monthlyMap.values()).sort((a, b) =>
    a.monthKey.localeCompare(b.monthKey)
  )

  // C. Payment Success vs Failure distribution
  const totalTx = payments.length
  const transactionDistribution = [
    {
      label: 'Successful',
      count: successfulPayments.length,
      percentage: safeRate(successfulPayments.length, totalTx),
      color: 'bg-emerald-600',
    },
    {
      label: 'Failed',
      count: failedPayments.length,
      percentage: safeRate(failedPayments.length, totalTx),
      color: 'bg-red-600',
    },
    {
      label: 'Initiated',
      count: initiatedPayments.length,
      percentage: safeRate(initiatedPayments.length, totalTx),
      color: 'bg-sky-600',
    },
  ]

  // D. Pending vs Paid Amount
  const activeFineTotal = totalCollected + outstandingBalance
  const amountSplit = [
    {
      label: 'Collected (Paid)',
      amount: totalCollected,
      percentage: safeRate(totalCollected, activeFineTotal),
      color: 'bg-emerald-600',
    },
    {
      label: 'Outstanding (Pending Payment)',
      amount: outstandingBalance,
      percentage: safeRate(outstandingBalance, activeFineTotal),
      color: 'bg-[#F5A623]',
    },
  ]

  // E. Category-wise Fine Collection (Successful transactions only)
  const challansMap = new Map(
    challans.map((c) => [c.challanId || c.id, c])
  )
  const categoryCollectionMap = new Map()
  for (const p of successfulPayments) {
    const ch = challansMap.get(p.challanId)
    const cat = ch?.violationType || 'Other'
    if (!categoryCollectionMap.has(cat)) {
      categoryCollectionMap.set(cat, {
        category: cat,
        collectedAmount: 0,
        transactionCount: 0,
      })
    }
    const row = categoryCollectionMap.get(cat)
    row.collectedAmount += Number(p.amount || 0)
    row.transactionCount += 1
  }

  const categoryCollection = Array.from(categoryCollectionMap.values()).sort(
    (a, b) => b.collectedAmount - a.collectedAmount
  )

  return {
    summary: {
      totalChallansIssued: validChallans.length,
      totalChallanRecords: challans.length,
      pendingPaymentChallans: pendingChallans.length,
      paidChallans: paidChallans.length,
      cancelledChallans: cancelledChallans.length,
      successfulTransactions: successfulPayments.length,
      failedTransactions: failedPayments.length,
      initiatedTransactions: initiatedPayments.length,
      totalFineAmount: totalFineIssued,
      totalAmountCollected: totalCollected,
      outstandingBalance,
    },
    monthlySeries,
    transactionDistribution,
    amountSplit,
    categoryCollection,
  }
}

export const analyticsService = {
  /**
   * Computes complete Admin Analytics & Road Safety Intelligence from mock datasets
   * using unified global filters so KPIs, charts, and drill-downs always stay aligned.
   */
  async getAdminAnalytics(filters = {}, snapshotOverride = null) {
    const { db, usersMap } = await resolveSnapshotAndUsers(
      { roleKey: 'admin', id: 'admin' },
      snapshotOverride
    )
    const {
      dateRange,
      vehiclesMap,
      challansByViolationId,
      filteredViolations,
      filteredChallans,
      filteredPayments,
      filterOptions,
    } = applyGlobalFilters(db, usersMap, filters)

    const challanPayments = buildChallanPaymentAnalytics(
      filteredChallans,
      filteredPayments
    )

    const approvedViolations = filteredViolations.filter((v) =>
      APPROVED_REVIEW_STATUSES.has(v.reviewStatus)
    ).length
    const rejectedViolations = filteredViolations.filter(
      (v) => v.reviewStatus === 'Rejected'
    ).length
    const pendingReviews = filteredViolations.filter((v) =>
      PENDING_REVIEW_STATUSES.has(v.reviewStatus)
    ).length

    const kpis = {
      totalViolations: filteredViolations.length,
      approvedViolations,
      rejectedViolations,
      pendingReviews,
      totalChallansIssued: challanPayments.summary.totalChallansIssued,
      successfulPayments: challanPayments.summary.successfulTransactions,
      totalFineAmountIssued: challanPayments.summary.totalFineAmount,
      totalFineAmountCollected: challanPayments.summary.totalAmountCollected,
      outstandingFineAmount: challanPayments.summary.outstandingBalance,
    }

    const granularity = filters.granularity || 'monthly'
    const trend = buildTrendSeries(filteredViolations, granularity)
    const categories = buildCategoryAnalytics(
      filteredViolations,
      db.violationTypes,
      filteredChallans
    )
    const peakHours = buildPeakHoursAnalytics(filteredViolations)
    const hotspots = buildHotspotAnalytics(filteredViolations, db.challans)
    const repeatOffenders = buildRepeatOffenderAnalytics(
      filteredViolations,
      db.challans,
      vehiclesMap,
      usersMap,
      {
        mode: filters.repeatMode || 'vehicles',
        minViolations: filters.minRepeatViolations || 2,
      }
    )

    return {
      isDemonstration: true,
      dateRange,
      kpis,
      trend,
      categories,
      peakHours,
      hotspots,
      repeatOffenders,
      challanPayments,
      filterOptions,
      filteredRecords: {
        violations: filteredViolations.map((v) => ({
          ...v,
          ownerName: usersMap.get(v.ownerId)?.fullName || 'Unknown Owner',
          vehicleType: vehiclesMap.get(v.vehicleId)?.vehicleType || 'Unknown',
          linkedChallanNumber:
            challansByViolationId.get(v.violationId || v.id)?.challanNumber || '',
        })),
        challans: filteredChallans.map((c) => ({
          ...c,
          ownerName: usersMap.get(c.ownerId)?.fullName || 'Unknown Owner',
        })),
        payments: filteredPayments.map((p) => ({
          ...p,
          ownerName: usersMap.get(p.ownerId)?.fullName || 'Citizen Owner',
        })),
      },
    }
  },

  async getViolationTrendAnalytics(
    filters = {},
    granularity = 'monthly',
    snapshotOverride = null
  ) {
    const { db, usersMap } = await resolveSnapshotAndUsers(
      { roleKey: 'admin', id: 'admin' },
      snapshotOverride
    )
    const { filteredViolations } = applyGlobalFilters(db, usersMap, filters)
    return buildTrendSeries(filteredViolations, granularity)
  },

  async getViolationCategoryAnalytics(filters = {}, snapshotOverride = null) {
    const { db, usersMap } = await resolveSnapshotAndUsers(
      { roleKey: 'admin', id: 'admin' },
      snapshotOverride
    )
    const { filteredViolations, filteredChallans } = applyGlobalFilters(
      db,
      usersMap,
      filters
    )
    return buildCategoryAnalytics(
      filteredViolations,
      db.violationTypes,
      filteredChallans
    )
  },

  async getPeakViolationHours(filters = {}, snapshotOverride = null) {
    const { db, usersMap } = await resolveSnapshotAndUsers(
      { roleKey: 'admin', id: 'admin' },
      snapshotOverride
    )
    const { filteredViolations } = applyGlobalFilters(db, usersMap, filters)
    return buildPeakHoursAnalytics(filteredViolations)
  },

  async getViolationHotspots(filters = {}, snapshotOverride = null) {
    const { db, usersMap } = await resolveSnapshotAndUsers(
      { roleKey: 'admin', id: 'admin' },
      snapshotOverride
    )
    const { filteredViolations } = applyGlobalFilters(db, usersMap, filters)
    return buildHotspotAnalytics(filteredViolations, db.challans)
  },

  async getRepeatOffenderAnalytics(
    filters = {},
    options = {},
    snapshotOverride = null
  ) {
    const { db, usersMap } = await resolveSnapshotAndUsers(
      { roleKey: 'admin', id: 'admin' },
      snapshotOverride
    )
    const { filteredViolations, vehiclesMap } = applyGlobalFilters(
      db,
      usersMap,
      filters
    )
    return buildRepeatOffenderAnalytics(
      filteredViolations,
      db.challans,
      vehiclesMap,
      usersMap,
      options
    )
  },

  async getChallanPaymentAnalytics(filters = {}, snapshotOverride = null) {
    const { db, usersMap } = await resolveSnapshotAndUsers(
      { roleKey: 'admin', id: 'admin' },
      snapshotOverride
    )
    const { filteredChallans, filteredPayments } = applyGlobalFilters(
      db,
      usersMap,
      filters
    )
    return buildChallanPaymentAnalytics(filteredChallans, filteredPayments)
  },

  /**
   * Returns operational analytics strictly scoped to the logged-in Traffic Officer.
   * Departmental benchmark exposes only aggregate totals/averages without exposing
   * individual peer officer metrics or rankings.
   */
  async getOfficerPerformanceAnalytics(
    actingUser,
    filters = {},
    snapshotOverride = null
  ) {
    if (!actingUser || actingUser.roleKey !== 'officer') {
      return {
        authorized: false,
        error: 'Unauthorized: Officer role required.',
      }
    }

    const { db } = await resolveSnapshotAndUsers(actingUser, snapshotOverride)
    const officerProfile =
      db.officers.find(
        (o) => o.userId === actingUser.id || o.id === actingUser.id
      ) ||
      (SERVICE_CONFIG.IS_FIREBASE_MODE
        ? {
            id: actingUser.uid || actingUser.id,
            name: actingUser.fullName,
            assignedZone: actingUser.assignedZone || 'Assigned Division',
          }
        : null)
    if (!officerProfile) {
      return {
        authorized: false,
        error: 'Officer profile could not be resolved.',
      }
    }

    const officerId = officerProfile.id
    const dateRange = resolveAnalyticsDateRange(filters)

    // Strictly scope to cases assigned to or reviewed by this officer
    const officerViolations = db.violations.filter((v) => {
      const belongsToOfficer =
        v.assignedOfficerId === officerId || v.reviewedBy === officerId
      if (!belongsToOfficer) return false
      const vDate = extractIsoDate(v.violationDate || v.dateTime || v.createdAt)
      return matchesIsoRange(vDate, dateRange)
    })

    const approvedCases = officerViolations.filter((v) =>
      APPROVED_REVIEW_STATUSES.has(v.reviewStatus)
    )
    const rejectedCases = officerViolations.filter(
      (v) => v.reviewStatus === 'Rejected'
    )
    const reviewedCases = [...approvedCases, ...rejectedCases]
    const pendingReviews = officerViolations.filter((v) =>
      PENDING_REVIEW_STATUSES.has(v.reviewStatus)
    )

    // Review turnaround time in minutes (createdAt -> reviewedAt)
    const turnaroundRecords = []
    for (const v of reviewedCases) {
      const startMs = parseTimestampMs(v.createdAt || v.dateTime)
      const endMs = parseTimestampMs(v.reviewedAt)
      if (startMs !== null && endMs !== null && endMs >= startMs) {
        const minutes = Math.round((endMs - startMs) / 60000)
        turnaroundRecords.push({
          violationId: v.violationId || v.id,
          registrationNumber: v.registrationNumber,
          violationType: v.violationType,
          reviewStatus: v.reviewStatus,
          reviewedAt: v.reviewedAt,
          minutes,
          durationLabel: formatDurationMinutes(minutes),
        })
      }
    }

    const avgReviewMinutes =
      turnaroundRecords.length > 0
        ? turnaroundRecords.reduce((s, r) => s + r.minutes, 0) /
          turnaroundRecords.length
        : null

    const approvedIds = new Set(approvedCases.map((v) => v.violationId || v.id))
    const challansFromApproved = db.challans.filter(
      (c) => approvedIds.has(c.violationId) && c.status !== 'Cancelled'
    )

    // Daily review activity grouped by reviewedAt date
    const dailyReviewMap = new Map()
    for (const v of reviewedCases) {
      const rDate = extractIsoDate(v.reviewedAt)
      if (!rDate) continue
      if (!dailyReviewMap.has(rDate)) {
        dailyReviewMap.set(rDate, {
          date: rDate,
          label: rDate.slice(5),
          approved: 0,
          rejected: 0,
          total: 0,
        })
      }
      const row = dailyReviewMap.get(rDate)
      row.total += 1
      if (APPROVED_REVIEW_STATUSES.has(v.reviewStatus)) row.approved += 1
      else row.rejected += 1
    }
    const dailyReviewActivity = Array.from(dailyReviewMap.values()).sort(
      (a, b) => a.date.localeCompare(b.date)
    )

    // Violation types handled by this officer
    const typeCounts = new Map()
    for (const v of officerViolations) {
      const name = v.violationType || 'Unknown'
      typeCounts.set(name, (typeCounts.get(name) || 0) + 1)
    }
    const violationTypesHandled = Array.from(typeCounts.entries())
      .map(([name, count]) => ({
        name,
        count,
        percentage: safeRate(count, officerViolations.length),
      }))
      .sort((a, b) => b.count - a.count)

    // Privacy-safe departmental aggregate benchmark (never exposes individual officers)
    const allReviewedDept = db.violations.filter((v) =>
      APPROVED_REVIEW_STATUSES.has(v.reviewStatus) || v.reviewStatus === 'Rejected'
    )
    const deptDurations = []
    for (const v of allReviewedDept) {
      const s = parseTimestampMs(v.createdAt || v.dateTime)
      const e = parseTimestampMs(v.reviewedAt)
      if (s !== null && e !== null && e >= s) {
        deptDurations.push((e - s) / 60000)
      }
    }
    const deptAvgMinutes =
      deptDurations.length > 0
        ? deptDurations.reduce((a, b) => a + b, 0) / deptDurations.length
        : null

    const reviewedTotal = reviewedCases.length
    const approvalDistribution = [
      {
        label: 'Approved',
        count: approvedCases.length,
        percentage: safeRate(approvedCases.length, reviewedTotal),
        color: 'bg-emerald-600',
      },
      {
        label: 'Rejected',
        count: rejectedCases.length,
        percentage: safeRate(rejectedCases.length, reviewedTotal),
        color: 'bg-red-600',
      },
    ]

    return {
      authorized: true,
      isDemonstration: true,
      officerProfile,
      kpis: {
        assignedCases: officerViolations.length,
        reviewedCases: reviewedTotal,
        approvedCases: approvedCases.length,
        rejectedCases: rejectedCases.length,
        pendingReviews: pendingReviews.length,
        averageReviewMinutes: avgReviewMinutes,
        averageReviewTimeLabel: formatDurationMinutes(avgReviewMinutes),
        challansGenerated: challansFromApproved.length,
      },
      dailyReviewActivity,
      approvalDistribution,
      violationTypesHandled,
      turnaroundRecords: turnaroundRecords.sort((a, b) =>
        String(b.reviewedAt).localeCompare(String(a.reviewedAt))
      ),
      departmentalAggregateBenchmark: {
        totalReviewedSampleSize: allReviewedDept.length,
        averageReviewTimeLabel: formatDurationMinutes(deptAvgMinutes),
        averageReviewMinutes: deptAvgMinutes,
        sampleSizeNote:
          'Aggregate anonymized baseline across all demo cases; no individual peer officer statistics or rankings are exposed.',
      },
    }
  },

  /**
   * Returns personal safety and payment insights strictly scoped to the logged-in Citizen.
   * Never exposes department-wide or other citizens' records.
   */
  async getCitizenPersonalAnalytics(
    actingUser,
    filters = {},
    snapshotOverride = null
  ) {
    if (!actingUser || actingUser.roleKey !== 'citizen') {
      return {
        authorized: false,
        error: 'Unauthorized: Citizen role required.',
      }
    }

    const { db, usersMap } = await resolveSnapshotAndUsers(
      actingUser,
      snapshotOverride
    )
    const {
      filteredViolations,
      filteredChallans,
      filteredPayments,
      vehiclesMap,
    } = applyGlobalFilters(db, usersMap, {
      ...filters,
      ownerId: actingUser.id,
    })

    const approvedViolations = filteredViolations.filter((v) =>
      APPROVED_REVIEW_STATUSES.has(v.reviewStatus)
    )
    const rejectedViolations = filteredViolations.filter(
      (v) => v.reviewStatus === 'Rejected'
    )
    const paidChallans = filteredChallans.filter((c) => c.status === 'Paid')
    const pendingChallans = filteredChallans.filter(
      (c) => c.status === 'Pending Payment'
    )
    const successfulPayments = filteredPayments.filter(
      (p) => p.paymentStatus === 'Successful'
    )
    const totalFineAmountPaid = successfulPayments.reduce(
      (sum, p) => sum + Number(p.amount || 0),
      0
    )

    // Personal violation history by month
    const personalTimeline = buildTrendSeries(filteredViolations, 'monthly')

    // Vehicle-wise distribution (only this citizen's vehicles)
    const citizenVehicles = db.vehicles.filter(
      (veh) => veh.ownerId === actingUser.id
    )
    const vehicleDistMap = new Map(
      citizenVehicles.map((veh) => [
        veh.vehicleId || veh.id,
        {
          vehicleId: veh.vehicleId || veh.id,
          registrationNumber: veh.registrationNumber,
          makeModel: veh.makeModel || `${veh.manufacturer} ${veh.model}`,
          violationCount: 0,
          paidChallans: 0,
          pendingChallans: 0,
        },
      ])
    )
    for (const v of filteredViolations) {
      const target = vehicleDistMap.get(v.vehicleId)
      if (target) target.violationCount += 1
    }
    for (const c of filteredChallans) {
      const target = vehicleDistMap.get(c.vehicleId)
      if (!target) continue
      if (c.status === 'Paid') target.paidChallans += 1
      else if (c.status === 'Pending Payment') target.pendingChallans += 1
    }

    // Monthly payment history (Successful payments only)
    const monthlyPayMap = new Map()
    for (const p of successfulPayments) {
      const ym = extractIsoDate(p.completedAt || p.initiatedAt).slice(0, 7)
      if (!ym) continue
      if (!monthlyPayMap.has(ym)) {
        monthlyPayMap.set(ym, {
          monthKey: ym,
          label: formatMonthLabel(ym),
          amountPaid: 0,
          paymentCount: 0,
        })
      }
      const row = monthlyPayMap.get(ym)
      row.amountPaid += Number(p.amount || 0)
      row.paymentCount += 1
    }

    return {
      authorized: true,
      isDemonstration: true,
      kpis: {
        totalViolations: filteredViolations.length,
        approvedViolations: approvedViolations.length,
        rejectedViolations: rejectedViolations.length,
        paidChallans: paidChallans.length,
        pendingChallans: pendingChallans.length,
        totalFineAmountPaid,
      },
      personalTimeline,
      vehicleDistribution: Array.from(vehicleDistMap.values()),
      monthlyPayments: Array.from(monthlyPayMap.values()).sort((a, b) =>
        a.monthKey.localeCompare(b.monthKey)
      ),
      vehicleCount: Array.from(vehiclesMap.values()).filter(
        (v) => v.ownerId === actingUser.id
      ).length,
    }
  },
}
