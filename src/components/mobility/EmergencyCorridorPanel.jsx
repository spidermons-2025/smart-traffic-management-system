import { useState } from 'react'
import { Ambulance, CheckCircle2, MapPin, Navigation, Route, XCircle } from 'lucide-react'
import {
  DEFAULT_CITY_CENTER,
  EMERGENCY_VEHICLE_CATEGORIES,
} from '../../constants/mobilityConstants'
import { dashboardDataService } from '../../services/dashboardDataService'
import { googleServices } from '../../services/googleServices'
import { DataTable } from '../dashboard/DataTable'
import { StatusBadge } from '../dashboard/StatusBadge'
import { Alert } from '../ui/Alert'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { InputField } from '../ui/InputField'
import { PageHeader } from '../ui/PageHeader'

function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLon = ((lon2 - lon1) * Math.PI) / 180
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

/**
 * Fetches driving geometry from public OSRM routing service when reachable;
 * cleanly falls back to deterministic straight-line corridor points if offline/blocked.
 */
async function computeEmergencyRoute(originLat, originLng, destLat, destLng) {
  let googleEstimate = null
  try {
    const gRes = await googleServices.computeRoutes({
      origin: { lat: originLat, lng: originLng },
      destination: { lat: destLat, lng: destLng },
    })
    const primary = gRes?.success ? gRes.data?.routes?.[0] : null
    if (primary) {
      const secs = Number.parseInt(String(primary.duration || '0').replace(/s$/i, ''), 10)
      googleEstimate = {
        distanceKm: Number(((Number(primary.distanceMeters) || 0) / 1000).toFixed(2)),
        estimatedMinutes: Math.max(1, Math.round((Number.isFinite(secs) ? secs : 60) / 60)),
      }
    }
  } catch {
    // Graceful fallback to OSRM / straight-line routing when Google Routes is unavailable
  }

  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${originLng},${originLat};${destLng},${destLat}?overview=full&geometries=geojson`
    const resp = await fetch(url, { signal: AbortSignal.timeout(4500) })
    if (resp.ok) {
      const json = await resp.json()
      const route = json?.routes?.[0]
      if (route?.geometry?.coordinates?.length >= 2) {
        return {
          routeCoordinates: route.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
          distanceKm: googleEstimate?.distanceKm ?? Number((route.distance / 1000).toFixed(2)),
          estimatedMinutes:
            googleEstimate?.estimatedMinutes ?? Math.max(1, Math.round(route.duration / 60)),
          routingSource: googleEstimate
            ? 'Google Routes API + OSRM Geometry'
            : 'OSRM Public Road Routing',
        }
      }
    }
  } catch {
    // Expected fallback when offline or OSRM rate-limited
  }
  const distKm =
    googleEstimate?.distanceKm ??
    Number(Math.max(0.5, haversineKm(originLat, originLng, destLat, destLng) * 1.25).toFixed(2))
  return {
    routeCoordinates: [
      [originLat, originLng],
      [(originLat + destLat) / 2, (originLng + destLng) / 2],
      [destLat, destLng],
    ],
    distanceKm: distKm,
    estimatedMinutes:
      googleEstimate?.estimatedMinutes ?? Math.max(2, Math.round((distKm / 45) * 60)),
    routingSource: googleEstimate
      ? 'Google Routes API (Straight-Line Fallback)'
      : 'Simulated Straight-Line Corridor Fallback',
  }
}

/**
 * Emergency Green Corridor Operations Console (Admin / Officer Only).
 * Plans priority emergency paths, identifies affected intersections, and displays
 * explicitly simulated signal-preemption schedules without touching live hardware.
 */
export function EmergencyCorridorPanel({
  emergencies = [],
  junctions = [],
  loading,
  error,
  onRetry,
  currentUser,
  onChanged,
  onOpenMap,
  onNotify,
}) {
  const [form, setForm] = useState({
    vehicleCategory: EMERGENCY_VEHICLE_CATEGORIES[0],
    originName: 'Park Street Trauma Center',
    originLat: String(DEFAULT_CITY_CENTER.lat - 0.018),
    originLng: String(DEFAULT_CITY_CENTER.lng - 0.012),
    destinationName: 'Apollo Emergency Hub',
    destinationLat: '22.5612',
    destinationLng: '88.4018',
  })
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')

  const handleLaunch = async (e) => {
    e.preventDefault()
    setFormError('')
    const oLat = Number(form.originLat)
    const oLng = Number(form.originLng)
    const dLat = Number(form.destinationLat)
    const dLng = Number(form.destinationLng)
    if (!Number.isFinite(oLat) || !Number.isFinite(oLng) || !Number.isFinite(dLat) || !Number.isFinite(dLng)) {
      setFormError('Valid origin and destination coordinates are required.')
      return
    }

    setSubmitting(true)
    const route = await computeEmergencyRoute(oLat, oLng, dLat, dLng)

    // Identify registered junctions near corridor bounding box
    const minLat = Math.min(oLat, dLat) - 0.015
    const maxLat = Math.max(oLat, dLat) + 0.015
    const minLng = Math.min(oLng, dLng) - 0.015
    const maxLng = Math.max(oLng, dLng) + 0.015
    const impacted = junctions.filter(
      (j) =>
        j.latitude >= minLat &&
        j.latitude <= maxLat &&
        j.longitude >= minLng &&
        j.longitude <= maxLng
    )

    const res = await dashboardDataService.createEmergencyOperation(
      {
        ...form,
        originLat: oLat,
        originLng: oLng,
        destinationLat: dLat,
        destinationLng: dLng,
        junctionIds: impacted.map((j) => j.junctionId),
        junctionNames: impacted.map((j) => j.name),
        ...route,
      },
      currentUser
    )
    setSubmitting(false)

    if (!res.success) {
      setFormError(res.error || 'Could not launch emergency corridor.')
      return
    }
    onNotify?.({
      variant: 'success',
      title: 'Emergency Corridor Active (Simulation)',
      message: res.message,
    })
    onChanged?.()
  }

  const handleTransition = async (emergencyId, status) => {
    const res = await dashboardDataService.updateEmergencyStatus(
      emergencyId,
      status,
      currentUser
    )
    if (res.success) {
      onNotify?.({
        variant: 'info',
        title: `Operation ${status}`,
        message: res.message,
      })
      onChanged?.()
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Priority Dispatch"
        title="Emergency Green Corridor Operations"
        description="Calculate priority routes for Ambulances, Fire Services, and Emergency Units, identify corridor intersections, and coordinate simulated signal priority."
        badges={
          <>
            <Badge variant="amber">SIMULATED SIGNAL PRIORITY</Badge>
            <Badge variant="green">LIVE FIRESTORE LOG</Badge>
          </>
        }
        actions={
          onOpenMap && (
            <Button variant="secondary" size="sm" onClick={onOpenMap}>
              <MapPin className="h-4 w-4" aria-hidden="true" />
              Inspect Routes on GIS Map
            </Button>
          )
        }
      />

      <Alert variant="info" title="Operational Safety Disclosure">
        Emergency corridor routing attempts OSRM road geometry and coordinates a{' '}
        <strong>simulated signal priority plan</strong> inside SmartTraffic. Physical road
        signal hardware preemption requires municipal SCADA integration and is not active.
      </Alert>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Request Builder */}
        <form
          onSubmit={handleLaunch}
          className="lg:col-span-5 rounded-xl border border-[#DDE5F0] bg-white p-5 space-y-4"
        >
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Ambulance className="h-4 w-4 text-[#F46B78]" aria-hidden="true" />
            <h2 className="text-sm font-bold text-[#17243A]">
              New Emergency Corridor Plan
            </h2>
          </div>

          {formError && (
            <Alert variant="error" title="Dispatch Error">
              {formError}
            </Alert>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="emg-cat"
              className="block text-sm font-medium text-slate-800"
            >
              Emergency Vehicle Category
            </label>
            <select
              id="emg-cat"
              value={form.vehicleCategory}
              onChange={(e) =>
                setForm((p) => ({ ...p, vehicleCategory: e.target.value }))
              }
              className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
            >
              {EMERGENCY_VEHICLE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <InputField
            id="emg-origin"
            label="Origin Point *"
            value={form.originName}
            required
            onChange={(e) => setForm((p) => ({ ...p, originName: e.target.value }))}
          />
          <div className="grid grid-cols-2 gap-3">
            <InputField
              id="emg-olat"
              label="Origin Lat"
              type="number"
              step="any"
              value={form.originLat}
              onChange={(e) => setForm((p) => ({ ...p, originLat: e.target.value }))}
            />
            <InputField
              id="emg-olng"
              label="Origin Lng"
              type="number"
              step="any"
              value={form.originLng}
              onChange={(e) => setForm((p) => ({ ...p, originLng: e.target.value }))}
            />
          </div>

          <InputField
            id="emg-dest"
            label="Destination Hospital / Zone *"
            value={form.destinationName}
            required
            onChange={(e) => setForm((p) => ({ ...p, destinationName: e.target.value }))}
          />
          <div className="grid grid-cols-2 gap-3">
            <InputField
              id="emg-dlat"
              label="Destination Lat"
              type="number"
              step="any"
              value={form.destinationLat}
              onChange={(e) =>
                setForm((p) => ({ ...p, destinationLat: e.target.value }))
              }
            />
            <InputField
              id="emg-dlng"
              label="Destination Lng"
              type="number"
              step="any"
              value={form.destinationLng}
              onChange={(e) =>
                setForm((p) => ({ ...p, destinationLng: e.target.value }))
              }
            />
          </div>

          <Button type="submit" variant="primary" size="md" className="w-full" disabled={submitting}>
            <Route className="h-4 w-4 text-[#20C6D7]" aria-hidden="true" />
            {submitting ? 'Computing Route & Logging...' : 'Plan & Activate Priority Corridor'}
          </Button>
        </form>

        {/* Active & Historical Corridors */}
        <div className="lg:col-span-7 space-y-4">
          <DataTable
            loading={loading}
            error={error}
            onRetry={onRetry}
            rows={emergencies}
            rowKey="emergencyId"
            emptyTitle="No emergency corridor operations logged"
            emptyDescription="Create an emergency route request on the left to visualize the green corridor and simulated junction preemption."
            columns={[
              {
                key: 'emergencyId',
                label: 'Operation',
                render: (e) => (
                  <div>
                    <p className="font-mono text-xs font-bold text-[#101B32]">
                      {e.emergencyId}
                    </p>
                    <p className="text-xs font-medium text-[#7047FF]">
                      {e.vehicleCategory}
                    </p>
                  </div>
                ),
              },
              {
                key: 'route',
                label: 'Corridor Path',
                render: (e) => (
                  <div className="text-xs">
                    <p className="font-medium text-[#17243A]">
                      {e.originName} → {e.destinationName}
                    </p>
                    <p className="text-[#74839A]">
                      {e.distanceKm} km • ~{e.estimatedMinutes} min ({e.routingSource})
                    </p>
                  </div>
                ),
              },
              {
                key: 'junctions',
                label: 'Junction Priority (Sim)',
                render: (e) => (
                  <span className="text-xs text-slate-600">
                    {e.junctionNames?.length > 0
                      ? e.junctionNames.join(', ')
                      : 'Corridor nodes'}
                  </span>
                ),
              },
              {
                key: 'status',
                label: 'Status',
                render: (e) => <StatusBadge status={e.status} />,
              },
              {
                key: 'actions',
                label: 'Actions',
                render: (e) =>
                  e.status === 'Active' ? (
                    <div className="flex flex-wrap gap-1.5">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleTransition(e.emergencyId, 'Completed')}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                        Complete
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleTransition(e.emergencyId, 'Cancelled')}
                      >
                        <XCircle className="h-3.5 w-3.5 text-red-600" aria-hidden="true" />
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                      <Navigation className="h-3 w-3" aria-hidden="true" />
                      Closed
                    </span>
                  ),
              },
            ]}
          />
        </div>
      </div>
    </div>
  )
}
