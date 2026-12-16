import {
  createUserWithEmailAndPassword,
  getAuth,
  inMemoryPersistence,
  sendPasswordResetEmail,
  setPersistence,
  signOut,
} from 'firebase/auth'
import {
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore'
import {
  DEFAULT_DEPARTMENTS,
  DEFAULT_DESIGNATIONS,
  generateUniqueEmployeeId,
  hasPermission,
  resolveStaffRole,
  STAFF_ROLE_LABELS,
  STAFF_ROLE_PORTAL_MAP,
  STAFF_ROLES,
} from '../../../constants/rbacConstants.js'
import { getSecondaryProvisionerApp } from '../../../firebase/firebaseApp.js'
import { getFirebaseAuth, mapFirebaseAuthError } from '../../../firebase/firebaseAuth.js'
import {
  getFirebaseDb,
  mapFirestoreError,
  timestampToIsoDate,
  timestampToLabel,
} from '../../../firebase/firebaseFirestore.js'
import {
  buildReadableUserDocId,
  getActivityDocRef,
  getAttendanceCollection,
  getAttendanceDocRef,
  getDepartmentDocRef,
  getDepartmentsCollection,
  getDesignationDocRef,
  getDesignationsCollection,
  getGrievanceDocRef,
  getGrievancesCollection,
  getRoleAnchorRef,
  getRoleIndexDocRef,
  getStaffDutiesCollection,
  getStaffDutyDocRef,
  getUserDocRef,
  getUsersCollection,
  ROLE_DIRECTORIES,
} from '../../../firebase/firebasePaths.js'
import { getTodayIsoDate } from '../../../utils/dateUtils.js'
import {
  formatRoleLabel,
  formatStaffRoleLabel,
  getPermissionsForRole,
  normalizeRoleKey,
  normalizeStaffRole,
} from '../../../utils/roleUtils.js'
import { clearRegisteredSessionCaches } from '../../sessionCacheRegistry.js'

const ADMIN_API_PATH = '/api/admin-staff'

function requireDb() {
  const db = getFirebaseDb()
  if (!db) {
    throw new Error('Cloud Firestore is not initialized. Check Firebase configuration.')
  }
  return db
}

async function findUserSnap(db, uidOrDocId, roleDirs = ROLE_DIRECTORIES) {
  for (const dir of roleDirs) {
    const byUid = await getDocs(
      query(getUsersCollection(db, dir), where('uid', '==', uidOrDocId), limit(1))
    )
    if (!byUid.empty) return { dir, snap: byUid.docs[0] }
    const direct = await getDoc(getUserDocRef(db, dir, uidOrDocId))
    if (direct.exists()) return { dir, snap: direct }
  }
  return null
}

async function logAdminActivity(db, actorUser, action, targetId, targetType, description) {
  const actId = `ACT-GOV-${Date.now()}`
  await setDoc(getActivityDocRef(db, actId), {
    activityId: actId,
    actorId: actorUser?.uid || actorUser?.id || 'system',
    actorRole: normalizeRoleKey(actorUser?.roleKey || 'admin') || 'admin',
    actorName: actorUser?.fullName || actorUser?.name || 'Administrator',
    action: String(action || 'System Update').slice(0, 100),
    targetId: String(targetId || 'SYSTEM').slice(0, 64),
    targetType: String(targetType || 'Administration').slice(0, 80),
    description: String(description || action).slice(0, 500),
    createdAt: serverTimestamp(),
  })
}

async function callBackendAdminStaff(payload) {
  if (typeof window === 'undefined' || !/^https?:/i.test(window.location?.protocol || '')) {
    return { skipped: true, code: 'ADMIN_SDK_NOT_CONFIGURED' }
  }
  try {
    const auth = getFirebaseAuth()
    const idToken = await auth?.currentUser?.getIdToken?.()
    if (!idToken) {
      return { success: false, error: 'Active Firebase session token unavailable.' }
    }
    const res = await fetch(ADMIN_API_PATH, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(payload),
    })
    const data = await res.json().catch(() => ({}))
    if (res.status === 503 && data?.code === 'ADMIN_SDK_NOT_CONFIGURED') {
      return {
        skipped: true,
        code: 'ADMIN_SDK_NOT_CONFIGURED',
        error: data.error,
      }
    }
    if (res.status >= 500 && !data?.error) {
      return {
        skipped: true,
        code: 'ADMIN_BACKEND_UNAVAILABLE',
        error: `Admin backend returned HTTP ${res.status}.`,
      }
    }
    if (!res.ok) {
      return {
        success: false,
        error: data?.error || `Admin backend returned HTTP ${res.status}.`,
      }
    }
    return data
  } catch (err) {
    return {
      skipped: true,
      code: 'BACKEND_UNREACHABLE',
      error: err?.message || 'Admin backend unreachable.',
    }
  }
}

