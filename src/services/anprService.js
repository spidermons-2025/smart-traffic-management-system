/**
 * Modular ANPR (Automatic Number Plate Recognition) Service Adapter.
 * Connects to an external OCR / ANPR inference endpoint ONLY when `VITE_ANPR_API_URL`
 * is explicitly configured. Never fabricates plate strings or camera feeds.
 */

const ANPR_ENDPOINT = (import.meta.env?.VITE_ANPR_API_URL || '').trim()

export const anprService = {
  isConfigured() {
    return Boolean(ANPR_ENDPOINT)
  },

  getStatusSummary() {
    return ANPR_ENDPOINT
      ? `ANPR OCR endpoint configured (${ANPR_ENDPOINT})`
      : 'No ANPR OCR engine configured (VITE_ANPR_API_URL unset). Manual plate entry + registry lookup remains active.'
  },

  async recognizePlate(imageFile) {
    if (!imageFile) {
      return {
        success: false,
        available: this.isConfigured(),
        error: 'Please select an image file before running recognition.',
      }
    }

    if (!ANPR_ENDPOINT) {
      return {
        success: false,
        available: false,
        error:
          'ANPR OCR service is not connected (VITE_ANPR_API_URL is unset). Enter the registration plate manually below to search the vehicle registry.',
      }
    }

    try {
      const formData = new FormData()
      formData.append('image', imageFile)
      const response = await fetch(ANPR_ENDPOINT, {
        method: 'POST',
        body: formData,
        signal: AbortSignal.timeout(12000),
      })
      if (!response.ok) {
        return {
          success: false,
          available: true,
          error: `ANPR service returned HTTP ${response.status}. Verify plate manually.`,
        }
      }
      const data = await response.json()
      const plate = String(data?.plate || data?.registrationNumber || '')
        .toUpperCase()
        .replace(/[^A-Z0-9-]/g, '')
      if (!plate) {
        return {
          success: false,
          available: true,
          error: 'ANPR OCR did not return a recognizable plate. Enter manually.',
        }
      }
      return {
        success: true,
        available: true,
        plate,
        confidence:
          typeof data?.confidence === 'number' ? data.confidence : null,
      }
    } catch (error) {
      return {
        success: false,
        available: true,
        error: `ANPR OCR request failed (${error?.message || 'network error'}). Enter plate manually.`,
      }
    }
  },
}
