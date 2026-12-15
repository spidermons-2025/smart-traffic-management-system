import { useEffect, useState } from 'react'
import { CloudOff, RefreshCw, Save, Trash2, Wifi } from 'lucide-react'
import { INCIDENT_CATEGORIES, INCIDENT_SEVERITIES } from '../../constants/mobilityConstants'
import { dashboardDataService } from '../../services/dashboardDataService'
import { offlineSyncService } from '../../services/offlineSyncService'
import { DataTable } from '../dashboard/DataTable'
import { StatusBadge } from '../dashboard/StatusBadge'
import { Alert } from '../ui/Alert'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { InputField } from '../ui/InputField'
import { PageHeader } from '../ui/PageHeader'

/**
 * Officer Field Companion Offline Draft & Synchronization Queue.
 * Saves incomplete or offline field incident reports locally, prevents duplicate
 * submissions using idempotent clientDraftId tracking, and syncs to Firestore when online.
 */
export function OfflineDraftQueuePanel({ currentUser, onSynced, onNotify }) {
  const uid = currentUser?.uid || currentUser?.id
  const [isOnline, setIsOnline] = useState(
    () => typeof navigator === 'undefined' || navigator.onLine !== false
  )
  const [drafts, setDrafts] = useState(() => offlineSyncService.getDrafts(uid))
  const [category, setCategory] = useState(INCIDENT_CATEGORIES[0])
  const [severity, setSeverity] = useState('Medium')
  const [location, setLocation] = useState('')
  const [description, setDescription] = useState('')
  const [syncingId, setSyncingId] = useState(null)

  useEffect(() => {
    const onOnline = () => setIsOnline(true)
    const onOffline = () => setIsOnline(false)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  const reloadDrafts = () => setDrafts(offlineSyncService.getDrafts(uid))

  const handleSaveLocalDraft = (e) => {
    e.preventDefault()
    if (!location.trim() || !description.trim()) return
    offlineSyncService.saveDraft({
      officerId: uid,
      kind: 'incident',
      payload: {
        category,
        severity,
        location: location.trim(),
        description: description.trim(),
      },
    })
    setLocation('')
    setDescription('')
    reloadDrafts()
    onNotify?.({
      variant: 'info',
      title: 'Field Draft Saved Locally',
      message: 'Draft preserved in local browser queue ready for synchronization.',
    })
  }

  const handleSyncDraft = async (draft) => {
    if (draft.syncStatus === 'Synchronized') return
    setSyncingId(draft.clientDraftId)
    const res = await dashboardDataService.reportIncident(draft.payload, currentUser)
    setSyncingId(null)
    if (!res.success) {
      offlineSyncService.markSyncFailed(draft.clientDraftId, res.error)
      reloadDrafts()
      onNotify?.({
        variant: 'error',
        title: 'Synchronization Failed',
        message: res.error,
      })
      return
    }
    offlineSyncService.markSynchronized(
      draft.clientDraftId,
      res.data?.incidentId || 'Synced'
    )
    reloadDrafts()
    onSynced?.()
    onNotify?.({
      variant: 'success',
      title: 'Draft Synchronized to Firestore',
      message: res.message,
    })
  }

  const handleDeleteDraft = (clientDraftId) => {
    offlineSyncService.removeDraft(clientDraftId)
    reloadDrafts()
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Field Connectivity Resilience"
        title="Officer Field Companion & Offline Queue"
        description="Save field incident reports locally during weak mobile coverage, preserve drafts across reloads, and synchronize safely without duplicates."
        badges={
          <Badge variant={isOnline ? 'green' : 'amber'}>
            {isOnline ? (
              <>
                <Wifi className="h-3 w-3" aria-hidden="true" />
                Online — Sync Ready
              </>
            ) : (
              <>
                <CloudOff className="h-3 w-3" aria-hidden="true" />
                Offline Mode — Saving Locally
              </>
            )}
          </Badge>
        }
      />

      {!isOnline && (
        <Alert variant="warning" title="Network Offline Detected">
          New submissions are saved locally under an idempotent draft ID and will remain
          queued until connectivity returns.
        </Alert>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleSaveLocalDraft}
          className="lg:col-span-5 rounded-xl border border-[#DDE5F0] bg-white p-5 space-y-4"
        >
          <h2 className="text-sm font-bold text-[#17243A] border-b border-slate-100 pb-2.5">
            Quick Offline Field Incident Draft
          </h2>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="off-cat" className="block text-xs font-medium text-slate-700">
                Category
              </label>
              <select
                id="off-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-xs"
              >
                {INCIDENT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="off-sev" className="block text-xs font-medium text-slate-700">
                Severity
              </label>
              <select
                id="off-sev"
                value={severity}
                onChange={(e) => setSeverity(e.target.value)}
                className="h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-xs"
              >
                {INCIDENT_SEVERITIES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <InputField
            id="off-loc"
            label="Location *"
            placeholder="e.g. AJC Bose Flyover West Ramp"
            required
            value={location}
            onChange={(e) => setLocation(e.target.value)}
          />
          <div className="space-y-1">
            <label htmlFor="off-desc" className="block text-xs font-medium text-slate-700">
              Field Observation *
            </label>
            <textarea
              id="off-desc"
              rows={3}
              required
              placeholder="Describe field situation (min 10 chars for sync)..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <Button type="submit" variant="primary" size="sm" className="w-full">
            <Save className="h-3.5 w-3.5 text-[#FFB547]" aria-hidden="true" />
            Save Local Field Draft
          </Button>
        </form>

        <div className="lg:col-span-7">
          <DataTable
            rows={drafts}
            rowKey="clientDraftId"
            emptyTitle="No offline drafts queued"
            emptyDescription="Saved field drafts appear here with their synchronization state."
            columns={[
              {
                key: 'clientDraftId',
                label: 'Draft ID',
                render: (d) => (
                  <span className="font-mono text-xs font-semibold text-[#101B32]">
                    {d.clientDraftId}
                  </span>
                ),
              },
              {
                key: 'summary',
                label: 'Draft Summary',
                render: (d) => (
                  <div className="text-xs">
                    <p className="font-semibold text-[#17243A]">
                      {d.payload?.category} — {d.payload?.location}
                    </p>
                    {d.lastError && (
                      <p className="text-red-600 font-medium">{d.lastError}</p>
                    )}
                    {d.syncedRecordId && (
                      <p className="font-mono text-emerald-700">
                        Firestore ID: {d.syncedRecordId}
                      </p>
                    )}
                  </div>
                ),
              },
              {
                key: 'syncStatus',
                label: 'Sync State',
                render: (d) => (
                  <StatusBadge
                    status={
                      d.syncStatus === 'Synchronized'
                        ? 'Approved'
                        : d.syncStatus === 'Locally Saved'
                          ? 'Pending'
                          : 'Assigned'
                    }
                    className="hidden"
                  />
                ),
              },
              {
                key: 'syncLabel',
                label: 'Queue Status',
                render: (d) => (
                  <Badge
                    variant={
                      d.syncStatus === 'Synchronized'
                        ? 'green'
                        : d.syncStatus === 'Locally Saved'
                          ? 'amber'
                          : 'cyan'
                    }
                  >
                    {d.syncStatus}
                  </Badge>
                ),
              },
              {
                key: 'actions',
                label: 'Actions',
                render: (d) => (
                  <div className="flex items-center gap-1.5">
                    {d.syncStatus !== 'Synchronized' && (
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={!isOnline || syncingId === d.clientDraftId}
                        onClick={() => handleSyncDraft(d)}
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        Sync
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDeleteDraft(d.clientDraftId)}
                      aria-label={`Remove draft ${d.clientDraftId}`}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                    </Button>
                  </div>
                ),
              },
            ]}
          />
        </div>
      </div>
    </div>
  )
}
