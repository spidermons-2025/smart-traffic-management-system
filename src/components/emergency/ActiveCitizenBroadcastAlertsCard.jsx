import { useState } from 'react'
import { CheckCircle2, ExternalLink, MapPin, Siren } from 'lucide-react'
import { emergencyNotificationService } from '../../services/emergencyNotificationService'
import { buildGoogleMapsUrl, hasExactCoordinates } from '../../utils/mapLinks'
import { acknowledgeSoundAlert } from '../../utils/soundAlertEngine'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'

/**
 * Renders the active Citizen SOS quick-alert banner for Officers and Admins,
 * providing one-click Google Maps GPS navigation and alert acknowledgement.
 */
export function ActiveCitizenBroadcastAlertsCard({
  alerts = [],
  currentUserId = '',
  onNotify,
}) {
  const [acknowledgingBroadcastId, setAcknowledgingBroadcastId] = useState('')

  if (!Array.isArray(alerts) || alerts.length === 0) {
    return null
  }

  return (
    <div className="rounded-xl border-2 border-red-200 bg-red-50/70 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Siren className="h-5 w-5 text-red-600" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-bold text-red-950">
              Active Citizen Emergency Alerts ({alerts.length})
            </h2>
            <p className="text-xs text-red-800">
              Direct Citizen SOS quick-alerts awaiting acknowledgement by Traffic Command or Field Officers.
            </p>
          </div>
        </div>
      </div>
      <div className="space-y-2">
        {alerts.map((alertItem) => {
          const mapsHref = buildGoogleMapsUrl({
            record: alertItem,
            latitude: alertItem.latitude,
            longitude: alertItem.longitude,
            address: alertItem.locationLabel,
            text: alertItem.message,
          })
          const exactGps = hasExactCoordinates({
            record: alertItem,
            latitude: alertItem.latitude,
            longitude: alertItem.longitude,
            text: alertItem.locationLabel || alertItem.message,
          })

          return (
            <div
              key={alertItem.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-white px-3.5 py-2.5"
            >
              <div className="space-y-0.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="red">{alertItem.priority || 'Critical'}</Badge>
                  <span className="text-xs font-bold text-[#101B2D]">
                    {alertItem.category || 'Citizen Urgent Alert'}
                  </span>
                  <span className="font-mono text-[11px] text-slate-500">
                    {alertItem.broadcastAlertId}
                  </span>
                </div>
                <p className="text-xs text-slate-600 flex flex-wrap items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-red-600 shrink-0" aria-hidden="true" />
                  <span>{alertItem.locationLabel || 'Citizen Location'}</span>
                  <span className="text-slate-400">• {alertItem.timestamp}</span>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {mapsHref && (
                  <a
                    href={mapsHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-[#101B2D] hover:bg-slate-100"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    {exactGps ? 'Open GPS in Map' : 'Open in Map'}
                  </a>
                )}
                <Button
                  variant="primary"
                  size="sm"
                  disabled={
                    !currentUserId ||
                    acknowledgingBroadcastId === alertItem.broadcastAlertId
                  }
                  onClick={async () => {
                    if (!currentUserId) return
                    setAcknowledgingBroadcastId(alertItem.broadcastAlertId)
                    acknowledgeSoundAlert(alertItem.id)
                    try {
                      await emergencyNotificationService.acknowledgeOfficerBroadcast(
                        alertItem.broadcastAlertId,
                        currentUserId
                      )
                      onNotify?.({
                        type: 'success',
                        title: 'Citizen Alert Acknowledged',
                        message: `Alert ${alertItem.broadcastAlertId} acknowledged and cleared from active queue.`,
                      })
                    } catch (err) {
                      onNotify?.({
                        type: 'error',
                        title: 'Acknowledgement Failed',
                        message: err?.message || 'Unable to acknowledge alert.',
                      })
                    } finally {
                      setAcknowledgingBroadcastId('')
                    }
                  }}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {acknowledgingBroadcastId === alertItem.broadcastAlertId
                    ? 'Updating...'
                    : 'Acknowledge Alert'}
                </Button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
