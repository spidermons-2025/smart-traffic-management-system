const sessionCacheClearers = new Set()

/**
 * Registers a zero-coupling cache reset callback so auth logout/session clear
 * does not statically pull heavy dashboard or search service bundles into `/`.
 */
export function registerSessionCacheClearer(fn) {
  if (typeof fn === 'function') {
    sessionCacheClearers.add(fn)
  }
  return () => sessionCacheClearers.delete(fn)
}

export function clearRegisteredSessionCaches() {
  for (const fn of sessionCacheClearers) {
    try {
      fn()
    } catch {
      // ignore individual clearer failures
    }
  }
}
