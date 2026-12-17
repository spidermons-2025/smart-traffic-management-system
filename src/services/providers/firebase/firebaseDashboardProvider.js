import {
  createUserWithEmailAndPassword,
  getAuth,
  inMemoryPersistence,
  setPersistence,
  signOut,
} from 'firebase/auth'
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore'
import {
  addDaysToIsoDate,
  getCurrentYear,
  getTodayIsoDate,
} from '../../../utils/dateUtils.js'
import {
  assertFirebaseConfigured,
  getSecondaryProvisionerApp,
} from '../../../firebase/firebaseApp.js'
import { mapFirebaseAuthError } from '../../../firebase/firebaseAuth.js'
import {
  buildReadableUserDocId,
  getRoleAnchorRef,
  getRoleIndexDocRef,
  getUserDocRef,
  getUsersCollection,
  ROLE_DIRECTORIES,
} from '../../../firebase/firebasePaths.js'
import {
  getFirebaseDb,
  mapFirestoreError,
  timestampToIsoDate,
  timestampToLabel,
} from '../../../firebase/firebaseFirestore.js'
import { PAYMENT_METHODS } from '../../../constants/challanConstants.js'
import { DEFAULT_VIOLATION_TYPES } from '../../../constants/violationConstants.js'
import {
  formatRoleLabel,
  formatStaffRoleLabel,
  getPermissionsForRole,
  normalizeRoleKey,
  normalizeStaffRole,
} from '../../../utils/roleUtils.js'
import {
  formatRegistrationNumber,
  normalizeRegistrationNumber,
  validateChallanCancellationReason,
  validateDemoPaymentRequest,
  validateManualViolationForm,
  validateVehicleForm,
  validateViolationTypeForm,
} from '../../../utils/validation.js'
import { evidenceStorageService } from '../../evidenceStorageService.js'
import { registerSessionCacheClearer } from '../../sessionCacheRegistry.js'
import { SERVICE_CONFIG } from '../../serviceConfig.js'

const COLS = SERVICE_CONFIG.COLLECTION_NAMES
const LIMITS = SERVICE_CONFIG.SPARK_QUERY_LIMITS

// Session-scoped in-memory read cache to protect Spark daily read quotas
const sessionCache = new Map()

function getCached(key) {
  const entry = sessionCache.get(key)
  if (!entry) return null
  if (Date.now() - entry.at > LIMITS.CACHE_TTL_MS) {
    sessionCache.delete(key)
    return null
  }
  return entry.data
}

function setCached(key, data) {
  sessionCache.set(key, { at: Date.now(), data })
  return data
}

export function clearDashboardSessionCache() {
  sessionCache.clear()
}

registerSessionCacheClearer(clearDashboardSessionCache)

function invalidateCache(prefix = '') {
  if (!prefix) {
    sessionCache.clear()
    return
  }
  for (const key of sessionCache.keys()) {
    if (key.startsWith(prefix)) {
      sessionCache.delete(key)
    }
  }
}

function requireDb() {
  assertFirebaseConfigured()
  const db = getFirebaseDb()
  if (!db) {
    throw new Error('Cloud Firestore is not initialized.')
  }
  return db
}

