/**
 * Dynamic browser-only loader for Google Maps JavaScript API.
 * Strictly reads VITE_GOOGLE_MAPS_BROWSER_KEY (never server keys), detects
 * billing/referrer auth failures via window.gm_authFailure, and never embeds
 * hardcoded fallback keys.
 */

let googleMapsPromise = null
let loadedBrowserKey = ''

export function resetGoogleMapsLoaderForTests() {
  googleMapsPromise = null
  loadedBrowserKey = ''
}

export function loadGoogleMapsSdk(browserKey, { timeoutMs = 12000 } = {}) {
  const cleanKey = String(browserKey || '').trim()
  if (!cleanKey) {
    return Promise.reject(
      new Error(
        'Google Maps browser key is missing (VITE_GOOGLE_MAPS_BROWSER_KEY). Falling back to Mappls/Leaflet.'
      )
    )
  }

  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(
      new Error('Google Maps JavaScript API can only load in a browser environment.')
    )
  }

  if (window.google?.maps?.Map && loadedBrowserKey === cleanKey) {
    return Promise.resolve(window.google.maps)
  }

  if (googleMapsPromise && loadedBrowserKey === cleanKey) {
    return googleMapsPromise
  }

  loadedBrowserKey = cleanKey
  googleMapsPromise = new Promise((resolve, reject) => {
    const callbackName = `__stmsGoogleMapsInit_${Date.now()}`
    let settled = false
    const previousAuthFailure = window.gm_authFailure

    const cleanup = () => {
      delete window[callbackName]
      if (previousAuthFailure) {
        window.gm_authFailure = previousAuthFailure
      } else {
        delete window.gm_authFailure
      }
    }

    const timer = window.setTimeout(() => {
      if (settled) return
      settled = true
      cleanup()
      googleMapsPromise = null
      reject(
        new Error(
          'Google Maps JavaScript API timed out while loading. Falling back to Mappls/Leaflet.'
        )
      )
    }, timeoutMs)

    window.gm_authFailure = () => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      cleanup()
      googleMapsPromise = null
      reject(
        new Error(
          'Google Maps authentication/billing failure (check billing status and HTTP referrer restrictions).'
        )
      )
    }

    window[callbackName] = () => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      cleanup()
      if (window.google?.maps?.Map) {
        resolve(window.google.maps)
      } else {
        googleMapsPromise = null
        reject(new Error('Google Maps SDK loaded without exposing window.google.maps.Map.'))
      }
    }

    const existing = document.querySelector('script[data-stms-google-maps-sdk="true"]')
    if (existing) existing.remove()

    const script = document.createElement('script')
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(cleanKey)}&callback=${callbackName}&loading=async`
    script.async = true
    script.defer = true
    script.dataset.stmsGoogleMapsSdk = 'true'
    script.onerror = () => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      cleanup()
      googleMapsPromise = null
      reject(
        new Error(
          'Unable to load Google Maps JavaScript API script. Falling back to Mappls/Leaflet.'
        )
      )
    }

    document.head.appendChild(script)
  })

  return googleMapsPromise
}
