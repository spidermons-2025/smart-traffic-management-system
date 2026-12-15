import { computeFileSha256 } from '../utils/cryptoHash.js'

/**
 * Modular Evidence Storage Abstraction & Integrity Chain Service.
 *
 * Supports two provider modes without changing UI components:
 * 1. `spark-local-metadata` (Default — Firebase Spark Compatible):
 *    - Raw binaries stay local on operator devices; never exposed via unrestricted public URLs.
 *    - Ephemeral browser-session previews + Firestore SHA-256 integrity hashes & audit logs.
 * 2. `signed-cloud-endpoint` (Configurable via VITE_EVIDENCE_STORAGE_ENDPOINT):
 *    - Ready adapter hook for a backend signed-URL storage endpoint (e.g., R2/S3/Firebase Storage
 *      on Blaze) once provisioned.
 */

export const ALLOWED_EVIDENCE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]

export const ALLOWED_EVIDENCE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.pdf']
export const MAX_EVIDENCE_FILE_SIZE_BYTES = 5 * 1024 * 1024 // 5 MB

const ALLOWED_PREVIEW_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const memoryPreviewRegistry = new Map()

export const EVIDENCE_TYPES = [
  'Officer Photo',
  'Camera Frame',
  'Dashcam Snapshot',
  'Field Observation Log',
]

function getConfiguredEndpoint() {
  try {
    return String(import.meta?.env?.VITE_EVIDENCE_STORAGE_ENDPOINT || '').trim()
  } catch {
    return ''
  }
}

export function validateEvidenceFile(file, actingUser = null) {
  if (actingUser && !['admin', 'office'].includes(actingUser.roleKey)) {
    return {
      valid: false,
      error: 'Unauthorized: only Traffic Officers and Administrators may register evidence files.',
    }
  }
  if (!file) {
    return { valid: false, error: 'Please select an evidence file.' }
  }
  const fileName = String(file.name || '').toLowerCase()
  const hasValidExt = ALLOWED_EVIDENCE_EXTENSIONS.some((ext) => fileName.endsWith(ext))
  if (!hasValidExt) {
    return {
      valid: false,
      error: `Unsupported file type/extension. Allowed: ${ALLOWED_EVIDENCE_EXTENSIONS.join(', ')}.`,
    }
  }
  if (file.type && !ALLOWED_EVIDENCE_MIME_TYPES.includes(file.type)) {
    return {
      valid: false,
      error: 'Unsupported MIME type. Allowed: JPG, PNG, WEBP, or PDF.',
    }
  }
  if (Number(file.size || 0) <= 0) {
    return { valid: false, error: 'Selected file is empty (0 bytes).' }
  }
  if (Number(file.size || 0) > MAX_EVIDENCE_FILE_SIZE_BYTES) {
    return {
      valid: false,
      error: 'File exceeds the 5 MB security limit.',
    }
  }
  return { valid: true }
}

/**
 * Re-computes SHA-256 on a local file and compares against the stored Firestore digest.
 * Honest disclosure: verifies file consistency from upload onward, NOT pre-upload authenticity.
 */
export async function verifyLocalFileIntegrity(file, expectedSha256Hash) {
  const expected = String(expectedSha256Hash || '').trim().toLowerCase()
  if (!expected) {
    return {
      matched: false,
      computedHash: '',
      expectedHash: '',
      statusLabel: 'No Stored Hash',
      scopeNote: 'This record has no stored SHA-256 digest to compare against.',
    }
  }
  const computed = (await computeFileSha256(file)).trim().toLowerCase()
  const matched = computed === expected
  return {
    matched,
    computedHash: computed,
    expectedHash: expected,
    statusLabel: matched ? 'Checksum Verified (Match)' : 'Integrity Mismatch Detected',
    scopeNote: matched
      ? 'Local file matches the stored upload-time SHA-256 digest. Note: SHA-256 confirms post-upload consistency, not pre-capture authenticity.'
      : 'Computed SHA-256 differs from the stored digest. This file is either modified or not the original registered artifact.',
  }
}

