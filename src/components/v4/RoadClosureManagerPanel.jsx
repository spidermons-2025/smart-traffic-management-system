import { useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, Construction, MapPin, Plus, Route } from 'lucide-react'
import { googleServices } from '../../services/googleServices'
import { v4OperationsService } from '../../services/v4OperationsService'
import {
  resolveRoadClosureEffectiveStatus,
  ROAD_CLOSURE_STATUS,
} from '../../services/v4OperationsEngine'
import { Badge } from '../ui/Badge'

export function RoadClosureManagerPanel({ currentUser = null, readOnly = false }) {
  const [closures, setClosures] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [routeEstimate, setRouteEstimate] = useState(null)
  const [routeNotice, setRouteNotice] = useState('')
  const [estimatingRoute, setEstimatingRoute] = useState(false)
  const [form, setForm] = useState({
    title: '',
    affectedRoad: '',
    reason: '',
    alternativeRoute: '',
    expectedEndAt: '',
    isEmergencyDiversion: false,
  })

  const loadClosures = async () => {
    setLoading(true)
    try {
      const list = await v4OperationsService.getRoadClosures()
      setClosures(list)
    } catch {
      setClosures([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadClosures()
  }, [])

  const handleCreate = async (e) => {
    e.preventDefault()
    setError('')
    const res = await v4OperationsService.createRoadClosure(form, currentUser)
    if (!res.success) setError(res.error)
    else {
      setForm({
        title: '',
        affectedRoad: '',
        reason: '',
        alternativeRoute: '',
        expectedEndAt: '',
        isEmergencyDiversion: false,
      })
      await loadClosures()
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-[#101B2D] flex items-center gap-2">
            <Construction className="w-4 h-4 text-amber-600" />
            {readOnly ? 'Public Road Closure & Diversion Notices' : 'Road Closure & Diversion Manager'}
          </h2>
          <p className="text-xs text-slate-500">
            Official temporary closures, emergency diversions, and alternative route advisories.
          </p>
        </div>
        <Badge variant="amber">
          {closures.filter((c) => resolveRoadClosureEffectiveStatus(c) === 'ACTIVE').length} Active
        </Badge>
      </div>

      {!readOnly && (
        <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-xs">
          <input
            type="text"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            placeholder="Closure Title (e.g. Flyover Repair)"
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5"
            required
          />
          <input
            type="text"
            value={form.affectedRoad}
            onChange={(e) => setForm({ ...form, affectedRoad: e.target.value })}
            placeholder="Affected Road / Junction"
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5"
            required
          />
          <input
            type="text"
            value={form.reason}
            onChange={(e) => setForm({ ...form, reason: e.target.value })}
            placeholder="Closure Reason"
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5"
            required
          />
          <input
            type="text"
            value={form.alternativeRoute}
            onChange={(e) => setForm({ ...form, alternativeRoute: e.target.value })}
            placeholder="Alternative Route"
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5"
            required
          />
          <input
            type="datetime-local"
            value={form.expectedEndAt}
            onChange={(e) => setForm({ ...form, expectedEndAt: e.target.value })}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5"
          />
          <div className="flex items-center justify-between gap-2">
            <label className="flex items-center gap-1.5 text-slate-700">
              <input
                type="checkbox"
                checked={form.isEmergencyDiversion}
                onChange={(e) => setForm({ ...form, isEmergencyDiversion: e.target.checked })}
              />
              Emergency Diversion
            </label>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={estimatingRoute || !form.affectedRoad.trim() || !form.alternativeRoute.trim()}
                onClick={async () => {
                  setEstimatingRoute(true)
                  setRouteNotice('')
                  setRouteEstimate(null)
                  const res = await googleServices.computeRoutes({
                    origin: form.affectedRoad.trim(),
                    destination: form.alternativeRoute.trim(),
                  })
                  setEstimatingRoute(false)
                  if (!res.success) {
                    setRouteNotice(res.error || 'Google Routes unavailable; manual diversion active.')
                    return
                  }
                  const primary = res.data?.routes?.[0]
                  if (primary) {
                    setRouteEstimate({
                      distanceKm: ((Number(primary.distanceMeters) || 0) / 1000).toFixed(1),
                      duration: primary.duration || 'N/A',
                    })
                  }
                }}
                className="rounded-lg border border-slate-300 bg-white text-slate-700 px-2.5 py-1.5 font-medium hover:bg-slate-100 disabled:opacity-50 flex items-center gap-1"
              >
                <Route className="w-3.5 h-3.5" />
                {estimatingRoute ? 'Estimating...' : 'Estimate Route'}
              </button>
              <button type="submit" className="rounded-lg bg-[#101B2D] text-white px-3 py-1.5 font-medium hover:bg-[#182A46] flex items-center gap-1">
                <Plus className="w-3.5 h-3.5" />
                Publish
              </button>
            </div>
          </div>
          {routeNotice && <p className="sm:col-span-3 text-amber-800">{routeNotice}</p>}
          {routeEstimate && (
            <p className="sm:col-span-3 text-emerald-800 font-medium">
              Estimated Diversion: {routeEstimate.distanceKm} km (Duration: {routeEstimate.duration})
            </p>
          )}
          {error && <p className="sm:col-span-3 text-red-600">{error}</p>}
        </form>
      )}

      {loading ? (
        <p className="text-xs text-slate-500">Loading road closure notices...</p>
      ) : closures.length === 0 ? (
        <p className="text-xs text-slate-500 py-3">No active road closures or diversions published.</p>
      ) : (
        <div className="divide-y divide-slate-100">
          {closures.map((c) => {
            const effective = resolveRoadClosureEffectiveStatus(c)
            return (
              <div key={c.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[#101B2D]">{c.title}</span>
                    <Badge variant={effective === 'ACTIVE' ? 'red' : effective === 'CLEARED' ? 'emerald' : 'amber'}>
                      {effective}
                    </Badge>
                    {c.isEmergencyDiversion && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-red-50 text-red-700 flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" />
                        Emergency Diversion
                      </span>
                    )}
                  </div>
                  <p className="text-slate-600 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    <strong>Affected:</strong> {c.affectedRoad} · <strong>Alt Route:</strong> {c.alternativeRoute}
                  </p>
                  <p className="text-[11px] text-slate-500">Reason: {c.reason}</p>
                </div>
                {!readOnly && effective === 'ACTIVE' && (
                  <button
                    type="button"
                    onClick={() =>
                      v4OperationsService
                        .updateRoadClosureStatus(c.id, ROAD_CLOSURE_STATUS.CLEARED, currentUser)
                        .then(loadClosures)
                    }
                    className="px-2.5 py-1 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 font-medium hover:bg-emerald-100 flex items-center gap-1"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Mark Cleared
                  </button>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
