import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth'
import { assertFirebaseConfigured } from '../../../firebase/firebaseApp.js'
import {
  applyAuthPersistence,
  getFirebaseAuth,
  googleAuthProvider,
  mapFirebaseAuthError,
} from '../../../firebase/firebaseAuth.js'
import {
  formatRoleLabel,
  formatStaffRoleLabel,
  getDashboardPathForRole,
  getPermissionsForRole,
  normalizeRoleKey,
  normalizeStaffRole,
} from '../../../utils/roleUtils.js'
import { clearRegisteredSessionCaches } from '../../sessionCacheRegistry.js'

const VALID_ROLES = new Set(['admin', 'office', 'citizen'])

let currentFirebaseSession = null
let isProvisioningAuthFlow = false
let fsDepsPromise = null

async function loadFsDeps() {
  if (!fsDepsPromise) {
    fsDepsPromise = Promise.all([
      import('firebase/firestore'),
      import('../../../firebase/firebaseFirestore.js'),
      import('../../../firebase/firebasePaths.js'),
    ]).then(([firestoreSdk, firestoreHelpers, paths]) => ({
      ...firestoreSdk,
      ...firestoreHelpers,
      ...paths,
    }))
  }
  return fsDepsPromise
}

function buildSessionUser(fbUser, profileDoc, profileDocId = '', timestampToIsoDateFn) {
  const roleKey = normalizeRoleKey(profileDoc.role)
  const staffRole = normalizeStaffRole(profileDoc.staffRole, roleKey)
  return {
    id: fbUser.uid,
    uid: fbUser.uid,
    profileDocId: profileDocId || profileDoc.docId || fbUser.uid,
    employeeId: profileDoc.employeeId || null,
    fullName: profileDoc.name || fbUser.displayName || fbUser.email,
    email: profileDoc.email || fbUser.email,
    phone: profileDoc.phone || '',
    role: formatRoleLabel(roleKey),
    roleKey,
    staffRole,
    staffRoleLabel: formatStaffRoleLabel(staffRole),
    permissions: getPermissionsForRole(staffRole),
    designation: profileDoc.designation || null,
    department:
      profileDoc.department ||
      (roleKey === 'admin'
        ? 'Central Command Authority'
        : roleKey === 'office'
          ? profileDoc.assignedZone || 'Traffic Enforcement Unit'
          : 'Public Portal User'),
    assignedZone: profileDoc.assignedZone || null,
    badgeNumber: profileDoc.badgeNumber || null,
    availabilityStatus: profileDoc.availabilityStatus || null,
    availabilityUpdatedAt: profileDoc.availabilityUpdatedAt || null,
    availabilityNote: profileDoc.availabilityNote || '',
    maxEmergencyWorkload: profileDoc.maxEmergencyWorkload ?? null,
    shift: profileDoc.shift || null,
    joiningDate: profileDoc.joiningDate || null,
    attendanceStatus: profileDoc.attendanceStatus || null,
    address: profileDoc.address || '',
    accountStatus: String(profileDoc.accountStatus || '').toLowerCase(),
    status:
      String(profileDoc.accountStatus || '').toLowerCase() === 'active'
        ? 'Active'
        : profileDoc.accountStatus || 'Inactive',
    emailVerified: Boolean(fbUser.emailVerified),
    registrationDate: timestampToIsoDateFn
      ? timestampToIsoDateFn(profileDoc.createdAt)
      : '',
  }
}

async function resolveAvailableCitizenDocId(db, name, email, uid, fs) {
  const { buildReadableUserDocId, getDoc, getUserDocRef } = fs
  const baseSlug = buildReadableUserDocId(name, email, uid)
  try {
    const existing = await getDoc(getUserDocRef(db, 'citizen', baseSlug))
    if (!existing.exists() || existing.data()?.uid === uid) {
      return baseSlug
    }
  } catch {
    // Document exists for another citizen (blocked by security rules), fall back to suffixed slug.
  }
  const suffix = String(uid || '').slice(0, 4).toLowerCase() || 'user'
  return `${baseSlug.slice(0, 27)}-${suffix}`
}

