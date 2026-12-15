import { useMemo, useState } from 'react'
import {
  Crosshair,
  Eye,
  FilePlus2,
  Search,
  ShieldCheck,
  Upload,
} from 'lucide-react'
import {
  INCIDENT_CATEGORIES,
  INCIDENT_SEVERITIES,
  INCIDENT_STATUSES,
} from '../../constants/mobilityConstants'
import { dashboardDataService } from '../../services/dashboardDataService'
import { computeFileSha256 } from '../../utils/cryptoHash'
import { DataTable } from '../dashboard/DataTable'
import { StatusBadge } from '../dashboard/StatusBadge'
import { Alert } from '../ui/Alert'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Drawer } from '../ui/Drawer'
import { InputField } from '../ui/InputField'
import { Modal } from '../ui/Modal'
import { PageHeader } from '../ui/PageHeader'

const INITIAL_REPORT = {
  category: INCIDENT_CATEGORIES[0],
  severity: 'Medium',
  location: '',
  latitude: '',
  longitude: '',
  description: '',
  evidenceHash: '',
  evidenceFileName: '',
}

/**
 * Role-aware Smart Incident Management module supporting Citizen reporting,
 * Officer field triage & GPS capture, Admin assignment/resolution, and anonymized
 * public advisory publishing.
 */
