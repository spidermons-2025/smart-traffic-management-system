import { useEffect, useMemo, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import {
  Activity,
  Ambulance,
  CloudRain,
  Crosshair,
  Globe,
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
import { requestCurrentLocation } from '../../utils/geolocationHelper'

const MAP_TILE_STYLES = {
  street: {
    label: 'Street',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
  },
  satellite: {
    label: 'Satellite',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics',
  },
  hybrid: {
    label: 'Hybrid',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    labelUrl: 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri &mdash; World Imagery + Labels',
  },
  dark: {
    label: 'Dark',
    url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
    attribution: '&copy; OpenStreetMap &copy; CARTO',
  },
}

function describeWmoWeatherCode(code) {
  if (code === 0) return 'Clear Sky'
  if ([1, 2, 3].includes(code)) return 'Partly Cloudy'
  if ([45, 48].includes(code)) return 'Fog / Mist'
  if ([51, 53, 55, 56, 57].includes(code)) return 'Drizzle'
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return 'Rain'
  if ([71, 73, 75, 77, 85, 86].includes(code)) return 'Snow'
  if ([95, 96, 99].includes(code)) return 'Thunderstorm'
  return 'Live Conditions'
}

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
  const baseLayerGroupRef = useRef(null)

  const [searchQuery, setSearchQuery] = useState('')
  const [mapStyle, setMapStyle] = useState('satellite')
  const [userLocation, setUserLocation] = useState(null)
  const [gpsLoading, setGpsLoading] = useState(false)
  const [searchedPin, setSearchedPin] = useState(null)
  const [placeSearching, setPlaceSearching] = useState(false)
  const [mapStatusNotice, setMapStatusNotice] = useState('')
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [selectedFeature, setSelectedFeature] = useState(null)
  const [tileOffline, setTileOffline] = useState(
    () => typeof navigator !== 'undefined' && navigator.onLine === false
  )
  const [cityWeather, setCityWeather] = useState(null)
  const [weatherNotice, setWeatherNotice] = useState('')
  const [weatherLoading, setWeatherLoading] = useState(false)

  const fetchOpenMeteoWeather = async (lat, lng) => {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(
      lat
    )}&longitude=${encodeURIComponent(
      lng
    )}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code`
    const resp = await fetch(url)
    if (!resp.ok) throw new Error('Open-Meteo weather request failed')
    const json = await resp.json()
    const cur = json?.current
    if (!cur) throw new Error('Missing current weather payload')
    return {
      source: 'Open-Meteo Live',
      weatherCondition: { description: { text: describeWmoWeatherCode(cur.weather_code) } },
      temperature: { degrees: cur.temperature_2m, unit: 'CELSIUS' },
      relativeHumidity: cur.relative_humidity_2m,
      windSpeedKmh: cur.wind_speed_10m,
    }
  }

  const handleCheckCityWeather = async (overrideCoords = null) => {
    const mapCenter = mapInstanceRef.current?.getCenter?.()
    const targetLat =
      overrideCoords?.lat ??
      userLocation?.latitude ??
      searchedPin?.lat ??
      mapCenter?.lat ??
      DEFAULT_CITY_CENTER.lat
    const targetLng =
      overrideCoords?.lng ??
      userLocation?.longitude ??
      searchedPin?.lng ??
      mapCenter?.lng ??
      DEFAULT_CITY_CENTER.lng

    setWeatherLoading(true)
    setWeatherNotice('')
    const res = await googleServices.fetchCurrentWeather({
      lat: targetLat,
      lng: targetLng,
    })
    if (res.success && res.data) {
      setWeatherLoading(false)
      setCityWeather({ ...res.data, source: 'Google Weather' })
      return
    }
    try {
      const liveFallback = await fetchOpenMeteoWeather(targetLat, targetLng)
      setWeatherLoading(false)
      setCityWeather(liveFallback)
    } catch {
      setWeatherLoading(false)
      setCityWeather(null)
      setWeatherNotice('Live weather service temporarily unreachable.')
    }
  }

  const handleLocateUser = async (silent = false) => {
    if (!silent) {
      setGpsLoading(true)
      setMapStatusNotice('')
    }
    const geo = await requestCurrentLocation()
    if (!silent) setGpsLoading(false)
    if (!geo.success) {
      if (!silent) setMapStatusNotice(geo.error || 'Unable to acquire GPS location.')
      return
    }
    const nextLoc = {
      latitude: geo.latitude,
      longitude: geo.longitude,
      accuracy: geo.accuracy,
    }
    setUserLocation(nextLoc)
    if (!silent) {
      setMapStatusNotice(
        `Centered on your GPS location (${geo.latitude.toFixed(5)}, ${geo.longitude.toFixed(5)}).`
      )
      handleCheckCityWeather({ lat: geo.latitude, lng: geo.longitude })
    }
    const map = mapInstanceRef.current
    if (map) {
      map.setView([geo.latitude, geo.longitude], 15, { animate: true })
    }
  }

  const handlePlaceSearch = async (e) => {
    if (e?.preventDefault) e.preventDefault()
    const q = searchQuery.trim()
    if (!q) return
    setPlaceSearching(true)
    setMapStatusNotice('')

    // First check local junctions/incidents match
    const localJunction = filteredJunctions[0]
    if (localJunction) {
      setPlaceSearching(false)
      panToFeature(localJunction.latitude, localJunction.longitude)
      setMapStatusNotice(`Focused on junction ${localJunction.name}.`)
      return
    }
    const localIncident = filteredIncidents[0]
    if (localIncident) {
      setPlaceSearching(false)
      panToFeature(localIncident.latitude, localIncident.longitude)
      setMapStatusNotice(`Focused on incident ${localIncident.incidentId}.`)
      return
    }

    // Try Google Geocoding proxy, then fall back to free OpenStreetMap Nominatim
    const gRes = await googleServices.geocodeLocation({ address: q })
    if (gRes.success && Number.isFinite(gRes.data?.latitude) && Number.isFinite(gRes.data?.longitude)) {
      const { latitude: lat, longitude: lng, formattedAddress } = gRes.data
      setPlaceSearching(false)
      setSearchedPin({ lat, lng, label: formattedAddress || q })
      panToFeature(lat, lng)
      setMapStatusNotice(`Found: ${formattedAddress || q}`)
      handleCheckCityWeather({ lat, lng })
      return
    }

    try {
      const nomUrl = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`
      const resp = await fetch(nomUrl, { headers: { Accept: 'application/json' } })
      const list = await resp.json()
      setPlaceSearching(false)
      if (Array.isArray(list) && list.length > 0) {
        const lat = Number(list[0].lat)
        const lng = Number(list[0].lon)
        const label = list[0].display_name || q
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          setSearchedPin({ lat, lng, label })
          panToFeature(lat, lng)
          setMapStatusNotice(`Found: ${label}`)
          handleCheckCityWeather({ lat, lng })
          return
        }
      }
      setMapStatusNotice(`No location found for "${q}". Try a fuller city or road name.`)
    } catch {
      setPlaceSearching(false)
      setMapStatusNotice('Location search service unreachable right now.')
    }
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

    const baseGroup = L.layerGroup().addTo(map)
    const overlayGroup = L.layerGroup().addTo(map)
    mapInstanceRef.current = map
    baseLayerGroupRef.current = baseGroup
    layerGroupRef.current = overlayGroup

    // Silently try acquiring user's accurate GPS location on initial load
    requestCurrentLocation().then((geo) => {
      if (geo.success && mapInstanceRef.current) {
        setUserLocation({
          latitude: geo.latitude,
          longitude: geo.longitude,
          accuracy: geo.accuracy,
        })
        mapInstanceRef.current.setView([geo.latitude, geo.longitude], 14, { animate: true })
      }
    })

    return () => {
      map.remove()
      mapInstanceRef.current = null
      baseLayerGroupRef.current = null
      layerGroupRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Switch base tile layer dynamically (Street / Satellite / Hybrid / Dark)
  useEffect(() => {
    const baseGroup = baseLayerGroupRef.current
    if (!baseGroup) return
    baseGroup.clearLayers()
    const cfg = MAP_TILE_STYLES[mapStyle] || MAP_TILE_STYLES.satellite
    const mainTile = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      maxZoom: 19,
    })
    mainTile.on('tileerror', () => {
      setTileOffline(true)
    })
    mainTile.on('load', () => {
      setTileOffline(false)
    })
    mainTile.addTo(baseGroup)
    if (cfg.labelUrl) {
      L.tileLayer(cfg.labelUrl, { maxZoom: 19, opacity: 0.9 }).addTo(baseGroup)
    }
  }, [mapStyle])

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

    // 6. User Accurate GPS Pin
    if (userLocation) {
      const gpsMarker = L.circleMarker([userLocation.latitude, userLocation.longitude], {
        radius: 9,
        color: '#FFFFFF',
        weight: 3,
        fillColor: '#2563EB',
        fillOpacity: 1,
      })
      gpsMarker.bindTooltip(
        `Your GPS Location (${userLocation.latitude.toFixed(4)}, ${userLocation.longitude.toFixed(4)})`,
        { direction: 'top', offset: [0, -8] }
      )
      gpsMarker.addTo(group)
    }

    // 7. Searched Place Pin
    if (searchedPin) {
      const pinMarker = L.circleMarker([searchedPin.lat, searchedPin.lng], {
        radius: 9,
        color: '#FFFFFF',
        weight: 3,
        fillColor: '#10B981',
        fillOpacity: 1,
      })
      pinMarker.bindTooltip(searchedPin.label, { direction: 'top', offset: [0, -8] })
      pinMarker.addTo(group)
    }
  }, [activeEmergencies, filteredIncidents, filteredJunctions, incidents, layers, searchedPin, userLocation, violations])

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
    const target = userLocation
      ? [userLocation.latitude, userLocation.longitude]
      : filteredJunctions.length > 0
        ? [filteredJunctions[0].latitude, filteredJunctions[0].longitude]
        : [DEFAULT_CITY_CENTER.lat, DEFAULT_CITY_CENTER.lng]
    map.setView(target, userLocation ? 15 : 13, { animate: true })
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
          <form onSubmit={handlePlaceSearch} className="flex w-full sm:w-auto items-center gap-1.5">
            <div className="w-full sm:w-64">
              <InputField
                id="gis-map-search"
                placeholder="Search any city, road, junction..."
                leftIcon={Search}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-9 bg-[#182A46] border-[#20C6D7]/35 text-[#F4F8FF] placeholder:text-[#74839A]"
              />
            </div>
            <Button type="submit" variant="primary" size="sm" disabled={placeSearching}>
              {placeSearching ? 'Finding...' : 'Go'}
            </Button>
          </form>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="inline-flex rounded-lg border border-slate-600 bg-[#182A46] p-0.5 mr-1">
              {Object.entries(MAP_TILE_STYLES).map(([key, cfg]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setMapStyle(key)}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                    mapStyle === key
                      ? 'bg-[#20C6D7] text-[#101B2D]'
                      : 'text-slate-200 hover:text-white'
                  }`}
                >
                  {key === 'satellite' && <Globe className="h-3 w-3" aria-hidden="true" />}
                  {cfg.label}
                </button>
              ))}
            </div>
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
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={gpsLoading}
              onClick={() => handleLocateUser(false)}
            >
              <Crosshair className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
              {gpsLoading ? 'Locating...' : 'My GPS'}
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
              onClick={() => handleCheckCityWeather()}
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

        {(mapStatusNotice || cityWeather || weatherNotice) && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DDE5F0] bg-sky-50/70 px-4 py-2 text-xs">
            <span className="text-slate-700 font-medium">
              {mapStatusNotice ||
                (userLocation
                  ? `GPS Active: ${userLocation.latitude.toFixed(5)}, ${userLocation.longitude.toFixed(5)} (±${Math.round(userLocation.accuracy || 0)}m)`
                  : 'Click "My GPS" to center on your exact location.')}
            </span>
            <div className="flex flex-wrap items-center gap-3">
              {weatherNotice && <span className="font-medium text-amber-700">{weatherNotice}</span>}
              {cityWeather && (
                <span className="font-semibold text-sky-900">
                  Weather ({cityWeather.source || 'Live'}):{' '}
                  {cityWeather.weatherCondition?.description?.text || 'Recorded'}{' '}
                  {cityWeather.temperature?.degrees !== undefined
                    ? `${cityWeather.temperature.degrees}°${cityWeather.temperature.unit === 'FAHRENHEIT' ? 'F' : 'C'}`
                    : ''}
                  {cityWeather.relativeHumidity !== undefined
                    ? ` • Humidity ${cityWeather.relativeHumidity}%`
                    : ''}
                  {cityWeather.windSpeedKmh !== undefined
                    ? ` • Wind ${cityWeather.windSpeedKmh} km/h`
                    : ''}
                </span>
              )}
            </div>
          </div>
        )}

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
