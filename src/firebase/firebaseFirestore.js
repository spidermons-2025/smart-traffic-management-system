import { getFirestore } from 'firebase/firestore'
import { getFirebaseApp } from './firebaseApp.js'

let cachedDb = null

export function getFirebaseDb() {
  const app = getFirebaseApp()
  if (!app) return null
  if (!cachedDb) {
    cachedDb = getFirestore(app)
  }
  return cachedDb
}

/**
 * Converts Firestore Timestamp, Date, ISO string, or { seconds } object into a JS Date.
 */
export function timestampToDate(value) {
  if (!value) return null
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value
  if (typeof value.toDate === 'function') {
    const d = value.toDate()
    return Number.isNaN(d.getTime()) ? null : d
  }
  if (typeof value === 'object' && typeof value.seconds === 'number') {
    const d = new Date(value.seconds * 1000)
    return Number.isNaN(d.getTime()) ? null : d
  }
  if (typeof value === 'string') {
    const normalized = value.includes(' ') && !value.includes('T')
      ? value.replace(' ', 'T')
      : value
    const d = new Date(normalized)
    return Number.isNaN(d.getTime()) ? null : d
  }
  return null
}

/**
 * Converts a Firestore Timestamp or string into YYYY-MM-DD (UTC/local safe for ISO strings).
 */
export function timestampToIsoDate(value) {
  if (typeof value === 'string') {
    const match = value.trim().match(/^(\d{4}-\d{2}-\d{2})/)
    if (match) return match[1]
  }
  const d = timestampToDate(value)
  if (!d) return ''
  const yyyy = d.getFullYear()
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

/**
 * Converts a Firestore Timestamp or string into 'YYYY-MM-DD HH:mm' for tables and timelines.
 */
export function timestampToLabel(value) {
  if (typeof value === 'string') {
    const clean = value.trim()
    if (/^\d{4}-\d{2}-\d{2}\s\d{2}:\d{2}$/.test(clean)) return clean
  }
  const d = timestampToDate(value)
  if (!d) return ''
  const yyyy = d.getFullYear()
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  const hh = String(d.getHours()).padStart(2, '0')
  const min = String(d.getMinutes()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`
}

export function mapFirestoreError(error, fallback = 'Unable to complete Firestore request.') {
  const code = error?.code || ''
  switch (code) {
    case 'permission-denied':
      return 'Permission denied by Firestore Security Rules. Verify your account role, status, and resource ownership.'
    case 'resource-exhausted':
      return 'Firestore Spark plan quota limit reached. Please retry later or reduce query frequency.'
    case 'unavailable':
      return 'Cloud Firestore is temporarily unreachable. Check your network connection and retry.'
    case 'not-found':
      return 'Requested Firestore document could not be found.'
    case 'failed-precondition':
      return (
        error?.message ||
        'Firestore query requires an index or precondition failed. Ensure firestore.indexes.json is deployed.'
      )
    case 'already-exists':
      return 'A record with this identifier already exists in Firestore.'
    default:
      return error?.message || fallback
  }
}
