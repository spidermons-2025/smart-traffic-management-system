import { lazy, Suspense, useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Car,
  CheckCircle2,
  Clock,
  CreditCard,
  Eye,
  FileText,
  Gavel,
  IndianRupee,
  LayoutDashboard,
  Lock,
  Map as MapIcon,
  Pencil,
  Plus,
  QrCode,
  Radio,
  Receipt,
  Search,
  ShieldAlert,
  ShieldCheck,
  Siren,
  Trash2,
  UserCircle,
  XCircle,
} from 'lucide-react'
import { CitizenOverviewSection } from '../../components/citizen/CitizenOverviewSection'
import { CitizenEmergencyReportForm } from '../../components/emergency/CitizenEmergencyReportForm'
import { CitizenMyEmergencyReports } from '../../components/emergency/CitizenMyEmergencyReports'
import { CitizenEmergencyTrackingPanel } from '../../components/emergency/CitizenEmergencyTrackingPanel'
import { CitizenMobilityHubPanel } from '../../components/citizen/CitizenMobilityHubPanel'
import { ChallanAppealsPanel } from '../../components/challans/ChallanAppealsPanel'
import { DemoPaymentCheckout } from '../../components/challans/DemoPaymentCheckout'
import { DemoReceiptModal } from '../../components/challans/DemoReceiptModal'
import { DigitalChallanModal } from '../../components/challans/DigitalChallanModal'
import { QrBadgeModal } from '../../components/common/QrBadgeModal'
import { DataTable } from '../../components/dashboard/DataTable'
import { EvidenceModal } from '../../components/dashboard/EvidenceModal'
import { StatCard } from '../../components/dashboard/StatCard'
import { StatusBadge } from '../../components/dashboard/StatusBadge'
import { IncidentManagementPanel } from '../../components/mobility/IncidentManagementPanel'
import PersistentNotificationCenter from '../../components/notifications/PersistentNotificationCenter'
import { RoadClosureManagerPanel } from '../../components/v4/RoadClosureManagerPanel'
import { VehicleCompliancePanel } from '../../components/v4/VehicleCompliancePanel'
import { PublicFineCalculatorPanel } from '../../components/v5/PublicFineCalculatorPanel'
import { SchoolAndEventSafetyPanel } from '../../components/v5/SchoolAndEventSafetyPanel'
import { PageHeader } from '../../components/ui/PageHeader'
import { SectionErrorBoundary } from '../../components/common/SectionErrorBoundary'
import { EmptyState } from '../../components/ui/EmptyState'
import { useToast } from '../../context/useToast'
import { Alert } from '../../components/ui/Alert'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { InputField } from '../../components/ui/InputField'
import { ConfirmVehicleActionModal } from '../../components/vehicles/ConfirmVehicleActionModal'
import { VehicleDetailsModal } from '../../components/vehicles/VehicleDetailsModal'
import { VehicleFormModal } from '../../components/vehicles/VehicleFormModal'
import { ViolationDetailsModal } from '../../components/violations/ViolationDetailsModal'
import { useAuth } from '../../context/useAuth'
import { DashboardLayout } from '../../layouts/DashboardLayout'
import { CHALLAN_STATUSES, PAYMENT_STATUSES } from '../../constants/challanConstants'
import { VIOLATION_WORKFLOW_STATUSES } from '../../constants/violationConstants'
import {
  GRIEVANCE_CATEGORIES,
  GRIEVANCE_TYPES,
} from '../../constants/rbacConstants'
import { analyticsService } from '../../services/analyticsService'
import { dashboardDataService } from '../../services/dashboardDataService'
import { adminGovernanceService } from '../../services/providers/firebase/adminGovernanceService'
import { emergencyDataService } from '../../services/providers/firebase/emergencyDataService'
import { formatAppErrorMessage } from '../../utils/errorMessages'
import { formatInr } from '../../utils/formatters'

const LiveTrafficMap = lazy(() =>
  import('../../components/mobility/LiveTrafficMap').then((m) => ({
    default: m.LiveTrafficMap,
  }))
)

const SECTION_TITLES = {
  overview: 'Overview',
  'emergency-sos': 'Emergency SOS',
  'my-emergencies': 'My Emergency Reports',
  'traffic-map': 'Live Traffic Map',
  vehicles: 'My Vehicles',
  violations: 'Violation History',
  challans: 'My Challans',
  appeals: 'Challan Appeals',
  payments: 'Payments & Receipts',
  incidents: 'Report Incident',
  grievances: 'Complaints & Grievances',
  'road-alerts': 'Road Alerts',
  'mobility-hub': 'Smart Mobility Hub',
  insights: 'Personal Insights',
  notifications: 'Notifications',
  profile: 'Profile & Settings',
}

/**
 * Citizen Public Dashboard for inspecting registered vehicles, reviewing
 * Pending/Paid/Disputed/Rejected E-Challans, viewing sample receipts, and notifications.
 */
