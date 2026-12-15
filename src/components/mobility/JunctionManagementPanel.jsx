import { useState } from 'react'
import { MapPin, Pencil, Plus, TrafficCone } from 'lucide-react'
import {
  DEFAULT_CITY_CENTER,
  JUNCTION_OPERATIONAL_STATUSES,
  JUNCTION_SIGNAL_STATES,
} from '../../constants/mobilityConstants'
import { dashboardDataService } from '../../services/dashboardDataService'
import { DataTable } from '../dashboard/DataTable'
import { StatusBadge } from '../dashboard/StatusBadge'
import { Alert } from '../ui/Alert'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { InputField } from '../ui/InputField'
import { Modal } from '../ui/Modal'
import { PageHeader } from '../ui/PageHeader'

const INITIAL_FORM = {
  junctionId: '',
  name: '',
  corridor: '',
  latitude: String(DEFAULT_CITY_CENTER.lat),
  longitude: String(DEFAULT_CITY_CENTER.lng),
  currentSignalState: 'Adaptive',
  operationalStatus: 'Active',
  trafficDensity: 'Moderate',
  signalModes: ['Fixed', 'Adaptive', 'Emergency Priority'],
}

/**
 * Admin Junction Management Module:
 * Create/edit traffic intersections persisted in Cloud Firestore (`users/office/junctions`)
 * and cross-linked with Incidents and the Live Traffic Map.
 */
