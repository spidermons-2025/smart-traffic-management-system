import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  Crosshair,
  Loader2,
  MapPin,
  Minus,
  Navigation,
  Plus,
  RefreshCw,
  Search,
  TrafficCone,
} from 'lucide-react'
import { DEFAULT_CITY_CENTER } from '../../constants/mobilityConstants'
import { loadMapplsSdk, loadMapplsSearchPlugin } from '../../services/mapplsLoader'
import {
  buildFirestoreMapPoints,
  buildMarkerPinSvgHtml,
  buildMarkerPopupHtml,
  getMapplsApiKey,
  isMapplsTrafficEnabledByEnv,
} from '../../utils/mapplsHelpers'
import { StatusBadge } from '../dashboard/StatusBadge'
import { Alert } from '../ui/Alert'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'

const LAYER_FILTERS = [
  { key: 'all', label: 'All Records' },
  { key: 'incident', label: 'Incidents' },
  { key: 'hotspot', label: 'Hotspots' },
  { key: 'junction', label: 'Junctions' },
]

/**
 * Interactive Mappls Web Maps JS v3.0 spatial view displaying real Firestore
 * incidents, violation hotspot coordinates, and monitored junctions with
 * color-coded markers, popups, zoom/pan, search, and graceful offline/plan fallback.
 */
