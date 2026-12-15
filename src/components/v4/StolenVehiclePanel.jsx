import { useEffect, useMemo, useState } from 'react'
import { CheckCircle2, Plus, Search, ShieldAlert, XCircle } from 'lucide-react'
import { v4OperationsService } from '../../services/v4OperationsService'
import { STOLEN_ALERT_STATUS } from '../../services/v4OperationsEngine'
import { Badge } from '../ui/Badge'

export function StolenVehiclePanel({ currentUser = null }) {
  const [vehicles, setVehicles] = useState([])
  const [alerts, setAlerts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [searchPlate, setSearchPlate] = useState('')
  const [scanPlate, setScanPlate] = useState('')
  const [scanLocation, setScanLocation] = useState('Main Arterial Checkpoint')
  const [scanResult, setScanResult] = useState('')
  const [form, setForm] = useState({ registrationNumber: '', vehicleType: 'Car', firReference: '', notes: '' })
  const [saving, setSaving] = useState(false)

  const loadData = async () => {
    setLoading(true)
    setError('')
    try {
      const res = await v4OperationsService.getStolenVehiclesAndAlerts()
      setVehicles(res.vehicles)
      setAlerts(res.alerts)
    } catch (err) {
      setError(err?.message || 'Unable to load stolen vehicle registry.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const filteredVehicles = useMemo(() => {
    const q = searchPlate.trim().toUpperCase().replace(/[\s-]+/g, '')
    if (!q) return vehicles
    return vehicles.filter((v) =>
      String(v.normalizedRegistrationNumber || v.registrationNumber || '').includes(q)
    )
  }, [vehicles, searchPlate])

  const handleRegister = async (e) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    const res = await v4OperationsService.registerStolenVehicle(form, currentUser)
    setSaving(false)
    if (!res.success) setError(res.error)
    else {
      setForm({ registrationNumber: '', vehicleType: 'Car', firReference: '', notes: '' })
      await loadData()
    }
  }

  const handleCheckPlate = async (e) => {
    e.preventDefault()
    setScanResult('')
    const res = await v4OperationsService.checkPlateAndRecordAlert(
      { detectedPlate: scanPlate, detectionSource: 'ANPR_CHECK', location: scanLocation },
      currentUser
    )
    if (res.matched) {
      setScanResult(`ALERT CREATED (${res.alertId}): Verified stolen vehicle match for ${res.vehicle.registrationNumber}!`)
      await loadData()
    } else {
      setScanResult('No active stolen vehicle match found for this registration number.')
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#101B2D] flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-red-600" />
              Stolen Vehicle Alert System
            </h2>
            <p className="text-xs text-slate-500">
              Authorized officer/admin registry & ANPR plate matching. Private citizen PII is never exposed.
            </p>
          </div>
          <Badge variant="red">{alerts.filter((a) => a.status === 'ACTIVE').length} Active Alert(s)</Badge>
        </div>

        {error && <p className="text-xs text-red-600 font-medium">{error}</p>}

        {/* Plate Detection Check */}
        <form onSubmit={handleCheckPlate} className="grid grid-cols-1 sm:grid-cols-3 gap-2 bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs">
          <input
            type="text"
            value={scanPlate}
            onChange={(e) => setScanPlate(e.target.value.toUpperCase())}
            placeholder="Check plate (e.g. WB06AB1234)"
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono"
            required
          />
          <input
            type="text"
            value={scanLocation}
            onChange={(e) => setScanLocation(e.target.value)}
            placeholder="Detection location"
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5"
            required
          />
          <button type="submit" className="rounded-lg bg-[#101B2D] text-white font-medium px-3 py-1.5 hover:bg-[#182A46]">
            Run Stolen Plate Match
          </button>
          {scanResult && <p className="sm:col-span-3 text-xs font-medium text-slate-800">{scanResult}</p>}
        </form>

        {/* Register Stolen Vehicle */}
        <form onSubmit={handleRegister} className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
          <input
            type="text"
            value={form.registrationNumber}
            onChange={(e) => setForm({ ...form, registrationNumber: e.target.value.toUpperCase() })}
            placeholder="Reg Number (WB06AB1234)"
            className="rounded-lg border border-slate-300 px-3 py-1.5 font-mono"
            required
          />
          <input
            type="text"
            value={form.firReference}
            onChange={(e) => setForm({ ...form, firReference: e.target.value })}
            placeholder="FIR / Case Ref"
            className="rounded-lg border border-slate-300 px-3 py-1.5"
          />
          <input
            type="text"
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            placeholder="Vehicle description / notes"
            className="rounded-lg border border-slate-300 px-3 py-1.5"
          />
          <button type="submit" disabled={saving} className="rounded-lg bg-red-600 text-white font-medium px-3 py-1.5 hover:bg-red-700 flex items-center justify-center gap-1">
            <Plus className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : 'Register Stolen'}
          </button>
        </form>
      </div>

      {/* Active & Historical Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
          <h3 className="text-sm font-semibold text-[#101B2D]">Detection Alert History ({alerts.length})</h3>
          {loading ? (
            <p className="text-xs text-slate-500">Loading alerts...</p>
          ) : alerts.length === 0 ? (
            <p className="text-xs text-slate-500">No stolen vehicle detections recorded.</p>
          ) : (
            <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto text-xs">
              {alerts.map((a) => (
                <div key={a.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-bold text-[#101B2D]">{a.normalizedRegistrationNumber}</span>
                    <p className="text-slate-500">{a.location} · {a.detectionSource}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Badge variant={a.status === 'ACTIVE' ? 'red' : a.status === 'RESOLVED' ? 'emerald' : 'neutral'}>{a.status}</Badge>
                    {a.status === 'ACTIVE' && (
                      <>
                        <button
                          type="button"
                          onClick={() => v4OperationsService.updateStolenAlertStatus(a.id, STOLEN_ALERT_STATUS.RESOLVED, currentUser).then(loadData)}
                          className="p-1 rounded border border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                          title="Mark Resolved"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => v4OperationsService.updateStolenAlertStatus(a.id, STOLEN_ALERT_STATUS.FALSE_POSITIVE, currentUser).then(loadData)}
                          className="p-1 rounded border border-slate-200 text-slate-600 hover:bg-slate-50"
                          title="Mark False Positive"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#101B2D]">Registered Stolen Vehicles ({filteredVehicles.length})</h3>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-2" />
              <input
                type="text"
                value={searchPlate}
                onChange={(e) => setSearchPlate(e.target.value)}
                placeholder="Search plate..."
                className="pl-7 pr-2 py-1 text-xs border border-slate-200 rounded-lg"
              />
            </div>
          </div>
          <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto text-xs">
            {filteredVehicles.map((v) => (
              <div key={v.id} className="py-2 flex items-center justify-between gap-2">
                <div>
                  <span className="font-mono font-bold text-[#101B2D]">{v.registrationNumber}</span>
                  <p className="text-slate-500">{v.firReference || 'No FIR ref'} · {v.notes || '—'}</p>
                </div>
                <Badge variant="amber">{v.status}</Badge>
              </div>
            ))}
            {filteredVehicles.length === 0 && (
              <p className="text-xs text-slate-500 py-4 text-center">No stolen vehicles in registry.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
