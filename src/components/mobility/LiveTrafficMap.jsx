import { useEffect, useMemo, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import {
  Activity,
  Ambulance,
  CloudRain,
  Layers,
  Maximize2,
  Minimize2,
  Navigation,
  Radio,
  Search,
  TrafficCone,
  WifiOff,
  X,
} from 'lucide-react'
import {
  DEFAULT_CITY_CENTER,
  SIMULATED_CORRIDOR_SEGMENTS,
  TRAFFIC_DENSITY_LEVELS,
} from '../../constants/mobilityConstants'
import { StatusBadge } from '../dashboard/StatusBadge'
import { Alert } from '../ui/Alert'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { EmptyState } from '../ui/EmptyState'
import { InputField } from '../ui/InputField'
import { PageHeader } from '../ui/PageHeader'
import { googleServices } from '../../services/googleServices'

const DENSITY_LEGEND = [
  { key: 'Low', color: '#37D6A0', label: 'Low Density' },
  { key: 'Moderate', color: '#FFB547', label: 'Moderate Flow' },
  { key: 'Heavy', color: '#F97316', label: 'Heavy Queue' },
  { key: 'Severe', color: '#F46B78', label: 'Severe / Closure' },
]

/**
 * Interactive GIS Live Traffic Map powered by Leaflet + OpenStreetMap tiles
 * with offline resilience and strict LIVE vs. SIMULATED vs. OFFLINE attribution.
 */
export function LiveTrafficMap({
  junctions = [],
  incidents = [],
  emergencies = [],
  violations = [],
  onOpenJunctions,
  onOpenIncidents,
  compact = false,
}) {
  const containerRef = useRef(null)
  const mapWrapperRef = useRef(null)
  const mapInstanceRef = useRef(null)
  const layerGroupRef = useRef(null)

  const [searchQuery, setSearchQuery] = useState('')
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [selectedFeature, setSelectedFeature] = useState(null)
  const [tileOffline, setTileOffline] = useState(
    () => typeof navigator !== 'undefined' && navigator.onLine === false
  )
  const [cityWeather, setCityWeather] = useState(null)
  const [weatherNotice, setWeatherNotice] = useState('')
  const [weatherLoading, setWeatherLoading] = useState(false)

  const handleCheckCityWeather = async () => {
    setWeatherLoading(true)
    setWeatherNotice('')
    const res = await googleServices.fetchCurrentWeather({
      lat: DEFAULT_CITY_CENTER.lat,
      lng: DEFAULT_CITY_CENTER.lng,
    })
    setWeatherLoading(false)
    if (!res.success) {
      setCityWeather(null)
      setWeatherNotice(res.error || 'Weather API unavailable.')
      return
    }
    setCityWeather(res.data || null)
  }

  const [layers, setLayers] = useState({
    trafficDensity: true,
    junctionStatus: true,
    accidents: true,
    roadClosures: true,
    emergencyRoutes: true,
    reportedIncidents: true,
  })

  useEffect(() => {
    const onOnline = () => setTileOffline(false)
    const onOffline = () => setTileOffline(true)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  // Filter live features by search
  const filteredJunctions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return junctions
    return junctions.filter(
      (j) =>
        j.name.toLowerCase().includes(q) ||
        j.junctionId.toLowerCase().includes(q) ||
        j.corridor.toLowerCase().includes(q)
    )
  }, [junctions, searchQuery])

  const filteredIncidents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const geoIncidents = incidents.filter(
      (inc) => inc.latitude != null && inc.longitude != null
    )
    if (!q) return geoIncidents
    return geoIncidents.filter(
      (inc) =>
        inc.location.toLowerCase().includes(q) ||
        inc.category.toLowerCase().includes(q) ||
        inc.incidentId.toLowerCase().includes(q)
    )
  }, [incidents, searchQuery])

  const activeEmergencies = useMemo(
    () => emergencies.filter((e) => e.status === 'Active'),
    [emergencies]
  )

  // Initialize Leaflet map once on mount
  useEffect(() => {
    if (!containerRef.current || mapInstanceRef.current) return undefined

    const initialCenter =
      junctions.length > 0
        ? [junctions[0].latitude, junctions[0].longitude]
        : [DEFAULT_CITY_CENTER.lat, DEFAULT_CITY_CENTER.lng]

    const map = L.map(containerRef.current, {
      center: initialCenter,
      zoom: 13,
      zoomControl: false,
    })

    const tileLayer = L.tileLayer(
      'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
      {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      }
    )
    tileLayer.on('tileerror', () => {
      setTileOffline(true)
    })
    tileLayer.addTo(map)

    const overlayGroup = L.layerGroup().addTo(map)
    mapInstanceRef.current = map
    layerGroupRef.current = overlayGroup

    return () => {
      map.remove()
      mapInstanceRef.current = null
      layerGroupRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Render map overlays whenever toggles, search, or Firestore records update
  useEffect(() => {
    const map = mapInstanceRef.current
    const group = layerGroupRef.current
    if (!map || !group) return

    group.clearLayers()

    // 1. Simulated Traffic Density & Road Closures Corridors
    if (layers.trafficDensity || layers.roadClosures) {
      SIMULATED_CORRIDOR_SEGMENTS.forEach((seg) => {
        const isClosure = seg.closureStatus !== 'Open'
        if (isClosure && !layers.roadClosures) return
        if (!isClosure && !layers.trafficDensity) return

        const densityInfo =
          TRAFFIC_DENSITY_LEVELS[seg.density] || TRAFFIC_DENSITY_LEVELS.Moderate
        const line = L.polyline(seg.coords, {
          color: densityInfo.color,
          weight: isClosure ? 6 : 5,
          opacity: 0.85,
          dashArray: isClosure ? '8 8' : undefined,
        })
        line.on('click', () =>
          setSelectedFeature({
            kind: 'corridor',
            dataSource: 'SIMULATED DATA',
            title: seg.name,
            subtitle: `${seg.density} Density • ${seg.closureStatus} (~${seg.avgSpeedKmph} km/h)`,
            status: seg.density,
            updatedAt: 'Simulated Profile',
            description: seg.note,
            relatedIncidents: incidents.filter((inc) =>
              inc.location.toLowerCase().includes(seg.name.split(' ')[0].toLowerCase())
            ),
          })
        )
        line.addTo(group)
      })
    }

    // 2. Live Firestore Emergency Green Corridor Routes
    if (layers.emergencyRoutes) {
      activeEmergencies.forEach((emg) => {
        const coords =
          emg.routeCoordinates && emg.routeCoordinates.length >= 2
            ? emg.routeCoordinates
            : [
                [emg.originLat, emg.originLng],
                [emg.destinationLat, emg.destinationLng],
              ]
        const routeLine = L.polyline(coords, {
          color: '#7047FF',
          weight: 5,
          opacity: 0.92,
          dashArray: '10 6',
        })
        routeLine.on('click', () =>
          setSelectedFeature({
            kind: 'emergency',
            dataSource: 'LIVE DATA',
            title: `${emg.vehicleCategory} Priority Route (${emg.emergencyId})`,
            subtitle: `${emg.originName} -> ${emg.destinationName}`,
            status: emg.status,
            updatedAt: emg.updatedAt || emg.createdAt || 'Active',
            description: `Distance ~${emg.distanceKm} km • Est. ${emg.estimatedMinutes} min • Junction priority simulation: ${(emg.junctionNames || []).join(', ') || 'Corridor path'}`,
            relatedIncidents: [],
          })
        )
        routeLine.addTo(group)
      })
    }

    // 3. Live Firestore Junction Status Markers
    if (layers.junctionStatus) {
      filteredJunctions.forEach((jnc) => {
        const fillColor =
          jnc.operationalStatus === 'Offline'
            ? '#64748B'
            : jnc.operationalStatus === 'Maintenance'
              ? '#FFB547'
              : jnc.currentSignalState === 'Emergency Priority'
                ? '#7047FF'
                : '#20C6D7'
        const marker = L.circleMarker([jnc.latitude, jnc.longitude], {
          radius: 9,
          color: '#101B32',
          weight: 2.5,
          fillColor,
          fillOpacity: 0.95,
        })
        marker.bindTooltip(`${jnc.name} (${jnc.currentSignalState})`, {
          direction: 'top',
          offset: [0, -8],
        })
        marker.on('click', () => {
          const matching = incidents.filter(
            (i) =>
              i.location.toLowerCase().includes(jnc.name.toLowerCase()) ||
              (jnc.corridor &&
                i.location.toLowerCase().includes(jnc.corridor.toLowerCase()))
          )
          setSelectedFeature({
            kind: 'junction',
            id: jnc.junctionId,
            dataSource: 'LIVE DATA',
            title: `${jnc.name} (${jnc.junctionId})`,
            subtitle: `${jnc.corridor} • ${jnc.latitude.toFixed(4)}, ${jnc.longitude.toFixed(4)}`,
            status: jnc.currentSignalState,
            operationalStatus: jnc.operationalStatus,
            trafficDensity: jnc.trafficDensity,
            updatedAt: jnc.updatedAt || 'Recorded in Firestore',
            description: `Modes: ${(jnc.signalModes || []).join(', ')}. Density overlay: ${jnc.trafficDensity} (Simulated).`,
            relatedIncidents: matching,
          })
        })
        marker.addTo(group)
      })
    }

    // 4. Live Firestore Reported Incidents & Accidents
    filteredIncidents.forEach((inc) => {
      const isAccident = inc.category === 'Road Accident'
      if (isAccident && !layers.accidents) return
      if (!isAccident && !layers.reportedIncidents) return

      const markerColor =
        inc.severity === 'Critical' || isAccident
          ? '#F46B78'
          : inc.severity === 'High'
            ? '#F97316'
            : '#FFB547'

      const marker = L.circleMarker([inc.latitude, inc.longitude], {
        radius: isAccident ? 10 : 8,
        color: '#FFFFFF',
        weight: 2,
        fillColor: markerColor,
        fillOpacity: 0.92,
      })
      marker.bindTooltip(`${inc.category} • ${inc.location}`, {
        direction: 'top',
      })
      marker.on('click', () =>
        setSelectedFeature({
          kind: 'incident',
          id: inc.incidentId,
          dataSource: 'LIVE DATA',
          title: `${inc.category} (${inc.incidentId})`,
          subtitle: `${inc.location} • Severity: ${inc.severity}`,
          status: inc.status,
          updatedAt: inc.updatedAt || inc.createdAt || 'Firestore',
          description: inc.description,
          relatedIncidents: [],
        })
      )
      marker.addTo(group)
    })

    // 5. Optional Geo-tagged Violation Hotspots (only genuine lat/lng)
    if (layers.reportedIncidents) {
      violations
        .filter((v) => v.latitude != null && v.longitude != null)
        .slice(0, 30)
        .forEach((v) => {
          const vMarker = L.circleMarker([Number(v.latitude), Number(v.longitude)], {
            radius: 5,
            color: '#101B32',
            weight: 1.5,
            fillColor: '#37D6A0',
            fillOpacity: 0.85,
          })
          vMarker.bindTooltip(`${v.violationType} (${v.registrationNumber})`)
          vMarker.on('click', () =>
            setSelectedFeature({
              kind: 'violation',
              id: v.violationId,
              dataSource: 'LIVE DATA',
              title: `${v.violationType} (${v.violationId})`,
              subtitle: `${v.location} • Plate: ${v.registrationNumber}`,
              status: v.reviewStatus,
              updatedAt: v.dateTime || v.violationDate,
              description: v.description,
              relatedIncidents: [],
            })
          )
          vMarker.addTo(group)
        })
    }
  }, [activeEmergencies, filteredIncidents, filteredJunctions, incidents, layers, violations])

  const handleToggleLayer = (key) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  const handleZoom = (delta) => {
    const map = mapInstanceRef.current
    if (!map) return
    if (delta > 0) map.zoomIn()
    else map.zoomOut()
  }

  const handleRecenter = () => {
    const map = mapInstanceRef.current
    if (!map) return
    const target =
      filteredJunctions.length > 0
        ? [filteredJunctions[0].latitude, filteredJunctions[0].longitude]
        : [DEFAULT_CITY_CENTER.lat, DEFAULT_CITY_CENTER.lng]
    map.setView(target, 13, { animate: true })
  }

  const handleFullscreenToggle = () => {
    const el = mapWrapperRef.current
    if (!el) return
    if (!document.fullscreenElement) {
      el.requestFullscreen?.()
        .then(() => setIsFullscreen(true))
        .catch(() => setIsFullscreen((v) => !v))
    } else {
      document.exitFullscreen?.()
      setIsFullscreen(false)
    }
  }

  const panToFeature = (lat, lng) => {
    const map = mapInstanceRef.current
    if (map && Number.isFinite(lat) && Number.isFinite(lng)) {
      map.setView([lat, lng], 15, { animate: true })
    }
  }

  return (
    <div className="space-y-5">
      {!compact && (
        <PageHeader
          eyebrow="Urban GIS Intelligence"
          title="Live Traffic & Mobility Intelligence Map"
          description="Inspect Firestore junctions, reported incidents, active emergency green corridors, and geo-tagged violations alongside explicitly labeled simulated corridor density."
          badges={
            <>
              <Badge variant="green">LIVE DATA: Firestore Entities</Badge>
              <Badge variant="amber">SIMULATED DATA: Road Density</Badge>
              {tileOffline && <Badge variant="red">OFFLINE DATA / Tile Fallback</Badge>}
            </>
          }
        />
      )}

      {tileOffline && (
        <Alert variant="warning" title="OFFLINE DATA Mode — Map Tiles Unreachable">
          OpenStreetMap raster tiles are currently offline or blocked in this environment.
          Firestore GPS coordinates, corridors, junctions, and incidents remain active and
          inspectable below.
        </Alert>
      )}

      <div
        ref={mapWrapperRef}
        className="rounded-xl border border-[#DDE5F0] bg-white overflow-hidden shadow-xs"
      >
        {/* Map Control Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DDE5F0] bg-[#101B32] px-4 py-3 text-[#F4F8FF]">
          <div className="w-full sm:w-72">
            <InputField
              id="gis-map-search"
              placeholder="Search junction ID, road, or incident..."
              leftIcon={Search}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-9 bg-[#182A46] border-[#20C6D7]/35 text-[#F4F8FF] placeholder:text-[#74839A]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => handleZoom(1)}
              aria-label="Zoom in map"
            >
              +
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => handleZoom(-1)}
              aria-label="Zoom out map"
            >
              −
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={handleRecenter}>
              <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
              Center
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={weatherLoading}
              onClick={handleCheckCityWeather}
            >
              <CloudRain className="h-3.5 w-3.5 text-sky-600" aria-hidden="true" />
              {weatherLoading ? 'Weather...' : 'Weather'}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleFullscreenToggle}
            >
              {isFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            </Button>
          </div>
        </div>

        {/* Layer Toggles Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DDE5F0] bg-[#F5F7FB] px-4 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 font-semibold text-[#17243A] mr-1">
              <Layers className="h-3.5 w-3.5 text-[#20C6D7]" aria-hidden="true" />
              Layers:
            </span>
            {[
              { key: 'trafficDensity', label: 'Traffic Density (Sim)', tag: 'SIM' },
              { key: 'junctionStatus', label: 'Junction Status', tag: 'LIVE' },
              { key: 'accidents', label: 'Accidents', tag: 'LIVE' },
              { key: 'roadClosures', label: 'Road Closures (Sim)', tag: 'SIM' },
              { key: 'emergencyRoutes', label: 'Emergency Routes', tag: 'LIVE' },
              { key: 'reportedIncidents', label: 'Reported Incidents', tag: 'LIVE' },
            ].map((item) => {
              const active = layers[item.key]
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handleToggleLayer(item.key)}
                  aria-pressed={active}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                    active
                      ? 'border-[#101B32] bg-[#101B32] text-white'
                      : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <span>{item.label}</span>
                </button>
              )
            })}
          </div>

          {/* Traffic Density Legend */}
          <div className="flex flex-wrap items-center gap-3">
            {weatherNotice && (
              <span className="text-[11px] font-medium text-amber-700">{weatherNotice}</span>
            )}
            {cityWeather && (
              <span className="text-[11px] font-medium text-sky-800">
                Weather: {cityWeather.weatherCondition?.description?.text || 'Recorded'}{' '}
                {cityWeather.temperature?.degrees !== undefined
                  ? `(${cityWeather.temperature.degrees}°${cityWeather.temperature.unit === 'FAHRENHEIT' ? 'F' : 'C'})`
                  : ''}
              </span>
            )}
            {DENSITY_LEGEND.map((item) => (
              <span key={item.key} className="inline-flex items-center gap-1.5 text-[11px] text-[#74839A]">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: item.color }}
                  aria-hidden="true"
                />
                {item.label}
              </span>
            ))}
          </div>
        </div>

        {/* Map Canvas + Inspector Side Panel */}
        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div
            className={`relative ${selectedFeature ? 'lg:col-span-8' : 'lg:col-span-12'} ${compact ? 'h-[360px]' : 'h-[470px]'} bg-[#0B1220]`}
          >
            <div
              ref={containerRef}
              className="h-full w-full z-0"
              aria-label="Interactive SmartTraffic urban map"
            />
            {tileOffline && (
              <div className="pointer-events-none absolute top-3 left-3 z-[400] inline-flex items-center gap-1.5 rounded-md bg-[#0B1220]/90 px-2.5 py-1 text-[11px] font-medium text-[#FFB547] border border-[#FFB547]/40">
                <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                OFFLINE DATA FALLBACK (Vector markers active)
              </div>
            )}
          </div>

          {selectedFeature && (
            <aside className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-[#DDE5F0] bg-white p-5 space-y-4 overflow-y-auto max-h-[470px]">
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1">
                  <Badge
                    variant={
                      selectedFeature.dataSource === 'SIMULATED DATA' ? 'amber' : 'green'
                    }
                  >
                    {selectedFeature.dataSource}
                  </Badge>
                  <h3 className="text-base font-bold text-[#17243A]">
                    {selectedFeature.title}
                  </h3>
                  <p className="text-xs text-[#74839A]">{selectedFeature.subtitle}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedFeature(null)}
                  aria-label="Close map selection panel"
                  className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="rounded-lg border border-slate-200 bg-[#F5F7FB] p-3 text-xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[#74839A]">Traffic / Signal Status:</span>
                  <StatusBadge status={selectedFeature.status} />
                </div>
                {selectedFeature.operationalStatus && (
                  <div className="flex items-center justify-between">
                    <span className="text-[#74839A]">Operational State:</span>
                    <StatusBadge status={selectedFeature.operationalStatus} />
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <span className="text-[#74839A]">Last Update:</span>
                  <span className="font-mono text-[#17243A]">
                    {selectedFeature.updatedAt}
                  </span>
                </div>
              </div>

              <p className="text-xs leading-relaxed text-[#17243A]">
                {selectedFeature.description}
              </p>

              <div className="space-y-2 border-t border-slate-100 pt-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#74839A]">
                  Associated Incidents ({selectedFeature.relatedIncidents.length})
                </p>
                {selectedFeature.relatedIncidents.length === 0 ? (
                  <p className="text-xs text-[#74839A]">
                    No active incidents linked to this corridor or junction.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {selectedFeature.relatedIncidents.slice(0, 4).map((inc) => (
                      <div
                        key={inc.incidentId}
                        className="rounded-md border border-slate-200 p-2.5 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-semibold text-[#101B32]">
                            {inc.incidentId}
                          </span>
                          <StatusBadge status={inc.status} />
                        </div>
                        <p className="font-medium text-[#17243A]">{inc.category}</p>
                        <p className="text-[#74839A]">{inc.location}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {(onOpenJunctions || onOpenIncidents) && (
                <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                  {onOpenJunctions && (
                    <Button variant="secondary" size="sm" onClick={onOpenJunctions}>
                      <TrafficCone className="h-3.5 w-3.5" aria-hidden="true" />
                      Junction Manager
                    </Button>
                  )}
                  {onOpenIncidents && (
                    <Button variant="primary" size="sm" onClick={onOpenIncidents}>
                      <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                      Open Incidents
                    </Button>
                  )}
                </div>
              )}
            </aside>
          )}
        </div>
      </div>

      {/* Live Coordinates Directory Strip */}
      {!compact && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-[#DDE5F0] bg-white p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Radio className="h-4 w-4 text-[#20C6D7]" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-[#17243A]">
                  Registered Junctions ({filteredJunctions.length})
                </h3>
              </div>
              <Badge variant="green">LIVE DATA</Badge>
            </div>
            {filteredJunctions.length === 0 ? (
              <EmptyState
                title="No registered junctions yet"
                description="Create intersections in Junction Management to place live signal nodes on this GIS map."
              />
            ) : (
              <div className="divide-y divide-slate-100 max-h-52 overflow-y-auto">
                {filteredJunctions.map((j) => (
                  <button
                    key={j.junctionId}
                    type="button"
                    onClick={() => panToFeature(j.latitude, j.longitude)}
                    className="flex w-full items-center justify-between gap-3 py-2 text-left text-xs hover:bg-slate-50 px-2 rounded cursor-pointer"
                  >
                    <div>
                      <p className="font-semibold text-[#17243A]">
                        {j.name} <span className="font-mono text-[#74839A]">({j.junctionId})</span>
                      </p>
                      <p className="text-[#74839A]">
                        {j.corridor} • {j.latitude.toFixed(4)}, {j.longitude.toFixed(4)}
                      </p>
                    </div>
                    <StatusBadge status={j.currentSignalState} />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-[#DDE5F0] bg-white p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Ambulance className="h-4 w-4 text-[#7047FF]" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-[#17243A]">
                  Geo-Located Incidents &amp; Active Corridors
                </h3>
              </div>
              <Badge variant="green">LIVE DATA</Badge>
            </div>
            {filteredIncidents.length === 0 && activeEmergencies.length === 0 ? (
              <EmptyState
                title="No GPS-tagged incidents or active corridors"
                description="Incidents submitted with coordinates and active emergency operations render directly on the map."
              />
            ) : (
              <div className="divide-y divide-slate-100 max-h-52 overflow-y-auto">
                {activeEmergencies.map((e) => (
                  <button
                    key={e.emergencyId}
                    type="button"
                    onClick={() => panToFeature(e.originLat, e.originLng)}
                    className="flex w-full items-center justify-between gap-3 py-2 text-left text-xs hover:bg-slate-50 px-2 rounded cursor-pointer"
                  >
                    <div>
                      <p className="font-semibold text-[#7047FF]">
                        {e.vehicleCategory}: {e.originName} → {e.destinationName}
                      </p>
                      <p className="text-[#74839A] font-mono">{e.emergencyId}</p>
                    </div>
                    <StatusBadge status={e.status} />
                  </button>
                ))}
                {filteredIncidents.map((inc) => (
                  <button
                    key={inc.incidentId}
                    type="button"
                    onClick={() => panToFeature(inc.latitude, inc.longitude)}
                    className="flex w-full items-center justify-between gap-3 py-2 text-left text-xs hover:bg-slate-50 px-2 rounded cursor-pointer"
                  >
                    <div>
                      <p className="font-semibold text-[#17243A]">
                        {inc.category} — {inc.location}
                      </p>
                      <p className="text-[#74839A] font-mono">
                        {inc.incidentId} • {inc.severity}
                      </p>
                    </div>
                    <StatusBadge status={inc.status} />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
