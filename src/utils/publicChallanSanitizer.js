/**
 * Public Vehicle Challan Search — Validation, State Inference & Strict PII Sanitization.
 * Shared between the public homepage UI and the server-side /api/public-vehicle-challans endpoint.
 */

const STANDARD_INDIAN_REG_REGEX = /^[A-Z]{2}[0-9]{1,2}[A-Z]{0,3}[0-9]{1,4}$/
const BHARAT_SERIES_REG_REGEX = /^[0-9]{2}BH[0-9]{4}[A-Z]{1,2}$/

const INDIAN_STATE_CODES = {
  AN: 'Andaman & Nicobar Islands',
  AP: 'Andhra Pradesh',
  AR: 'Arunachal Pradesh',
  AS: 'Assam',
  BR: 'Bihar',
  CG: 'Chhattisgarh',
  CH: 'Chandigarh',
  DD: 'Dadra & Nagar Haveli and Daman & Diu',
  DL: 'Delhi',
  GA: 'Goa',
  GJ: 'Gujarat',
  HP: 'Himachal Pradesh',
  HR: 'Haryana',
  JH: 'Jharkhand',
  JK: 'Jammu & Kashmir',
  KA: 'Karnataka',
  KL: 'Kerala',
  LA: 'Ladakh',
  LD: 'Lakshadweep',
  MH: 'Maharashtra',
  ML: 'Meghalaya',
  MN: 'Manipur',
  MP: 'Madhya Pradesh',
  MZ: 'Mizoram',
  NL: 'Nagaland',
  OD: 'Odisha',
  PB: 'Punjab',
  PY: 'Puducherry',
  RJ: 'Rajasthan',
  SK: 'Sikkim',
  TN: 'Tamil Nadu',
  TR: 'Tripura',
  TS: 'Telangana',
  UK: 'Uttarakhand',
  UP: 'Uttar Pradesh',
  WB: 'West Bengal',
}

export function normalizePublicRegistrationNumber(value) {
  return String(value || '')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '')
}

export function validatePublicRegistrationNumber(value) {
  const raw = String(value || '').trim()
  if (!raw) {
    return { valid: false, normalized: '', error: 'Please enter a vehicle registration number.' }
  }
  if (/[^A-Za-z0-9\s-]/.test(raw)) {
    return {
      valid: false,
      normalized: '',
      error: 'Registration number may only contain letters, numbers, spaces, and hyphens.',
    }
  }
  const normalized = normalizePublicRegistrationNumber(raw)
  if (normalized.length < 6 || normalized.length > 12) {
    return {
      valid: false,
      normalized: '',
      error: 'Enter a valid vehicle registration number (e.g., WB06AB1234 or 22BH1234AA).',
    }
  }
  const isSupported =
    STANDARD_INDIAN_REG_REGEX.test(normalized) || BHARAT_SERIES_REG_REGEX.test(normalized)
  if (!isSupported) {
    return {
      valid: false,
      normalized: '',
      error: 'Invalid format. Example: WB06AB1234, MH12AB1234, DL04C1234, or 22BH1234AA.',
    }
  }
  return { valid: true, normalized, error: '' }
}

export function inferRegistrationState(normalizedReg) {
  const clean = normalizePublicRegistrationNumber(normalizedReg)
  if (BHARAT_SERIES_REG_REGEX.test(clean)) return 'All India (BH Series)'
  const prefix = clean.slice(0, 2)
  return INDIAN_STATE_CODES[prefix] || null
}

function toIsoStringSafe(ts) {
  if (!ts) return null
  if (typeof ts?.toDate === 'function') return ts.toDate().toISOString()
  if (typeof ts?.seconds === 'number') return new Date(ts.seconds * 1000).toISOString()
  const parsed = Date.parse(String(ts))
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null
}

export function normalizePublicChallanStatus(rawStatus) {
  const s = String(rawStatus || '').trim().toLowerCase()
  if (s === 'paid') return 'Paid'
  if (s === 'cancelled' || s === 'canceled') return 'Cancelled'
  if (s === 'under review' || s === 'disputed' || s === 'review') return 'Under Review'
  return 'Pending'
}

/**
 * Sanitizes vehicle metadata for unauthenticated public disclosure.
 * Strictly omits ownerName, ownerId, phone, email, address, and ID documents.
 */
export function sanitizePublicVehicle(vehicleDoc, normalizedReg) {
  return {
    registrationNumber: normalizedReg,
    vehicleCategory: vehicleDoc?.vehicleType || vehicleDoc?.category || null,
    registrationState: inferRegistrationState(normalizedReg),
    ownerName: null,
    ownerDisclosureNote:
      'Registered owner identity and contact details are withheld for citizen privacy. Sign in as the vehicle owner for full records.',
  }
}

/**
 * Sanitizes a challan document for unauthenticated public disclosure.
 * Strips ownerId, paymentId, transactionId, evidenceUrl, privateNotes, and actor UIDs.
 */
export function sanitizePublicChallan(challanDoc = {}, violationDoc = null) {
  const status = normalizePublicChallanStatus(challanDoc.status)
  const violationDate = toIsoStringSafe(
    challanDoc.issuedAt || violationDoc?.createdAt || challanDoc.createdAt
  )
  const paymentDate = status === 'Paid' ? toIsoStringSafe(challanDoc.paidAt) : null

  return {
    challanId: String(challanDoc.challanNumber || challanDoc.challanId || challanDoc.id || ''),
    violationType: String(
      challanDoc.violationDescription ||
        challanDoc.violationTypeName ||
        violationDoc?.violationType ||
        'Traffic Violation'
    ),
    violationDate,
    location: String(
      violationDoc?.location || challanDoc.location || 'Recorded Corridor'
    ),
    fineAmount: Number(challanDoc.fineAmount || 0),
    status,
    paymentDate,
    dueDate: toIsoStringSafe(challanDoc.dueAt),
  }
}

export function buildPublicChallanSummary(sanitizedChallans = []) {
  const sorted = [...sanitizedChallans].sort((a, b) => {
    const aMs = a.violationDate ? Date.parse(a.violationDate) : 0
    const bMs = b.violationDate ? Date.parse(b.violationDate) : 0
    return bMs - aMs
  })

  const totalChallans = sorted.length
  const pendingChallans = sorted.filter(
    (c) => c.status === 'Pending' || c.status === 'Under Review'
  ).length
  const paidChallans = sorted.filter((c) => c.status === 'Paid').length

  return {
    summary: {
      totalChallans,
      pendingChallans,
      paidChallans,
    },
    challans: sorted,
  }
}
