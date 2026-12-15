import { useEffect, useState } from 'react'
import { Plus, Wrench } from 'lucide-react'
import { citizenMobilityService } from '../../services/citizenMobilityService'
import { computeResourceExpenseSummary } from '../../services/citizenMobilityEngine'
import { Badge } from '../ui/Badge'

export function CityResourcePlannerPanel() {
  const [resources, setResources] = useState([])
  const [form, setForm] = useState({
    name: '',
    assetType: 'Traffic Camera',
    location: '',
    status: 'Operational',
    allocatedBudgetInr: 25000,
    maintenanceExpenseInr: 4000,
  })

  const loadResources = async () => {
    const list = await citizenMobilityService.getCityResources()
    setResources(list)
  }

  useEffect(() => {
    loadResources()
  }, [])

  const summary = computeResourceExpenseSummary(resources)

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
      <div>
        <h2 className="text-base font-semibold text-[#101B2D] flex items-center gap-2">
          <Wrench className="w-4 h-4 text-[#101B2D]" />
          City Traffic Budget &amp; Resource Planner (Admin)
        </h2>
        <p className="text-xs text-slate-500">
          Camera &amp; signal equipment inventory, maintenance expenses, and repair tracking.
        </p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
          <span className="text-slate-400 block">Total Assets</span>
          <strong className="text-lg text-[#101B2D]">{summary.totalAssets}</strong>
        </div>
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200">
          <span className="text-emerald-700 block">Operational</span>
          <strong className="text-lg text-emerald-800">{summary.operationalCount}</strong>
        </div>
        <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
          <span className="text-slate-400 block">Allocated Budget</span>
          <strong className="text-lg text-[#101B2D]">₹{summary.totalBudgetAllocated.toLocaleString('en-IN')}</strong>
        </div>
        <div className="p-3 rounded-lg bg-amber-50 border border-amber-200">
          <span className="text-amber-800 block">Maintenance Spent</span>
          <strong className="text-lg text-amber-900">₹{summary.totalMaintenanceSpent.toLocaleString('en-IN')}</strong>
        </div>
      </div>

      <form
        onSubmit={async (e) => {
          e.preventDefault()
          await citizenMobilityService.saveCityResource(form)
          setForm({ name: '', assetType: 'Traffic Camera', location: '', status: 'Operational', allocatedBudgetInr: 25000, maintenanceExpenseInr: 4000 })
          loadResources()
        }}
        className="grid grid-cols-1 sm:grid-cols-6 gap-2 text-xs"
      >
        <input type="text" required placeholder="Asset Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-1.5" />
        <select value={form.assetType} onChange={(e) => setForm({ ...form, assetType: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-1.5">
          <option>Traffic Camera</option>
          <option>Signal Controller</option>
          <option>ANPR Unit</option>
        </select>
        <input type="text" required placeholder="Location" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-1.5" />
        <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-1.5">
          <option>Operational</option>
          <option>Repair Needed</option>
          <option>Under Maintenance</option>
        </select>
        <input type="number" min="0" placeholder="Expense ₹" value={form.maintenanceExpenseInr} onChange={(e) => setForm({ ...form, maintenanceExpenseInr: Number(e.target.value) })} className="rounded-lg border border-slate-300 px-2.5 py-1.5" />
        <button type="submit" className="rounded-lg bg-[#101B2D] text-white font-medium px-3 py-1.5 flex items-center justify-center gap-1">
          <Plus className="w-3.5 h-3.5" />
          Add Asset
        </button>
      </form>

      <div className="divide-y divide-slate-100 text-xs max-h-64 overflow-y-auto">
        {resources.map((r) => (
          <div key={r.id} className="py-2 flex items-center justify-between gap-2">
            <div>
              <strong>{r.name}</strong> ({r.assetType}) — {r.location}
              <p className="text-slate-500">Spent: ₹{Number(r.maintenanceExpenseInr || 0).toLocaleString('en-IN')}</p>
            </div>
            <Badge variant={r.status === 'Operational' ? 'emerald' : 'amber'}>{r.status}</Badge>
          </div>
        ))}
      </div>
    </div>
  )
}
