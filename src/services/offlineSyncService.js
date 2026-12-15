/**
 * Local Offline Draft Queue Service for Officer Field Companion.
 * Persists incomplete/offline Violation and Incident drafts in localStorage
 * with explicit sync states and idempotent clientDraftId deduplication.
 */

const STORAGE_KEY = 'stms_offline_field_drafts_v1'

function readStorage() {
  if (typeof window === 'undefined' || !window.localStorage) return []
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function writeStorage(list) {
  if (typeof window === 'undefined' || !window.localStorage) return
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(list))
}

export const offlineSyncService = {
  getDrafts(officerId = null) {
    const all = readStorage()
    return officerId ? all.filter((d) => d.officerId === officerId) : all
  },

  saveDraft({ officerId, kind, payload, clientDraftId = null }) {
    const drafts = readStorage()
    const id =
      clientDraftId ||
      `DRF-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`
    const existingIdx = drafts.findIndex((d) => d.clientDraftId === id)

    // Prevent duplicate re-queuing if already synchronized
    if (existingIdx >= 0 && drafts[existingIdx].syncStatus === 'Synchronized') {
      return drafts[existingIdx]
    }

    const record = {
      clientDraftId: id,
      officerId,
      kind, // 'violation' | 'incident'
      payload,
      syncStatus:
        typeof navigator !== 'undefined' && navigator.onLine === false
          ? 'Locally Saved'
          : 'Pending Synchronization',
      lastError: '',
      syncedRecordId: null,
      updatedAt: new Date().toISOString(),
    }

    if (existingIdx >= 0) {
      drafts[existingIdx] = record
    } else {
      drafts.unshift(record)
    }
    writeStorage(drafts)
    return record
  },

  markSynchronized(clientDraftId, syncedRecordId) {
    const drafts = readStorage()
    const updated = drafts.map((d) =>
      d.clientDraftId === clientDraftId
        ? {
            ...d,
            syncStatus: 'Synchronized',
            syncedRecordId: syncedRecordId || d.syncedRecordId,
            lastError: '',
            updatedAt: new Date().toISOString(),
          }
        : d
    )
    writeStorage(updated)
    return updated
  },

  markSyncFailed(clientDraftId, errorMessage) {
    const drafts = readStorage()
    const updated = drafts.map((d) =>
      d.clientDraftId === clientDraftId
        ? {
            ...d,
            syncStatus: 'Pending Synchronization',
            lastError: String(errorMessage || 'Sync failed'),
            updatedAt: new Date().toISOString(),
          }
        : d
    )
    writeStorage(updated)
    return updated
  },

  removeDraft(clientDraftId) {
    const next = readStorage().filter((d) => d.clientDraftId !== clientDraftId)
    writeStorage(next)
    return next
  },
}