export function computeEvidenceRetentionStatus(record, retentionDays = 365) {
  const createdMs = Date.parse(String(record?.createdAt || ''))
  if (!Number.isFinite(createdMs)) {
    return {
      policyDays: retentionDays,
      status: 'Active Retention',
      daysElapsed: null,
      daysRemaining: null,
    }
  }
  const daysElapsed = Math.max(0, Math.floor((Date.now() - createdMs) / 86_400_000))
  const daysRemaining = Math.max(0, retentionDays - daysElapsed)
  return {
    policyDays: retentionDays,
    status: daysRemaining === 0 ? 'Eligible for Archival' : 'Active Retention',
    daysElapsed,
    daysRemaining,
  }
}

export const evidenceStorageService = {
  getActiveStorageProvider() {
    const endpoint = getConfiguredEndpoint()
    if (endpoint) {
      return {
        id: 'signed-cloud-endpoint',
        label: 'Signed Cloud Storage Endpoint (Configured)',
        permanentUploadSupported: true,
        endpointConfigured: true,
      }
    }
    return {
      id: 'spark-local-metadata',
      label: 'Firebase Spark Metadata Mode (Local Binary)',
      permanentUploadSupported: false,
      endpointConfigured: false,
    }
  },

  isPermanentUploadSupported() {
    return this.getActiveStorageProvider().permanentUploadSupported
  },

  getStoragePolicyNotice() {
    const provider = this.getActiveStorageProvider()
    if (provider.permanentUploadSupported) {
      return 'Signed cloud evidence endpoint configured via VITE_EVIDENCE_STORAGE_ENDPOINT. All uploads enforce role-checked signed access without public bucket URLs.'
    }
    return 'Firebase Cloud Storage is disabled to remain compatible with the Firebase Spark (Free) plan. Selecting a local file computes a SHA-256 integrity hash and creates a temporary browser-session preview only; metadata is stored in Firestore.'
  },

  validateEvidenceFile,
  verifyLocalFileIntegrity,
  computeEvidenceRetentionStatus,

  registerLocalImageUpload(file, actingUser = null) {
    const check = validateEvidenceFile(file, actingUser)
    if (!check.valid) {
      return { success: false, error: check.error }
    }
    if (!ALLOWED_PREVIEW_MIME_TYPES.includes(file.type)) {
      return {
        success: false,
        error: 'Unsupported preview image type. Select a JPG, PNG, or WEBP image.',
      }
    }

    const evidenceId = `EVD-LOCAL-PREVIEW-${Date.now()}`
    let previewUrl = ''
    if (
      typeof Blob !== 'undefined' &&
      file instanceof Blob &&
      typeof URL !== 'undefined' &&
      typeof URL.createObjectURL === 'function'
    ) {
      previewUrl = URL.createObjectURL(file)
    }

    const metadata = {
      evidenceId,
      fileName: file.name,
      fileSizeBytes: file.size,
      mimeType: file.type,
      isTemporaryBrowserPreview: true,
      uploadedToCloudStorage: false,
      storageMode: 'Temporary Browser Preview Only (Spark Mode — Not Uploaded)',
    }

    if (previewUrl) {
      memoryPreviewRegistry.set(evidenceId, previewUrl)
    }

    return {
      success: true,
      data: {
        ...metadata,
        previewUrl,
      },
    }
  },

  resolveEvidencePreview(violation) {
    if (!violation) return null

    if (violation.evidenceRefId && memoryPreviewRegistry.has(violation.evidenceRefId)) {
      return memoryPreviewRegistry.get(violation.evidenceRefId)
    }

    if (
      typeof violation.evidenceImage === 'string' &&
      violation.evidenceImage.trim().length > 0
    ) {
      return violation.evidenceImage
    }

    if (
      typeof violation.evidenceUrl === 'string' &&
      violation.evidenceUrl.trim().length > 0
    ) {
      return violation.evidenceUrl
    }

    return null
  },
}