export function MapplsHotspotMap({
  incidents = [],
  hotspotPoints = [],
  junctions = [],
  onSelectLocation,
  fallbackVisual,
}) {
  const apiKey = getMapplsApiKey()
  const allowTrafficEnv = isMapplsTrafficEnabledByEnv()

  const mapContainerRef = useRef(null)
  const mapInstanceRef = useRef(null)
  const markersRef = useRef([])
  const searchMountRef = useRef(null)
  const searchPluginInstanceRef = useRef(null)

  const [sdkState, setSdkState] = useState({
    loading: Boolean(apiKey),
    ready: false,
    error: apiKey
      ? ''
      : 'Mappls Maps API key is not configured (VITE_MAPPLS_API_KEY). Showing local recorded coordinate plot fallback.',
  })
  const [searchPluginReady, setSearchPluginReady] = useState(false)
  const [activeLayer, setActiveLayer] = useState('all')
  const [localQuery, setLocalQuery] = useState('')
  const [selectedPoint, setSelectedPoint] = useState(null)
  const [liveTrafficEnabled, setLiveTrafficEnabled] = useState(false)
  const [trafficNotice, setTrafficNotice] = useState('')
  const [reloadToken, setReloadToken] = useState(0)

  const dataset = useMemo(
    () =>
      buildFirestoreMapPoints({
        incidents,
        hotspotPoints,
        junctions,
      }),
    [incidents, hotspotPoints, junctions]
  )

  const visibleMarkers = useMemo(() => {
    const q = localQuery.trim().toLowerCase()
    return dataset.markers.filter((m) => {
      if (activeLayer !== 'all' && m.kind !== activeLayer) return false
      if (!q) return true
      return (
        m.location.toLowerCase().includes(q) ||
        m.title.toLowerCase().includes(q) ||
        m.status.toLowerCase().includes(q) ||
        m.details.toLowerCase().includes(q)
      )
    })
  }, [dataset.markers, activeLayer, localQuery])

  const clearMarkers = useCallback(() => {
    for (const marker of markersRef.current) {
      try {
        if (typeof marker?.remove === 'function') {
          marker.remove()
        } else if (window.mappls?.remove && mapInstanceRef.current) {
          window.mappls.remove({ map: mapInstanceRef.current, layer: marker })
        }
      } catch {
        // ignore marker cleanup failures
      }
    }
    markersRef.current = []
  }, [])

  const fitMapToMarkers = useCallback((map, pts) => {
    if (!map) return
    if (!pts || pts.length === 0) {
      map.setCenter?.({ lat: DEFAULT_CITY_CENTER.lat, lng: DEFAULT_CITY_CENTER.lng })
      map.setZoom?.(12)
      return
    }
    if (pts.length === 1) {
      map.setCenter?.({ lat: pts[0].latitude, lng: pts[0].longitude })
      map.setZoom?.(14)
      return
    }
    try {
      const lats = pts.map((p) => p.latitude)
      const lngs = pts.map((p) => p.longitude)
      const sw = [Math.min(...lngs), Math.min(...lats)]
      const ne = [Math.max(...lngs), Math.max(...lats)]
      if (typeof window.mappls?.fitBounds === 'function') {
        new window.mappls.fitBounds({
          map,
          cType: 1,
          bounds: pts.map((p) => [p.longitude, p.latitude]),
          options: { padding: 70, duration: 600, maxZoom: 15 },
        })
      } else if (typeof map.fitBounds === 'function') {
        map.fitBounds([sw, ne], { padding: 50, maxZoom: 15 })
      } else {
        const avgLat = lats.reduce((a, b) => a + b, 0) / lats.length
        const avgLng = lngs.reduce((a, b) => a + b, 0) / lngs.length
        map.setCenter?.({ lat: avgLat, lng: avgLng })
        map.setZoom?.(12)
      }
    } catch {
      map.setCenter?.({ lat: pts[0].latitude, lng: pts[0].longitude })
      map.setZoom?.(12)
    }
  }, [])

  // Initialize Mappls Web Maps SDK v3.0
  useEffect(() => {
    if (!apiKey || !mapContainerRef.current) return undefined
    let cancelled = false

    setSdkState({ loading: true, ready: false, error: '' })

    loadMapplsSdk(apiKey)
      .then((mapplsSdk) => {
        if (cancelled || !mapContainerRef.current) return

        const initialPt = dataset.markers[0] || {
          latitude: DEFAULT_CITY_CENTER.lat,
          longitude: DEFAULT_CITY_CENTER.lng,
        }

        const map = new mapplsSdk.Map(mapContainerRef.current, {
          center: { lat: initialPt.latitude, lng: initialPt.longitude },
          zoom: 12,
          zoomControl: false,
          geolocation: false,
          traffic: allowTrafficEnv && liveTrafficEnabled,
        })

        mapInstanceRef.current = map

        const finalizeReady = () => {
          if (cancelled) return
          setSdkState({ loading: false, ready: true, error: '' })
        }

        if (typeof map.addListener === 'function') {
          map.addListener('load', finalizeReady)
          map.addListener('error', (evt) => {
            if (cancelled) return
            const detail = evt?.error?.message || evt?.message || 'Mappls tiles/API rejected request.'
            setSdkState({
              loading: false,
              ready: false,
              error: `Mappls map service error: ${detail}. Check API plan quota or allowed referrers.`,
            })
          })
          // Fallback timer if load event already fired synchronously
          window.setTimeout(finalizeReady, 1200)
        } else {
          finalizeReady()
        }

        // Load official Search plugin optionally (non-blocking if key lacks search entitlement)
        loadMapplsSearchPlugin(apiKey).then(({ available }) => {
          if (cancelled || !available || !searchMountRef.current || !window.mappls?.search) {
            setSearchPluginReady(false)
            return
          }
          try {
            const center = { lat: initialPt.latitude, lng: initialPt.longitude }
            searchPluginInstanceRef.current = new window.mappls.search(
              searchMountRef.current,
              {
                location: [center.lat, center.lng],
                geolocation: false,
                hyperLocal: true,
                bridge: false,
                width: 280,
                height: 220,
              },
              (selected) => {
                const place = Array.isArray(selected) ? selected[0] : selected
                const lat = Number(place?.latitude ?? place?.lat)
                const lng = Number(place?.longitude ?? place?.lng)
                if (Number.isFinite(lat) && Number.isFinite(lng) && mapInstanceRef.current) {
                  mapInstanceRef.current.setCenter?.({ lat, lng })
                  mapInstanceRef.current.setZoom?.(14)
                } else if (place?.placeName) {
                  setLocalQuery(place.placeName)
                }
              }
            )
            setSearchPluginReady(true)
          } catch {
            setSearchPluginReady(false)
          }
        })
      })
      .catch((err) => {
        if (cancelled) return
        setSdkState({
          loading: false,
          ready: false,
          error:
            err?.message ||
            'Mappls Maps API is unavailable right now. Using local coordinate plot fallback.',
        })
      })

    return () => {
      cancelled = true
      clearMarkers()
      try {
        mapInstanceRef.current?.remove?.()
      } catch {
        // ignore map cleanup errors
      }
      mapInstanceRef.current = null
      searchPluginInstanceRef.current = null
    }
    // Re-initialize only on explicit reload or traffic toggle when allowed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiKey, reloadToken, liveTrafficEnabled, allowTrafficEnv])

  // Render authentic Firestore markers on Mappls map whenever filters or records update
  useEffect(() => {
    const map = mapInstanceRef.current
    const mapplsSdk = window.mappls
    if (!sdkState.ready || !map || !mapplsSdk?.Marker) return

    clearMarkers()

    for (const pt of visibleMarkers) {
      try {
        const marker = new mapplsSdk.Marker({
          map,
          position: { lat: pt.latitude, lng: pt.longitude },
          html: buildMarkerPinSvgHtml({ color: pt.color, kind: pt.kind }),
          draggable: false,
          popupHtml: buildMarkerPopupHtml(pt),
          popupOptions: { openPopup: false, maxWidth: 300 },
        })
        if (typeof marker.addListener === 'function') {
          marker.addListener('click', () => {
            setSelectedPoint(pt)
          })
        }
        markersRef.current.push(marker)
      } catch {
        // skip individual malformed marker safely
      }
    }

    fitMapToMarkers(map, visibleMarkers)
  }, [sdkState.ready, visibleMarkers, clearMarkers, fitMapToMarkers])

  const handleZoomDelta = (delta) => {
    const map = mapInstanceRef.current
    if (!map) return
    try {
      const current = typeof map.getZoom === 'function' ? Number(map.getZoom()) : 12
      const next = Math.max(4, Math.min(20, (Number.isFinite(current) ? current : 12) + delta))
      map.setZoom?.(next)
    } catch {
      // ignore zoom errors
    }
  }

  const handleToggleTraffic = () => {
    if (!allowTrafficEnv) {
      setTrafficNotice(
        'Live Mappls Traffic Layer is disabled until enabled in your Mappls plan and VITE_MAPPLS_ENABLE_TRAFFIC=true.'
      )
      return
    }
    const next = !liveTrafficEnabled
    setLiveTrafficEnabled(next)
    setTrafficNotice(
      next
        ? 'Attempting to load Mappls Live Traffic overlay (visibility depends on active Mappls API plan).'
        : 'Mappls Live Traffic overlay turned off.'
    )
  }

  // Friendly fallback whenever Mappls API key is missing or SDK fails
  if (!apiKey || sdkState.error) {
    return (
      <div className="space-y-4">
        <Alert
          variant="warning"
          title="Mappls Interactive Map Unavailable — Using Coordinate Plot Fallback"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{sdkState.error}</span>
            {apiKey && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setReloadToken((n) => n + 1)}
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Retry Mappls SDK
              </Button>
            )}
          </div>
        </Alert>
        {fallbackVisual}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Toolbar: Layer filters, Location Search & Traffic Toggle */}
      <div className="flex flex-col gap-3 rounded-xl border border-[#DDE5F0] bg-[#F5F7FB] p-3.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {LAYER_FILTERS.map((f) => {
            const count =
              f.key === 'all' ? dataset.counts.total : dataset.counts[f.key] || 0
            const active = activeLayer === f.key
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => setActiveLayer(f.key)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#101B32] text-white'
                    : 'bg-white text-[#17243A] border border-slate-200 hover:bg-slate-50'
                }`}
              >
                {f.label} ({count})
              </button>
            )
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Local Firestore Record Search */}
          <div className="relative flex-1 min-w-[200px] sm:w-64">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="mappls-hotspot-local-search"
              name="mapplsLocalSearch"
              type="text"
              value={localQuery}
              onChange={(e) => setLocalQuery(e.target.value)}
              placeholder="Filter Firestore locations, status..."
              aria-label="Filter Firestore map markers"
              className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 text-xs text-[#17243A] focus:border-[#101B32] focus:outline-none"
            />
          </div>

          {/* Mappls Place Search Container (when enabled by Mappls API plan) */}
          <div
            ref={searchMountRef}
            id="mappls-place-search-host"
            className={searchPluginReady ? 'min-w-[180px]' : 'hidden'}
          />

          <Button
            type="button"
            variant={liveTrafficEnabled ? 'primary' : 'secondary'}
            size="sm"
            onClick={handleToggleTraffic}
          >
            <TrafficCone className="h-3.5 w-3.5" aria-hidden="true" />
            {liveTrafficEnabled ? 'Traffic On' : 'Live Traffic'}
          </Button>
        </div>
      </div>

      {trafficNotice && (
        <p className="text-[11px] font-medium text-[#64748B] px-1">{trafficNotice}</p>
      )}

      {/* Interactive Mappls Map Canvas */}
      <div className="relative overflow-hidden rounded-xl border border-[#DDE5F0] bg-[#EEF2F7]">
        <div
          id="stms-mappls-hotspot-map"
          ref={mapContainerRef}
          className="h-[320px] sm:h-[380px] lg:h-[440px] w-full"
          aria-label="Mappls Interactive Traffic Hotspot Map"
        />

        {sdkState.loading && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 bg-slate-900/40 backdrop-blur-xs text-white">
            <Loader2 className="h-6 w-6 animate-spin text-[#22D3EE]" aria-hidden="true" />
            <p className="text-xs font-semibold">Loading Mappls Web Maps SDK v3.0...</p>
          </div>
        )}

        {/* Map Zoom & Fit Controls */}
        <div className="absolute right-3 top-3 z-10 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => handleZoomDelta(1)}
            aria-label="Zoom in map"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-[#101B32] shadow-sm hover:bg-slate-50 cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => handleZoomDelta(-1)}
            aria-label="Zoom out map"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-[#101B32] shadow-sm hover:bg-slate-50 cursor-pointer"
          >
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => fitMapToMarkers(mapInstanceRef.current, visibleMarkers)}
            aria-label="Fit map to visible Firestore markers"
            title="Fit visible Firestore markers"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-[#101B32] shadow-sm hover:bg-slate-50 cursor-pointer"
          >
            <Crosshair className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Bottom Attribution & Status Color Legend */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-3.5 py-2.5 text-[11px] text-[#64748B]">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#101B2D]">
              <Navigation className="h-3 w-3 text-[#087BFF]" aria-hidden="true" />
              Mappls Vector Map ({visibleMarkers.length} geocoded Firestore points)
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-[#D97706]" /> Submitted / Pending
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-[#0284C7]" /> Assigned / Review
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-[#7C3AED]" /> In Progress / Priority
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-[#DC2626]" /> Escalated / High Exposure
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-[#059669]" /> Resolved
            </span>
          </div>
          {dataset.unmappedIncidentsCount > 0 && (
            <span className="font-mono text-[10px] text-amber-700">
              {dataset.unmappedIncidentsCount} Firestore incident(s) lack coordinates
            </span>
          )}
        </div>
      </div>

      {/* Empty Geocoded State Notice */}
      {visibleMarkers.length === 0 && (
        <div className="flex items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-[#F5F7FB] px-4 py-3 text-xs text-slate-600">
          <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" aria-hidden="true" />
          <span>
            No Firestore incident, hotspot, or junction records match the active filter with
            recorded numeric coordinates. Coordinates are never fabricated.
          </span>
        </div>
      )}

      {/* Selected Marker Detail Card (accessible sync with Mappls popup) */}
      {selectedPoint && (
        <div className="rounded-xl border border-[#20C6D7]/40 bg-[#F8FAFC] p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="navy">
                <MapPin className="h-3 w-3" aria-hidden="true" />
                {selectedPoint.kindLabel}
              </Badge>
              <StatusBadge status={selectedPoint.status} />
              <span className="font-mono text-[11px] text-slate-500">
                {selectedPoint.latitude.toFixed(4)}, {selectedPoint.longitude.toFixed(4)}
              </span>
            </div>
            <p className="text-sm font-semibold text-[#101B2D]">{selectedPoint.title}</p>
            <p className="text-xs text-slate-600">{selectedPoint.details}</p>
            <p className="text-[11px] text-slate-500">
              <strong>Location:</strong> {selectedPoint.location} • <strong>Date:</strong>{' '}
              {selectedPoint.dateLabel}
            </p>
          </div>
          {onSelectLocation && selectedPoint.kind === 'hotspot' && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => onSelectLocation(selectedPoint.location)}
            >
              Inspect Hotspot Records
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