function mapStaffDoc(snap, roleKeyFallback = 'office') {
  const d = snap.data() || {}
  const roleKey = normalizeRoleKey(d.role || roleKeyFallback) || roleKeyFallback
  const staffRole = normalizeStaffRole(d.staffRole, roleKey)
  const rawStatus = String(d.accountStatus || 'active').toLowerCase()
  return {
    id: d.uid || snap.id,
    uid: d.uid || snap.id,
    profileDocId: d.docId || snap.id,
    employeeId: d.employeeId || '',
    name: d.name || d.email || 'Staff Member',
    fullName: d.name || d.email || 'Staff Member',
    email: d.email || '',
    phone: d.phone || '',
    role: formatRoleLabel(roleKey),
    roleKey,
    staffRole,
    staffRoleLabel: formatStaffRoleLabel(staffRole),
    permissions: getPermissionsForRole(staffRole),
    designation: d.designation || (roleKey === 'admin' ? 'System Administrator' : 'Traffic Police Officer'),
    department: d.department || (roleKey === 'admin' ? 'Command Administration' : 'Traffic Enforcement'),
    assignedZone: d.assignedZone || 'Zone A — MG Road & Central Corridor',
    badgeNumber: d.badgeNumber || `TRF-${String(snap.id).slice(0, 6).toUpperCase()}`,
    shift: d.shift || 'Morning',
    joiningDate: d.joiningDate || timestampToIsoDate(d.createdAt) || '',
    attendanceStatus: d.attendanceStatus || 'On Duty',
    availabilityStatus: d.availabilityStatus || null,
    availabilityUpdatedAt: d.availabilityUpdatedAt || null,
    availabilityNote: d.availabilityNote || '',
    activeEmergencyCount:
      typeof d.activeEmergencyCount === 'number' ? d.activeEmergencyCount : 0,
    maxEmergencyWorkload:
      typeof d.maxEmergencyWorkload === 'number' ? d.maxEmergencyWorkload : 2,
    currentLatitude:
      typeof d.currentLatitude === 'number' ? d.currentLatitude : null,
    currentLongitude:
      typeof d.currentLongitude === 'number' ? d.currentLongitude : null,
    dutySummary: d.dutySummary || '',
    statusReason: d.statusReason || '',
    accountStatus: rawStatus,
    status: rawStatus === 'active' ? 'Active' : rawStatus === 'suspended' ? 'Suspended' : 'Inactive',
    registrationDate: timestampToIsoDate(d.createdAt) || '',
    createdAt: timestampToLabel(d.createdAt) || '',
    removedAt: d.removedAt ? timestampToLabel(d.removedAt) : null,
  }
}