export function CitizenDashboardPage() {
  const { section = 'overview' } = useParams()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const { pushToast } = useToast()
  const activeSection = SECTION_TITLES[section] ? section : 'overview'
  const preselectedChallanId = searchParams.get('challanId') || ''

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [citizenData, setCitizenData] = useState(null)
  const [challanSearch, setChallanSearch] = useState('')
  const [challanStatusFilter, setChallanStatusFilter] = useState('all')
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('all')
  const [paymentDateFrom, setPaymentDateFrom] = useState('')
  const [paymentDateTo, setPaymentDateTo] = useState('')
  const [violationSearch, setViolationSearch] = useState('')
  const [violationStatusFilter, setViolationStatusFilter] = useState('all')
  const [selectedViolationDetails, setSelectedViolationDetails] = useState(null)
  const [selectedChallanDetails, setSelectedChallanDetails] = useState(null)
  const [selectedEvidence, setSelectedEvidence] = useState(null)
  const [selectedReceipt, setSelectedReceipt] = useState(null)
  const [isPaymentProcessing, setIsPaymentProcessing] = useState(false)
  const [paymentBanner, setPaymentBanner] = useState(null)
  const [smsAlertsEnabled, setSmsAlertsEnabled] = useState(true)
  const [emailAlertsEnabled, setEmailAlertsEnabled] = useState(true)
  const [preferenceSavedBanner, setPreferenceSavedBanner] = useState(false)
  const [insightsTimeRange, setInsightsTimeRange] = useState('all')
  const [personalInsights, setPersonalInsights] = useState(null)
  const [citizenIncidents, setCitizenIncidents] = useState([])
  const [citizenEmergencyReports, setCitizenEmergencyReports] = useState([])
  const [citizenAppeals, setCitizenAppeals] = useState([])
  const [citizenGrievances, setCitizenGrievances] = useState([])
  const [grievanceForm, setGrievanceForm] = useState({
    type: 'Complaint',
    category: GRIEVANCE_CATEGORIES[0],
    subject: '',
    relatedRecordId: '',
    priority: 'Medium',
    description: '',
  })
  const [grievanceFeedback, setGrievanceFeedback] = useState(null)
  const [grievanceSubmitting, setGrievanceSubmitting] = useState(false)
  const [roadAlerts, setRoadAlerts] = useState([])
  const [qrBadgeTarget, setQrBadgeTarget] = useState(null)
  const [refreshTick, setRefreshTick] = useState(0)

  // Phase 3 Citizen Vehicle Management state
  const [vehicleFormState, setVehicleFormState] = useState(null)
  const [vehicleDetailsTarget, setVehicleDetailsTarget] = useState(null)
  const [confirmVehicleAction, setConfirmVehicleAction] = useState(null)
  const [vehicleFeedback, setVehicleFeedback] = useState(null)
  const [isVehicleSaving, setIsVehicleSaving] = useState(false)
  const [vehicleFormError, setVehicleFormError] = useState('')
  const [vehicleFormFieldErrors, setVehicleFormFieldErrors] = useState({})

  const loadCitizenData = () => {
    setLoading(true)
    setError('')
    setRefreshTick((t) => t + 1)
  }

  useEffect(() => {
    if (!user) return
    let active = true
    Promise.all([
      dashboardDataService.getCitizenDashboardData(user.id),
      analyticsService.getCitizenPersonalAnalytics(user, {
        timeRange: insightsTimeRange,
      }),
      dashboardDataService.getIncidents(user).catch(() => []),
      emergencyDataService.getCitizenOwnReports(user).catch(() => []),
      dashboardDataService.getAppeals(user).catch(() => []),
      adminGovernanceService.getGrievances(user).catch(() => []),
      dashboardDataService.getPublicTransparencyData().catch(() => ({ notices: [] })),
    ])
      .then(([data, insights, incList, emgReports, aplList, grvList, pubData]) => {
        if (!active) return
        setCitizenData(data)
        setPersonalInsights(insights)
        setCitizenIncidents(incList)
        setCitizenEmergencyReports(emgReports)
        setCitizenAppeals(aplList)
        setCitizenGrievances(grvList)
        setRoadAlerts(pubData?.notices || [])
        setError('')
        setLoading(false)
      })
      .catch((err) => {
        if (!active) return
        setError(formatAppErrorMessage(err, 'Citizen portal records'))
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [user, insightsTimeRange, refreshTick])

  const unreadNotifications = (citizenData?.notifications || []).filter(
    (n) => !n.read
  ).length

  const navItems = [
    { label: 'Overview', to: '/dashboard/citizen', end: true, icon: LayoutDashboard },
    { label: 'Emergency SOS', to: '/dashboard/citizen/emergency-sos', icon: Siren },
    {
      label: 'My Emergency Reports',
      to: '/dashboard/citizen/my-emergencies',
      icon: ShieldAlert,
      badge: citizenEmergencyReports.length || undefined,
    },
    { label: 'My Vehicles', to: '/dashboard/citizen/vehicles', icon: Car },
    { label: 'Violation History', to: '/dashboard/citizen/violations', icon: ShieldAlert },
    { label: 'My Challans', to: '/dashboard/citizen/challans', icon: FileText },
    { label: 'Challan Appeals', to: '/dashboard/citizen/appeals', icon: Gavel },
    { label: 'Payments & Receipts', to: '/dashboard/citizen/payments', icon: CreditCard },
    { label: 'Incident Reporting', to: '/dashboard/citizen/incidents', icon: AlertTriangle },
    { label: 'Complaints & Grievances', to: '/dashboard/citizen/grievances', icon: ShieldAlert },
    { label: 'Road Alerts', to: '/dashboard/citizen/road-alerts', icon: Radio },
    { label: 'Live Traffic Map', to: '/dashboard/citizen/traffic-map', icon: MapIcon },
    { label: 'Smart Mobility Hub', to: '/dashboard/citizen/mobility-hub', icon: Car },
    { label: 'Personal Insights', to: '/dashboard/citizen/insights', icon: BarChart3 },
    {
      label: 'Notifications',
      to: '/dashboard/citizen/notifications',
      icon: Bell,
      badge: unreadNotifications,
    },
    { label: 'Profile & Settings', to: '/dashboard/citizen/profile', icon: UserCircle },
  ]

  const handleMarkRead = async (id) => {
    await dashboardDataService.markNotificationRead(id)
    setRefreshTick((t) => t + 1)
  }

  const handleMarkAllRead = async () => {
    if (!user) return
    await dashboardDataService.markAllNotificationsRead('citizen', user.id)
    setRefreshTick((t) => t + 1)
  }

  const handleOpenDemoReceipt = async (paymentOrChallanId) => {
    const result = await dashboardDataService.generateDemoReceipt(
      paymentOrChallanId,
      user
    )
    if (!result.success) {
      setPaymentBanner({
        type: 'error',
        title: 'Receipt Unavailable',
        message: result.error,
      })
      return
    }
    setSelectedReceipt(result.data)
  }

  const handleGoToPayChallan = (challan) => {
    setSelectedChallanDetails(null)
    navigate(
      `/dashboard/citizen/payments?challanId=${encodeURIComponent(
        challan.challanId || challan.id
      )}`
    )
  }

  const handleInitiateDemoPayment = async (payload) => {
    setIsPaymentProcessing(true)
    const result = await dashboardDataService.initiateDemoPayment(payload, user)
    setIsPaymentProcessing(false)
    if (result.success) {
      setRefreshTick((t) => t + 1)
    }
    return result
  }

  const handleCompleteDemoPayment = async (paymentId) => {
    setIsPaymentProcessing(true)
    const result = await dashboardDataService.completeDemoPayment(paymentId, user)
    setIsPaymentProcessing(false)
    if (result.success) {
      setRefreshTick((t) => t + 1)
    }
    return result
  }

  const handleFailDemoPayment = async (paymentId, reason) => {
    setIsPaymentProcessing(true)
    const result = await dashboardDataService.failDemoPayment(
      paymentId,
      reason,
      user
    )
    setIsPaymentProcessing(false)
    if (result.success) {
      setRefreshTick((t) => t + 1)
    }
    return result
  }

  const renderOverview = () => (
    <CitizenOverviewSection
      user={user}
      citizenData={citizenData}
      loading={loading}
      error={error}
      onRetry={loadCitizenData}
      onNavigate={navigate}
      onSelectChallan={setSelectedChallanDetails}
      onPayChallan={handleGoToPayChallan}
      onMarkRead={handleMarkRead}
    />
  )

  const openRegisterModal = () => {
    setVehicleFormError('')
    setVehicleFormFieldErrors({})
    setVehicleFormState({ mode: 'register', vehicle: null })
  }

  const openEditPendingModal = (vehicle) => {
    setVehicleFormError('')
    setVehicleFormFieldErrors({})
    setVehicleFormState({ mode: 'edit-pending', vehicle })
  }

  const handleVehicleFormSubmit = async (formValues) => {
    setIsVehicleSaving(true)
    setVehicleFormError('')
    setVehicleFormFieldErrors({})

    const result =
      vehicleFormState?.mode === 'edit-pending'
        ? await dashboardDataService.updateVehicle(
            vehicleFormState.vehicle.vehicleId,
            formValues,
            user
          )
        : await dashboardDataService.registerVehicle(formValues, user)

    setIsVehicleSaving(false)

    if (!result.success) {
      setVehicleFormError(result.error || 'Could not save vehicle.')
      if (result.fieldErrors) setVehicleFormFieldErrors(result.fieldErrors)
      return
    }

    setVehicleFormState(null)
    setVehicleFeedback({
      type: 'success',
      title:
        vehicleFormState?.mode === 'edit-pending'
          ? 'Pending Vehicle Updated'
          : 'Vehicle Registration Submitted',
      message: result.message,
    })
    setRefreshTick((t) => t + 1)
  }

  const handleWithdrawVehicle = async () => {
    if (!confirmVehicleAction?.vehicle) return
    setIsVehicleSaving(true)
    const result = await dashboardDataService.withdrawVehicle(
      confirmVehicleAction.vehicle.vehicleId,
      user
    )
    setIsVehicleSaving(false)
    setConfirmVehicleAction(null)

    if (!result.success) {
      setVehicleFeedback({
        type: 'error',
        title: 'Withdrawal Failed',
        message: result.error,
      })
      return
    }

    setVehicleFeedback({
      type: 'info',
      title: 'Registration Withdrawn',
      message: result.message,
    })
    setRefreshTick((t) => t + 1)
  }

  const renderVehiclesSection = () => {
    const vehicles = citizenData?.vehicles || []
    const totalCount = vehicles.length
    const verifiedCount = vehicles.filter((v) => v.status === 'Verified').length
    const pendingCount = vehicles.filter(
      (v) => v.status === 'Pending Verification'
    ).length
    const rejectedCount = vehicles.filter((v) => v.status === 'Rejected').length

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#101B2D]">
              My Vehicles
            </h1>
            <p className="text-sm text-slate-600">
              Register new vehicles, track verification status, and manage pending
              registrations.
            </p>
          </div>
          <Button variant="primary" size="md" onClick={openRegisterModal}>
            <Plus className="h-4 w-4 text-[#F5A623]" aria-hidden="true" />
            Register Vehicle
          </Button>
        </div>

        {/* Vehicle Overview KPIs */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Total Registered Vehicles"
            value={totalCount}
            subtext="Linked to your Citizen profile"
            icon={Car}
            accent="navy"
          />
          <StatCard
            label="Verified Vehicles"
            value={verifiedCount}
            subtext="Approved by Administrator"
            icon={ShieldCheck}
            accent="emerald"
          />
          <StatCard
            label="Pending Vehicles"
            value={pendingCount}
            subtext="Editable until admin verification"
            icon={Clock}
            accent="amber"
          />
          <StatCard
            label="Rejected Vehicles"
            value={rejectedCount}
            subtext="Inspect rejection rationale below"
            icon={XCircle}
            accent="slate"
          />
        </div>

        {vehicleFeedback && (
          <Alert variant={vehicleFeedback.type} title={vehicleFeedback.title}>
            {vehicleFeedback.message}
          </Alert>
        )}

        <DataTable
          loading={loading}
          error={error}
          onRetry={loadCitizenData}
          rows={vehicles}
          emptyTitle="No registered vehicles yet"
          emptyDescription="Click 'Register Vehicle' above to submit your vehicle details for verification."
          columns={[
            {
              key: 'vehicleId',
              label: 'Vehicle ID',
              render: (v) => (
                <span className="font-mono text-xs font-semibold text-slate-600">
                  {v.vehicleId}
                </span>
              ),
            },
            {
              key: 'registrationNumber',
              label: 'Registration No.',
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
                    {v.vehicleType} • {v.fuelType} • {v.color}
                  </p>
                </div>
              ),
            },
            {
              key: 'registrationDate',
              label: 'Reg. Date',
              render: (v) => (
                <span className="font-mono text-xs">{v.registrationDate}</span>
              ),
            },
            {
              key: 'status',
              label: 'Verification Status',
              render: (v) => (
                <div className="space-y-1">
                  <StatusBadge status={v.status} />
                  {v.status === 'Rejected' && v.rejectionReason && (
                    <p className="max-w-xs text-[11px] leading-snug text-red-700">
                      Reason: {v.rejectionReason}
                    </p>
                  )}
                </div>
              ),
            },
            {
              key: 'actions',
              label: 'Actions',
              render: (v) => {
                const isPending = v.status === 'Pending Verification'
                return (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setVehicleDetailsTarget(v)}
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      Details
                    </Button>
                    <Button
                      variant="secondary"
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
                    {isPending ? (
                      <>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => openEditPendingModal(v)}
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          Edit
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            setConfirmVehicleAction({ type: 'withdraw', vehicle: v })
                          }
                          className="border-red-200 text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Withdraw
                        </Button>
                      </>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 text-[11px] text-slate-400">
                        <Lock className="h-3 w-3" aria-hidden="true" />
                        Locked
                      </span>
                    )}
                  </div>
                )
              },
            },
          ]}
        />
      </div>
    )
  }

  const renderChallansSection = () => {
    const metrics = citizenData?.metrics || {
      totalChallans: 0,
      pendingChallans: 0,
      paidChallans: 0,
      cancelledChallans: 0,
      outstandingFineAmount: 0,
    }

    const filteredChallans = (citizenData?.challans || []).filter((c) => {
      const q = challanSearch.trim().toLowerCase()
      const matchesQuery =
        !q ||
        String(c.challanNumber || '').toLowerCase().includes(q) ||
        String(c.challanId || c.id || '').toLowerCase().includes(q) ||
        String(c.registrationNumber || '').toLowerCase().includes(q) ||
        String(c.violationType || '').toLowerCase().includes(q) ||
        String(c.location || '').toLowerCase().includes(q)
      const matchesStatus =
        challanStatusFilter === 'all' || c.status === challanStatusFilter
      return matchesQuery && matchesStatus
    })

    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Citizen Notices"
          title="My Digital E-Challans"
          description="Inspect digital notices issued to your registered vehicles, view violation evidence, and launch simulated fine settlement."
          badges={<Badge variant="amber">Demonstration Notices Only</Badge>}
        />

        {/* Compact 5 Citizen Challan Statistics */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <StatCard
            label="Total Challans"
            value={metrics.totalChallans}
            icon={FileText}
            accent="navy"
          />
          <StatCard
            label="Pending Payments"
            value={metrics.pendingChallans}
            icon={Clock}
            accent="amber"
          />
          <StatCard
            label="Paid Challans"
            value={metrics.paidChallans}
            icon={CheckCircle2}
            accent="emerald"
          />
          <StatCard
            label="Cancelled"
            value={metrics.cancelledChallans}
            icon={XCircle}
            accent="slate"
          />
          <StatCard
            label="Outstanding (Demo)"
            value={formatInr(metrics.outstandingFineAmount)}
            icon={IndianRupee}
            accent="amber"
          />
        </div>

        <Alert variant="info" title="Demo Payment Only — Academic Simulation">
          Selecting <strong>Pay Now</strong> opens the simulated payment checkout. No
          real money or external payment gateway is connected.
        </Alert>

        <div className="clay-card grid grid-cols-1 gap-3 p-4 sm:grid-cols-12">
          <div className="sm:col-span-8">
            <InputField
              id="citizen-challan-search"
              placeholder="Search by Challan Number, Vehicle Plate, Violation Type, or Location..."
              leftIcon={Search}
              value={challanSearch}
              onChange={(e) => setChallanSearch(e.target.value)}
            />
          </div>
          <div className="sm:col-span-4">
            <select
              id="citizen-challan-status-filter"
              name="challanStatusFilter"
              aria-label="Filter challans by status"
              value={challanStatusFilter}
              onChange={(e) => setChallanStatusFilter(e.target.value)}
              className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-[#101B2D] focus:outline-none"
            >
              <option value="all">All Statuses</option>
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
          onRetry={loadCitizenData}
          rows={filteredChallans}
          rowKey="challanId"
          emptyTitle="No matching E-Challans"
          emptyDescription="Adjust your search or status filter to inspect your E-Challans."
          columns={[
            {
              key: 'challanNumber',
              label: 'Challan Number',
              render: (c) => (
                <span className="font-mono text-xs font-semibold text-[#101B2D] whitespace-nowrap">
                  {c.challanNumber}
                </span>
              ),
            },
            {
              key: 'registrationNumber',
              label: 'Vehicle Reg. No.',
              render: (c) => (
                <span className="font-mono text-xs font-semibold whitespace-nowrap">
                  {c.registrationNumber}
                </span>
              ),
            },
            { key: 'violationType', label: 'Violation Type' },
            {
              key: 'issuedAt',
              label: 'Date',
              render: (c) => (
                <span className="font-mono text-xs whitespace-nowrap">{c.issuedAt}</span>
              ),
            },
            {
              key: 'fineAmount',
              label: 'Fine Amount',
              render: (c) => (
                <span className="font-semibold">{formatInr(c.fineAmount)}</span>
              ),
            },
            {
              key: 'status',
              label: 'Status',
              render: (c) => <StatusBadge status={c.status} />,
            },
            {
              key: 'actions',
              label: 'Action',
              render: (c) => (
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setSelectedChallanDetails(c)}
                  >
                    <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                    View Challan
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      setQrBadgeTarget({
                        kind: 'challan',
                        recordId: c.challanId,
                        displayTitle: `E-Challan QR — ${c.challanNumber}`,
                        subtitle: `${c.registrationNumber} • ${c.status}`,
                      })
                    }
                  >
                    <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                    QR
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedEvidence(c)}
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    Evidence
                  </Button>
                  {c.status === 'Pending Payment' && (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => handleGoToPayChallan(c)}
                    >
                      <CreditCard
                        className="h-3.5 w-3.5 text-[#F5A623]"
                        aria-hidden="true"
                      />
                      Pay Now
                    </Button>
                  )}
                  {c.status === 'Paid' && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        handleOpenDemoReceipt(c.paymentId || c.challanId)
                      }
                    >
                      <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
                      Receipt
                    </Button>
                  )}
                </div>
              ),
            },
          ]}
        />
      </div>
    )
  }

  const renderPaymentsSection = () => {
    const allChallans = citizenData?.challans || []
    const pendingChallans = allChallans.filter(
      (c) => c.status === 'Pending Payment'
    )
    const allPayments = citizenData?.paymentHistory || []
    const filteredPayments = allPayments.filter((p) => {
      const matchesStatus =
        paymentStatusFilter === 'all' || p.paymentStatus === paymentStatusFilter
      const recordDate = String(p.completedAt || p.initiatedAt || '').slice(0, 10)
      const matchesFrom =
        !paymentDateFrom || (recordDate && recordDate >= paymentDateFrom)
      const matchesTo =
        !paymentDateTo || (recordDate && recordDate <= paymentDateTo)
      return matchesStatus && matchesFrom && matchesTo
    })

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#101B2D]">
              Simulated Payment &amp; Transaction History
            </h1>
            <p className="text-sm text-slate-600">
              Complete simulated E-Challan payments, inspect historical attempts
              (including failed demos), and print demonstration receipts.
            </p>
          </div>
          <Badge variant="amber">Demo Payment Only</Badge>
        </div>

        {paymentBanner && (
          <Alert variant={paymentBanner.type} title={paymentBanner.title}>
            {paymentBanner.message}
          </Alert>
        )}

        <DemoPaymentCheckout
          pendingChallans={pendingChallans}
          allChallans={allChallans}
          preselectedChallanId={preselectedChallanId}
          isProcessing={isPaymentProcessing}
          onInitiatePayment={handleInitiateDemoPayment}
          onCompletePayment={handleCompleteDemoPayment}
          onFailPayment={handleFailDemoPayment}
          onViewReceipt={(payment) =>
            handleOpenDemoReceipt(payment.paymentId || payment.id)
          }
        />

        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#101B2D]">
                My Payment History
              </h2>
              <p className="text-xs text-slate-500">
                Showing transactions belonging solely to your citizen account.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-12">
            <div className="sm:col-span-4">
              <label
                htmlFor="citizen-payment-status-filter"
                className="block text-[11px] font-medium text-slate-500 mb-1"
              >
                Payment Status
              </label>
              <select
                id="citizen-payment-status-filter"
                name="paymentStatusFilter"
                aria-label="Filter citizen payments by status"
                value={paymentStatusFilter}
                onChange={(e) => setPaymentStatusFilter(e.target.value)}
                className="h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-xs text-slate-800 focus:border-[#101B2D] focus:outline-none"
              >
                <option value="all">All Payment Statuses</option>
                {PAYMENT_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-4">
              <label
                htmlFor="citizen-payment-from"
                className="block text-[11px] font-medium text-slate-500 mb-1"
              >
                Date From
              </label>
              <input
                id="citizen-payment-from"
                type="date"
                value={paymentDateFrom}
                onChange={(e) => setPaymentDateFrom(e.target.value)}
                className="h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-xs text-slate-800 focus:border-[#101B2D] focus:outline-none"
              />
            </div>
            <div className="sm:col-span-4">
              <label
                htmlFor="citizen-payment-to"
                className="block text-[11px] font-medium text-slate-500 mb-1"
              >
                Date To
              </label>
              <input
                id="citizen-payment-to"
                type="date"
                value={paymentDateTo}
                onChange={(e) => setPaymentDateTo(e.target.value)}
                className="h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-xs text-slate-800 focus:border-[#101B2D] focus:outline-none"
              />
            </div>
          </div>

          <DataTable
            loading={loading}
            error={error}
            onRetry={loadCitizenData}
            rows={filteredPayments}
            rowKey="paymentId"
            emptyTitle="No matching payment records"
            emptyDescription="No simulated payment transactions match your current filter."
            columns={[
              {
                key: 'transactionId',
                label: 'Transaction ID',
                render: (p) => (
                  <span className="font-mono text-xs font-semibold text-[#101B2D]">
                    {p.transactionId}
                  </span>
                ),
              },
              {
                key: 'challanNumber',
                label: 'Challan Number',
                render: (p) => (
                  <span className="font-mono text-xs">{p.challanNumber}</span>
                ),
              },
              {
                key: 'amount',
                label: 'Amount',
                render: (p) => (
                  <span className="font-semibold">{formatInr(p.amount)}</span>
                ),
              },
              { key: 'paymentMethod', label: 'Payment Method' },
              {
                key: 'completedAt',
                label: 'Transaction Date',
                render: (p) => (
                  <span className="font-mono text-xs">
                    {p.completedAt || p.initiatedAt}
                  </span>
                ),
              },
              {
                key: 'paymentStatus',
                label: 'Payment Status',
                render: (p) => (
                  <div className="space-y-1">
                    <StatusBadge status={p.paymentStatus} />
                    {p.paymentStatus === 'Failed' && p.failureReason && (
                      <p className="max-w-xs text-[11px] leading-snug text-red-700">
                        {p.failureReason}
                      </p>
                    )}
                  </div>
                ),
              },
              {
                key: 'receipt',
                label: 'Receipt',
                render: (p) =>
                  p.paymentStatus === 'Successful' ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => handleOpenDemoReceipt(p.paymentId)}
                    >
                      <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
                      View Receipt
                    </Button>
                  ) : (
                    <span className="text-xs text-slate-400">
                      Not eligible
                    </span>
                  ),
              },
            ]}
          />
        </div>
      </div>
    )
  }

  const renderNotificationsSection = () => {
    const notifications = citizenData?.notifications || []
    return (
      <div className="space-y-5 max-w-4xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-[#101B2D]">Notifications</h1>
            <p className="text-sm text-slate-600">
              E-Challan alerts, dispute status updates, and vehicle compliance reminders.
            </p>
          </div>
          {unreadNotifications > 0 && (
            <Button variant="secondary" size="sm" onClick={handleMarkAllRead}>
              Mark All as Read
            </Button>
          )}
        </div>

        <div className="rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
          {notifications.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">
              You are all caught up. No notifications on record.
            </p>
          ) : (
            notifications.map((notif) => (
              <div
                key={notif.id}
                className="flex flex-wrap items-start justify-between gap-4 p-5"
              >
                <div className="space-y-1 max-w-2xl">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-[#101B2D]">
                      {notif.title}
                    </p>
                    {!notif.read && <Badge variant="amber">Unread</Badge>}
                  </div>
                  <p className="text-sm leading-relaxed text-slate-600">
                    {notif.message}
                  </p>
                  <p className="text-xs text-slate-400">{notif.timestamp}</p>
                </div>
                {!notif.read && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleMarkRead(notif.id)}
                  >
                    Mark as Read
                  </Button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    )
  }

  const renderViolationsSection = () => {
    const vMetrics = citizenData?.violationMetrics || {
      totalViolations: 0,
      pendingReview: 0,
      approvedViolations: 0,
      rejectedViolations: 0,
      linkedChallans: 0,
    }
    const filteredViolations = (citizenData?.violations || []).filter((v) => {
      const q = violationSearch.trim().toLowerCase()
      const matchesQuery =
        !q ||
        v.violationId.toLowerCase().includes(q) ||
        v.registrationNumber.toLowerCase().includes(q) ||
        v.violationType.toLowerCase().includes(q) ||
        v.location.toLowerCase().includes(q)
      const matchesStatus =
        violationStatusFilter === 'all' || v.reviewStatus === violationStatusFilter
      return matchesQuery && matchesStatus
    })

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#101B2D]">
            Violation History
          </h1>
          <p className="text-sm text-slate-600">
            Read-only record of traffic violations linked exclusively to your registered
            vehicles.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <StatCard
            label="Total Violations"
            value={vMetrics.totalViolations}
            icon={ShieldAlert}
            accent="navy"
          />
          <StatCard
            label="Pending Review"
            value={vMetrics.pendingReview}
            icon={Clock}
            accent="amber"
          />
          <StatCard
            label="Approved Violations"
            value={vMetrics.approvedViolations}
            icon={CheckCircle2}
            accent="emerald"
          />
          <StatCard
            label="Rejected Violations"
            value={vMetrics.rejectedViolations}
            icon={XCircle}
            accent="slate"
          />
          <StatCard
            label="Linked Challans"
            value={vMetrics.linkedChallans}
            icon={FileText}
            accent="slate"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-12">
          <div className="sm:col-span-8">
            <InputField
              id="citizen-violation-search"
              placeholder="Search by Violation ID, Vehicle Plate, Category, or Location..."
              leftIcon={Search}
              value={violationSearch}
              onChange={(e) => setViolationSearch(e.target.value)}
            />
          </div>
          <div className="sm:col-span-4">
            <select
              id="citizen-violation-status-filter"
              name="violationStatusFilter"
              aria-label="Filter violation history by status"
              value={violationStatusFilter}
              onChange={(e) => setViolationStatusFilter(e.target.value)}
              className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-[#101B2D] focus:outline-none"
            >
              <option value="all">All Review Statuses</option>
              {VIOLATION_WORKFLOW_STATUSES.map((st) => (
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
          onRetry={loadCitizenData}
          rows={filteredViolations}
          rowKey="violationId"
          emptyTitle="No violations recorded"
          emptyDescription="No traffic violation records are linked to your vehicles matching your filter."
          columns={[
            {
              key: 'violationId',
              label: 'Violation ID',
              render: (v) => (
                <span className="font-mono text-xs font-semibold text-[#101B2D]">
                  {v.violationId}
                </span>
              ),
            },
            {
              key: 'registrationNumber',
              label: 'Vehicle',
              render: (v) => (
                <span className="font-mono text-xs font-semibold">
                  {v.registrationNumber}
                </span>
              ),
            },
            { key: 'violationType', label: 'Violation Type' },
            {
              key: 'dateTime',
              label: 'Date & Time',
              render: (v) => <span className="font-mono text-xs">{v.dateTime}</span>,
            },
            { key: 'location', label: 'Location' },
            {
              key: 'reviewStatus',
              label: 'Review Status',
              render: (v) => <StatusBadge status={v.reviewStatus} />,
            },
            {
              key: 'fineAmountSnapshot',
              label: 'Fine',
              render: (v) => (
                <span className="font-semibold">
                  {v.reviewStatus === 'Rejected'
                    ? '—'
                    : formatInr(v.fineAmountSnapshot)}
                </span>
              ),
            },
            {
              key: 'linkedChallan',
              label: 'Linked Challan',
              render: (v) =>
                v.linkedChallan ? (
                  <div className="space-y-1">
                    <span className="block font-mono text-[11px] text-slate-600">
                      {v.linkedChallan.challanNumber || v.linkedChallan.id}
                    </span>
                    <StatusBadge status={v.linkedChallan.status} />
                  </div>
                ) : (
                  <span className="text-xs text-slate-400">Not issued</span>
                ),
            },
            {
              key: 'actions',
              label: 'Details',
              render: (v) => (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setSelectedViolationDetails(v)}
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  Details
                </Button>
              ),
            },
          ]}
        />
      </div>
    )
  }

  const renderPersonalInsightsSection = () => {
    const kpis = personalInsights?.kpis || {
      totalViolations: 0,
      approvedViolations: 0,
      rejectedViolations: 0,
      paidChallans: 0,
      pendingChallans: 0,
      totalFineAmountPaid: 0,
    }
    const timeline = personalInsights?.personalTimeline || []
    const maxTimeline = Math.max(1, ...timeline.map((t) => t.total || 0))
    const vehicleDist = personalInsights?.vehicleDistribution || []
    const maxVehViolations = Math.max(
      1,
      ...vehicleDist.map((v) => v.violationCount || 0)
    )
    const monthlyPay = personalInsights?.monthlyPayments || []
    const maxPaid = Math.max(100, ...monthlyPay.map((m) => m.amountPaid || 0))

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#101B2D]">
              Personal Road Safety &amp; Payment Insights
            </h1>
            <p className="text-sm text-slate-600">
              Summary derived strictly from your own vehicles, violations,
              E-Challans, and simulated payment receipts.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              id="citizen-insights-time-range"
              name="insightsTimeRange"
              aria-label="Personal insights time range"
              value={insightsTimeRange}
              onChange={(e) => setInsightsTimeRange(e.target.value)}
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
              Personal Scope Only
            </Badge>
          </div>
        </div>

        {/* 6 Personal KPIs */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <StatCard
            label="Total Violations"
            value={kpis.totalViolations}
            icon={ShieldAlert}
            accent="navy"
          />
          <StatCard
            label="Approved Violations"
            value={kpis.approvedViolations}
            icon={CheckCircle2}
            accent="emerald"
          />
          <StatCard
            label="Rejected Violations"
            value={kpis.rejectedViolations}
            icon={XCircle}
            accent="slate"
          />
          <StatCard
            label="Paid Challans"
            value={kpis.paidChallans}
            icon={FileText}
            accent="emerald"
          />
          <StatCard
            label="Pending Challans"
            value={kpis.pendingChallans}
            icon={Clock}
            accent="amber"
          />
          <StatCard
            label="Total Paid (Demo)"
            value={formatInr(kpis.totalFineAmountPaid)}
            subtext="Successful demo receipts"
            icon={IndianRupee}
            accent="emerald"
          />
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Personal Violation History Timeline */}
          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-[#101B2D]">
                Personal Violation History
              </h2>
              <p className="text-xs text-slate-500">
                Monthly captures linked to your vehicles
              </p>
            </div>
            {timeline.length === 0 ? (
              <div className="rounded border border-dashed border-slate-200 bg-[#F5F7FA] p-6 text-center text-xs text-slate-500">
                No violation records in this window.
              </div>
            ) : (
              <div className="flex items-end gap-3 border-t border-slate-100 pt-6 h-44">
                {timeline.map((pt) => {
                  const h =
                    pt.total > 0
                      ? Math.max(10, Math.round((pt.total / maxTimeline) * 100))
                      : 0
                  return (
                    <div
                      key={pt.key}
                      className="flex-1 h-full flex flex-col items-center justify-end gap-1.5"
                    >
                      <div className="flex h-28 w-full items-end justify-center">
                        <div
                          style={{ height: `${h}%` }}
                          className="w-6 rounded-t bg-[#101B2D]"
                          title={`${pt.label}: ${pt.total}`}
                        />
                      </div>
                      <span className="font-mono text-[10px] font-semibold text-slate-700">
                        {pt.label}
                      </span>
                      <span className="font-mono text-[10px] text-slate-400">
                        {pt.total} rec
                      </span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Vehicle-wise Distribution */}
          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-[#101B2D]">
                Vehicle-wise Distribution
              </h2>
              <p className="text-xs text-slate-500">
                Violations &amp; challan status per registered vehicle
              </p>
            </div>
            {vehicleDist.length === 0 ? (
              <div className="rounded border border-dashed border-slate-200 bg-[#F5F7FA] p-6 text-center text-xs text-slate-500">
                No vehicles registered on this account.
              </div>
            ) : (
              <div className="space-y-3">
                {vehicleDist.map((veh) => {
                  const widthPct =
                    veh.violationCount > 0
                      ? Math.max(
                          8,
                          Math.round((veh.violationCount / maxVehViolations) * 100)
                        )
                      : 0
                  return (
                    <div
                      key={veh.vehicleId}
                      className="rounded border border-slate-200 bg-[#F5F7FA] p-3 space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-semibold text-[#101B2D]">
                          {veh.registrationNumber}
                        </span>
                        <span className="font-mono font-semibold text-[#101B2D]">
                          {veh.violationCount} violations
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                        <div
                          style={{ width: `${widthPct}%` }}
                          className="h-full rounded-full bg-[#F5A623]"
                        />
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {veh.paidChallans} Paid • {veh.pendingChallans} Pending Payment
                      </p>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Monthly Payment History */}
          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-[#101B2D]">
                Monthly Demo Payments
              </h2>
              <p className="text-xs text-slate-500">
                Successful simulated settlements only
              </p>
            </div>
            {monthlyPay.length === 0 ? (
              <div className="rounded border border-dashed border-slate-200 bg-[#F5F7FA] p-6 text-center text-xs text-slate-500">
                No successful demo payments in this window.
              </div>
            ) : (
              <div className="flex items-end gap-3 border-t border-slate-100 pt-6 h-44">
                {monthlyPay.map((m) => {
                  const h =
                    m.amountPaid > 0
                      ? Math.max(10, Math.round((m.amountPaid / maxPaid) * 100))
                      : 0
                  return (
                    <div
                      key={m.monthKey}
                      className="flex-1 h-full flex flex-col items-center justify-end gap-1.5"
                    >
                      <div className="flex h-28 w-full items-end justify-center">
                        <div
                          style={{ height: `${h}%` }}
                          className="w-6 rounded-t bg-emerald-600"
                          title={`${m.label}: ${formatInr(m.amountPaid)}`}
                        />
                      </div>
                      <span className="font-mono text-[10px] font-semibold text-slate-700">
                        {m.label}
                      </span>
                      <span className="font-mono text-[10px] text-slate-500">
                        {formatInr(m.amountPaid)}
                      </span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    )
  }

  const renderProfileSection = () => (
    <div className="space-y-5 max-w-3xl">
      <div>
        <h1 className="text-xl font-bold text-[#101B2D]">Profile &amp; Settings</h1>
        <p className="text-sm text-slate-600">
          Manage your simulated Citizen profile details and alert preferences.
        </p>
      </div>

      {preferenceSavedBanner && (
        <Alert variant="success" title="Preferences Updated (Local Session)">
          Notification preferences updated for this active browser session.
        </Alert>
      )}

      <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-lg font-semibold text-[#101B2D]">
              {user?.fullName}
            </h2>
            <p className="text-xs text-slate-500">{user?.email}</p>
          </div>
          <Badge variant="navy">Citizen Account</Badge>
        </div>

        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-sm">
          <div>
            <dt className="text-xs font-medium text-slate-500">Citizen User ID</dt>
            <dd className="mt-1 font-mono font-semibold text-[#101B2D]">{user?.id}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500">Phone Number</dt>
            <dd className="mt-1 font-medium text-slate-800">{user?.phone || 'Not provided'}</dd>
          </div>
        </dl>

        <div className="border-t border-slate-200 pt-5 space-y-3">
          <h3 className="text-sm font-semibold text-[#101B2D]">
            Notification Preferences (Simulated)
          </h3>
          <label
            htmlFor="citizen-email-alerts-pref"
            className="flex items-center justify-between rounded-md border border-slate-200 bg-[#F5F7FA] px-4 py-3 text-sm cursor-pointer"
          >
            <span>Receive E-Challan issuance email alerts</span>
            <input
              id="citizen-email-alerts-pref"
              name="emailAlertsEnabled"
              type="checkbox"
              checked={emailAlertsEnabled}
              onChange={(e) => setEmailAlertsEnabled(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-[#101B2D]"
            />
          </label>
          <label
            htmlFor="citizen-sms-alerts-pref"
            className="flex items-center justify-between rounded-md border border-slate-200 bg-[#F5F7FA] px-4 py-3 text-sm cursor-pointer"
          >
            <span>Receive SMS due-date reminders</span>
            <input
              id="citizen-sms-alerts-pref"
              name="smsAlertsEnabled"
              type="checkbox"
              checked={smsAlertsEnabled}
              onChange={(e) => setSmsAlertsEnabled(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-[#101B2D]"
            />
          </label>

          <div className="pt-2">
            <Button
              variant="primary"
              size="sm"
              onClick={() => setPreferenceSavedBanner(true)}
            >
              Save Local Preferences
            </Button>
          </div>
        </div>
      </div>
    </div>
  )

  return (
    <DashboardLayout
      portalLabel="Citizen Portal"
      currentSectionLabel={SECTION_TITLES[activeSection]}
      navItems={navItems}
      profilePath="/dashboard/citizen/profile"
      notificationRefreshToken={refreshTick}
    >
      <SectionErrorBoundary
        key={activeSection}
        sectionTitle={SECTION_TITLES[activeSection]}
        onRetry={loadCitizenData}
        onReturnOverview={() => navigate('/dashboard/citizen')}
      >
        {activeSection === 'overview' && renderOverview()}
        {activeSection === 'emergency-sos' && (
          <CitizenEmergencyReportForm
            user={user}
            onSubmitted={() => {
              setRefreshTick((t) => t + 1)
              pushToast({
                type: 'success',
                title: 'Emergency Report Recorded',
                message: 'Your SOS report has been saved to Firestore.',
              })
            }}
            onViewMyReports={() => navigate('/dashboard/citizen/my-emergencies')}
            onBackToOverview={() => navigate('/dashboard/citizen')}
          />
        )}
        {activeSection === 'my-emergencies' && (
          <div className="space-y-6">
            <CitizenEmergencyTrackingPanel currentUser={user} />
            <CitizenMyEmergencyReports
              reports={citizenEmergencyReports}
              loading={loading}
              error={error}
              onRetry={loadCitizenData}
              onOpenSosForm={() => navigate('/dashboard/citizen/emergency-sos')}
            />
          </div>
        )}
        {activeSection === 'vehicles' && renderVehiclesSection()}
        {activeSection === 'violations' && renderViolationsSection()}
        {activeSection === 'challans' && renderChallansSection()}
        {activeSection === 'appeals' && (
          <ChallanAppealsPanel
            appeals={citizenAppeals}
            challans={citizenData?.challans || []}
            loading={loading}
            error={error}
            onRetry={loadCitizenData}
            currentUser={user}
            onChanged={loadCitizenData}
            onNotify={pushToast}
          />
        )}
        {activeSection === 'payments' && renderPaymentsSection()}
        {activeSection === 'incidents' && (
          <IncidentManagementPanel
            incidents={citizenIncidents}
            loading={loading}
            error={error}
            onRetry={loadCitizenData}
            currentUser={user}
            onChanged={loadCitizenData}
            onNotify={pushToast}
          />
        )}
        {activeSection === 'grievances' && (
          <div className="space-y-6">
            <PageHeader
              eyebrow="Citizen Support & Grievances"
              title="Complaints & Grievances"
              description="Submit road safety complaints, payment disputes, or grievance inquiries directly to Traffic Administration and track status updates."
            />

            {grievanceFeedback && (
              <Alert variant={grievanceFeedback.type} title={grievanceFeedback.title}>
                {grievanceFeedback.message}
              </Alert>
            )}

            <form
              onSubmit={async (e) => {
                e.preventDefault()
                setGrievanceSubmitting(true)
                setGrievanceFeedback(null)
                const res = await adminGovernanceService.createGrievance(grievanceForm, user)
                setGrievanceSubmitting(false)
                if (!res.success) {
                  setGrievanceFeedback({ type: 'error', title: 'Submission Failed', message: res.error })
                  return
                }
                setGrievanceForm({
                  type: 'Complaint',
                  category: GRIEVANCE_CATEGORIES[0],
                  subject: '',
                  relatedRecordId: '',
                  priority: 'Medium',
                  description: '',
                })
                setGrievanceFeedback({ type: 'success', title: 'Submitted to Firestore', message: res.message })
                setRefreshTick((t) => t + 1)
              }}
              className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
            >
              <h2 className="text-sm font-bold text-[#101B2D]">Submit New Complaint / Grievance</h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <select
                  aria-label="Submission Type"
                  value={grievanceForm.type}
                  onChange={(e) => setGrievanceForm((p) => ({ ...p, type: e.target.value }))}
                  className="h-10 rounded-lg border border-slate-300 px-3 text-xs"
                >
                  {GRIEVANCE_TYPES.map((gt) => (
                    <option key={gt} value={gt}>
                      {gt}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Category"
                  value={grievanceForm.category}
                  onChange={(e) => setGrievanceForm((p) => ({ ...p, category: e.target.value }))}
                  className="h-10 rounded-lg border border-slate-300 px-3 text-xs"
                >
                  {GRIEVANCE_CATEGORIES.map((gc) => (
                    <option key={gc} value={gc}>
                      {gc}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Priority"
                  value={grievanceForm.priority}
                  onChange={(e) => setGrievanceForm((p) => ({ ...p, priority: e.target.value }))}
                  className="h-10 rounded-lg border border-slate-300 px-3 text-xs"
                >
                  <option value="Low">Low Priority</option>
                  <option value="Medium">Medium Priority</option>
                  <option value="High">High Priority</option>
                </select>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <InputField
                  id="citizen-grievance-subject"
                  label="Subject *"
                  placeholder="Brief summary of complaint or grievance"
                  value={grievanceForm.subject}
                  onChange={(e) => setGrievanceForm((p) => ({ ...p, subject: e.target.value }))}
                  required
                />
                <InputField
                  id="citizen-grievance-ref"
                  label="Related Challan / Violation ID (Optional)"
                  placeholder="e.g., STMS-2026-000001"
                  value={grievanceForm.relatedRecordId}
                  onChange={(e) => setGrievanceForm((p) => ({ ...p, relatedRecordId: e.target.value }))}
                />
              </div>
              <div>
                <label htmlFor="citizen-grievance-desc" className="block text-xs font-semibold text-[#17243A] mb-1">
                  Detailed Statement *
                </label>
                <textarea
                  id="citizen-grievance-desc"
                  rows={3}
                  required
                  minLength={15}
                  value={grievanceForm.description}
                  onChange={(e) => setGrievanceForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Describe the issue clearly (minimum 15 characters)..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <Button variant="primary" size="sm" type="submit" disabled={grievanceSubmitting}>
                {grievanceSubmitting ? 'Submitting...' : 'Submit Complaint / Grievance'}
              </Button>
            </form>

            <DataTable
              loading={loading}
              rows={citizenGrievances}
              rowKey="grievanceId"
              emptyTitle="No complaints or grievances filed"
              emptyDescription="Your submitted complaints and administrative responses will appear here."
              columns={[
                { key: 'grievanceId', label: 'Reference', render: (g) => <span className="font-mono text-xs font-semibold">{g.grievanceId}</span> },
                { key: 'type', label: 'Type' },
                { key: 'category', label: 'Category' },
                { key: 'subject', label: 'Subject' },
                { key: 'status', label: 'Status', render: (g) => <StatusBadge status={g.status} /> },
                { key: 'adminNotes', label: 'Admin Response', render: (g) => <span className="text-xs text-slate-600">{g.adminNotes || 'Pending review'}</span> },
              ]}
            />
          </div>
        )}
        {activeSection === 'mobility-hub' && (
          <CitizenMobilityHubPanel currentUser={user} />
        )}
        {activeSection === 'traffic-map' && (
          <Suspense
            fallback={
              <div className="rounded-xl border border-[#DDE5F0] bg-[#0B1220] p-10 text-center text-sm text-slate-300">
                Loading Interactive Live Traffic Map...
              </div>
            }
          >
            <LiveTrafficMap
              junctions={[]}
              incidents={citizenIncidents}
              emergencies={[]}
              violations={[]}
            />
          </Suspense>
        )}
        {activeSection === 'road-alerts' && (
          <div className="space-y-5">
            <RoadClosureManagerPanel readOnly={true} />
            <SchoolAndEventSafetyPanel readOnly={true} />
            <PublicFineCalculatorPanel />
            <VehicleCompliancePanel />
            <PageHeader
              eyebrow="Public Safety Feed"
              title="City Road Alerts & Advisories"
              description="Anonymized hazard and closure notices published by Traffic Administration."
              badges={<Badge variant="cyan">Zero PII Public Advisories</Badge>}
            />
            {roadAlerts.length === 0 ? (
              <EmptyState
                title="No active road alerts"
                description="Published public traffic advisories and road closure notices appear here."
              />
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {roadAlerts.map((n) => (
                  <div key={n.id} className="clay-card border border-slate-200 bg-white p-5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-[#101B32]">{n.id}</span>
                      <StatusBadge status={n.severity} />
                    </div>
                    <p className="text-sm font-bold text-[#17243A]">{n.category} — {n.location}</p>
                    <p className="text-xs text-[#74839A]">{n.summary}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        {activeSection === 'insights' && renderPersonalInsightsSection()}
        {activeSection === 'notifications' && (
          <div className="space-y-6">
            <PersistentNotificationCenter
              userId={user?.uid}
              role="citizen"
              enableSoundControls={false}
              onNavigate={(path) => navigate(path)}
            />
            {renderNotificationsSection()}
          </div>
        )}
        {activeSection === 'profile' && renderProfileSection()}
      </SectionErrorBoundary>

      <EvidenceModal
        record={selectedEvidence}
        onClose={() => setSelectedEvidence(null)}
        canReview={false}
      />

      <ViolationDetailsModal
        key={`citizen-vio-${selectedViolationDetails?.violationId || 'none'}`}
        violation={selectedViolationDetails}
        viewerRole="citizen"
        onClose={() => setSelectedViolationDetails(null)}
      />

      <VehicleFormModal
        key={
          vehicleFormState
            ? `citizen-vform-${vehicleFormState.mode}-${vehicleFormState.vehicle?.vehicleId || 'new'}`
            : 'citizen-vform-closed'
        }
        isOpen={Boolean(vehicleFormState)}
        mode={vehicleFormState?.mode || 'register'}
        initialVehicle={vehicleFormState?.vehicle || null}
        ownerLabel={`${user?.fullName} (${user?.id})`}
        isSubmitting={isVehicleSaving}
        serverError={vehicleFormError}
        serverFieldErrors={vehicleFormFieldErrors}
        onClose={() => setVehicleFormState(null)}
        onSubmit={handleVehicleFormSubmit}
      />

      <SectionErrorBoundary
        key={`citizen-veh-modal-${vehicleDetailsTarget?.vehicleId || 'none'}`}
        sectionTitle="Vehicle Details Drawer"
        onRetry={() => setVehicleDetailsTarget(null)}
      >
        <VehicleDetailsModal
          vehicle={vehicleDetailsTarget}
          onClose={() => setVehicleDetailsTarget(null)}
          showOwnerDetails={false}
        />
      </SectionErrorBoundary>

      <ConfirmVehicleActionModal
        key={
          confirmVehicleAction
            ? `citizen-vconfirm-${confirmVehicleAction.type}-${confirmVehicleAction.vehicle?.vehicleId}`
            : 'citizen-vconfirm-closed'
        }
        actionState={confirmVehicleAction}
        isSubmitting={isVehicleSaving}
        onClose={() => setConfirmVehicleAction(null)}
        onConfirm={handleWithdrawVehicle}
      />

      <DigitalChallanModal
        challan={selectedChallanDetails}
        viewerRole="citizen"
        onClose={() => setSelectedChallanDetails(null)}
        onPayNow={handleGoToPayChallan}
        onViewReceipt={(challan) =>
          handleOpenDemoReceipt(challan.paymentId || challan.challanId)
        }
        onInspectViolation={(violationId) => {
          const match = (citizenData?.violations || []).find(
            (v) => v.violationId === violationId || v.id === violationId
          )
          if (match) {
            setSelectedChallanDetails(null)
            setSelectedViolationDetails(match)
          }
        }}
      />

      <DemoReceiptModal
        receipt={selectedReceipt}
        onClose={() => setSelectedReceipt(null)}
      />

      <QrBadgeModal
        open={Boolean(qrBadgeTarget)}
        onClose={() => setQrBadgeTarget(null)}
        kind={qrBadgeTarget?.kind}
        recordId={qrBadgeTarget?.recordId}
        displayTitle={qrBadgeTarget?.displayTitle}
        subtitle={qrBadgeTarget?.subtitle}
      />
    </DashboardLayout>
  )
}
