import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Box,
  Camera,
  Eye,
  Layers,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Sliders,
  TrafficCone,
  X,
} from 'lucide-react'
import {
  AdaptiveSignalSimulator,
  SIMULATOR_SYNC_EVENT,
  SIMULATOR_SYNC_STORAGE_KEY,
} from './AdaptiveSignalSimulator'
import {
  createSimulatedVehicles,
  detectWebGlSupport,
  JUNCTION_STATUS_COLORS,
  mapJunctionsToTwinNodes,
  stepSimulatedVehicles,
} from '../../utils/digitalTwinModel'
import { Alert } from '../ui/Alert'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { PageHeader } from '../ui/PageHeader'

const CAMERA_PRESETS = {
  overview: { label: 'City Overview', pos: [34, 28, 36], target: [0, 0, 0] },
  intersection: { label: 'Central Intersection', pos: [18, 16, 20], target: [0, 0, 0] },
  corridor: { label: 'Corridor Flyover', pos: [0, 18, 44], target: [0, 0, -6] },
  street: { label: 'Street Level', pos: [11, 5.5, 12], target: [0, 1.5, 0] },
}

function readInitialSimulatorState() {
  try {
    const raw = localStorage.getItem(SIMULATOR_SYNC_STORAGE_KEY)
    if (raw) return JSON.parse(raw)
  } catch {
    // ignore
  }
  return {
    mode: 'Adaptive',
    running: true,
    phase: 'NS_GREEN',
    nsSignal: 'green',
    ewSignal: 'red',
    pedActive: false,
    remainingSec: 12,
    queues: { N: 6, S: 5, E: 4, W: 4 },
  }
}

/**
 * Interactive 3D Smart City Digital Twin powered by dynamically imported Three.js.
 * - Synchronized with Firestore junctions, incidents, emergencies, and AdaptiveSignalSimulator.
 * - Clearly labels LIVE OPERATIONAL DATA vs. SIMULATED DATA vs. OFFLINE DATA.
 * - Includes reduced-motion support, WebGL disposal, and graceful non-WebGL fallback.
 */
