import {
  HISTORICAL_VIOLATION_TRENDS,
  MOCK_ACTIVITIES,
} from '../../../mockData/mockActivities'
import { MOCK_CHALLANS } from '../../../mockData/mockChallans'
import { MOCK_NOTIFICATIONS } from '../../../mockData/mockNotifications'
import { MOCK_OFFICERS } from '../../../mockData/mockOfficers'
import { DEMO_PAYMENT_METHODS, MOCK_PAYMENTS } from '../../../mockData/mockPayments'
import { MOCK_VEHICLES } from '../../../mockData/mockVehicles'
import { MOCK_VIOLATIONS } from '../../../mockData/mockViolations'
import { MOCK_VIOLATION_TYPES } from '../../../mockData/mockViolationTypes'
import {
  formatRegistrationNumber,
  normalizeRegistrationNumber,
  validateChallanCancellationReason,
  validateDemoPaymentRequest,
  validateManualViolationForm,
  validateVehicleForm,
  validateViolationTypeForm,
} from '../../../utils/validation'
import { getAllDemoUsers } from '../../authService'
import { evidenceStorageService } from '../../evidenceStorageService'
import { SERVICE_CONFIG } from '../../serviceConfig'

/**
 * Dashboard Data Service (Phase 2 & 3 Mock State Layer).
 *
 * All statistics, tables, officer review mutations, vehicle management CRUD,
 * and notifications derive from structured mock datasets persisted in localStorage
 * so changes survive browser refreshes and remain ready for future Firestore swap.
 */

function delay(ms = 180) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function getInitialDbState() {
  return {
    officers: structuredClone(MOCK_OFFICERS),
    vehicles: structuredClone(MOCK_VEHICLES),
    violationTypes: structuredClone(MOCK_VIOLATION_TYPES),
    violations: structuredClone(MOCK_VIOLATIONS),
    challans: structuredClone(MOCK_CHALLANS),
    payments: structuredClone(MOCK_PAYMENTS),
    notifications: structuredClone(MOCK_NOTIFICATIONS),
    activities: structuredClone(MOCK_ACTIVITIES),
  }
}

function loadDbState() {
  try {
    const raw = localStorage.getItem(SERVICE_CONFIG.STORAGE_KEYS.DASHBOARD_STATE)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (!parsed.violationTypes) {
        parsed.violationTypes = structuredClone(MOCK_VIOLATION_TYPES)
      }
      return parsed
    }
  } catch {
    // Fallback to initial clone
  }
  const initial = getInitialDbState()
  saveDbState(initial)
  return initial
}

function saveDbState(state) {
  try {
    localStorage.setItem(
      SERVICE_CONFIG.STORAGE_KEYS.DASHBOARD_STATE,
      JSON.stringify(state)
    )
  } catch {
    // Ignore storage limits in restricted browsers
  }
}

export function getMockDbSnapshot() {
  return loadDbState()
}

function formatCurrentTimeLabel() {
  const now = new Date()
  const hh = String(now.getHours()).padStart(2, '0')
  const mm = String(now.getMinutes()).padStart(2, '0')
  return `${SERVICE_CONFIG.TODAY_DATE_PREFIX} ${hh}:${mm}`
}

function enrichViolation(violation, usersMap, officersMap, db) {
  const owner = usersMap.get(violation.ownerId)
  const assignedOfficer = violation.assignedOfficerId
    ? officersMap.get(violation.assignedOfficerId)
    : null
  const createdByOfficer = violation.createdByOfficerId
    ? officersMap.get(violation.createdByOfficerId)
    : null
  const vehicle = db?.vehicles?.find(
    (veh) => veh.id === violation.vehicleId || veh.vehicleId === violation.vehicleId
  )
  const violationTypeObj = db?.violationTypes?.find(
    (vt) => vt.typeId === violation.violationTypeId
  )
  const linkedChallan = db?.challans?.find(
    (ch) => ch.violationId === (violation.violationId || violation.id)
  )

  return {
    ...violation,
    violationId: violation.violationId || violation.id,
    fineAmountSnapshot:
      violation.fineAmountSnapshot ?? violation.fineAmount ?? 1000,
    ownerName: owner?.fullName || 'Unknown Owner',
    ownerEmail: owner?.email || '',
    ownerPhone: owner?.phone || '',
    officerName: assignedOfficer?.name || 'Unassigned',
    assignedOfficerName: assignedOfficer?.name || 'Unassigned',
    assignedOfficerBadge: assignedOfficer?.badgeNumber || '',
    createdByOfficerName: createdByOfficer?.name || violation.reportedBy || 'System',
    vehicleDetails: vehicle
      ? {
          vehicleId: vehicle.vehicleId || vehicle.id,
          vehicleType: vehicle.vehicleType,
          manufacturer: vehicle.manufacturer,
          model: vehicle.model,
          color: vehicle.color,
          fuelType: vehicle.fuelType,
          status: vehicle.status,
        }
      : null,
    violationTypeDetails: violationTypeObj || null,
    linkedChallan: linkedChallan || null,
    evidenceImage: evidenceStorageService.resolveEvidencePreview(violation),
  }
}

function sanitizeViolationForCitizen(violation) {
  const publicHistory = (violation.reviewHistory || []).filter(
    (entry) => !entry.isInternal
  )
  return {
    ...violation,
    reviewNotes: undefined,
    ownerEmail: undefined,
    ownerPhone: undefined,
    reviewHistory: publicHistory,
  }
}

function nextViolationId(violations) {
  const maxNum = violations.reduce((max, item) => {
    const match = String(item.violationId || item.id || '').match(
      /VIO-2026-(\d+)/
    )
    const num = match ? Number(match[1]) : 112
    return Math.max(max, num)
  }, 112)
  return `VIO-2026-${String(maxNum + 1).padStart(4, '0')}`
}

function nextViolationTypeId(types) {
  const maxNum = types.reduce((max, item) => {
    const match = String(item.typeId || '').match(/VTP-(\d+)/)
    const num = match ? Number(match[1]) : 8
    return Math.max(max, num)
  }, 8)
  return `VTP-${String(maxNum + 1).padStart(3, '0')}`
}

function nextChallanId(challans) {
  const maxNum = challans.reduce((max, item) => {
    const match = String(item.challanId || item.id || '').match(
      /(?:CHL|ECH)-2026-(\d+)/
    )
    const num = match ? Number(match[1]) : 4000
    return Math.max(max, num)
  }, 4000)
  return `CHL-2026-${maxNum + 1}`
}

function nextChallanNumber(challans) {
  const maxNum = challans.reduce((max, item) => {
    const match = String(item.challanNumber || '').match(/STMS-2026-(\d+)/)
    const num = match ? Number(match[1]) : 0
    return Math.max(max, num)
  }, 0)
  return `STMS-2026-${String(maxNum + 1).padStart(6, '0')}`
}

function nextPaymentId(payments) {
  const maxNum = payments.reduce((max, item) => {
    const match = String(item.paymentId || item.id || '').match(/(\d+)$/)
    const num = match ? Number(match[1]) : 9000
    return Math.max(max, num)
  }, 9000)
  return `PAY-2026-${maxNum + 1}`
}

function nextTransactionId(payments) {
  const maxNum = payments.reduce((max, item) => {
    const match = String(item.transactionId || '').match(
      /TXN-DEMO-2026-(\d+)/
    )
    const num = match ? Number(match[1]) : 0
    return Math.max(max, num)
  }, 0)
  return `TXN-DEMO-2026-${String(maxNum + 1).padStart(6, '0')}`
}

function nextReceiptNumber(payments) {
  const maxNum = payments.reduce((max, item) => {
    const match = String(item.receiptNumber || '').match(
      /RCPT-DEMO-2026-(\d+)/
    )
    const num = match ? Number(match[1]) : 0
    return Math.max(max, num)
  }, 0)
  return `RCPT-DEMO-2026-${String(maxNum + 1).padStart(6, '0')}`
}

function resolveChallanPaymentSummary(challan, payments = []) {
  const challanKey = challan.challanId || challan.id
  const linkedPayments = payments
    .filter((p) => p.challanId === challanKey)
    .sort((a, b) =>
      String(b.initiatedAt || '').localeCompare(String(a.initiatedAt || ''))
    )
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
    linkedPayments,
    successfulPayment,
    activeInitiatedPayment,
    latestPayment,
    paymentStatus,
  }
}

function enrichChallan(challan, usersMap, officersMap, db) {
  const owner = usersMap.get(challan.ownerId)
  const officerId = challan.createdBy || challan.issuedByOfficerId
  const officer = officersMap.get(officerId)
  const canceller = challan.cancelledBy ? usersMap.get(challan.cancelledBy) : null
  const linkedViolation = db?.violations?.find(
    (v) => (v.violationId || v.id) === challan.violationId
  )
  const paymentSummary = resolveChallanPaymentSummary(challan, db?.payments || [])
  const fineAmount = Number(challan.fineAmount ?? challan.amount ?? 0)

  return {
    ...challan,
    id: challan.challanId || challan.id,
    challanId: challan.challanId || challan.id,
    challanNumber: challan.challanNumber || challan.id,
    fineAmount,
    amount: fineAmount,
    dueAt: challan.dueAt || challan.dueDate || null,
    dueDate: challan.dueAt || challan.dueDate || null,
    createdBy: officerId,
    issuedByOfficerId: officerId,
    ownerName: owner?.fullName || 'Unknown Owner',
    ownerEmail: owner?.email || '',
    ownerPhone: owner?.phone || '',
    officerName: officer?.name || 'Issuing Officer',
    officerBadge: officer?.badgeNumber || '',
    cancelledByName: canceller?.fullName || (challan.cancelledBy ? 'Administrator' : null),
    violationDescription:
      challan.violationDescription || linkedViolation?.description || '',
    location: challan.location || linkedViolation?.location || '',
    violationDateTime: linkedViolation?.dateTime || challan.issuedAt,
    violationZone: linkedViolation?.zone || '',
    violationCameraCode: linkedViolation?.cameraCode || '',
    linkedViolationReviewStatus: linkedViolation?.reviewStatus || 'Approved',
    evidenceImage: linkedViolation
      ? evidenceStorageService.resolveEvidencePreview(linkedViolation)
      : null,
    confidenceScore: linkedViolation?.confidenceScore ?? null,
    reviewNotes: linkedViolation?.citizenNotes || '',
    paymentStatus: paymentSummary.paymentStatus,
    latestPayment: paymentSummary.latestPayment,
    successfulPayment: paymentSummary.successfulPayment,
    activeInitiatedPayment: paymentSummary.activeInitiatedPayment,
    paymentHistoryCount: paymentSummary.linkedPayments.length,
    receiptNumber: paymentSummary.successfulPayment?.receiptNumber || null,
    transactionId: paymentSummary.successfulPayment?.transactionId || null,
    paymentMethod: paymentSummary.successfulPayment?.paymentMethod || null,
  }
}

function enrichPayment(payment, usersMap, db) {
  const owner = usersMap.get(payment.ownerId)
  const linkedChallan = db?.challans?.find(
    (c) => (c.challanId || c.id) === payment.challanId
  )
  return {
    ...payment,
    id: payment.paymentId || payment.id,
    paymentId: payment.paymentId || payment.id,
    challanNumber: payment.challanNumber || linkedChallan?.challanNumber || payment.challanId,
    registrationNumber:
      payment.registrationNumber || linkedChallan?.registrationNumber || '',
    violationId: linkedChallan?.violationId || null,
    violationType: linkedChallan?.violationType || 'Traffic Violation',
    location: linkedChallan?.location || '',
    challanStatus: linkedChallan?.status || 'Unknown',
    ownerName: owner?.fullName || 'Citizen Owner',
    ownerEmail: owner?.email || '',
  }
}

function computeChallanStats(challans = [], payments = []) {
  const challanIds = new Set(challans.map((c) => c.challanId || c.id))
  const pending = challans.filter((c) => c.status === 'Pending Payment')
  const paid = challans.filter((c) => c.status === 'Paid')
  const cancelled = challans.filter((c) => c.status === 'Cancelled')
  const totalOutstandingAmount = pending.reduce(
    (sum, c) => sum + Number(c.fineAmount ?? c.amount ?? 0),
    0
  )
  const totalCollectedAmount = payments
    .filter(
      (p) => p.paymentStatus === 'Successful' && challanIds.has(p.challanId)
    )
    .reduce((sum, p) => sum + Number(p.amount || 0), 0)

  return {
    totalChallans: challans.length,
    pendingPaymentCount: pending.length,
    paidCount: paid.length,
    cancelledCount: cancelled.length,
    totalOutstandingAmount,
    totalCollectedAmount,
  }
}

