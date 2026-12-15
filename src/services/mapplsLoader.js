/**
 * Dynamic loader for the official Mappls Web Maps JS SDK v3.0 and Search Plugin.
 * Loads strictly in browser environments using VITE_MAPPLS_API_KEY and never embeds
 * fallback keys or exposes server secrets.
 */

let sdkLoadPromise = null
let loadedSdkKey = ''
let pluginsLoadPromise = null
let loadedPluginsKey = ''

export function resetMapplsLoaderForTests() {
  sdkLoadPromise = null
  loadedSdkKey = ''
  pluginsLoadPromise = null
  loadedPluginsKey = ''
}

export function loadMapplsSdk(apiKey, { timeoutMs = 12000 } = {}) {
  const cleanKey = String(apiKey || '').trim()
  if (!cleanKey) {
    return Promise.reject(
      new Error('Mappls API key is missing (set VITE_MAPPLS_API_KEY in environment configuration).')
    )
  }

  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('Mappls Web SDK can only load in a browser environment.'))
  }

  if (window.mappls?.Map && loadedSdkKey === cleanKey) {
    return Promise.resolve(window.mappls)
  }

  if (sdkLoadPromise && loadedSdkKey === cleanKey) {
    return sdkLoadPromise
  }

  loadedSdkKey = cleanKey
  sdkLoadPromise = new Promise((resolve, reject) => {
    const callbackName = `__stmsMapplsInit_${Date.now()}`
    let settled = false

    const timer = window.setTimeout(() => {
      if (settled) return
      settled = true
      delete window[callbackName]
      sdkLoadPromise = null
      reject(
        new Error(
          'Mappls Web Maps SDK timed out while loading. Verify network connectivity and allowed domain whitelist.'
        )
      )
    }, timeoutMs)

    window[callbackName] = () => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      delete window[callbackName]
      if (window.mappls?.Map) {
        resolve(window.mappls)
      } else {
        sdkLoadPromise = null
        reject(new Error('Mappls SDK loaded without exposing window.mappls.Map.'))
      }
    }

    const existingScript = document.querySelector('script[data-stms-mappls-sdk="true"]')
    if (existingScript) {
      existingScript.remove()
    }

    const script = document.createElement('script')
    script.src = `https://apis.mappls.com/advancedmaps/api/${encodeURIComponent(cleanKey)}/map_sdk?v=3.0&layer=vector&callback=${callbackName}`
    script.async = true
    script.defer = true
    script.dataset.stmsMapplsSdk = 'true'
    script.onerror = () => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      delete window[callbackName]
      sdkLoadPromise = null
      reject(
        new Error(
          'Unable to load Mappls Web Maps SDK (HTTP 401/ORB/CORS). Verify VITE_MAPPLS_API_KEY is an active Web Maps JS v3.0 SDK key and whitelist http://localhost:5173/* and https://smart-traffic-management-system-kappa.vercel.app/* under Allowed Referrers in Mappls Console.'
        )
      )
    }

    document.head.appendChild(script)
  })

  return sdkLoadPromise
}

export function loadMapplsSearchPlugin(apiKey, { timeoutMs = 8000 } = {}) {
  const cleanKey = String(apiKey || '').trim()
  if (!cleanKey || typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve({ available: false })
  }

  if (window.mappls?.search && loadedPluginsKey === cleanKey) {
    return Promise.resolve({ available: true })
  }

  if (pluginsLoadPromise && loadedPluginsKey === cleanKey) {
    return pluginsLoadPromise
  }

  loadedPluginsKey = cleanKey
  pluginsLoadPromise = new Promise((resolve) => {
    const timer = window.setTimeout(() => {
      resolve({ available: Boolean(window.mappls?.search) })
    }, timeoutMs)

    const existing = document.querySelector('script[data-stms-mappls-plugins="true"]')
    if (existing) {
      existing.remove()
    }

    const script = document.createElement('script')
    script.src = `https://apis.mappls.com/advancedmaps/api/${encodeURIComponent(cleanKey)}/map_sdk_plugins?v=3.0&libraries=search`
    script.async = true
    script.defer = true
    script.dataset.stmsMapplsPlugins = 'true'
    script.onload = () => {
      window.clearTimeout(timer)
      resolve({ available: typeof window.mappls?.search === 'function' })
    }
    script.onerror = () => {
      window.clearTimeout(timer)
      resolve({ available: false })
    }
    document.head.appendChild(script)
  })

  return pluginsLoadPromise
}