export function JunctionManagementPanel({
  junctions = [],
  incidents = [],
  loading,
  error,
  onRetry,
  currentUser,
  onChanged,
  onOpenMap,
  onNotify,
}) {
  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(INITIAL_FORM)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  const openCreate = () => {
    setEditingId(null)
    setForm(INITIAL_FORM)
    setFormError('')
    setModalOpen(true)
  }

  const openEdit = (j) => {
    setEditingId(j.junctionId)
    setForm({
      junctionId: j.junctionId,
      name: j.name,
      corridor: j.corridor,
      latitude: String(j.latitude),
      longitude: String(j.longitude),
      currentSignalState: j.currentSignalState,
      operationalStatus: j.operationalStatus,
      trafficDensity: j.trafficDensity || 'Moderate',
      signalModes: j.signalModes || ['Fixed', 'Adaptive'],
    })
    setFormError('')
    setModalOpen(true)
  }

  const toggleSignalMode = (mode) => {
    setForm((prev) => {
      const exists = prev.signalModes.includes(mode)
      const next = exists
        ? prev.signalModes.filter((m) => m !== mode)
        : [...prev.signalModes, mode]
      return { ...prev, signalModes: next.length > 0 ? next : [mode] }
    })
  }

  const handleSave = async (e) => {
    e.preventDefault()
    setFormError('')
    setSaving(true)
    const result = editingId
      ? await dashboardDataService.updateJunction(editingId, form, currentUser)
      : await dashboardDataService.createJunction(form, currentUser)
    setSaving(false)

    if (!result.success) {
      setFormError(result.error || 'Could not save junction.')
      return
    }
    onNotify?.({
      variant: 'success',
      title: editingId ? 'Junction Updated' : 'Junction Created',
      message: result.message,
    })
    setModalOpen(false)
    onChanged?.()
  }

  const activeCount = junctions.filter((j) => j.operationalStatus === 'Active').length
  const maintCount = junctions.filter((j) => j.operationalStatus !== 'Active').length

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Corridor Infrastructure"
        title="Junction & Signal Node Management"
        description="Configure urban intersections, GPS coordinates, supported signal controllers, and operational status linked to the GIS map."
        badges={
          <>
            <Badge variant="green">LIVE DATA: Firestore</Badge>
            <Badge variant="amber">SIMULATED: Signal Density</Badge>
          </>
        }
        actions={
          <div className="flex flex-wrap gap-2">
            {onOpenMap && (
              <Button variant="secondary" size="sm" onClick={onOpenMap}>
                <MapPin className="h-4 w-4" aria-hidden="true" />
                View on Live Map
              </Button>
            )}
            <Button variant="primary" size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4 text-[#FFB547]" aria-hidden="true" />
              Create Junction
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[#DDE5F0] bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#74839A]">
            Total Registered Junctions
          </p>
          <p className="mt-1 text-2xl font-bold text-[#101B32]">{junctions.length}</p>
        </div>
        <div className="rounded-xl border border-[#DDE5F0] bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#74839A]">
            Active Operational Nodes
          </p>
          <p className="mt-1 text-2xl font-bold text-emerald-700">{activeCount}</p>
        </div>
        <div className="rounded-xl border border-[#DDE5F0] bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#74839A]">
            Maintenance / Offline
          </p>
          <p className="mt-1 text-2xl font-bold text-amber-700">{maintCount}</p>
        </div>
      </div>

      <DataTable
        loading={loading}
        error={error}
        onRetry={onRetry}
        rows={junctions}
        rowKey="junctionId"
        emptyTitle="No traffic junctions registered"
        emptyDescription="Click Create Junction to configure intersection coordinates and supported signal modes."
        columns={[
          {
            key: 'junctionId',
            label: 'Junction ID',
            render: (j) => (
              <span className="font-mono text-xs font-semibold text-[#101B32]">
                {j.junctionId}
              </span>
            ),
          },
          {
            key: 'name',
            label: 'Intersection Name',
            render: (j) => (
              <div>
                <p className="font-semibold text-[#17243A]">{j.name}</p>
                <p className="text-xs text-[#74839A]">{j.corridor}</p>
              </div>
            ),
          },
          {
            key: 'coords',
            label: 'Coordinates',
            render: (j) => (
              <span className="font-mono text-xs text-slate-600">
                {Number(j.latitude).toFixed(4)}, {Number(j.longitude).toFixed(4)}
              </span>
            ),
          },
          {
            key: 'currentSignalState',
            label: 'Signal State (Sim)',
            render: (j) => <StatusBadge status={j.currentSignalState} />,
          },
          {
            key: 'operationalStatus',
            label: 'Operational Status',
            render: (j) => <StatusBadge status={j.operationalStatus} />,
          },
          {
            key: 'incidents',
            label: 'Connected Incidents',
            render: (j) => {
              const count = incidents.filter(
                (i) =>
                  i.location.toLowerCase().includes(j.name.toLowerCase()) ||
                  (j.corridor &&
                    i.location.toLowerCase().includes(j.corridor.toLowerCase()))
              ).length
              return (
                <span className="text-xs font-semibold text-[#17243A]">
                  {count} linked
                </span>
              )
            },
          },
          {
            key: 'updatedAt',
            label: 'Last Updated',
            render: (j) => (
              <span className="font-mono text-xs text-slate-500">
                {j.updatedAt || '—'}
              </span>
            ),
          },
          {
            key: 'actions',
            label: 'Actions',
            render: (j) => (
              <Button variant="secondary" size="sm" onClick={() => openEdit(j)}>
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                Edit
              </Button>
            ),
          },
        ]}
      />

      <Modal
        open={modalOpen}
        onClose={() => !saving && setModalOpen(false)}
        title={editingId ? `Edit Junction ${editingId}` : 'Register New Junction'}
        size="md"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <Alert variant="error" title="Could Not Save Junction">
              {formError}
            </Alert>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <InputField
              id="jnc-id"
              label="Junction Identifier (optional auto)"
              placeholder="e.g. JNC-PARK-01"
              value={form.junctionId}
              disabled={Boolean(editingId)}
              onChange={(e) => setForm((p) => ({ ...p, junctionId: e.target.value }))}
            />
            <InputField
              id="jnc-name"
              label="Intersection Name *"
              placeholder="e.g. Park Street Crossing"
              required
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
            />
          </div>

          <InputField
            id="jnc-corridor"
            label="Road / Corridor Description"
            placeholder="e.g. Park Street × Jawaharlal Nehru Rd"
            value={form.corridor}
            onChange={(e) => setForm((p) => ({ ...p, corridor: e.target.value }))}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <InputField
              id="jnc-lat"
              label="Latitude *"
              type="number"
              step="any"
              required
              value={form.latitude}
              onChange={(e) => setForm((p) => ({ ...p, latitude: e.target.value }))}
            />
            <InputField
              id="jnc-lng"
              label="Longitude *"
              type="number"
              step="any"
              required
              value={form.longitude}
              onChange={(e) => setForm((p) => ({ ...p, longitude: e.target.value }))}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label
                htmlFor="jnc-signal-state"
                className="block text-sm font-medium text-slate-800"
              >
                Signal State (Sim)
              </label>
              <select
                id="jnc-signal-state"
                value={form.currentSignalState}
                onChange={(e) =>
                  setForm((p) => ({ ...p, currentSignalState: e.target.value }))
                }
                className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
              >
                {JUNCTION_SIGNAL_STATES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="jnc-op-status"
                className="block text-sm font-medium text-slate-800"
              >
                Operational Status
              </label>
              <select
                id="jnc-op-status"
                value={form.operationalStatus}
                onChange={(e) =>
                  setForm((p) => ({ ...p, operationalStatus: e.target.value }))
                }
                className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
              >
                {JUNCTION_OPERATIONAL_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="jnc-density"
                className="block text-sm font-medium text-slate-800"
              >
                Traffic Density (Sim)
              </label>
              <select
                id="jnc-density"
                value={form.trafficDensity}
                onChange={(e) =>
                  setForm((p) => ({ ...p, trafficDensity: e.target.value }))
                }
                className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
              >
                {['Low', 'Moderate', 'Heavy', 'Severe'].map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
              Supported Signal Modes
            </span>
            <div className="flex flex-wrap gap-2">
              {['Fixed', 'Adaptive', 'Emergency Priority', 'Manual Demo'].map((m) => {
                const active = form.signalModes.includes(m)
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => toggleSignalMode(m)}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium cursor-pointer ${
                      active
                        ? 'border-[#101B32] bg-[#101B32] text-white'
                        : 'border-slate-300 bg-white text-slate-600'
                    }`}
                  >
                    <TrafficCone className="inline h-3 w-3 mr-1" aria-hidden="true" />
                    {m}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setModalOpen(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={saving}>
              {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Create Junction'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
