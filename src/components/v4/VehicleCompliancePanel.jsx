import { useState } from 'react'
import { CheckCircle2, FileCheck, Search, ShieldAlert } from 'lucide-react'
import { v4OperationsService } from '../../services/v4OperationsService'
import { evaluateVehicleCompliance } from '../../services/v4OperationsEngine'
import { Badge } from '../ui/Badge'

export function VehicleCompliancePanel() {
  const [plate, setPlate] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')

  const handleCheck = async (e) => {
    e.preventDefault()
    if (!plate.trim()) {
      setError('Enter a registration number to check compliance.')
      return
    }
    setLoading(true)
    setError('')
    try {
      const veh = await v4OperationsService.lookupVehicleCompliance(plate)
      setResult(evaluateVehicleCompliance(veh))
    } catch (err) {
      setError(err?.message || 'Unable to verify vehicle compliance.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
      <div>
        <h2 className="text-base font-semibold text-[#101B2D] flex items-center gap-2">
          <FileCheck className="w-4 h-4 text-emerald-600" />
          Vehicle Compliance Checker
        </h2>
        <p className="text-xs text-slate-500">
          Checks Fitness, Insurance, and PUC validity from verified SmartTraffic records. Missing records are explicitly marked Not Verified.
        </p>
      </div>

      <form onSubmit={handleCheck} className="flex flex-wrap gap-2 text-xs">
        <input
          type="text"
          value={plate}
          onChange={(e) => setPlate(e.target.value.toUpperCase())}
          placeholder="Enter registration (e.g. WB06AB1234)"
          className="flex-1 min-w-[200px] rounded-lg border border-slate-300 px-3 py-2 font-mono"
        />
        <button
          type="submit"
          disabled={loading}
          className="rounded-lg bg-[#101B2D] text-white px-4 py-2 font-medium hover:bg-[#182A46] flex items-center gap-1.5"
        >
          <Search className="w-3.5 h-3.5" />
          {loading ? 'Checking...' : 'Check Compliance'}
        </button>
      </form>

      {error && <p className="text-xs text-red-600">{error}</p>}

      {result && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-mono font-bold text-sm text-[#101B2D]">
              {result.registrationNumber || plate}
            </span>
            <Badge
              variant={
                result.overallStatus === 'Compliant'
                  ? 'emerald'
                  : result.overallStatus === 'Attention Required'
                    ? 'red'
                    : 'amber'
              }
            >
              {result.overallStatus}
            </Badge>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              { label: 'Fitness Validity', item: result.fitness },
              { label: 'Insurance Validity', item: result.insurance },
              { label: 'PUC Validity', item: result.puc },
            ].map(({ label, item }) => (
              <div key={label} className="rounded-lg border border-slate-200 bg-white p-3">
                <span className="text-slate-400 block">{label}</span>
                <span className="font-semibold text-slate-900 mt-0.5 flex items-center gap-1">
                  {item.status === 'Valid' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
                  )}
                  {item.status}
                </span>
                {item.validUntil && (
                  <span className="text-[11px] text-slate-500 block mt-0.5">
                    Until {new Date(item.validUntil).toLocaleDateString()}
                  </span>
                )}
              </div>
            ))}
          </div>
          <p className="text-[11px] text-slate-500">{result.disclosure}</p>
        </div>
      )}
    </div>
  )
}
