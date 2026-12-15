import { getFirebaseAuth } from '../firebase/firebaseAuth.js'

/**
 * Modular ANPR (Automatic Number Plate Recognition) Service Adapter.
 * Uses the Vercel Serverless Function proxy (`/api/anpr-scan` by default, or
 * optional `VITE_ANPR_API_URL`) backed by Plate Recognizer Snapshot Cloud API.
 * Never embeds or exposes `PLATE_RECOGNIZER_API_TOKEN` in client bundles and
 * never fabricates license plate strings or automatically issues challans.
 */

const EXPLICIT_ANPR_ENDPOINT = (import.meta.env?.VITE_ANPR_API_URL || '').trim()
const DEFAULT_PROXY_ENDPOINT = '/api/anpr-scan'
const MAX_UPLOAD_BYTES = 3 * 1024 * 1024
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

let proxyConfiguredState = Boolean(EXPLICIT_ANPR_ENDPOINT)
let proxyStatusChecked = false

function resolveEndpoint() {
  if (EXPLICIT_ANPR_ENDPOINT) return EXPLICIT_ANPR_ENDPOINT
  if (
    typeof window !== 'undefined' &&
    /^https?:/i.test(window.location?.protocol || '')
  ) {
    return DEFAULT_PROXY_ENDPOINT
  }
  return ''
}

export const anprService = {
  isConfigured() {
    return Boolean(EXPLICIT_ANPR_ENDPOINT || proxyConfiguredState)
  },

  isStatusChecked() {
    return Boolean(EXPLICIT_ANPR_ENDPOINT || proxyStatusChecked)
  },

  getStatusSummary() {
    if (EXPLICIT_ANPR_ENDPOINT) {
      return `Plate Recognizer / ANPR endpoint configured (${EXPLICIT_ANPR_ENDPOINT}).`
    }
    if (proxyConfiguredState) {
      return 'Plate Recognizer Snapshot Cloud API active via secure serverless proxy (/api/anpr-scan). API token stays server-side.'
    }
    return 'ANPR serverless proxy awaiting PLATE_RECOGNIZER_API_TOKEN on server. Manual plate entry + registry lookup remains active.'
  },

  async checkStatus() {
    if (EXPLICIT_ANPR_ENDPOINT) {
      proxyConfiguredState = true
      proxyStatusChecked = true
      return { configured: true, provider: 'Configured Endpoint' }
    }
    const endpoint = resolveEndpoint()
    if (!endpoint) {
      proxyConfiguredState = false
      proxyStatusChecked = true
      return { configured: false }
    }
    try {
      const response = await fetch(endpoint, {
        method: 'GET',
        signal: AbortSignal.timeout(6000),
      })
      if (!response.ok) {
        proxyConfiguredState = false
        proxyStatusChecked = true
        return { configured: false }
      }
      const data = await response.json()
      proxyConfiguredState = Boolean(data?.configured)
      proxyStatusChecked = true
      return {
        configured: proxyConfiguredState,
        provider: data?.provider || 'Plate Recognizer Snapshot Cloud API',
      }
    } catch {
      proxyConfiguredState = false
      proxyStatusChecked = true
      return { configured: false }
    }
  },

  async recognizePlate(imageFile, { regions = '' } = {}) {
    if (!imageFile) {
      return {
        success: false,
        available: this.isConfigured(),
        error: 'Please select an image file before running recognition.',
      }
    }

    const endpoint = resolveEndpoint()
    if (!endpoint) {
      return {
        success: false,
        available: false,
        error:
          'ANPR OCR service is not connected (VITE_ANPR_API_URL is unset and browser proxy is unavailable). Enter the registration plate manually below to search the vehicle registry.',
      }
    }

    if (imageFile.size && imageFile.size > MAX_UPLOAD_BYTES) {
      return {
        success: false,
        available: this.isConfigured(),
        error: 'Selected image exceeds the 3 MB snapshot upload limit. Choose a smaller image.',
      }
    }

    if (
      imageFile.type &&
      !ALLOWED_MIME_TYPES.has(String(imageFile.type).toLowerCase())
    ) {
      return {
        success: false,
        available: this.isConfigured(),
        error: 'Unsupported image format. Please upload a JPG, PNG, or WEBP vehicle image.',
      }
    }

    try {
      const formData = new FormData()
      formData.append('upload', imageFile)
      if (regions && String(regions).trim() && regions !== 'auto') {
        formData.append('regions', String(regions).trim().toLowerCase())
      }

      const auth = getFirebaseAuth()
      const currentUser = auth?.currentUser
      if (!currentUser) {
        return {
          success: false,
          available: this.isConfigured(),
          error: 'Please sign in with an authorized traffic officer or administrator account before using ANPR.',
        }
      }
      const idToken = await currentUser.getIdToken()
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { Authorization: `Bearer ${idToken}` },
        body: formData,
        signal: AbortSignal.timeout(16000),
      })

      let data = null
      try {
        data = await response.json()
      } catch {
        data = null
      }

      if (!response.ok) {
        const isNotConfigured =
          response.status === 503 || data?.code === 'ANPR_NOT_CONFIGURED'
        if (isNotConfigured) {
          proxyConfiguredState = false
        }
        return {
          success: false,
          available: !isNotConfigured,
          error:
            data?.error ||
            `ANPR service returned HTTP ${response.status}. Enter plate manually.`,
        }
      }

      proxyConfiguredState = true
      const plate = String(data?.plate || data?.registrationNumber || '')
        .toUpperCase()
        .replace(/[^A-Z0-9-]/g, '')

      if (!data?.success || !plate) {
        return {
          success: false,
          available: true,
          error:
            data?.error ||
            'Plate Recognizer did not detect a legible license plate. Enter the plate manually.',
        }
      }

      return {
        success: true,
        available: true,
        plate,
        confidence:
          typeof data?.confidence === 'number' ? data.confidence : null,
        detectionScore:
          typeof data?.detectionScore === 'number' ? data.detectionScore : null,
        region: data?.region || null,
        vehicle: data?.vehicle || null,
        candidates: Array.isArray(data?.candidates) ? data.candidates : [],
        processingTimeMs:
          typeof data?.processingTimeMs === 'number' ? data.processingTimeMs : null,
      }
    } catch (error) {
      return {
        success: false,
        available: this.isConfigured(),
        error: `ANPR OCR request failed (${error?.message || 'network error'}). Enter plate manually.`,
      }
    }
  },
}
