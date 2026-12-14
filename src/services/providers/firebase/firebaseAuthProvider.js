import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth'
import { getDoc, serverTimestamp, setDoc } from 'firebase/firestore'
import { assertFirebaseConfigured } from '../../../firebase/firebaseApp.js'
import {
  applyAuthPersistence,
  getFirebaseAuth,
  googleAuthProvider,
  mapFirebaseAuthError,
} from '../../../firebase/firebaseAuth.js'
import {
  getFirebaseDb,
  mapFirestoreError,
  timestampToIsoDate,
} from '../../../firebase/firebaseFirestore.js'
import {
  getUserDocRef,
  ROLE_DIRECTORIES,
} from '../../../firebase/firebasePaths.js'
import {
  formatRoleLabel,
  getDashboardPathForRole,
  normalizeRoleKey,
} from '../../../utils/roleUtils.js'

const VALID_ROLES = new Set(['admin', 'official', 'citizen'])

let currentFirebaseSession = null
let isProvisioningAuthFlow = false

function buildSessionUser(fbUser, profileDoc) {
  const roleKey = normalizeRoleKey(profileDoc.role)
  return {
    id: fbUser.uid,
    uid: fbUser.uid,
    fullName: profileDoc.name || fbUser.displayName || fbUser.email,
    email: profileDoc.email || fbUser.email,
    phone: profileDoc.phone || '',
    role: formatRoleLabel(roleKey),
    roleKey,
    department:
      roleKey === 'admin'
        ? 'Central Command Authority'
        : roleKey === 'official'
          ? profileDoc.assignedZone || 'Traffic Enforcement Unit'
          : 'Public Portal User',
    assignedZone: profileDoc.assignedZone || null,
    badgeNumber: profileDoc.badgeNumber || null,
    shift: profileDoc.shift || null,
    address: profileDoc.address || '',
    accountStatus: String(profileDoc.accountStatus || '').toLowerCase(),
    status:
      String(profileDoc.accountStatus || '').toLowerCase() === 'active'
        ? 'Active'
        : profileDoc.accountStatus || 'Inactive',
    emailVerified: Boolean(fbUser.emailVerified),
    registrationDate: timestampToIsoDate(profileDoc.createdAt),
  }
}

async function findExistingProfileSnap(db, uid) {
  const snaps = await Promise.all(
    ROLE_DIRECTORIES.map(async (dir) => {
      const snap = await getDoc(getUserDocRef(db, dir, uid))
      return { dir, snap }
    })
  )
  return snaps.find((item) => item.snap.exists()) || null
}

async function fetchAndValidateFirestoreProfile(fbUser) {
  const db = getFirebaseDb()
  if (!db) {
    throw new Error('Cloud Firestore is not initialized. Check Firebase environment variables.')
  }

  const found = await findExistingProfileSnap(db, fbUser.uid)

  if (!found) {
    return {
      ok: false,
      error:
        'Account provisioning incomplete: no Firestore profile exists for this Firebase UID under users/admin, users/official, or users/citizen.',
    }
  }

  const data = found.snap.data()
  const roleKey = normalizeRoleKey(data.role)
  if (!VALID_ROLES.has(roleKey) || roleKey !== found.dir) {
    return {
      ok: false,
      error:
        'Access denied: account role is unprovisioned or mismatched with its Firestore directory.',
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
      user: buildSessionUser(fbUser, data),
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
      const db = getFirebaseDb()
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

      // Always create users/citizen/users/{uid} with strict role: 'citizen'
      await setDoc(getUserDocRef(db, 'citizen', fbUser.uid), {
        uid: fbUser.uid,
        name: fullName.trim(),
        email: normalizedEmail,
        phone: phone.trim(),
        role: 'citizen',
        accountStatus: 'active',
        assignedZone: null,
        address: '',
        emailVerified: Boolean(fbUser.emailVerified),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })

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
      const db = getFirebaseDb()
      if (!auth || !db) {
        return {
          success: false,
          error: 'Firebase Authentication or Firestore is not configured.',
        }
      }

      await applyAuthPersistence(rememberMe)
      const credential = await signInWithPopup(auth, googleAuthProvider)
      const fbUser = credential.user

      const existingFound = await findExistingProfileSnap(db, fbUser.uid)

      if (!existingFound) {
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

        await setDoc(getUserDocRef(db, 'citizen', fbUser.uid), {
          uid: fbUser.uid,
          name: fallbackName.slice(0, 100),
          email: normalizedEmail,
          phone: (fbUser.phoneNumber || '').trim().slice(0, 30),
          role: 'citizen',
          accountStatus: 'active',
          assignedZone: null,
          address: '',
          emailVerified: Boolean(fbUser.emailVerified),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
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
        callback(null, null)
        return
      }

      try {
        const profileCheck = await fetchAndValidateFirestoreProfile(fbUser)
        if (!profileCheck.ok) {
          await signOut(auth)
          currentFirebaseSession = null
          callback(null, profileCheck.error)
          return
        }
        currentFirebaseSession = profileCheck.session
        callback(profileCheck.session, null)
      } catch (error) {
        currentFirebaseSession = null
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
    return { success: true, isSimulation: false }
  },
}