function _createChallanForViolation(db, violation, actingOfficer, timestamp) {
  const targetViolationId = violation.violationId || violation.id
  const existing = db.challans.find((c) => c.violationId === targetViolationId)
  if (existing) {
    return { challan: existing, created: false }
  }

  if (violation.reviewStatus !== 'Approved') {
    return { challan: null, created: false }
  }

  const snapshotAmount = Number(
    violation.fineAmountSnapshot ?? violation.fineAmount ?? 0
  )
  const challanId = nextChallanId(db.challans)
  const challanNumber = nextChallanNumber(db.challans)
  const officerId = actingOfficer?.id || violation.reviewedBy || violation.assignedOfficerId

  const newChallan = {
    id: challanId,
    challanId,
    challanNumber,
    violationId: targetViolationId,
    vehicleId: violation.vehicleId,
    ownerId: violation.ownerId,
    registrationNumber: violation.registrationNumber,
    violationTypeId: violation.violationTypeId,
    violationType: violation.violationType,
    violationDescription: violation.description || '',
    location: violation.location || '',
    fineAmount: snapshotAmount,
    amount: snapshotAmount,
    status: 'Pending Payment',
    issuedAt: timestamp,
    dueAt: '2026-12-28',
    dueDate: '2026-12-28',
    createdBy: officerId,
    issuedByOfficerId: officerId,
    cancellationReason: '',
    cancelledAt: null,
    cancelledBy: null,
    paidAt: null,
    paymentId: null,
    createdAt: timestamp,
    updatedAt: timestamp,
    history: [
      {
        action: 'Challan Generated',
        actorId: officerId,
        actorName: actingOfficer?.name || 'Traffic Officer',
        actorRole: 'Traffic Officer',
        timestamp,
        note: `Auto-generated upon approval of ${targetViolationId} (snapshot ₹${snapshotAmount.toLocaleString('en-IN')}).`,
      },
    ],
  }

  db.challans.unshift(newChallan)
  return { challan: newChallan, created: true }
}

function enrichVehicle(vehicle, usersMap, db) {
  const owner = usersMap.get(vehicle.ownerId)
  const linkedChallans = db.challans.filter((c) => c.vehicleId === vehicle.id)
  const linkedViolations = db.violations.filter((v) => v.vehicleId === vehicle.id)
  return {
    ...vehicle,
    vehicleId: vehicle.vehicleId || vehicle.id,
    makeModel: vehicle.makeModel || `${vehicle.manufacturer} ${vehicle.model}`,
    ownerName: owner?.fullName || 'Registered Citizen',
    ownerEmail: owner?.email || '',
    ownerPhone: owner?.phone || '',
    challanCount: linkedChallans.length,
    pendingChallans: linkedChallans.filter(
      (c) => c.status === 'Pending Payment'
    ).length,
    violationCount: linkedViolations.length,
  }
}

function nextVehicleId(vehicles) {
  const maxNum = vehicles.reduce((max, item) => {
    const match = String(item.vehicleId || item.id || '').match(/VEH-(\d+)/)
    const num = match ? Number(match[1]) : 300
    return Math.max(max, num)
  }, 300)
  return `VEH-${maxNum + 1}`
}

