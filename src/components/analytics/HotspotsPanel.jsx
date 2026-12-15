import { lazy, Suspense, useState } from 'react'
import { CloudRain, Compass, MapPin } from 'lucide-react'
import { googleServices } from '../../services/googleServices'
import { Alert } from '../ui/Alert'
import { Badge } from '../ui/Badge'
import { UpcomingModulePlaceholder } from '../dashboard/UpcomingModulePlaceholder'

const MapplsHotspotMap = lazy(() =>
  import('./MapplsHotspotMap').then((m) => ({ default: m.MapplsHotspotMap }))
)

function formatInr(amount) {
  return `₹${Number(amount || 0).toLocaleString('en-IN')}`
}

/**
 * Violation Hotspots module.
 * Uses only recorded location names and authentic latitude/longitude coordinates
 * when present. Never invents coordinates or equates violations with accident black spots.
 */
export function HotspotsPanel({
  hotspots,
  incidents = [],
  junctions = [],
  onSelectLocation,
}) {
  const locations = hotspots?.locations || []
  const coordPoints = hotspots?.coordinatePoints || []
  const [hotspotWeather, setHotspotWeather] = useState(null)
  const [weatherNotice, setWeatherNotice] = useState('')
  const [weatherLoading, setWeatherLoading] = useState(false)

  const handleCheckHotspotWeather = async () => {
    const target = coordPoints[0]
    if (!target) {
      setWeatherNotice('No geocoded hotspot coordinates available for weather lookup.')
      return
    }
    setWeatherLoading(true)
    setWeatherNotice('')
    const res = await googleServices.fetchCurrentWeather({
      lat: target.latitude,
      lng: target.longitude,
    })
    setWeatherLoading(false)
    if (!res.success) {
      setHotspotWeather(null)
      setWeatherNotice(res.error || 'Google Weather API unavailable.')
      return
    }
    setHotspotWeather({ location: target.location || 'Top Hotspot', data: res.data })
  }

  // Compute bounding box strictly from existing recorded coordinates
  const lats = coordPoints.map((p) => p.latitude)
  const lngs = coordPoints.map((p) => p.longitude)
  const minLat = lats.length ? Math.min(...lats) : 0
  const maxLat = lats.length ? Math.max(...lats) : 1
  const minLng = lngs.length ? Math.min(...lngs) : 0
  const maxLng = lngs.length ? Math.max(...lngs) : 1
  const latSpan = Math.max(0.005, maxLat - minLat)
  const lngSpan = Math.max(0.005, maxLng - minLng)

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-[#101B2D]">
            Violation Hotspots — Based on Recorded Violation Data
          </h3>
          <p className="text-xs text-slate-500">
            Locations ranked by recorded violation frequency, category mix, approval
            rate, and valid challan exposure (click any location to inspect records)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {coordPoints.length > 0 && (
            <button
              type="button"
              onClick={handleCheckHotspotWeather}
              disabled={weatherLoading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              <CloudRain className="h-3.5 w-3.5 text-sky-600" aria-hidden="true" />
              {weatherLoading ? 'Checking Weather...' : 'Hotspot Weather'}
            </button>
          )}
          <Badge variant="amber">
            <MapPin className="h-3 w-3" aria-hidden="true" />
            {locations.length} Locations
          </Badge>
        </div>
      </div>

      {weatherNotice && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          {weatherNotice}
        </div>
      )}
      {hotspotWeather && (
        <div className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900">
          <strong>{hotspotWeather.location} Weather:</strong>{' '}
          {hotspotWeather.data?.weatherCondition?.description?.text || 'Recorded'}{' '}
          {hotspotWeather.data?.temperature?.degrees !== undefined
            ? `(${hotspotWeather.data.temperature.degrees}°${hotspotWeather.data.temperature.unit === 'FAHRENHEIT' ? 'F' : 'C'})`
            : ''}
        </div>
      )}

      <Alert
        variant="warning"
        title="Important Road Safety Interpretation Notice"
      >
        A high volume of recorded violations at a corridor does <strong>NOT</strong>{' '}
        prove it is an accident-prone area or confirmed accident black spot. Camera
        placement and enforcement patrol focus influence recorded violation counts.
      </Alert>

      {locations.length === 0 && incidents.length === 0 ? (
        <div className="rounded-md border border-dashed border-slate-200 bg-[#F5F7FA] p-8 text-center text-xs text-slate-500">
          No valid location records available for the active filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Interactive Mappls Maps SDK v3.0 Spatial View with Coordinate Plot Fallback */}
          <div className="xl:col-span-7 space-y-3">
            <Suspense
              fallback={
                <div className="flex h-[320px] items-center justify-center rounded-xl border border-slate-200 bg-[#F5F7FA] text-xs text-slate-500">
                  Initializing Mappls Hotspot Map...
                </div>
              }
            >
              <MapplsHotspotMap
                incidents={incidents}
                hotspotPoints={coordPoints}
                junctions={junctions}
                onSelectLocation={onSelectLocation}
                fallbackVisual={
                  <div className="rounded-lg border border-slate-200 bg-[#F5F7FA] p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#101B2D]">
                        <Compass className="h-3.5 w-3.5 text-[#F5A623]" aria-hidden="true" />
                        Recorded Coordinate Plot (Fallback)
                      </p>
                      <span className="font-mono text-[11px] text-slate-500">
                        {coordPoints.length} geocoded • {hotspots?.unmappedLocationsCount || 0}{' '}
                        without coords
                      </span>
                    </div>

                    {coordPoints.length === 0 ? (
                      <div className="flex h-48 items-center justify-center rounded border border-dashed border-slate-300 bg-white p-4 text-center text-xs text-slate-500">
                        No records in the active filter set contain latitude/longitude
                        coordinates. Coordinates are never fabricated.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <svg
                          viewBox="0 0 320 200"
                          role="img"
                          aria-label="Scatter plot of recorded violation coordinates"
                          className="w-full h-48 rounded border border-slate-200 bg-white"
                        >
                          <line x1="20" y1="50" x2="300" y2="50" stroke="#e2e8f0" strokeDasharray="3 3" />
                          <line x1="20" y1="100" x2="300" y2="100" stroke="#e2e8f0" strokeDasharray="3 3" />
                          <line x1="20" y1="150" x2="300" y2="150" stroke="#e2e8f0" strokeDasharray="3 3" />
                          <line x1="80" y1="20" x2="80" y2="180" stroke="#e2e8f0" strokeDasharray="3 3" />
                          <line x1="160" y1="20" x2="160" y2="180" stroke="#e2e8f0" strokeDasharray="3 3" />
                          <line x1="240" y1="20" x2="240" y2="180" stroke="#e2e8f0" strokeDasharray="3 3" />

                          {coordPoints.map((pt) => {
                            const x = 35 + ((pt.longitude - minLng) / lngSpan) * 250
                            const y = 165 - ((pt.latitude - minLat) / latSpan) * 130
                            const r = Math.min(14, 6 + pt.totalViolations * 2)
                            return (
                              <g
                                key={pt.location}
                                onClick={() => onSelectLocation?.(pt.location)}
                                className="cursor-pointer"
                              >
                                <circle
                                  cx={x}
                                  cy={y}
                                  r={r}
                                  fill="#F5A623"
                                  fillOpacity="0.85"
                                  stroke="#101B2D"
                                  strokeWidth="1.5"
                                />
                                <text
                                  x={x}
                                  y={y - r - 4}
                                  textAnchor="middle"
                                  fontSize="9"
                                  fill="#101B2D"
                                  fontWeight="600"
                                >
                                  {pt.location.split(' ').slice(0, 2).join(' ')}
                                </text>
                              </g>
                            )
                          })}
                        </svg>
                        <p className="text-[11px] text-slate-500">
                          Plotted exclusively from records with valid numeric{' '}
                          <span className="font-mono">latitude</span> and{' '}
                          <span className="font-mono">longitude</span>. Locations missing
                          coordinates appear only in the ranked table.
                        </p>
                      </div>
                    )}
                  </div>
                }
              />
            </Suspense>
          </div>

          {/* Ranked Location Table */}
          <div className="xl:col-span-5 overflow-x-auto rounded-lg border border-slate-200 self-start">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-[#F5F7FA] text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                <tr>
                  <th className="px-3.5 py-2.5">Location</th>
                  <th className="px-3.5 py-2.5">Violations</th>
                  <th className="px-3.5 py-2.5">Top Category</th>
                  <th className="px-3.5 py-2.5">Approval Rate</th>
                  <th className="px-3.5 py-2.5">Challan Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {locations.map((loc) => (
                  <tr
                    key={loc.location}
                    onClick={() => onSelectLocation?.(loc.location)}
                    className="hover:bg-slate-50 cursor-pointer"
                  >
                    <td className="px-3.5 py-2.5">
                      <p className="font-semibold text-[#101B2D]">{loc.location}</p>
                      <p className="font-mono text-[10px] text-slate-400">
                        {loc.hasCoordinates
                          ? `${loc.latitude}, ${loc.longitude}`
                          : 'Coordinates not recorded'}
                      </p>
                    </td>
                    <td className="px-3.5 py-2.5 font-mono font-bold text-[#101B2D]">
                      {loc.totalViolations}
                    </td>
                    <td className="px-3.5 py-2.5 text-slate-700">
                      {loc.topCategory}
                    </td>
                    <td className="px-3.5 py-2.5">
                      {loc.approvedCount + loc.rejectedCount > 0 ? (
                        <span className="font-medium text-emerald-700">
                          {loc.approvalRate}%
                        </span>
                      ) : (
                        <span className="text-slate-400">Pending</span>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 font-semibold text-[#101B2D]">
                      {formatInr(loc.totalChallanAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Future Integration Placeholder for Actual Accident Data */}
      <UpcomingModulePlaceholder
        title="Accident-Data Correlation & Confirmed Black-Spot Analysis"
        targetPhase="Planned Integration"
        description="Official municipal collision logs, injury severity datasets, and road-geometry risk overlays are excluded from this prototype. No accident statistics are fabricated here."
        plannedItems={[
          'Ingestion of verified police collision & FIR severity datasets',
          'Cross-correlation of violation corridors against collision density',
        ]}
        className="border-amber-200 bg-[#FEF3D9]/40"
      />
    </div>
  )
}
