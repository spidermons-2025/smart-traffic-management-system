import { lazy, Suspense, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  AlertTriangle,
  BarChart3,
  Box,
  Camera,
  Car,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  CloudOff,
  Eye,
  ExternalLink,
  FileCheck2,
  FilePlus2,
  FileText,
  LayoutDashboard,
  Lock,
  Map as MapIcon,
  MapPin,
  MessageSquarePlus,
  QrCode,
  Radio,
  ScanLine,
  Search,
  ShieldAlert,
  Siren,
  Timer,
  Upload,
  UserCircle,
  XCircle,
} from 'lucide-react'
import { getTodayIsoDate } from '../../utils/dateUtils'
import { DigitalChallanModal } from '../../components/challans/DigitalChallanModal'
import { QrBadgeModal } from '../../components/common/QrBadgeModal'
import { EvidenceVaultPanel } from '../../components/evidence/EvidenceVaultPanel'
import { IncidentManagementPanel } from '../../components/mobility/IncidentManagementPanel'
import { AnprScannerModal } from '../../components/officer/AnprScannerModal'
import { OfflineDraftQueuePanel } from '../../components/officer/OfflineDraftQueuePanel'
import { OfficerEmergencyAssignmentsPanel } from '../../components/officer/OfficerEmergencyAssignmentsPanel'
import PersistentNotificationCenter from '../../components/notifications/PersistentNotificationCenter'
import { RoadClosureManagerPanel } from '../../components/v4/RoadClosureManagerPanel'
import { StolenVehiclePanel } from '../../components/v4/StolenVehiclePanel'
import { VehicleCompliancePanel } from '../../components/v4/VehicleCompliancePanel'
import { SchoolAndEventSafetyPanel } from '../../components/v5/SchoolAndEventSafetyPanel'
import { CityPlanningSuitePanel } from '../../components/v5/CityPlanningSuitePanel'
import { OfficerEvidenceWorkspace } from '../../components/officer/OfficerEvidenceWorkspace'
import { PageHeader } from '../../components/ui/PageHeader'
import { SectionErrorBoundary } from '../../components/common/SectionErrorBoundary'
import { useToast } from '../../context/useToast'
import { DataTable } from '../../components/dashboard/DataTable'
import { StatCard } from '../../components/dashboard/StatCard'
import { StatusBadge } from '../../components/dashboard/StatusBadge'
import { Alert } from '../../components/ui/Alert'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { InputField } from '../../components/ui/InputField'
import { Modal } from '../../components/ui/Modal'
import { VehicleDetailsModal } from '../../components/vehicles/VehicleDetailsModal'
import { ViolationDetailsModal } from '../../components/violations/ViolationDetailsModal'
import { useAuth } from '../../context/useAuth'
import { useLanguage } from '../../context/useLanguage'
import { DashboardLayout } from '../../layouts/DashboardLayout'
import { hasPermission } from '../../constants/rbacConstants'
import { CHALLAN_STATUSES } from '../../constants/challanConstants'
import { ASSIGNMENT_STATUS } from '../../constants/emergencyConstants'
import { analyticsService } from '../../services/analyticsService'
import { dashboardDataService } from '../../services/dashboardDataService'
import { adminGovernanceService } from '../../services/providers/firebase/adminGovernanceService'
import { emergencyDataService } from '../../services/providers/firebase/emergencyDataService'
import { emergencyNotificationService } from '../../services/emergencyNotificationService'
import { acknowledgeSoundAlert } from '../../utils/soundAlertEngine'
import {
  EVIDENCE_TYPES,
  evidenceStorageService,
} from '../../services/evidenceStorageService'
import { validateManualViolationForm } from '../../utils/validation'
import { formatAppErrorMessage } from '../../utils/errorMessages'

const SmartCityDigitalTwin = lazy(() =>
  import('../../components/mobility/SmartCityDigitalTwin').then((m) => ({
    default: m.SmartCityDigitalTwin,
  }))
)

const LiveTrafficMap = lazy(() =>
  import('../../components/mobility/LiveTrafficMap').then((m) => ({
    default: m.LiveTrafficMap,
  }))
)

const SECTION_TITLES = {
  overview: 'Overview',
  'emergency-dispatch': 'Emergency Dispatch',
  'traffic-map': 'Live Traffic Map',
  'digital-twin': '3D Smart City Digital Twin',
  'report-violation': 'Report Violation',
  assigned: 'Assigned Violations',
  pending: 'Pending Reviews',
  approved: 'Approved Cases',
  rejected: 'Rejected Cases',
  challans: 'Issued Challans',
  incidents: 'Field Incidents',
  evidence: 'Evidence Vault',
  operations: 'Field Ops, Stolen Vehicles & Closures',
  'offline-queue': 'Offline Field Queue',
  duties: 'Duties & Attendance',
  analytics: 'Performance Analytics',
  vehicles: 'Vehicle Lookup',
  profile: 'Profile',
}

/**
 * Traffic Officer Enforcement Dashboard featuring a live mock review queue
 * (View Evidence, Approve, Reject, Add Review Notes) and Issued Challans tracking.
 */
