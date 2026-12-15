import { useEffect, useMemo, useState } from 'react'
import { AlertOctagon, Camera, Play, Plus } from 'lucide-react'
import { v5CityService } from '../../services/v5CityService'
import {
  computeAccidentBlackspots,
  evaluateCameraCoverageGaps,
  runTrafficScenarioSimulation,
} from '../../services/v5CityEngine'
import { Badge } from '../ui/Badge'

export function CityPlanningSuitePanel({
  incidents = [],
  currentUser = null,
  canManageCameras = false,
}) {
  const [cameras, setCameras] = useState([])
  const [camForm, setCamForm] = useState({ name: '', cameraType: 'CCTV', location: '', status: 'Operational' })

  const [simParams, setSimParams] = useState({
    baseVolumeVph: 1400,
    roadClosed: false,
    greenSeconds: 40,
    cycleSeconds: 90,
    diversionSplitPct: 20,
    accidentLaneBlockagePct: 0,
  })
  const [simOutput, setSimOutput] = useState(() =>
    runTrafficScenarioSimulation({
      baseVolumeVph: 1400,
      roadClosed: false,
      greenSeconds: 40,
      cycleSeconds: 90,
      diversionSplitPct: 20,
      accidentLaneBlockagePct: 0,
    })
  )

  const loadCameras = async () => {
    const list = await v5CityService.getCameras()
    setCameras(list)
  }

  useEffect(() => {
    loadCameras()
  }, [])

  const blackspots = useMemo(
    () => computeAccidentBlackspots(incidents, { minCount: 2 }),
    [incidents]
  )
  const coverage = useMemo(
    () => evaluateCameraCoverageGaps(cameras, blackspots),
    [cameras, blackspots]
  )

  return (
    <div className="space-y-6">
      {/* Blackspots & Camera Coverage */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 text-xs">
          <h3 className="text-base font-semibold text-[#101B2D] flex items-center gap-2">
            <AlertOctagon className="w-4 h-4 text-red-600" />
            Accident Blackspot Analysis
          </h3>
          <p className="text-slate-500">
            Areas with ≥2 verified incident records. Clearly distinguished from predictive statistical risk models.
          </p>
          {blackspots.length === 0 ? (
            <p className="text-slate-500 py-3">No repeated accident blackspots (≥2 incidents) detected in current dataset.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {blackspots.map((b) => (
                <div key={b.area} className="py-2 flex items-center justify-between">
                  <div>
                    <strong className="text-[#101B2D]">{b.area}</strong>
                    <p className="text-slate-500">{b.classification}</p>
                  </div>
                  <Badge variant="red">{b.count} Incident(s)</Badge>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-[#101B2D] flex items-center gap-2">
              <Camera className="w-4 h-4 text-[#101B2D]" />
              Camera Coverage Planner
            </h3>
            <Badge variant="emerald">{coverage.operationalCount} Operational</Badge>
          </div>
          {canManageCameras && (
            <form
              onSubmit={async (e) => {
                e.preventDefault()
                await v5CityService.registerCamera(camForm, currentUser)
                setCamForm({ name: '', cameraType: 'CCTV', location: '', status: 'Operational' })
                loadCameras()
              }}
              className="grid grid-cols-1 sm:grid-cols-4 gap-2 bg-slate-50 p-2.5 rounded-lg border border-slate-200"
            >
              <input type="text" required placeholder="Camera Name" value={camForm.name} onChange={(e) => setCamForm({ ...camForm, name: e.target.value })} className="rounded border border-slate-300 bg-white px-2 py-1" />
              <select value={camForm.cameraType} onChange={(e) => setCamForm({ ...camForm, cameraType: e.target.value })} className="rounded border border-slate-300 bg-white px-2 py-1">
                <option>CCTV</option>
                <option>ANPR</option>
              </select>
              <input type="text" required placeholder="Corridor / Junction" value={camForm.location} onChange={(e) => setCamForm({ ...camForm, location: e.target.value })} className="rounded border border-slate-300 bg-white px-2 py-1" />
              <button type="submit" className="rounded bg-[#101B2D] text-white font-medium px-2 py-1 flex items-center justify-center gap-1">
                <Plus className="w-3 h-3" />
                Add
              </button>
            </form>
          )}
          <div className="divide-y divide-slate-100 max-h-44 overflow-y-auto">
            {coverage.cameras.map((cam) => (
              <div key={cam.id} className="py-1.5 flex justify-between">
                <span><strong>{cam.name}</strong> ({cam.cameraType}) — {cam.location}</span>
                <Badge variant={cam.status === 'Operational' ? 'emerald' : 'amber'}>{cam.status}</Badge>
              </div>
            ))}
          </div>
          {coverage.suggestedGaps.length > 0 && (
            <p className="text-[11px] text-amber-800 bg-amber-50 p-2 rounded border border-amber-200">
              Planning Estimate: {coverage.suggestedGaps.length} hotspot area(s) lack operational camera coverage (requires field GIS survey).
            </p>
          )}
        </div>
      </div>

      {/* What-If Traffic Scenario Simulator */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-[#101B2D]">What-If Traffic Scenario Simulator</h3>
            <p className="text-slate-500">
              Simulated before-and-after congestion &amp; queue model. Does not alter live physical signals or dispatch officers.
            </p>
          </div>
          <Badge variant="cyan">Simulated Output</Badge>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          <label className="block">
            <span className="text-slate-500">Volume (veh/hr)</span>
            <input type="number" min="100" value={simParams.baseVolumeVph} onChange={(e) => setSimParams({ ...simParams, baseVolumeVph: Number(e.target.value) })} className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5" />
          </label>
          <label className="block">
            <span className="text-slate-500">Green Signal (s)</span>
            <input type="number" min="10" max="120" value={simParams.greenSeconds} onChange={(e) => setSimParams({ ...simParams, greenSeconds: Number(e.target.value) })} className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5" />
          </label>
          <label className="block">
            <span className="text-slate-500">Diversion (%)</span>
            <input type="number" min="0" max="80" value={simParams.diversionSplitPct} onChange={(e) => setSimParams({ ...simParams, diversionSplitPct: Number(e.target.value) })} className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5" />
          </label>
          <label className="block">
            <span className="text-slate-500">Lane Blockage (%)</span>
            <input type="number" min="0" max="75" value={simParams.accidentLaneBlockagePct} onChange={(e) => setSimParams({ ...simParams, accidentLaneBlockagePct: Number(e.target.value) })} className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5" />
          </label>
          <label className="flex items-center gap-2 pt-5">
            <input type="checkbox" checked={simParams.roadClosed} onChange={(e) => setSimParams({ ...simParams, roadClosed: e.target.checked })} />
            Full Road Closure
          </label>
          <div className="pt-4">
            <button
              type="button"
              onClick={() => setSimOutput(runTrafficScenarioSimulation(simParams))}
              className="w-full rounded-lg bg-[#101B2D] text-white font-medium px-3 py-2 flex items-center justify-center gap-1"
            >
              <Play className="w-3.5 h-3.5" />
              Run Simulation
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
          <div>
            <span className="text-slate-400 block">Before Delay (Est.)</span>
            <strong className="text-base text-[#101B2D]">{simOutput.before.avgDelayMinutes} min</strong>
          </div>
          <div>
            <span className="text-slate-400 block">After Delay (Est.)</span>
            <strong className="text-base text-[#101B2D]">{simOutput.after.avgDelayMinutes} min</strong>
          </div>
          <div>
            <span className="text-slate-400 block">Est. Queue Length</span>
            <strong className="text-base text-[#101B2D]">{simOutput.after.estimatedQueueMeters} m</strong>
          </div>
        </div>
      </div>
    </div>
  )
}
