/**
 * Evidence Storage Abstraction (Firebase Spark Plan Compatible).
 *
 * Firebase Cloud Storage is disabled so the platform stays within the
 * Firebase Spark (Free) tier.
 * - Local image uploads create ephemeral browser-session object URLs for preview
 *   only; large Base64 payloads and object URLs are NEVER persisted in Firestore.
 */

const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024 // 5 MB

const memoryPreviewRegistry = new Map()

export const EVIDENCE_TYPES = [
  'Officer Photo',
  'Camera Frame',
  'Dashcam Snapshot',
  'Field Observation Log',
]

export const evidenceStorageService = {
  isPermanentUploadSupported() {
    return false
  },

  getStoragePolicyNotice() {
    return 'Firebase Cloud Storage is disabled to remain compatible with the Firebase Spark (Free) plan. Selecting a local image creates a temporary browser-session preview only; metadata references are stored in Firestore.'
  },

  registerLocalImageUpload(file) {
    if (!file) {
      return { success: false, error: 'Please select an image file to preview.' }
    }

    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      return {
        success: false,
        error: 'Unsupported file type. Select a JPG, PNG, or WEBP image.',
      }
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      return {
        success: false,
        error: 'Image file exceeds the 5 MB size limit.',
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

  /**
   * Resolves an evidence image URL only when a real image or session preview exists.
   * Returns null under Spark Storage-disabled mode when only metadata exists.
   */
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
