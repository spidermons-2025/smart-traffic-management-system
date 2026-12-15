import { useMemo, useState } from 'react'
import { BookOpen, Info, Scale, Search } from 'lucide-react'
import { lookupVerifiedFineRule } from '../../services/v5CityEngine'
import { Badge } from '../ui/Badge'

export function PublicFineCalculatorPanel() {
  const [vehicleCategory, setVehicleCategory] = useState('All')
  const [queryText, setQueryText] = useState('')

  const result = useMemo(
    () => lookupVerifiedFineRule({ vehicleCategory, queryText }),
    [vehicleCategory, queryText]
  )

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-[#101B2D] flex items-center gap-2">
            <Scale className="w-5 h-5 text-[#F5A623]" />
            Traffic Fine Information Calculator
          </h2>
          <p className="text-xs text-slate-500">
            Verified Indian Motor Vehicles (Amendment) Act, 2019 &amp; West Bengal traffic rule guidance.
          </p>
        </div>
        <Badge variant="amber">Informational Guidance Only</Badge>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <select
          id="fine-calc-category"
          name="vehicleCategory"
          value={vehicleCategory}
          onChange={(e) => setVehicleCategory(e.target.value)}
          aria-label="Vehicle Category"
          className="rounded-lg border border-slate-300 px-3 py-2 bg-white"
        >
          <option value="All">All Vehicle Categories</option>
          <option value="Two-Wheeler">Two-Wheeler</option>
          <option value="Car / Four-Wheeler">Car / Four-Wheeler</option>
        </select>
        <div className="relative sm:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            id="fine-calc-search"
            name="violationQuery"
            type="text"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Search violation (e.g. Helmet, Seat Belt, Red-Light, PUC, Section 184)..."
            className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2"
          />
        </div>
      </div>

      {!result.found ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          <strong>{result.message}</strong> — No verified rule matched your query.
        </div>
      ) : (
        <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
          {result.matches.map((rule) => (
            <div key={rule.id} className="p-3.5 text-xs flex flex-wrap items-start justify-between gap-3 bg-white">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-sm text-[#101B2D]">{rule.violation}</span>
                  <Badge variant="navy">{rule.vehicleCategory}</Badge>
                </div>
                <p className="text-slate-600 flex items-center gap-1">
                  <BookOpen className="w-3.5 h-3.5 text-slate-400" />
                  {rule.ruleReference}
                </p>
                {rule.additionalPenalty && (
                  <p className="text-slate-500">Penalty Note: {rule.additionalPenalty}</p>
                )}
                <p className="text-[11px] text-slate-400">
                  Source: {rule.source} · Last verified: {rule.lastVerified}
                </p>
              </div>
              <div className="text-right">
                <span className="text-base font-bold text-[#101B2D]">
                  ₹{Number(rule.fineAmountInr).toLocaleString('en-IN')}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
        <Info className="w-3.5 h-3.5 shrink-0" />
        This calculator provides informational guidance only and does not replace an official e-Challan or court notice.
      </p>
    </div>
  )
}