export const adminGovernanceService = {
  async checkAdminBackendStatus() {
    if (typeof window === 'undefined' || !/^https?:/i.test(window.location?.protocol || '')) {
      return { configured: false, provider: 'Firebase Admin SDK' }
    }
    try {
      const res = await fetch(ADMIN_API_PATH, { method: 'GET' })
      if (!res.ok) return { configured: false, provider: 'Firebase Admin SDK' }
      return await res.json()
    } catch {
      return { configured: false, provider: 'Firebase Admin SDK' }
    }
  },

  // =========================================================================
  // CITIZEN MANAGEMENT & GRIEVANCES
  // =========================================================================

  async getCitizens({ search = '', status = 'all' } = {}) {
    const db = requireDb()
    const snap = await getDocs(query(getUsersCollection(db, 'citizen'), limit(150)))
    const q = search.trim().toLowerCase()
    return snap.docs
      .map((s) => mapStaffDoc(s, 'citizen'))
      .filter((c) => {
        const mStatus =
          status === 'all' ||
          c.status === status ||
          c.accountStatus === status.toLowerCase()
        const mSearch =
          !q ||
          c.fullName.toLowerCase().includes(q) ||
          c.email.toLowerCase().includes(q) ||
          c.uid.toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q)
        return mStatus && mSearch
      })
  },

  async setCitizenAccountStatus(citizenUid, { accountStatus, reason }, adminUser) {
    if (!hasPermission(adminUser, 'citizens.suspend')) {
      return { success: false, error: 'Unauthorized: Missing Citizen account management permission.' }
    }
    const nextStatus = String(accountStatus || '').toLowerCase()
    const cleanReason = String(reason || '').trim()
    if (!['active', 'suspended', 'inactive'].includes(nextStatus)) {
      return { success: false, error: 'Invalid Citizen account status requested.' }
    }
    if (nextStatus !== 'active' && cleanReason.length < 5) {
      return { success: false, error: 'Provide at least 5 characters explaining account suspension.' }
    }

    const backendRes = await callBackendAdminStaff({
      action: 'setAccountStatus',
      targetUid: citizenUid,
      targetDir: 'citizen',
      accountStatus: nextStatus,
      reason: cleanReason,
    })
    if (!backendRes.skipped) {
      if (backendRes.success) clearRegisteredSessionCaches()
      return backendRes
    }

    try {
      const db = requireDb()
      const found = await findUserSnap(db, citizenUid, ['citizen'])
      if (!found) return { success: false, error: 'Citizen profile not found.' }
      await updateDoc(found.snap.ref, {
        accountStatus: nextStatus,
        statusReason: nextStatus === 'active' ? '' : cleanReason,
        updatedAt: serverTimestamp(),
      })
      await logAdminActivity(
        db,
        adminUser,
        nextStatus === 'active' ? 'Citizen Account Activated' : 'Citizen Account Suspended',
        citizenUid,
        'Citizen Management',
        `Updated Citizen ${found.snap.data()?.name || citizenUid} status to ${nextStatus}.${cleanReason ? ` Reason: ${cleanReason}` : ''}`
      ).catch(() => {})
      clearRegisteredSessionCaches()
      return {
        success: true,
        message: `Citizen account updated to ${nextStatus} in Firestore.`,
      }
    } catch (err) {
      return { success: false, error: mapFirestoreError(err, 'Unable to update Citizen status.') }
    }
  },

  async getGrievances(user, { type = 'all', status = 'all', search = '' } = {}) {
    const db = requireDb()
    const roleKey = normalizeRoleKey(user?.roleKey || 'citizen')
    let qRef = query(getGrievancesCollection(db), limit(150))
    if (roleKey === 'citizen') {
      qRef = query(
        getGrievancesCollection(db),
        where('ownerId', '==', user.uid || user.id),
        limit(100)
      )
    } else if (roleKey === 'office') {
      qRef = query(
        getGrievancesCollection(db),
        where('assignedOfficerId', '==', user.uid || user.id),
        limit(100)
      )
    }
    const snap = await getDocs(qRef)
    const q = search.trim().toLowerCase()
    return snap.docs
      .map((s) => {
        const d = s.data() || {}
        return {
          ...d,
          id: d.grievanceId || s.id,
          grievanceId: d.grievanceId || s.id,
          createdAt: timestampToLabel(d.createdAt) || '',
          updatedAt: timestampToLabel(d.updatedAt) || '',
          reviewedAt: d.reviewedAt ? timestampToLabel(d.reviewedAt) : null,
        }
      })
      .filter((g) => {
        const mType = type === 'all' || g.type === type
        const mStatus = status === 'all' || g.status === status
        const mSearch =
          !q ||
          g.grievanceId.toLowerCase().includes(q) ||
          String(g.subject || '').toLowerCase().includes(q) ||
          String(g.ownerName || '').toLowerCase().includes(q) ||
          String(g.category || '').toLowerCase().includes(q)
        return mType && mStatus && mSearch
      })
  },

  async createGrievance(
    { type = 'Complaint', category = 'Road Safety Complaint', subject, description, relatedRecordId = '', priority = 'Medium' },
    citizenUser
  ) {
    if (normalizeRoleKey(citizenUser?.roleKey) !== 'citizen') {
      return { success: false, error: 'Only registered Citizens can file complaints or grievances here.' }
    }
    const cleanSub = String(subject || '').trim()
    const cleanDesc = String(description || '').trim()
    if (cleanSub.length < 4 || cleanDesc.length < 15) {
      return { success: false, error: 'Provide a clear subject (min 4 chars) and detailed description (min 15 chars).' }
    }
    try {
      const db = requireDb()
      const grievanceId = `GRV-${Date.now().toString(36).toUpperCase()}`
      await setDoc(getGrievanceDocRef(db, grievanceId), {
        grievanceId,
        ownerId: citizenUser.uid || citizenUser.id,
        ownerName: citizenUser.fullName || citizenUser.email || 'Citizen',
        type: type === 'Grievance' ? 'Grievance' : 'Complaint',
        category,
        subject: cleanSub.slice(0, 140),
        description: cleanDesc.slice(0, 1200),
        relatedRecordId: String(relatedRecordId || '').trim().slice(0, 64),
        priority: ['Low', 'Medium', 'High'].includes(priority) ? priority : 'Medium',
        status: 'Submitted',
        assignedOfficerId: null,
        adminNotes: '',
        reviewedBy: null,
        reviewedAt: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
      return {
        success: true,
        data: { grievanceId },
        message: `${type} ${grievanceId} submitted for administrative review.`,
      }
    } catch (err) {
      return { success: false, error: mapFirestoreError(err, 'Could not file grievance.') }
    }
  },

  async updateGrievanceResolution(grievanceId, { status, adminNotes = '', assignedOfficerId = null }, actorUser) {
    const canResolve = hasPermission(actorUser, 'grievances.resolve')
    const canViewAssigned = hasPermission(actorUser, 'grievances.viewAssigned')
    if (!canResolve && !canViewAssigned) {
      return { success: false, error: 'Unauthorized to update complaint/grievance status.' }
    }
    try {
      const db = requireDb()
      const ref = getGrievanceDocRef(db, grievanceId)
      const updates = {
        status,
        adminNotes: String(adminNotes || '').trim().slice(0, 1000),
        updatedAt: serverTimestamp(),
      }
      if (canResolve) {
        updates.assignedOfficerId = assignedOfficerId || null
        updates.reviewedBy = actorUser.uid || actorUser.id
        updates.reviewedAt = serverTimestamp()
      }
      await updateDoc(ref, updates)
      await logAdminActivity(
        db,
        actorUser,
        'Complaint / Grievance Updated',
        grievanceId,
        'Citizen Management',
        `Updated ${grievanceId} to ${status}.`
      ).catch(() => {})
      return { success: true, message: `${grievanceId} updated to ${status}.` }
    } catch (err) {
      return { success: false, error: mapFirestoreError(err, 'Failed to update grievance.') }
    }
  },

  // =========================================================================
  // OFFICIAL MANAGEMENT, ONBOARDING, DEPARTMENTS, DUTIES & ATTENDANCE
  // =========================================================================

  async getStaffDirectory({ includeAdmins = false } = {}) {
    const db = requireDb()
    const dirs = includeAdmins ? ['office', 'admin'] : ['office']
    const snaps = await Promise.all(
      dirs.map((dir) => getDocs(query(getUsersCollection(db, dir), limit(150))))
    )
    return snaps.flatMap((snap, idx) =>
      snap.docs.map((s) => mapStaffDoc(s, dirs[idx]))
    )
  },

  async createEmployee(formValues, adminUser) {
    if (!hasPermission(adminUser, 'officials.create')) {
      return { success: false, error: 'Unauthorized: Admin permission required to onboard employees.' }
    }

    const cleanName = String(formValues.fullName || '').trim()
    const cleanEmail = String(formValues.email || '').trim().toLowerCase()
    const cleanPhone = String(formValues.phone || '').trim()
    const cleanDesignation = String(formValues.designation || '').trim()
    const cleanDepartment = String(formValues.department || '').trim()
    const cleanZone = String(formValues.assignedZone || '').trim()
    const cleanJoinDate = String(formValues.joiningDate || getTodayIsoDate()).trim()
    const cleanShift = String(formValues.shift || 'Morning').trim()
    const cleanBadge = String(formValues.badgeNumber || '').trim()
    const tempPassword = String(formValues.password || '')
    const staffRole = resolveStaffRole(formValues.staffRole || STAFF_ROLES.TRAFFIC_POLICE_OFFICER)
    const targetDir = STAFF_ROLE_PORTAL_MAP[staffRole] || 'office'

    const fieldErrors = {}
    if (cleanName.length < 2) fieldErrors.fullName = 'Full Name is required (min 2 chars).'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) fieldErrors.email = 'Valid Email Address is required.'
    if (cleanPhone.length < 6) fieldErrors.phone = 'Valid Phone Number is required.'
    if (cleanDesignation.length < 2) fieldErrors.designation = 'Designation is required.'
    if (cleanDepartment.length < 2) fieldErrors.department = 'Department is required.'
    if (cleanZone.length < 2) fieldErrors.assignedZone = 'Traffic Zone is required.'
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanJoinDate)) fieldErrors.joiningDate = 'Joining Date must be YYYY-MM-DD.'

    if (
      (staffRole === STAFF_ROLES.SUPER_ADMIN || staffRole === STAFF_ROLES.ADMIN) &&
      !hasPermission(adminUser, 'roles.assignAdmin')
    ) {
      fieldErrors.staffRole = 'Only Super Admin can create Admin or Super Admin accounts.'
    }

    if (Object.keys(fieldErrors).length > 0) {
      return {
        success: false,
        error: 'Please correct the highlighted Employee Onboarding fields.',
        fieldErrors,
      }
    }

    // 1. Primary path: Secure Backend with Firebase Admin SDK
    const backendResult = await callBackendAdminStaff({
      action: 'createEmployee',
      fullName: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      designation: cleanDesignation,
      department: cleanDepartment,
      assignedZone: cleanZone,
      joiningDate: cleanJoinDate,
      shift: cleanShift,
      badgeNumber: cleanBadge,
      staffRole,
      password: tempPassword,
    })

    if (!backendResult.skipped) {
      if (backendResult.success) clearRegisteredSessionCaches()
      return backendResult
    }

    // 2. Spark Fallback when Firebase Admin SDK server env vars are unconfigured
    if (targetDir === 'admin') {
      return {
        success: false,
        error:
          'Creating Admin or Super Admin accounts requires the Firebase Admin SDK backend (/api/admin-staff with FIREBASE_SERVICE_ACCOUNT_JSON).',
      }
    }
    if (tempPassword.length < 6) {
      return {
        success: false,
        fieldErrors: {
          password:
            'Enter a temporary setup password (min 6 chars) when Firebase Admin SDK service-account env vars are not configured on the server.',
        },
        error:
          'Firebase Admin SDK server credentials are not configured, so an Auth initial password (min 6 chars, stored ONLY in Firebase Auth—never in Firestore) is required.',
      }
    }

    let secondaryAuth = null
    try {
      const db = requireDb()
      const existingStaff = await this.getStaffDirectory({ includeAdmins: true })
      if (existingStaff.some((s) => s.email.toLowerCase() === cleanEmail)) {
        return { success: false, error: `An employee profile already exists for ${cleanEmail}.` }
      }
      const employeeId = generateUniqueEmployeeId(
        existingStaff.map((s) => s.employeeId),
        Number(cleanJoinDate.slice(0, 4)) || new Date().getFullYear()
      )

      const secondaryApp = getSecondaryProvisionerApp()
      if (!secondaryApp) return { success: false, error: 'Firebase client configuration missing.' }
      secondaryAuth = getAuth(secondaryApp)
      await setPersistence(secondaryAuth, inMemoryPersistence)
      const cred = await createUserWithEmailAndPassword(secondaryAuth, cleanEmail, tempPassword)
      const newUid = cred.user.uid

      const baseSlug = buildReadableUserDocId(cleanName, cleanEmail, newUid)
      const existingSlug = await getDoc(getUserDocRef(db, 'office', baseSlug))
      const profileDocId = existingSlug.exists()
        ? `${baseSlug.slice(0, 24)}-${newUid.slice(0, 4).toLowerCase()}`
        : baseSlug

      const resolvedBadge = cleanBadge || `TRF-${employeeId.slice(-4)}`
      const batch = writeBatch(db)
      batch.set(getRoleAnchorRef(db, 'office'), { role: 'office' }, { merge: true })
      batch.set(getUserDocRef(db, 'office', profileDocId), {
        docId: profileDocId,
        uid: newUid,
        employeeId,
        name: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        role: 'office',
        staffRole,
        designation: cleanDesignation,
        department: cleanDepartment,
        assignedZone: cleanZone,
        joiningDate: cleanJoinDate,
        badgeNumber: resolvedBadge,
        shift: cleanShift,
        attendanceStatus: 'On Duty',
        dutySummary: 'Newly onboarded',
        accountStatus: 'active',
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

      await logAdminActivity(
        db,
        adminUser,
        'Employee Created',
        employeeId,
        'Official Management',
        `Onboarded ${STAFF_ROLE_LABELS[staffRole]} ${cleanName} (${employeeId}) in ${cleanDepartment}.`
      ).catch(() => {})

      clearRegisteredSessionCaches()
      return {
        success: true,
        data: {
          uid: newUid,
          profileDocId,
          employeeId,
          fullName: cleanName,
          email: cleanEmail,
          phone: cleanPhone,
          role: 'office',
          staffRole,
          staffRoleLabel: STAFF_ROLE_LABELS[staffRole],
          designation: cleanDesignation,
          department: cleanDepartment,
          assignedZone: cleanZone,
          joiningDate: cleanJoinDate,
          shift: cleanShift,
          badgeNumber: resolvedBadge,
          passwordSetupLink: '',
          usedSparkFallback: true,
        },
        message: `Employee ${cleanName} (${employeeId}) created in Firebase Auth & Firestore (never stored plaintext password).`,
      }
    } catch (error) {
      return {
        success: false,
        error: error?.code?.startsWith('auth/')
          ? mapFirebaseAuthError(error)
          : mapFirestoreError(error, 'Failed to onboard employee.'),
      }
    } finally {
      if (secondaryAuth) await signOut(secondaryAuth).catch(() => {})
    }
  },

  async updateOfficialRecord(targetUid, updatesPayload, actorUser) {
    const canAdminManage = hasPermission(actorUser, 'officials.manage')
    const canDeptAssign = hasPermission(actorUser, 'duty.assign')
    if (!canAdminManage && !canDeptAssign) {
      return { success: false, error: 'Unauthorized: Missing staff assignment permission.' }
    }

    const backendRes = await callBackendAdminStaff({
      action: 'updateStaffAssignment',
      targetUid,
      ...updatesPayload,
    })
    if (!backendRes.skipped) {
      if (backendRes.success) clearRegisteredSessionCaches()
      return backendRes
    }

    try {
      const db = requireDb()
      const found = await findUserSnap(db, targetUid, ['office'])
      if (!found) return { success: false, error: 'Official record not found in users/office/users.' }

      const isDeptMgrOnly = !canAdminManage && canDeptAssign
      const payload = { updatedAt: serverTimestamp() }
      const allowedFields = isDeptMgrOnly
        ? ['assignedZone', 'shift', 'attendanceStatus', 'dutySummary']
        : [
            'assignedZone',
            'badgeNumber',
            'shift',
            'accountStatus',
            'staffRole',
            'employeeId',
            'designation',
            'department',
            'joiningDate',
            'attendanceStatus',
            'dutySummary',
          ]
      for (const key of allowedFields) {
        if (updatesPayload[key] !== undefined) {
          payload[key] =
            updatesPayload[key] === null ? null : String(updatesPayload[key]).trim()
        }
      }
      await updateDoc(found.snap.ref, payload)
      await logAdminActivity(
        db,
        actorUser,
        'Official Metadata Updated',
        found.snap.data()?.employeeId || targetUid,
        'Official Management',
        `Updated assignment fields for ${found.snap.data()?.name || targetUid}.`
      ).catch(() => {})
      clearRegisteredSessionCaches()
      return { success: true, message: 'Official assignment saved to Firestore.' }
    } catch (err) {
      return { success: false, error: mapFirestoreError(err, 'Failed to update Official profile.') }
    }
  },

  async setOfficialAccountStatus(targetUid, { accountStatus, reason, removeAccount = false }, adminUser) {
    if (!hasPermission(adminUser, 'officials.manage') && !hasPermission(adminUser, 'officials.suspend')) {
      return { success: false, error: 'Unauthorized: Admin permission required.' }
    }
    const nextStatus = String(accountStatus || '').toLowerCase()
    const cleanReason = String(reason || '').trim()
    if (nextStatus !== 'active' && cleanReason.length < 5) {
      return { success: false, error: 'Provide at least 5 characters explaining suspension or removal.' }
    }
    if (targetUid === (adminUser.uid || adminUser.id)) {
      return { success: false, error: 'You cannot suspend or remove your own active Admin account.' }
    }

    const backendRes = await callBackendAdminStaff({
      action: 'setAccountStatus',
      targetUid,
      accountStatus: nextStatus,
      reason: cleanReason,
      removeAccount,
    })
    if (!backendRes.skipped) {
      if (backendRes.success) clearRegisteredSessionCaches()
      return backendRes
    }

    try {
      const db = requireDb()
      const found = await findUserSnap(db, targetUid, ['office'])
      if (!found) {
        return {
          success: false,
          error:
            'Official not found under users/office/users (Admin/Super Admin status changes require the Firebase Admin SDK backend).',
        }
      }
      await updateDoc(found.snap.ref, {
        accountStatus: nextStatus,
        statusReason: nextStatus === 'active' ? '' : cleanReason,
        removedAt: removeAccount && nextStatus !== 'active' ? serverTimestamp() : null,
        updatedAt: serverTimestamp(),
      })
      await logAdminActivity(
        db,
        adminUser,
        removeAccount ? 'Official Deactivated / Removed' : `Official ${nextStatus}`,
        found.snap.data()?.employeeId || targetUid,
        'Official Management',
        `Set ${found.snap.data()?.name || targetUid} accountStatus=${nextStatus}. ${cleanReason}`
      ).catch(() => {})
      clearRegisteredSessionCaches()
      return {
        success: true,
        message: `Official status set to ${nextStatus} in Firestore (note: Firebase Auth session revocation requires Admin SDK server env vars).`,
      }
    } catch (err) {
      return { success: false, error: mapFirestoreError(err, 'Failed to update Official account status.') }
    }
  },

  async generateEmployeePasswordLink(email, adminUser) {
    if (!hasPermission(adminUser, 'officials.manage')) {
      return { success: false, error: 'Unauthorized: Admin access required.' }
    }
    const cleanEmail = String(email || '').trim().toLowerCase()
    if (!cleanEmail) {
      return { success: false, error: 'Employee email address is required.' }
    }
    const res = await callBackendAdminStaff({
      action: 'generatePasswordLink',
      email: cleanEmail,
    })
    if (res.skipped) {
      try {
        const auth = getFirebaseAuth()
        if (!auth) {
          return { success: false, error: 'Firebase Authentication is not initialized.' }
        }
        await sendPasswordResetEmail(auth, cleanEmail)
        return {
          success: true,
          data: { email: cleanEmail, emailSent: true, passwordSetupLink: '' },
          message: `Password setup/reset email sent to ${cleanEmail} via Firebase Auth.`,
        }
      } catch (err) {
        return {
          success: false,
          error: mapFirestoreError(
            err,
            'Unable to send Firebase password reset email. Verify the account email exists in Firebase Auth.'
          ),
        }
      }
    }
    return res
  },

  // Departments & Designations
  async getDepartments() {
    const byName = new Map(DEFAULT_DEPARTMENTS.map((d) => [d.name.toLowerCase(), { ...d, id: d.deptId, isDefaultCatalog: true }]))
    try {
      const db = requireDb()
      const snap = await getDocs(query(getDepartmentsCollection(db), limit(60)))
      const saved = snap.docs.map((s) => ({ id: s.id, ...s.data() }))
      for (const row of saved) {
        byName.set(String(row.name || '').toLowerCase(), { ...row, isDefaultCatalog: false })
      }
    } catch {
      // Fallback to built-in default department catalog when Firestore read is unavailable
    }
    return Array.from(byName.values())
  },

  async saveDepartment({ deptId, name, code, headName = '', description = '', status = 'Active' }, adminUser) {
    if (!hasPermission(adminUser, 'departments.manage')) {
      return { success: false, error: 'Unauthorized: Admin department permission required.' }
    }
    const cleanName = String(name || '').trim()
    const cleanCode = String(code || cleanName.slice(0, 6)).trim().toUpperCase()
    if (cleanName.length < 2) return { success: false, error: 'Department name must be at least 2 chars.' }
    try {
      const db = requireDb()
      const id = deptId || `DEPT-${Date.now().toString(36).toUpperCase()}`
      const ref = getDepartmentDocRef(db, id)
      const existing = await getDoc(ref)
      await setDoc(ref, {
        deptId: id,
        name: cleanName,
        code: cleanCode,
        headName: String(headName || '').trim(),
        description: String(description || '').trim(),
        status: status === 'Archived' ? 'Archived' : 'Active',
        createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
      return { success: true, message: `Department "${cleanName}" saved to Firestore.` }
    } catch (err) {
      return { success: false, error: mapFirestoreError(err, 'Unable to save department.') }
    }
  },

  async getDesignations() {
    const byTitle = new Map(DEFAULT_DESIGNATIONS.map((d) => [d.title.toLowerCase(), { ...d, id: d.designationId, isDefaultCatalog: true }]))
    try {
      const db = requireDb()
      const snap = await getDocs(query(getDesignationsCollection(db), limit(60)))
      const saved = snap.docs.map((s) => ({ id: s.id, ...s.data() }))
      for (const row of saved) {
        byTitle.set(String(row.title || '').toLowerCase(), { ...row, isDefaultCatalog: false })
      }
    } catch {
      // Fallback to built-in default designation catalog when Firestore read is unavailable
    }
    return Array.from(byTitle.values())
  },

  async saveDesignation({ designationId, title, defaultStaffRole, gradeLevel = 'L1', description = '', status = 'Active' }, adminUser) {
    if (!hasPermission(adminUser, 'designations.manage')) {
      return { success: false, error: 'Unauthorized: Admin designation permission required.' }
    }
    const cleanTitle = String(title || '').trim()
    if (cleanTitle.length < 2) return { success: false, error: 'Designation title must be at least 2 chars.' }
    try {
      const db = requireDb()
      const id = designationId || `DES-${Date.now().toString(36).toUpperCase()}`
      const ref = getDesignationDocRef(db, id)
      const existing = await getDoc(ref)
      await setDoc(ref, {
        designationId: id,
        title: cleanTitle,
        defaultStaffRole: resolveStaffRole(defaultStaffRole || STAFF_ROLES.TRAFFIC_POLICE_OFFICER),
        gradeLevel: String(gradeLevel || 'L1').trim().slice(0, 12),
        description: String(description || '').trim(),
        status: status === 'Archived' ? 'Archived' : 'Active',
        createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
      return { success: true, message: `Designation "${cleanTitle}" saved to Firestore.` }
    } catch (err) {
      return { success: false, error: mapFirestoreError(err, 'Unable to save designation.') }
    }
  },

  // Duty Assignment & Attendance
  async getStaffDuties(user) {
    const db = requireDb()
    const canViewAll = hasPermission(user, 'duty.assign') || hasPermission(user, 'admin.portal')
    const qRef = canViewAll
      ? query(getStaffDutiesCollection(db), limit(150))
      : query(
          getStaffDutiesCollection(db),
          where('officerUid', '==', user.uid || user.id),
          limit(100)
        )
    const snap = await getDocs(qRef)
    return snap.docs.map((s) => {
      const d = s.data() || {}
      return {
        ...d,
        id: d.dutyId || s.id,
        dutyId: d.dutyId || s.id,
        createdAt: timestampToLabel(d.createdAt) || '',
        updatedAt: timestampToLabel(d.updatedAt) || '',
      }
    })
  },

  async createStaffDuty(
    { officerUid, officerName, employeeId = '', department = '', assignedZone, junctionId = null, junctionName = '', dutyType = 'Patrol', dutyDate, shift = 'Morning', notes = '' },
    actorUser
  ) {
    if (!hasPermission(actorUser, 'duty.assign')) {
      return { success: false, error: 'Unauthorized: Admin or Department Manager required to assign duties.' }
    }
    if (!officerUid || !assignedZone || !dutyDate) {
      return { success: false, error: 'Officer, Traffic Zone, and Duty Date are required.' }
    }
    try {
      const db = requireDb()
      const dutyId = `DUTY-${Date.now().toString(36).toUpperCase()}`
      await setDoc(getStaffDutyDocRef(db, dutyId), {
        dutyId,
        officerUid,
        officerName: officerName || 'Traffic Official',
        employeeId: employeeId || '',
        department: department || 'Traffic Enforcement',
        assignedZone,
        junctionId: junctionId || null,
        junctionName: junctionName || assignedZone,
        dutyType,
        dutyDate,
        shift,
        status: 'Scheduled',
        notes: String(notes || '').trim().slice(0, 400),
        assignedBy: actorUser.uid || actorUser.id,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
      return { success: true, message: `Duty ${dutyId} assigned to ${officerName}.` }
    } catch (err) {
      return { success: false, error: mapFirestoreError(err, 'Failed to create duty assignment.') }
    }
  },

  async updateStaffDutyStatus(dutyId, { status, notes }, actorUser) {
    try {
      const db = requireDb()
      const ref = getStaffDutyDocRef(db, dutyId)
      const updates = {
        status,
        updatedAt: serverTimestamp(),
      }
      if (notes !== undefined) updates.notes = String(notes).trim().slice(0, 400)
      await updateDoc(ref, updates)
      await logAdminActivity(
        db,
        actorUser,
        'Duty Status Updated',
        dutyId,
        'Official Management',
        `Duty ${dutyId} updated to ${status}.`
      ).catch(() => {})
      return { success: true, message: `Duty ${dutyId} updated to ${status}.` }
    } catch (err) {
      return { success: false, error: mapFirestoreError(err, 'Failed to update duty status.') }
    }
  },

  async getAttendanceRecords(user) {
    const db = requireDb()
    const canViewAll = hasPermission(user, 'attendance.manage') || hasPermission(user, 'admin.portal')
    const qRef = canViewAll
      ? query(getAttendanceCollection(db), limit(150))
      : query(
          getAttendanceCollection(db),
          where('officerUid', '==', user.uid || user.id),
          limit(100)
        )
    const snap = await getDocs(qRef)
    return snap.docs.map((s) => {
      const d = s.data() || {}
      return {
        ...d,
        id: d.attendanceId || s.id,
        attendanceId: d.attendanceId || s.id,
        updatedAt: timestampToLabel(d.updatedAt) || '',
      }
    })
  },

  async recordAttendance(
    { officerUid, officerName, employeeId = '', department = '', assignedZone = '', date = getTodayIsoDate(), shift = 'Morning', status = 'On Duty', checkInTime = '', notes = '' },
    actorUser
  ) {
    const isSelf = officerUid === (actorUser?.uid || actorUser?.id)
    if (!hasPermission(actorUser, 'attendance.manage') && !(isSelf && hasPermission(actorUser, 'attendance.markSelf'))) {
      return { success: false, error: 'Unauthorized to record attendance for another officer.' }
    }
    try {
      const db = requireDb()
      const attendanceId = `ATT-${String(officerUid).slice(0, 12)}-${date}`
      const ref = getAttendanceDocRef(db, attendanceId)
      const existing = await getDoc(ref)
      await setDoc(ref, {
        attendanceId,
        officerUid,
        officerName: officerName || actorUser?.fullName || 'Official',
        employeeId: employeeId || '',
        department: department || 'Traffic Enforcement',
        assignedZone: assignedZone || 'Zone A — MG Road & Central Corridor',
        date,
        shift,
        status,
        checkInTime: checkInTime || new Date().toTimeString().slice(0, 5),
        notes: String(notes || '').trim().slice(0, 300),
        recordedBy: actorUser.uid || actorUser.id,
        createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
        updatedAt: serverTimestamp(),
      })

      // Sync latest attendanceStatus onto officer doc when authorized
      const found = await findUserSnap(db, officerUid, ['office'])
      if (found) {
        await updateDoc(found.snap.ref, {
          attendanceStatus: status,
          updatedAt: serverTimestamp(),
        }).catch(() => {})
      }

      return { success: true, message: `Attendance recorded: ${officerName} -> ${status} (${date}).` }
    } catch (err) {
      return { success: false, error: mapFirestoreError(err, 'Failed to record attendance.') }
    }
  },
}
