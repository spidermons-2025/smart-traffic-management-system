import { useMemo, useState } from 'react'
import {
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  Lock,
  MapPin,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Siren,
} from 'lucide-react'
import {
  CITIZEN_EMERGENCY_SAFETY_NOTICE,
  EMERGENCY_STATUS,
  EMERGENCY_STATUS_LABELS,
} from '../../constants/emergencyConstants'
import { DataTable } from '../dashboard/DataTable'
import { StatCard } from '../dashboard/StatCard'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'
import { PageHeader } from '../ui/PageHeader'
import { CitizenSosButton } from './CitizenSosButton'
import { EmergencyPriorityBadge } from './EmergencyPriorityBadge'

function formatTimestampValue(val) {
  if (!val) return 'Just now'
  if (typeof val?.toDate === 'function') {
    return val.toDate().toLocaleString()
  }
  if (typeof val?.seconds === 'number') {
    return new Date(val.seconds * 1000).toLocaleString()
  }
  const parsed = Date.parse(String(val))
  if (Number.isFinite(parsed)) {
    return new Date(parsed).toLocaleString()
  }
  return String(val)
}

function getStatusBadgeVariant(status) {
  switch (status) {
    case EMERGENCY_STATUS.RESOLVED:
    case EMERGENCY_STATUS.CLOSED:
      return 'emerald'
    case EMERGENCY_STATUS.VERIFIED:
    case EMERGENCY_STATUS.ASSIGNED:
    case EMERGENCY_STATUS.ACCEPTED:
    case EMERGENCY_STATUS.RESPONDING:
    case EMERGENCY_STATUS.ON_SCENE:
      return 'cyan'
    case EMERGENCY_STATUS.CANCELLED:
      return 'neutral'
    case EMERGENCY_STATUS.UNDER_REVIEW:
    case EMERGENCY_STATUS.PENDING_ASSIGNMENT:
    case EMERGENCY_STATUS.REPORTED:
    default:
      return 'amber'
  }
}

function getHonestStageMessage(status) {
  switch (status) {
    case EMERGENCY_STATUS.REPORTED:
      return 'Logged in Firestore. Awaiting Traffic Command review (no team dispatched yet).'
    case EMERGENCY_STATUS.UNDER_REVIEW:
      return 'Currently under review by Traffic Command.'
    case EMERGENCY_STATUS.VERIFIED:
      return 'Verified by Traffic Command. Awaiting responder assignment.'
    case EMERGENCY_STATUS.PENDING_ASSIGNMENT:
      return 'Verified and queued for officer assignment.'
    case EMERGENCY_STATUS.ASSIGNED:
      return 'Assigned to a responder; awaiting officer acceptance.'
    case EMERGENCY_STATUS.ACCEPTED:
      return 'Authorized officer assignment accepted.'
    case EMERGENCY_STATUS.RESPONDING:
      return 'Authorized responder is en route.'
    case EMERGENCY_STATUS.ON_SCENE:
      return 'Authorized responder is on scene.'
    case EMERGENCY_STATUS.RESOLVED:
      return 'Emergency incident marked resolved by authorized personnel.'
    case EMERGENCY_STATUS.CLOSED:
      return 'Incident closed and archived.'
    case EMERGENCY_STATUS.CANCELLED:
      return 'Incident cancelled by Traffic Command.'
    default:
      return 'Awaiting official review.'
  }
}

/**
 * Step 3: Citizen "My Emergency Reports" read-only tracker.
 * Strictly scoped to the authenticated citizen's own reports.
 */