export function IncidentManagementPanel({
  incidents = [],
  officers = [],
  loading,
  error,
  onRetry,
  currentUser,
  onChanged,
  onNotify,
}) {
  const roleKey = currentUser?.roleKey || 'citizen'
  const isAdmin = roleKey === 'admin'
  const isOfficer = roleKey === 'office'

  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [severityFilter, setSeverityFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')

  const [reportOpen, setReportOpen] = useState(false)
  const [reportForm, setReportForm] = useState(INITIAL_REPORT)
  const [reportError, setReportError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [gpsStatus, setGpsStatus] = useState('')

  const [selectedIncident, setSelectedIncident] = useState(null)
  const [assignOfficerId, setAssignOfficerId] = useState('')
  const [nextStatus, setNextStatus] = useState('Under Review')
  const [resolutionNotes, setResolutionNotes] = useState('')
  const [publishAdvisory, setPublishAdvisory] = useState(false)
  const [updating, setUpdating] = useState(false)
  const [updateError, setUpdateError] = useState('')

  const filteredIncidents = useMemo(() => {
    const q = search.trim().toLowerCase()
    return incidents.filter((inc) => {
      const mCat = categoryFilter === 'all' || inc.category === categoryFilter
      const mSev = severityFilter === 'all' || inc.severity === severityFilter
      const mSt = statusFilter === 'all' || inc.status === statusFilter
      const mQ =
        !q ||
        inc.incidentId.toLowerCase().includes(q) ||
        inc.location.toLowerCase().includes(q) ||
        inc.description.toLowerCase().includes(q) ||
        inc.reporterName.toLowerCase().includes(q)
      return mCat && mSev && mSt && mQ
    })
  }, [incidents, search, categoryFilter, severityFilter, statusFilter])

  const openInspector = (inc) => {
    setSelectedIncident(inc)
    setAssignOfficerId(inc.assignedOfficerId || '')
    setNextStatus(inc.status)
    setResolutionNotes(inc.resolutionNotes || '')
    setPublishAdvisory(Boolean(inc.isPublicAdvisory))
    setUpdateError('')
  }

  const handleCaptureGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus('Geolocation is unavailable in this browser.')
      return
    }
    setGpsStatus('Requesting GPS permission...')
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setReportForm((p) => ({
          ...p,
          latitude: String(Number(pos.coords.latitude).toFixed(6)),
          longitude: String(Number(pos.coords.longitude).toFixed(6)),
        }))
        setGpsStatus('Device GPS coordinates captured cleanly.')
      },
      (err) => {
        setGpsStatus(`GPS unavailable (${err.message || 'permission declined'}). Enter coordinates manually if known.`)
      },
      { enableHighAccuracy: true, timeout: 6000 }
    )
  }

  const handleEvidenceSelect = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const sha = await computeFileSha256(file)
      setReportForm((p) => ({
        ...p,
        evidenceHash: sha,
        evidenceFileName: file.name,
      }))
    } catch {
      setReportForm((p) => ({
        ...p,
        evidenceHash: '',
        evidenceFileName: file.name,
      }))
    }
  }

  const handleReportSubmit = async (e) => {
    e.preventDefault()
    setReportError('')
    setSubmitting(true)
    const result = await dashboardDataService.reportIncident(reportForm, currentUser)
    setSubmitting(false)
    if (!result.success) {
      setReportError(result.error || 'Could not submit incident report.')
      return
    }
    onNotify?.({
      variant: 'success',
      title: 'Incident Logged',
      message: result.message,
    })
    setReportForm(INITIAL_REPORT)
    setGpsStatus('')
    setReportOpen(false)
    onChanged?.()
  }

  const handleAssignOfficer = async () => {
    if (!selectedIncident || !assignOfficerId) return
    const officer = officers.find((o) => o.id === assignOfficerId)
    if (!officer) return
    setUpdating(true)
    setUpdateError('')
    const res = await dashboardDataService.assignIncident(
      selectedIncident.incidentId,
      officer,
      currentUser
    )
    setUpdating(false)
    if (!res.success) {
      setUpdateError(res.error)
      return
    }
    onNotify?.({ variant: 'success', title: 'Incident Assigned', message: res.message })
    setSelectedIncident(null)
    onChanged?.()
  }

  const handleSaveStatusUpdate = async () => {
    if (!selectedIncident) return
    setUpdating(true)
    setUpdateError('')
    const res = await dashboardDataService.updateIncidentStatus(
      selectedIncident.incidentId,
      {
        status: nextStatus,
        resolutionNotes,
        isPublicAdvisory: isAdmin ? publishAdvisory : undefined,
      },
      currentUser
    )
    setUpdating(false)
    if (!res.success) {
      setUpdateError(res.error)
      return
    }
    onNotify?.({ variant: 'success', title: 'Incident Updated', message: res.message })
    setSelectedIncident(null)
    onChanged?.()
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={isAdmin ? 'Admin Incident Triage' : isOfficer ? 'Field Incident Log' : 'Civic Safety Reporting'}
        title="Smart Incident Management"
        description={
          isAdmin
            ? 'Triage citizen and officer reports, dispatch field units, resolve road hazards, and publish anonymized public advisories.'
            : isOfficer
              ? 'Log field road hazards with GPS tagging and update incidents assigned to your unit.'
              : 'Report road accidents, signal outages, congestion, or safety hazards directly to Traffic Operations and track resolution.'
        }
        badges={<Badge variant="green">LIVE FIRESTORE</Badge>}
        actions={
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setReportForm(INITIAL_REPORT)
              setReportError('')
              setReportOpen(true)
            }}
          >
            <FilePlus2 className="h-4 w-4 text-[#FFB547]" aria-hidden="true" />
            Report Incident
          </Button>
        }
      />

      {/* Filter Bar */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#DDE5F0] bg-white p-4 sm:grid-cols-12">
        <div className="sm:col-span-5">
          <InputField
            id="incident-search-input"
            placeholder="Search Incident ID, location, or description..."
            leftIcon={Search}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="sm:col-span-3">
          <select
            id="incident-category-filter"
            aria-label="Filter incidents by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
          >
            <option value="all">All Categories</option>
            {INCIDENT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2">
          <select
            id="incident-severity-filter"
            aria-label="Filter incidents by severity"
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
          >
            <option value="all">All Severities</option>
            {INCIDENT_SEVERITIES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2">
          <select
            id="incident-status-filter"
            aria-label="Filter incidents by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
          >
            <option value="all">All Statuses</option>
            {INCIDENT_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>
      </div>

      <DataTable
        loading={loading}
        error={error}
        onRetry={onRetry}
        rows={filteredIncidents}
        rowKey="incidentId"
        emptyTitle="No matching incident reports"
        emptyDescription="Use Report Incident to log a road safety hazard or adjust filters."
        columns={[
          {
            key: 'incidentId',
            label: 'Reference ID',
            render: (i) => (
              <span className="font-mono text-xs font-semibold text-[#101B32]">
                {i.incidentId}
              </span>
            ),
          },
          {
            key: 'category',
            label: 'Category',
            render: (i) => (
              <div>
                <p className="font-medium text-[#17243A]">{i.category}</p>
                {i.isPublicAdvisory && (
                  <span className="text-[10px] font-semibold uppercase text-[#20C6D7]">
                    Public Advisory
                  </span>
                )}
              </div>
            ),
          },
          {
            key: 'location',
            label: 'Location',
            render: (i) => (
              <div className="max-w-xs">
                <p className="truncate font-medium text-[#17243A]">{i.location}</p>
                {i.latitude != null && (
                  <p className="font-mono text-[11px] text-[#74839A]">
                    {Number(i.latitude).toFixed(4)}, {Number(i.longitude).toFixed(4)}
                  </p>
                )}
              </div>
            ),
          },
          {
            key: 'severity',
            label: 'Severity',
            render: (i) => <StatusBadge status={i.severity} />,
          },
          {
            key: 'status',
            label: 'Status',
            render: (i) => <StatusBadge status={i.status} />,
          },
          {
            key: 'assignedOfficerName',
            label: 'Assigned Unit',
            render: (i) => (
              <span className="text-xs text-slate-600">
                {i.assignedOfficerName || 'Pending Triage'}
              </span>
            ),
          },
          {
            key: 'actions',
            label: 'Actions',
            render: (i) => (
              <Button variant="secondary" size="sm" onClick={() => openInspector(i)}>
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                Inspect
              </Button>
            ),
          },
        ]}
      />

      {/* Submit Incident Modal */}
      <Modal
        open={reportOpen}
        onClose={() => !submitting && setReportOpen(false)}
        title="Report Traffic Incident or Road Hazard"
        size="lg"
      >
        <form onSubmit={handleReportSubmit} className="space-y-4">
          {reportError && (
            <Alert variant="error" title="Submission Failed">
              {reportError}
            </Alert>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="inc-cat"
                className="block text-sm font-medium text-slate-800"
              >
                Incident Category *
              </label>
              <select
                id="inc-cat"
                value={reportForm.category}
                onChange={(e) =>
                  setReportForm((p) => ({ ...p, category: e.target.value }))
                }
                className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
              >
                {INCIDENT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="inc-sev"
                className="block text-sm font-medium text-slate-800"
              >
                Severity Level *
              </label>
              <select
                id="inc-sev"
                value={reportForm.severity}
                onChange={(e) =>
                  setReportForm((p) => ({ ...p, severity: e.target.value }))
                }
                className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
              >
                {INCIDENT_SEVERITIES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <InputField
            id="inc-loc"
            label="Location / Intersection *"
            placeholder="e.g. Park Street Crossing near Metro Gate 2"
            required
            value={reportForm.location}
            onChange={(e) => setReportForm((p) => ({ ...p, location: e.target.value }))}
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 items-end">
            <InputField
              id="inc-lat"
              label="Latitude (Optional)"
              type="number"
              step="any"
              placeholder="22.5535"
              value={reportForm.latitude}
              onChange={(e) => setReportForm((p) => ({ ...p, latitude: e.target.value }))}
            />
            <InputField
              id="inc-lng"
              label="Longitude (Optional)"
              type="number"
              step="any"
              placeholder="88.3526"
              value={reportForm.longitude}
              onChange={(e) => setReportForm((p) => ({ ...p, longitude: e.target.value }))}
            />
            <Button type="button" variant="secondary" size="sm" onClick={handleCaptureGps}>
              <Crosshair className="h-3.5 w-3.5 text-[#20C6D7]" aria-hidden="true" />
              Use Device GPS
            </Button>
          </div>
          {gpsStatus && <p className="text-xs text-[#74839A]">{gpsStatus}</p>}

          <div className="space-y-1.5">
            <label
              htmlFor="inc-desc"
              className="block text-sm font-medium text-slate-800"
            >
              Description *
            </label>
            <textarea
              id="inc-desc"
              rows={3}
              required
              placeholder="Describe blocked lanes, damaged signal hardware, or hazard urgency..."
              value={reportForm.description}
              onChange={(e) =>
                setReportForm((p) => ({ ...p, description: e.target.value }))
              }
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="rounded-md border border-dashed border-slate-300 bg-[#F5F7FB] p-3.5 space-y-1.5">
            <label
              htmlFor="inc-evidence"
              className="inline-flex items-center gap-2 text-xs font-semibold text-[#17243A] cursor-pointer"
            >
              <Upload className="h-4 w-4 text-[#FFB547]" aria-hidden="true" />
              Optional Evidence Checksum (Computes SHA-256 metadata; Spark Storage disabled)
            </label>
            <input
              id="inc-evidence"
              type="file"
              accept="image/*"
              onChange={handleEvidenceSelect}
              className="block w-full text-xs text-slate-600"
            />
            {reportForm.evidenceHash && (
              <p className="font-mono text-[11px] text-emerald-700 break-all">
                SHA-256 ({reportForm.evidenceFileName}): {reportForm.evidenceHash}
              </p>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setReportOpen(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={submitting}>
              {submitting ? 'Submitting...' : 'Submit Incident Report'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Incident Detail & Resolution Drawer */}
      <Drawer
        open={Boolean(selectedIncident)}
        onClose={() => !updating && setSelectedIncident(null)}
        title={
          selectedIncident
            ? `Incident ${selectedIncident.incidentId}`
            : 'Incident Details'
        }
        subtitle={selectedIncident?.category}
      >
        {selectedIncident && (
          <div className="space-y-4">
            {updateError && (
              <Alert variant="error" title="Update Failed">
                {updateError}
              </Alert>
            )}

            <div className="rounded-lg border border-slate-200 bg-[#F5F7FB] p-4 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <StatusBadge status={selectedIncident.status} />
                <StatusBadge status={selectedIncident.severity} />
              </div>
              <p>
                <strong>Location:</strong> {selectedIncident.location}
              </p>
              <p>
                <strong>Reporter:</strong> {selectedIncident.reporterName} (
                {selectedIncident.reporterRole})
              </p>
              <p>
                <strong>Assigned Unit:</strong>{' '}
                {selectedIncident.assignedOfficerName || 'Unassigned'}
              </p>
              {selectedIncident.evidenceHash && (
                <p className="font-mono text-[11px] break-all">
                  <strong>SHA-256 Ref:</strong> {selectedIncident.evidenceHash}
                </p>
              )}
              <p className="pt-1 text-[#17243A] leading-relaxed">
                {selectedIncident.description}
              </p>
            </div>

            {isAdmin && (
              <div className="rounded-lg border border-slate-200 p-4 space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#17243A]">
                  Admin Dispatch
                </p>
                <div className="flex flex-wrap gap-2">
                  <select
                    aria-label="Select officer to assign incident"
                    value={assignOfficerId}
                    onChange={(e) => setAssignOfficerId(e.target.value)}
                    className="h-9 flex-1 rounded-md border border-slate-300 bg-white px-3 text-xs"
                  >
                    <option value="">Select Traffic Officer...</option>
                    {officers.map((off) => (
                      <option key={off.id} value={off.id}>
                        {off.name} ({off.assignedZone || 'Zone'})
                      </option>
                    ))}
                  </select>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={!assignOfficerId || updating}
                    onClick={handleAssignOfficer}
                  >
                    Assign
                  </Button>
                </div>
              </div>
            )}

            {(isAdmin || isOfficer) && (
              <div className="rounded-lg border border-slate-200 p-4 space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#17243A]">
                  Status &amp; Resolution Update
                </p>
                <div className="space-y-1.5">
                  <label
                    htmlFor="inc-next-status"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Next Status
                  </label>
                  <select
                    id="inc-next-status"
                    value={nextStatus}
                    onChange={(e) => setNextStatus(e.target.value)}
                    className="h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-xs"
                  >
                    {(isAdmin
                      ? INCIDENT_STATUSES
                      : ['In Progress', 'Resolved']
                    ).map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="inc-res-notes"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Resolution / Field Notes
                  </label>
                  <textarea
                    id="inc-res-notes"
                    rows={3}
                    value={resolutionNotes}
                    onChange={(e) => setResolutionNotes(e.target.value)}
                    placeholder="Add dispatch, repair, or closure summary..."
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>

                {isAdmin && (
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={publishAdvisory}
                      onChange={(e) => setPublishAdvisory(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300"
                    />
                    <span>
                      Publish anonymized notice on Public Transparency Portal (no PII)
                    </span>
                  </label>
                )}

                <Button
                  variant="primary"
                  size="sm"
                  disabled={updating}
                  onClick={handleSaveStatusUpdate}
                >
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  {updating ? 'Saving...' : 'Update Incident Status'}
                </Button>
              </div>
            )}

            {selectedIncident.resolutionNotes && !isAdmin && !isOfficer && (
              <Alert variant="info" title="Official Resolution Update">
                {selectedIncident.resolutionNotes}
              </Alert>
            )}

            {selectedIncident.category === 'Broken Traffic Signal' && (
              <Alert variant="warning" title="Hardware Report Notice">
                Reported signal hardware outages are logged for manual dispatch and field
                inspection.
              </Alert>
            )}
          </div>
        )}
      </Drawer>
    </div>
  )
}
