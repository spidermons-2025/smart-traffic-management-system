import { buildSampleEvidenceSvg } from '../utils/sampleEvidence'
import { SERVICE_CONFIG } from './serviceConfig'

/**
 * Evidence Storage Abstraction (Spark-Compatible Mode — Phase 7).
 *
 * Firebase Cloud Storage is intentionally disabled so the platform stays on the
 * Firebase Spark (Free) plan.
 * - Static/preset sample evidence frames render via clean inline SVG artwork.
 * - Local image uploads are validated ONLY for ephemeral browser-session preview;
 *   large Base64 payloads and object URLs are NEVER stored in Firestore or localStorage.
 */

const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024 // 5 MB

// In-memory preview registry (ephemeral per page session; never persisted)
const memoryPreviewRegistry = new Map()

export const SAMPLE_EVIDENCE_PRESETS = [
  {
    id: 'preset-junction-cam',
    label: 'Junction Camera Frame (Sample)',
    evidenceType: 'Camera Frame',
    cameraCode: 'CAM-MAN-01',
  },
  {
    id: 'preset-patrol-photo',
    label: 'Field Patrol Snapshot (Sample)',
    evidenceType: 'Officer Photo',
    cameraCode: 'PATROL-UNIT-04',
  },
  {
    id: 'preset-corridor-dashcam',
    label: 'Corridor Dashcam Frame (Sample)',
    evidenceType: 'Dashcam Snapshot',
    cameraCode: 'DASH-ZNA-02',
  },
]

export const EVIDENCE_TYPES = [
  'Officer Photo',
  'Camera Frame',
  'Dashcam Snapshot',
  'Field Observation Log',
]

export const evidenceStorageService = {
  /**
   * Permanent cloud object-storage uploads are intentionally disabled on the Spark plan.
   */
  isPermanentUploadSupported() {
    return false
  },

  getStoragePolicyNotice() {
    return SERVICE_CONFIG.IS_FIREBASE_MODE
      ? 'Firebase Cloud Storage is disabled to maintain Spark (Free) plan compatibility. Selecting a local image creates a temporary browser-session preview only; static sample evidence references are stored in Firestore.'
      : 'Local previews stay in browser memory only (no Base64 data is saved to storage).'
  },

  /**
   * Validates an uploaded image file for type and size, registers an ephemeral
   * object URL preview in memory, and returns lightweight metadata without uploading
   * to Firebase Storage or encoding Base64 into Firestore.
   */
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
   * Resolves an evidence image URL for display.
   * Never resolves persistent cloud URLs from object URLs; falls back cleanly to
   * deterministic sample evidence SVG artwork derived from stored metadata.
   */
  resolveEvidencePreview(violation) {
    if (!violation) return null

    if (violation.evidenceRefId && memoryPreviewRegistry.has(violation.evidenceRefId)) {
      return memoryPreviewRegistry.get(violation.evidenceRefId)
    }

    if (violation.evidenceImage) {
      return violation.evidenceImage
    }

    if (
      typeof violation.evidenceUrl === 'string' &&
      violation.evidenceUrl.startsWith('data:image/svg+xml')
    ) {
      return violation.evidenceUrl
    }

    return buildSampleEvidenceSvg({
      violationId: violation.violationId || violation.id,
      plateNumber: violation.registrationNumber,
      violationType:
        violation.violationType || violation.violationTypeName || 'Traffic Violation',
      location: violation.location,
      timestamp:
        violation.dateTime ||
        `${violation.violationDate || ''} ${violation.violationTime || ''}`.trim(),
      cameraCode:
        violation.evidenceFileName ||
        violation.evidenceReference ||
        violation.cameraCode ||
        violation.evidenceType ||
        'SPARK-SAMPLE-EVIDENCE',
    })
  },
}