export function CitizenMyEmergencyReports({
  reports = [],
  loading = false,
  error = '',
  onRetry,
  onOpenSosForm,
}) {
  const [selectedReport, setSelectedReport] = useState(null)

  const metrics = useMemo(() => {
    const total = reports.length
    let underReview = 0
    let verifiedOrAssigned = 0
    let resolved = 0
    for (const r of reports) {
      const st = r.incidentStatus || EMERGENCY_STATUS.REPORTED
      if (st === EMERGENCY_STATUS.REPORTED || st === EMERGENCY_STATUS.UNDER_REVIEW) {
        underReview += 1
      } else if (
        st === EMERGENCY_STATUS.VERIFIED ||
        st === EMERGENCY_STATUS.PENDING_ASSIGNMENT ||
        st === EMERGENCY_STATUS.ASSIGNED ||
        st === EMERGENCY_STATUS.ACCEPTED ||
        st === EMERGENCY_STATUS.RESPONDING ||
        st === EMERGENCY_STATUS.ON_SCENE
      ) {
        verifiedOrAssigned += 1
      } else if (st === EMERGENCY_STATUS.RESOLVED || st === EMERGENCY_STATUS.CLOSED) {
        resolved += 1
      }
    }
    return { total, underReview, verifiedOrAssigned, resolved }
  }, [reports])

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Citizen Emergency Tracking"
        title="My Emergency Reports"
        description="Track your submitted Emergency SOS reports, Report IDs, Master Incident IDs, and authorized status updates."
        badges={
          <Badge variant="neutral">
            <Lock className="h-3 w-3" aria-hidden="true" />
            Private to Your Account
          </Badge>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {onRetry && (
              <Button variant="secondary" size="sm" onClick={onRetry}>
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Refresh
              </Button>
            )}
            <CitizenSosButton variant="compact" onConfirm={onOpenSosForm} />
          </div>
        }
      />

      {/* Safety reminder */}
      <div className="rounded-xl border border-red-200/80 bg-red-50/60 px-4 py-3 flex items-start gap-2.5 text-xs text-red-900">
        <ShieldAlert className="h-4 w-4 shrink-0 text-red-700 mt-0.5" aria-hidden="true" />
        <p className="leading-relaxed">{CITIZEN_EMERGENCY_SAFETY_NOTICE}</p>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="My Emergency Reports"
          value={metrics.total}
          subtext="Private to your citizen UID"
          icon={Siren}
          accent="navy"
        />
        <StatCard
          label="Reported / Under Review"
          value={metrics.underReview}
          subtext="Awaiting command triage"
          icon={Clock}
          accent="amber"
        />
        <StatCard
          label="Verified / Assigned"
          value={metrics.verifiedOrAssigned}
          subtext="Confirmed by command"
          icon={ShieldCheck}
          accent="emerald"
        />
        <StatCard
          label="Resolved / Closed"
          value={metrics.resolved}
          subtext="Completed emergency records"
          icon={CheckCircle2}
          accent="slate"
        />
      </div>

      <DataTable
        loading={loading}
        error={error}
        onRetry={onRetry}
        rows={reports}
        rowKey="reportId"
        emptyTitle="No emergency reports submitted yet"
        emptyDescription="When you submit an Emergency SOS report, its Report ID, Master Incident ID, and live status will appear here."
        columns={[
          {
            key: 'reportId',
            label: 'Report ID / Incident ID',
            render: (r) => (
              <div className="space-y-0.5">
                <p className="font-mono text-xs font-bold text-[#101B2D] whitespace-nowrap">
                  {r.reportId || r.id}
                </p>
                <p className="font-mono text-[11px] text-slate-500 whitespace-nowrap">
                  Incident: {r.incidentId || 'Pending Link'}
                </p>
              </div>
            ),
          },
          {
            key: 'incidentType',
            label: 'Emergency Category',
            render: (r) => (
              <div className="space-y-1">
                <p className="text-xs font-semibold text-[#101B2D]">{r.incidentType}</p>
                {r.priority && <EmergencyPriorityBadge priority={r.priority} />}
              </div>
            ),
          },
          {
            key: 'address',
            label: 'Location',
            render: (r) => (
              <div className="max-w-xs">
                <p className="text-xs text-slate-800 truncate">{r.address || 'Coordinates only'}</p>
                <p className="font-mono text-[10px] text-slate-400">
                  {Number(r.latitude).toFixed(4)}, {Number(r.longitude).toFixed(4)}
                </p>
              </div>
            ),
          },
          {
            key: 'submittedAt',
            label: 'Submitted',
            render: (r) => (
              <span className="font-mono text-[11px] text-slate-600 whitespace-nowrap">
                {formatTimestampValue(r.submittedAt)}
              </span>
            ),
          },
          {
            key: 'incidentStatus',
            label: 'Current Status',
            render: (r) => {
              const st = r.incidentStatus || EMERGENCY_STATUS.REPORTED
              return (
                <div className="space-y-1">
                  <Badge variant={getStatusBadgeVariant(st)}>
                    {EMERGENCY_STATUS_LABELS[st] || st}
                  </Badge>
                  <p className="text-[11px] text-slate-500 max-w-[200px] leading-snug">
                    {r.responseSummary || getHonestStageMessage(st)}
                  </p>
                </div>
              )
            },
          },
          {
            key: 'actions',
            label: 'Details',
            render: (r) => (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setSelectedReport(r)}
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                View
              </Button>
            ),
          },
        ]}
      />

      {/* Read-only Report Details Modal */}
      <Modal
        open={Boolean(selectedReport)}
        onClose={() => setSelectedReport(null)}
        icon={FileText}
        title={selectedReport?.incidentType || 'Emergency Report Details'}
        subtitle={selectedReport ? `${selectedReport.reportId} • Read-Only Citizen View` : ''}
        maxWidthClass="max-w-2xl"
        footer={
          <Button variant="secondary" size="sm" onClick={() => setSelectedReport(null)}>
            Close
          </Button>
        }
      >
        {selectedReport && (
          <div className="space-y-4 text-xs">
            <dl className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
              <div>
                <dt className="text-slate-500 font-medium">Unique Report ID</dt>
                <dd className="mt-0.5 font-mono font-bold text-[#101B2D]">
                  {selectedReport.reportId}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 font-medium">Master Incident ID</dt>
                <dd className="mt-0.5 font-mono font-bold text-[#101B2D]">
                  {selectedReport.incidentId || 'Unlinked'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 font-medium">Current Incident Status</dt>
                <dd className="mt-1">
                  <Badge
                    variant={getStatusBadgeVariant(
                      selectedReport.incidentStatus || EMERGENCY_STATUS.REPORTED
                    )}
                  >
                    {EMERGENCY_STATUS_LABELS[
                      selectedReport.incidentStatus || EMERGENCY_STATUS.REPORTED
                    ] || selectedReport.incidentStatus}
                  </Badge>
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 font-medium">System Priority</dt>
                <dd className="mt-1">
                  <EmergencyPriorityBadge
                    priority={selectedReport.priority || 'medium'}
                    showLevel
                  />
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 font-medium">Submission Time</dt>
                <dd className="mt-0.5 font-mono text-slate-700">
                  {formatTimestampValue(selectedReport.submittedAt)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 font-medium">Verification State</dt>
                <dd className="mt-0.5 font-semibold text-slate-800">
                  {selectedReport.verificationStatus || 'LINKED'}
                </dd>
              </div>
            </dl>

            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
              <p className="font-semibold text-[#101B2D] flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-red-600" aria-hidden="true" />
                Reported Location
              </p>
              <p className="text-slate-800">{selectedReport.address || 'Not provided'}</p>
              <p className="font-mono text-[11px] text-slate-500">
                Lat {Number(selectedReport.latitude).toFixed(6)}, Lng{' '}
                {Number(selectedReport.longitude).toFixed(6)}
                {selectedReport.locationSource
                  ? ` • Source: ${selectedReport.locationSource.toUpperCase()}`
                  : ''}
                {selectedReport.locationAccuracyMeters !== null &&
                selectedReport.locationAccuracyMeters !== undefined
                  ? ` • Accuracy ±${selectedReport.locationAccuracyMeters}m`
                  : ''}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-1.5">
              <p className="font-semibold text-[#101B2D]">Submitted Description</p>
              <p className="text-slate-700 leading-relaxed whitespace-pre-wrap">
                {selectedReport.description}
              </p>
            </div>

            <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-4 space-y-1">
              <p className="font-semibold text-sky-950">Authorized Status &amp; Response Update</p>
              <p className="text-sky-900 leading-relaxed">
                {selectedReport.responseSummary ||
                  getHonestStageMessage(
                    selectedReport.incidentStatus || EMERGENCY_STATUS.REPORTED
                  )}
              </p>
              <p className="text-[11px] text-sky-700 pt-1">
                Official assignments, verification status, and incident resolution are managed
                exclusively by authorized Traffic Command and assigned Officers.
              </p>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
