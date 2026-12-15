import { cert, getApps, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'
import {
  generateUniqueEmployeeId,
  getPermissionsForStaffRole,
  hasPermission,
  resolveStaffRole,
  STAFF_ROLE_LABELS,
  STAFF_ROLE_PORTAL_MAP,
  STAFF_ROLES,
} from '../src/constants/rbacConstants.js'

const ADMIN_APP_NAME = 'stms-backend-admin'

function parseServiceAccountFromEnv(envSource = process.env) {
  const jsonRaw = String(envSource.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim()
  if (jsonRaw) {
    try {
      const parsed = JSON.parse(jsonRaw)
      if (parsed.project_id && parsed.client_email && parsed.private_key) {
        return {
          projectId: parsed.project_id,
          clientEmail: parsed.client_email,
          privateKey: String(parsed.private_key).replace(/\\n/g, '\n'),
        }
      }
    } catch {
      return null
    }
  }

  const projectId = String(envSource.FIREBASE_PROJECT_ID || '').trim()
  const clientEmail = String(envSource.FIREBASE_CLIENT_EMAIL || '').trim()
  const privateKey = String(envSource.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n').trim()
  if (projectId && clientEmail && privateKey) {
    return { projectId, clientEmail, privateKey }
  }
  return null
}

export function getFirebaseAdminDiagnostic(envSource = process.env) {
  const jsonRaw = String(envSource.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim()
  const hasProjectId = Boolean(String(envSource.FIREBASE_PROJECT_ID || '').trim())
  const hasClientEmail = Boolean(String(envSource.FIREBASE_CLIENT_EMAIL || '').trim())
  const hasPrivateKey = Boolean(String(envSource.FIREBASE_PRIVATE_KEY || '').trim())

  if (jsonRaw) {
    try {
      const parsed = JSON.parse(jsonRaw)
      if (parsed.project_id && parsed.client_email && parsed.private_key) {
        return { configured: true, method: 'FIREBASE_SERVICE_ACCOUNT_JSON', error: null }
      }
      return {
        configured: false,
        method: 'FIREBASE_SERVICE_ACCOUNT_JSON',
        error: 'FIREBASE_SERVICE_ACCOUNT_JSON is missing project_id, client_email, or private_key.',
      }
    } catch {
      return {
        configured: false,
        method: 'FIREBASE_SERVICE_ACCOUNT_JSON',
        error: 'FIREBASE_SERVICE_ACCOUNT_JSON is not valid JSON.',
      }
    }
  }

  if (hasProjectId && hasClientEmail && hasPrivateKey) {
    return { configured: true, method: 'split_env_vars', error: null }
  }

  const missing = []
  if (!hasProjectId) missing.push('FIREBASE_PROJECT_ID')
  if (!hasClientEmail) missing.push('FIREBASE_CLIENT_EMAIL')
  if (!hasPrivateKey) missing.push('FIREBASE_PRIVATE_KEY')
  return {
    configured: false,
    method: 'none',
    error: `Missing server credentials: set FIREBASE_SERVICE_ACCOUNT_JSON or (${missing.join(', ')}).`,
  }
}

export function isFirebaseAdminConfigured(envSource = process.env) {
  return Boolean(parseServiceAccountFromEnv(envSource))
}

export function getSharedAdminServices(envSource = process.env, appName = ADMIN_APP_NAME) {
  const serviceAccount = parseServiceAccountFromEnv(envSource)
  if (!serviceAccount) return null

  const existing = getApps().find((a) => a.name === appName)
  const app =
    existing ||
    initializeApp(
      {
        credential: cert(serviceAccount),
        projectId: serviceAccount.projectId,
      },
      appName
    )

  return {
    app,
    auth: getAuth(app),
    db: getFirestore(app),
  }
}

function getAdminServices(envSource = process.env) {
  return getSharedAdminServices(envSource, ADMIN_APP_NAME)
}

function buildSlug(name, email, uid) {
  const prefix = String(email || '').split('@')[0] || ''
  const raw = String(name || prefix || uid || 'emp')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28)
  return raw || `emp-${String(uid || '').slice(0, 6).toLowerCase()}`
}

async function resolveCallerContext(adminDb, callerUid) {
  const indexSnap = await adminDb.collection('roleIndex').doc(callerUid).get()
  if (!indexSnap.exists) return null
  const idx = indexSnap.data() || {}
  const roleDir = idx.role
  const profileDocId = idx.profileDocId
  if (!roleDir || !profileDocId) return null

  const profileSnap = await adminDb
    .collection('users')
    .doc(roleDir)
    .collection('users')
    .doc(profileDocId)
    .get()
  if (!profileSnap.exists) return null

  const profile = profileSnap.data() || {}
  if (profile.accountStatus !== 'active' || profile.uid !== callerUid) return null

  const staffRole = resolveStaffRole({
    staffRole: profile.staffRole,
    roleKey: roleDir,
  })
  return {
    uid: callerUid,
    roleDir,
    profileDocId,
    name: profile.name || profile.email || callerUid,
    staffRole,
    department: profile.department || '',
    permissions: getPermissionsForStaffRole(staffRole),
  }
}


/**
 * Verifies an authenticated, active staff account for protected ANPR scans.
 * Citizens and unprovisioned/inactive accounts are intentionally denied.
 */
export async function verifyAnprStaffToken(idToken, envSource = process.env) {
  const token = String(idToken || '').trim()
  if (!token) return { authorized: false, status: 401 }

  try {
    const services = getAdminServices(envSource)
    if (!services) return { authorized: false, status: 503 }
    const decoded = await services.auth.verifyIdToken(token, true)
    const caller = await resolveCallerContext(services.db, decoded.uid)
    if (!caller || !['office', 'admin'].includes(caller.roleDir)) {
      return { authorized: false, status: 403 }
    }
    return { authorized: true, caller }
  } catch {
    return { authorized: false, status: 401 }
  }
}

async function findTargetUserDoc(adminDb, targetUidOrDocId, targetDirectoryHint = '') {
  const dirs = targetDirectoryHint
    ? [targetDirectoryHint, 'office', 'citizen', 'admin'].filter(
        (v, idx, arr) => arr.indexOf(v) === idx
      )
    : ['office', 'citizen', 'admin']

  for (const dir of dirs) {
    const col = adminDb.collection('users').doc(dir).collection('users')
    const byUid = await col.where('uid', '==', targetUidOrDocId).limit(1).get()
    if (!byUid.empty) {
      return { dir, snap: byUid.docs[0] }
    }
    const byDoc = await col.doc(targetUidOrDocId).get()
    if (byDoc.exists) {
      return { dir, snap: byDoc }
    }
  }
  return null
}

async function logAdminAudit(adminDb, caller, action, targetId, targetType, description) {
  const actId = `ACT-ADM-${Date.now()}`
  await adminDb
    .collection('users')
    .doc('admin')
    .collection('activities')
    .doc(actId)
    .set({
      activityId: actId,
      actorId: caller.uid,
      actorRole: caller.roleDir,
      actorName: `${caller.name} (${STAFF_ROLE_LABELS[caller.staffRole] || caller.staffRole})`,
      action,
      targetId: String(targetId || '').slice(0, 64),
      targetType: String(targetType || '').slice(0, 80),
      description: String(description || '').slice(0, 500),
      createdAt: FieldValue.serverTimestamp(),
    })
}

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(payload))
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') return req.body
  const chunks = []
  let bytes = 0
  for await (const chunk of req) {
    bytes += chunk.length
    if (bytes > 256 * 1024) {
      throw new Error('Request payload exceeds 256 KB limit.')
    }
    chunks.push(chunk)
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim()
  return raw ? JSON.parse(raw) : {}
}

export async function handleAdminStaffRequest(req, res, envSource = process.env) {
  if (req.method === 'GET') {
    return sendJson(res, 200, {
      configured: isFirebaseAdminConfigured(envSource),
      provider: 'Firebase Admin SDK',
    })
  }

  if (req.method !== 'POST') {
    return sendJson(res, 405, {
      success: false,
      error: 'Method not allowed. Use POST with Firebase ID Token.',
    })
  }

  const services = getAdminServices(envSource)
  if (!services) {
    return sendJson(res, 503, {
      success: false,
      code: 'ADMIN_SDK_NOT_CONFIGURED',
      error:
        'Firebase Admin SDK credentials (FIREBASE_SERVICE_ACCOUNT_JSON or FIREBASE_PROJECT_ID / FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY) are not configured on the server.',
    })
  }

  const authHeader = String(req.headers?.authorization || '')
  const idToken = authHeader.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : ''
  if (!idToken) {
    return sendJson(res, 401, {
      success: false,
      error: 'Missing Firebase Authentication Bearer token.',
    })
  }

  try {
    const decoded = await services.auth.verifyIdToken(idToken, true)
    const caller = await resolveCallerContext(services.db, decoded.uid)
    if (!caller) {
      return sendJson(res, 403, {
        success: false,
        error: 'Caller profile is inactive or unprovisioned in Firestore.',
      })
    }

    const body = await readJsonBody(req)
    const action = String(body.action || '').trim()

    if (action === 'createEmployee') {
      if (!hasPermission(caller, 'officials.create')) {
        return sendJson(res, 403, {
          success: false,
          error: 'Forbidden: Admin or Super Admin permission required to create employees.',
        })
      }

      const fullName = String(body.fullName || '').trim()
      const email = String(body.email || '').trim().toLowerCase()
      const phone = String(body.phone || '').trim()
      const designation = String(body.designation || '').trim()
      const department = String(body.department || '').trim()
      const assignedZone = String(body.assignedZone || '').trim()
      const joiningDate = String(body.joiningDate || '').trim()
      const shift = String(body.shift || 'Morning').trim()
      const badgeNumber = String(body.badgeNumber || '').trim()
      const tempPassword = String(body.password || '')
      const targetStaffRole = resolveStaffRole(body.staffRole || STAFF_ROLES.TRAFFIC_POLICE_OFFICER)
      const targetPortalDir = STAFF_ROLE_PORTAL_MAP[targetStaffRole] || 'office'

      if (
        (targetStaffRole === STAFF_ROLES.SUPER_ADMIN || targetStaffRole === STAFF_ROLES.ADMIN) &&
        !hasPermission(caller, 'roles.assignAdmin')
      ) {
        return sendJson(res, 403, {
          success: false,
          error: 'Only Super Admin may provision Admin or Super Admin accounts.',
        })
      }

      if (
        fullName.length < 2 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        phone.length < 6 ||
        designation.length < 2 ||
        department.length < 2 ||
        assignedZone.length < 2 ||
        !/^\d{4}-\d{2}-\d{2}$/.test(joiningDate)
      ) {
        return sendJson(res, 400, {
          success: false,
          error:
            'Full Name, valid Email, Phone, Designation, Department, Traffic Zone, and Joining Date (YYYY-MM-DD) are required.',
        })
      }

      if (tempPassword && tempPassword.length < 6) {
        return sendJson(res, 400, {
          success: false,
          error: 'Temporary password must be at least 6 characters when supplied.',
        })
      }

      // Check existing email in Firebase Auth / Firestore
      const existingOfficeSnap = await services.db
        .collection('users')
        .doc('office')
        .collection('users')
        .get()
      const existingAdminSnap = await services.db
        .collection('users')
        .doc('admin')
        .collection('users')
        .get()

      const existingIds = []
      for (const d of [...existingOfficeSnap.docs, ...existingAdminSnap.docs]) {
        const data = d.data() || {}
        if (String(data.email || '').toLowerCase() === email) {
          return sendJson(res, 409, {
            success: false,
            error: `An employee profile already exists for ${email}.`,
          })
        }
        if (data.employeeId) existingIds.push(data.employeeId)
      }

      const employeeId = generateUniqueEmployeeId(
        existingIds,
        Number(joiningDate.slice(0, 4)) || new Date().getFullYear()
      )

      const authRecord = await services.auth.createUser({
        email,
        displayName: fullName,
        emailVerified: false,
        disabled: false,
        ...(tempPassword ? { password: tempPassword } : {}),
      })

      const permissions = getPermissionsForStaffRole(targetStaffRole)
      await services.auth.setCustomUserClaims(authRecord.uid, {
        role: targetPortalDir,
        staffRole: targetStaffRole,
        employeeId,
        department,
      })

      let passwordSetupLink = ''
      try {
        passwordSetupLink = await services.auth.generatePasswordResetLink(email)
      } catch {
        passwordSetupLink = ''
      }

      const baseSlug = buildSlug(fullName, email, authRecord.uid)
      const targetUsersCol = services.db
        .collection('users')
        .doc(targetPortalDir)
        .collection('users')
      const existingSlug = await targetUsersCol.doc(baseSlug).get()
      const profileDocId = existingSlug.exists
        ? `${baseSlug.slice(0, 24)}-${authRecord.uid.slice(0, 4).toLowerCase()}`
        : baseSlug

      const batch = services.db.batch()
      batch.set(
        services.db.collection('users').doc(targetPortalDir),
        { role: targetPortalDir },
        { merge: true }
      )
      batch.set(targetUsersCol.doc(profileDocId), {
        docId: profileDocId,
        uid: authRecord.uid,
        employeeId,
        name: fullName,
        email,
        phone,
        role: targetPortalDir,
        staffRole: targetStaffRole,
        designation,
        department,
        assignedZone,
        joiningDate,
        badgeNumber:
          badgeNumber || `TRF-${employeeId.slice(-4)}`,
        shift,
        attendanceStatus: 'On Duty',
        dutySummary: 'Newly onboarded',
        accountStatus: 'active',
        address: '',
        emailVerified: false,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      })
      batch.set(services.db.collection('roleIndex').doc(authRecord.uid), {
        uid: authRecord.uid,
        role: targetPortalDir,
        profileDocId,
        createdAt: FieldValue.serverTimestamp(),
      })
      await batch.commit()

      await logAdminAudit(
        services.db,
        caller,
        'Employee Created (Admin SDK)',
        employeeId,
        'Official Management',
        `Created ${STAFF_ROLE_LABELS[targetStaffRole]} ${fullName} (${email}, ${employeeId}) in ${department} / ${assignedZone}.`
      )

      return sendJson(res, 200, {
        success: true,
        data: {
          uid: authRecord.uid,
          profileDocId,
          employeeId,
          fullName,
          email,
          phone,
          role: targetPortalDir,
          staffRole: targetStaffRole,
          staffRoleLabel: STAFF_ROLE_LABELS[targetStaffRole],
          designation,
          department,
          assignedZone,
          joiningDate,
          shift,
          badgeNumber: badgeNumber || `TRF-${employeeId.slice(-4)}`,
          permissions,
          passwordSetupLink,
        },
        message: `Employee ${fullName} (${employeeId}) provisioned via Firebase Admin SDK.`,
      })
    }

    if (action === 'setAccountStatus') {
      const targetUid = String(body.targetUid || '').trim()
      const targetDirHint = String(body.targetDir || '').trim()
      const nextStatus = String(body.accountStatus || '').trim().toLowerCase()
      const reason = String(body.reason || '').trim()
      const removeAccount = Boolean(body.removeAccount)

      if (!targetUid || !['active', 'suspended', 'inactive'].includes(nextStatus)) {
        return sendJson(res, 400, {
          success: false,
          error: 'Valid targetUid and accountStatus (active, suspended, inactive) are required.',
        })
      }
      if (targetUid === caller.uid) {
        return sendJson(res, 400, {
          success: false,
          error: 'Administrators cannot suspend or remove their own active session.',
        })
      }
      if (nextStatus !== 'active' && reason.length < 5) {
        return sendJson(res, 400, {
          success: false,
          error: 'A clear rationale (at least 5 characters) is required when suspending or removing an account.',
        })
      }

      const found = await findTargetUserDoc(services.db, targetUid, targetDirHint)
      if (!found) {
        return sendJson(res, 404, {
          success: false,
          error: 'Target user document not found in Firestore.',
        })
      }

      const targetData = found.snap.data() || {}
      const targetStaffRole = resolveStaffRole({
        staffRole: targetData.staffRole,
        roleKey: found.dir,
      })

      if (found.dir === 'citizen') {
        if (!hasPermission(caller, 'citizens.suspend')) {
          return sendJson(res, 403, {
            success: false,
            error: 'Forbidden: Missing citizen account status permission.',
          })
        }
      } else if (found.dir === 'admin' || targetStaffRole === STAFF_ROLES.SUPER_ADMIN) {
        if (!hasPermission(caller, 'roles.assignAdmin')) {
          return sendJson(res, 403, {
            success: false,
            error: 'Forbidden: Only Super Admin can manage Admin or Super Admin accounts.',
          })
        }
      } else if (removeAccount && !hasPermission(caller, 'officials.remove')) {
        return sendJson(res, 403, {
          success: false,
          error: 'Forbidden: Missing permission to remove official accounts.',
        })
      } else if (!hasPermission(caller, 'officials.manage') && !hasPermission(caller, 'officials.suspend')) {
        return sendJson(res, 403, {
          success: false,
          error: 'Forbidden: Missing official management permission.',
        })
      }

      const authUid = targetData.uid || targetUid
      await services.auth.updateUser(authUid, { disabled: nextStatus !== 'active' })
      if (nextStatus !== 'active') {
        await services.auth.revokeRefreshTokens(authUid).catch(() => {})
      }

      await found.snap.ref.update({
        accountStatus: nextStatus,
        statusReason: nextStatus === 'active' ? '' : reason,
        removedAt: removeAccount && nextStatus !== 'active' ? FieldValue.serverTimestamp() : null,
        updatedAt: FieldValue.serverTimestamp(),
      })

      await logAdminAudit(
        services.db,
        caller,
        removeAccount
          ? 'Official Account Removed'
          : nextStatus === 'active'
            ? 'Account Activated'
            : 'Account Suspended',
        authUid,
        found.dir === 'citizen' ? 'Citizen Management' : 'Official Management',
        `Set ${targetData.name || authUid} (${found.dir}) status to ${nextStatus}.${reason ? ` Reason: ${reason}` : ''}`
      )

      return sendJson(res, 200, {
        success: true,
        data: { uid: authUid, accountStatus: nextStatus },
        message: `Account status updated to ${nextStatus} and synced with Firebase Authentication.`,
      })
    }

    if (action === 'updateStaffAssignment') {
      const targetUid = String(body.targetUid || '').trim()
      const found = await findTargetUserDoc(services.db, targetUid, 'office')
      if (!found) {
        return sendJson(res, 404, { success: false, error: 'Official record not found.' })
      }

      const targetData = found.snap.data() || {}
      const requestedStaffRole = body.staffRole
        ? resolveStaffRole(body.staffRole)
        : resolveStaffRole({ staffRole: targetData.staffRole, roleKey: found.dir })

      if (
        (requestedStaffRole === STAFF_ROLES.ADMIN ||
          requestedStaffRole === STAFF_ROLES.SUPER_ADMIN ||
          found.dir === 'admin') &&
        !hasPermission(caller, 'roles.assignAdmin')
      ) {
        return sendJson(res, 403, {
          success: false,
          error: 'Only Super Admin may assign Admin or Super Admin roles.',
        })
      }

      const isDeptMgr = caller.staffRole === STAFF_ROLES.DEPARTMENT_MANAGER
      if (!hasPermission(caller, 'officials.manage') && !(isDeptMgr && hasPermission(caller, 'duty.assign'))) {
        return sendJson(res, 403, {
          success: false,
          error: 'Forbidden: Missing staff assignment permission.',
        })
      }

      const updates = {
        updatedAt: FieldValue.serverTimestamp(),
      }
      if (body.assignedZone !== undefined) updates.assignedZone = String(body.assignedZone).trim()
      if (body.shift !== undefined) updates.shift = String(body.shift).trim()
      if (body.attendanceStatus !== undefined) updates.attendanceStatus = String(body.attendanceStatus).trim()
      if (body.dutySummary !== undefined) updates.dutySummary = String(body.dutySummary).trim()

      if (!isDeptMgr) {
        if (body.designation !== undefined) updates.designation = String(body.designation).trim()
        if (body.department !== undefined) updates.department = String(body.department).trim()
        if (body.badgeNumber !== undefined) updates.badgeNumber = String(body.badgeNumber).trim()
        if (body.employeeId !== undefined) updates.employeeId = String(body.employeeId).trim()
        if (body.staffRole !== undefined && found.dir === 'office') {
          updates.staffRole = requestedStaffRole
          await services.auth.setCustomUserClaims(targetData.uid, {
            role: found.dir,
            staffRole: requestedStaffRole,
            employeeId: updates.employeeId || targetData.employeeId || '',
            department: updates.department || targetData.department || '',
          })
        }
      }

      await found.snap.ref.update(updates)
      await logAdminAudit(
        services.db,
        caller,
        'Official Metadata Updated (Admin SDK)',
        targetData.employeeId || targetData.uid,
        'Official Management',
        `Updated assignment for ${targetData.name || targetUid}.`
      )

      return sendJson(res, 200, {
        success: true,
        message: 'Official assignment & RBAC metadata updated.',
      })
    }

    if (action === 'generatePasswordLink') {
      if (!hasPermission(caller, 'officials.manage')) {
        return sendJson(res, 403, {
          success: false,
          error: 'Forbidden: Admin permission required.',
        })
      }
      const email = String(body.email || '').trim().toLowerCase()
      if (!email) {
        return sendJson(res, 400, { success: false, error: 'Email address is required.' })
      }
      const link = await services.auth.generatePasswordResetLink(email)
      await logAdminAudit(
        services.db,
        caller,
        'Password Setup Link Generated',
        email,
        'Official Management',
        `Generated Firebase Auth password setup/reset link for ${email}.`
      )
      return sendJson(res, 200, {
        success: true,
        data: { email, passwordSetupLink: link },
        message: `Secure Firebase password setup link generated for ${email}.`,
      })
    }

    return sendJson(res, 400, {
      success: false,
      error: `Unknown admin-staff action "${action}".`,
    })
  } catch (err) {
    return sendJson(res, 500, {
      success: false,
      error: `Admin backend operation failed: ${err?.message || 'Unexpected error'}`,
    })
  }
}