export function SmartCityDigitalTwin({
  junctions = [],
  incidents = [],
  emergencies = [],
}) {
  const containerRef = useRef(null)
  const wrapperRef = useRef(null)
  const cameraApiRef = useRef(null)

  const [webglAvailable] = useState(() => detectWebGlSupport())
  const [initError, setInitError] = useState('')
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [simRunning, setSimRunning] = useState(true)
  const [showSimulatorDock, setShowSimulatorDock] = useState(true)
  const [selectedJunctionId, setSelectedJunctionId] = useState(null)
  const [cameraPreset, setCameraPreset] = useState('overview')
  const [layers, setLayers] = useState({
    buildings: true,
    vehicles: true,
    signals: true,
    streetLights: true,
    incidents: true,
  })
  const [signalState, setSignalState] = useState(readInitialSimulatorState)

  const twinNodes = useMemo(
    () => mapJunctionsToTwinNodes(junctions, incidents, emergencies),
    [junctions, incidents, emergencies]
  )

  const selectedNode = useMemo(
    () =>
      twinNodes.find((n) => (n.junctionId || n.id) === selectedJunctionId) ||
      null,
    [twinNodes, selectedJunctionId]
  )

  // Listen to AdaptiveSignalSimulator broadcasts
  useEffect(() => {
    const handler = (e) => {
      if (e?.detail) setSignalState(e.detail)
    }
    window.addEventListener(SIMULATOR_SYNC_EVENT, handler)
    return () => window.removeEventListener(SIMULATOR_SYNC_EVENT, handler)
  }, [])

  // Keep refs for animation loop without re-initializing WebGL
  const stateRefs = useRef({
    simRunning,
    signalState,
    layers,
    twinNodes,
  })
  useEffect(() => {
    stateRefs.current = { simRunning, signalState, layers, twinNodes }
  }, [simRunning, signalState, layers, twinNodes])

  useEffect(() => {
    if (!webglAvailable || !containerRef.current) return undefined

    let cancelled = false
    let rafId = 0
    let cleanupFn = () => {}

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

    Promise.all([
      import('three'),
      import('three/examples/jsm/controls/OrbitControls.js'),
    ])
      .then(([THREE, { OrbitControls }]) => {
        if (cancelled || !containerRef.current) return

        const container = containerRef.current
        const width = Math.max(320, container.clientWidth)
        const height = Math.max(360, container.clientHeight)

        const scene = new THREE.Scene()
        scene.background = new THREE.Color(0x0b1220)
        scene.fog = new THREE.FogExp2(0x0b1220, 0.0085)

        const camera = new THREE.PerspectiveCamera(45, width / height, 0.5, 220)
        camera.position.set(...CAMERA_PRESETS.overview.pos)

        const renderer = new THREE.WebGLRenderer({
          antialias: true,
          powerPreference: 'high-performance',
        })
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
        renderer.setSize(width, height)
        renderer.shadowMap.enabled = true
        renderer.shadowMap.type = THREE.PCFShadowMap
        container.innerHTML = ''
        container.appendChild(renderer.domElement)

        const controls = new OrbitControls(camera, renderer.domElement)
        controls.enableDamping = true
        controls.dampingFactor = 0.08
        controls.maxPolarAngle = Math.PI / 2 - 0.06
        controls.minDistance = 8
        controls.maxDistance = 95

        cameraApiRef.current = {
          applyPreset: (presetKey) => {
            const p = CAMERA_PRESETS[presetKey] || CAMERA_PRESETS.overview
            camera.position.set(...p.pos)
            controls.target.set(...p.target)
            controls.update()
          },
        }

        // Lighting
        const ambient = new THREE.AmbientLight(0xdbeafe, 0.72)
        scene.add(ambient)
        const sun = new THREE.DirectionalLight(0xffffff, 1.1)
        sun.position.set(28, 46, 22)
        sun.castShadow = true
        sun.shadow.mapSize.width = 1024
        sun.shadow.mapSize.height = 1024
        scene.add(sun)

        // Ground plane & Sidewalks
        const ground = new THREE.Mesh(
          new THREE.PlaneGeometry(110, 110),
          new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.92 })
        )
        ground.rotation.x = -Math.PI / 2
        ground.receiveShadow = true
        scene.add(ground)

        // Multi-lane Road Network (3x3 smart city grid)
        const roadMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 })
        const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9 })
        const roadCoords = [-24, 0, 24]

        for (const c of roadCoords) {
          // N/S road
          const nsRoad = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.12, 86), roadMat)
          nsRoad.position.set(c, 0.06, 0)
          nsRoad.receiveShadow = true
          scene.add(nsRoad)
          // E/W road
          const ewRoad = new THREE.Mesh(new THREE.BoxGeometry(86, 0.12, 7.2), roadMat)
          ewRoad.position.set(0, 0.06, c)
          ewRoad.receiveShadow = true
          scene.add(ewRoad)
        }

        // Instanced lane dashes & crosswalk stripes
        const stripeGeo = new THREE.BoxGeometry(0.24, 0.04, 1.6)
        const stripeMat = new THREE.MeshBasicMaterial({ color: 0x94a3b8 })
        const dashPositions = []
        for (const c of roadCoords) {
          for (let p = -38; p <= 38; p += 4.2) {
            if (Math.abs(p) < 6 || Math.abs(Math.abs(p) - 24) < 6) continue
            dashPositions.push({ x: c, z: p, rotY: 0 })
            dashPositions.push({ x: p, z: c, rotY: Math.PI / 2 })
          }
        }
        const dashInst = new THREE.InstancedMesh(stripeGeo, stripeMat, dashPositions.length)
        const dummy = new THREE.Object3D()
        dashPositions.forEach((d, idx) => {
          dummy.position.set(d.x, 0.14, d.z)
          dummy.rotation.set(0, d.rotY, 0)
          dummy.updateMatrix()
          dashInst.setMatrixAt(idx, dummy.matrix)
        })
        scene.add(dashInst)

        // Central Pedestrian Crosswalk Bars (reactive to PED_WALK)
        const pedWalkMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 })
        for (let s = -2.4; s <= 2.4; s += 0.96) {
          const barN = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.05, 1.3), pedWalkMat)
          barN.position.set(s, 0.14, -4.6)
          scene.add(barN)
          const barS = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.05, 1.3), pedWalkMat)
          barS.position.set(s, 0.14, 4.6)
          scene.add(barS)
          const barE = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.05, 0.45), pedWalkMat)
          barE.position.set(4.6, 0.14, s)
          scene.add(barE)
          const barW = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.05, 0.45), pedWalkMat)
          barW.position.set(-4.6, 0.14, s)
          scene.add(barW)
        }

        // Layer Groups
        const buildingsGroup = new THREE.Group()
        const lightsGroup = new THREE.Group()
        const signalsGroup = new THREE.Group()
        const vehiclesGroup = new THREE.Group()
        const junctionsGroup = new THREE.Group()
        const incidentsGroup = new THREE.Group()
        scene.add(
          buildingsGroup,
          lightsGroup,
          signalsGroup,
          vehiclesGroup,
          junctionsGroup,
          incidentsGroup
        )

        // Urban City Blocks & Buildings (deterministic heights)
        const blockCenters = [-12, 12]
        const buildingPalette = [0x1e293b, 0x172554, 0x1e3a5f, 0x263859]
        let bSeed = 1
        for (const bx of blockCenters) {
          for (const bz of blockCenters) {
            const pad = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.25, 15.2), sidewalkMat)
            pad.position.set(bx, 0.12, bz)
            pad.receiveShadow = true
            buildingsGroup.add(pad)

            const offsets = [
              [-3.6, -3.6],
              [3.6, -3.6],
              [-3.6, 3.6],
              [3.6, 3.6],
            ]
            for (const [ox, oz] of offsets) {
              bSeed = (bSeed * 17 + 7) % 100
              const h = 4.5 + (bSeed % 11)
              const bMesh = new THREE.Mesh(
                new THREE.BoxGeometry(5.2, h, 5.2),
                new THREE.MeshStandardMaterial({
                  color: buildingPalette[bSeed % buildingPalette.length],
                  roughness: 0.65,
                  metalness: 0.2,
                })
              )
              bMesh.position.set(bx + ox, h / 2 + 0.25, bz + oz)
              bMesh.castShadow = true
              bMesh.receiveShadow = true
              buildingsGroup.add(bMesh)
            }
          }
        }

        // Street Lighting (Instanced Poles + Glowing Bulbs)
        const poleGeo = new THREE.CylinderGeometry(0.08, 0.11, 4.4, 6)
        const poleMat = new THREE.MeshStandardMaterial({ color: 0x64748b })
        const bulbGeo = new THREE.SphereGeometry(0.22, 8, 8)
        const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfde68a })
        const lampCoords = [
          [-4.4, -10], [4.4, -10], [-4.4, 10], [4.4, 10],
          [-10, -4.4], [-10, 4.4], [10, -4.4], [10, 4.4],
        ]
        for (const [lx, lz] of lampCoords) {
          const pole = new THREE.Mesh(poleGeo, poleMat)
          pole.position.set(lx, 2.2, lz)
          lightsGroup.add(pole)
          const bulb = new THREE.Mesh(bulbGeo, bulbMat)
          bulb.position.set(lx, 4.45, lz)
          lightsGroup.add(bulb)
        }

        // 3D Traffic Signals at Central Intersection (Synced with AdaptiveSignalSimulator)
        const createSignalAssembly = (x, z) => {
          const g = new THREE.Group()
          g.position.set(x, 0, z)
          const post = new THREE.Mesh(
            new THREE.CylinderGeometry(0.12, 0.14, 4.6, 8),
            new THREE.MeshStandardMaterial({ color: 0x475569 })
          )
          post.position.y = 2.3
          g.add(post)
          const housing = new THREE.Mesh(
            new THREE.BoxGeometry(0.7, 1.9, 0.65),
            new THREE.MeshStandardMaterial({ color: 0x0f172a })
          )
          housing.position.y = 4.5
          g.add(housing)
          const redMat = new THREE.MeshBasicMaterial({ color: 0x334155 })
          const amberMat = new THREE.MeshBasicMaterial({ color: 0x334155 })
          const greenMat = new THREE.MeshBasicMaterial({ color: 0x334155 })
          const lampGeo = new THREE.SphereGeometry(0.2, 10, 10)
          const rLamp = new THREE.Mesh(lampGeo, redMat)
          rLamp.position.set(0, 5.05, 0.34)
          const aLamp = new THREE.Mesh(lampGeo, amberMat)
          aLamp.position.set(0, 4.5, 0.34)
          const gLamp = new THREE.Mesh(lampGeo, greenMat)
          gLamp.position.set(0, 3.95, 0.34)
          g.add(rLamp, aLamp, gLamp)
          signalsGroup.add(g)
          return { redMat, amberMat, greenMat }
        }

        const nsSignalRig = createSignalAssembly(-4.4, -4.4)
        const ewSignalRig = createSignalAssembly(4.4, 4.4)

        // Interactive Firestore Junction Beacons
        const clickableMeshes = []
        const nodes = stateRefs.current.twinNodes
        nodes.forEach((node) => {
          const beaconGeo = new THREE.CylinderGeometry(0.9, 1.1, 0.4, 16)
          const beaconMat = new THREE.MeshStandardMaterial({
            color: node.statusInfo.threeHex,
            emissive: node.statusInfo.threeHex,
            emissiveIntensity: 0.45,
          })
          const beacon = new THREE.Mesh(beaconGeo, beaconMat)
          beacon.position.set(node.twinX, 0.32, node.twinZ)
          beacon.userData = { junctionId: node.junctionId || node.id }
          junctionsGroup.add(beacon)
          clickableMeshes.push(beacon)

          // Elevated ring marker for easy selection
          const ring = new THREE.Mesh(
            new THREE.TorusGeometry(1.5, 0.12, 8, 24),
            new THREE.MeshBasicMaterial({ color: node.statusInfo.threeHex })
          )
          ring.rotation.x = Math.PI / 2
          ring.position.set(node.twinX, 6.2, node.twinZ)
          ring.userData = { junctionId: node.junctionId || node.id }
          junctionsGroup.add(ring)
          clickableMeshes.push(ring)

          // Active incident alert cone if linked incidents exist
          if (node.statusInfo.linkedIncidents.length > 0) {
            const cone = new THREE.Mesh(
              new THREE.ConeGeometry(0.95, 2.2, 12),
              new THREE.MeshBasicMaterial({ color: 0xf46b78 })
            )
            cone.position.set(node.twinX + 2.6, 2.1, node.twinZ - 2.6)
            cone.userData = { junctionId: node.junctionId || node.id }
            incidentsGroup.add(cone)
            clickableMeshes.push(cone)
          }
        })

        // Simulated Vehicles (Cars, Buses, Motorcycles, Emergency Vehicles)
        let simVehicles = createSimulatedVehicles()
        const vehicleMeshes = new Map()
        simVehicles.forEach((v) => {
          const w = v.type === 'motorcycle' ? 0.65 : v.type === 'bus' ? 1.45 : 1.25
          const h = v.type === 'motorcycle' ? 0.85 : v.type === 'bus' ? 1.75 : 1.05
          const group = new THREE.Group()
          const body = new THREE.Mesh(
            new THREE.BoxGeometry(w, h, v.length),
            new THREE.MeshStandardMaterial({
              color: v.color,
              roughness: 0.35,
              metalness: 0.25,
            })
          )
          body.position.y = h / 2 + 0.15
          body.castShadow = true
          group.add(body)

          if (v.type === 'emergency') {
            const siren = new THREE.Mesh(
              new THREE.BoxGeometry(0.7, 0.25, 0.4),
              new THREE.MeshBasicMaterial({ color: 0xffffff })
            )
            siren.position.y = h + 0.28
            group.add(siren)
          }

          vehiclesGroup.add(group)
          vehicleMeshes.set(v.id, group)
        })

        // Raycaster for Junction Selection
        const raycaster = new THREE.Raycaster()
        const pointer = new THREE.Vector2()
        const onPointerDown = (evt) => {
          const rect = renderer.domElement.getBoundingClientRect()
          pointer.x = ((evt.clientX - rect.left) / rect.width) * 2 - 1
          pointer.y = -((evt.clientY - rect.top) / rect.height) * 2 + 1
          raycaster.setFromCamera(pointer, camera)
          const hits = raycaster.intersectObjects(clickableMeshes, false)
          if (hits.length > 0 && hits[0].object?.userData?.junctionId) {
            setSelectedJunctionId(hits[0].object.userData.junctionId)
          }
        }
        renderer.domElement.addEventListener('pointerdown', onPointerDown)

        // Resize handling
        const onResize = () => {
          if (!containerRef.current) return
          const w = Math.max(320, containerRef.current.clientWidth)
          const h = Math.max(360, containerRef.current.clientHeight)
          camera.aspect = w / h
          camera.updateProjectionMatrix()
          renderer.setSize(w, h)
        }
        window.addEventListener('resize', onResize)

        // Animation Loop (throttled ~30fps if reduced-motion)
        let lastTime = performance.now()
        const animate = (now) => {
          if (cancelled) return
          rafId = window.requestAnimationFrame(animate)

          const dt = (now - lastTime) / 1000
          if (prefersReducedMotion && dt < 0.12) return
          lastTime = now

          const { simRunning: run, signalState: sig, layers: lyr } = stateRefs.current

          // Sync layer visibility
          buildingsGroup.visible = lyr.buildings
          vehiclesGroup.visible = lyr.vehicles
          signalsGroup.visible = lyr.signals
          lightsGroup.visible = lyr.streetLights
          incidentsGroup.visible = lyr.incidents

          // Sync 3D Traffic Signal Lamps with AdaptiveSignalSimulator
          nsSignalRig.redMat.color.setHex(sig.nsSignal === 'red' ? 0xf46b78 : 0x334155)
          nsSignalRig.amberMat.color.setHex(sig.nsSignal === 'amber' ? 0xffb547 : 0x334155)
          nsSignalRig.greenMat.color.setHex(sig.nsSignal === 'green' ? 0x37d6a0 : 0x334155)

          ewSignalRig.redMat.color.setHex(sig.ewSignal === 'red' ? 0xf46b78 : 0x334155)
          ewSignalRig.amberMat.color.setHex(sig.ewSignal === 'amber' ? 0xffb547 : 0x334155)
          ewSignalRig.greenMat.color.setHex(sig.ewSignal === 'green' ? 0x37d6a0 : 0x334155)

          pedWalkMat.color.setHex(sig.pedActive ? 0x37d6a0 : 0xe2e8f0)

          // Advance simulated vehicles when both twin & simulator are running
          if (run && sig.running !== false) {
            simVehicles = stepSimulatedVehicles(simVehicles, dt, sig)
          }

          for (const v of simVehicles) {
            const mesh = vehicleMeshes.get(v.id)
            if (!mesh) continue
            if (v.axis === 'NS') {
              mesh.position.set(v.laneOffset, 0, v.pos)
              mesh.rotation.y = v.dir === 1 ? 0 : Math.PI
            } else {
              mesh.position.set(v.pos, 0, v.laneOffset)
              mesh.rotation.y = v.dir === 1 ? Math.PI / 2 : -Math.PI / 2
            }
          }

          controls.update()
          renderer.render(scene, camera)
        }
        rafId = window.requestAnimationFrame(animate)

        cleanupFn = () => {
          window.cancelAnimationFrame(rafId)
          window.removeEventListener('resize', onResize)
          renderer.domElement.removeEventListener('pointerdown', onPointerDown)
          controls.dispose()
          scene.traverse((obj) => {
            if (obj.geometry) obj.geometry.dispose()
            if (obj.material) {
              if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose())
              else obj.material.dispose()
            }
          })
          renderer.dispose()
          if (renderer.domElement.parentNode) {
            renderer.domElement.parentNode.removeChild(renderer.domElement)
          }
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setInitError(err?.message || 'Unable to initialize Three.js WebGL context.')
        }
      })

    return () => {
      cancelled = true
      cleanupFn()
    }
  }, [webglAvailable, twinNodes.length])

  const handleCameraPreset = (key) => {
    setCameraPreset(key)
    cameraApiRef.current?.applyPreset(key)
  }

  const toggleFullscreen = () => {
    if (!wrapperRef.current) return
    if (!document.fullscreenElement) {
      wrapperRef.current.requestFullscreen?.().then(() => setIsFullscreen(true)).catch(() => {})
    } else {
      document.exitFullscreen?.().then(() => setIsFullscreen(false)).catch(() => {})
    }
  }

  return (
    <div ref={wrapperRef} className="space-y-5">
      <PageHeader
        eyebrow="3D Smart City Operations"
        title="Interactive 3D Smart City Digital Twin"
        description="WebGL urban traffic visualization linking live Cloud Firestore junction & incident records with the Adaptive Signal Simulator."
        badges={
          <>
            <Badge variant="green">LIVE OPERATIONAL DATA (Junctions &amp; Incidents)</Badge>
            <Badge variant="amber">SIMULATED DATA (3D Vehicles &amp; Signal Timing)</Badge>
          </>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant={simRunning ? 'secondary' : 'primary'}
              size="sm"
              onClick={() => setSimRunning((r) => !r)}
            >
              {simRunning ? (
                <>
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  Pause 3D Flow
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  Resume 3D Flow
                </>
              )}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => handleCameraPreset('overview')}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset Camera
            </Button>
            <Button variant="secondary" size="sm" onClick={toggleFullscreen}>
              {isFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            </Button>
          </div>
        }
      />

      {/* Compact Control Toolbar: Camera Presets + Layer Toggles */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DDE5F0] bg-white px-4 py-3 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 font-semibold text-slate-600 mr-1">
            <Camera className="h-3.5 w-3.5 text-[#20C6D7]" aria-hidden="true" />
            Camera:
          </span>
          {Object.entries(CAMERA_PRESETS).map(([key, preset]) => (
            <button
              key={key}
              type="button"
              onClick={() => handleCameraPreset(key)}
              className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                cameraPreset === key
                  ? 'bg-[#101B2D] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 font-semibold text-slate-600">
            <Layers className="h-3.5 w-3.5 text-[#20C6D7]" aria-hidden="true" />
            Layers:
          </span>
          {[
            ['buildings', 'Buildings'],
            ['vehicles', 'Sim Vehicles'],
            ['signals', '3D Signals'],
            ['streetLights', 'Lights'],
            ['incidents', 'Incidents'],
          ].map(([key, label]) => (
            <label key={key} className="inline-flex items-center gap-1 cursor-pointer">
              <input
                type="checkbox"
                checked={layers[key]}
                onChange={(e) =>
                  setLayers((prev) => ({ ...prev, [key]: e.target.checked }))
                }
                className="h-3.5 w-3.5 rounded border-slate-300"
              />
              <span className="text-slate-700">{label}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Main 3D Viewport + Junction Inspector Panel */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-8 relative overflow-hidden rounded-xl border border-[#DDE5F0] bg-[#0B1220]">
          {/* Live Telemetry Overlay Pill */}
          <div className="absolute left-3 top-3 z-10 flex flex-wrap items-center gap-2 rounded-lg border border-[#20C6D7]/30 bg-[#0B1220]/88 px-3 py-1.5 text-[11px] text-[#F4F8FF] backdrop-blur">
            <TrafficCone className="h-3.5 w-3.5 text-[#FFB547]" aria-hidden="true" />
            <span>
              Signal: <strong className="font-mono text-[#FFB547]">{signalState.phase}</strong> ({signalState.remainingSec}s)
            </span>
            <span className="text-slate-400">•</span>
            <span>Mode: <strong>{signalState.mode}</strong></span>
            <span className="hidden sm:inline text-slate-400">•</span>
            <span className="hidden sm:inline">Drag to orbit • Scroll to zoom • Click junction beacon</span>
          </div>

          {!webglAvailable || initError ? (
            /* Graceful Non-WebGL Fallback */
            <div className="p-6 text-[#F4F8FF] space-y-4 min-h-[420px]">
              <Alert variant="warning" title="Non-WebGL 2D Fallback Active">
                {initError || 'WebGL is disabled or unsupported in this browser.'} Showing
                operational junction schematic so the dashboard remains fully usable.
              </Alert>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {twinNodes.map((node) => (
                  <button
                    key={node.junctionId || node.id}
                    type="button"
                    onClick={() => setSelectedJunctionId(node.junctionId || node.id)}
                    className="flex items-center justify-between rounded-lg border border-slate-700 bg-[#101B32] p-3 text-left text-xs hover:border-[#20C6D7] cursor-pointer"
                  >
                    <div>
                      <p className="font-semibold text-white">{node.name}</p>
                      <p className="font-mono text-[10px] text-slate-400">{node.junctionId}</p>
                    </div>
                    <span
                      className="rounded-full px-2 py-0.5 text-[10px] font-bold text-[#0B1220]"
                      style={{ backgroundColor: node.statusInfo.hex }}
                    >
                      {node.statusInfo.label}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div
              ref={containerRef}
              className="h-[460px] w-full"
              aria-label="Interactive 3D Smart City Digital Twin viewport"
            />
          )}

          {/* Status Legend Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-[#09101D] px-4 py-2 text-[11px] text-slate-300">
            <div className="flex flex-wrap items-center gap-3">
              {Object.values(JUNCTION_STATUS_COLORS).map((st) => (
                <span key={st.label} className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: st.hex }}
                  />
                  {st.label}
                </span>
              ))}
            </div>
            <span className="text-[10px] text-slate-400">
              3D vehicles are simulated models, not real-time GPS vehicle feeds.
            </span>
          </div>
        </div>

        {/* Right: Junction Selection List & Inspector Panel */}
        <div className="lg:col-span-4 rounded-xl border border-[#DDE5F0] bg-white p-4 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
            <div className="flex items-center gap-2">
              <Box className="h-4 w-4 text-[#20C6D7]" aria-hidden="true" />
              <h2 className="text-sm font-bold text-[#101B2D]">
                Junction Inspector ({twinNodes.length})
              </h2>
            </div>
            {selectedNode && (
              <button
                type="button"
                onClick={() => setSelectedJunctionId(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Clear selected junction"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {selectedNode ? (
            <div className="space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-[#101B2D]">{selectedNode.name}</p>
                  <p className="font-mono text-[11px] text-slate-500">
                    {selectedNode.junctionId} • {selectedNode.corridor}
                  </p>
                </div>
                <span
                  className="rounded-full px-2.5 py-0.5 text-[11px] font-bold text-[#0B1220]"
                  style={{ backgroundColor: selectedNode.statusInfo.hex }}
                >
                  {selectedNode.statusInfo.label}
                </span>
              </div>

              <div className="rounded-lg border border-slate-200 bg-[#F5F7FB] p-3 space-y-1.5">
                <p>
                  <strong>Data Classification:</strong>{' '}
                  <span className="font-semibold text-[#101B2D]">
                    {selectedNode.statusInfo.dataTier}
                  </span>
                </p>
                <p>
                  <strong>Coordinates:</strong>{' '}
                  <span className="font-mono">
                    {Number(selectedNode.latitude).toFixed(5)},{' '}
                    {Number(selectedNode.longitude).toFixed(5)}
                  </span>
                </p>
                <p>
                  <strong>Configured Signal State:</strong>{' '}
                  {selectedNode.currentSignalState || 'Not configured'}
                </p>
                <p>
                  <strong>Traffic Density:</strong>{' '}
                  {selectedNode.trafficDensity || 'Unavailable'} ({selectedNode.densityMode || 'Simulated'})
                </p>
                <p>
                  <strong>Last DB Update:</strong> {selectedNode.updatedAt || 'Unavailable'}
                </p>
              </div>

              <div className="space-y-1.5">
                <p className="font-semibold text-[#101B2D]">
                  Associated Active Incidents ({selectedNode.statusInfo.linkedIncidents.length})
                </p>
                {selectedNode.statusInfo.linkedIncidents.length === 0 ? (
                  <p className="text-slate-500">No active incidents linked to this junction.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {selectedNode.statusInfo.linkedIncidents.map((inc) => (
                      <li
                        key={inc.incidentId}
                        className="rounded border border-red-200 bg-red-50/70 p-2 text-[11px]"
                      >
                        <span className="font-mono font-semibold text-red-900">
                          {inc.incidentId}
                        </span>{' '}
                        — {inc.category} ({inc.severity}) • {inc.status}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-xs text-slate-500">
                Click a 3D junction beacon in the scene or select a Firestore junction below to inspect status, coordinates, and incidents.
              </p>
              {twinNodes.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
                  No Firestore junctions configured yet. Add junctions in Junction Management to synchronize live nodes.
                </div>
              ) : (
                <div className="space-y-1.5 max-h-[340px] overflow-y-auto pr-1">
                  {twinNodes.map((node) => (
                    <button
                      key={node.junctionId || node.id}
                      type="button"
                      onClick={() => setSelectedJunctionId(node.junctionId || node.id)}
                      className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-[#F5F7FB] px-3 py-2 text-left text-xs hover:border-[#101B2D] cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[#101B2D]">{node.name}</p>
                        <p className="font-mono text-[10px] text-slate-500">
                          {node.junctionId} • {node.statusInfo.linkedIncidents.length} active incident(s)
                        </p>
                      </div>
                      <span className="flex items-center gap-1.5 shrink-0">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: node.statusInfo.hex }}
                        />
                        <Eye className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Synchronized Adaptive Signal Simulator Dock */}
      <div className="rounded-xl border border-[#DDE5F0] bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-[#20C6D7]" aria-hidden="true" />
            <h2 className="text-sm font-bold text-[#101B2D]">
              Synchronized Signal Controller (AdaptiveSignalSimulator Bridge)
            </h2>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowSimulatorDock((v) => !v)}
          >
            {showSimulatorDock ? 'Collapse Controller' : 'Expand Controller'}
          </Button>
        </div>
        {showSimulatorDock && (
          <AdaptiveSignalSimulator
            junctions={junctions}
            compact={true}
            onSimulationStateChange={setSignalState}
          />
        )}
      </div>
    </div>
  )
}