function generateId(prefix) {
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase()
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${rand}`
}

function mapUserDoc(snap) {
  const d = snap.data()
  const roleKey = normalizeRoleKey(d.role)
  const rawStatus = String(d.accountStatus || 'active').toLowerCase()
  const staffRole = normalizeStaffRole(d.staffRole, roleKey)
  return {
    id: d.uid || snap.id,
    uid: d.uid || snap.id,
    profileDocId: d.docId || snap.id,
    employeeId: d.employeeId || '',
    fullName: d.name || d.email || 'Portal User',
    name: d.name || d.email || 'Portal User',
    email: d.email || '',
    phone: d.phone || '',
    role: formatRoleLabel(roleKey),
    roleKey,
    staffRole,
    staffRoleLabel: formatStaffRoleLabel(staffRole),
    permissions: getPermissionsForRole(staffRole),
    designation: d.designation || '',
    department:
      d.department ||
      (roleKey === 'admin'
        ? 'Command Administration'
        : roleKey === 'office'
          ? 'Traffic Enforcement'
          : 'Citizen Self-Service'),
    assignedZone: d.assignedZone || '',
    badgeNumber: d.badgeNumber || `TRF-${String(snap.id).slice(0, 6).toUpperCase()}`,
    shift: d.shift || 'Standard Duty',
    joiningDate: d.joiningDate || timestampToIsoDate(d.createdAt) || '',
    attendanceStatus: d.attendanceStatus || 'On Duty',
    availabilityStatus: d.availabilityStatus || null,
    availabilityUpdatedAt: d.availabilityUpdatedAt || null,
    availabilityNote: d.availabilityNote || '',
    maxEmergencyWorkload: d.maxEmergencyWorkload ?? null,
    currentLatitude: d.currentLatitude ?? null,
    currentLongitude: d.currentLongitude ?? null,
    dutySummary: d.dutySummary || '',
    statusReason: d.statusReason || '',
    address: d.address || '',
    accountStatus: rawStatus,
    status:
      rawStatus === 'active'
        ? 'Active'
        : rawStatus === 'suspended'
          ? 'Suspended'
          : 'Inactive',
    emailVerified: Boolean(d.emailVerified),
    registrationDate: timestampToIsoDate(d.createdAt),
    createdAt: timestampToLabel(d.createdAt),
  }
}

function mapVehicleDoc(snap) {
  const d = snap.data()
  const id = d.vehicleId || snap.id
  return {
    ...d,
    id,
    vehicleId: id,
    makeModel: `${d.manufacturer || ''} ${d.model || ''}`.trim(),
    createdAt: timestampToLabel(d.createdAt) || '',
    updatedAt: timestampToLabel(d.updatedAt) || '',
    verifiedAt: timestampToLabel(d.verifiedAt) || null,
    insuranceStatus: d.insuranceStatus || 'Standard',
    pucStatus: d.pucStatus || 'Standard',
  }
}

function mapViolationTypeDoc(snap) {
  const d = snap.data()
  const id = d.violationTypeId || snap.id
  const fine = Number(d.fineAmount ?? d.defaultFineAmount ?? 0)
  return {
    ...d,
    id,
    typeId: id,
    violationTypeId: id,
    fineAmount: fine,
    defaultFineAmount: fine,
    createdAt: timestampToLabel(d.createdAt) || '',
    updatedAt: timestampToLabel(d.updatedAt) || '',
  }
}

function mapViolationDoc(snap) {
  const d = snap.data()
  const id = d.violationId || snap.id
  const vDate = d.violationDate || timestampToIsoDate(d.createdAt)
  const vTime = d.violationTime || '00:00'
  return {
    ...d,
    id,
    violationId: id,
    violationDate: vDate,
    violationTime: vTime,
    dateTime: `${vDate} ${vTime}`.trim(),
    fineAmountSnapshot: Number(d.fineAmountSnapshot ?? d.fineAmount ?? 0),
    fineAmount: Number(d.fineAmountSnapshot ?? d.fineAmount ?? 0),
    confidenceScore: d.detectionConfidence ?? null,
    reviewedAt: timestampToLabel(d.reviewedAt) || null,
    createdAt: timestampToLabel(d.createdAt) || '',
    updatedAt: timestampToLabel(d.updatedAt) || '',
  }
}

function mapChallanDoc(snap) {
  const d = snap.data()
  const id = d.challanId || snap.id
  const fineAmount = Number(d.fineAmount ?? d.amount ?? 0)
  return {
    ...d,
    id,
    challanId: id,
    challanNumber: d.challanNumber || id,
    fineAmount,
    amount: fineAmount,
    issuedAt: timestampToLabel(d.issuedAt || d.createdAt) || '',
    dueAt: d.dueAt || timestampToIsoDate(d.dueAt) || '',
    dueDate: d.dueAt || timestampToIsoDate(d.dueAt) || '',
    cancelledAt: timestampToLabel(d.cancelledAt) || null,
    paidAt: timestampToLabel(d.paidAt) || null,
    createdAt: timestampToLabel(d.createdAt) || '',
    updatedAt: timestampToLabel(d.updatedAt) || '',
    createdBy: d.createdBy || '',
    issuedByOfficerId: d.createdBy || '',
  }
}

function mapPaymentDoc(snap) {
  const d = snap.data()
  const id = d.paymentId || snap.id
  return {
    ...d,
    id,
    paymentId: id,
    status: d.paymentStatus || d.status || 'Initiated',
    amount: Number(d.amount || 0),
    initiatedAt: timestampToLabel(d.initiatedAt) || '',
    completedAt: timestampToLabel(d.completedAt) || null,
    demoOnly: d.demoOnly !== false,
  }
}

function mapNotificationDoc(snap) {
  const d = snap.data()
  return {
    ...d,
    id: d.notificationId || snap.id,
    notificationId: d.notificationId || snap.id,
    severity: d.type || d.severity || 'info',
    timestamp: timestampToLabel(d.createdAt) || 'Recently',
    read: Boolean(d.read),
  }
}

function mapActivityDoc(snap) {
  const d = snap.data()
  return {
    ...d,
    id: d.activityId || snap.id,
    activityId: d.activityId || snap.id,
    actor: d.actorName ? `${d.actorName} (${d.actorId})` : d.actorId,
    action: d.description || d.action,
    category: d.targetType || d.action || 'System',
    timestamp: timestampToLabel(d.createdAt) || '',
  }
}

async function fetchUsersList(db, maxDocs = LIMITS.DEFAULT_LIST_LIMIT) {
  const cacheKey = `users:${maxDocs}`
  const cached = getCached(cacheKey)
  if (cached) return cached
  const perRoleLimit = Math.max(10, Math.ceil(maxDocs / ROLE_DIRECTORIES.length))
  const snaps = await Promise.all(
    ROLE_DIRECTORIES.map((dir) =>
      getDocs(query(getUsersCollection(db, dir), limit(perRoleLimit)))
    )
  )
  const combined = snaps.flatMap((snap) => snap.docs.map(mapUserDoc))
  return setCached(cacheKey, combined)
}

async function findUserSnapByUid(db, roleDir, uidOrDocId) {
  if (!uidOrDocId) return null
  const byUidSnap = await getDocs(
    query(getUsersCollection(db, roleDir), where('uid', '==', uidOrDocId), limit(1))
  )
  if (!byUidSnap.empty) {
    return byUidSnap.docs[0]
  }
  const directSnap = await getDoc(getUserDocRef(db, roleDir, uidOrDocId))
  return directSnap.exists() ? directSnap : null
}

async function fetchOfficersList(db) {
  const cacheKey = 'officers:all'
  const cached = getCached(cacheKey)
  if (cached) return cached
  const snap = await getDocs(
    query(getUsersCollection(db, 'office'), limit(LIMITS.DEFAULT_LIST_LIMIT))
  )
  return setCached(cacheKey, snap.docs.map(mapUserDoc))
}

async function fetchViolationTypesList(db) {
  const cacheKey = 'violationTypes:all'
  const cached = getCached(cacheKey)
  if (cached) return cached
  const byId = new Map(DEFAULT_VIOLATION_TYPES.map((t) => [t.typeId, { ...t, id: t.typeId }]))
  try {
    const snap = await getDocs(
      query(collection(db, COLS.VIOLATION_TYPES), limit(LIMITS.DEFAULT_LIST_LIMIT))
    )
    for (const d of snap.docs) {
      const mapped = mapViolationTypeDoc(d)
      byId.set(mapped.typeId, mapped)
    }
  } catch {
    // Fallback to built-in default MV Act violation categories when Firestore read fails
  }
  return setCached(cacheKey, Array.from(byId.values()))
}

function buildCoverageMeta(maxDocs, countsByCollection) {
  const truncatedCollections = Object.entries(countsByCollection)
    .filter(([, count]) => count >= maxDocs)
    .map(([name]) => name)
  return {
    isPartialSample: truncatedCollections.length > 0,
    truncatedCollections,
    fetchLimit: maxDocs,
    notice: truncatedCollections.length
      ? `Bounded Spark sample (${maxDocs} records max per collection; truncated: ${truncatedCollections.join(', ')}). Use paginated tables for full record browsing.`
      : '',
  }
}

async function fetchPaginatedCollection(
  db,
  {
    collectionName,
    filters = [],
    orderField = 'createdAt',
    orderDir = 'desc',
    pageSize = 25,
    cursor = null,
    mapper = (snap) => snap.data(),
  }
) {
  const safeLimit = Math.max(1, Math.min(Number(pageSize) || 25, LIMITS.DEFAULT_LIST_LIMIT))
  const constraints = [...filters, orderBy(orderField, orderDir)]
  if (cursor) constraints.push(startAfter(cursor))
  constraints.push(limit(safeLimit + 1))

  const snap = await getDocs(query(collection(db, collectionName), ...constraints))
  const hasMore = snap.docs.length > safeLimit
  const pageDocs = hasMore ? snap.docs.slice(0, safeLimit) : snap.docs
  return {
    items: pageDocs.map(mapper),
    nextCursor: hasMore ? pageDocs[pageDocs.length - 1] : null,
    hasMore,
    pageSize: safeLimit,
    isServerFiltered: filters.length > 0,
  }
}

async function fetchScopedCollections(db, { roleKey, uid, maxDocs = LIMITS.DEFAULT_LIST_LIMIT }) {
  const cacheKey = `scoped:${roleKey}:${uid}:${maxDocs}`
  const cached = getCached(cacheKey)
  if (cached) return cached

  if (roleKey === 'admin') {
    const [users, officers, vehiclesSnap, types, violationsSnap, challansSnap, paymentsSnap, activitiesSnap] =
      await Promise.all([
        fetchUsersList(db, maxDocs),
        fetchOfficersList(db),
        getDocs(query(collection(db, COLS.VEHICLES), limit(maxDocs))),
        fetchViolationTypesList(db),
        getDocs(
          query(
            collection(db, COLS.VIOLATIONS),
            orderBy('createdAt', 'desc'),
            limit(maxDocs)
          )
        ),
        getDocs(
          query(
            collection(db, COLS.CHALLANS),
            orderBy('createdAt', 'desc'),
            limit(maxDocs)
          )
        ),
        getDocs(
          query(
            collection(db, COLS.PAYMENTS),
            orderBy('initiatedAt', 'desc'),
            limit(maxDocs)
          )
        ),
        getDocs(
          query(
            collection(db, COLS.ACTIVITIES),
            orderBy('createdAt', 'desc'),
            limit(LIMITS.ACTIVITIES_LIMIT)
          )
        ),
      ])

    const dataCoverage = buildCoverageMeta(maxDocs, {
      users: users.length,
      vehicles: vehiclesSnap.docs.length,
      violations: violationsSnap.docs.length,
      challans: challansSnap.docs.length,
      payments: paymentsSnap.docs.length,
    })

    return setCached(cacheKey, {
      users,
      officers,
      vehicles: vehiclesSnap.docs.map(mapVehicleDoc),
      violationTypes: types,
      violations: violationsSnap.docs.map(mapViolationDoc),
      challans: challansSnap.docs.map(mapChallanDoc),
      payments: paymentsSnap.docs.map(mapPaymentDoc),
      activities: activitiesSnap.docs.map(mapActivityDoc),
      dataCoverage,
    })
  }

  if (roleKey === 'office') {
    const [
      officers,
      vehiclesSnap,
      types,
      assignedSnap,
      createdSnap,
      reviewedSnap,
      challansSnap,
    ] = await Promise.all([
      fetchOfficersList(db),
      getDocs(query(collection(db, COLS.VEHICLES), limit(maxDocs))),
      fetchViolationTypesList(db),
      getDocs(
        query(
          collection(db, COLS.VIOLATIONS),
          where('assignedOfficerId', '==', uid),
          limit(maxDocs)
        )
      ),
      getDocs(
        query(
          collection(db, COLS.VIOLATIONS),
          where('createdByOfficerId', '==', uid),
          limit(maxDocs)
        )
      ),
      getDocs(
        query(
          collection(db, COLS.VIOLATIONS),
          where('reviewedBy', '==', uid),
          limit(maxDocs)
        )
      ),
      getDocs(
        query(
          collection(db, COLS.CHALLANS),
          where('createdBy', '==', uid),
          limit(maxDocs)
        )
      ),
    ])

    const vMap = new Map()
    for (const snap of [
      ...assignedSnap.docs,
      ...createdSnap.docs,
      ...reviewedSnap.docs,
    ]) {
      const mapped = mapViolationDoc(snap)
      vMap.set(mapped.violationId, mapped)
    }

    return setCached(cacheKey, {
      users: officers,
      officers,
      vehicles: vehiclesSnap.docs.map(mapVehicleDoc),
      violationTypes: types,
      violations: Array.from(vMap.values()),
      challans: challansSnap.docs.map(mapChallanDoc),
      payments: [],
      activities: [],
      dataCoverage: buildCoverageMeta(maxDocs, {
        vehicles: vehiclesSnap.docs.length,
        assignedViolations: assignedSnap.docs.length,
        createdViolations: createdSnap.docs.length,
        reviewedViolations: reviewedSnap.docs.length,
        challans: challansSnap.docs.length,
      }),
    })
  }

  // Citizen strictly queries ONLY ownerId == uid
  const [vehiclesSnap, types, violationsSnap, challansSnap, paymentsSnap] =
    await Promise.all([
      getDocs(
        query(
          collection(db, COLS.VEHICLES),
          where('ownerId', '==', uid),
          limit(maxDocs)
        )
      ),
      fetchViolationTypesList(db),
      getDocs(
        query(
          collection(db, COLS.VIOLATIONS),
          where('ownerId', '==', uid),
          limit(maxDocs)
        )
      ),
      getDocs(
        query(
          collection(db, COLS.CHALLANS),
          where('ownerId', '==', uid),
          limit(maxDocs)
        )
      ),
      getDocs(
        query(
          collection(db, COLS.PAYMENTS),
          where('ownerId', '==', uid),
          limit(maxDocs)
        )
      ),
    ])

  return setCached(cacheKey, {
    users: [],
    officers: [],
    vehicles: vehiclesSnap.docs.map(mapVehicleDoc),
    violationTypes: types,
    violations: violationsSnap.docs.map(mapViolationDoc),
    challans: challansSnap.docs.map(mapChallanDoc),
    payments: paymentsSnap.docs.map(mapPaymentDoc),
    activities: [],
    dataCoverage: buildCoverageMeta(maxDocs, {
      vehicles: vehiclesSnap.docs.length,
      violations: violationsSnap.docs.length,
      challans: challansSnap.docs.length,
      payments: paymentsSnap.docs.length,
    }),
  })
}

function enrichChallanRecord(challan, usersMap, officersMap, violationsMap, paymentsList) {
  const owner = usersMap.get(challan.ownerId)
  const officer = officersMap.get(challan.createdBy || challan.issuedByOfficerId)
  const linkedViolation = violationsMap.get(challan.violationId)
  const linkedPayments = paymentsList
    .filter((p) => p.challanId === challan.challanId)
    .sort((a, b) => String(b.initiatedAt || '').localeCompare(String(a.initiatedAt || '')))
  const successfulPayment =
    linkedPayments.find((p) => p.paymentStatus === 'Successful') || null
  const activeInitiatedPayment =
    linkedPayments.find((p) => p.paymentStatus === 'Initiated') || null
  const latestPayment = linkedPayments[0] || null

  let paymentStatus = 'Unpaid'
  if (challan.status === 'Paid' || successfulPayment) {
    paymentStatus = 'Successful'
  } else if (activeInitiatedPayment) {
    paymentStatus = 'Initiated'
  } else if (latestPayment?.paymentStatus === 'Failed') {
    paymentStatus = 'Failed'
  }

  return {
    ...challan,
    ownerName: owner?.fullName || 'Citizen Owner',
    ownerEmail: owner?.email || '',
    ownerPhone: owner?.phone || '',
    officerName: officer?.fullName || officer?.name || 'Traffic Officer',
    officerBadge: officer?.badgeNumber || '',
    violationType:
      challan.violationType ||
      linkedViolation?.violationType ||
      'Traffic Violation',
    violationDescription:
      challan.violationDescription || linkedViolation?.description || '',
    location: challan.location || linkedViolation?.location || '',
    violationDateTime: linkedViolation?.dateTime || challan.issuedAt,
    evidenceImage: linkedViolation
      ? evidenceStorageService.resolveEvidencePreview(linkedViolation)
      : null,
    paymentStatus,
    latestPayment,
    successfulPayment,
    activeInitiatedPayment,
    receiptNumber: successfulPayment?.receiptNumber || null,
    transactionId: successfulPayment?.transactionId || null,
    paymentMethod: successfulPayment?.paymentMethod || null,
  }
}

function enrichViolationRecord(v, usersMap, officersMap, vehiclesMap, typesMap, challansMap) {
  const owner = usersMap.get(v.ownerId)
  const assignedOfficer = v.assignedOfficerId
    ? officersMap.get(v.assignedOfficerId)
    : null
  const createdByOfficer = v.createdByOfficerId
    ? officersMap.get(v.createdByOfficerId)
    : null
  const vehicle = vehiclesMap.get(v.vehicleId)
  const typeObj = typesMap.get(v.violationTypeId)
  const linkedChallan = challansMap.get(v.violationId) || null

  return {
    ...v,
    violationType: v.violationType || typeObj?.name || 'Traffic Violation',
    ownerName: owner?.fullName || 'Registered Citizen',
    ownerEmail: owner?.email || '',
    ownerPhone: owner?.phone || '',
    officerName:
      assignedOfficer?.fullName ||
      (v.assignedOfficerId ? 'Assigned Official' : 'Unassigned'),
    assignedOfficerName:
      assignedOfficer?.fullName ||
      (v.assignedOfficerId ? 'Assigned Official' : 'Unassigned'),
    assignedOfficerBadge: assignedOfficer?.badgeNumber || '',
    createdByOfficerName:
      createdByOfficer?.fullName || v.reportedBy || 'System',
    vehicleDetails: vehicle || null,
    violationTypeDetails: typeObj || null,
    linkedChallan,
    evidenceImage: evidenceStorageService.resolveEvidencePreview(v),
  }
}

async function writeActivityAndNotification(
  db,
  { actorId, actorRole, actorName, action, targetId, targetType, description, notification }
) {
  const batch = writeBatch(db)
  const actId = generateId('ACT')
  batch.set(doc(db, COLS.ACTIVITIES, actId), {
    activityId: actId,
    actorId,
    actorRole,
    actorName: actorName || '',
    action,
    targetId: targetId || '',
    targetType: targetType || '',
    description,
    createdAt: serverTimestamp(),
  })

  if (notification && notification.userId) {
    const ntfId = generateId('NTF')
    batch.set(doc(db, COLS.NOTIFICATIONS, ntfId), {
      notificationId: ntfId,
      userId: notification.userId,
      title: notification.title,
      message: notification.message,
      type: notification.type || 'info',
      ...(notification.priority ? { priority: notification.priority } : {}),
      ...(notification.recipientRole ? { recipientRole: notification.recipientRole } : {}),
      ...(notification.targetPath ? { targetPath: notification.targetPath } : {}),
      ...(notification.notificationType ? { notificationType: notification.notificationType } : {}),
      read: false,
      createdAt: serverTimestamp(),
    })
  }

  await batch.commit()
}

export const firebaseDashboardProvider = {
  invalidateCache(prefix = '') {
    invalidateCache(prefix)
  },

  /**
   * Returns a normalized snapshot scoped to the acting user for analyticsService.
   */
  async getAnalyticsSnapshot(actingUser) {
    const db = requireDb()
    const roleKey = actingUser?.roleKey || 'citizen'
    const uid = actingUser?.uid || actingUser?.id
    if (!uid) {
      throw new Error('Authenticated user UID is required for Firestore analytics.')
    }
    const scoped = await fetchScopedCollections(db, {
      roleKey,
      uid,
      maxDocs: LIMITS.ANALYTICS_FETCH_LIMIT,
    })
    return scoped
  },

  async getAdminDashboardData() {
    try {
      const db = requireDb()
      const scoped = await fetchScopedCollections(db, {
        roleKey: 'admin',
        uid: 'admin',
      })
      const usersMap = new Map(scoped.users.map((u) => [u.id, u]))
      const officersMap = new Map(scoped.officers.map((o) => [o.id, o]))
      const vehiclesMap = new Map(scoped.vehicles.map((v) => [v.id, v]))
      const typesMap = new Map(scoped.violationTypes.map((t) => [t.typeId, t]))
      const challansMap = new Map(scoped.challans.map((c) => [c.violationId, c]))

      const pendingApprovals = scoped.violations.filter((v) =>
        ['Pending Review', 'Assigned', 'Under Review'].includes(v.reviewStatus)
      ).length
      const challansIssued = scoped.challans.filter(
        (c) => c.status !== 'Cancelled'
      ).length
      const totalFineCollection = scoped.payments
        .filter((p) => p.paymentStatus === 'Successful')
        .reduce((sum, p) => sum + Number(p.amount || 0), 0)

      const challanCounts = {
        'Pending Payment': scoped.challans.filter(
          (c) => c.status === 'Pending Payment'
        ).length,
        Paid: scoped.challans.filter((c) => c.status === 'Paid').length,
        Cancelled: scoped.challans.filter((c) => c.status === 'Cancelled').length,
      }

      // Compute monthly trend strictly from actual Firestore documents
      const monthBuckets = new Map()
      for (const v of scoped.violations) {
        const ym = String(v.violationDate || '').slice(0, 7)
        if (!ym) continue
        if (!monthBuckets.has(ym)) {
          monthBuckets.set(ym, { month: ym, violations: 0, challans: 0 })
        }
        monthBuckets.get(ym).violations += 1
      }
      for (const c of scoped.challans) {
        if (c.status === 'Cancelled') continue
        const ym = String(c.issuedAt || '').slice(0, 7)
        if (!ym) continue
        if (!monthBuckets.has(ym)) {
          monthBuckets.set(ym, { month: ym, violations: 0, challans: 0 })
        }
        monthBuckets.get(ym).challans += 1
      }
      const violationTrends = Array.from(monthBuckets.values()).sort((a, b) =>
        a.month.localeCompare(b.month)
      )

      const recentViolations = scoped.violations
        .slice(0, 6)
        .map((v) =>
          enrichViolationRecord(
            v,
            usersMap,
            officersMap,
            vehiclesMap,
            typesMap,
            challansMap
          )
        )

      const totalCitizens = scoped.users.filter(
        (u) => u.roleKey === 'citizen' || u.role === 'Citizen'
      ).length
      const totalOfficers = scoped.officers.length
      const pendingVehiclesCount = scoped.vehicles.filter(
        (v) => v.status === 'Pending Verification'
      ).length

      const [junctionsSnap, incidentsSnap] = await Promise.all([
        getDocs(query(collection(db, COLS.JUNCTIONS), limit(LIMITS.DEFAULT_LIST_LIMIT))).catch(
          () => ({ docs: [] })
        ),
        getDocs(query(collection(db, COLS.INCIDENTS), limit(LIMITS.DEFAULT_LIST_LIMIT))).catch(
          () => ({ docs: [] })
        ),
      ])
      const activeIncidentsCount = incidentsSnap.docs.filter(
        (d) => !['Resolved', 'Rejected'].includes(d.data()?.status)
      ).length

      return {
        metrics: {
          totalUsers: scoped.users.length,
          totalCitizens,
          totalOfficers,
          totalVehicles: scoped.vehicles.length,
          pendingVehiclesCount,
          totalViolations: scoped.violations.length,
          pendingApprovals,
          challansIssued,
          totalFineCollection,
          activeIncidentsCount,
          totalJunctionsCount: junctionsSnap.docs.length,
          supportsMobilityOps: true,
        },
        challanStatusOverview: challanCounts,
        violationTrends,
        recentViolations,
        recentActivities: scoped.activities.slice(0, 6),
        dataCoverage: scoped.dataCoverage,
      }
    } catch (error) {
      throw new Error(mapFirestoreError(error, 'Failed to load Admin dashboard from Firestore.'))
    }
  },

  async getUsers({ search = '', role = 'all', status = 'all' } = {}) {
    const db = requireDb()
    const users = await fetchUsersList(db)
    const q = search.trim().toLowerCase()
    return users.filter((u) => {
      const matchesRole =
        role === 'all' || u.role === role || u.roleKey === role.toLowerCase()
      const matchesStatus =
        status === 'all' ||
        u.status === status ||
        u.accountStatus === status.toLowerCase()
      const matchesSearch =
        !q ||
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.id.toLowerCase().includes(q)
      return matchesRole && matchesStatus && matchesSearch
    })
  },

  async getOfficers({ search = '', zone = 'all', status = 'all' } = {}) {
    const db = requireDb()
    const [officers, violationsSnap] = await Promise.all([
      fetchOfficersList(db),
      getDocs(query(collection(db, COLS.VIOLATIONS), limit(LIMITS.DEFAULT_LIST_LIMIT))),
    ])
    const violations = violationsSnap.docs.map(mapViolationDoc)
    const q = search.trim().toLowerCase()

    return officers
      .map((off) => {
        const assignedList = violations.filter(
          (v) => v.assignedOfficerId === off.id
        )
        const assignedCases = assignedList.length
        const pendingCases = assignedList.filter((v) =>
          ['Pending Review', 'Assigned', 'Under Review'].includes(v.reviewStatus)
        ).length
        const reviewedCases = violations.filter(
          (v) =>
            v.reviewedBy === off.id &&
            ['Approved', 'Rejected', 'Challan Issued'].includes(v.reviewStatus)
        ).length
        return {
          ...off,
          assignedCases,
          pendingCases,
          reviewedCases,
        }
      })
      .filter((off) => {
        const matchesZone = zone === 'all' || off.assignedZone === zone
        const matchesStatus = status === 'all' || off.status === status
        const matchesSearch =
          !q ||
          off.name.toLowerCase().includes(q) ||
          off.badgeNumber.toLowerCase().includes(q) ||
          off.id.toLowerCase().includes(q)
        return matchesZone && matchesStatus && matchesSearch
      })
  },

  /**
   * Admin-only Official provisioning on Firebase Spark:
   * Creates the Official's Firebase Auth account via an isolated secondary app
   * (so the Admin stays signed in), then atomically writes users/office,
   * users/office/users/{profileDocId}, and roleIndex/{uid}.
   */
  async createOfficialAccount(
    { fullName, email, password, assignedZone, badgeNumber = '', shift = 'Morning', phone = '' },
    adminUser
  ) {
    if (adminUser?.roleKey !== 'admin') {
      return { success: false, error: 'Unauthorized: Admin access required.' }
    }

    const cleanName = String(fullName || '').trim()
    const cleanEmail = String(email || '').trim().toLowerCase()
    const cleanPassword = String(password || '')
    const cleanZone = String(assignedZone || '').trim()
    const cleanBadge = String(badgeNumber || '').trim()
    const cleanShift = String(shift || 'Morning').trim()
    const cleanPhone = String(phone || '').trim()

    const fieldErrors = {}
    if (cleanName.length < 2) {
      fieldErrors.fullName = 'Official name must be at least 2 characters.'
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      fieldErrors.email = 'Enter a valid email address for the Official Login ID.'
    }
    if (cleanPassword.length < 6) {
      fieldErrors.password = 'Password must be at least 6 characters.'
    }
    if (cleanZone.length < 2) {
      fieldErrors.assignedZone = 'Assigned enforcement zone is required.'
    }
    if (Object.keys(fieldErrors).length > 0) {
      return {
        success: false,
        error: 'Please correct the highlighted Official account fields.',
        fieldErrors,
      }
    }

    let secondaryAuth = null
    try {
      const db = requireDb()
      const secondaryApp = getSecondaryProvisionerApp()
      if (!secondaryApp) {
        return { success: false, error: 'Firebase configuration is incomplete.' }
      }

      secondaryAuth = getAuth(secondaryApp)
      await setPersistence(secondaryAuth, inMemoryPersistence)

      const credential = await createUserWithEmailAndPassword(
        secondaryAuth,
        cleanEmail,
        cleanPassword
      )
      const newUid = credential.user.uid

      // Resolve a clean, collision-free human-readable slug under users/office/users/{slug}
      const baseSlug = buildReadableUserDocId(cleanName, cleanEmail, newUid)
      let profileDocId = baseSlug
      const existingSlugSnap = await getDoc(getUserDocRef(db, 'office', baseSlug))
      if (existingSlugSnap.exists()) {
        const suffix = String(newUid || '').slice(0, 4).toLowerCase() || 'off'
        profileDocId = `${baseSlug.slice(0, 27)}-${suffix}`
      }

      const batch = writeBatch(db)
      batch.set(getRoleAnchorRef(db, 'office'), { role: 'office' }, { merge: true })
      batch.set(getUserDocRef(db, 'office', profileDocId), {
        docId: profileDocId,
        uid: newUid,
        name: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        role: 'office',
        accountStatus: 'active',
        assignedZone: cleanZone,
        badgeNumber: cleanBadge || `TRF-${String(profileDocId).slice(0, 6).toUpperCase()}`,
        shift: cleanShift || 'Morning',
        address: '',
        emailVerified: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
      batch.set(getRoleIndexDocRef(db, newUid), {
        uid: newUid,
        role: 'office',
        profileDocId,
        createdAt: serverTimestamp(),
      })
      await batch.commit()

      await writeActivityAndNotification(db, {
        actorId: adminUser.uid || adminUser.id,
        actorRole: 'admin',
        actorName: adminUser.fullName || 'Administrator',
        action: 'Official Provisioned',
        targetId: profileDocId,
        targetType: 'Officer Management',
        description: `Provisioned Official account ${cleanName} (${cleanEmail}) in ${cleanZone}.`,
      }).catch(() => {})

      invalidateCache()
      return {
        success: true,
        data: {
          uid: newUid,
          profileDocId,
          fullName: cleanName,
          email: cleanEmail,
          password: cleanPassword,
          assignedZone: cleanZone,
          badgeNumber: cleanBadge || `TRF-${String(profileDocId).slice(0, 6).toUpperCase()}`,
          shift: cleanShift || 'Morning',
        },
        message: `Official account created for ${cleanName} (${cleanEmail}).`,
      }
    } catch (error) {
      return {
        success: false,
        error: error?.code?.startsWith('auth/')
          ? mapFirebaseAuthError(error)
          : mapFirestoreError(error, 'Failed to provision Official account.'),
      }
    } finally {
      if (secondaryAuth) {
        await signOut(secondaryAuth).catch(() => {})
      }
    }
  },

  async updateOfficerMetadata(officerUid, { assignedZone, accountStatus }, adminUser) {
    try {
      if (adminUser?.roleKey !== 'admin') {
        return { success: false, error: 'Unauthorized: Admin access required.' }
      }
      const db = requireDb()
      const snap = await findUserSnapByUid(db, 'office', officerUid)
      if (!snap || !snap.exists()) {
        return { success: false, error: 'Official profile not found.' }
      }
      if (normalizeRoleKey(snap.data().role) !== 'office') {
        return { success: false, error: 'Target account is not an Official profile.' }
      }
      const updates = {
        updatedAt: serverTimestamp(),
      }
      if (assignedZone !== undefined) {
        updates.assignedZone = String(assignedZone || '').trim()
      }
      if (accountStatus !== undefined) {
        updates.accountStatus = String(accountStatus).toLowerCase() === 'active'
          ? 'active'
          : 'inactive'
      }
      // Never modify role field from client updates
      await updateDoc(snap.ref, updates)
      invalidateCache()
      return {
        success: true,
        message: 'Officer metadata updated (role field remains locked).',
      }
    } catch (error) {
      return { success: false, error: mapFirestoreError(error) }
    }
  },

  async getVehicles({ search = '' } = {}) {
    return this.searchVehicles({ query: search })
  },

  async getAllVehicles(filters = {}) {
    return this.searchVehicles({
      query: filters.search || filters.query || '',
      vehicleType: filters.vehicleType || 'all',
      status: filters.status || 'all',
      ownerId: filters.ownerId || 'all',
    })
  },

  async getVehicleById(vehicleId) {
    try {
      const db = requireDb()
      const snap = await getDoc(doc(db, COLS.VEHICLES, vehicleId))
      if (!snap.exists()) return null
      return mapVehicleDoc(snap)
    } catch {
      return null
    }
  },

  async getVehiclesByOwner(ownerId) {
    if (!ownerId) return []
    const db = requireDb()
    const snap = await getDocs(
      query(
        collection(db, COLS.VEHICLES),
        where('ownerId', '==', ownerId),
        limit(LIMITS.DEFAULT_LIST_LIMIT)
      )
    )
    return snap.docs.map(mapVehicleDoc)
  },

  async searchVehicles({
    query: searchText = '',
    vehicleType = 'all',
    status = 'all',
    ownerId = 'all',
  } = {}) {
    const db = requireDb()
    const constraints = []
    if (ownerId !== 'all') constraints.push(where('ownerId', '==', ownerId))
    if (status !== 'all') constraints.push(where('status', '==', status))
    constraints.push(limit(LIMITS.DEFAULT_LIST_LIMIT))

    const snap = await getDocs(query(collection(db, COLS.VEHICLES), ...constraints))
    const users = await fetchUsersList(db).catch(() => [])
    const usersMap = new Map(users.map((u) => [u.id, u]))
    const q = searchText.trim().toLowerCase()
    const normQ = normalizeRegistrationNumber(searchText)

    return snap.docs
      .map(mapVehicleDoc)
      .filter((veh) => {
        const matchesType =
          vehicleType === 'all' || veh.vehicleType === vehicleType
        const owner = usersMap.get(veh.ownerId)
        const matchesSearch =
          !q ||
          veh.registrationNumber.toLowerCase().includes(q) ||
          (normQ && veh.normalizedRegistrationNumber.includes(normQ)) ||
          veh.vehicleId.toLowerCase().includes(q) ||
          veh.makeModel.toLowerCase().includes(q) ||
          (owner?.fullName || '').toLowerCase().includes(q)
        return matchesType && matchesSearch
      })
      .map((veh) => {
        const owner = usersMap.get(veh.ownerId)
        return {
          ...veh,
          ownerName: owner?.fullName || 'Registered Citizen',
          ownerEmail: owner?.email || '',
          ownerPhone: owner?.phone || '',
        }
      })
  },

  async registerVehicle(payload, currentUser) {
    try {
      if (!currentUser || currentUser.roleKey !== 'citizen') {
        return {
          success: false,
          error: 'Only authenticated Citizens can register vehicles.',
        }
      }

      const validation = validateVehicleForm(payload)
      if (!validation.isValid) {
        return {
          success: false,
          error: 'Please correct the highlighted vehicle registration fields.',
          fieldErrors: validation.errors,
        }
      }

      const db = requireDb()
      const ownerId = currentUser.uid || currentUser.id
      const normalized = normalizeRegistrationNumber(payload.registrationNumber)
      const formatted = formatRegistrationNumber(payload.registrationNumber)

      // Check duplicate plate within citizen's own vehicles (must constrain ownerId per Security Rules)
      const existingSnap = await getDocs(
        query(
          collection(db, COLS.VEHICLES),
          where('ownerId', '==', ownerId),
          limit(LIMITS.DEFAULT_LIST_LIMIT)
        )
      )
      const hasDuplicate = existingSnap.docs.some(
        (docSnap) => docSnap.data()?.normalizedRegistrationNumber === normalized
      )
      if (hasDuplicate) {
        return {
          success: false,
          error: `Vehicle ${formatted} is already registered under your account.`,
          fieldErrors: {
            registrationNumber:
              'You already registered a vehicle with this registration number.',
          },
        }
      }

      const vehicleId = generateId('VEH')
      const newVehicle = {
        vehicleId,
        ownerId,
        registrationNumber: formatted,
        normalizedRegistrationNumber: normalized,
        vehicleType: payload.vehicleType,
        manufacturer: payload.manufacturer.trim(),
        model: payload.model.trim(),
        color: payload.color.trim(),
        fuelType: payload.fuelType,
        registrationDate: payload.registrationDate,
        status: 'Pending Verification',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        verifiedAt: null,
        rejectionReason: '',
      }

      await setDoc(doc(db, COLS.VEHICLES, vehicleId), newVehicle)
      await writeActivityAndNotification(db, {
        actorId: ownerId,
        actorRole: 'citizen',
        actorName: currentUser.fullName,
        action: 'Vehicle Registered',
        targetId: vehicleId,
        targetType: 'Vehicle Registry',
        description: `Registered vehicle ${formatted} (${newVehicle.manufacturer} ${newVehicle.model}) for verification.`,
        notification: {
          userId: ownerId,
          title: `Vehicle Submitted: ${formatted}`,
          message: `Your registration for ${formatted} (${newVehicle.manufacturer} ${newVehicle.model}) is Pending Verification.`,
          type: 'info',
        },
      })

      invalidateCache()
      return {
        success: true,
        data: {
          ...newVehicle,
          id: vehicleId,
          makeModel: `${newVehicle.manufacturer} ${newVehicle.model}`,
        },
        message: `Vehicle ${formatted} submitted for verification.`,
      }
    } catch (error) {
      return { success: false, error: mapFirestoreError(error) }
    }
  },

  async updateVehicle(vehicleId, updates, currentUser) {
    try {
      const db = requireDb()
      const ref = doc(db, COLS.VEHICLES, vehicleId)
      const snap = await getDoc(ref)
      if (!snap.exists()) {
        return { success: false, error: 'Vehicle record not found.' }
      }
      const target = mapVehicleDoc(snap)
      const isAdmin = currentUser?.roleKey === 'admin'
      const isOwner =
        currentUser?.roleKey === 'citizen' &&
        target.ownerId === (currentUser.uid || currentUser.id)

      if (!isAdmin && !isOwner) {
        return { success: false, error: 'Unauthorized to edit this vehicle.' }
      }
      if (isOwner && target.status !== 'Pending Verification') {
        return {
          success: false,
          error:
            'Only Pending Verification vehicles can be edited by Citizens.',
        }
      }

      const validation = validateVehicleForm(updates)
      if (!validation.isValid) {
        return {
          success: false,
          error: 'Please correct the highlighted vehicle fields.',
          fieldErrors: validation.errors,
        }
      }

      const formatted = formatRegistrationNumber(updates.registrationNumber)
      const normalized = normalizeRegistrationNumber(updates.registrationNumber)

      await updateDoc(ref, {
        registrationNumber: formatted,
        normalizedRegistrationNumber: normalized,
        vehicleType: updates.vehicleType,
        manufacturer: updates.manufacturer.trim(),
        model: updates.model.trim(),
        color: updates.color.trim(),
        fuelType: updates.fuelType,
        registrationDate: updates.registrationDate,
        updatedAt: serverTimestamp(),
      })

      invalidateCache()
      return {
        success: true,
        message: `Vehicle ${formatted} updated.`,
      }
    } catch (error) {
      return { success: false, error: mapFirestoreError(error) }
    }
  },

  async withdrawVehicle(vehicleId, currentUser) {
    try {
      const db = requireDb()
      const ref = doc(db, COLS.VEHICLES, vehicleId)
      const snap = await getDoc(ref)
      if (!snap.exists()) {
        return { success: false, error: 'Vehicle record not found.' }
      }
      const target = mapVehicleDoc(snap)
      if (
        currentUser?.roleKey !== 'citizen' ||
        target.ownerId !== (currentUser.uid || currentUser.id)
      ) {
        return { success: false, error: 'Unauthorized to withdraw this vehicle.' }
      }
      if (target.status !== 'Pending Verification') {
        return {
          success: false,
          error: 'Only Pending Verification vehicles can be withdrawn.',
        }
      }

      await deleteDoc(ref)
      invalidateCache()
      return {
        success: true,
        message: `Vehicle ${target.registrationNumber} withdrawn.`,
      }
    } catch (error) {
      return { success: false, error: mapFirestoreError(error) }
    }
  },

  async approveVehicle(vehicleId, actorUser) {
    try {
      const roleKey = actorUser?.roleKey
      if (roleKey !== 'admin' && roleKey !== 'office') {
        return { success: false, error: 'Unauthorized: Admin or Officer verification access required.' }
      }
      const actorUid = actorUser.uid || actorUser.id
      const db = requireDb()
      const ref = doc(db, COLS.VEHICLES, vehicleId)

      const updatedTarget = await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref)
        if (!snap.exists()) {
          throw new Error('Vehicle record not found.')
        }
        const target = mapVehicleDoc(snap)
        if (roleKey === 'office' && target.status !== 'Pending Verification') {
          throw new Error('Officers can only verify vehicles with Pending Verification status.')
        }
        tx.update(ref, {
          status: 'Verified',
          verifiedAt: serverTimestamp(),
          verifiedBy: actorUid,
          rejectionReason: '',
          updatedAt: serverTimestamp(),
        })
        return target
      })

      await writeActivityAndNotification(db, {
        actorId: actorUid,
        actorRole: roleKey,
        actorName: actorUser.fullName,
        action: 'Vehicle Approved',
        targetId: vehicleId,
        targetType: 'Vehicle Registry',
        description: `Approved vehicle ${updatedTarget.registrationNumber}.`,
        notification: {
          userId: updatedTarget.ownerId,
          title: `Vehicle Verified: ${updatedTarget.registrationNumber}`,
          message: `Your vehicle ${updatedTarget.registrationNumber} has been verified.`,
          type: 'success',
        },
      })

      invalidateCache()
      return {
        success: true,
        message: `Vehicle ${updatedTarget.registrationNumber} verified.`,
      }
    } catch (error) {
      return { success: false, error: mapFirestoreError(error) }
    }
  },

  async rejectVehicle(vehicleId, reason, actorUser) {
    try {
      const roleKey = actorUser?.roleKey
      if (roleKey !== 'admin' && roleKey !== 'office') {
        return { success: false, error: 'Unauthorized: Admin or Officer access required.' }
      }
      const cleanReason = String(reason || '').trim()
      if (cleanReason.length < 5) {
        return {
          success: false,
          error: 'Please enter a rejection reason of at least 5 characters.',
        }
      }

      const actorUid = actorUser.uid || actorUser.id
      const db = requireDb()
      const ref = doc(db, COLS.VEHICLES, vehicleId)
      const target = await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref)
        if (!snap.exists()) throw new Error('Vehicle record not found.')
        const data = mapVehicleDoc(snap)
        if (roleKey === 'office' && data.status !== 'Pending Verification') {
          throw new Error('Officers can only reject vehicles with Pending Verification status.')
        }
        tx.update(ref, {
          status: 'Rejected',
          rejectionReason: cleanReason,
          verifiedBy: actorUid,
          verifiedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
        return data
      })

      await writeActivityAndNotification(db, {
        actorId: actorUid,
        actorRole: roleKey,
        actorName: actorUser.fullName,
        action: 'Vehicle Rejected',
        targetId: vehicleId,
        targetType: 'Vehicle Registry',
        description: `Rejected vehicle ${target.registrationNumber}: ${cleanReason}`,
        notification: {
          userId: target.ownerId,
          title: `Vehicle Verification Rejected: ${target.registrationNumber}`,
          message: `Verification rejected. Reason: ${cleanReason}`,
          type: 'warning',
        },
      })

      invalidateCache()
      return {
        success: true,
        message: `Vehicle ${target.registrationNumber} marked Rejected.`,
      }
    } catch (error) {
      return { success: false, error: mapFirestoreError(error) }
    }
  },

  async suspendVehicle(vehicleId, { suspend = true } = {}, adminUser) {
    try {
      if (adminUser?.roleKey !== 'admin') {
        return { success: false, error: 'Unauthorized: Admin access required.' }
      }
      const db = requireDb()
      const ref = doc(db, COLS.VEHICLES, vehicleId)
      const nextStatus = suspend ? 'Suspended' : 'Verified'
      const target = await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref)
        if (!snap.exists()) throw new Error('Vehicle record not found.')
        const data = mapVehicleDoc(snap)
        tx.update(ref, {
          status: nextStatus,
          updatedAt: serverTimestamp(),
        })
        return data
      })

      invalidateCache()
      return {
        success: true,
        message: `Vehicle ${target.registrationNumber} status set to ${nextStatus}.`,
      }
    } catch (error) {
      return { success: false, error: mapFirestoreError(error) }
    }
  },

  async getViolationTypes({ search = '', category = 'all', status = 'all' } = {}) {
    const db = requireDb()
    const types = await fetchViolationTypesList(db)
    const q = search.trim().toLowerCase()
    return types.filter((vt) => {
      const matchesCat = category === 'all' || vt.vehicleCategory === category
      const matchesStatus = status === 'all' || vt.status === status
      const matchesSearch =
        !q ||
        vt.name.toLowerCase().includes(q) ||
        vt.typeId.toLowerCase().includes(q) ||
        String(vt.description || '').toLowerCase().includes(q)
      return matchesCat && matchesStatus && matchesSearch
    })
  },

  async createViolationType(payload, adminUser) {
    try {
      if (adminUser?.roleKey !== 'admin') {
        return { success: false, error: 'Unauthorized: Admin access required.' }
      }
      const validation = validateViolationTypeForm(payload)
      if (!validation.isValid) {
        return {
          success: false,
          error: 'Please correct the violation category form errors.',
          fieldErrors: validation.errors,
        }
      }
      const db = requireDb()
      const violationTypeId = generateId('VTP')
      const fine = Number(payload.defaultFineAmount)
      await setDoc(doc(db, COLS.VIOLATION_TYPES, violationTypeId), {
        violationTypeId,
        name: payload.name.trim(),
        description: payload.description.trim(),
        vehicleCategory: payload.vehicleCategory,
        fineAmount: fine,
        legalReference: String(payload.legalReference || 'Standard Code').trim(),
        severity: payload.severity,
        status: payload.status || 'Active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })

      invalidateCache()
      return {
        success: true,
        message: `Violation category "${payload.name.trim()}" created.`,
      }
    } catch (error) {
      return { success: false, error: mapFirestoreError(error) }
    }
  },

  async updateViolationType(typeId, updates, adminUser) {
    try {
      if (adminUser?.roleKey !== 'admin') {
        return { success: false, error: 'Unauthorized: Admin access required.' }
      }
      const validation = validateViolationTypeForm(updates)
      if (!validation.isValid) {
        return {
          success: false,
          error: 'Please correct the violation category fields.',
          fieldErrors: validation.errors,
        }
      }
      const db = requireDb()
      const ref = doc(db, COLS.VIOLATION_TYPES, typeId)
      const existing = await getDoc(ref)
      const payload = {
        violationTypeId: typeId,
        name: updates.name.trim(),
        description: updates.description.trim(),
        vehicleCategory: updates.vehicleCategory,
        fineAmount: Number(updates.defaultFineAmount),
        legalReference: String(updates.legalReference || '').trim(),
        severity: updates.severity,
        status: updates.status || 'Active',
        updatedAt: serverTimestamp(),
      }
      if (existing.exists()) {
        await updateDoc(ref, payload)
      } else {
        await setDoc(ref, {
          ...payload,
          createdBy: adminUser.uid || adminUser.id,
          createdAt: serverTimestamp(),
        })
      }
      invalidateCache()
      return {
        success: true,
        message: `Violation category ${typeId} updated.`,
      }
    } catch (error) {
      return { success: false, error: mapFirestoreError(error) }
    }
  },

  async deactivateViolationType(typeId, activeBool = false, adminUser) {
    try {
      if (adminUser?.roleKey !== 'admin') {
        return { success: false, error: 'Unauthorized: Admin access required.' }
      }
      const db = requireDb()
      const nextStatus = activeBool ? 'Active' : 'Inactive'
      const ref = doc(db, COLS.VIOLATION_TYPES, typeId)
      const existing = await getDoc(ref)
      if (existing.exists()) {
        await updateDoc(ref, {
          status: nextStatus,
          updatedAt: serverTimestamp(),
        })
      } else {
        const def = DEFAULT_VIOLATION_TYPES.find((t) => t.typeId === typeId)
        if (!def) {
          return { success: false, error: 'Violation category not found.' }
        }
        await setDoc(ref, {
          violationTypeId: typeId,
          name: def.name,
          description: def.description,
          vehicleCategory: def.vehicleCategory,
          fineAmount: Number(def.fineAmount || 0),
          legalReference: def.legalReference || '',
          severity: def.severity,
          status: nextStatus,
          createdBy: adminUser.uid || adminUser.id,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      }
      invalidateCache()
      return {
        success: true,
        message: `Violation category ${typeId} set to ${nextStatus}.`,
      }
    } catch (error) {
      return { success: false, error: mapFirestoreError(error) }
    }
  },

  async deleteViolationType(typeId, adminUser) {
    try {
      if (adminUser?.roleKey !== 'admin') {
        return { success: false, error: 'Unauthorized: Admin access required.' }
      }
      const db = requireDb()
      const linkedSnap = await getDocs(
        query(
          collection(db, COLS.VIOLATIONS),
          where('violationTypeId', '==', typeId),
          limit(1)
        )
      )
      if (!linkedSnap.empty) {
        return {
          success: false,
          error:
            'This violation category is referenced by existing violation records and cannot be deleted.',
        }
      }
      await deleteDoc(doc(db, COLS.VIOLATION_TYPES, typeId))
      invalidateCache()
      return { success: true, message: `Violation category ${typeId} deleted.` }
    } catch (error) {
      return { success: false, error: mapFirestoreError(error) }
    }
  },

  async getAllViolations({
    search = '',
    violationTypeId = 'all',
    status = 'all',
    officerId = 'all',
    dateFrom = '',
    dateTo = '',
  } = {}) {
    const db = requireDb()
    const scoped = await fetchScopedCollections(db, {
      roleKey: 'admin',
      uid: 'admin',
    })
    const usersMap = new Map(scoped.users.map((u) => [u.id, u]))
    const officersMap = new Map(scoped.officers.map((o) => [o.id, o]))
    const vehiclesMap = new Map(scoped.vehicles.map((v) => [v.id, v]))
    const typesMap = new Map(scoped.violationTypes.map((t) => [t.typeId, t]))
    const challansMap = new Map(scoped.challans.map((c) => [c.violationId, c]))

    const q = search.trim().toLowerCase()
    const normQ = normalizeRegistrationNumber(search)

    return scoped.violations
      .map((v) =>
        enrichViolationRecord(
          v,
          usersMap,
          officersMap,
          vehiclesMap,
          typesMap,
          challansMap
        )
      )
      .filter((v) => {
        const matchesType =
          violationTypeId === 'all' || v.violationTypeId === violationTypeId
        const matchesStatus = status === 'all' || v.reviewStatus === status
        const matchesOfficer =
          officerId === 'all' ||
          (officerId === 'unassigned'
            ? !v.assignedOfficerId
            : v.assignedOfficerId === officerId)
        const matchesFrom = !dateFrom || (v.violationDate && v.violationDate >= dateFrom)
        const matchesTo = !dateTo || (v.violationDate && v.violationDate <= dateTo)
        const matchesSearch =
          !q ||
          v.violationId.toLowerCase().includes(q) ||
          v.registrationNumber.toLowerCase().includes(q) ||
          (normQ &&
            normalizeRegistrationNumber(v.registrationNumber).includes(normQ)) ||
          v.violationType.toLowerCase().includes(q) ||
          v.location.toLowerCase().includes(q) ||
          v.ownerName.toLowerCase().includes(q)
        return (
          matchesType &&
          matchesStatus &&
          matchesOfficer &&
          matchesFrom &&
          matchesTo &&
          matchesSearch
        )
      })
  },

  async getViolations(filters = {}) {
    return this.getAllViolations(filters)
  },

  async getViolationById(violationId, viewerUser) {
    try {
      const db = requireDb()
      const snap = await getDoc(doc(db, COLS.VIOLATIONS, violationId))
      if (!snap.exists()) return null
      const mapped = mapViolationDoc(snap)
      if (
        viewerUser?.roleKey === 'citizen' &&
        mapped.ownerId !== (viewerUser.uid || viewerUser.id)
      ) {
        return null
      }
      return mapped
    } catch {
      return null
    }
  },

  async getViolationsByVehicle(vehicleId, viewerUser) {
    const db = requireDb()
    const snap = await getDocs(
      query(
        collection(db, COLS.VIOLATIONS),
        where('vehicleId', '==', vehicleId),
        limit(LIMITS.DEFAULT_LIST_LIMIT)
      )
    )
    const rows = snap.docs.map(mapViolationDoc)
    if (viewerUser?.roleKey === 'citizen') {
      const uid = viewerUser.uid || viewerUser.id
      return rows.filter((v) => v.ownerId === uid)
    }
    return rows
  },

  async getViolationsByOwner(ownerId) {
    if (!ownerId) return []
    const db = requireDb()
    const snap = await getDocs(
      query(
        collection(db, COLS.VIOLATIONS),
        where('ownerId', '==', ownerId),
        limit(LIMITS.DEFAULT_LIST_LIMIT)
      )
    )
    return snap.docs.map(mapViolationDoc)
  },

  async getViolationsByOfficer(officerId) {
    if (!officerId) return []
    const db = requireDb()
    const snap = await getDocs(
      query(
        collection(db, COLS.VIOLATIONS),
        where('assignedOfficerId', '==', officerId),
        limit(LIMITS.DEFAULT_LIST_LIMIT)
      )
    )
    return snap.docs.map(mapViolationDoc)
  },

  /**
   * Officer Manual Violation Report (Spark-Compatible: never stores Base64 or
   * Cloud Storage uploads; uses static sample evidence metadata only).
   */
  async createManualViolation(payload, officerUser) {
    try {
      if (!officerUser || officerUser.roleKey !== 'office') {
        return {
          success: false,
          error: 'Unauthorized: only Traffic Officials can submit manual violation reports.',
        }
      }

      const validation = validateManualViolationForm(payload)
      if (!validation.isValid) {
        return {
          success: false,
          error: 'Please correct the highlighted manual violation report fields.',
          fieldErrors: validation.errors,
        }
      }

      const db = requireDb()
      const vehicleSnap = await getDoc(doc(db, COLS.VEHICLES, payload.vehicleId))
      if (!vehicleSnap.exists()) {
        return { success: false, error: 'Selected vehicle does not exist in Firestore.' }
      }
      const vehicle = mapVehicleDoc(vehicleSnap)
      if (vehicle.status !== 'Verified') {
        return {
          success: false,
          error: `Only Verified vehicles may receive manual reports (status: ${vehicle.status}).`,
        }
      }

      const typeSnap = await getDoc(
        doc(db, COLS.VIOLATION_TYPES, payload.violationTypeId)
      )
      const defaultType = DEFAULT_VIOLATION_TYPES.find(
        (t) => t.typeId === payload.violationTypeId
      )
      if (!typeSnap.exists() && !defaultType) {
        return { success: false, error: 'Selected violation category not found.' }
      }
      const vType = typeSnap.exists() ? mapViolationTypeDoc(typeSnap) : defaultType
      if (vType.status !== 'Active') {
        return { success: false, error: 'Selected violation category is Inactive.' }
      }

      const violationId = generateId('VIO')
      const officerUid = officerUser.uid || officerUser.id
      const snapshotFine = Number(vType.fineAmount || 0)
      const parsedLat =
        payload.latitude !== '' && payload.latitude != null
          ? Number(payload.latitude)
          : null
      const parsedLng =
        payload.longitude !== '' && payload.longitude != null
          ? Number(payload.longitude)
          : null

      const docPayload = {
        violationId,
        vehicleId: vehicle.vehicleId,
        ownerId: vehicle.ownerId,
        violationTypeId: vType.violationTypeId,
        violationType: vType.name,
        registrationNumber: vehicle.registrationNumber,
        location: payload.location.trim(),
        latitude: Number.isFinite(parsedLat) ? parsedLat : null,
        longitude: Number.isFinite(parsedLng) ? parsedLng : null,
        violationDate: payload.violationDate,
        violationTime: payload.violationTime,
        description: payload.description.trim(),
        evidenceReference: payload.cameraCode || 'MANUAL-REPORT',
        evidenceUrl: '',
        evidenceType: payload.evidenceType,
        reportedBy: officerUser.fullName || 'Traffic Officer',
        createdByOfficerId: officerUid,
        assignedOfficerId: null, // Self-approval forbidden; Admin assigns another officer
        detectionSource: 'Manual Report',
        detectionConfidence: null,
        reviewStatus: 'Pending Review',
        citizenNotes: '',
        reviewedBy: null,
        reviewedAt: null,
        fineAmountSnapshot: snapshotFine,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }

      await setDoc(doc(db, COLS.VIOLATIONS, violationId), docPayload)
      if (payload.optionalNotes && String(payload.optionalNotes).trim()) {
        const cleanNote = String(payload.optionalNotes).trim()
        const entryId = generateId('NTE')
        await setDoc(doc(db, COLS.VIOLATION_PRIVATE_NOTES, violationId), {
          violationId,
          officerId: officerUid,
          reviewNotes: cleanNote,
          updatedAt: serverTimestamp(),
        })
        await setDoc(
          doc(db, COLS.VIOLATION_PRIVATE_NOTES, violationId, 'entries', entryId),
          {
            entryId,
            violationId,
            officerId: officerUid,
            officerName: officerUser.fullName || 'Traffic Officer',
            action: 'Initial Field Note',
            reviewNotes: cleanNote,
            createdAt: serverTimestamp(),
          }
        )
      }

      await writeActivityAndNotification(db, {
        actorId: officerUid,
        actorRole: 'office',
        actorName: officerUser.fullName,
        action: 'Manual Violation Reported',
        targetId: violationId,
        targetType: 'Violation Queue',
        description: `Manual report ${violationId} (${vType.name}) logged for ${vehicle.registrationNumber}.`,
      })

      invalidateCache()
      return {
        success: true,
        data: { ...docPayload, id: violationId },
        message: `Manual violation ${violationId} logged (snapshot ₹${snapshotFine}).`,
      }
    } catch (error) {
      return { success: false, error: mapFirestoreError(error) }
    }
  },

  async assignViolation(violationId, officerId, adminUser) {
    return this._assignOrReassign(violationId, officerId, adminUser, false)
  },

  async reassignViolation(violationId, officerId, adminUser) {
    return this._assignOrReassign(violationId, officerId, adminUser, true)
  },

  async _assignOrReassign(violationId, officerId, adminUser, isReassign) {
    try {
      if (adminUser?.roleKey !== 'admin') {
        return { success: false, error: 'Unauthorized: Admin access required.' }
      }
      const db = requireDb()
      const officerSnap = await findUserSnapByUid(db, 'office', officerId)
      if (!officerSnap || !officerSnap.exists() || normalizeRoleKey(officerSnap.data().role) !== 'office') {
        return { success: false, error: 'Selected Traffic Official account not found.' }
      }
      const officer = mapUserDoc(officerSnap)
      const assignedOfficerUid = officer.uid

      const vRef = doc(db, COLS.VIOLATIONS, violationId)
      const violation = await runTransaction(db, async (tx) => {
        const snap = await tx.get(vRef)
        if (!snap.exists()) throw new Error('Violation record not found.')
        const data = mapViolationDoc(snap)
        if (['Approved', 'Rejected', 'Challan Issued'].includes(data.reviewStatus)) {
          throw new Error('Cannot reassign a finalized violation case.')
        }
        if (data.createdByOfficerId && data.createdByOfficerId === assignedOfficerUid) {
          throw new Error(
            'Conflict of interest rule: cannot assign a manual report back to its submitting officer.'
          )
        }
        tx.update(vRef, {
          assignedOfficerId: assignedOfficerUid,
          reviewStatus:
            data.reviewStatus === 'Pending Review' ? 'Assigned' : data.reviewStatus,
          updatedAt: serverTimestamp(),
        })
        return data
      })

      await writeActivityAndNotification(db, {
        actorId: adminUser.id,
        actorRole: 'admin',
        actorName: adminUser.fullName,
        action: isReassign ? 'Violation Reassigned' : 'Violation Assigned',
        targetId: violationId,
        targetType: 'Violation Queue',
        description: `${isReassign ? 'Reassigned' : 'Assigned'} ${violationId} (${violation.registrationNumber}) to ${officer.fullName}.`,
        notification: {
          userId: assignedOfficerUid,
          title: `Case Assigned: ${violation.registrationNumber}`,
          message: `Violation ${violationId} (${violation.violationType}) assigned to you for review.`,
          type: 'warning',
          priority: 'High',
          recipientRole: 'office',
          targetPath: '/dashboard/office/pending',
        },
      })

      invalidateCache()
      return {
        success: true,
        message: `Violation ${violationId} assigned to ${officer.fullName}.`,
      }
    } catch (error) {
      return { success: false, error: mapFirestoreError(error) }
    }
  },

  async getOfficerDashboardData(userId) {
    try {
      const db = requireDb()
      const scoped = await fetchScopedCollections(db, {
        roleKey: 'office',
        uid: userId,
      })
      const officerProfile =
        scoped.officers.find((o) => o.id === userId) || {
          id: userId,
          name: 'Traffic Officer',
          badgeNumber: `TRF-${String(userId).slice(0, 6).toUpperCase()}`,
          assignedZone: 'Assigned Division',
          status: 'Active',
        }
      const officersMap = new Map(scoped.officers.map((o) => [o.id, o]))
      const vehiclesMap = new Map(scoped.vehicles.map((v) => [v.id, v]))
      const typesMap = new Map(scoped.violationTypes.map((t) => [t.typeId, t]))
      const challansMap = new Map(scoped.challans.map((c) => [c.violationId, c]))
      const usersMap = new Map(scoped.users.map((u) => [u.id, u]))

      const enrichedViolations = scoped.violations.map((v) =>
        enrichViolationRecord(
          v,
          usersMap,
          officersMap,
          vehiclesMap,
          typesMap,
          challansMap
        )
      )

      const assignedViolations = enrichedViolations.filter(
        (v) => v.assignedOfficerId === userId
      )
      const mySubmittedViolations = enrichedViolations.filter(
        (v) => v.createdByOfficerId === userId
      )
      const pendingReviews = assignedViolations.filter((v) =>
        ['Pending Review', 'Assigned', 'Under Review'].includes(v.reviewStatus)
      )
      const approvedCases = assignedViolations.filter((v) =>
        ['Approved', 'Challan Issued'].includes(v.reviewStatus)
      )
      const rejectedCases = assignedViolations.filter(
        (v) => v.reviewStatus === 'Rejected'
      )
      const recentlyProcessed = assignedViolations
        .filter((v) =>
          ['Approved', 'Rejected', 'Challan Issued'].includes(v.reviewStatus)
        )
        .sort((a, b) =>
          String(b.reviewedAt || '').localeCompare(String(a.reviewedAt || ''))
        )

      const violationsMap = new Map(
        enrichedViolations.map((v) => [v.violationId, v])
      )
      const issuedChallans = scoped.challans.map((c) =>
        enrichChallanRecord(c, usersMap, officersMap, violationsMap, [])
      )

      return {
        officerProfile,
        metrics: {
          assignedCases: assignedViolations.length,
          pendingReviews: pendingReviews.length,
          approvedToday: approvedCases.length,
          rejectedCases: rejectedCases.length,
        },
        assignedViolations,
        mySubmittedViolations,
        pendingReviews,
        approvedCases,
        rejectedCases,
        recentlyProcessed,
        issuedChallans,
      }
    } catch (error) {
      throw new Error(mapFirestoreError(error, 'Failed to load Officer dashboard from Firestore.'))
    }
  },

  async markViolationUnderReview(
    violationId,
    { reviewNotes = '', citizenNotes = '' } = {},
    actingUser
  ) {
    try {
      if (actingUser?.roleKey !== 'office') {
        return { success: false, error: 'Unauthorized: Official access required.' }
      }
      const db = requireDb()
      const uid = actingUser.uid || actingUser.id
      const vRef = doc(db, COLS.VIOLATIONS, violationId)

      await runTransaction(db, async (tx) => {
        const snap = await tx.get(vRef)
        if (!snap.exists()) throw new Error('Violation record not found.')
        const data = mapViolationDoc(snap)
        if (data.assignedOfficerId !== uid) {
          throw new Error('Unauthorized: only the assigned officer can review this case.')
        }
        if (['Approved', 'Rejected', 'Challan Issued'].includes(data.reviewStatus)) {
          throw new Error('Cannot modify notes after case has been finalized.')
        }
        tx.update(vRef, {
          reviewStatus: 'Under Review',
          citizenNotes: String(citizenNotes || '').trim() || data.citizenNotes || '',
          reviewedBy: uid,
          updatedAt: serverTimestamp(),
        })
        if (String(reviewNotes || '').trim()) {
          const cleanNote = String(reviewNotes).trim()
          const entryId = generateId('NTE')
          tx.set(
            doc(db, COLS.VIOLATION_PRIVATE_NOTES, violationId),
            {
              violationId,
              officerId: uid,
              reviewNotes: cleanNote,
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          )
          tx.set(
            doc(db, COLS.VIOLATION_PRIVATE_NOTES, violationId, 'entries', entryId),
            {
              entryId,
              violationId,
              officerId: uid,
              officerName: actingUser.fullName || 'Traffic Officer',
              action: 'Marked Under Review',
              reviewNotes: cleanNote,
              createdAt: serverTimestamp(),
            }
          )
        }
      })

      invalidateCache()
      return {
        success: true,
        message: `Violation ${violationId} marked Under Review.`,
      }
    } catch (error) {
      return { success: false, error: mapFirestoreError(error) }
    }
  },

  async getViolationInvestigationHistory(violationId, actingUser) {
    try {
      if (!actingUser || !['admin', 'office'].includes(actingUser.roleKey)) {
        return {
          success: false,
          error:
            'Unauthorized: internal investigation notes are restricted to Administrators and Officials.',
          data: { latestNote: null, entries: [] },
        }
      }
      const db = requireDb()
      const [summarySnap, entriesSnap] = await Promise.all([
        getDoc(doc(db, COLS.VIOLATION_PRIVATE_NOTES, violationId)),
        getDocs(
          query(
            collection(db, COLS.VIOLATION_PRIVATE_NOTES, violationId, 'entries'),
            orderBy('createdAt', 'desc'),
            limit(50)
          )
        ),
      ])

      const latestNote = summarySnap.exists()
        ? {
            ...summarySnap.data(),
            updatedAt: timestampToLabel(summarySnap.data().updatedAt),
          }
        : null

      const entries = entriesSnap.docs.map((dSnap) => {
        const d = dSnap.data()
        return {
          ...d,
          id: d.entryId || dSnap.id,
          createdAt: timestampToLabel(d.createdAt) || '',
        }
      })

      return {
        success: true,
        data: { latestNote, entries },
      }
    } catch (error) {
      return {
        success: false,
        error: mapFirestoreError(error),
        data: { latestNote: null, entries: [] },
      }
    }
  },

  async approveViolation(violationId, notesPayload = {}, actingUser) {
    return this._finalizeReview({
      violationId,
      decision: 'Approved',
      ...notesPayload,
      actingUser,
    })
  },

  async rejectViolation(
    violationId,
    { rejectionReason = '', reviewNotes = '', citizenNotes = '' } = {},
    actingUser
  ) {
    const cleanReason = String(rejectionReason || reviewNotes || '').trim()
    if (cleanReason.length < 5) {
      return {
        success: false,
        error: 'A mandatory rejection reason (at least 5 characters) is required.',
      }
    }
    return this._finalizeReview({
      violationId,
      decision: 'Rejected',
      rejectionReason: cleanReason,
      reviewNotes: reviewNotes || cleanReason,
      citizenNotes: citizenNotes || cleanReason,
      actingUser,
    })
  },

  async _finalizeReview({
    violationId,
    decision,
    rejectionReason = '',
    reviewNotes = '',
    citizenNotes = '',
    actingUser,
  }) {
    try {
      if (actingUser?.roleKey !== 'office') {
        return {
          success: false,
          error: 'Only authorized Traffic Officials can review violation cases.',
        }
      }
      const db = requireDb()
      const uid = actingUser.uid || actingUser.id
      const vRef = doc(db, COLS.VIOLATIONS, violationId)
      // Deterministic challan ID guarantees at most ONE challan per violation inside transaction
      const deterministicChallanId = `CHL-${violationId}`
      const challanRef = doc(db, COLS.CHALLANS, deterministicChallanId)

      const result = await runTransaction(db, async (tx) => {
        const vSnap = await tx.get(vRef)
        if (!vSnap.exists()) throw new Error('Violation record not found.')
        const target = mapViolationDoc(vSnap)

        if (target.assignedOfficerId !== uid) {
          throw new Error('Unauthorized: only the assigned officer may finalize this case.')
        }
        if (target.createdByOfficerId && target.createdByOfficerId === uid) {
          throw new Error(
            'Conflict of interest rule: officers cannot approve or reject their own submitted reports.'
          )
        }
        if (['Approved', 'Rejected', 'Challan Issued'].includes(target.reviewStatus)) {
          throw new Error(`Violation has already been finalized (${target.reviewStatus}).`)
        }

        let createdChallan = null
        if (decision === 'Approved') {
          const existingChallanSnap = await tx.get(challanRef)
          if (!existingChallanSnap.exists()) {
            const snapshotAmount = Number(
              target.fineAmountSnapshot ?? target.fineAmount ?? 0
            )
            const challanNumber = `STMS-${getCurrentYear()}-${String(Date.now()).slice(-6)}`
            const issuedIsoDate = getTodayIsoDate()
            const computedDueAt = addDaysToIsoDate(issuedIsoDate, 15)
            createdChallan = {
              challanId: deterministicChallanId,
              challanNumber,
              violationId: target.violationId,
              vehicleId: target.vehicleId,
              ownerId: target.ownerId,
              registrationNumber: target.registrationNumber,
              normalizedRegistrationNumber: String(target.registrationNumber || '')
                .trim()
                .toUpperCase()
                .replace(/[^A-Z0-9]/g, ''),
              violationTypeId: target.violationTypeId,
              violationType: target.violationType || '',
              violationDescription: target.description || '',
              location: target.location || '',
              fineAmount: snapshotAmount,
              status: 'Pending Payment',
              issuedAt: serverTimestamp(),
              dueAt: computedDueAt,
              createdBy: uid,
              cancellationReason: '',
              cancelledAt: null,
              paidAt: null,
              paymentId: null,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }
            tx.set(challanRef, createdChallan)
          }
        }

        const publicNote =
          String(citizenNotes || '').trim() ||
          (decision === 'Approved'
            ? 'Violation verified after official evidence review.'
            : rejectionReason)

        tx.update(vRef, {
          reviewStatus: decision,
          citizenNotes: publicNote,
          rejectionReason: decision === 'Rejected' ? rejectionReason : '',
          reviewedBy: uid,
          reviewedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })

        // Store internal officer notes separately + append immutable investigation entry
        if (String(reviewNotes || '').trim()) {
          const cleanNote = String(reviewNotes).trim()
          const entryId = generateId('NTE')
          tx.set(
            doc(db, COLS.VIOLATION_PRIVATE_NOTES, violationId),
            {
              violationId,
              officerId: uid,
              reviewNotes: cleanNote,
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          )
          tx.set(
            doc(db, COLS.VIOLATION_PRIVATE_NOTES, violationId, 'entries', entryId),
            {
              entryId,
              violationId,
              officerId: uid,
              officerName: actingUser.fullName || 'Traffic Officer',
              action: `Final Decision: ${decision}`,
              reviewNotes: cleanNote,
              createdAt: serverTimestamp(),
            }
          )
        }

        return { target, createdChallan }
      })

      await writeActivityAndNotification(db, {
        actorId: uid,
        actorRole: 'office',
        actorName: actingUser.fullName,
        action: decision === 'Approved' ? 'Violation Approved' : 'Violation Rejected',
        targetId: violationId,
        targetType: 'Violation Review',
        description:
          decision === 'Approved'
            ? `Approved ${violationId}${
                result.createdChallan
                  ? ` and generated Pending Payment challan ${result.createdChallan.challanNumber}`
                  : ''
              }.`
            : `Rejected ${violationId}: ${rejectionReason}`,
        notification: {
          userId: result.target.ownerId,
          title:
            decision === 'Approved'
              ? `Violation Verified: ${result.target.registrationNumber}`
              : `Violation Dismissed: ${result.target.registrationNumber}`,
          message:
            decision === 'Approved'
              ? `Violation ${violationId} verified.${
                  result.createdChallan
                    ? ` E-Challan ${result.createdChallan.challanNumber} (₹${result.createdChallan.fineAmount}) issued.`
                    : ''
                }`
              : `Violation ${violationId} dismissed. Reason: ${rejectionReason}`,
          type: decision === 'Approved' ? 'warning' : 'info',
          priority: decision === 'Approved' ? 'High' : 'Medium',
          recipientRole: 'citizen',
          targetPath: '/dashboard/citizen/challans',
        },
      })

      invalidateCache()
      return {
        success: true,
        data: result,
        message:
          decision === 'Approved'
            ? `Violation ${violationId} approved.${
                result.createdChallan
                  ? ` Pending Payment E-Challan ${result.createdChallan.challanNumber} generated.`
                  : ''
              }`
            : `Violation ${violationId} rejected.`,
      }
    } catch (error) {
      return { success: false, error: mapFirestoreError(error) }
    }
  },

  async getAllChallans(filters = {}) {
    return this.searchChallans(filters)
  },

  async getChallans(filters = {}) {
    return this.searchChallans(filters)
  },

  async searchChallans({
    search = '',
    status = 'all',
    violationTypeId = 'all',
    paymentStatus = 'all',
    ownerId = 'all',
    dateFrom = '',
    dateTo = '',
  } = {}) {
    const db = requireDb()
    const isCitizenScoped = ownerId !== 'all'
    const scoped = await fetchScopedCollections(db, {
      roleKey: isCitizenScoped ? 'citizen' : 'admin',
      uid: isCitizenScoped ? ownerId : 'admin',
    })
    const usersMap = new Map(scoped.users.map((u) => [u.id, u]))
    const officersMap = new Map(scoped.officers.map((o) => [o.id, o]))
    const violationsMap = new Map(scoped.violations.map((v) => [v.violationId, v]))
    const q = search.trim().toLowerCase()
    const normQ = normalizeRegistrationNumber(search)

    return scoped.challans
      .map((c) =>
        enrichChallanRecord(c, usersMap, officersMap, violationsMap, scoped.payments)
      )
      .filter((c) => {
        const matchesStatus = status === 'all' || c.status === status
        const matchesType =
          violationTypeId === 'all' || c.violationTypeId === violationTypeId
        const matchesPay =
          paymentStatus === 'all' || c.paymentStatus === paymentStatus
        const recDate = String(c.issuedAt || '').slice(0, 10)
        const matchesFrom = !dateFrom || (recDate && recDate >= dateFrom)
        const matchesTo = !dateTo || (recDate && recDate <= dateTo)
        const matchesSearch =
          !q ||
          c.challanNumber.toLowerCase().includes(q) ||
          c.challanId.toLowerCase().includes(q) ||
          c.registrationNumber.toLowerCase().includes(q) ||
          (normQ &&
            normalizeRegistrationNumber(c.registrationNumber).includes(normQ)) ||
          c.ownerName.toLowerCase().includes(q) ||
          c.violationType.toLowerCase().includes(q)
        return (
          matchesStatus &&
          matchesType &&
          matchesPay &&
          matchesFrom &&
          matchesTo &&
          matchesSearch
        )
      })
  },

  async getChallanById(challanId, viewerUser = null) {
    try {
      const db = requireDb()
      const snap = await getDoc(doc(db, COLS.CHALLANS, challanId))
      if (!snap.exists()) {
        return { success: false, error: 'E-Challan record not found.' }
      }
      const challan = mapChallanDoc(snap)
      if (
        viewerUser?.roleKey === 'citizen' &&
        challan.ownerId !== (viewerUser.uid || viewerUser.id)
      ) {
        return {
          success: false,
          error: 'Unauthorized: you can only view E-Challans belonging to your UID.',
        }
      }
      return { success: true, data: challan }
    } catch (error) {
      return { success: false, error: mapFirestoreError(error) }
    }
  },

  async getChallansByOwner(ownerId, filters = {}) {
    if (!ownerId) return []
    return this.searchChallans({ ...filters, ownerId })
  },

  async getChallansByVehicle(vehicleId) {
    const db = requireDb()
    const snap = await getDocs(
      query(
        collection(db, COLS.CHALLANS),
        where('vehicleId', '==', vehicleId),
        limit(LIMITS.DEFAULT_LIST_LIMIT)
      )
    )
    return snap.docs.map(mapChallanDoc)
  },

  async getChallansByViolation(violationId) {
    const db = requireDb()
    const snap = await getDocs(
      query(
        collection(db, COLS.CHALLANS),
        where('violationId', '==', violationId),
        limit(5)
      )
    )
    return snap.docs.map(mapChallanDoc)
  },

  async getChallanStatistics({ ownerId = 'all' } = {}) {
    const db = requireDb()
    const scoped = await fetchScopedCollections(db, {
      roleKey: ownerId !== 'all' ? 'citizen' : 'admin',
      uid: ownerId !== 'all' ? ownerId : 'admin',
    })
    const pending = scoped.challans.filter((c) => c.status === 'Pending Payment')
    const paid = scoped.challans.filter((c) => c.status === 'Paid')
    const cancelled = scoped.challans.filter((c) => c.status === 'Cancelled')
    const challanIds = new Set(scoped.challans.map((c) => c.challanId))

    return {
      totalChallans: scoped.challans.length,
      pendingPaymentCount: pending.length,
      paidCount: paid.length,
      cancelledCount: cancelled.length,
      totalOutstandingAmount: pending.reduce(
        (sum, c) => sum + Number(c.fineAmount || 0),
        0
      ),
      totalCollectedAmount: scoped.payments
        .filter(
          (p) => p.paymentStatus === 'Successful' && challanIds.has(p.challanId)
        )
        .reduce((sum, p) => sum + Number(p.amount || 0), 0),
    }
  },

  async cancelChallan(challanId, reason, actingAdminUser) {
    try {
      if (actingAdminUser?.roleKey !== 'admin') {
        return {
          success: false,
          error: 'Unauthorized: only Administrators can cancel E-Challans.',
        }
      }
      const reasonErr = validateChallanCancellationReason(reason)
      if (reasonErr) return { success: false, error: reasonErr }

      const db = requireDb()
      const ref = doc(db, COLS.CHALLANS, challanId)
      const cleanReason = String(reason).trim()

      const target = await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref)
        if (!snap.exists()) throw new Error('E-Challan record not found.')
        const data = mapChallanDoc(snap)
        if (data.status === 'Paid') {
          throw new Error('Paid E-Challans cannot be cancelled.')
        }
        if (data.status === 'Cancelled') {
          throw new Error('E-Challan is already cancelled.')
        }
        tx.update(ref, {
          status: 'Cancelled',
          cancellationReason: cleanReason,
          cancelledAt: serverTimestamp(),
          cancelledBy: actingAdminUser.uid || actingAdminUser.id,
          updatedAt: serverTimestamp(),
        })
        return data
      })

      await writeActivityAndNotification(db, {
        actorId: actingAdminUser.id,
        actorRole: 'admin',
        actorName: actingAdminUser.fullName,
        action: 'Challan Cancelled',
        targetId: challanId,
        targetType: 'Challan Registry',
        description: `Cancelled unpaid E-Challan ${target.challanNumber}: ${cleanReason}`,
        notification: {
          userId: target.ownerId,
          title: `E-Challan Cancelled: ${target.challanNumber}`,
          message: `Notice ${target.challanNumber} cancelled by Admin. Reason: ${cleanReason}`,
          type: 'info',
        },
      })

      invalidateCache()
      return {
        success: true,
        message: `E-Challan ${target.challanNumber} cancelled.`,
      }
    } catch (error) {
      return { success: false, error: mapFirestoreError(error) }
    }
  },

  async getAllPayments({
    search = '',
    paymentStatus = 'all',
    paymentMethod = 'all',
    ownerId = 'all',
    dateFrom = '',
    dateTo = '',
  } = {}) {
    const db = requireDb()
    const scoped = await fetchScopedCollections(db, {
      roleKey: ownerId !== 'all' ? 'citizen' : 'admin',
      uid: ownerId !== 'all' ? ownerId : 'admin',
    })
    const usersMap = new Map(scoped.users.map((u) => [u.id, u]))
    const challansMap = new Map(scoped.challans.map((c) => [c.challanId, c]))
    const q = search.trim().toLowerCase()

    return scoped.payments
      .map((p) => {
        const ch = challansMap.get(p.challanId)
        const owner = usersMap.get(p.ownerId)
        return {
          ...p,
          challanNumber: p.challanNumber || ch?.challanNumber || p.challanId,
          registrationNumber:
            p.registrationNumber || ch?.registrationNumber || '',
          violationType: ch?.violationType || 'Traffic Violation',
          ownerName: owner?.fullName || 'Citizen Owner',
        }
      })
      .filter((p) => {
        const matchesStatus =
          paymentStatus === 'all' || p.paymentStatus === paymentStatus
        const matchesMethod =
          paymentMethod === 'all' || p.paymentMethod === paymentMethod
        const recDate = String(p.completedAt || p.initiatedAt || '').slice(0, 10)
        const matchesFrom = !dateFrom || (recDate && recDate >= dateFrom)
        const matchesTo = !dateTo || (recDate && recDate <= dateTo)
        const matchesSearch =
          !q ||
          String(p.transactionId || '').toLowerCase().includes(q) ||
          String(p.challanNumber || '').toLowerCase().includes(q) ||
          String(p.registrationNumber || '').toLowerCase().includes(q) ||
          String(p.ownerName || '').toLowerCase().includes(q)
        return (
          matchesStatus &&
          matchesMethod &&
          matchesFrom &&
          matchesTo &&
          matchesSearch
        )
      })
  },

  async getPayments(filters = {}) {
    return this.getAllPayments(filters)
  },

  async getPaymentById(paymentIdOrTxn, viewerUser = null) {
    if (!paymentIdOrTxn) return null
    try {
      const db = requireDb()
      let snap = null
      if (String(paymentIdOrTxn).startsWith('PAY-')) {
        snap = await getDoc(doc(db, COLS.PAYMENTS, paymentIdOrTxn))
      }
      if (!snap || !snap.exists()) {
        const constraints = [where('transactionId', '==', paymentIdOrTxn), limit(1)]
        if (viewerUser?.roleKey === 'citizen') {
          constraints.unshift(where('ownerId', '==', viewerUser.uid || viewerUser.id))
        }
        const qSnap = await getDocs(query(collection(db, COLS.PAYMENTS), ...constraints))
        if (qSnap.empty) return null
        snap = qSnap.docs[0]
      }
      const mapped = mapPaymentDoc(snap)
      if (
        viewerUser?.roleKey === 'citizen' &&
        mapped.ownerId !== (viewerUser.uid || viewerUser.id)
      ) {
        return null
      }
      return mapped
    } catch {
      return null
    }
  },

  async getPaymentsByOwner(ownerId, filters = {}) {
    if (!ownerId) return []
    return this.getAllPayments({ ...filters, ownerId })
  },

  async getPaymentsByChallan(challanId) {
    if (!challanId) return []
    const db = requireDb()
    const snap = await getDocs(
      query(
        collection(db, COLS.PAYMENTS),
        where('challanId', '==', challanId),
        limit(LIMITS.DEFAULT_LIST_LIMIT)
      )
    )
    return snap.docs.map(mapPaymentDoc)
  },

  async getVehiclesPage({ pageSize = 25, cursor = null, status = 'all', ownerId = 'all' } = {}) {
    const db = requireDb()
    const filters = []
    if (ownerId !== 'all') filters.push(where('ownerId', '==', ownerId))
    if (status !== 'all') filters.push(where('status', '==', status))
    return fetchPaginatedCollection(db, {
      collectionName: COLS.VEHICLES,
      filters,
      orderField: 'createdAt',
      pageSize,
      cursor,
      mapper: mapVehicleDoc,
    })
  },

  async getViolationsPage({
    pageSize = 25,
    cursor = null,
    reviewStatus = 'all',
    ownerId = 'all',
    assignedOfficerId = 'all',
  } = {}) {
    const db = requireDb()
    const filters = []
    if (ownerId !== 'all') filters.push(where('ownerId', '==', ownerId))
    if (assignedOfficerId !== 'all') {
      filters.push(where('assignedOfficerId', '==', assignedOfficerId))
    }
    if (reviewStatus !== 'all') {
      filters.push(where('reviewStatus', '==', reviewStatus))
    }
    return fetchPaginatedCollection(db, {
      collectionName: COLS.VIOLATIONS,
      filters,
      orderField: 'createdAt',
      pageSize,
      cursor,
      mapper: mapViolationDoc,
    })
  },

  async getChallansPage({
    pageSize = 25,
    cursor = null,
    status = 'all',
    ownerId = 'all',
    createdBy = 'all',
  } = {}) {
    const db = requireDb()
    const filters = []
    if (ownerId !== 'all') filters.push(where('ownerId', '==', ownerId))
    if (createdBy !== 'all') filters.push(where('createdBy', '==', createdBy))
    if (status !== 'all') filters.push(where('status', '==', status))
    return fetchPaginatedCollection(db, {
      collectionName: COLS.CHALLANS,
      filters,
      orderField: 'createdAt',
      pageSize,
      cursor,
      mapper: mapChallanDoc,
    })
  },

  async getPaymentsPage({
    pageSize = 25,
    cursor = null,
    paymentStatus = 'all',
    ownerId = 'all',
  } = {}) {
    const db = requireDb()
    const filters = []
    if (ownerId !== 'all') filters.push(where('ownerId', '==', ownerId))
    if (paymentStatus !== 'all') filters.push(where('paymentStatus', '==', paymentStatus))
    return fetchPaginatedCollection(db, {
      collectionName: COLS.PAYMENTS,
      filters,
      orderField: 'initiatedAt',
      pageSize,
      cursor,
      mapper: mapPaymentDoc,
    })
  },

  async getPaymentStatistics({ ownerId = 'all' } = {}) {
    const db = requireDb()
    const scoped = await fetchScopedCollections(db, {
      roleKey: ownerId !== 'all' ? 'citizen' : 'admin',
      uid: ownerId !== 'all' ? ownerId : 'admin',
    })
    const successful = scoped.payments.filter(
      (p) => p.paymentStatus === 'Successful'
    )
    const failed = scoped.payments.filter((p) => p.paymentStatus === 'Failed')
    const initiated = scoped.payments.filter(
      (p) => p.paymentStatus === 'Initiated'
    )
    return {
      totalTransactions: scoped.payments.length,
      successfulCount: successful.length,
      failedCount: failed.length,
      initiatedCount: initiated.length,
      totalCollectedAmount: successful.reduce(
        (sum, p) => sum + Number(p.amount || 0),
        0
      ),
    }
  },

  async initiateDemoPayment({ challanId, paymentMethod, amount }, actingUser) {
    try {
      if (!actingUser || actingUser.roleKey !== 'citizen') {
        return {
          success: false,
          error: 'Unauthorized: only the Citizen challan owner can initiate a demo payment.',
        }
      }
      const validation = validateDemoPaymentRequest({
        challanId,
        paymentMethod,
        amount,
        allowedMethods: PAYMENT_METHODS,
      })
      if (!validation.isValid) {
        return {
          success: false,
          error: Object.values(validation.errors)[0],
          fieldErrors: validation.errors,
        }
      }

      const db = requireDb()
      const uid = actingUser.uid || actingUser.id
      const challanRef = doc(db, COLS.CHALLANS, challanId)

      // Check existing payments for this challan (owned by citizen) before transaction
      const existingPaysSnap = await getDocs(
        query(
          collection(db, COLS.PAYMENTS),
          where('ownerId', '==', uid),
          where('challanId', '==', challanId),
          limit(10)
        )
      )
      const existingPays = existingPaysSnap.docs.map(mapPaymentDoc)
      if (existingPays.some((p) => p.paymentStatus === 'Successful')) {
        return {
          success: false,
          error: 'A successful demo payment already exists for this challan.',
        }
      }
      if (existingPays.some((p) => p.paymentStatus === 'Initiated')) {
        return {
          success: false,
          error: 'An active demo payment session is already initiated for this challan.',
        }
      }

      const paymentId = generateId('PAY')
      const transactionId = generateId('TXN-DEMO')
      const payRef = doc(db, COLS.PAYMENTS, paymentId)

      const createdRecord = await runTransaction(db, async (tx) => {
        const chSnap = await tx.get(challanRef)
        if (!chSnap.exists()) throw new Error('Linked E-Challan not found.')
        const ch = mapChallanDoc(chSnap)
        if (ch.ownerId !== uid) {
          throw new Error('Unauthorized: challan belongs to a different UID.')
        }
        if (ch.status === 'Cancelled') {
          throw new Error('Cancelled E-Challans cannot be paid.')
        }
        if (ch.status === 'Paid') {
          throw new Error('This E-Challan is already Paid.')
        }
        if (Number(amount) !== Number(ch.fineAmount)) {
          throw new Error(
            `Payment amount must strictly match the challan fine (₹${ch.fineAmount}).`
          )
        }

        const record = {
          paymentId,
          transactionId,
          challanId: ch.challanId,
          challanNumber: ch.challanNumber,
          ownerId: uid,
          registrationNumber: ch.registrationNumber,
          amount: Number(ch.fineAmount),
          paymentMethod,
          paymentStatus: 'Initiated',
          initiatedAt: serverTimestamp(),
          completedAt: null,
          failureReason: null,
          receiptNumber: null,
          demoOnly: true,
        }
        tx.set(payRef, record)
        return record
      })

      invalidateCache()
      return {
        success: true,
        isSimulation: true,
        data: { ...createdRecord, id: paymentId, initiatedAt: 'Just now' },
        message: `Demo payment session ${transactionId} initiated.`,
      }
    } catch (error) {
      return { success: false, error: mapFirestoreError(error) }
    }
  },

  async completeDemoPayment(paymentId, actingUser) {
    try {
      if (!actingUser || actingUser.roleKey !== 'citizen') {
        return {
          success: false,
          error: 'Unauthorized: only the Citizen owner can complete this demo payment.',
        }
      }
      const db = requireDb()
      const uid = actingUser.uid || actingUser.id
      const payRef = doc(db, COLS.PAYMENTS, paymentId)
      const receiptNumber = generateId('RCPT-DEMO')

      const result = await runTransaction(db, async (tx) => {
        const pSnap = await tx.get(payRef)
        if (!pSnap.exists()) throw new Error('Payment session not found.')
        const payment = mapPaymentDoc(pSnap)
        if (payment.ownerId !== uid) {
          throw new Error('Unauthorized payment session ownership.')
        }
        if (payment.paymentStatus !== 'Initiated') {
          throw new Error(`Payment is already '${payment.paymentStatus}'.`)
        }

        const chRef = doc(db, COLS.CHALLANS, payment.challanId)
        const chSnap = await tx.get(chRef)
        if (!chSnap.exists()) throw new Error('Linked E-Challan not found.')
        const challan = mapChallanDoc(chSnap)

        if (challan.ownerId !== uid) {
          throw new Error('Unauthorized challan ownership mismatch.')
        }
        if (challan.status !== 'Pending Payment') {
          throw new Error(`Challan status (${challan.status}) is not eligible for payment.`)
        }
        if (Number(payment.amount) !== Number(challan.fineAmount)) {
          throw new Error('Payment amount mismatch.')
        }

        tx.update(payRef, {
          paymentStatus: 'Successful',
          completedAt: serverTimestamp(),
          failureReason: null,
          receiptNumber,
        })
        tx.update(chRef, {
          status: 'Paid',
          paidAt: serverTimestamp(),
          paymentId,
          updatedAt: serverTimestamp(),
        })

        return {
          payment: {
            ...payment,
            paymentStatus: 'Successful',
            receiptNumber,
          },
          challan: { ...challan, status: 'Paid', paymentId },
        }
      })

      await writeActivityAndNotification(db, {
        actorId: uid,
        actorRole: 'citizen',
        actorName: actingUser.fullName,
        action: 'Demo Payment Completed',
        targetId: paymentId,
        targetType: 'Demo Payment',
        description: `Completed demo payment ${result.payment.transactionId} for ${result.challan.challanNumber} (₹${result.payment.amount}).`,
        notification: {
          userId: uid,
          title: `Demo Payment Successful: ${result.challan.challanNumber}`,
          message: `Demo payment of ₹${result.payment.amount} succeeded (Receipt ${receiptNumber}). Demo only — no real money transferred.`,
          type: 'success',
        },
      })

      invalidateCache()
      return {
        success: true,
        isSimulation: true,
        data: result,
        message: `Demo payment ${result.payment.transactionId} succeeded. Receipt ${receiptNumber} generated.`,
      }
    } catch (error) {
      return { success: false, error: mapFirestoreError(error) }
    }
  },

  async failDemoPayment(paymentId, failureReason = '', actingUser) {
    try {
      if (!actingUser || actingUser.roleKey !== 'citizen') {
        return {
          success: false,
          error: 'Unauthorized: Citizen owner required.',
        }
      }
      const db = requireDb()
      const uid = actingUser.uid || actingUser.id
      const payRef = doc(db, COLS.PAYMENTS, paymentId)
      const cleanReason =
        String(failureReason || '').trim() ||
        'Simulated demo payment authorization declined.'

      const payment = await runTransaction(db, async (tx) => {
        const pSnap = await tx.get(payRef)
        if (!pSnap.exists()) throw new Error('Payment session not found.')
        const data = mapPaymentDoc(pSnap)
        if (data.ownerId !== uid) throw new Error('Unauthorized.')
        if (data.paymentStatus !== 'Initiated') {
          throw new Error(`Cannot mark '${data.paymentStatus}' payment as Failed.`)
        }
        tx.update(payRef, {
          paymentStatus: 'Failed',
          completedAt: serverTimestamp(),
          failureReason: cleanReason,
          receiptNumber: null,
        })
        return { ...data, paymentStatus: 'Failed', failureReason: cleanReason }
      })

      await writeActivityAndNotification(db, {
        actorId: uid,
        actorRole: 'citizen',
        actorName: actingUser.fullName,
        action: 'Demo Payment Failed',
        targetId: paymentId,
        targetType: 'Demo Payment',
        description: `Simulated demo payment ${payment.transactionId} failed (${cleanReason}).`,
        notification: {
          userId: uid,
          title: `Demo Payment Failed: ${payment.challanNumber || payment.challanId}`,
          message: `Simulated payment ${payment.transactionId} failed. E-Challan remains Pending Payment.`,
          type: 'warning',
        },
      })

      invalidateCache()
      return {
        success: true,
        isSimulation: true,
        data: payment,
        message: `Demo payment ${payment.transactionId} recorded as Failed.`,
      }
    } catch (error) {
      return { success: false, error: mapFirestoreError(error) }
    }
  },

  async generateDemoReceipt(paymentIdOrChallanId, viewerUser = null) {
    try {
      const db = requireDb()
      let paymentSnap = null
      if (String(paymentIdOrChallanId || '').startsWith('PAY-')) {
        paymentSnap = await getDoc(doc(db, COLS.PAYMENTS, paymentIdOrChallanId))
      }
      if (!paymentSnap || !paymentSnap.exists()) {
        const constraints = [
          where('challanId', '==', paymentIdOrChallanId),
          where('paymentStatus', '==', 'Successful'),
          limit(1),
        ]
        if (viewerUser?.roleKey === 'citizen') {
          constraints.unshift(
            where('ownerId', '==', viewerUser.uid || viewerUser.id)
          )
        }
        const qSnap = await getDocs(query(collection(db, COLS.PAYMENTS), ...constraints))
        if (qSnap.empty) {
          return { success: false, error: 'Successful payment record not found.' }
        }
        paymentSnap = qSnap.docs[0]
      }

      const payment = mapPaymentDoc(paymentSnap)
      if (
        viewerUser?.roleKey === 'citizen' &&
        payment.ownerId !== (viewerUser.uid || viewerUser.id)
      ) {
        return { success: false, error: 'Unauthorized to view this receipt.' }
      }
      if (payment.paymentStatus !== 'Successful' || !payment.receiptNumber) {
        return {
          success: false,
          error: 'Only Successful demo payments generate a receipt.',
        }
      }

      const chSnap = await getDoc(doc(db, COLS.CHALLANS, payment.challanId))
      const challan = chSnap.exists() ? mapChallanDoc(chSnap) : null
      const ownerSnap = await findUserSnapByUid(db, 'citizen', payment.ownerId)
      const ownerName = ownerSnap?.exists() ? ownerSnap.data().name : 'Citizen Owner'

      return {
        success: true,
        isSimulation: true,
        data: {
          projectBrand: 'Smart Traffic Violation & Road Safety Management System',
          receiptNumber: payment.receiptNumber,
          transactionId: payment.transactionId,
          paymentId: payment.paymentId,
          challanId: payment.challanId,
          challanNumber: challan?.challanNumber || payment.challanNumber || payment.challanId,
          violationId: challan?.violationId || null,
          registrationNumber: challan?.registrationNumber || payment.registrationNumber,
          ownerName,
          violationType: challan?.violationType || 'Traffic Violation',
          location: challan?.location || '',
          amountPaid: Number(payment.amount || 0),
          paymentMethod: payment.paymentMethod,
          paymentDate: payment.completedAt || payment.initiatedAt,
          transactionStatus: payment.paymentStatus,
          disclaimer:
            'DEMO RECEIPT — NOT VALID AS OFFICIAL GOVERNMENT PAYMENT PROOF',
        },
      }
    } catch (error) {
      return { success: false, error: mapFirestoreError(error) }
    }
  },

  async getCitizenDashboardData(userId) {
    try {
      const db = requireDb()
      const scoped = await fetchScopedCollections(db, {
        roleKey: 'citizen',
        uid: userId,
      })
      const vehiclesMap = new Map(scoped.vehicles.map((v) => [v.id, v]))
      const typesMap = new Map(scoped.violationTypes.map((t) => [t.typeId, t]))
      const challansMap = new Map(scoped.challans.map((c) => [c.violationId, c]))
      const usersMap = new Map()
      const officersMap = new Map()

      const challans = scoped.challans.map((c) =>
        enrichChallanRecord(
          c,
          usersMap,
          officersMap,
          new Map(scoped.violations.map((v) => [v.violationId, v])),
          scoped.payments
        )
      )
      const violations = scoped.violations.map((v) =>
        enrichViolationRecord(
          v,
          usersMap,
          officersMap,
          vehiclesMap,
          typesMap,
          challansMap
        )
      )
      const pending = challans.filter((c) => c.status === 'Pending Payment')
      const paid = challans.filter((c) => c.status === 'Paid')
      const cancelled = challans.filter((c) => c.status === 'Cancelled')
      const successfulPayments = scoped.payments.filter(
        (p) => p.paymentStatus === 'Successful'
      )

      const notifications = await this.getNotifications('citizen', userId)

      return {
        metrics: {
          registeredVehicles: scoped.vehicles.length,
          totalChallans: challans.length,
          pendingChallans: pending.length,
          paidChallans: paid.length,
          cancelledChallans: cancelled.length,
          outstandingFineAmount: pending.reduce(
            (s, c) => s + Number(c.fineAmount || 0),
            0
          ),
          totalPaidAmount: successfulPayments.reduce(
            (s, p) => s + Number(p.amount || 0),
            0
          ),
        },
        vehicles: scoped.vehicles,
        violations,
        violationMetrics: {
          totalViolations: violations.length,
          pendingReview: violations.filter((v) =>
            ['Pending Review', 'Assigned', 'Under Review'].includes(v.reviewStatus)
          ).length,
          approvedViolations: violations.filter((v) =>
            ['Approved', 'Challan Issued'].includes(v.reviewStatus)
          ).length,
          rejectedViolations: violations.filter(
            (v) => v.reviewStatus === 'Rejected'
          ).length,
          linkedChallans: violations.filter((v) => Boolean(v.linkedChallan)).length,
        },
        challans,
        paymentHistory: scoped.payments,
        notifications,
      }
    } catch (error) {
      throw new Error(mapFirestoreError(error, 'Failed to load Citizen portal from Firestore.'))
    }
  },

  async getNotifications(roleKey, userId) {
    try {
      const db = requireDb()
      if (!userId) return []
      const snap = await getDocs(
        query(
          collection(db, COLS.NOTIFICATIONS),
          where('userId', '==', userId),
          limit(Math.max(60, LIMITS.NOTIFICATIONS_LIMIT))
        )
      )
      return snap.docs
        .map(mapNotificationDoc)
        .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0))
    } catch {
      return []
    }
  },

  async markNotificationRead(notificationId) {
    try {
      const db = requireDb()
      await updateDoc(doc(db, COLS.NOTIFICATIONS, notificationId), {
        read: true,
      })
      return { success: true }
    } catch (error) {
      return { success: false, error: mapFirestoreError(error) }
    }
  },

  async markAllNotificationsRead(roleKey, userId) {
    try {
      const db = requireDb()
      const snap = await getDocs(
        query(
          collection(db, COLS.NOTIFICATIONS),
          where('userId', '==', userId),
          where('read', '==', false),
          limit(LIMITS.NOTIFICATIONS_LIMIT)
        )
      )
      if (snap.empty) return { success: true }
      const batch = writeBatch(db)
      snap.docs.forEach((d) => batch.update(d.ref, { read: true }))
      await batch.commit()
      return { success: true }
    } catch (error) {
      return { success: false, error: mapFirestoreError(error) }
    }
  },
}