async function provisionCitizenProfileDocs(db, fbUser, { fullName, email, phone }, fs) {
  const { getRoleIndexDocRef, getUserDocRef, serverTimestamp, writeBatch } = fs
  const profileDocId = await resolveAvailableCitizenDocId(
    db,
    fullName,
    email,
    fbUser.uid,
    fs
  )
  const batch = writeBatch(db)
  batch.set(getUserDocRef(db, 'citizen', profileDocId), {
    docId: profileDocId,
    uid: fbUser.uid,
    name: fullName,
    email,
    phone,
    role: 'citizen',
    accountStatus: 'active',
    assignedZone: null,
    address: '',
    emailVerified: Boolean(fbUser.emailVerified),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
  batch.set(getRoleIndexDocRef(db, fbUser.uid), {
    uid: fbUser.uid,
    role: 'citizen',
    profileDocId,
    createdAt: serverTimestamp(),
  })
  await batch.commit()
  return profileDocId
}

async function findExistingProfileSnap(db, uid, fs) {
  const {
    getDoc,
    getDocs,
    getRoleIndexDocRef,
    getUserDocRef,
    getUsersCollection,
    limit,
    query,
    ROLE_DIRECTORIES,
    where,
  } = fs
  let diag = `UID ${uid}: `
  try {
    const indexSnap = await getDoc(getRoleIndexDocRef(db, uid))
    if (indexSnap.exists()) {
      const idx = indexSnap.data() || {}
      const roleDir = normalizeRoleKey(idx.role)
      const profileDocId = String(idx.profileDocId || '').trim()
      if (VALID_ROLES.has(roleDir) && profileDocId) {
        try {
          const profileSnap = await getDoc(getUserDocRef(db, roleDir, profileDocId))
          if (profileSnap.exists()) {
            return { dir: roleDir, snap: profileSnap }
          }
          diag += `roleIndex found (role="${idx.role}", profileDocId="${profileDocId}"), but users/${roleDir}/users/${profileDocId} does not exist.`
        } catch (profileErr) {
          diag += `roleIndex found (role="${idx.role}", profileDocId="${profileDocId}"), but reading users/${roleDir}/users/${profileDocId} failed (${profileErr?.code || profileErr?.message}).`
        }
      } else {
        diag += `roleIndex/${uid} exists but has invalid role="${idx.role}" or profileDocId="${idx.profileDocId}".`
      }
    } else {
      diag += `roleIndex/${uid} document does not exist.`
    }
  } catch (indexErr) {
    diag += `reading roleIndex/${uid} failed (${indexErr?.code || indexErr?.message}).`
  }

  for (const dir of ROLE_DIRECTORIES) {
    try {
      const byUidQuery = query(
        getUsersCollection(db, dir),
        where('uid', '==', uid),
        limit(1)
      )
      const querySnap = await getDocs(byUidQuery)
      if (!querySnap.empty) {
        return { dir, snap: querySnap.docs[0] }
      }
    } catch {
      // Ignore permission errors on directories not belonging to this user
    }
    try {
      const legacySnap = await getDoc(getUserDocRef(db, dir, uid))
      if (legacySnap.exists()) {
        return { dir, snap: legacySnap }
      }
    } catch {
      // Ignore permission errors on directories not belonging to this user
    }
  }
  return { notFound: true, diag }
}

async function fetchAndValidateFirestoreProfile(fbUser) {
  const fs = await loadFsDeps()
  const db = fs.getFirebaseDb()
  if (!db) {
    throw new Error('Cloud Firestore is not initialized. Check Firebase environment variables.')
  }

  const found = await findExistingProfileSnap(db, fbUser.uid, fs)

  if (!found || found.notFound) {
    return {
      ok: false,
      error: `Account provisioning incomplete (${found?.diag || `UID ${fbUser.uid} not found`}).`,
    }
  }

  const data = found.snap.data()
  const roleKey = normalizeRoleKey(data.role)
  if (!VALID_ROLES.has(roleKey) || roleKey !== found.dir || data.uid !== fbUser.uid) {
    return {
      ok: false,
      error:
        'Access denied: account role or UID is unprovisioned or mismatched with its Firestore directory.',
    }
  }

  const accountStatus = String(data.accountStatus || '').trim().toLowerCase()
  if (accountStatus !== 'active') {
    return {
      ok: false,
      error: `Access denied: your account status is "${data.accountStatus || 'inactive'}". Active status is required.`,
    }
  }

  return {
    ok: true,
    session: {
      user: buildSessionUser(fbUser, data, found.snap.id, fs.timestampToIsoDate),
      issuedAt: new Date().toISOString(),
      mode: 'Firebase Auth + Firestore (Spark)',
    },
  }
}

export const firebaseAuthProvider = {
  /**
   * Public Citizen Registration using Firebase Auth + Firestore users/{uid}.
   * Hard-codes role = 'citizen' and never accepts privileged roles from client input.
   */
  async registerCitizen({ fullName, email, phone, password }) {
    isProvisioningAuthFlow = true
    try {
      assertFirebaseConfigured()
      const auth = getFirebaseAuth()
      const fs = await loadFsDeps()
      const db = fs.getFirebaseDb()
      if (!auth || !db) {
        return {
          success: false,
          error: 'Firebase Authentication or Firestore is not configured.',
        }
      }

      const normalizedEmail = (email || '').trim().toLowerCase()
      const credential = await createUserWithEmailAndPassword(
        auth,
        normalizedEmail,
        password
      )
      const fbUser = credential.user

      // Always create users/citizen/users/{readableDocId} + roleIndex/{uid} with strict role: 'citizen'
      const profileDocId = await provisionCitizenProfileDocs(
        db,
        fbUser,
        {
          fullName: fullName.trim(),
          email: normalizedEmail,
          phone: phone.trim(),
        },
        fs
      )

      let verificationSent = false
      try {
        await sendEmailVerification(fbUser)
        verificationSent = true
      } catch {
        // Do not fail registration if verification email dispatch throttles
      }

      // Sign out so user completes verification or signs in explicitly via LoginPage
      await signOut(auth)
      currentFirebaseSession = null

      return {
        success: true,
        data: {
          id: fbUser.uid,
          uid: fbUser.uid,
          profileDocId,
          fullName: fullName.trim(),
          email: normalizedEmail,
          phone: phone.trim(),
          role: 'Citizen',
          roleKey: 'citizen',
        },
        message: verificationSent
          ? `Citizen account created in Firebase (${normalizedEmail}). A verification email was sent—please verify your email and sign in.`
          : `Citizen account created in Firebase (${normalizedEmail}). You may now sign in.`,
        isSimulation: false,
      }
    } catch (error) {
      const { mapFirestoreError } = await loadFsDeps()
      return {
        success: false,
        error: error?.code?.startsWith('auth/')
          ? mapFirebaseAuthError(error)
          : mapFirestoreError(error, 'Failed to complete Firebase Citizen registration.'),
        isSimulation: false,
      }
    } finally {
      isProvisioningAuthFlow = false
    }
  },

  /**
   * Signs in with Firebase Auth, verifies users/{uid} profile & active status,
   * and reads the authoritative role strictly from Firestore.
   */
  async login({ email, password, rememberMe = false }) {
    try {
      assertFirebaseConfigured()
      const auth = getFirebaseAuth()
      if (!auth) {
        return { success: false, error: 'Firebase Authentication is not configured.' }
      }

      await applyAuthPersistence(rememberMe)
      const normalizedEmail = (email || '').trim().toLowerCase()
      const credential = await signInWithEmailAndPassword(
        auth,
        normalizedEmail,
        password
      )

      const profileCheck = await fetchAndValidateFirestoreProfile(credential.user)
      if (!profileCheck.ok) {
        await signOut(auth)
        currentFirebaseSession = null
        return {
          success: false,
          error: profileCheck.error,
          isSimulation: false,
        }
      }

      currentFirebaseSession = profileCheck.session
      return {
        success: true,
        data: profileCheck.session,
        redirectTo: getDashboardPathForRole(profileCheck.session.user.roleKey),
        message: `Signed in as ${profileCheck.session.user.fullName} (${profileCheck.session.user.role}).`,
        isSimulation: false,
      }
    } catch (error) {
      const { mapFirestoreError } = await loadFsDeps()
      return {
        success: false,
        error: error?.code?.startsWith('auth/')
          ? mapFirebaseAuthError(error)
          : mapFirestoreError(error, 'Unable to sign in with Firebase Authentication.'),
        isSimulation: false,
      }
    }
  },

  /**
   * Signs in via Google Sign-In popup. If the authenticated UID does not yet have
   * a Firestore profile, provisions a strict role='citizen' user document matching
   * Firestore Security Rules. Existing Admin/Officer/Citizen roles are preserved.
   */
  async loginWithGoogle({ rememberMe = false } = {}) {
    isProvisioningAuthFlow = true
    try {
      assertFirebaseConfigured()
      const auth = getFirebaseAuth()
      const fs = await loadFsDeps()
      const db = fs.getFirebaseDb()
      if (!auth || !db) {
        return {
          success: false,
          error: 'Firebase Authentication or Firestore is not configured.',
        }
      }

      await applyAuthPersistence(rememberMe)
      const credential = await signInWithPopup(auth, googleAuthProvider)
      const fbUser = credential.user

      const existingFound = await findExistingProfileSnap(db, fbUser.uid, fs)

      if (!existingFound || existingFound.notFound) {
        const normalizedEmail = (fbUser.email || '').trim().toLowerCase()
        if (!normalizedEmail) {
          await signOut(auth)
          currentFirebaseSession = null
          return {
            success: false,
            error: 'Google account did not provide a valid email address.',
            isSimulation: false,
          }
        }

        const fallbackName =
          (fbUser.displayName || '').trim() ||
          normalizedEmail.split('@')[0].slice(0, 80) ||
          'Citizen User'

        await provisionCitizenProfileDocs(
          db,
          fbUser,
          {
            fullName: fallbackName.slice(0, 100),
            email: normalizedEmail,
            phone: (fbUser.phoneNumber || '').trim().slice(0, 30),
          },
          fs
        )
      }

      const profileCheck = await fetchAndValidateFirestoreProfile(fbUser)
      if (!profileCheck.ok) {
        await signOut(auth)
        currentFirebaseSession = null
        return {
          success: false,
          error: profileCheck.error,
          isSimulation: false,
        }
      }

      currentFirebaseSession = profileCheck.session
      return {
        success: true,
        data: profileCheck.session,
        redirectTo: getDashboardPathForRole(profileCheck.session.user.roleKey),
        message: `Signed in with Google as ${profileCheck.session.user.fullName} (${profileCheck.session.user.role}).`,
        isSimulation: false,
      }
    } catch (error) {
      const { mapFirestoreError } = await loadFsDeps()
      return {
        success: false,
        error: error?.code?.startsWith('auth/')
          ? mapFirebaseAuthError(error)
          : mapFirestoreError(error, 'Unable to complete Google Sign-In with Firebase.'),
        isSimulation: false,
      }
    } finally {
      isProvisioningAuthFlow = false
    }
  },

  async requestPasswordReset(email) {
    try {
      assertFirebaseConfigured()
      const auth = getFirebaseAuth()
      const normalizedEmail = (email || '').trim().toLowerCase()
      await sendPasswordResetEmail(auth, normalizedEmail)
      return {
        success: true,
        data: { email: normalizedEmail },
        message: `Password reset email sent to ${normalizedEmail} via Firebase Authentication.`,
        isSimulation: false,
      }
    } catch (error) {
      return {
        success: false,
        error: mapFirebaseAuthError(error),
        isSimulation: false,
      }
    }
  },

  getCurrentSession() {
    return currentFirebaseSession
  },

  /**
   * Restores and tracks authenticated session via Firebase onAuthStateChanged.
   * Rejects missing profiles, unknown roles, and inactive accounts.
   */
  subscribeToAuthState(callback) {
    try {
      assertFirebaseConfigured()
    } catch (configError) {
      currentFirebaseSession = null
      callback(null, configError.message)
      return () => {}
    }

    const auth = getFirebaseAuth()
    if (!auth) {
      currentFirebaseSession = null
      callback(null, 'Firebase Authentication is not configured.')
      return () => {}
    }

    return onAuthStateChanged(auth, async (fbUser) => {
      if (isProvisioningAuthFlow) {
        return
      }
      if (!fbUser) {
        currentFirebaseSession = null
        clearRegisteredSessionCaches()
        callback(null, null)
        return
      }

      try {
        const profileCheck = await fetchAndValidateFirestoreProfile(fbUser)
        if (!profileCheck.ok) {
          await signOut(auth)
          currentFirebaseSession = null
          clearRegisteredSessionCaches()
          callback(null, profileCheck.error)
          return
        }
        currentFirebaseSession = profileCheck.session
        callback(profileCheck.session, null)
      } catch (error) {
        currentFirebaseSession = null
        const { mapFirestoreError } = await loadFsDeps()
        callback(null, mapFirestoreError(error, 'Unable to load user profile from Firestore.'))
      }
    })
  },

  async logout() {
    const auth = getFirebaseAuth()
    if (auth) {
      await signOut(auth)
    }
    currentFirebaseSession = null
    clearRegisteredSessionCaches()
    return { success: true, isSimulation: false }
  },
}
