import { MOCK_USERS } from '../../../mockData/mockUsers'
import { SERVICE_CONFIG } from '../../serviceConfig'

const ROLE_TO_DASHBOARD = {
  admin: '/dashboard/admin',
  officer: '/dashboard/officer',
  citizen: '/dashboard/citizen',
}

export function normalizeRoleKey(roleOrKey) {
  const value = String(roleOrKey || '').trim().toLowerCase()
  if (value === 'admin' || value === 'administrator') return 'admin'
  if (value === 'officer' || value === 'traffic officer') return 'officer'
  if (value === 'citizen') return 'citizen'
  return ''
}

export function formatRoleLabel(roleKey) {
  if (roleKey === 'admin') return 'Administrator'
  if (roleKey === 'officer') return 'Traffic Officer'
  if (roleKey === 'citizen') return 'Citizen'
  return 'Unprovisioned'
}

export function getDashboardPathForRole(roleOrKey) {
  const key = normalizeRoleKey(roleOrKey)
  return ROLE_TO_DASHBOARD[key] || '/unauthorized'
}

function delay(ms = SERVICE_CONFIG.SIMULATED_NETWORK_DELAY_MS) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function getStoredCitizens() {
  try {
    const raw = localStorage.getItem(SERVICE_CONFIG.STORAGE_KEYS.REGISTERED_CITIZENS)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

function saveStoredCitizens(citizens) {
  try {
    localStorage.setItem(
      SERVICE_CONFIG.STORAGE_KEYS.REGISTERED_CITIZENS,
      JSON.stringify(citizens)
    )
  } catch {
    // Ignore storage quota errors in restricted environments
  }
}

export function getAllDemoUsers() {
  return [...MOCK_USERS, ...getStoredCitizens()]
}

function persistSession(user, rememberMe) {
  const roleKey = user.roleKey || normalizeRoleKey(user.role) || 'citizen'
  const sessionPayload = {
    user: {
      id: user.id,
      uid: user.id,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      role: user.role,
      roleKey,
      department: user.department,
      status: user.status || 'Active',
      accountStatus: (user.status || 'active').toLowerCase(),
      emailVerified: true,
    },
    rememberMe: Boolean(rememberMe),
    issuedAt: new Date().toISOString(),
    mode: 'Mock Demonstration Mode',
  }

  try {
    const storage = rememberMe ? localStorage : sessionStorage
    const otherStorage = rememberMe ? sessionStorage : localStorage
    otherStorage.removeItem(SERVICE_CONFIG.STORAGE_KEYS.ACTIVE_SESSION)
    storage.setItem(
      SERVICE_CONFIG.STORAGE_KEYS.ACTIVE_SESSION,
      JSON.stringify(sessionPayload)
    )
  } catch {
    // Ignore storage errors in restricted environments
  }

  return sessionPayload
}

export const mockAuthProvider = {
  async login({ email, password, rememberMe = false }) {
    await delay()

    const normalizedEmail = (email || '').trim().toLowerCase()
    const user = getAllDemoUsers().find(
      (candidate) => candidate.email.toLowerCase() === normalizedEmail
    )

    if (!user || user.password !== password) {
      return {
        success: false,
        error:
          'Invalid email or password for this demonstration environment. Check the sample credentials, use a Demo Role button, or register a Citizen account.',
        isSimulation: true,
      }
    }

    const session = persistSession(user, rememberMe)

    return {
      success: true,
      data: session,
      redirectTo: getDashboardPathForRole(session.user.roleKey),
      message: `Simulated sign-in successful as ${user.fullName} (${user.role}).`,
      isSimulation: true,
    }
  },

  async loginAsDemoRole(roleKey) {
    await delay(180)
    const normalizedKey = normalizeRoleKey(roleKey)
    const demoUser = MOCK_USERS.find(
      (candidate) =>
        (candidate.roleKey || normalizeRoleKey(candidate.role)) === normalizedKey
    )

    if (!demoUser) {
      return {
        success: false,
        error: 'Requested demo role fixture could not be found.',
        isSimulation: true,
      }
    }

    const session = persistSession(demoUser, true)
    return {
      success: true,
      data: session,
      redirectTo: getDashboardPathForRole(session.user.roleKey),
      message: `Switched demo session to ${demoUser.fullName} (${demoUser.role}).`,
      isSimulation: true,
    }
  },

  async registerCitizen({ fullName, email, phone, password }) {
    await delay()

    const normalizedEmail = (email || '').trim().toLowerCase()
    const existing = getAllDemoUsers().find(
      (candidate) => candidate.email.toLowerCase() === normalizedEmail
    )

    if (existing) {
      return {
        success: false,
        error:
          'An account with this email address already exists in the demonstration registry.',
        isSimulation: true,
      }
    }

    const newCitizen = {
      id: `USR-${Math.floor(300 + (Date.now() % 600))}`,
      fullName: fullName.trim(),
      email: normalizedEmail,
      phone: phone.trim(),
      password,
      role: 'Citizen',
      roleKey: 'citizen',
      department: 'Public Portal User',
      status: 'Active',
      registrationDate: SERVICE_CONFIG.TODAY_DATE_PREFIX,
      createdAt: new Date().toISOString(),
    }

    const stored = getStoredCitizens()
    saveStoredCitizens([...stored, newCitizen])

    return {
      success: true,
      data: {
        id: newCitizen.id,
        fullName: newCitizen.fullName,
        email: newCitizen.email,
        phone: newCitizen.phone,
        role: newCitizen.role,
        roleKey: newCitizen.roleKey,
      },
      message:
        'Citizen account created in the local demonstration environment. You may now sign in to access the Citizen Dashboard.',
      isSimulation: true,
    }
  },

  async requestPasswordReset(email) {
    await delay(250)

    const normalizedEmail = (email || '').trim().toLowerCase()
    const exists = getAllDemoUsers().some(
      (candidate) => candidate.email.toLowerCase() === normalizedEmail
    )

    return {
      success: true,
      data: {
        email: normalizedEmail,
        matchedDemoAccount: exists,
      },
      message: exists
        ? `Simulated reset notice prepared for ${normalizedEmail}. No external email was sent.`
        : `Simulation complete for ${normalizedEmail}. In Firebase mode, a password reset link is sent via Firebase Authentication.`,
      isSimulation: true,
    }
  },

  getCurrentSession() {
    try {
      const fromSession = sessionStorage.getItem(
        SERVICE_CONFIG.STORAGE_KEYS.ACTIVE_SESSION
      )
      if (fromSession) {
        const parsed = JSON.parse(fromSession)
        if (parsed?.user && !parsed.user.roleKey) {
          parsed.user.roleKey = normalizeRoleKey(parsed.user.role)
        }
        return parsed
      }

      const fromLocal = localStorage.getItem(
        SERVICE_CONFIG.STORAGE_KEYS.ACTIVE_SESSION
      )
      if (fromLocal) {
        const parsed = JSON.parse(fromLocal)
        if (parsed?.user && !parsed.user.roleKey) {
          parsed.user.roleKey = normalizeRoleKey(parsed.user.role)
        }
        return parsed
      }
      return null
    } catch {
      return null
    }
  },

  subscribeToAuthState(callback) {
    const current = this.getCurrentSession()
    callback(current, null)
    return () => {}
  },

  async logout() {
    await delay(120)
    try {
      sessionStorage.removeItem(SERVICE_CONFIG.STORAGE_KEYS.ACTIVE_SESSION)
      localStorage.removeItem(SERVICE_CONFIG.STORAGE_KEYS.ACTIVE_SESSION)
    } catch {
      // Ignore storage errors
    }
    return { success: true, isSimulation: true }
  },
}