export function OfficerDashboardPage() {
  const { section = 'overview' } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const { tLabel, formatNumber } = useLanguage()
  const { pushToast } = useToast()
  const activeSection = SECTION_TITLES[section] ? section : 'overview'

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [officerData, setOfficerData] = useState(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [challanSearch, setChallanSearch] = useState('')
  const [challanStatusFilter, setChallanStatusFilter] = useState('all')
  const [selectedChallanDetails, setSelectedChallanDetails] = useState(null)
  const [selectedViolationDetails, setSelectedViolationDetails] = useState(null)
  const [actionBanner, setActionBanner] = useState(null)
  const [isMutating, setIsMutating] = useState(false)
  const [inlineNotes, setInlineNotes] = useState({})
  const [refreshTick, setRefreshTick] = useState(0)

  // Phase 6 Officer Performance Analytics state
  const [analyticsTimeRange, setAnalyticsTimeRange] = useState('all')
  const [officerAnalytics, setOfficerAnalytics] = useState(null)
  const [officerIncidents, setOfficerIncidents] = useState([])
  const [officerJunctions, setOfficerJunctions] = useState([])
  const [officerEmergencies, setOfficerEmergencies] = useState([])
  const [officerEmergencyAssignments, setOfficerEmergencyAssignments] = useState([])
  const [officerDuties, setOfficerDuties] = useState([])
  const [officerAttendance, setOfficerAttendance] = useState([])
  const [deptStaffList, setDeptStaffList] = useState([])
  const [selfAttSaving, setSelfAttSaving] = useState(false)
  const canManageDeptOps = hasPermission(user, 'department.ops')
  const [evidenceRecords, setEvidenceRecords] = useState([])
  const [anprOpen, setAnprOpen] = useState(false)
  const [qrBadgeTarget, setQrBadgeTarget] = useState(null)

  // Read-only Vehicle Lookup state
  const [vehicleQuery, setVehicleQuery] = useState('')
  const [vehicleResults, setVehicleResults] = useState([])
  const [vehicleLookupLoading, setVehicleLookupLoading] = useState(true)
  const [vehicleLookupError, setVehicleLookupError] = useState('')
  const [selectedVehicleDetails, setSelectedVehicleDetails] = useState(null)

  // Phase 4 Manual Violation Reporting state
  const [activeViolationTypes, setActiveViolationTypes] = useState([])
  const [reportVehicleSearch, setReportVehicleSearch] = useState('')
  const [reportVehicleMatches, setReportVehicleMatches] = useState([])
  const [selectedReportVehicle, setSelectedReportVehicle] = useState(null)
  const [reportForm, setReportForm] = useState({
    violationTypeId: '',
    violationDate: getTodayIsoDate(),
    violationTime: '12:00',
    location: '',
    latitude: '',
    longitude: '',
    description: '',
    evidenceType: 'Officer Photo',
    optionalNotes: '',
  })
  const [gpsStatus, setGpsStatus] = useState('')
  const [uploadedEvidence, setUploadedEvidence] = useState(null)
  const [uploadError, setUploadError] = useState('')
  const [reportFieldErrors, setReportFieldErrors] = useState({})
  const [reportSubmitBanner, setReportSubmitBanner] = useState(null)
  const [isSubmittingReport, setIsSubmittingReport] = useState(false)
  const [notifOverride, setNotifOverride] = useState(null)
  const [vehicleActionBusyId, setVehicleActionBusyId] = useState('')
  const [rejectVehicleTarget, setRejectVehicleTarget] = useState(null)
  const [rejectVehicleReason, setRejectVehicleReason] = useState('')
  const [citizenBroadcastAlerts, setCitizenBroadcastAlerts] = useState([])
  const [acknowledgingBroadcastId, setAcknowledgingBroadcastId] = useState('')
  const isNotifCollapsed = notifOverride !== null ? notifOverride : true

  useEffect(() => {
    if (!actionBanner) return undefined
    const timer = window.setTimeout(() => {
      setActionBanner(null)
    }, 5000)
    return () => window.clearTimeout(timer)
  }, [actionBanner])

  const loadOfficerData = () => {
    dashboardDataService.invalidateCache?.()
    setLoading(true)
    setError('')
    setRefreshTick((t) => t + 1)
  }

  useEffect(() => {
    if (!user) return
    let active = true
    Promise.all([
      dashboardDataService.getOfficerDashboardData(user.id),
      analyticsService.getOfficerPerformanceAnalytics(user, {
        timeRange: analyticsTimeRange,
      }),
      dashboardDataService.getIncidents(user).catch(() => []),
      dashboardDataService.getEvidenceVaultRecords(user).catch(() => []),
      dashboardDataService.getJunctions().catch(() => []),
      dashboardDataService.getEmergencyOperations().catch(() => []),
      adminGovernanceService.getStaffDuties(user).catch(() => []),
      adminGovernanceService.getAttendanceRecords(user).catch(() => []),
      hasPermission(user, 'department.ops')
        ? adminGovernanceService.getStaffDirectory({ includeAdmins: false }).catch(() => [])
        : Promise.resolve([]),
      emergencyDataService.getOfficerAssignments(user).catch(() => []),
    ])
      .then(([data, perfAnalytics, incList, evdList, jncList, emgList, dutiesList, attList, deptStaff, emergencyAsnList]) => {
        if (!active) return
        setOfficerData(data)
        setOfficerAnalytics(perfAnalytics)
        setOfficerIncidents(incList)
        setEvidenceRecords(evdList)
        setOfficerJunctions(jncList)
        setOfficerEmergencies(emgList)
        setOfficerDuties(dutiesList)
        setOfficerAttendance(attList)
        setDeptStaffList(deptStaff)
        setOfficerEmergencyAssignments(emergencyAsnList)
        setError('')
        setLoading(false)
      })
      .catch((err) => {
        if (!active) return
        setError(formatAppErrorMessage(err, 'Traffic Officer queue'))
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [user, analyticsTimeRange, refreshTick])

  useEffect(() => {
    let active = true
    dashboardDataService
      .searchVehicles({ query: vehicleQuery })
      .then((results) => {
        if (!active) return
        setVehicleResults(results)
        setVehicleLookupError('')
        setVehicleLookupLoading(false)
      })
      .catch((err) => {
        if (!active) return
        setVehicleLookupError(formatAppErrorMessage(err, 'Vehicle Lookup'))
        setVehicleLookupLoading(false)
      })
    return () => {
      active = false
    }
  }, [vehicleQuery, refreshTick])

  useEffect(() => {
    let active = true
    Promise.all([
      dashboardDataService.getViolationTypes({ status: 'Active' }),
      dashboardDataService.searchVehicles({ query: reportVehicleSearch }),
    ]).then(([types, vehicles]) => {
      if (!active) return
      setActiveViolationTypes(types)
      setReportVehicleMatches(vehicles)
      setReportForm((prev) =>
        prev.violationTypeId || !types.length
          ? prev
          : { ...prev, violationTypeId: types[0].typeId }
      )
    })
    return () => {
      active = false
    }
  }, [reportVehicleSearch, refreshTick])

  const uniqueEmergencyAssignments = Array.from(
    new Map(
      officerEmergencyAssignments.map((a, idx) => [a.assignmentId || a.id || `asn-${idx}`, a])
    ).values()
  )
  const pendingEmergencyOfferItems = uniqueEmergencyAssignments.filter((a) =>
    [ASSIGNMENT_STATUS.PENDING, ASSIGNMENT_STATUS.OFFERED].includes(a.status)
  )
  const pendingEmergencyOffers = pendingEmergencyOfferItems.length
  const activeEmergencyAssignmentsCount = uniqueEmergencyAssignments.filter((a) =>
    [ASSIGNMENT_STATUS.PENDING, ASSIGNMENT_STATUS.OFFERED, ASSIGNMENT_STATUS.ACCEPTED].includes(
      a.status
    )
  ).length

  const navItems = [
    { label: 'Overview', to: '/dashboard/office', end: true, icon: LayoutDashboard },
    {
      label: 'Emergency Dispatch',
      to: '/dashboard/office/emergency-dispatch',
      icon: Radio,
      badge: pendingEmergencyOffers,
    },
    { label: 'Live Traffic Map', to: '/dashboard/office/traffic-map', icon: MapIcon },
    { label: '3D Digital Twin', to: '/dashboard/office/digital-twin', icon: Box },
    { label: 'Assigned Cases', to: '/dashboard/office/assigned', icon: ShieldAlert },
    {
      label: 'Pending Reviews',
      to: '/dashboard/office/pending',
      icon: Clock,
      badge: (officerData?.metrics?.pendingReviews || 0) + pendingEmergencyOffers,
    },
    {
      label: 'Report Violation',
      to: '/dashboard/office/report-violation',
      icon: FilePlus2,
    },
    { label: 'Approved Cases', to: '/dashboard/office/approved', icon: CheckCircle2 },
    { label: 'Rejected Cases', to: '/dashboard/office/rejected', icon: XCircle },
    { label: 'Vehicle Lookup', to: '/dashboard/office/vehicles', icon: Car },
    { label: 'Issued Challans', to: '/dashboard/office/challans', icon: FileText },
    { label: 'Field Incidents', to: '/dashboard/office/incidents', icon: AlertTriangle },
    { label: 'Evidence Vault', to: '/dashboard/office/evidence', icon: FileCheck2 },
    { label: 'Field Ops & Closures', to: '/dashboard/office/operations', icon: ShieldAlert },
    { label: 'Offline Queue', to: '/dashboard/office/offline-queue', icon: CloudOff },
    { label: canManageDeptOps ? 'Department Ops & Duties' : 'Duties & Attendance', to: '/dashboard/office/duties', icon: Clock },
    { label: 'Performance Analytics', to: '/dashboard/office/analytics', icon: BarChart3 },
    { label: 'Profile', to: '/dashboard/office/profile', icon: UserCircle },
  ]

  const handleApproveViolation = async (violationId, notesPayload = {}) => {
    setIsMutating(true)
    const result = await dashboardDataService.approveViolation(
      violationId,
      {
        reviewNotes:
          notesPayload.reviewNotes !== undefined
            ? notesPayload.reviewNotes
            : inlineNotes[violationId] || '',
        citizenNotes: notesPayload.citizenNotes || '',
      },
      user
    )
    setIsMutating(false)

    if (!result.success) {
      setActionBanner({
        type: 'error',
        title: 'Approval Blocked',
        message: result.error,
      })
      return
    }

    setSelectedViolationDetails(null)
    pushToast({
      type: 'success',
      title: 'Violation Approved',
      message: result.message,
    })
    setActionBanner({
      type: 'success',
      title: 'Violation Approved',
      message: result.message,
    })
    setRefreshTick((t) => t + 1)
  }

  const handleRejectViolation = async (violationId, payload) => {
    setIsMutating(true)
    const result = await dashboardDataService.rejectViolation(
      violationId,
      payload,
      user
    )
    setIsMutating(false)

    if (!result.success) {
      setActionBanner({
        type: 'error',
        title: 'Rejection Failed',
        message: result.error,
      })
      return
    }

    setSelectedViolationDetails(null)
    pushToast({
      type: 'info',
      title: 'Violation Rejected',
      message: result.message,
    })
    setActionBanner({
      type: 'success',
      title: 'Violation Rejected',
      message: result.message,
    })
    setRefreshTick((t) => t + 1)
  }

  const handleMarkUnderReview = async (violationId, payload) => {
    setIsMutating(true)
    const result = await dashboardDataService.markViolationUnderReview(
      violationId,
      payload,
      user
    )
    setIsMutating(false)

    if (!result.success) {
      setActionBanner({
        type: 'error',
        title: 'Update Failed',
        message: result.error,
      })
      return
    }

    setSelectedViolationDetails(result.data)
    setActionBanner({
      type: 'info',
      title: 'Marked Under Review',
      message: result.message,
    })
    setRefreshTick((t) => t + 1)
  }

  const handleLocalEvidenceChange = (event) => {
    setUploadError('')
    const file = event.target.files?.[0]
    if (!file) return
    const result = evidenceStorageService.registerLocalImageUpload(file)
    if (!result.success) {
      setUploadError(result.error)
      return
    }
    setUploadedEvidence(result.data)
  }

  const handleCaptureDeviceGps = () => {
    setGpsStatus('')
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus('Geolocation is not supported by this browser.')
      return
    }
    setGpsStatus('Requesting device GPS coordinates...')
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setReportForm((prev) => ({
          ...prev,
          latitude: String(Number(pos.coords.latitude.toFixed(6))),
          longitude: String(Number(pos.coords.longitude.toFixed(6))),
        }))
        setReportFieldErrors((prev) => ({ ...prev, latitude: '', longitude: '' }))
        setGpsStatus(
          `Captured (${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}).`
        )
      },
      () => {
        setGpsStatus('Unable to read device GPS (permission denied or unavailable).')
      },
      { enableHighAccuracy: true, timeout: 6000 }
    )
  }

  const handleReportSubmit = async (event) => {
    event.preventDefault()
    setReportSubmitBanner(null)

    const payload = {
      vehicleId: selectedReportVehicle?.vehicleId || '',
      violationTypeId: reportForm.violationTypeId,
      violationDate: reportForm.violationDate,
      violationTime: reportForm.violationTime,
      location: reportForm.location,
      latitude: reportForm.latitude,
      longitude: reportForm.longitude,
      description: reportForm.description,
      evidenceType: reportForm.evidenceType,
      evidenceRefId: uploadedEvidence?.evidenceId || null,
      evidenceFileName: uploadedEvidence?.fileName || '',
      cameraCode: 'MANUAL-REPORT',
      optionalNotes: reportForm.optionalNotes,
    }

    const validation = validateManualViolationForm(payload)
    if (!validation.isValid) {
      setReportFieldErrors(validation.errors)
      setReportSubmitBanner({
        type: 'error',
        title: 'Please complete all required fields',
        message: 'Resolve the highlighted errors before submitting the report.',
      })
      return
    }

    setReportFieldErrors({})
    setIsSubmittingReport(true)
    const result = await dashboardDataService.createManualViolation(payload, user)
    setIsSubmittingReport(false)

    if (!result.success) {
      setReportSubmitBanner({
        type: 'error',
        title: 'Report Submission Failed',
        message: result.error,
      })
      if (result.fieldErrors) setReportFieldErrors(result.fieldErrors)
      return
    }

    setReportSubmitBanner({
      type: 'success',
      title: `Violation Reported: ${result.data.violationId}`,
      message: `${result.message} Because you submitted this report, an administrator will assign another independent officer to review it.`,
    })
    setSelectedReportVehicle(null)
    setUploadedEvidence(null)
    setReportForm((prev) => ({
      ...prev,
      location: '',
      latitude: '',
      longitude: '',
      description: '',
      optionalNotes: '',
    }))
    setGpsStatus('')
    setRefreshTick((t) => t + 1)
  }

  const filterBySearch = (rows) => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return rows
    return rows.filter(
      (item) =>
        item.id.toLowerCase().includes(q) ||
        item.registrationNumber.toLowerCase().includes(q) ||
        item.violationType.toLowerCase().includes(q) ||
        item.location.toLowerCase().includes(q)
    )
  }

  const renderReviewQueueCards = (rows, emptyTitle, emptyDescription) => {
    const filtered = filterBySearch(rows)
    if (loading) return <DataTable loading rows={[]} />
    if (error) return <DataTable error={error} onRetry={loadOfficerData} rows={[]} />
    if (!filtered.length) {
      return (
        <DataTable
          rows={[]}
          emptyTitle={emptyTitle}
          emptyDescription={emptyDescription}
        />
      )
    }

    return (
      <div className="space-y-4">
        {filtered.map((record) => {
          const isActionable = ['Pending Review', 'Assigned', 'Under Review'].includes(
            record.reviewStatus
          )
          const isSelfSubmitted =
            Boolean(record.createdByOfficerId) &&
            record.createdByOfficerId === officerData?.officerProfile?.id

          return (
            <article
              key={record.violationId}
              className="rounded-lg border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300"
            >
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-center">
                {/* Evidence Thumbnail */}
                <div className="lg:col-span-4">
                  <button
                    type="button"
                    onClick={() => setSelectedViolationDetails(record)}
                    className="group relative block w-full overflow-hidden rounded-md border border-slate-200 bg-slate-900 text-left cursor-pointer"
                  >
                    <img
                      src={record.evidenceImage}
                      alt={`Sample evidence for ${record.registrationNumber}`}
                      className="w-full h-auto block"
                    />
                    <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded bg-[#101B2D]/90 px-2 py-1 text-[11px] font-medium text-white group-hover:bg-[#101B2D]">
                      <Eye className="h-3 w-3 text-[#F5A623]" aria-hidden="true" />
                      Inspect Details
                    </span>
                  </button>
                </div>

                {/* Violation Metadata & Actions */}
                <div className="lg:col-span-8 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-[#101B2D] bg-slate-100 border border-slate-200 rounded px-2 py-0.5">
                          {record.violationId}
                        </span>
                        <span className="font-mono text-xs font-semibold text-[#101B2D]">
                          {record.registrationNumber}
                        </span>
                        <Badge variant="neutral">
                          {record.detectionSource || 'Manual Report'}
                        </Badge>
                        {record.detectionSource !== 'Manual Report' &&
                          record.detectionConfidence != null && (
                            <Badge variant="amber">
                              Detection Confidence: {record.detectionConfidence}%
                            </Badge>
                          )}
                        <Badge variant="neutral">
                          Fine Snapshot: ₹{record.fineAmountSnapshot ?? record.fineAmount}
                        </Badge>
                      </div>
                      <h3 className="mt-2 text-base font-semibold text-[#101B2D]">
                        {record.violationType}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-600">
                        {record.location} • {record.dateTime} • Owner:{' '}
                        <strong className="text-[#101B2D]">{record.ownerName}</strong>
                        {record.vehicleDetails
                          ? ` (${record.vehicleDetails.manufacturer} ${record.vehicleDetails.model})`
                          : ''}
                      </p>
                      {record.description && (
                        <p className="mt-1.5 text-xs text-slate-600 line-clamp-2">
                          {record.description}
                        </p>
                      )}
                      <p className="mt-1 text-[11px] text-slate-400">
                        Submitted by: {record.createdByOfficerName}
                      </p>
                    </div>
                    <StatusBadge status={record.reviewStatus} />
                  </div>

                  {isSelfSubmitted && isActionable && (
                    <Alert variant="warning" title="Self-Report Guard">
                      You submitted this report and cannot approve or reject it yourself.
                    </Alert>
                  )}

                  {/* Review Notes Input or Saved Notes */}
                  {isActionable && !isSelfSubmitted ? (
                    <div className="space-y-2">
                      <label
                        htmlFor={`notes-${record.violationId}`}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700"
                      >
                        <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden="true" />
                        Review Notes (Optional for approval; rejection requires a reason in modal)
                      </label>
                      <input
                        id={`notes-${record.violationId}`}
                        type="text"
                        value={inlineNotes[record.violationId] ?? record.reviewNotes}
                        onChange={(e) =>
                          setInlineNotes((prev) => ({
                            ...prev,
                            [record.violationId]: e.target.value,
                          }))
                        }
                        placeholder="Add verification note..."
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#101B2D] focus:outline-none"
                      />
                    </div>
                  ) : (
                    record.reviewNotes && (
                      <div className="rounded-md border border-slate-200 bg-[#F5F7FA] px-3.5 py-2.5 text-xs text-slate-700">
                        <span className="font-semibold text-[#101B2D]">Officer Note:</span>{' '}
                        {record.reviewNotes}{' '}
                        {record.reviewedAt && (
                          <span className="text-slate-400">({record.reviewedAt})</span>
                        )}
                      </div>
                    )
                  )}

                  {/* Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setSelectedViolationDetails(record)}
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      View Details &amp; History
                    </Button>

                    {isActionable && !isSelfSubmitted && (
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={isMutating}
                          onClick={() => setSelectedViolationDetails(record)}
                          className="border-red-300 text-red-700 hover:bg-red-50"
                        >
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          Reject (Add Reason)
                        </Button>
                        <Button
                          variant="primary"
                          size="sm"
                          disabled={isMutating}
                          onClick={() => handleApproveViolation(record.violationId)}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#F5A623]" aria-hidden="true" />
                          Approve
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </article>
          )
        })}
      </div>
    )
  }

  const renderOverview = () => {
    if (!officerData && loading) return <DataTable loading rows={[]} />
    if (error || !officerData) {
      return <DataTable error={error} onRetry={loadOfficerData} rows={[]} />
    }

    const { officerProfile, metrics, recentlyProcessed } = officerData

    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow={user?.staffRoleLabel || 'Enforcement Operations'}
          title="Traffic Official Enforcement Desk"
          description={[
            `${officerProfile.name}${user?.employeeId ? ` (${user.employeeId})` : ''}`,
            user?.designation || officerProfile.role || 'Official',
            user?.department || 'Traffic Enforcement',
            officerProfile.assignedZone,
          ]
            .filter((part, idx, arr) => Boolean(part) && arr.indexOf(part) === idx)
            .join(' • ')}
          actions={
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => navigate('/dashboard/office/report-violation')}
              >
                <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                {tLabel('Report Violation')}
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => navigate('/dashboard/office/pending')}
              >
                <ClipboardCheck className="h-4 w-4 text-[#F5A623]" aria-hidden="true" />
                {tLabel('Pending Reviews')} ({formatNumber(metrics.pendingReviews + pendingEmergencyOffers)})
              </Button>
            </div>
          }
        />

        {(pendingEmergencyOffers > 0 || activeEmergencyAssignmentsCount > 0) && (
          <Alert
            variant={pendingEmergencyOffers > 0 ? 'warning' : 'info'}
            title={
              pendingEmergencyOffers > 0
                ? `${pendingEmergencyOffers} Pending Emergency Dispatch Offer${pendingEmergencyOffers > 1 ? 's' : ''}`
                : `${activeEmergencyAssignmentsCount} Active Emergency Dispatch${activeEmergencyAssignmentsCount > 1 ? 'es' : ''}`
            }
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>
                You have {activeEmergencyAssignmentsCount} active emergency assignment(s) ({pendingEmergencyOffers} awaiting acknowledgement).
              </span>
              <Button
                variant="primary"
                size="sm"
                onClick={() => navigate('/dashboard/office/emergency-dispatch')}
              >
                Open Emergency Dispatch
              </Button>
            </div>
          </Alert>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Assigned Cases"
            value={metrics.assignedCases + activeEmergencyAssignmentsCount}
            subtext={
              activeEmergencyAssignmentsCount > 0
                ? `${metrics.assignedCases} violation(s) • ${activeEmergencyAssignmentsCount} emergency dispatch(es)`
                : 'Violations routed to your zone'
            }
            icon={ShieldAlert}
            accent="navy"
            onClick={() => navigate('/dashboard/office/assigned')}
          />
          <StatCard
            label="Pending Reviews"
            value={metrics.pendingReviews + pendingEmergencyOffers}
            subtext={
              pendingEmergencyOffers > 0
                ? `${metrics.pendingReviews} evidence review(s) • ${pendingEmergencyOffers} emergency offer(s)`
                : 'Awaiting evidence inspection'
            }
            icon={Clock}
            accent="amber"
            onClick={() => navigate('/dashboard/office/pending')}
          />
          <StatCard
            label="Approved Today"
            value={metrics.approvedToday}
            subtext="Verified & forwarded to E-Challan"
            icon={CheckCircle2}
            accent="emerald"
            onClick={() => navigate('/dashboard/office/approved')}
          />
          <StatCard
            label="Rejected Cases"
            value={metrics.rejectedCases}
            subtext="Dismissed with recorded rationale"
            icon={XCircle}
            accent="slate"
            onClick={() => navigate('/dashboard/office/rejected')}
          />
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#101B2D]">
                {tLabel('Recently Processed Cases')}
              </h2>
              <p className="text-xs text-[#64748B]">
                {tLabel('Click any row to open the full inspection drawer')}
              </p>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate('/dashboard/office/assigned')}
            >
              {tLabel('View All Assigned')}
            </Button>
          </div>

          <DataTable
            rows={recentlyProcessed.slice(0, 6)}
            paginate={false}
            onRowClick={(v) => setSelectedViolationDetails(v)}
            columns={[
              {
                key: 'id',
                label: 'Violation ID',
                render: (v) => <span className="font-mono text-xs font-semibold text-[#101B2D]">{v.id}</span>,
              },
              {
                key: 'registrationNumber',
                label: 'Vehicle Plate',
                render: (v) => <span className="font-mono text-xs">{v.registrationNumber}</span>,
              },
              { key: 'violationType', label: 'Violation Type' },
              {
                key: 'reviewedAt',
                label: 'Processed At',
                render: (v) => <span className="font-mono text-xs">{v.reviewedAt}</span>,
              },
              {
                key: 'reviewStatus',
                label: 'Decision',
                render: (v) => <StatusBadge status={v.reviewStatus} />,
              },
              {
                key: 'actions',
                label: 'Details',
                render: (v) => (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation()
                      setSelectedViolationDetails(v)
                    }}
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    Inspect
                  </Button>
                ),
              },
            ]}
          />
        </div>
      </div>
    )
  }

  const renderSearchHeader = (title, subtitle) => (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-[#101B2D]">{title}</h1>
        <p className="text-sm text-slate-600">{subtitle}</p>
      </div>
      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <InputField
          id="officer-search-input"
          placeholder="Search by Violation ID, Vehicle Plate, Violation Type, or Location..."
          leftIcon={Search}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
      </div>
    </div>
  )

  const renderChallansSection = () => {
    const q = challanSearch.trim().toLowerCase()
    const filteredChallans = (officerData?.issuedChallans || []).filter((c) => {
      const matchesStatus =
        challanStatusFilter === 'all' || c.status === challanStatusFilter
      const matchesSearch =
        !q ||
        String(c.challanNumber || '').toLowerCase().includes(q) ||
        String(c.challanId || c.id || '').toLowerCase().includes(q) ||
        String(c.violationId || '').toLowerCase().includes(q) ||
        String(c.registrationNumber || '').toLowerCase().includes(q) ||
        String(c.violationType || '').toLowerCase().includes(q) ||
        String(c.location || '').toLowerCase().includes(q)
      return matchesStatus && matchesSearch
    })

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-[#101B2D]">
              Issued Challans (Read-Only Tracking)
            </h1>
            <p className="text-sm text-slate-600">
              Track E-Challans linked to your assigned or reviewed violation cases,
              inspect evidence, and check citizen payment status.
            </p>
          </div>
          <Badge variant="neutral">
            <Lock className="h-3 w-3" aria-hidden="true" />
            Read-Only Officer View
          </Badge>
        </div>

        <Alert variant="info" title="Role Separation Policy — Read-Only Challan Access">
          Traffic Officers can inspect challans, linked violation evidence, and
          payment status for their cases, but cannot mark challans as Paid, edit
          fine amounts, modify payment records, or cancel/delete challans.
        </Alert>

        <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-12">
          <div className="sm:col-span-8">
            <InputField
              id="officer-challan-search"
              placeholder="Search by Challan Number, Violation ID, Vehicle Plate, or Offense..."
              leftIcon={Search}
              value={challanSearch}
              onChange={(e) => setChallanSearch(e.target.value)}
            />
          </div>
          <div className="sm:col-span-4">
            <select
              id="officer-challan-status-filter"
              name="challanStatusFilter"
              aria-label="Filter issued challans by status"
              value={challanStatusFilter}
              onChange={(e) => setChallanStatusFilter(e.target.value)}
              className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-[#101B2D] focus:outline-none"
            >
              <option value="all">All Challan Statuses</option>
              {CHALLAN_STATUSES.map((st) => (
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
          onRetry={loadOfficerData}
          rows={filteredChallans}
          rowKey="challanId"
          emptyTitle="No linked E-Challans found"
          emptyDescription="Approved violations assigned to or reviewed by you appear here automatically."
          columns={[
            {
              key: 'challanNumber',
              label: 'Challan Number',
              render: (c) => (
                <span className="font-mono text-xs font-semibold text-[#101B2D]">
                  {c.challanNumber}
                </span>
              ),
            },
            {
              key: 'registrationNumber',
              label: 'Vehicle Reg. No.',
              render: (c) => (
                <span className="font-mono text-xs font-semibold">
                  {c.registrationNumber}
                </span>
              ),
            },
            {
              key: 'violationId',
              label: 'Violation ID',
              render: (c) => (
                <span className="font-mono text-xs">{c.violationId}</span>
              ),
            },
            { key: 'violationType', label: 'Violation Type' },
            {
              key: 'fineAmount',
              label: 'Fine Amount',
              render: (c) => (
                <span className="font-semibold">
                  ₹{Number(c.fineAmount || 0).toLocaleString('en-IN')}
                </span>
              ),
            },
            {
              key: 'issuedAt',
              label: 'Issue Date',
              render: (c) => (
                <span className="font-mono text-xs">{c.issuedAt}</span>
              ),
            },
            {
              key: 'status',
              label: 'Current Status',
              render: (c) => <StatusBadge status={c.status} />,
            },
            {
              key: 'paymentStatus',
              label: 'Payment Status',
              render: (c) => <StatusBadge status={c.paymentStatus} />,
            },
            {
              key: 'actions',
              label: 'Actions',
              render: (c) => (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setSelectedChallanDetails(c)}
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  Details &amp; Evidence
                </Button>
              ),
            },
          ]}
        />
      </div>
    )
  }

  const renderReportViolationSection = () => {
    const selectedType =
      activeViolationTypes.find((t) => t.typeId === reportForm.violationTypeId) ||
      activeViolationTypes[0] ||
      null

    return (
      <div className="space-y-6 max-w-5xl">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#101B2D]">
              Manual Traffic Violation Report
            </h1>
            <p className="text-sm text-slate-600">
              Submit a manual field violation report for an existing{' '}
              <strong>Verified</strong> vehicle. Detection source is recorded as{' '}
              <code>Manual Report</code> without AI confidence scores.
            </p>
          </div>
          <Badge variant="navy">Manual Report Mode</Badge>
        </div>

        {reportSubmitBanner && (
          <Alert variant={reportSubmitBanner.type} title={reportSubmitBanner.title}>
            {reportSubmitBanner.message}
          </Alert>
        )}

        <form onSubmit={handleReportSubmit} noValidate className="space-y-6">
          {/* Section A: Vehicle Information */}
          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-[#101B2D]">
                A. Verified Vehicle Selection
              </h2>
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500">
                  Only Verified vehicles are eligible
                </span>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setAnprOpen(true)}
                >
                  <ScanLine className="h-3.5 w-3.5 text-[#20C6D7]" aria-hidden="true" />
                  ANPR Scan / Lookup
                </Button>
              </div>
            </div>

            <InputField
              id="report-vehicle-search"
              label="Search Vehicle Registration Number"
              placeholder="Search by vehicle registration number..."
              leftIcon={Search}
              value={reportVehicleSearch}
              onChange={(e) => setReportVehicleSearch(e.target.value)}
            />

            {reportFieldErrors.vehicleId && (
              <p className="text-xs font-medium text-red-600">
                {reportFieldErrors.vehicleId}
              </p>
            )}

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {reportVehicleMatches.slice(0, 6).map((veh) => {
                const isVerified = veh.status === 'Verified'
                const isSelected = selectedReportVehicle?.vehicleId === veh.vehicleId
                return (
                  <button
                    key={veh.vehicleId}
                    type="button"
                    disabled={!isVerified}
                    onClick={() => {
                      setSelectedReportVehicle(veh)
                      if (reportFieldErrors.vehicleId) {
                        setReportFieldErrors((prev) => ({ ...prev, vehicleId: '' }))
                      }
                    }}
                    className={`flex items-start justify-between gap-2 rounded-md border p-3 text-left transition-colors ${isSelected
                      ? 'border-[#101B2D] bg-[#101B2D]/5 ring-1 ring-[#101B2D]'
                      : isVerified
                        ? 'border-slate-200 bg-white hover:border-slate-400 cursor-pointer'
                        : 'border-slate-200 bg-slate-50 opacity-65 cursor-not-allowed'
                      }`}
                  >
                    <div className="space-y-0.5">
                      <p className="font-mono text-xs font-bold text-[#101B2D]">
                        {veh.registrationNumber}
                      </p>
                      <p className="text-xs text-slate-700">
                        {veh.manufacturer} {veh.model} ({veh.vehicleType})
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Owner: {veh.ownerName}
                      </p>
                    </div>
                    <StatusBadge status={veh.status} />
                  </button>
                )
              })}
            </div>

            {selectedReportVehicle && (
              <div className="rounded-md border border-emerald-200 bg-emerald-50/70 p-4 text-xs space-y-1">
                <p className="font-semibold text-emerald-950">
                  Selected Vehicle: {selectedReportVehicle.registrationNumber} (
                  {selectedReportVehicle.vehicleId})
                </p>
                <p className="text-emerald-900">
                  {selectedReportVehicle.manufacturer} {selectedReportVehicle.model} •{' '}
                  {selectedReportVehicle.color} • {selectedReportVehicle.fuelType}
                </p>
                <p className="text-emerald-900">
                  Linked Owner: <strong>{selectedReportVehicle.ownerName}</strong> (
                  {selectedReportVehicle.ownerPhone || selectedReportVehicle.ownerEmail})
                </p>
              </div>
            )}
          </div>

          {/* Section B: Violation Information */}
          <div className="clay-card p-5 space-y-4">
            <h2 className="border-b border-slate-100 pb-3 text-sm font-semibold uppercase tracking-wider text-[#101B2D]">
              B. Violation Details
            </h2>

            {activeViolationTypes.length === 0 && (
              <Alert variant="warning" title="No Active Violation Categories Configured">
                An Administrator must create at least one Active Violation Category in
                Admin Portal → Violation Categories before manual reports can be
                submitted.
              </Alert>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="sm:col-span-1 space-y-1.5">
                <label
                  htmlFor="report-vt-select"
                  className="block text-sm font-medium text-slate-800"
                >
                  Violation Category <span className="text-red-600">*</span>
                </label>
                <select
                  id="report-vt-select"
                  value={reportForm.violationTypeId}
                  onChange={(e) =>
                    setReportForm((prev) => ({
                      ...prev,
                      violationTypeId: e.target.value,
                    }))
                  }
                  className="h-[42px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#101B2D] focus:outline-none"
                >
                  {activeViolationTypes.map((vt) => (
                    <option key={vt.typeId} value={vt.typeId}>
                      {vt.name} (Demo Fine: ₹{vt.defaultFineAmount})
                    </option>
                  ))}
                </select>
                {reportFieldErrors.violationTypeId && (
                  <p className="text-xs font-medium text-red-600">
                    {reportFieldErrors.violationTypeId}
                  </p>
                )}
              </div>

              <InputField
                id="report-date"
                type="date"
                label="Violation Date"
                required
                value={reportForm.violationDate}
                onChange={(e) =>
                  setReportForm((prev) => ({ ...prev, violationDate: e.target.value }))
                }
                error={reportFieldErrors.violationDate}
              />

              <InputField
                id="report-time"
                type="time"
                label="Violation Time"
                required
                value={reportForm.violationTime}
                onChange={(e) =>
                  setReportForm((prev) => ({ ...prev, violationTime: e.target.value }))
                }
                error={reportFieldErrors.violationTime}
              />
            </div>

            <InputField
              id="report-location"
              label="Location / Intersection"
              placeholder="e.g., MG Road & Camp Junction, Lane 2"
              required
              value={reportForm.location}
              onChange={(e) =>
                setReportForm((prev) => ({ ...prev, location: e.target.value }))
              }
              error={reportFieldErrors.location}
            />

            <div className="space-y-2 rounded-md border border-slate-200 bg-[#F5F7FA] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#101B2D]">
                  Optional GPS Coordinates (For Corridor Hotspot Mapping)
                </p>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleCaptureDeviceGps}
                >
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  Use Device GPS
                </Button>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <InputField
                  id="report-latitude"
                  type="number"
                  step="0.000001"
                  label="Latitude (-90 to 90)"
                  placeholder="e.g., 22.7204"
                  value={reportForm.latitude}
                  onChange={(e) =>
                    setReportForm((prev) => ({ ...prev, latitude: e.target.value }))
                  }
                  error={reportFieldErrors.latitude}
                />
                <InputField
                  id="report-longitude"
                  type="number"
                  step="0.000001"
                  label="Longitude (-180 to 180)"
                  placeholder="e.g., 88.4807"
                  value={reportForm.longitude}
                  onChange={(e) =>
                    setReportForm((prev) => ({ ...prev, longitude: e.target.value }))
                  }
                  error={reportFieldErrors.longitude}
                />
              </div>
              {gpsStatus && <p className="text-xs text-slate-600">{gpsStatus}</p>}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="report-description"
                className="block text-sm font-medium text-slate-800"
              >
                Violation Description <span className="text-red-600">*</span>
              </label>
              <textarea
                id="report-description"
                rows={3}
                value={reportForm.description}
                onChange={(e) =>
                  setReportForm((prev) => ({ ...prev, description: e.target.value }))
                }
                placeholder="Describe the observed violation, traffic conditions, and lane details..."
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#101B2D] focus:outline-none"
              />
              {reportFieldErrors.description && (
                <p className="text-xs font-medium text-red-600">
                  {reportFieldErrors.description}
                </p>
              )}
            </div>
          </div>

          {/* Section C: Evidence */}
          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
            <h2 className="border-b border-slate-100 pb-3 text-sm font-semibold uppercase tracking-wider text-[#101B2D]">
              C. Evidence Attachment
            </h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="report-evidence-type"
                  className="block text-sm font-medium text-slate-800"
                >
                  Evidence Type <span className="text-red-600">*</span>
                </label>
                <select
                  id="report-evidence-type"
                  value={reportForm.evidenceType}
                  onChange={(e) =>
                    setReportForm((prev) => ({
                      ...prev,
                      evidenceType: e.target.value,
                    }))
                  }
                  className="h-[42px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#101B2D] focus:outline-none"
                >
                  {EVIDENCE_TYPES.map((et) => (
                    <option key={et} value={et}>
                      {et}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="rounded-md border border-dashed border-slate-300 bg-[#F5F7FA] p-4 space-y-2">
              <label
                htmlFor="report-image-upload"
                className="inline-flex items-center gap-2 text-xs font-semibold text-[#101B2D] cursor-pointer"
              >
                <Upload className="h-4 w-4 text-[#F5A623]" aria-hidden="true" />
                <span>Optional Local Evidence Image (JPG, PNG, WEBP • max 5 MB)</span>
              </label>
              <input
                id="report-image-upload"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleLocalEvidenceChange}
                className="block w-full text-xs text-slate-600 file:mr-3 file:rounded file:border file:border-slate-300 file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-[#101B2D]"
              />
              <p className="text-[11px] text-slate-500">
                {evidenceStorageService.getStoragePolicyNotice()}
              </p>
              {uploadError && (
                <p className="text-xs font-medium text-red-600">{uploadError}</p>
              )}
              {uploadedEvidence && (
                <p className="text-xs font-medium text-amber-800">
                  Temporary browser preview only (not uploaded to cloud storage):{' '}
                  {uploadedEvidence.fileName} (
                  {Math.round(uploadedEvidence.fileSizeBytes / 1024)} KB)
                </p>
              )}
            </div>

            {uploadedEvidence?.previewUrl && (
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-slate-600 flex items-center gap-1.5">
                  <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                  Temporary Local Preview
                </p>
                <div className="overflow-hidden rounded-md border border-slate-200 bg-slate-900">
                  <img
                    src={uploadedEvidence.previewUrl}
                    alt="Violation evidence preview"
                    className="w-full max-h-60 object-contain mx-auto block"
                  />
                </div>
              </div>
            )}

            <InputField
              id="report-optional-notes"
              label="Optional Additional Notes"
              placeholder="Any supplemental field observation..."
              value={reportForm.optionalNotes}
              onChange={(e) =>
                setReportForm((prev) => ({ ...prev, optionalNotes: e.target.value }))
              }
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-500">
              Submitting officer: <strong>{officerData?.officerProfile?.name}</strong> (
              {officerData?.officerProfile?.id}) • Configured snapshot fine:{' '}
              <strong>₹{selectedType?.defaultFineAmount ?? 0}</strong>
            </p>
            <Button
              type="submit"
              variant="primary"
              size="lg"
              disabled={isSubmittingReport || !selectedType}
            >
              <FilePlus2 className="h-4 w-4 text-[#F5A623]" aria-hidden="true" />
              {isSubmittingReport ? 'Submitting Report...' : 'Submit Manual Violation Report'}
            </Button>
          </div>
        </form>
      </div>
    )
  }

  const handleApproveVehicle = async (vehicle) => {
    if (!vehicle?.vehicleId || vehicleActionBusyId) return
    setVehicleActionBusyId(vehicle.vehicleId)
    const res = await dashboardDataService.approveVehicle(vehicle.vehicleId, user)
    setVehicleActionBusyId('')
    if (!res.success) {
      pushToast({
        type: 'error',
        title: 'Vehicle Verification Failed',
        message: res.error || 'Unable to verify vehicle registration.',
      })
      return
    }
    pushToast({
      type: 'success',
      title: 'Vehicle Verified',
      message: res.message,
    })
    loadOfficerData()
  }

  const handleConfirmRejectVehicle = async (e) => {
    e.preventDefault()
    if (!rejectVehicleTarget?.vehicleId || vehicleActionBusyId) return
    const cleanReason = rejectVehicleReason.trim()
    if (cleanReason.length < 5) {
      pushToast({
        type: 'warning',
        title: 'Rejection Reason Required',
        message: 'Please provide a rejection reason of at least 5 characters.',
      })
      return
    }
    setVehicleActionBusyId(rejectVehicleTarget.vehicleId)
    const res = await dashboardDataService.rejectVehicle(
      rejectVehicleTarget.vehicleId,
      cleanReason,
      user
    )
    setVehicleActionBusyId('')
    if (!res.success) {
      pushToast({
        type: 'error',
        title: 'Rejection Failed',
        message: res.error || 'Unable to reject vehicle registration.',
      })
      return
    }
    pushToast({
      type: 'info',
      title: 'Vehicle Marked Rejected',
      message: res.message,
    })
    setRejectVehicleTarget(null)
    setRejectVehicleReason('')
    loadOfficerData()
  }

  const renderVehicleLookupSection = () => (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#101B2D]">Vehicle Lookup &amp; Verification</h1>
          <p className="text-sm text-slate-600">
            Search registered vehicles by registration number to inspect details and
            approve or reject pending vehicle registrations.
          </p>
        </div>
        <Badge variant="info">
          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
          Officer Verification Access
        </Badge>
      </div>

      <Alert variant="info" title="Vehicle Verification Permissions">
        Traffic Officers may inspect vehicle records and approve or reject registrations with{' '}
        <strong>Pending Verification</strong> status. Only Administrators may edit core
        registration fields or suspend verified vehicles.
      </Alert>

      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <InputField
          id="officer-vehicle-lookup-input"
          label="Search by Vehicle Registration Number"
          placeholder="Enter vehicle registration number..."
          leftIcon={Search}
          value={vehicleQuery}
          onChange={(e) => setVehicleQuery(e.target.value)}
          hint="Spaces and hyphens are normalized automatically for lookup."
        />
      </div>

      <DataTable
        loading={vehicleLookupLoading}
        error={vehicleLookupError}
        onRetry={loadOfficerData}
        rows={vehicleResults}
        emptyTitle="No matching vehicles found"
        emptyDescription="Verify the registration number and try again."
        columns={[
          {
            key: 'vehicleId',
            label: 'Vehicle ID',
            render: (v) => (
              <span className="font-mono text-xs font-semibold">{v.vehicleId}</span>
            ),
          },
          {
            key: 'registrationNumber',
            label: 'Registration Number',
            render: (v) => (
              <div>
                <p className="font-mono text-xs font-semibold text-[#101B2D]">
                  {v.registrationNumber}
                </p>
                <p className="font-mono text-[10px] text-slate-400">
                  {v.normalizedRegistrationNumber}
                </p>
              </div>
            ),
          },
          {
            key: 'makeModel',
            label: 'Vehicle',
            render: (v) => (
              <div>
                <p className="font-medium text-[#101B2D]">
                  {v.manufacturer} {v.model}
                </p>
                <p className="text-xs text-slate-500">
                  {v.vehicleType} • {v.color}
                </p>
              </div>
            ),
          },
          {
            key: 'status',
            label: 'Registration Status',
            render: (v) => <StatusBadge status={v.status} />,
          },
          {
            key: 'ownerName',
            label: 'Linked Owner (Authorized)',
            render: (v) => (
              <div>
                <p className="text-xs font-semibold text-[#101B2D]">{v.ownerName}</p>
                <p className="text-[11px] text-slate-500">{v.ownerPhone || v.ownerEmail}</p>
              </div>
            ),
          },
          {
            key: 'actions',
            label: 'Actions',
            render: (v) => (
              <div className="flex flex-wrap items-center gap-1.5">
                {v.status === 'Pending Verification' && (
                  <>
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={vehicleActionBusyId === v.vehicleId}
                      onClick={() => handleApproveVehicle(v)}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      {vehicleActionBusyId === v.vehicleId ? 'Saving...' : 'Approve'}
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={vehicleActionBusyId === v.vehicleId}
                      onClick={() => {
                        setRejectVehicleTarget(v)
                        setRejectVehicleReason('')
                      }}
                    >
                      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      Reject
                    </Button>
                  </>
                )}
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setSelectedVehicleDetails(v)}
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  View Details
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setQrBadgeTarget({
                      kind: 'vehicle',
                      recordId: v.vehicleId,
                      displayTitle: `Vehicle QR — ${v.registrationNumber}`,
                      subtitle: `${v.manufacturer} ${v.model} (${v.status})`,
                    })
                  }
                >
                  <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                  QR
                </Button>
              </div>
            ),
          },
        ]}
      />
    </div>
  )

  const renderAnalyticsSection = () => {
    const kpis = officerAnalytics?.kpis || {
      assignedCases: 0,
      reviewedCases: 0,
      approvedCases: 0,
      rejectedCases: 0,
      pendingReviews: 0,
      averageReviewTimeLabel: 'N/A',
      challansGenerated: 0,
    }
    const dailyActivity = officerAnalytics?.dailyReviewActivity || []
    const maxDaily = Math.max(1, ...dailyActivity.map((d) => d.total || 0))
    const approvalDist = officerAnalytics?.approvalDistribution || []
    const typesHandled = officerAnalytics?.violationTypesHandled || []
    const maxTypeCount = Math.max(1, ...typesHandled.map((t) => t.count || 0))
    const turnaround = officerAnalytics?.turnaroundRecords || []
    const maxTurnaroundMin = Math.max(1, ...turnaround.map((r) => r.minutes || 0))
    const benchmark = officerAnalytics?.departmentalAggregateBenchmark

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#101B2D]">
              Officer Performance Analytics
            </h1>
            <p className="text-sm text-slate-600">
              Operational statistics scoped exclusively to your assigned and
              reviewed violation cases ({officerAnalytics?.officerProfile?.id}).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              id="officer-analytics-time-range"
              name="analyticsTimeRange"
              aria-label="Officer analytics time range"
              value={analyticsTimeRange}
              onChange={(e) => setAnalyticsTimeRange(e.target.value)}
              className="h-9 rounded-md border border-slate-300 bg-white px-3 text-xs text-slate-800 focus:border-[#101B2D] focus:outline-none"
            >
              <option value="all">All Available Dates</option>
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
              <option value="90d">Last 90 Days</option>
              <option value="year">This Year (2026)</option>
            </select>
            <Badge variant="neutral">
              <Lock className="h-3 w-3" aria-hidden="true" />
              Personal Officer Scope
            </Badge>
          </div>
        </div>

        <Alert variant="info" title="Privacy &amp; Sample-Size Policy">
          You can view only your own operational metrics. Other officers&apos;
          private performance records and individual rankings are never exposed.
        </Alert>

        {/* 7 Officer KPIs */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Assigned Cases"
            value={kpis.assignedCases}
            subtext="Routed or reviewed by you"
            icon={ShieldAlert}
            accent="navy"
          />
          <StatCard
            label="Reviewed Cases"
            value={kpis.reviewedCases}
            subtext={`${kpis.approvedCases} approved • ${kpis.rejectedCases} rejected`}
            icon={ClipboardCheck}
            accent="emerald"
          />
          <StatCard
            label="Pending Reviews"
            value={kpis.pendingReviews}
            subtext="Awaiting your verification"
            icon={Clock}
            accent="amber"
          />
          <StatCard
            label="Avg. Review Time"
            value={kpis.averageReviewTimeLabel}
            subtext="From case creation to review"
            icon={Timer}
            accent="slate"
          />
          <StatCard
            label="Approved Cases"
            value={kpis.approvedCases}
            icon={CheckCircle2}
            accent="emerald"
          />
          <StatCard
            label="Rejected Cases"
            value={kpis.rejectedCases}
            icon={XCircle}
            accent="slate"
          />
          <StatCard
            label="Challans Generated"
            value={kpis.challansGenerated}
            subtext="From your approved cases"
            icon={FileText}
            accent="navy"
          />
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Daily Review Activity */}
          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-[#101B2D]">
                  Daily Review Activity
                </h2>
                <p className="text-xs text-slate-500">
                  Grouped by <span className="font-mono">reviewedAt</span> date
                </p>
              </div>
              <div className="flex items-center gap-3 text-[11px]">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-xs bg-emerald-600" /> Approved
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-xs bg-red-600" /> Rejected
                </span>
              </div>
            </div>

            {dailyActivity.length === 0 ? (
              <div className="rounded border border-dashed border-slate-200 bg-[#F5F7FA] p-6 text-center text-xs text-slate-500">
                No completed reviews in the selected time range.
              </div>
            ) : (
              <div className="flex items-end gap-3 border-t border-slate-100 pt-6 h-44">
                {dailyActivity.map((day) => {
                  const apprH =
                    day.approved > 0
                      ? Math.max(10, Math.round((day.approved / maxDaily) * 100))
                      : 0
                  const rejH =
                    day.rejected > 0
                      ? Math.max(10, Math.round((day.rejected / maxDaily) * 100))
                      : 0
                  return (
                    <div
                      key={day.date}
                      className="flex-1 h-full flex flex-col items-center justify-end gap-1.5"
                    >
                      <div className="flex h-28 w-full items-end justify-center gap-1">
                        <div
                          style={{ height: `${apprH}%` }}
                          className="w-3 rounded-t bg-emerald-600"
                          title={`${day.date} Approved: ${day.approved}`}
                        />
                        <div
                          style={{ height: `${rejH}%` }}
                          className="w-3 rounded-t bg-red-600"
                          title={`${day.date} Rejected: ${day.rejected}`}
                        />
                      </div>
                      <span className="font-mono text-[10px] text-slate-600">
                        {day.label}
                      </span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Approval vs Rejection Distribution & Violation Types Handled */}
          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-5">
            <div className="space-y-3">
              <h2 className="text-sm font-semibold text-[#101B2D]">
                Approval vs. Rejection Distribution
              </h2>
              <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
                {approvalDist.map((item) =>
                  item.percentage > 0 ? (
                    <div
                      key={item.label}
                      style={{ width: `${item.percentage}%` }}
                      className={item.color}
                    />
                  ) : null
                )}
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {approvalDist.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between rounded border border-slate-200 bg-[#F5F7FA] px-3 py-2 text-xs"
                  >
                    <span className="flex items-center gap-1.5 font-medium">
                      <span className={`h-2.5 w-2.5 rounded-full ${item.color}`} />
                      {item.label}
                    </span>
                    <span className="font-mono font-semibold text-[#101B2D]">
                      {item.count} ({item.percentage}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="border-t border-slate-100 pt-4 space-y-2.5">
              <h2 className="text-sm font-semibold text-[#101B2D]">
                Violation Types Handled
              </h2>
              {typesHandled.length === 0 ? (
                <p className="text-xs text-slate-500">No assigned violations.</p>
              ) : (
                <div className="space-y-2">
                  {typesHandled.map((t) => (
                    <div key={t.name} className="space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span className="font-medium text-slate-700">{t.name}</span>
                        <span className="font-mono font-semibold text-[#101B2D]">
                          {t.count} ({t.percentage}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          style={{
                            width: `${Math.max(
                              8,
                              Math.round((t.count / maxTypeCount) * 100)
                            )}%`,
                          }}
                          className="h-full rounded-full bg-[#101B2D]"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Review Turnaround Time & Privacy-Safe Aggregate Baseline */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#101B2D]">
                Review Turnaround Time (Per Reviewed Case)
              </h2>
              <p className="text-xs text-slate-500">
                Elapsed time from case creation to review completion
              </p>
            </div>
            {benchmark && (
              <div className="rounded border border-slate-200 bg-[#F5F7FA] px-3 py-1.5 text-xs">
                Departmental Aggregate Avg:{' '}
                <strong>{benchmark.averageReviewTimeLabel}</strong> (n=
                {benchmark.totalReviewedSampleSize} reviewed cases)
              </div>
            )}
          </div>

          {turnaround.length === 0 ? (
            <p className="text-xs text-slate-500">
              No reviewed cases with complete timestamps in this window.
            </p>
          ) : (
            <div className="space-y-2.5">
              {turnaround.map((rec) => {
                const widthPct = Math.max(
                  6,
                  Math.round((rec.minutes / maxTurnaroundMin) * 100)
                )
                return (
                  <div
                    key={rec.violationId}
                    className="grid grid-cols-1 gap-2 sm:grid-cols-12 items-center text-xs"
                  >
                    <div className="sm:col-span-4 flex items-center gap-2">
                      <span className="font-mono font-semibold text-[#101B2D]">
                        {rec.violationId}
                      </span>
                      <StatusBadge status={rec.reviewStatus} />
                    </div>
                    <div className="sm:col-span-6">
                      <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          style={{ width: `${widthPct}%` }}
                          className="h-full rounded-full bg-[#F5A623]"
                        />
                      </div>
                    </div>
                    <div className="sm:col-span-2 text-right font-mono font-semibold text-[#101B2D]">
                      {rec.durationLabel}
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {benchmark?.sampleSizeNote && (
            <p className="text-[11px] text-slate-500 border-t border-slate-100 pt-3">
              {benchmark.sampleSizeNote}
            </p>
          )}
        </div>
      </div>
    )
  }

  const renderProfileSection = () => {
    const profile = officerData?.officerProfile
    return (
      <div className="space-y-5 max-w-3xl">
        <div>
          <h1 className="text-xl font-bold text-[#101B2D]">Officer Profile</h1>
          <p className="text-sm text-slate-600">
            Demonstration officer identity and assigned patrol jurisdiction.
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h2 className="text-lg font-semibold text-[#101B2D]">
                {profile?.name || user?.fullName}
              </h2>
              <p className="text-xs text-slate-500">{user?.email}</p>
            </div>
            <StatusBadge status={profile?.status || 'Active'} />
          </div>

          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-sm">
            <div>
              <dt className="text-xs font-medium text-slate-500">Officer UID / Employee ID</dt>
              <dd className="mt-1 font-mono font-semibold text-[#101B2D]">
                {user?.employeeId || profile?.id || 'OFF-204'}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">RBAC Role &amp; Designation</dt>
              <dd className="mt-1 font-semibold text-[#101B2D]">
                {user?.staffRoleLabel || 'Traffic Police Officer'} — {user?.designation || 'Official'}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">Department</dt>
              <dd className="mt-1 font-medium text-slate-800">
                {user?.department || 'Traffic Enforcement'}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">Badge Number</dt>
              <dd className="mt-1 font-mono font-semibold text-[#101B2D]">
                {profile?.badgeNumber || 'TRF-MTR-204'}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">Assigned Zone</dt>
              <dd className="mt-1 font-medium text-slate-800">
                {profile?.assignedZone}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">Duty Shift</dt>
              <dd className="mt-1 font-medium text-slate-800">{profile?.shift}</dd>
            </div>
          </dl>

          <Alert variant="info" title="Authorized Role Policy">
            Officer profile details and zone assignments are managed centrally by
            authorized Administrators. Role upgrades cannot be performed from the client.
          </Alert>
        </div>
      </div>
    )
  }

  return (
    <DashboardLayout
      portalLabel="Official Portal"
      currentSectionLabel={SECTION_TITLES[activeSection]}
      navItems={navItems}
      profilePath="/dashboard/office/profile"
      notificationRefreshToken={refreshTick}
    >
      {actionBanner && (
        <Alert variant={actionBanner.type} title={actionBanner.title}>
          <div className="flex items-start justify-between gap-3">
            <span>{actionBanner.message}</span>
            <button
              type="button"
              onClick={() => setActionBanner(null)}
              aria-label="Dismiss alert"
              className="shrink-0 rounded p-0.5 text-xs font-bold opacity-70 hover:opacity-100 cursor-pointer"
            >
              ×
            </button>
          </div>
        </Alert>
      )}

      {user?.uid && (
        <PersistentNotificationCenter
          userId={user.uid}
          role={user?.role || 'officer'}
          enableSoundControls={true}
          collapsible={true}
          collapsed={isNotifCollapsed}
          onToggleCollapse={(nextCollapsed) => setNotifOverride(nextCollapsed)}
          onBroadcastsChange={setCitizenBroadcastAlerts}
          onNavigate={(path) => navigate(path)}
        />
      )}

      <SectionErrorBoundary
        key={activeSection}
        sectionTitle={SECTION_TITLES[activeSection]}
        onRetry={loadOfficerData}
        onReturnOverview={() => navigate('/dashboard/office')}
      >
        {activeSection === 'overview' && renderOverview()}
        {activeSection === 'traffic-map' && (
          <Suspense
            fallback={
              <div className="rounded-xl border border-[#DDE5F0] bg-[#0B1220] p-10 text-center text-sm text-slate-300">
                Loading Interactive Live Traffic Map...
              </div>
            }
          >
            <LiveTrafficMap
              junctions={officerJunctions}
              incidents={officerIncidents}
              emergencies={officerEmergencies}
              violations={officerData?.assignedViolations || []}
            />
          </Suspense>
        )}
        {activeSection === 'digital-twin' && (
          <Suspense
            fallback={
              <div className="rounded-xl border border-[#DDE5F0] bg-[#0B1220] p-10 text-center text-sm text-slate-300">
                Initializing 3D Smart City Digital Twin engine...
              </div>
            }
          >
            <SmartCityDigitalTwin
              junctions={officerJunctions}
              incidents={officerIncidents}
              emergencies={officerEmergencies}
            />
          </Suspense>
        )}
        {activeSection === 'report-violation' && renderReportViolationSection()}

        {activeSection === 'assigned' && (
          <div className="space-y-5">
            {renderSearchHeader(
              'Assigned Violations',
              'All violation captures routed to your jurisdiction, including pending and processed items.'
            )}
            {renderReviewQueueCards(
              officerData?.assignedViolations || [],
              'No assigned violations match your search',
              'Clear the search filter to inspect all assigned cases.'
            )}
          </div>
        )}

        {activeSection === 'pending' && (
          <div className="space-y-5">
            <PageHeader
              eyebrow="Evidence Review Workspace"
              title="Pending Violation Reviews"
              description="Inspect captured evidence, verify vehicle metadata, record internal vs citizen-visible notes, and finalize approvals or rejections."
            />
            {pendingEmergencyOfferItems.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-[#101B2D]">
                      Pending Emergency Dispatch Offers ({pendingEmergencyOfferItems.length})
                    </h2>
                    <p className="text-xs text-slate-600">
                      These emergency assignments are awaiting your acknowledgement in Emergency Dispatch.
                    </p>
                  </div>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => navigate('/dashboard/office/emergency-dispatch')}
                  >
                    <Radio className="h-4 w-4" aria-hidden="true" />
                    Open Emergency Dispatch
                  </Button>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {pendingEmergencyOfferItems.map((offer) => (
                    <div
                      key={offer.assignmentId || offer.id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-amber-200 bg-white px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-[#101B2D]">
                          {offer.incidentId || offer.assignmentId} {offer.category ? `• ${offer.category}` : ''}
                        </p>
                        <p className="truncate text-[11px] text-slate-600">
                          {offer.location || offer.address || 'Assigned emergency location'} • {offer.priority || offer.status}
                        </p>
                      </div>
                      <StatusBadge status={offer.status} />
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div className="clay-card p-4">
              <InputField
                id="officer-pending-search"
                placeholder="Filter pending review queue by Violation ID, Plate, Offense, or Location..."
                leftIcon={Search}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <OfficerEvidenceWorkspace
              violations={filterBySearch(officerData?.pendingReviews || [])}
              officerId={officerData?.officerProfile?.id}
              loading={loading}
              error={error}
              onRetry={loadOfficerData}
              isMutating={isMutating}
              onMarkUnderReview={handleMarkUnderReview}
              onApprove={handleApproveViolation}
              onReject={handleRejectViolation}
              onInspectFullModal={(record) => setSelectedViolationDetails(record)}
              emptyTitle="All pending reviews cleared"
              emptyDescription="Every violation assigned to your queue has been reviewed."
            />
          </div>
        )}

        {activeSection === 'approved' && (
          <div className="space-y-5">
            {renderSearchHeader(
              'Approved Cases',
              'Verified violations that generated digital E-Challan records.'
            )}
            {renderReviewQueueCards(
              officerData?.approvedCases || [],
              'No approved cases match your filter',
              'Approved violations will appear here once verified.'
            )}
          </div>
        )}

        {activeSection === 'rejected' && (
          <div className="space-y-5">
            {renderSearchHeader(
              'Rejected Cases',
              'Dismissed captures with recorded officer rejection rationale.'
            )}
            {renderReviewQueueCards(
              officerData?.rejectedCases || [],
              'No rejected cases match your filter',
              'Rejected captures will appear here.'
            )}
          </div>
        )}

        {activeSection === 'challans' && renderChallansSection()}
        {activeSection === 'emergency-dispatch' && (
          <div className="space-y-6">
            {citizenBroadcastAlerts.length > 0 && (
              <div className="rounded-xl border-2 border-red-200 bg-red-50/70 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Siren className="h-5 w-5 text-red-600" aria-hidden="true" />
                    <div>
                      <h2 className="text-sm font-bold text-red-950">
                        Active Citizen Emergency Alerts ({citizenBroadcastAlerts.length})
                      </h2>
                      <p className="text-xs text-red-800">
                        Direct Citizen SOS quick-alerts awaiting acknowledgement by Traffic Command or Field Officers.
                      </p>
                    </div>
                  </div>
                </div>
                <div className="space-y-2">
                  {citizenBroadcastAlerts.map((alertItem) => {
                    const hasCoords =
                      typeof alertItem.latitude === 'number' &&
                      typeof alertItem.longitude === 'number'
                    const mapsHref = hasCoords
                      ? `https://www.google.com/maps?q=${alertItem.latitude},${alertItem.longitude}`
                      : ''
                    return (
                      <div
                        key={alertItem.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-white px-3.5 py-2.5"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="red">{alertItem.priority || 'Critical'}</Badge>
                            <span className="text-xs font-bold text-[#101B2D]">
                              {alertItem.category || 'Citizen Urgent Alert'}
                            </span>
                            <span className="font-mono text-[11px] text-slate-500">
                              {alertItem.broadcastAlertId}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 flex flex-wrap items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 text-red-600 shrink-0" aria-hidden="true" />
                            <span>{alertItem.locationLabel || 'Citizen Location'}</span>
                            <span className="text-slate-400">• {alertItem.timestamp}</span>
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {mapsHref && (
                            <a
                              href={mapsHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-[#101B2D] hover:bg-slate-100"
                            >
                              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                              Open GPS in Map
                            </a>
                          )}
                          <Button
                            variant="primary"
                            size="sm"
                            disabled={acknowledgingBroadcastId === alertItem.broadcastAlertId}
                            onClick={async () => {
                              setAcknowledgingBroadcastId(alertItem.broadcastAlertId)
                              acknowledgeSoundAlert(alertItem.id)
                              try {
                                await emergencyNotificationService.acknowledgeOfficerBroadcast(
                                  alertItem.broadcastAlertId,
                                  user.uid
                                )
                                pushToast({
                                  type: 'success',
                                  title: 'Citizen Alert Acknowledged',
                                  message: `Alert ${alertItem.broadcastAlertId} acknowledged and cleared from active queue.`,
                                })
                              } catch (err) {
                                pushToast({
                                  type: 'error',
                                  title: 'Acknowledgement Failed',
                                  message: err?.message || 'Unable to acknowledge alert.',
                                })
                              } finally {
                                setAcknowledgingBroadcastId('')
                              }
                            }}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            {acknowledgingBroadcastId === alertItem.broadcastAlertId
                              ? 'Updating...'
                              : 'Acknowledge Alert'}
                          </Button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
            {citizenBroadcastAlerts.length > 0 && (
              <div className="rounded-xl border-2 border-red-200 bg-red-50/70 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Siren className="h-5 w-5 text-red-600" aria-hidden="true" />
                    <div>
                      <h2 className="text-sm font-bold text-red-950">
                        Active Citizen Emergency Alerts ({citizenBroadcastAlerts.length})
                      </h2>
                      <p className="text-xs text-red-800">
                        Direct Citizen SOS quick-alerts awaiting acknowledgement by Traffic Command or Field Officers.
                      </p>
                    </div>
                  </div>
                </div>
                <div className="space-y-2">
                  {citizenBroadcastAlerts.map((alertItem) => {
                    const hasCoords =
                      typeof alertItem.latitude === 'number' &&
                      typeof alertItem.longitude === 'number'
                    const mapsHref = hasCoords
                      ? `https://www.google.com/maps?q=${alertItem.latitude},${alertItem.longitude}`
                      : ''
                    return (
                      <div
                        key={alertItem.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-white px-3.5 py-2.5"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="red">{alertItem.priority || 'Critical'}</Badge>
                            <span className="text-xs font-bold text-[#101B2D]">
                              {alertItem.category || 'Citizen Urgent Alert'}
                            </span>
                            <span className="font-mono text-[11px] text-slate-500">
                              {alertItem.broadcastAlertId}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 flex flex-wrap items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 text-red-600 shrink-0" aria-hidden="true" />
                            <span>{alertItem.locationLabel || 'Citizen Location'}</span>
                            <span className="text-slate-400">• {alertItem.timestamp}</span>
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {mapsHref && (
                            <a
                              href={mapsHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-[#101B2D] hover:bg-slate-100"
                            >
                              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                              Open GPS in Map
                            </a>
                          )}
                          <Button
                            variant="primary"
                            size="sm"
                            disabled={acknowledgingBroadcastId === alertItem.broadcastAlertId}
                            onClick={async () => {
                              setAcknowledgingBroadcastId(alertItem.broadcastAlertId)
                              acknowledgeSoundAlert(alertItem.id)
                              try {
                                await emergencyNotificationService.acknowledgeOfficerBroadcast(
                                  alertItem.broadcastAlertId,
                                  user.uid
                                )
                                pushToast({
                                  type: 'success',
                                  title: 'Citizen Alert Acknowledged',
                                  message: `Alert ${alertItem.broadcastAlertId} acknowledged and cleared from active queue.`,
                                })
                              } catch (err) {
                                pushToast({
                                  type: 'error',
                                  title: 'Acknowledgement Failed',
                                  message: err?.message || 'Unable to acknowledge alert.',
                                })
                              } finally {
                                setAcknowledgingBroadcastId('')
                              }
                            }}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            {acknowledgingBroadcastId === alertItem.broadcastAlertId
                              ? 'Updating...'
                              : 'Acknowledge Alert'}
                          </Button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
            <OfficerEmergencyAssignmentsPanel
              currentUser={
                officerData?.officerProfile?.availabilityStatus
                  ? {
                    ...user,
                    availabilityStatus: officerData.officerProfile.availabilityStatus,
                    availabilityUpdatedAt: officerData.officerProfile.availabilityUpdatedAt,
                    availabilityNote:
                      officerData.officerProfile.availabilityNote ?? user?.availabilityNote ?? '',
                    maxEmergencyWorkload:
                      officerData.officerProfile.maxEmergencyWorkload ??
                      user?.maxEmergencyWorkload ??
                      null,
                  }
                  : user
              }
              assignments={officerEmergencyAssignments}
              loading={loading}
              onRefresh={loadOfficerData}
              onNotify={pushToast}
            />
          </div>
        )}
        {activeSection === 'incidents' && (
          <IncidentManagementPanel
            incidents={officerIncidents}
            loading={loading}
            error={error}
            onRetry={loadOfficerData}
            currentUser={user}
            onChanged={loadOfficerData}
            onNotify={pushToast}
          />
        )}
        {activeSection === 'operations' && (
          <div className="space-y-6">
            <StolenVehiclePanel currentUser={user} />
            <VehicleCompliancePanel />
            <RoadClosureManagerPanel currentUser={user} />
            <SchoolAndEventSafetyPanel currentUser={user} />
            <CityPlanningSuitePanel
              incidents={officerIncidents}
              currentUser={user}
              canManageCameras={false}
            />
          </div>
        )}
        {activeSection === 'evidence' && (
          <EvidenceVaultPanel
            records={evidenceRecords}
            violations={officerData?.assignedViolations || []}
            incidents={officerIncidents}
            loading={loading}
            error={error}
            onRetry={loadOfficerData}
            currentUser={user}
            onChanged={loadOfficerData}
            onNotify={pushToast}
          />
        )}
        {activeSection === 'offline-queue' && (
          <OfflineDraftQueuePanel
            currentUser={user}
            onSynced={loadOfficerData}
            onNotify={pushToast}
          />
        )}
        {activeSection === 'duties' && (
          <div className="space-y-6">
            <PageHeader
              eyebrow={user?.staffRoleLabel || 'Shift & Attendance'}
              title={canManageDeptOps ? 'Department Operations, Duties & Attendance' : 'My Duties & Daily Attendance'}
              description={
                canManageDeptOps
                  ? `Department Manager oversight for ${user?.department || 'Traffic Enforcement'} — manage team duties and attendance alongside self check-in.`
                  : 'Log daily shift check-in and update assigned patrol/junction duty status.'
              }
              actions={
                <div className="flex flex-wrap gap-2">
                  {['On Duty', 'Present', 'Off Duty'].map((st) => (
                    <Button
                      key={st}
                      variant={st === 'On Duty' ? 'primary' : 'secondary'}
                      size="sm"
                      disabled={selfAttSaving}
                      onClick={async () => {
                        setSelfAttSaving(true)
                        const res = await adminGovernanceService.recordAttendance(
                          {
                            officerUid: user?.uid || user?.id,
                            officerName: user?.fullName,
                            employeeId: user?.employeeId || '',
                            department: user?.department || 'Traffic Enforcement',
                            assignedZone: user?.assignedZone || '',
                            date: getTodayIsoDate(),
                            shift: user?.shift || 'Morning',
                            status: st,
                          },
                          user
                        )
                        setSelfAttSaving(false)
                        pushToast({
                          type: res.success ? 'success' : 'error',
                          title: res.success ? 'Attendance Logged' : 'Attendance Error',
                          message: res.message || res.error,
                        })
                        if (res.success) loadOfficerData()
                      }}
                    >
                      Mark {st}
                    </Button>
                  ))}
                </div>
              }
            />

            {canManageDeptOps && (
              <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[#101B2D]">
                    Department Staff Roster ({deptStaffList.length} Officials)
                  </h2>
                  <Badge variant="navy">Department Manager RBAC Active</Badge>
                </div>
                <DataTable
                  rows={deptStaffList}
                  rowKey="uid"
                  paginate={true}
                  pageSize={6}
                  columns={[
                    { key: 'fullName', label: 'Official' },
                    { key: 'employeeId', label: 'Employee ID', render: (o) => o.employeeId || o.badgeNumber },
                    { key: 'staffRoleLabel', label: 'Role' },
                    { key: 'assignedZone', label: 'Zone' },
                    { key: 'attendanceStatus', label: 'Attendance', render: (o) => <StatusBadge status={o.attendanceStatus || 'On Duty'} /> },
                  ]}
                />
              </div>
            )}

            <DataTable
              loading={loading}
              rows={officerDuties}
              rowKey="dutyId"
              emptyTitle="No scheduled duties assigned"
              emptyDescription="Assigned patrol, junction, or violation audit duties appear here."
              columns={[
                { key: 'dutyId', label: 'Duty ID', render: (d) => <span className="font-mono text-xs">{d.dutyId}</span> },
                { key: 'officerName', label: 'Official' },
                { key: 'dutyType', label: 'Duty Type' },
                { key: 'junctionName', label: 'Zone / Junction' },
                { key: 'dutyDate', label: 'Date / Shift', render: (d) => `${d.dutyDate} (${d.shift})` },
                { key: 'status', label: 'Status', render: (d) => <StatusBadge status={d.status} /> },
              ]}
            />

            <DataTable
              loading={loading}
              rows={officerAttendance}
              rowKey="attendanceId"
              emptyTitle="No attendance logs recorded"
              columns={[
                { key: 'date', label: 'Date', render: (a) => <span className="font-mono text-xs">{a.date}</span> },
                { key: 'officerName', label: 'Official' },
                { key: 'shift', label: 'Shift' },
                { key: 'checkInTime', label: 'Check-In' },
                { key: 'status', label: 'Status', render: (a) => <StatusBadge status={a.status} /> },
              ]}
            />
          </div>
        )}
        {activeSection === 'analytics' && renderAnalyticsSection()}
        {activeSection === 'vehicles' && renderVehicleLookupSection()}
        {activeSection === 'profile' && renderProfileSection()}
      </SectionErrorBoundary>

      <SectionErrorBoundary
        key={`vio-modal-${selectedViolationDetails?.violationId || 'none'}`}
        sectionTitle="Violation Details Drawer"
        onRetry={() => setSelectedViolationDetails(null)}
      >
        <ViolationDetailsModal
          key={`officer-vio-${selectedViolationDetails?.violationId || 'none'}`}
          violation={selectedViolationDetails}
          viewerRole="office"
          currentOfficerId={officerData?.officerProfile?.id}
          isSubmitting={isMutating}
          onClose={() => setSelectedViolationDetails(null)}
          onMarkUnderReview={handleMarkUnderReview}
          onApprove={handleApproveViolation}
          onReject={handleRejectViolation}
        />
      </SectionErrorBoundary>

      <SectionErrorBoundary
        key={`veh-modal-${selectedVehicleDetails?.vehicleId || 'none'}`}
        sectionTitle="Vehicle Details Drawer"
        onRetry={() => setSelectedVehicleDetails(null)}
      >
        <VehicleDetailsModal
          vehicle={selectedVehicleDetails}
          onClose={() => setSelectedVehicleDetails(null)}
          showOwnerDetails={true}
        />
      </SectionErrorBoundary>

      <DigitalChallanModal
        challan={selectedChallanDetails}
        viewerRole="office"
        onClose={() => setSelectedChallanDetails(null)}
        onInspectViolation={(violationId) => {
          const match = (officerData?.assignedViolations || []).find(
            (v) => v.violationId === violationId || v.id === violationId
          )
          if (match) {
            setSelectedChallanDetails(null)
            setSelectedViolationDetails(match)
          }
        }}
      />

      <AnprScannerModal
        open={anprOpen}
        onClose={() => setAnprOpen(false)}
        onSelectVerifiedVehicle={(veh) => {
          setSelectedReportVehicle(veh)
          setReportVehicleSearch(veh.registrationNumber)
          pushToast({
            type: 'info',
            title: 'Verified Vehicle Selected',
            message: `${veh.registrationNumber} pre-filled for manual violation report.`,
          })
        }}
      />

      <QrBadgeModal
        open={Boolean(qrBadgeTarget)}
        onClose={() => setQrBadgeTarget(null)}
        kind={qrBadgeTarget?.kind}
        recordId={qrBadgeTarget?.recordId}
        displayTitle={qrBadgeTarget?.displayTitle}
        subtitle={qrBadgeTarget?.subtitle}
      />

      <Modal
        open={Boolean(rejectVehicleTarget)}
        onClose={() => {
          setRejectVehicleTarget(null)
          setRejectVehicleReason('')
        }}
        icon={XCircle}
        title="Reject Vehicle Registration"
        subtitle={
          rejectVehicleTarget
            ? `${rejectVehicleTarget.registrationNumber} (${rejectVehicleTarget.manufacturer} ${rejectVehicleTarget.model})`
            : ''
        }
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleConfirmRejectVehicle} className="space-y-4">
          <InputField
            id="officer-reject-vehicle-reason"
            label="Rejection Reason (min 5 characters) *"
            placeholder="e.g., RC number mismatch or unclear registration details"
            value={rejectVehicleReason}
            onChange={(e) => setRejectVehicleReason(e.target.value)}
            required
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setRejectVehicleTarget(null)
                setRejectVehicleReason('')
              }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="danger"
              size="sm"
              disabled={Boolean(vehicleActionBusyId)}
            >
              {vehicleActionBusyId ? 'Rejecting...' : 'Confirm Reject'}
            </Button>
          </div>
        </form>
      </Modal>
    </DashboardLayout>
  )
}
