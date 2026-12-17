import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  CloudRain,
  Compass,
  ExternalLink,
  Filter,
  Hospital,
  Map as MapIcon,
  MapPin,
  Maximize2,
  Radio,
  Search,
  Users,
  Wifi,
  WifiOff,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { loadMapplsSdk, loadMapplsSearchPlugin } from '../../services/mapplsLoader'
import { googleServices, resolveMapProviderConfig } from '../../services/googleServices'
import {
  buildEmergencyMapMarkers,
  classifyLocationFreshness,
} from '../../services/emergencyTrackingEngine'
import { Badge } from '../ui/Badge'
import { buildGoogleMapsUrl, hasExactCoordinates } from '../../utils/mapLinks'
import { EmergencyPriorityBadge } from './EmergencyPriorityBadge'

const ASSIGNMENT_STATE_LABELS = {
  unassigned: 'Unassigned',
  assigned: 'Assigned',
  responding: 'Responding / On Scene',
  resolved: 'Resolved / Closed',
}

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function EmergencyLiveMapPanel({
  incidents = [],
  assignments = [],
  officerLocations = [],
  connectionState = 'live',
  lastUpdatedAt = null,
  onInspectIncident,
}) {
  const mapContainerRef = useRef(null)
  const mapInstanceRef = useRef(null)
  const markersRef = useRef([])
  const searchInputRef = useRef(null)

  const [categoryFilter, setCategoryFilter] = useState('ALL')
  const [priorityFilter, setPriorityFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [zoneFilter, setZoneFilter] = useState('ALL')
  const [selectedIncidentId, setSelectedIncidentId] = useState('')
  const mapplsKey = import.meta.env.VITE_MAPPLS_API_KEY || ''
  const [mapStatus, setMapStatus] = useState(() => (mapplsKey ? 'loading' : 'fallback')) // 'loading' | 'ready' | 'fallback'
  const [mapError, setMapError] = useState(() =>
    mapplsKey ? '' : 'VITE_MAPPLS_API_KEY is not configured. Showing coordinate & incident fallback.'
  )
  const [searchAvailable, setSearchAvailable] = useState(false)

  const categories = useMemo(
    () => [...new Set(incidents.map((i) => i.incidentType || i.category).filter(Boolean))],
    [incidents]
  )
  const zones = useMemo(
    () => [...new Set(incidents.map((i) => i.assignedZone || i.zone || i.trafficZone).filter(Boolean))],
    [incidents]
  )

  const filteredIncidents = useMemo(() => {
    return incidents.filter((inc) => {
      if (categoryFilter !== 'ALL' && (inc.incidentType || inc.category) !== categoryFilter) return false
      if (
        priorityFilter !== 'ALL' &&
        String(inc.priority || '').toLowerCase() !== priorityFilter.toLowerCase()
      ) {
        return false
      }
      if (
        statusFilter !== 'ALL' &&
        String(inc.status || '').toUpperCase() !== statusFilter
      ) {
        return false
      }
      if (
        zoneFilter !== 'ALL' &&
        (inc.assignedZone || inc.zone || inc.trafficZone || '') !== zoneFilter
      ) {
        return false
      }
      return true
    })
  }, [incidents, categoryFilter, priorityFilter, statusFilter, zoneFilter])

  const { markers, missingCoordinates } = useMemo(
    () => buildEmergencyMapMarkers(filteredIncidents),
    [filteredIncidents]
  )

  const selectedIncident = useMemo(() => {
    const id = selectedIncidentId || markers[0]?.id || filteredIncidents[0]?.id
    return filteredIncidents.find((i) => i.id === id) || null
  }, [filteredIncidents, markers, selectedIncidentId])

  const selectedAssignments = useMemo(() => {
    if (!selectedIncident) return []
    return assignments.filter((a) => a.incidentId === selectedIncident.id)
  }, [assignments, selectedIncident])

  const providerConfig = useMemo(() => resolveMapProviderConfig(), [])
  const [nearbyPlaces, setNearbyPlaces] = useState([])
  const [weatherInfo, setWeatherInfo] = useState(null)
  const [geocodeQuery, setGeocodeQuery] = useState('')
  const [geocodeResult, setGeocodeResult] = useState(null)
  const [googleIntelNotice, setGoogleIntelNotice] = useState('')
  const [googleIntelLoading, setGoogleIntelLoading] = useState(false)

  const handleLoadCorridorIntelligence = async () => {
    const lat = Number(selectedIncident?.latitude)
    const lng = Number(selectedIncident?.longitude)
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      setGoogleIntelNotice('Selected incident has no valid coordinates for Places/Weather lookup.')
      return
    }
    setGoogleIntelLoading(true)
    setGoogleIntelNotice('')
    const [placesRes, weatherRes] = await Promise.all([
      googleServices.searchNearbyPlaces({
        lat,
        lng,
        includedTypes: ['hospital', 'police'],
        radiusMeters: 4000,
      }),
      googleServices.fetchCurrentWeather({ lat, lng }),
    ])
    setGoogleIntelLoading(false)

    if (placesRes.success) {
      setNearbyPlaces(placesRes.data?.places || [])
    } else {
      setNearbyPlaces([])
    }

    if (weatherRes.success) {
      setWeatherInfo(weatherRes.data || null)
    } else {
      setWeatherInfo(null)
    }

    if (!placesRes.success && !weatherRes.success) {
      setGoogleIntelNotice(
        placesRes.error || weatherRes.error || 'Google Places/Weather unavailable (using Mappls/Leaflet).'
      )
    }
  }

  const handleGeocodeSearch = async (e) => {
    e.preventDefault()
    if (!geocodeQuery.trim()) return
    setGoogleIntelLoading(true)
    setGoogleIntelNotice('')
    const res = await googleServices.geocodeLocation({ address: geocodeQuery.trim() })
    setGoogleIntelLoading(false)
    if (!res.success) {
      setGeocodeResult(null)
      setGoogleIntelNotice(res.error || 'Google Geocoding unavailable; use Mappls/manual coordinates.')
      return
    }
    const first = res.data?.results?.[0]
    if (first?.geometry?.location) {
      setGeocodeResult({
        address: first.formatted_address,
        lat: first.geometry.location.lat,
        lng: first.geometry.location.lng,
      })
    } else {
      setGeocodeResult(null)
      setGoogleIntelNotice('No matching coordinates found for that address.')
    }
  }

  const initialCenterRef = useRef([22.5726, 88.3639])
  useEffect(() => {
    if (markers[0]) {
      initialCenterRef.current = [markers[0].lat, markers[0].lng]
    }
  }, [markers])

  // Initialize Mappls SDK once
  useEffect(() => {
    let cancelled = false
    if (!mapplsKey) {
      return () => {
        cancelled = true
      }
    }

    loadMapplsSdk(mapplsKey)
      .then((mappls) => {
        if (cancelled || !mapContainerRef.current) return
        const center = initialCenterRef.current
        const map = new mappls.Map(mapContainerRef.current, {
          center,
          zoom: 12,
          zoomControl: false,
        })
        mapInstanceRef.current = map
        setMapStatus('ready')
        setMapError('')

        loadMapplsSearchPlugin(mapplsKey).then((res) => {
          if (!cancelled && res?.available && searchInputRef.current && mappls.search) {
            setSearchAvailable(true)
            try {
              mappls.search(searchInputRef.current, {}, (data) => {
                const hit = Array.isArray(data) ? data[0] : data
                const lat = Number(hit?.latitude || hit?.lat)
                const lng = Number(hit?.longitude || hit?.lng)
                if (Number.isFinite(lat) && Number.isFinite(lng) && mapInstanceRef.current) {
                  mapInstanceRef.current.setCenter([lat, lng])
                  mapInstanceRef.current.setZoom(14)
                }
              })
            } catch {
              // Search plugin optional
            }
          }
        })
      })
      .catch((err) => {
        if (cancelled) return
        setMapStatus('fallback')
        setMapError(err?.message || 'Mappls SDK unavailable.')
      })

    return () => {
      cancelled = true
      markersRef.current.forEach((m) => m?.remove?.())
      markersRef.current = []
      mapInstanceRef.current = null
    }
  }, [mapplsKey])

  // Sync markers whenever filtered incidents or officer locations change
  useEffect(() => {
    const map = mapInstanceRef.current
    const mappls = typeof window !== 'undefined' ? window.mappls : null
    if (mapStatus !== 'ready' || !map || !mappls?.Marker) return

    markersRef.current.forEach((m) => m?.remove?.())
    markersRef.current = []

    markers.forEach((pt) => {
      try {
        const marker = new mappls.Marker({
          map,
          position: { lat: pt.lat, lng: pt.lng },
          fitbounds: false,
          popupHtml: `
            <div style="font-family:Inter,sans-serif;min-width:190px">
              <div style="font-weight:700;font-size:12px;color:#101B2D">${escapeHtml(pt.id)} · ${escapeHtml(pt.priority.toUpperCase())}</div>
              <div style="font-size:12px;margin-top:2px">${escapeHtml(pt.title)}</div>
              <div style="font-size:11px;color:#64748B;margin-top:4px">${escapeHtml(pt.status)} · ${escapeHtml(pt.totalReports)} report(s)</div>
            </div>
          `,
        })
        if (typeof marker?.addListener === 'function') {
          marker.addListener('click', () => setSelectedIncidentId(pt.id))
        }
        markersRef.current.push(marker)
      } catch {
        // Ignore single marker render error
      }
    })

    // Optional live officer locations (Admin/Supervisor only)
    officerLocations.forEach((loc) => {
      const freshness = classifyLocationFreshness(loc)
      if (freshness === 'off' || !Number.isFinite(Number(loc.lat)) || !Number.isFinite(Number(loc.lng))) {
        return
      }
      try {
        const offMarker = new mappls.Marker({
          map,
          position: { lat: Number(loc.lat), lng: Number(loc.lng) },
          popupHtml: `
            <div style="font-family:Inter,sans-serif;font-size:12px">
              <strong>Officer: ${escapeHtml(loc.officerName || loc.officerId)}</strong><br/>
              Status: ${freshness === 'live' ? 'Live GPS' : 'Stale GPS'}<br/>
              Incident: ${escapeHtml(loc.activeIncidentId || '—')}
            </div>
          `,
        })
        markersRef.current.push(offMarker)
      } catch {
        // Ignore
      }
    })
  }, [mapStatus, markers, officerLocations])

  const handleZoom = (delta) => {
    const map = mapInstanceRef.current
    if (!map || typeof map.getZoom !== 'function' || typeof map.setZoom !== 'function') return
    map.setZoom(Math.max(4, Math.min(18, map.getZoom() + delta)))
  }

  const handleFitMarkers = () => {
    const map = mapInstanceRef.current
    if (!map || markers.length === 0) return
    const first = markers[0]
    if (typeof map.setCenter === 'function') {
      map.setCenter([first.lat, first.lng])
    }
    if (typeof map.setZoom === 'function') {
      map.setZoom(markers.length === 1 ? 14 : 12)
    }
  }

  return (
    <div className="space-y-4">
      {/* Top Status & Controls Bar */}
      <div className="rounded-xl border border-[#DDE5F0] bg-white p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <MapIcon className="w-4 h-4 text-[#101B2D]" />
            <h2 className="text-base font-semibold text-[#101B2D]">
              Emergency Live Map
            </h2>
            <span
              className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                connectionState === 'live'
                  ? 'bg-emerald-100 text-emerald-700'
                  : 'bg-red-100 text-red-700'
              }`}
            >
              {connectionState === 'live' ? (
                <Wifi className="w-3 h-3" />
              ) : (
                <WifiOff className="w-3 h-3" />
              )}
              {connectionState === 'live' ? 'Live Firestore Stream' : 'Temporarily Unavailable'}
            </span>
          </div>
          <p className="text-xs text-[#64748B] mt-0.5">
            {markers.length} geo-tagged incident(s) · {missingCoordinates.length} missing valid GPS ·{' '}
            {lastUpdatedAt ? `Last updated ${new Date(lastUpdatedAt).toLocaleTimeString()}` : 'Awaiting snapshot'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {searchAvailable && (
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
              <input
                ref={searchInputRef}
                type="text"
                placeholder="Search Mappls location..."
                className="pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg w-48"
              />
            </div>
          )}
          <button
            type="button"
            onClick={() => handleZoom(1)}
            disabled={mapStatus !== 'ready'}
            className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40"
            title="Zoom In"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => handleZoom(-1)}
            disabled={mapStatus !== 'ready'}
            className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40"
            title="Zoom Out"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleFitMarkers}
            disabled={mapStatus !== 'ready' || markers.length === 0}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 flex items-center gap-1"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            Fit Markers
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-xl border border-[#DDE5F0] bg-white p-3 flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-slate-500 flex items-center gap-1 mr-1">
          <Filter className="w-3.5 h-3.5" />
          Filters:
        </span>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white"
        >
          <option value="ALL">All Categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white"
        >
          <option value="ALL">All Priorities</option>
          <option value="critical">Critical</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white"
        >
          <option value="ALL">All Statuses</option>
          <option value="REPORTED">Reported</option>
          <option value="VERIFIED">Verified</option>
          <option value="ASSIGNED">Assigned</option>
          <option value="ACCEPTED">Accepted</option>
          <option value="RESPONDING">Responding</option>
          <option value="ON_SCENE">On Scene</option>
          <option value="RESOLVED">Resolved</option>
          <option value="CLOSED">Closed</option>
        </select>
        <select
          value={zoneFilter}
          onChange={(e) => setZoneFilter(e.target.value)}
          className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white"
        >
          <option value="ALL">All Traffic Zones</option>
          {zones.map((z) => (
            <option key={z} value={z}>
              {z}
            </option>
          ))}
        </select>
      </div>

      {/* Main Split: Map + Selected Incident Info Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-xl border border-[#DDE5F0] bg-white overflow-hidden">
          {mapStatus === 'fallback' ? (
            <div className="p-6 space-y-4">
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Mappls Interactive Map Fallback</p>
                  <p className="mt-0.5">{mapError}</p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-80 overflow-y-auto">
                {markers.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedIncidentId(m.id)}
                    className={`text-left p-3 rounded-lg border transition-colors ${
                      selectedIncident?.id === m.id
                        ? 'border-[#101B2D] bg-slate-50'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-[#101B2D]">
                        {m.id}
                      </span>
                      <EmergencyPriorityBadge priority={m.priority} />
                    </div>
                    <p className="text-xs font-medium text-slate-800 mt-1">{m.title}</p>
                    <p className="text-[11px] text-slate-500 mt-1 flex items-center gap-1">
                      <MapPin className="w-3 h-3" />
                      {m.lat.toFixed(5)}, {m.lng.toFixed(5)} · {ASSIGNMENT_STATE_LABELS[m.assignmentState]}
                    </p>
                  </button>
                ))}
                {markers.length === 0 && (
                  <p className="text-xs text-slate-500 col-span-2 py-8 text-center">
                    No geo-tagged incidents match the current filters.
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div
              ref={mapContainerRef}
              id="stms-emergency-live-map"
              className="w-full h-[440px] bg-slate-100"
            />
          )}
        </div>

        {/* Selected Incident Details Panel */}
        <div className="rounded-xl border border-[#DDE5F0] bg-white p-4 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
            <h3 className="text-sm font-semibold text-[#101B2D] flex items-center gap-1.5">
              <Compass className="w-4 h-4" />
              Selected Incident
            </h3>
            {selectedIncident && (
              <EmergencyPriorityBadge priority={selectedIncident.priority} />
            )}
          </div>

          {!selectedIncident ? (
            <p className="text-xs text-slate-500 py-8 text-center">
              Select an incident marker to view assignment and location details.
            </p>
          ) : (
            <div className="space-y-3 text-xs">
              <div>
                <p className="font-mono font-semibold text-[#101B2D]">
                  {selectedIncident.id}
                </p>
                <p className="text-sm font-semibold text-slate-900 mt-0.5">
                  {selectedIncident.title || selectedIncident.category}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                <div>
                  <span className="text-slate-400 block">Category</span>
                  <span className="font-medium text-slate-800">
                    {selectedIncident.category || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Linked Reports</span>
                  <span className="font-medium text-slate-800">
                    {selectedIncident.totalReports || 1}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Status</span>
                  <Badge variant="cyan">{selectedIncident.status}</Badge>
                </div>
                <div>
                  <span className="text-slate-400 block">Zone</span>
                  <span className="font-medium text-slate-800">
                    {selectedIncident.zone || selectedIncident.trafficZone || '—'}
                  </span>
                </div>
              </div>

              <div>
                <span className="text-slate-400 block">Address</span>
                <span className="text-slate-800 block">
                  {selectedIncident.address || selectedIncident.locationName || 'Not specified'}
                </span>
                {(() => {
                  const selectedMapUrl = buildGoogleMapsUrl({
                    record: selectedIncident,
                    address: selectedIncident.address || selectedIncident.locationName,
                  })
                  if (!selectedMapUrl) return null
                  return (
                    <a
                      href={selectedMapUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:underline"
                    >
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      {hasExactCoordinates({ record: selectedIncident, text: selectedIncident.address })
                        ? 'Open Citizen GPS in Google Maps'
                        : 'Open Address in Google Maps'}
                    </a>
                  )
                })()}
              </div>

              <div className="border-t border-slate-100 pt-2.5 space-y-1.5">
                <span className="text-slate-500 font-medium flex items-center gap-1">
                  <Users className="w-3.5 h-3.5" />
                  Assigned Responders
                </span>
                {selectedIncident.assignedOfficerId ? (
                  <p className="text-slate-800">
                    Lead: <span className="font-medium">{selectedIncident.assignedOfficerName || selectedIncident.assignedOfficerId}</span>
                  </p>
                ) : (
                  <p className="text-slate-400">No lead officer assigned yet.</p>
                )}
                {selectedAssignments.length > 0 && (
                  <div className="space-y-1">
                    {selectedAssignments.map((a) => (
                      <div
                        key={a.id}
                        className="flex items-center justify-between text-[11px] bg-slate-50 px-2 py-1 rounded"
                      >
                        <span>
                          {a.officerName || a.officerId} ({a.assignmentRole || 'Responder'})
                        </span>
                        <span className="font-semibold text-slate-700">{a.status}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="border-t border-slate-100 pt-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 font-medium flex items-center gap-1">
                    <Hospital className="w-3.5 h-3.5 text-rose-600" />
                    Nearby Services &amp; Weather
                  </span>
                  <span className="text-[10px] uppercase tracking-wide text-slate-400">
                    Map: {providerConfig.primary}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleLoadCorridorIntelligence}
                  disabled={googleIntelLoading}
                  className="w-full py-1.5 px-2.5 rounded-lg border border-slate-200 bg-slate-50 text-slate-700 font-medium hover:bg-slate-100 disabled:opacity-50 flex items-center justify-center gap-1.5"
                >
                  <CloudRain className="w-3.5 h-3.5 text-sky-600" />
                  {googleIntelLoading ? 'Checking Google APIs...' : 'Check Nearby Hospitals, Police & Weather'}
                </button>
                <form onSubmit={handleGeocodeSearch} className="flex gap-1.5">
                  <input
                    type="text"
                    value={geocodeQuery}
                    onChange={(e) => setGeocodeQuery(e.target.value)}
                    placeholder="Geocode address..."
                    className="flex-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px]"
                  />
                  <button
                    type="submit"
                    disabled={googleIntelLoading}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Lookup
                  </button>
                </form>
                {googleIntelNotice && (
                  <p className="rounded bg-amber-50 border border-amber-200 p-2 text-[11px] text-amber-800">
                    {googleIntelNotice}
                  </p>
                )}
                {geocodeResult && (
                  <p className="rounded bg-sky-50 border border-sky-200 p-2 text-[11px] text-sky-900">
                    {geocodeResult.address} ({geocodeResult.lat}, {geocodeResult.lng})
                  </p>
                )}
                {weatherInfo && (
                  <p className="rounded bg-slate-50 border border-slate-200 p-2 text-[11px] text-slate-700">
                    Weather: {weatherInfo.weatherCondition?.description?.text || 'Recorded'}{' '}
                    {weatherInfo.temperature?.degrees !== undefined
                      ? `(${weatherInfo.temperature.degrees}°${weatherInfo.temperature.unit === 'FAHRENHEIT' ? 'F' : 'C'})`
                      : ''}
                  </p>
                )}
                {nearbyPlaces.length > 0 && (
                  <div className="space-y-1 max-h-28 overflow-y-auto">
                    {nearbyPlaces.slice(0, 4).map((p) => (
                      <div key={p.id} className="rounded bg-slate-50 px-2 py-1 text-[11px] text-slate-700">
                        <span className="font-medium">{p.displayName?.text || 'Facility'}</span>
                        {p.formattedAddress ? ` — ${p.formattedAddress}` : ''}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {typeof onInspectIncident === 'function' && (
                <button
                  type="button"
                  onClick={() => onInspectIncident(selectedIncident.id)}
                  className="w-full py-2 rounded-lg bg-[#101B2D] text-white font-medium hover:bg-[#182A46] flex items-center justify-center gap-1.5"
                >
                  <Radio className="w-3.5 h-3.5" />
                  Open Full Incident Details
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