export const mockDashboardProvider = {
  /**
   * Resets Phase 2 mock database state to original seed records.
   */
  async resetDemoDatabase() {
    await delay(120)
    const fresh = getInitialDbState()
    saveDbState(fresh)
    return { success: true, isSimulation: true }
  },

  /**
   * Derives all Admin Overview metrics, trends, and tables from mock datasets.
   */
  async getAdminDashboardData() {
    await delay()
    const db = loadDbState()
    const users = getAllDemoUsers()
    const usersMap = new Map(users.map((u) => [u.id, u]))
    const officersMap = new Map(db.officers.map((o) => [o.id, o]))

    const pendingApprovals = db.violations.filter((v) =>
      ['Pending Review', 'Assigned', 'Under Review'].includes(v.reviewStatus)
    ).length
    const challanStats = computeChallanStats(db.challans, db.payments)
    const challansIssued = db.challans.filter((c) => c.status !== 'Cancelled').length
    const totalFineCollection = challanStats.totalCollectedAmount

    const challanCounts = {
      'Pending Payment': challanStats.pendingPaymentCount,
      Paid: challanStats.paidCount,
      Cancelled: challanStats.cancelledCount,
    }

    const violationTrends = [
      ...HISTORICAL_VIOLATION_TRENDS,
      {
        month: 'Dec',
        violations: db.violations.length,
        challans: challansIssued,
      },
    ]

    const recentViolations = [...db.violations]
      .sort((a, b) => b.dateTime.localeCompare(a.dateTime))
      .slice(0, 6)
      .map((v) => enrichViolation(v, usersMap, officersMap, db))

    return {
      metrics: {
        totalUsers: users.length,
        totalVehicles: db.vehicles.length,
        totalViolations: db.violations.length,
        pendingApprovals,
        challansIssued,
        totalFineCollection,
      },
      challanStatusOverview: challanCounts,
      violationTrends,
      recentViolations,
      recentActivities: db.activities.slice(0, 6),
    }
  },

  /**
   * Returns searchable, filterable users list for Admin User Management.
   */
  async getUsers({ search = '', role = 'all', status = 'all' } = {}) {
    await delay(140)
    const query = search.trim().toLowerCase()
    const users = getAllDemoUsers()

    return users.filter((user) => {
      const matchesSearch =
        !query ||
        user.id.toLowerCase().includes(query) ||
        user.fullName.toLowerCase().includes(query) ||
        user.email.toLowerCase().includes(query)
      const matchesRole = role === 'all' || user.role === role
      const matchesStatus = status === 'all' || user.status === status
      return matchesSearch && matchesRole && matchesStatus
    })
  },

  /**
   * Returns Officers enriched with live assigned case counts derived from violations.
   */
  async getOfficers({ search = '', zone = 'all', status = 'all' } = {}) {
    await delay(140)
    const db = loadDbState()
    const query = search.trim().toLowerCase()

    return db.officers
      .map((officer) => {
        const officerViolations = db.violations.filter(
          (v) => v.assignedOfficerId === officer.id
        )
        return {
          ...officer,
          assignedCases: officerViolations.length,
          pendingCases: officerViolations.filter(
            (v) => v.reviewStatus === 'Pending Review'
          ).length,
        }
      })
      .filter((officer) => {
        const matchesSearch =
          !query ||
          officer.id.toLowerCase().includes(query) ||
          officer.name.toLowerCase().includes(query) ||
          officer.badgeNumber.toLowerCase().includes(query)
        const matchesZone = zone === 'all' || officer.assignedZone === zone
        const matchesStatus = status === 'all' || officer.status === status
        return matchesSearch && matchesZone && matchesStatus
      })
  },

  /**
   * Returns Vehicle records enriched with owner names and violation/challan counts.
   * Backward-compatible alias for searchVehicles.
   */
  async getVehicles({ search = '' } = {}) {
    return this.searchVehicles({ query: search })
  },

  /**
   * Returns all vehicles with optional filtering.
   */
  async getAllVehicles(filters = {}) {
    return this.searchVehicles(filters)
  },

  /**
   * Fetches a single enriched vehicle record by vehicleId.
   */
  async getVehicleById(vehicleId) {
    await delay(100)
    const db = loadDbState()
    const usersMap = new Map(getAllDemoUsers().map((u) => [u.id, u]))
    const found = db.vehicles.find(
      (v) => v.vehicleId === vehicleId || v.id === vehicleId
    )
    return found ? enrichVehicle(found, usersMap, db) : null
  },

  /**
   * Returns vehicles strictly owned by the given Citizen user ID.
   */
  async getVehiclesByOwner(ownerId) {
    await delay(120)
    if (!ownerId) return []
    const db = loadDbState()
    const usersMap = new Map(getAllDemoUsers().map((u) => [u.id, u]))
    return db.vehicles
      .filter((v) => v.ownerId === ownerId)
      .map((v) => enrichVehicle(v, usersMap, db))
  },

  /**
   * Searches vehicles by registration number (normalized), vehicleId, make/model,
   * or owner name, with optional vehicleType, status, and ownerId filters.
   */
  async searchVehicles({
    query = '',
    vehicleType = 'all',
    status = 'all',
    ownerId = 'all',
  } = {}) {
    await delay(130)
    const db = loadDbState()
    const usersMap = new Map(getAllDemoUsers().map((u) => [u.id, u]))
    const rawQuery = String(query || '').trim().toLowerCase()
    const normalizedQuery = normalizeRegistrationNumber(query).toLowerCase()

    return db.vehicles
      .map((vehicle) => enrichVehicle(vehicle, usersMap, db))
      .filter((vehicle) => {
        const matchesOwner = ownerId === 'all' || vehicle.ownerId === ownerId
        const matchesType =
          vehicleType === 'all' || vehicle.vehicleType === vehicleType
        const matchesStatus = status === 'all' || vehicle.status === status
        const matchesQuery =
          !rawQuery ||
          vehicle.vehicleId.toLowerCase().includes(rawQuery) ||
          vehicle.registrationNumber.toLowerCase().includes(rawQuery) ||
          (normalizedQuery &&
            vehicle.normalizedRegistrationNumber
              .toLowerCase()
              .includes(normalizedQuery)) ||
          vehicle.manufacturer.toLowerCase().includes(rawQuery) ||
          vehicle.model.toLowerCase().includes(rawQuery) ||
          vehicle.ownerName.toLowerCase().includes(rawQuery)

        return matchesOwner && matchesType && matchesStatus && matchesQuery
      })
  },

  /**
   * Registers a new vehicle for the currently authenticated Citizen.
   * Rejects manual ownerId spoofing and duplicate normalized registration numbers.
   */
  async registerVehicle(payload, currentUser) {
    await delay(200)
    if (!currentUser || currentUser.roleKey !== 'citizen') {
      return {
        success: false,
        error: 'Only authenticated Citizen accounts can register vehicles.',
      }
    }

    if (payload.ownerId && payload.ownerId !== currentUser.id) {
      return {
        success: false,
        error:
          'Ownership mismatch: vehicles can only be registered to your own Citizen account.',
      }
    }

    const validation = validateVehicleForm(payload)
    if (!validation.isValid) {
      return {
        success: false,
        error: 'Please resolve all vehicle validation errors.',
        fieldErrors: validation.errors,
      }
    }

    const db = loadDbState()
    const normalizedReg = normalizeRegistrationNumber(payload.registrationNumber)
    const displayReg = formatRegistrationNumber(payload.registrationNumber)

    const duplicate = db.vehicles.find(
      (v) => v.normalizedRegistrationNumber === normalizedReg
    )
    if (duplicate) {
      return {
        success: false,
        error: `Registration number ${displayReg} is already present in the vehicle registry.`,
        fieldErrors: {
          registrationNumber:
            'This registration number is already registered in the system.',
        },
      }
    }

    const timestamp = formatCurrentTimeLabel()
    const id = nextVehicleId(db.vehicles)
    const manufacturer = payload.manufacturer.trim()
    const model = payload.model.trim()

    const newVehicle = {
      id,
      vehicleId: id,
      ownerId: currentUser.id,
      registrationNumber: displayReg,
      normalizedRegistrationNumber: normalizedReg,
      vehicleType: payload.vehicleType,
      manufacturer,
      model,
      makeModel: `${manufacturer} ${model}`,
      color: payload.color.trim(),
      fuelType: payload.fuelType,
      registrationDate: payload.registrationDate,
      status: 'Pending Verification',
      createdAt: timestamp,
      updatedAt: timestamp,
      verifiedAt: null,
      rejectionReason: '',
      insuranceStatus: 'Valid (Sample)',
      pucStatus:
        payload.fuelType === 'Electric' ? 'Exempt (EV)' : 'Valid (Sample)',
    }

    db.vehicles.unshift(newVehicle)
    db.activities.unshift({
      id: `ACT-${Date.now()}`,
      actor: `${currentUser.fullName} (${currentUser.id})`,
      action: `Submitted vehicle registration ${displayReg} (${id}) for verification`,
      category: 'Vehicle Registry',
      timestamp,
    })
    db.notifications.unshift({
      id: `NTF-${Date.now()}`,
      targetRole: 'admin',
      userId: 'USR-001',
      title: `New Vehicle Pending Verification: ${displayReg}`,
      message: `${currentUser.fullName} submitted ${manufacturer} ${model} (${id}) for review.`,
      timestamp: 'Just now',
      read: false,
      severity: 'info',
    })

    saveDbState(db)
    const usersMap = new Map(getAllDemoUsers().map((u) => [u.id, u]))

    return {
      success: true,
      data: enrichVehicle(newVehicle, usersMap, db),
      message: `Vehicle ${displayReg} registered with Pending Verification status.`,
    }
  },

  /**
   * Updates vehicle details.
   * Citizens may edit only their own Pending Verification vehicles.
   * Admins may edit metadata on any vehicle. Officers have read-only access.
   */
  async updateVehicle(vehicleId, updates, currentUser) {
    await delay(180)
    if (!currentUser || !['citizen', 'admin'].includes(currentUser.roleKey)) {
      return {
        success: false,
        error: 'You do not have permission to modify vehicle records.',
      }
    }

    const db = loadDbState()
    const index = db.vehicles.findIndex(
      (v) => v.vehicleId === vehicleId || v.id === vehicleId
    )
    if (index === -1) {
      return { success: false, error: 'Vehicle record could not be found.' }
    }

    const existing = db.vehicles[index]

    if (currentUser.roleKey === 'citizen') {
      if (existing.ownerId !== currentUser.id) {
        return {
          success: false,
          error: 'Unauthorized: you cannot modify another citizen’s vehicle.',
        }
      }
      if (existing.status !== 'Pending Verification') {
        return {
          success: false,
          error:
            'Only Pending Verification vehicles can be edited directly by citizens.',
        }
      }
    }

    const merged = {
      registrationNumber:
        updates.registrationNumber ?? existing.registrationNumber,
      vehicleType: updates.vehicleType ?? existing.vehicleType,
      manufacturer: updates.manufacturer ?? existing.manufacturer,
      model: updates.model ?? existing.model,
      color: updates.color ?? existing.color,
      fuelType: updates.fuelType ?? existing.fuelType,
      registrationDate: updates.registrationDate ?? existing.registrationDate,
    }

    const validation = validateVehicleForm(merged)
    if (!validation.isValid) {
      return {
        success: false,
        error: 'Please correct the highlighted vehicle fields.',
        fieldErrors: validation.errors,
      }
    }

    const normalizedReg = normalizeRegistrationNumber(merged.registrationNumber)
    const displayReg = formatRegistrationNumber(merged.registrationNumber)

    const duplicate = db.vehicles.find(
      (v) =>
        v.vehicleId !== existing.vehicleId &&
        v.id !== existing.id &&
        v.normalizedRegistrationNumber === normalizedReg
    )
    if (duplicate) {
      return {
        success: false,
        error: `Registration number ${displayReg} is already assigned to another vehicle.`,
        fieldErrors: {
          registrationNumber: 'Duplicate registration number.',
        },
      }
    }

    const timestamp = formatCurrentTimeLabel()
    const manufacturer = merged.manufacturer.trim()
    const model = merged.model.trim()

    const updatedVehicle = {
      ...existing,
      registrationNumber: displayReg,
      normalizedRegistrationNumber: normalizedReg,
      vehicleType: merged.vehicleType,
      manufacturer,
      model,
      makeModel: `${manufacturer} ${model}`,
      color: merged.color.trim(),
      fuelType: merged.fuelType,
      registrationDate: merged.registrationDate,
      updatedAt: timestamp,
    }

    db.vehicles[index] = updatedVehicle
    db.activities.unshift({
      id: `ACT-${Date.now()}`,
      actor: `${currentUser.fullName} (${currentUser.role})`,
      action: `Updated metadata for vehicle ${displayReg} (${existing.id})`,
      category: 'Vehicle Registry',
      timestamp,
    })

    saveDbState(db)
    const usersMap = new Map(getAllDemoUsers().map((u) => [u.id, u]))

    return {
      success: true,
      data: enrichVehicle(updatedVehicle, usersMap, db),
      message: `Vehicle ${displayReg} details updated.`,
    }
  },

  /**
   * Allows a Citizen to withdraw their own Pending Verification vehicle request.
   */
  async withdrawVehicle(vehicleId, currentUser) {
    await delay(160)
    if (!currentUser || currentUser.roleKey !== 'citizen') {
      return {
        success: false,
        error: 'Only the vehicle owner may withdraw a pending registration.',
      }
    }

    const db = loadDbState()
    const target = db.vehicles.find(
      (v) => v.vehicleId === vehicleId || v.id === vehicleId
    )
    if (!target) {
      return { success: false, error: 'Vehicle record not found.' }
    }
    if (target.ownerId !== currentUser.id) {
      return {
        success: false,
        error: 'Unauthorized: cannot withdraw another citizen’s vehicle.',
      }
    }
    if (target.status !== 'Pending Verification') {
      return {
        success: false,
        error: 'Only Pending Verification registrations can be withdrawn.',
      }
    }

    const hasLinkedCases =
      db.violations.some((v) => v.vehicleId === target.id) ||
      db.challans.some((c) => c.vehicleId === target.id)
    if (hasLinkedCases) {
      return {
        success: false,
        error:
          'This vehicle is linked to existing violation or challan records and cannot be withdrawn.',
      }
    }

    db.vehicles = db.vehicles.filter(
      (v) => v.id !== target.id && v.vehicleId !== target.vehicleId
    )
    db.activities.unshift({
      id: `ACT-${Date.now()}`,
      actor: `${currentUser.fullName} (${currentUser.id})`,
      action: `Withdrew pending registration request for ${target.registrationNumber}`,
      category: 'Vehicle Registry',
      timestamp: formatCurrentTimeLabel(),
    })

    saveDbState(db)
    return {
      success: true,
      message: `Pending registration for ${target.registrationNumber} has been withdrawn.`,
    }
  },

  /**
   * Admin action: Approves a vehicle registration and marks it Verified.
   */
  async approveVehicle(vehicleId, adminUser) {
    await delay(180)
    if (!adminUser || adminUser.roleKey !== 'admin') {
      return {
        success: false,
        error: 'Administrator authorization is required to approve vehicles.',
      }
    }

    const db = loadDbState()
    const index = db.vehicles.findIndex(
      (v) => v.vehicleId === vehicleId || v.id === vehicleId
    )
    if (index === -1) {
      return { success: false, error: 'Vehicle record not found.' }
    }

    const timestamp = formatCurrentTimeLabel()
    const target = db.vehicles[index]
    const updated = {
      ...target,
      status: 'Verified',
      verifiedAt: timestamp,
      updatedAt: timestamp,
      rejectionReason: '',
    }

    db.vehicles[index] = updated
    db.activities.unshift({
      id: `ACT-${Date.now()}`,
      actor: `${adminUser.fullName} (Admin)`,
      action: `Approved vehicle registration ${target.registrationNumber} (${target.id})`,
      category: 'Vehicle Verification',
      timestamp,
    })
    db.notifications.unshift({
      id: `NTF-${Date.now()}`,
      targetRole: 'citizen',
      userId: target.ownerId,
      title: `Vehicle Verified: ${target.registrationNumber}`,
      message: `Your ${target.manufacturer} ${target.model} (${target.id}) has been verified by the administrator.`,
      timestamp: 'Just now',
      read: false,
      severity: 'success',
    })

    saveDbState(db)
    const usersMap = new Map(getAllDemoUsers().map((u) => [u.id, u]))

    return {
      success: true,
      data: enrichVehicle(updated, usersMap, db),
      message: `Vehicle ${target.registrationNumber} marked as Verified.`,
    }
  },

  /**
   * Admin action: Rejects a vehicle registration with a mandatory reason.
   */
  async rejectVehicle(vehicleId, reason, adminUser) {
    await delay(180)
    if (!adminUser || adminUser.roleKey !== 'admin') {
      return {
        success: false,
        error: 'Administrator authorization is required to reject vehicles.',
      }
    }

    const cleanReason = String(reason || '').trim()
    if (!cleanReason || cleanReason.length < 5) {
      return {
        success: false,
        error: 'A clear rejection reason (at least 5 characters) is mandatory.',
      }
    }

    const db = loadDbState()
    const index = db.vehicles.findIndex(
      (v) => v.vehicleId === vehicleId || v.id === vehicleId
    )
    if (index === -1) {
      return { success: false, error: 'Vehicle record not found.' }
    }

    const timestamp = formatCurrentTimeLabel()
    const target = db.vehicles[index]
    const updated = {
      ...target,
      status: 'Rejected',
      verifiedAt: null,
      updatedAt: timestamp,
      rejectionReason: cleanReason,
    }

    db.vehicles[index] = updated
    db.activities.unshift({
      id: `ACT-${Date.now()}`,
      actor: `${adminUser.fullName} (Admin)`,
      action: `Rejected vehicle registration ${target.registrationNumber} (${target.id})`,
      category: 'Vehicle Verification',
      timestamp,
    })
    db.notifications.unshift({
      id: `NTF-${Date.now()}`,
      targetRole: 'citizen',
      userId: target.ownerId,
      title: `Vehicle Registration Rejected: ${target.registrationNumber}`,
      message: `Reason: ${cleanReason}`,
      timestamp: 'Just now',
      read: false,
      severity: 'warning',
    })

    saveDbState(db)
    const usersMap = new Map(getAllDemoUsers().map((u) => [u.id, u]))

    return {
      success: true,
      data: enrichVehicle(updated, usersMap, db),
      message: `Vehicle ${target.registrationNumber} marked as Rejected.`,
    }
  },

  /**
   * Admin action: Suspends an active vehicle or reactivates a Suspended vehicle.
   */
  async suspendVehicle(vehicleId, { suspend = true } = {}, adminUser) {
    await delay(180)
    if (!adminUser || adminUser.roleKey !== 'admin') {
      return {
        success: false,
        error: 'Administrator authorization is required to suspend or reactivate vehicles.',
      }
    }

    const db = loadDbState()
    const index = db.vehicles.findIndex(
      (v) => v.vehicleId === vehicleId || v.id === vehicleId
    )
    if (index === -1) {
      return { success: false, error: 'Vehicle record not found.' }
    }

    const timestamp = formatCurrentTimeLabel()
    const target = db.vehicles[index]
    const nextStatus = suspend ? 'Suspended' : 'Verified'
    const updated = {
      ...target,
      status: nextStatus,
      verifiedAt: nextStatus === 'Verified' ? target.verifiedAt || timestamp : target.verifiedAt,
      updatedAt: timestamp,
    }

    db.vehicles[index] = updated
    db.activities.unshift({
      id: `ACT-${Date.now()}`,
      actor: `${adminUser.fullName} (Admin)`,
      action: `${suspend ? 'Suspended' : 'Reactivated'} vehicle ${target.registrationNumber} (${target.id})`,
      category: 'Vehicle Registry',
      timestamp,
    })
    db.notifications.unshift({
      id: `NTF-${Date.now()}`,
      targetRole: 'citizen',
      userId: target.ownerId,
      title: `Vehicle ${suspend ? 'Suspended' : 'Reactivated'}: ${target.registrationNumber}`,
      message: suspend
        ? `Vehicle ${target.registrationNumber} has been placed in Suspended status by an administrator.`
        : `Vehicle ${target.registrationNumber} has been reactivated to Verified status.`,
      timestamp: 'Just now',
      read: false,
      severity: suspend ? 'warning' : 'success',
    })

    saveDbState(db)
    const usersMap = new Map(getAllDemoUsers().map((u) => [u.id, u]))

    return {
      success: true,
      data: enrichVehicle(updated, usersMap, db),
      message: `Vehicle ${target.registrationNumber} is now ${nextStatus}.`,
    }
  },

  /**
   * Returns Violation Types with usage counts, search, category, and status filters.
   */
  async getViolationTypes({
    search = '',
    category = 'all',
    status = 'all',
  } = {}) {
    await delay(100)
    const db = loadDbState()
    const q = String(search || '').trim().toLowerCase()

    return db.violationTypes
      .map((vt) => ({
        ...vt,
        usageCount: db.violations.filter((v) => v.violationTypeId === vt.typeId)
          .length,
      }))
      .filter((vt) => {
        const matchesCat =
          category === 'all' || vt.vehicleCategory === category
        const matchesStatus = status === 'all' || vt.status === status
        const matchesSearch =
          !q ||
          vt.typeId.toLowerCase().includes(q) ||
          vt.name.toLowerCase().includes(q) ||
          vt.description.toLowerCase().includes(q)
        return matchesCat && matchesStatus && matchesSearch
      })
  },

  /**
   * Admin action: Creates a new Violation Type category.
   */
  async createViolationType(payload, adminUser) {
    await delay(160)
    if (!adminUser || adminUser.roleKey !== 'admin') {
      return {
        success: false,
        error: 'Only Administrators can create violation categories.',
      }
    }

    const validation = validateViolationTypeForm(payload)
    if (!validation.isValid) {
      return {
        success: false,
        error: 'Please correct the violation category form errors.',
        fieldErrors: validation.errors,
      }
    }

    const db = loadDbState()
    const cleanName = payload.name.trim()
    const duplicate = db.violationTypes.find(
      (vt) => vt.name.toLowerCase() === cleanName.toLowerCase()
    )
    if (duplicate) {
      return {
        success: false,
        error: `Violation category "${cleanName}" already exists.`,
        fieldErrors: { name: 'Category name must be unique.' },
      }
    }

    const timestamp = formatCurrentTimeLabel()
    const typeId = nextViolationTypeId(db.violationTypes)
    const created = {
      typeId,
      name: cleanName,
      description: payload.description.trim(),
      vehicleCategory: payload.vehicleCategory,
      defaultFineAmount: Number(payload.defaultFineAmount),
      legalReference: String(payload.legalReference || '').trim() || 'Sample Ref (Demo)',
      severity: payload.severity,
      status: payload.status === 'Inactive' ? 'Inactive' : 'Active',
      createdAt: timestamp,
      updatedAt: timestamp,
    }

    db.violationTypes.push(created)
    db.activities.unshift({
      id: `ACT-${Date.now()}`,
      actor: `${adminUser.fullName} (Admin)`,
      action: `Created violation type ${created.name} (${typeId}) with demo fine ₹${created.defaultFineAmount}`,
      category: 'Violation Types',
      timestamp,
    })

    saveDbState(db)
    return {
      success: true,
      data: { ...created, usageCount: 0 },
      message: `Violation type "${created.name}" (${typeId}) created.`,
    }
  },

  /**
   * Admin action: Updates a Violation Type definition.
   * Existing violation records retain their immutable fineAmountSnapshot.
   */
  async updateViolationType(typeId, updates, adminUser) {
    await delay(160)
    if (!adminUser || adminUser.roleKey !== 'admin') {
      return {
        success: false,
        error: 'Only Administrators can update violation categories.',
      }
    }

    const db = loadDbState()
    const index = db.violationTypes.findIndex((vt) => vt.typeId === typeId)
    if (index === -1) {
      return { success: false, error: 'Violation type not found.' }
    }

    const existing = db.violationTypes[index]
    const merged = {
      name: updates.name ?? existing.name,
      description: updates.description ?? existing.description,
      vehicleCategory: updates.vehicleCategory ?? existing.vehicleCategory,
      defaultFineAmount: updates.defaultFineAmount ?? existing.defaultFineAmount,
      legalReference: updates.legalReference ?? existing.legalReference,
      severity: updates.severity ?? existing.severity,
    }

    const validation = validateViolationTypeForm(merged)
    if (!validation.isValid) {
      return {
        success: false,
        error: 'Please resolve validation errors before saving.',
        fieldErrors: validation.errors,
      }
    }

    const duplicate = db.violationTypes.find(
      (vt) =>
        vt.typeId !== typeId &&
        vt.name.toLowerCase() === merged.name.trim().toLowerCase()
    )
    if (duplicate) {
      return {
        success: false,
        error: `Another category named "${merged.name.trim()}" already exists.`,
        fieldErrors: { name: 'Category name must be unique.' },
      }
    }

    const timestamp = formatCurrentTimeLabel()
    const updated = {
      ...existing,
      name: merged.name.trim(),
      description: merged.description.trim(),
      vehicleCategory: merged.vehicleCategory,
      defaultFineAmount: Number(merged.defaultFineAmount),
      legalReference: String(merged.legalReference || '').trim(),
      severity: merged.severity,
      updatedAt: timestamp,
    }

    db.violationTypes[index] = updated
    db.activities.unshift({
      id: `ACT-${Date.now()}`,
      actor: `${adminUser.fullName} (Admin)`,
      action: `Updated violation type ${updated.name} (${typeId}). Existing violation fine snapshots preserved.`,
      category: 'Violation Types',
      timestamp,
    })

    saveDbState(db)
    return {
      success: true,
      data: updated,
      message: `Violation type "${updated.name}" updated. Existing reported violations keep their original fine snapshot.`,
    }
  },

  /**
   * Admin action: Activates or deactivates a Violation Type.
   */
  async deactivateViolationType(typeId, activeBool = false, adminUser) {
    await delay(140)
    if (!adminUser || adminUser.roleKey !== 'admin') {
      return {
        success: false,
        error: 'Only Administrators can change violation category status.',
      }
    }

    const db = loadDbState()
    const index = db.violationTypes.findIndex((vt) => vt.typeId === typeId)
    if (index === -1) {
      return { success: false, error: 'Violation type not found.' }
    }

    const nextStatus = activeBool ? 'Active' : 'Inactive'
    const timestamp = formatCurrentTimeLabel()
    db.violationTypes[index] = {
      ...db.violationTypes[index],
      status: nextStatus,
      updatedAt: timestamp,
    }

    db.activities.unshift({
      id: `ACT-${Date.now()}`,
      actor: `${adminUser.fullName} (Admin)`,
      action: `${activeBool ? 'Activated' : 'Deactivated'} violation type ${db.violationTypes[index].name} (${typeId})`,
      category: 'Violation Types',
      timestamp,
    })

    saveDbState(db)
    return {
      success: true,
      data: db.violationTypes[index],
      message: `Violation type "${db.violationTypes[index].name}" is now ${nextStatus}.`,
    }
  },

  /**
   * Prevents deleting violation types referenced by existing violation records.
   */
  async deleteViolationType(typeId, adminUser) {
    await delay(120)
    if (!adminUser || adminUser.roleKey !== 'admin') {
      return { success: false, error: 'Administrator permission required.' }
    }

    const db = loadDbState()
    const isReferenced = db.violations.some((v) => v.violationTypeId === typeId)
    if (isReferenced) {
      return {
        success: false,
        error:
          'This violation type is referenced by existing violation records and cannot be deleted. Deactivate it instead.',
      }
    }

    db.violationTypes = db.violationTypes.filter((vt) => vt.typeId !== typeId)
    saveDbState(db)
    return { success: true, message: `Violation type ${typeId} removed.` }
  },

  /**
   * Returns enriched Violations with optional search, type, status, officer,
   * date-range, vehicleId, and ownerId filters.
   */
  async getAllViolations({
    search = '',
    violationTypeId = 'all',
    status = 'all',
    officerId = 'all',
    dateFrom = '',
    dateTo = '',
    vehicleId = 'all',
    ownerId = 'all',
  } = {}) {
    await delay(130)
    const db = loadDbState()
    const usersMap = new Map(getAllDemoUsers().map((u) => [u.id, u]))
    const officersMap = new Map(db.officers.map((o) => [o.id, o]))
    const query = String(search || '').trim().toLowerCase()
    const normalizedPlateQuery = normalizeRegistrationNumber(search).toLowerCase()

    return db.violations
      .map((v) => enrichViolation(v, usersMap, officersMap, db))
      .filter((v) => {
        const matchesOfficer =
          officerId === 'all' ||
          (officerId === 'unassigned'
            ? !v.assignedOfficerId
            : v.assignedOfficerId === officerId)
        const matchesType =
          violationTypeId === 'all' || v.violationTypeId === violationTypeId
        const matchesStatus = status === 'all' || v.reviewStatus === status
        const matchesVehicle = vehicleId === 'all' || v.vehicleId === vehicleId
        const matchesOwner = ownerId === 'all' || v.ownerId === ownerId

        const vDate = v.violationDate || String(v.dateTime || '').slice(0, 10)
        const matchesFrom = !dateFrom || vDate >= dateFrom
        const matchesTo = !dateTo || vDate <= dateTo

        const matchesSearch =
          !query ||
          v.violationId.toLowerCase().includes(query) ||
          v.registrationNumber.toLowerCase().includes(query) ||
          (normalizedPlateQuery &&
            normalizeRegistrationNumber(v.registrationNumber)
              .toLowerCase()
              .includes(normalizedPlateQuery)) ||
          v.ownerName.toLowerCase().includes(query) ||
          v.violationType.toLowerCase().includes(query) ||
          v.location.toLowerCase().includes(query)

        return (
          matchesOfficer &&
          matchesType &&
          matchesStatus &&
          matchesVehicle &&
          matchesOwner &&
          matchesFrom &&
          matchesTo &&
          matchesSearch
        )
      })
  },

  /**
   * Backward-compatible alias for getAllViolations.
   */
  async getViolations(filters = {}) {
    return this.getAllViolations(filters)
  },

  /**
   * Role-aware single violation lookup. Enforces Citizen ownership boundaries
   * and strips internal-only officer notes for Citizen viewers.
   */
  async getViolationById(violationId, viewerUser) {
    await delay(100)
    const db = loadDbState()
    const usersMap = new Map(getAllDemoUsers().map((u) => [u.id, u]))
    const officersMap = new Map(db.officers.map((o) => [o.id, o]))
    const found = db.violations.find(
      (v) => v.violationId === violationId || v.id === violationId
    )
    if (!found) {
      return { success: false, error: 'Violation record not found.' }
    }

    if (viewerUser?.roleKey === 'citizen' && found.ownerId !== viewerUser.id) {
      return {
        success: false,
        error: 'Unauthorized: you cannot access another citizen’s violation record.',
      }
    }

    const enriched = enrichViolation(found, usersMap, officersMap, db)
    return {
      success: true,
      data:
        viewerUser?.roleKey === 'citizen'
          ? sanitizeViolationForCitizen(enriched)
          : enriched,
    }
  },

  async getViolationsByVehicle(vehicleId, viewerUser) {
    const list = await this.getAllViolations({ vehicleId })
    if (viewerUser?.roleKey === 'citizen') {
      return list
        .filter((v) => v.ownerId === viewerUser.id)
        .map(sanitizeViolationForCitizen)
    }
    return list
  },

  async getViolationsByOwner(ownerId) {
    if (!ownerId) return []
    const list = await this.getAllViolations({ ownerId })
    return list.map(sanitizeViolationForCitizen)
  },

  async getViolationsByOfficer(officerId) {
    if (!officerId) return []
    return this.getAllViolations({ officerId })
  },

  /**
   * Future-compatible standardized violation ingestion boundary.
   * Accepts both Manual Reports and future AI Detection payloads without
   * coupling the management workflow to how violations are discovered.
   */
  async submitStandardizedViolation(payload, actorMeta = {}) {
    const db = loadDbState()
    const vehicle = db.vehicles.find(
      (v) => v.vehicleId === payload.vehicleId || v.id === payload.vehicleId
    )
    if (!vehicle) {
      return {
        success: false,
        error: 'Selected vehicle could not be found in the vehicle registry.',
      }
    }
    if (vehicle.status !== 'Verified') {
      return {
        success: false,
        error: `Only Verified vehicles can be reported. Selected vehicle is currently "${vehicle.status}".`,
      }
    }

    const violationType = db.violationTypes.find(
      (vt) => vt.typeId === payload.violationTypeId
    )
    if (!violationType) {
      return { success: false, error: 'Selected violation category not found.' }
    }
    if (violationType.status !== 'Active') {
      return {
        success: false,
        error: 'Inactive violation categories cannot be used for new reports.',
      }
    }

    const timestamp = formatCurrentTimeLabel()
    const violationId = nextViolationId(db.violations)
    const isManual =
      (payload.detectionSource || 'Manual Report') === 'Manual Report'
    const dateTime = `${payload.violationDate} ${payload.violationTime}`

    const newRecord = {
      id: violationId,
      violationId,
      vehicleId: vehicle.vehicleId || vehicle.id,
      registrationNumber: vehicle.registrationNumber,
      ownerId: vehicle.ownerId,
      violationTypeId: violationType.typeId,
      violationType: violationType.name,
      violationDate: payload.violationDate,
      violationTime: payload.violationTime,
      dateTime,
      location: payload.location.trim(),
      latitude: payload.latitude ?? null,
      longitude: payload.longitude ?? null,
      zone: actorMeta.zone || 'Field Reported',
      cameraCode: payload.cameraCode || (isManual ? 'MANUAL-REPORT' : 'AI-NODE'),
      description: payload.description.trim(),
      evidence: payload.evidenceRefId || payload.evidence || `EVD-${violationId}`,
      evidenceRefId: payload.evidenceRefId || null,
      evidenceFileName: payload.evidenceFileName || '',
      evidenceType: payload.evidenceType || 'Officer Photo',
      reportedBy: actorMeta.reportedBy || 'Traffic Department',
      createdByOfficerId: actorMeta.createdByOfficerId || null,
      assignedOfficerId: payload.assignedOfficerId || null,
      detectionSource: isManual
        ? 'Manual Report'
        : payload.detectionSource || 'AI Detection',
      detectionConfidence: isManual
        ? null
        : (payload.detectionConfidence ?? null),
      confidenceScore: isManual ? null : (payload.detectionConfidence ?? null),
      reviewStatus: payload.assignedOfficerId ? 'Assigned' : 'Pending Review',
      reviewNotes: payload.optionalNotes ? payload.optionalNotes.trim() : '',
      citizenNotes: '',
      reviewedBy: null,
      reviewedAt: null,
      fineAmount: violationType.defaultFineAmount,
      fineAmountSnapshot: violationType.defaultFineAmount,
      createdAt: timestamp,
      updatedAt: timestamp,
      rejectionReason: '',
      reviewHistory: [
        {
          action: isManual ? 'Manual Report Submitted' : 'Violation Logged',
          actorId: actorMeta.actorId || 'SYSTEM',
          actorName: actorMeta.reportedBy || 'System',
          actorRole: actorMeta.actorRole || 'Traffic Officer',
          timestamp,
          note: payload.optionalNotes?.trim()
            ? payload.optionalNotes.trim()
            : `Reported under ${violationType.name} (snapshot fine ₹${violationType.defaultFineAmount}).`,
          isInternal: false,
        },
      ],
    }

    db.violations.unshift(newRecord)
    db.activities.unshift({
      id: `ACT-${Date.now()}`,
      actor: actorMeta.reportedBy || 'System',
      action: `Submitted manual violation ${violationId} for ${vehicle.registrationNumber} (${violationType.name})`,
      category: 'Violation Report',
      timestamp,
    })
    db.notifications.unshift({
      id: `NTF-${Date.now()}`,
      targetRole: 'admin',
      userId: 'USR-001',
      title: `New Manual Violation Report: ${violationId}`,
      message: `${actorMeta.reportedBy || 'An officer'} reported ${violationType.name} for ${vehicle.registrationNumber}. Pending assignment.`,
      timestamp: 'Just now',
      read: false,
      severity: 'info',
    })

    saveDbState(db)
    const usersMap = new Map(getAllDemoUsers().map((u) => [u.id, u]))
    const officersMap = new Map(db.officers.map((o) => [o.id, o]))

    return {
      success: true,
      data: enrichViolation(newRecord, usersMap, officersMap, db),
      message: `Manual violation report ${violationId} submitted and queued for assignment/review.`,
    }
  },

  /**
   * Officer action: Submits a manual violation report for a Verified vehicle.
   */
  async createManualViolation(payload, officerUser) {
    await delay(200)
    if (!officerUser || officerUser.roleKey !== 'officer') {
      return {
        success: false,
        error: 'Only authenticated Traffic Officers can submit manual violation reports.',
      }
    }

    const validation = validateManualViolationForm(payload)
    if (!validation.isValid) {
      return {
        success: false,
        error: 'Please resolve all violation report form errors.',
        fieldErrors: validation.errors,
      }
    }

    const db = loadDbState()
    const actingOfficer =
      db.officers.find((o) => o.userId === officerUser.id) || db.officers[0]

    return this.submitStandardizedViolation(
      {
        ...payload,
        detectionSource: 'Manual Report',
        detectionConfidence: null,
        assignedOfficerId: null,
      },
      {
        actorId: actingOfficer.id,
        createdByOfficerId: actingOfficer.id,
        reportedBy: actingOfficer.name,
        actorRole: 'Traffic Officer',
        zone: actingOfficer.assignedZone,
      }
    )
  },

  /**
   * Admin action: Assigns an unassigned or pending violation to an authorized officer.
   */
  async assignViolation(violationId, officerId, adminUser) {
    return this._assignOrReassignViolation(violationId, officerId, adminUser, false)
  },

  /**
   * Admin action: Reassigns a pending/assigned/under-review violation to another officer.
   */
  async reassignViolation(violationId, officerId, adminUser) {
    return this._assignOrReassignViolation(violationId, officerId, adminUser, true)
  },

  async _assignOrReassignViolation(violationId, officerId, adminUser, isReassign) {
    await delay(160)
    if (!adminUser || adminUser.roleKey !== 'admin') {
      return {
        success: false,
        error: 'Only Administrators can assign or reassign violations.',
      }
    }

    const db = loadDbState()
    const index = db.violations.findIndex(
      (v) => v.violationId === violationId || v.id === violationId
    )
    if (index === -1) {
      return { success: false, error: 'Violation record not found.' }
    }

    const target = db.violations[index]
    if (['Approved', 'Rejected', 'Challan Issued'].includes(target.reviewStatus)) {
      return {
        success: false,
        error: `Finalized violations (${target.reviewStatus}) cannot be reassigned.`,
      }
    }

    const targetOfficer = db.officers.find((o) => o.id === officerId)
    if (!targetOfficer) {
      return { success: false, error: 'Selected officer does not exist.' }
    }
    if (targetOfficer.status !== 'Active') {
      return {
        success: false,
        error: `Cannot assign to ${targetOfficer.name} because their account status is "${targetOfficer.status}".`,
      }
    }
    if (target.createdByOfficerId && target.createdByOfficerId === targetOfficer.id) {
      return {
        success: false,
        error: `${targetOfficer.name} submitted this violation report and cannot be assigned to review their own report.`,
      }
    }

    const timestamp = formatCurrentTimeLabel()
    const nextStatus =
      target.reviewStatus === 'Pending Review' ? 'Assigned' : target.reviewStatus
    const historyEntry = {
      action: isReassign ? 'Reassigned' : 'Assigned',
      actorId: adminUser.id,
      actorName: adminUser.fullName,
      actorRole: 'Administrator',
      timestamp,
      note: `${isReassign ? 'Reassigned' : 'Assigned'} to ${targetOfficer.name} (${targetOfficer.id}).`,
      isInternal: true,
    }

    db.violations[index] = {
      ...target,
      assignedOfficerId: targetOfficer.id,
      reviewStatus: nextStatus,
      updatedAt: timestamp,
      reviewHistory: [...(target.reviewHistory || []), historyEntry],
    }

    db.activities.unshift({
      id: `ACT-${Date.now()}`,
      actor: `${adminUser.fullName} (Admin)`,
      action: `${isReassign ? 'Reassigned' : 'Assigned'} ${target.violationId} to ${targetOfficer.name} (${targetOfficer.id})`,
      category: 'Violation Assignment',
      timestamp,
    })

    db.notifications.unshift({
      id: `NTF-${Date.now()}`,
      targetRole: 'officer',
      userId: targetOfficer.userId,
      title: `Case ${isReassign ? 'Reassigned' : 'Assigned'}: ${target.violationId}`,
      message: `${target.violationType} (${target.registrationNumber}) has been routed to your review queue.`,
      timestamp: 'Just now',
      read: false,
      severity: 'info',
    })

    saveDbState(db)
    const usersMap = new Map(getAllDemoUsers().map((u) => [u.id, u]))
    const officersMap = new Map(db.officers.map((o) => [o.id, o]))

    return {
      success: true,
      data: enrichViolation(db.violations[index], usersMap, officersMap, db),
      message: `Violation ${target.violationId} ${isReassign ? 'reassigned' : 'assigned'} to ${targetOfficer.name}.`,
    }
  },

  /**
   * Returns all enriched Challans with optional search and multi-dimensional filtering.
   */
  async getAllChallans(filters = {}) {
    return this.searchChallans(filters)
  },

  /**
   * Backward-compatible wrapper preserving Phase 2-4 callers.
   */
  async getChallans(filters = {}) {
    return this.searchChallans(filters)
  },

  /**
   * Searches and filters E-Challans by Challan Number, Vehicle Number, Owner Name,
   * Challan Status, Violation Type, Payment Status, Officer, Owner, and Date Range.
   */
  async searchChallans({
    search = '',
    status = 'all',
    violationTypeId = 'all',
    paymentStatus = 'all',
    officerId = 'all',
    ownerId = 'all',
    dateFrom = '',
    dateTo = '',
  } = {}) {
    await delay(140)
    const db = loadDbState()
    const usersMap = new Map(getAllDemoUsers().map((u) => [u.id, u]))
    const officersMap = new Map(db.officers.map((o) => [o.id, o]))
    const query = search.trim().toLowerCase()
    const normalizedQuery = normalizeRegistrationNumber(search)

    return db.challans
      .map((c) => enrichChallan(c, usersMap, officersMap, db))
      .filter((c) => {
        const matchesOfficer =
          officerId === 'all' ||
          c.issuedByOfficerId === officerId ||
          c.createdBy === officerId
        const matchesOwner = ownerId === 'all' || c.ownerId === ownerId
        const matchesStatus = status === 'all' || c.status === status
        const matchesViolationType =
          violationTypeId === 'all' ||
          c.violationTypeId === violationTypeId ||
          c.violationType === violationTypeId
        const matchesPaymentStatus =
          paymentStatus === 'all' || c.paymentStatus === paymentStatus

        const recordDate = String(c.issuedAt || c.createdAt || '').slice(0, 10)
        const matchesFrom = !dateFrom || (recordDate && recordDate >= dateFrom)
        const matchesTo = !dateTo || (recordDate && recordDate <= dateTo)

        const matchesSearch =
          !query ||
          c.challanNumber.toLowerCase().includes(query) ||
          c.challanId.toLowerCase().includes(query) ||
          c.violationId.toLowerCase().includes(query) ||
          c.registrationNumber.toLowerCase().includes(query) ||
          (normalizedQuery &&
            normalizeRegistrationNumber(c.registrationNumber).includes(
              normalizedQuery
            )) ||
          c.ownerName.toLowerCase().includes(query) ||
          c.violationType.toLowerCase().includes(query) ||
          c.location.toLowerCase().includes(query)

        return (
          matchesOfficer &&
          matchesOwner &&
          matchesStatus &&
          matchesViolationType &&
          matchesPaymentStatus &&
          matchesFrom &&
          matchesTo &&
          matchesSearch
        )
      })
  },

  /**
   * Returns a single enriched E-Challan by challanId or challanNumber.
   */
  async getChallanById(challanIdOrNumber, viewerUser = null) {
    await delay(100)
    const db = loadDbState()
    const found = db.challans.find(
      (c) =>
        c.challanId === challanIdOrNumber ||
        c.id === challanIdOrNumber ||
        c.challanNumber === challanIdOrNumber
    )
    if (!found) {
      return { success: false, error: 'E-Challan record not found.' }
    }
    if (viewerUser?.roleKey === 'citizen' && found.ownerId !== viewerUser.id) {
      return {
        success: false,
        error: 'Unauthorized: you can only access E-Challans belonging to your own vehicles.',
      }
    }
    const usersMap = new Map(getAllDemoUsers().map((u) => [u.id, u]))
    const officersMap = new Map(db.officers.map((o) => [o.id, o]))
    return {
      success: true,
      data: enrichChallan(found, usersMap, officersMap, db),
    }
  },

  /**
   * Returns E-Challans belonging strictly to a specific Citizen owner.
   */
  async getChallansByOwner(ownerId, filters = {}) {
    if (!ownerId) return []
    return this.searchChallans({ ...filters, ownerId })
  },

  /**
   * Returns E-Challans linked to a specific Vehicle ID.
   */
  async getChallansByVehicle(vehicleId) {
    await delay(100)
    const db = loadDbState()
    const usersMap = new Map(getAllDemoUsers().map((u) => [u.id, u]))
    const officersMap = new Map(db.officers.map((o) => [o.id, o]))
    return db.challans
      .filter((c) => c.vehicleId === vehicleId)
      .map((c) => enrichChallan(c, usersMap, officersMap, db))
  },

  /**
   * Returns E-Challan linked to a specific Violation ID (if generated).
   */
  async getChallansByViolation(violationId) {
    await delay(100)
    const db = loadDbState()
    const usersMap = new Map(getAllDemoUsers().map((u) => [u.id, u]))
    const officersMap = new Map(db.officers.map((o) => [o.id, o]))
    return db.challans
      .filter((c) => c.violationId === violationId)
      .map((c) => enrichChallan(c, usersMap, officersMap, db))
  },

  /**
   * Computes aggregate E-Challan and collection statistics from actual mock records.
   */
  async getChallanStatistics({ ownerId = 'all', officerId = 'all' } = {}) {
    await delay(100)
    const db = loadDbState()
    const scopedChallans = db.challans.filter((c) => {
      const matchesOwner = ownerId === 'all' || c.ownerId === ownerId
      const matchesOfficer =
        officerId === 'all' ||
        c.issuedByOfficerId === officerId ||
        c.createdBy === officerId
      return matchesOwner && matchesOfficer
    })
    return computeChallanStats(scopedChallans, db.payments)
  },

  /**
   * Admin-only operation: Cancels an unpaid E-Challan with a mandatory reason.
   * Paid challans, already-cancelled challans, and non-admin callers are blocked.
   */
  async cancelChallan(challanId, reason, actingAdminUser) {
    await delay(160)
    if (actingAdminUser?.roleKey !== 'admin') {
      return {
        success: false,
        error: 'Unauthorized: only authorized Administrators can cancel E-Challans.',
      }
    }

    const reasonError = validateChallanCancellationReason(reason)
    if (reasonError) {
      return { success: false, error: reasonError }
    }

    const db = loadDbState()
    const index = db.challans.findIndex(
      (c) =>
        c.challanId === challanId ||
        c.id === challanId ||
        c.challanNumber === challanId
    )
    if (index === -1) {
      return { success: false, error: 'E-Challan record not found.' }
    }

    const target = db.challans[index]
    if (target.status === 'Paid') {
      return {
        success: false,
        error: 'Paid E-Challans cannot be cancelled.',
      }
    }
    if (target.status === 'Cancelled') {
      return {
        success: false,
        error: 'This E-Challan has already been cancelled.',
      }
    }

    const hasSuccessfulPayment = db.payments.some(
      (p) =>
        p.challanId === (target.challanId || target.id) &&
        p.paymentStatus === 'Successful'
    )
    if (hasSuccessfulPayment) {
      return {
        success: false,
        error: 'Cannot cancel an E-Challan with a completed successful payment record.',
      }
    }

    const hasActiveInitiatedPayment = db.payments.some(
      (p) =>
        p.challanId === (target.challanId || target.id) &&
        p.paymentStatus === 'Initiated'
    )
    if (hasActiveInitiatedPayment) {
      return {
        success: false,
        error: 'An active payment demonstration session is currently in progress for this challan.',
      }
    }

    const cleanReason = String(reason).trim()
    const timestamp = formatCurrentTimeLabel()
    const adminName = actingAdminUser.fullName || 'Administrator'

    db.challans[index] = {
      ...target,
      status: 'Cancelled',
      cancellationReason: cleanReason,
      cancelledAt: timestamp,
      cancelledBy: actingAdminUser.id,
      updatedAt: timestamp,
      history: [
        ...(target.history || []),
        {
          action: 'Challan Cancelled',
          actorId: actingAdminUser.id,
          actorName: adminName,
          actorRole: 'Administrator',
          timestamp,
          note: cleanReason,
        },
      ],
    }

    db.activities.unshift({
      id: `ACT-${Date.now()}`,
      actor: `${adminName} (${actingAdminUser.id})`,
      action: `Cancelled unpaid E-Challan ${target.challanNumber || target.id} (${target.registrationNumber}): ${cleanReason}`,
      category: 'Challan Registry',
      timestamp,
    })

    db.notifications.unshift({
      id: `NTF-${Date.now()}`,
      targetRole: 'citizen',
      userId: target.ownerId,
      title: `E-Challan Cancelled: ${target.challanNumber || target.id}`,
      message: `Notice ${target.challanNumber || target.id} for ${target.registrationNumber} has been cancelled by Administration. Reason: ${cleanReason}`,
      timestamp: 'Just now',
      read: false,
      severity: 'info',
    })

    saveDbState(db)
    const usersMap = new Map(getAllDemoUsers().map((u) => [u.id, u]))
    const officersMap = new Map(db.officers.map((o) => [o.id, o]))

    return {
      success: true,
      data: enrichChallan(db.challans[index], usersMap, officersMap, db),
      message: `E-Challan ${target.challanNumber || target.id} has been cancelled.`,
    }
  },

  /**
   * Returns all simulated payment records with optional filtering.
   */
  async getAllPayments({
    search = '',
    paymentStatus = 'all',
    paymentMethod = 'all',
    ownerId = 'all',
    dateFrom = '',
    dateTo = '',
  } = {}) {
    await delay(140)
    const db = loadDbState()
    const usersMap = new Map(getAllDemoUsers().map((u) => [u.id, u]))
    const query = search.trim().toLowerCase()

    return db.payments
      .map((p) => enrichPayment(p, usersMap, db))
      .filter((p) => {
        const matchesOwner = ownerId === 'all' || p.ownerId === ownerId
        const matchesStatus =
          paymentStatus === 'all' || p.paymentStatus === paymentStatus
        const matchesMethod =
          paymentMethod === 'all' || p.paymentMethod === paymentMethod
        const recordDate = String(p.completedAt || p.initiatedAt || '').slice(0, 10)
        const matchesFrom = !dateFrom || (recordDate && recordDate >= dateFrom)
        const matchesTo = !dateTo || (recordDate && recordDate <= dateTo)
        const matchesSearch =
          !query ||
          String(p.transactionId || '').toLowerCase().includes(query) ||
          String(p.paymentId || '').toLowerCase().includes(query) ||
          String(p.challanNumber || '').toLowerCase().includes(query) ||
          String(p.challanId || '').toLowerCase().includes(query) ||
          String(p.registrationNumber || '').toLowerCase().includes(query) ||
          String(p.ownerName || '').toLowerCase().includes(query) ||
          String(p.receiptNumber || '').toLowerCase().includes(query)

        return (
          matchesOwner &&
          matchesStatus &&
          matchesMethod &&
          matchesFrom &&
          matchesTo &&
          matchesSearch
        )
      })
  },

  /**
   * Backward-compatible alias for Admin payment preview.
   */
  async getPayments(filters = {}) {
    return this.getAllPayments(filters)
  },

  /**
   * Returns a single payment record by paymentId or transactionId.
   */
  async getPaymentById(paymentIdOrTxn, viewerUser = null) {
    await delay(100)
    const db = loadDbState()
    const found = db.payments.find(
      (p) =>
        p.paymentId === paymentIdOrTxn ||
        p.id === paymentIdOrTxn ||
        p.transactionId === paymentIdOrTxn
    )
    if (!found) {
      return { success: false, error: 'Payment record not found.' }
    }
    if (viewerUser?.roleKey === 'citizen' && found.ownerId !== viewerUser.id) {
      return {
        success: false,
        error: 'Unauthorized: citizens may only inspect their own payment records.',
      }
    }
    const usersMap = new Map(getAllDemoUsers().map((u) => [u.id, u]))
    return {
      success: true,
      data: enrichPayment(found, usersMap, db),
    }
  },

  /**
   * Returns simulated payment records belonging strictly to a Citizen owner.
   */
  async getPaymentsByOwner(ownerId, filters = {}) {
    if (!ownerId) return []
    return this.getAllPayments({ ...filters, ownerId })
  },

  /**
   * Returns all historical payment attempts linked to a specific challanId.
   */
  async getPaymentsByChallan(challanId) {
    await delay(100)
    const db = loadDbState()
    const usersMap = new Map(getAllDemoUsers().map((u) => [u.id, u]))
    return db.payments
      .filter((p) => p.challanId === challanId)
      .map((p) => enrichPayment(p, usersMap, db))
  },

  /**
   * Computes payment statistics strictly from persisted mock payment records.
   * Only Successful payments contribute to totalCollectedAmount.
   */
  async getPaymentStatistics({ ownerId = 'all' } = {}) {
    await delay(100)
    const db = loadDbState()
    const scoped = db.payments.filter(
      (p) => ownerId === 'all' || p.ownerId === ownerId
    )
    const successful = scoped.filter((p) => p.paymentStatus === 'Successful')
    const failed = scoped.filter((p) => p.paymentStatus === 'Failed')
    const initiated = scoped.filter((p) => p.paymentStatus === 'Initiated')

    return {
      totalTransactions: scoped.length,
      successfulCount: successful.length,
      failedCount: failed.length,
      initiatedCount: initiated.length,
      totalCollectedAmount: successful.reduce(
        (sum, p) => sum + Number(p.amount || 0),
        0
      ),
    }
  },

  /**
   * Initiates a simulated payment session for an eligible Pending Payment challan.
   * Enforces ownership, status eligibility, exact amount matching, and duplicate prevention.
   */
  async initiateDemoPayment({ challanId, paymentMethod, amount }, actingUser) {
    await delay(180)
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
      allowedMethods: DEMO_PAYMENT_METHODS,
    })
    if (!validation.isValid) {
      return {
        success: false,
        error: Object.values(validation.errors)[0],
        fieldErrors: validation.errors,
      }
    }

    const db = loadDbState()
    const challan = db.challans.find(
      (c) =>
        c.challanId === challanId ||
        c.id === challanId ||
        c.challanNumber === challanId
    )
    if (!challan) {
      return { success: false, error: 'Linked E-Challan could not be found.' }
    }

    if (challan.ownerId !== actingUser.id) {
      return {
        success: false,
        error: 'Unauthorized: you can only pay E-Challans registered to your own vehicles.',
      }
    }

    if (challan.status === 'Cancelled') {
      return {
        success: false,
        error: 'Cancelled E-Challans cannot be paid.',
      }
    }

    if (challan.status === 'Paid') {
      return {
        success: false,
        error: 'This E-Challan has already been paid. Duplicate payment blocked.',
      }
    }

    if (challan.status !== 'Pending Payment') {
      return {
        success: false,
        error: `E-Challan status (${challan.status}) is not eligible for payment.`,
      }
    }

    const canonicalChallanId = challan.challanId || challan.id
    const existingSuccessful = db.payments.find(
      (p) => p.challanId === canonicalChallanId && p.paymentStatus === 'Successful'
    )
    if (existingSuccessful) {
      return {
        success: false,
        error: `A successful demo payment (${existingSuccessful.transactionId}) already exists for this challan.`,
      }
    }

    const existingInitiated = db.payments.find(
      (p) => p.challanId === canonicalChallanId && p.paymentStatus === 'Initiated'
    )
    if (existingInitiated) {
      return {
        success: false,
        error: `A demo payment session (${existingInitiated.transactionId}) is already initiated for this challan. Complete or resolve it before starting another.`,
      }
    }

    const expectedAmount = Number(challan.fineAmount ?? challan.amount)
    if (Number(amount) !== expectedAmount) {
      return {
        success: false,
        error: `Payment amount (₹${Number(amount).toLocaleString('en-IN')}) must exactly match the challan fine amount (₹${expectedAmount.toLocaleString('en-IN')}).`,
      }
    }

    const timestamp = formatCurrentTimeLabel()
    const paymentId = nextPaymentId(db.payments)
    const transactionId = nextTransactionId(db.payments)

    const paymentRecord = {
      id: paymentId,
      paymentId,
      transactionId,
      challanId: canonicalChallanId,
      challanNumber: challan.challanNumber || canonicalChallanId,
      ownerId: challan.ownerId,
      registrationNumber: challan.registrationNumber,
      amount: expectedAmount,
      paymentMethod,
      paymentStatus: 'Initiated',
      initiatedAt: timestamp,
      completedAt: null,
      failureReason: null,
      receiptNumber: null,
    }

    db.payments.unshift(paymentRecord)
    saveDbState(db)

    const usersMap = new Map(getAllDemoUsers().map((u) => [u.id, u]))
    return {
      success: true,
      isSimulation: true,
      data: enrichPayment(paymentRecord, usersMap, db),
      message: `Demo payment session ${transactionId} initiated. Choose a simulated outcome to complete the demonstration.`,
    }
  },

  /**
   * Completes an Initiated demo payment as Successful, generates a receipt number,
   * updates the linked E-Challan to Paid, and logs activity + citizen notification.
   */
  async completeDemoPayment(paymentId, actingUser) {
    await delay(200)
    if (!actingUser || actingUser.roleKey !== 'citizen') {
      return {
        success: false,
        error: 'Unauthorized: only the Citizen owner may complete this demo payment.',
      }
    }

    const db = loadDbState()
    const paymentIndex = db.payments.findIndex(
      (p) => p.paymentId === paymentId || p.id === paymentId
    )
    if (paymentIndex === -1) {
      return { success: false, error: 'Initiated payment session not found.' }
    }

    const payment = db.payments[paymentIndex]
    if (payment.ownerId !== actingUser.id) {
      return {
        success: false,
        error: 'Unauthorized: payment session belongs to a different account.',
      }
    }

    if (payment.paymentStatus === 'Successful') {
      return {
        success: false,
        error: 'This payment has already succeeded. Duplicate completion blocked.',
      }
    }

    if (payment.paymentStatus !== 'Initiated') {
      return {
        success: false,
        error: `Cannot complete a payment in '${payment.paymentStatus}' status.`,
      }
    }

    const challanIndex = db.challans.findIndex(
      (c) => (c.challanId || c.id) === payment.challanId
    )
    if (challanIndex === -1) {
      return { success: false, error: 'Linked E-Challan record not found.' }
    }

    const challan = db.challans[challanIndex]
    if (challan.ownerId !== actingUser.id) {
      return { success: false, error: 'Unauthorized challan ownership mismatch.' }
    }
    if (challan.status === 'Cancelled') {
      return {
        success: false,
        error: 'Cancelled E-Challans cannot be marked as Paid.',
      }
    }
    if (challan.status === 'Paid') {
      return {
        success: false,
        error: 'Linked E-Challan is already Paid. Duplicate payment blocked.',
      }
    }

    const duplicateSuccess = db.payments.some(
      (p, idx) =>
        idx !== paymentIndex &&
        p.challanId === payment.challanId &&
        p.paymentStatus === 'Successful'
    )
    if (duplicateSuccess) {
      return {
        success: false,
        error: 'Another successful payment already settled this E-Challan.',
      }
    }

    const expectedAmount = Number(challan.fineAmount ?? challan.amount)
    if (Number(payment.amount) !== expectedAmount) {
      return {
        success: false,
        error: 'Payment amount mismatch against E-Challan snapshot amount.',
      }
    }

    const timestamp = formatCurrentTimeLabel()
    const receiptNumber = nextReceiptNumber(db.payments)

    const updatedPayment = {
      ...payment,
      paymentStatus: 'Successful',
      completedAt: timestamp,
      failureReason: null,
      receiptNumber,
    }
    db.payments[paymentIndex] = updatedPayment

    db.challans[challanIndex] = {
      ...challan,
      status: 'Paid',
      paidAt: timestamp,
      paymentId: updatedPayment.paymentId,
      updatedAt: timestamp,
      history: [
        ...(challan.history || []),
        {
          action: 'Demo Payment Successful',
          actorId: actingUser.id,
          actorName: actingUser.fullName || 'Citizen',
          actorRole: 'Citizen',
          timestamp,
          note: `Settled via ${updatedPayment.paymentMethod} (${updatedPayment.transactionId}). Demo Receipt ${receiptNumber}.`,
        },
      ],
    }

    db.activities.unshift({
      id: `ACT-${Date.now()}`,
      actor: `${actingUser.fullName || 'Citizen'} (${actingUser.id})`,
      action: `Completed demo payment ${updatedPayment.transactionId} for E-Challan ${challan.challanNumber || challan.id} (₹${expectedAmount.toLocaleString('en-IN')})`,
      category: 'Demo Payment',
      timestamp,
    })

    db.notifications.unshift({
      id: `NTF-${Date.now()}`,
      targetRole: 'citizen',
      userId: actingUser.id,
      title: `Demo Payment Successful: ${challan.challanNumber || challan.id}`,
      message: `Simulated payment of ₹${expectedAmount.toLocaleString('en-IN')} via ${updatedPayment.paymentMethod} succeeded (Receipt ${receiptNumber}). Demo only — no real money transferred.`,
      timestamp: 'Just now',
      read: false,
      severity: 'success',
    })

    saveDbState(db)
    const usersMap = new Map(getAllDemoUsers().map((u) => [u.id, u]))
    const officersMap = new Map(db.officers.map((o) => [o.id, o]))

    return {
      success: true,
      isSimulation: true,
      data: {
        payment: enrichPayment(updatedPayment, usersMap, db),
        challan: enrichChallan(db.challans[challanIndex], usersMap, officersMap, db),
      },
      message: `Demo payment ${updatedPayment.transactionId} succeeded. Receipt ${receiptNumber} generated.`,
    }
  },

  /**
   * Records a simulated Failed payment outcome while keeping the linked E-Challan Pending Payment.
   */
  async failDemoPayment(paymentId, failureReason = '', actingUser) {
    await delay(180)
    if (!actingUser || actingUser.roleKey !== 'citizen') {
      return {
        success: false,
        error: 'Unauthorized: only the Citizen owner may update this demo payment session.',
      }
    }

    const db = loadDbState()
    const paymentIndex = db.payments.findIndex(
      (p) => p.paymentId === paymentId || p.id === paymentId
    )
    if (paymentIndex === -1) {
      return { success: false, error: 'Payment session not found.' }
    }

    const payment = db.payments[paymentIndex]
    if (payment.ownerId !== actingUser.id) {
      return {
        success: false,
        error: 'Unauthorized: payment session belongs to a different account.',
      }
    }

    if (payment.paymentStatus !== 'Initiated') {
      return {
        success: false,
        error: `Cannot mark a '${payment.paymentStatus}' payment as Failed.`,
      }
    }

    const cleanReason =
      String(failureReason || '').trim() ||
      `Simulated ${payment.paymentMethod} authorization declined (Demo Failure).`
    const timestamp = formatCurrentTimeLabel()

    const updatedPayment = {
      ...payment,
      paymentStatus: 'Failed',
      completedAt: timestamp,
      failureReason: cleanReason,
      receiptNumber: null,
    }
    db.payments[paymentIndex] = updatedPayment

    const challanIndex = db.challans.findIndex(
      (c) => (c.challanId || c.id) === payment.challanId
    )
    if (challanIndex !== -1) {
      const challan = db.challans[challanIndex]
      db.challans[challanIndex] = {
        ...challan,
        updatedAt: timestamp,
        history: [
          ...(challan.history || []),
          {
            action: 'Demo Payment Failed',
            actorId: actingUser.id,
            actorName: actingUser.fullName || 'Citizen',
            actorRole: 'Citizen',
            timestamp,
            note: `${cleanReason} (${updatedPayment.transactionId}). Challan remained ${challan.status}.`,
          },
        ],
      }
    }

    db.activities.unshift({
      id: `ACT-${Date.now()}`,
      actor: `${actingUser.fullName || 'Citizen'} (${actingUser.id})`,
      action: `Simulated demo payment ${updatedPayment.transactionId} failed for E-Challan ${payment.challanNumber || payment.challanId}: ${cleanReason}`,
      category: 'Demo Payment',
      timestamp,
    })

    db.notifications.unshift({
      id: `NTF-${Date.now()}`,
      targetRole: 'citizen',
      userId: actingUser.id,
      title: `Demo Payment Failed: ${payment.challanNumber || payment.challanId}`,
      message: `Simulated payment ${updatedPayment.transactionId} failed (${cleanReason}). Your E-Challan remains Pending Payment.`,
      timestamp: 'Just now',
      read: false,
      severity: 'warning',
    })

    saveDbState(db)
    const usersMap = new Map(getAllDemoUsers().map((u) => [u.id, u]))

    return {
      success: true,
      isSimulation: true,
      data: enrichPayment(updatedPayment, usersMap, db),
      message: `Demo payment ${updatedPayment.transactionId} recorded as Failed. E-Challan remains Pending Payment.`,
    }
  },

  /**
   * Builds a structured Digital Demonstration Receipt for a Successful demo payment.
   */
  async generateDemoReceipt(paymentIdOrChallanId, viewerUser = null) {
    await delay(100)
    const db = loadDbState()
    const payment = db.payments.find(
      (p) =>
        p.paymentId === paymentIdOrChallanId ||
        p.id === paymentIdOrChallanId ||
        p.transactionId === paymentIdOrChallanId ||
        (p.challanId === paymentIdOrChallanId && p.paymentStatus === 'Successful')
    )

    if (!payment) {
      return { success: false, error: 'Payment record not found.' }
    }

    if (viewerUser?.roleKey === 'citizen' && payment.ownerId !== viewerUser.id) {
      return {
        success: false,
        error: 'Unauthorized: you can only view receipts for your own demo payments.',
      }
    }

    if (payment.paymentStatus !== 'Successful' || !payment.receiptNumber) {
      return {
        success: false,
        error: 'Only Successful demo payments generate a payment receipt.',
      }
    }

    const usersMap = new Map(getAllDemoUsers().map((u) => [u.id, u]))
    const officersMap = new Map(db.officers.map((o) => [o.id, o]))
    const challan = db.challans.find(
      (c) => (c.challanId || c.id) === payment.challanId
    )
    const enrichedChallan = challan
      ? enrichChallan(challan, usersMap, officersMap, db)
      : null
    const owner = usersMap.get(payment.ownerId)

    return {
      success: true,
      isSimulation: true,
      data: {
        projectBrand: 'Smart Traffic Violation & Road Safety Management System',
        receiptNumber: payment.receiptNumber,
        transactionId: payment.transactionId,
        paymentId: payment.paymentId,
        challanId: payment.challanId,
        challanNumber:
          enrichedChallan?.challanNumber || payment.challanNumber || payment.challanId,
        violationId: enrichedChallan?.violationId || null,
        registrationNumber:
          enrichedChallan?.registrationNumber || payment.registrationNumber,
        ownerName: owner?.fullName || enrichedChallan?.ownerName || 'Citizen Owner',
        violationType: enrichedChallan?.violationType || 'Traffic Violation',
        location: enrichedChallan?.location || '',
        amountPaid: Number(payment.amount || 0),
        paymentMethod: payment.paymentMethod,
        paymentDate: payment.completedAt || payment.initiatedAt,
        transactionStatus: payment.paymentStatus,
        disclaimer:
          'DEMO RECEIPT — NOT VALID AS OFFICIAL GOVERNMENT PAYMENT PROOF',
      },
    }
  },

  /**
   * Derives Officer Dashboard metrics, queue slices, and issued challans.
   */
  async getOfficerDashboardData(userId) {
    await delay()
    const db = loadDbState()
    const usersMap = new Map(getAllDemoUsers().map((u) => [u.id, u]))
    const officersMap = new Map(db.officers.map((o) => [o.id, o]))

    const officerProfile =
      db.officers.find((o) => o.userId === userId) || db.officers[0]
    const officerId = officerProfile.id

    const assignedViolations = db.violations
      .filter((v) => v.assignedOfficerId === officerId)
      .map((v) => enrichViolation(v, usersMap, officersMap, db))

    const mySubmittedViolations = db.violations
      .filter((v) => v.createdByOfficerId === officerId)
      .map((v) => enrichViolation(v, usersMap, officersMap, db))

    const pendingReviews = assignedViolations.filter((v) =>
      ['Pending Review', 'Assigned', 'Under Review'].includes(v.reviewStatus)
    )
    const approvedCases = assignedViolations.filter((v) =>
      ['Approved', 'Challan Issued'].includes(v.reviewStatus)
    )
    const rejectedCases = assignedViolations.filter(
      (v) => v.reviewStatus === 'Rejected'
    )
    const approvedToday = approvedCases.filter((v) =>
      String(v.reviewedAt || '').startsWith(SERVICE_CONFIG.TODAY_DATE_PREFIX)
    )
    const recentlyProcessed = assignedViolations
      .filter((v) =>
        ['Approved', 'Rejected', 'Challan Issued'].includes(v.reviewStatus)
      )
      .sort((a, b) => String(b.reviewedAt || '').localeCompare(String(a.reviewedAt || '')))

    const violationsMap = new Map(
      db.violations.map((v) => [v.violationId || v.id, v])
    )
    const issuedChallans = db.challans
      .filter((c) => {
        const linkedViolation = violationsMap.get(c.violationId)
        return (
          c.issuedByOfficerId === officerId ||
          c.createdBy === officerId ||
          linkedViolation?.assignedOfficerId === officerId ||
          linkedViolation?.reviewedBy === officerId
        )
      })
      .map((c) => enrichChallan(c, usersMap, officersMap, db))

    return {
      officerProfile,
      metrics: {
        assignedCases: assignedViolations.length,
        pendingReviews: pendingReviews.length,
        approvedToday: approvedToday.length,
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
  },

  /**
   * Officer action: Saves review notes and marks an assigned violation Under Review.
   */
  async markViolationUnderReview(
    violationId,
    { reviewNotes = '', citizenNotes = '' } = {},
    actingUser
  ) {
    await delay(150)
    const db = loadDbState()
    const index = db.violations.findIndex(
      (v) => v.violationId === violationId || v.id === violationId
    )
    if (index === -1) {
      return { success: false, error: 'Violation record not found.' }
    }

    const target = db.violations[index]
    const actingOfficer = this._resolveActingOfficer(db, actingUser, target)
    if (!actingOfficer) {
      return { success: false, error: 'Authorized officer profile required.' }
    }
    if (target.assignedOfficerId !== actingOfficer.id) {
      return {
        success: false,
        error: 'Unauthorized: only the assigned officer can review this violation.',
      }
    }
    if (['Approved', 'Rejected', 'Challan Issued'].includes(target.reviewStatus)) {
      return {
        success: false,
        error: 'Cannot modify notes after case has been finalized.',
      }
    }

    const timestamp = formatCurrentTimeLabel()
    const cleanInternal = String(reviewNotes || '').trim()
    const cleanPublic = String(citizenNotes || '').trim()
    const noteSummary = cleanInternal || cleanPublic || 'Marked Under Review.'

    db.violations[index] = {
      ...target,
      reviewStatus: 'Under Review',
      reviewNotes: cleanInternal || target.reviewNotes,
      citizenNotes: cleanPublic || target.citizenNotes,
      reviewedBy: actingOfficer.id,
      updatedAt: timestamp,
      reviewHistory: [
        ...(target.reviewHistory || []),
        {
          action: 'Under Review',
          actorId: actingOfficer.id,
          actorName: actingOfficer.name,
          actorRole: 'Traffic Officer',
          timestamp,
          note: noteSummary,
          isInternal: Boolean(cleanInternal && !cleanPublic),
        },
      ],
    }

    saveDbState(db)
    const usersMap = new Map(getAllDemoUsers().map((u) => [u.id, u]))
    const officersMap = new Map(db.officers.map((o) => [o.id, o]))

    return {
      success: true,
      data: enrichViolation(db.violations[index], usersMap, officersMap, db),
      message: `Violation ${target.violationId} updated and marked Under Review.`,
    }
  },

  /**
   * Officer action: Approves an assigned violation and generates a Pending E-Challan
   * (without duplicates and without marking paid).
   */
  async approveViolation(
    violationId,
    { reviewNotes = '', citizenNotes = '' } = {},
    actingUser
  ) {
    return this._finalizeViolationReview({
      violationId,
      decision: 'Approved',
      reviewNotes,
      citizenNotes,
      actingUser,
    })
  },

  /**
   * Officer action: Rejects an assigned violation with a mandatory reason,
   * preserving evidence and review history.
   */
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
    return this._finalizeViolationReview({
      violationId,
      decision: 'Rejected',
      rejectionReason: cleanReason,
      reviewNotes: reviewNotes || cleanReason,
      citizenNotes: citizenNotes || cleanReason,
      actingUser,
    })
  },

  /**
   * Backward-compatible wrapper preserving Phase 2 callers.
   */
  async reviewViolation({
    violationId,
    decision,
    reviewNotes = '',
    citizenNotes = '',
    rejectionReason = '',
    officerId,
  }) {
    const db = loadDbState()
    const actingOfficer = db.officers.find((o) => o.id === officerId)
    const actingUser = actingOfficer
      ? { id: actingOfficer.userId, roleKey: 'officer', fullName: actingOfficer.name }
      : null

    if (decision === 'Rejected') {
      const reason = String(rejectionReason || reviewNotes || '').trim()
      if (!reason) {
        return {
          success: false,
          error: 'A mandatory rejection reason is required to reject a violation.',
        }
      }
      return this.rejectViolation(
        violationId,
        { rejectionReason: reason, reviewNotes: reason, citizenNotes },
        actingUser
      )
    }

    return this.approveViolation(
      violationId,
      { reviewNotes, citizenNotes },
      actingUser
    )
  },

  _resolveActingOfficer(db, actingUser, targetViolation) {
    if (actingUser?.roleKey === 'officer') {
      return (
        db.officers.find(
          (o) => o.userId === actingUser.id || o.id === actingUser.id
        ) || null
      )
    }
    if (!actingUser && targetViolation?.assignedOfficerId) {
      return (
        db.officers.find((o) => o.id === targetViolation.assignedOfficerId) || null
      )
    }
    return null
  },

  async _finalizeViolationReview({
    violationId,
    decision,
    rejectionReason = '',
    reviewNotes = '',
    citizenNotes = '',
    actingUser,
  }) {
    await delay(180)
    const db = loadDbState()
    const index = db.violations.findIndex(
      (v) => v.violationId === violationId || v.id === violationId
    )

    if (index === -1) {
      return { success: false, error: 'Violation record could not be found.' }
    }

    const target = db.violations[index]
    const actingOfficer = this._resolveActingOfficer(db, actingUser, target)

    if (!actingOfficer) {
      return {
        success: false,
        error: 'Only authorized Traffic Officers can review violation cases.',
      }
    }

    if (target.assignedOfficerId !== actingOfficer.id) {
      return {
        success: false,
        error:
          'Unauthorized: only the officer assigned to this case may approve or reject it.',
      }
    }

    if (
      target.createdByOfficerId &&
      target.createdByOfficerId === actingOfficer.id
    ) {
      return {
        success: false,
        error:
          'Conflict of interest rule: officers cannot approve or reject violation reports they submitted themselves.',
      }
    }

    if (['Approved', 'Rejected', 'Challan Issued'].includes(target.reviewStatus)) {
      return {
        success: false,
        error: `This violation has already been finalized (${target.reviewStatus}).`,
      }
    }

    const nextStatus = decision === 'Approved' ? 'Approved' : 'Rejected'
    const timestamp = formatCurrentTimeLabel()
    const finalNote =
      String(reviewNotes || '').trim() ||
      (nextStatus === 'Approved'
        ? 'Violation verified by assigned officer.'
        : rejectionReason)
    const publicNote =
      String(citizenNotes || '').trim() ||
      (nextStatus === 'Approved'
        ? 'Violation verified after official evidence review.'
        : rejectionReason)

    const updatedViolation = {
      ...target,
      reviewStatus: nextStatus,
      reviewNotes: finalNote,
      citizenNotes: publicNote,
      rejectionReason: nextStatus === 'Rejected' ? rejectionReason : '',
      reviewedBy: actingOfficer.id,
      reviewedAt: timestamp,
      updatedAt: timestamp,
      reviewHistory: [
        ...(target.reviewHistory || []),
        {
          action: nextStatus,
          actorId: actingOfficer.id,
          actorName: actingOfficer.name,
          actorRole: 'Traffic Officer',
          timestamp,
          note: publicNote,
          isInternal: false,
        },
      ],
    }

    db.violations[index] = updatedViolation

    let createdChallan = null

    if (nextStatus === 'Approved') {
      const generationResult = _createChallanForViolation(
        db,
        updatedViolation,
        actingOfficer,
        timestamp
      )
      if (generationResult.created) {
        createdChallan = generationResult.challan
      }
    }

    db.activities.unshift({
      id: `ACT-${Date.now()}`,
      actor: `${actingOfficer.name} (${actingOfficer.id})`,
      action:
        nextStatus === 'Approved'
          ? `Approved ${target.violationId} (${target.registrationNumber})${
              createdChallan
                ? ` and logged Pending Payment E-Challan ${createdChallan.challanNumber}`
                : ''
            }`
          : `Rejected ${target.violationId} (${target.registrationNumber}): ${rejectionReason}`,
      category: 'Violation Review',
      timestamp,
    })

    db.notifications.unshift({
      id: `NTF-${Date.now()}`,
      targetRole: 'citizen',
      userId: target.ownerId,
      title:
        nextStatus === 'Approved'
          ? `Violation Verified & Notice Issued: ${target.registrationNumber}`
          : `Violation Case Dismissed: ${target.registrationNumber}`,
      message:
        nextStatus === 'Approved'
          ? `Violation ${target.violationId} (${target.violationType}) was verified.${
              createdChallan
                ? ` Pending Payment E-Challan ${createdChallan.challanNumber} (₹${createdChallan.fineAmount}) issued.`
                : ''
            }`
          : `Violation ${target.violationId} was rejected. Reason: ${rejectionReason}`,
      timestamp: 'Just now',
      read: false,
      severity: nextStatus === 'Approved' ? 'warning' : 'info',
    })

    saveDbState(db)
    const usersMap = new Map(getAllDemoUsers().map((u) => [u.id, u]))
    const officersMap = new Map(db.officers.map((o) => [o.id, o]))

    return {
      success: true,
      data: {
        violation: enrichViolation(updatedViolation, usersMap, officersMap, db),
        createdChallan,
      },
      message:
        nextStatus === 'Approved'
          ? `Violation ${target.violationId} marked Approved.${
              createdChallan
                ? ` Pending Payment E-Challan ${createdChallan.challanNumber} created (₹${createdChallan.fineAmount}).`
                : ''
            }`
          : `Violation ${target.violationId} marked Rejected.`,
    }
  },

  /**
   * Derives Citizen Dashboard metrics, vehicles, challans, payments, and notifications.
   */
  async getCitizenDashboardData(userId) {
    await delay()
    const db = loadDbState()
    const usersMap = new Map(getAllDemoUsers().map((u) => [u.id, u]))
    const officersMap = new Map(db.officers.map((o) => [o.id, o]))
    const challans = db.challans
      .filter((c) => c.ownerId === userId)
      .map((c) => enrichChallan(c, usersMap, officersMap, db))

    const violations = db.violations
      .filter((v) => v.ownerId === userId)
      .map((v) =>
        sanitizeViolationForCitizen(enrichViolation(v, usersMap, officersMap, db))
      )

    const violationMetrics = {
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
    }

    const challanStats = computeChallanStats(
      db.challans.filter((c) => c.ownerId === userId),
      db.payments
    )

    const paymentHistory = db.payments
      .filter((p) => p.ownerId === userId)
      .map((p) => enrichPayment(p, usersMap, db))
    const notifications = db.notifications.filter(
      (n) => n.targetRole === 'citizen' && (n.userId === userId || n.userId === '*')
    )

    return {
      metrics: {
        registeredVehicles: vehicles.length,
        totalChallans: challanStats.totalChallans,
        pendingChallans: challanStats.pendingPaymentCount,
        paidChallans: challanStats.paidCount,
        cancelledChallans: challanStats.cancelledCount,
        outstandingFineAmount: challanStats.totalOutstandingAmount,
        totalPaidAmount: challanStats.totalCollectedAmount,
      },
      vehicles,
      violations,
      violationMetrics,
      challans,
      paymentHistory,
      notifications,
    }
  },

  /**
   * Returns notifications for the given role (and user ID when citizen).
   */
  async getNotifications(roleKey, userId) {
    await delay(100)
    const db = loadDbState()
    return db.notifications.filter((n) => {
      if (n.targetRole !== roleKey) return false
      if (roleKey === 'citizen') {
        return n.userId === userId || n.userId === '*'
      }
      return true
    })
  },

  async markNotificationRead(notificationId) {
    await delay(80)
    const db = loadDbState()
    db.notifications = db.notifications.map((n) =>
      n.id === notificationId ? { ...n, read: true } : n
    )
    saveDbState(db)
    return { success: true }
  },

  async markAllNotificationsRead(roleKey, userId) {
    await delay(100)
    const db = loadDbState()
    db.notifications = db.notifications.map((n) => {
      const matchesRole = n.targetRole === roleKey
      const matchesUser = roleKey !== 'citizen' || n.userId === userId || n.userId === '*'
      return matchesRole && matchesUser ? { ...n, read: true } : n
    })
    saveDbState(db)
    return { success: true }
  },
}
