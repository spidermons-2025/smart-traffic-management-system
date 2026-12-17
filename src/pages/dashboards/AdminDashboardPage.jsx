import { lazy, Suspense, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  Activity,
  AlertTriangle,
  Ambulance,
  BarChart3,
  Box,
  Car,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  CreditCard,
  Download,
  Eye,
  FileCheck2,
  FileText,
  Folder,
  FolderOpen,
  Gavel,
  IndianRupee,
  LayoutDashboard,
  LayoutList,
  ListChecks,
  Map as MapIcon,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  Printer,
  Receipt,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Siren,
  TrafficCone,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react'
import { AdminOverviewSection } from '../../components/admin/AdminOverviewSection'
import { AuditLogsPanel } from '../../components/admin/AuditLogsPanel'
import { AnalyticsDrillDownModal } from '../../components/analytics/AnalyticsDrillDownModal'
import { AnalyticsFilterBar } from '../../components/analytics/AnalyticsFilterBar'
import { CategoryAnalyticsPanel } from '../../components/analytics/CategoryAnalyticsPanel'
import { FinancialAnalyticsPanel } from '../../components/analytics/FinancialAnalyticsPanel'
import { ForecastingPanel } from '../../components/analytics/ForecastingPanel'
import { HotspotsPanel } from '../../components/analytics/HotspotsPanel'
import { InteractiveTrendChart } from '../../components/analytics/InteractiveTrendChart'
import { PeakHoursPanel } from '../../components/analytics/PeakHoursPanel'
import { RepeatOffendersPanel } from '../../components/analytics/RepeatOffendersPanel'
import { CancelChallanModal } from '../../components/challans/CancelChallanModal'
import { ChallanAppealsPanel } from '../../components/challans/ChallanAppealsPanel'
import { DemoReceiptModal } from '../../components/challans/DemoReceiptModal'
import { DigitalChallanModal } from '../../components/challans/DigitalChallanModal'
import { DataTable } from '../../components/dashboard/DataTable'
import { StatCard } from '../../components/dashboard/StatCard'
import { StatusBadge } from '../../components/dashboard/StatusBadge'
import { UpcomingModulePlaceholder } from '../../components/dashboard/UpcomingModulePlaceholder'
import { EvidenceVaultPanel } from '../../components/evidence/EvidenceVaultPanel'
import { AdaptiveSignalSimulator } from '../../components/mobility/AdaptiveSignalSimulator'
import { EmergencyCorridorPanel } from '../../components/mobility/EmergencyCorridorPanel'
import { IncidentManagementPanel } from '../../components/mobility/IncidentManagementPanel'
import { JunctionManagementPanel } from '../../components/mobility/JunctionManagementPanel'
import EscalationCenterPanel from '../../components/mobility/EscalationCenterPanel'
import PersistentNotificationCenter from '../../components/notifications/PersistentNotificationCenter'
import { ActiveCitizenBroadcastAlertsCard } from '../../components/emergency/ActiveCitizenBroadcastAlertsCard'
import { RoadClosureManagerPanel } from '../../components/v4/RoadClosureManagerPanel'
import { StolenVehiclePanel } from '../../components/v4/StolenVehiclePanel'
import { SystemHealthPanel } from '../../components/v4/SystemHealthPanel'
import { VehicleCompliancePanel } from '../../components/v4/VehicleCompliancePanel'
import { CityResourcePlannerPanel } from '../../components/v4/CityResourcePlannerPanel'
import { SchoolAndEventSafetyPanel } from '../../components/v5/SchoolAndEventSafetyPanel'
import { CityPlanningSuitePanel } from '../../components/v5/CityPlanningSuitePanel'
import { SectionErrorBoundary } from '../../components/common/SectionErrorBoundary'

const LiveTrafficMap = lazy(() =>
  import('../../components/mobility/LiveTrafficMap').then((m) => ({
    default: m.LiveTrafficMap,
  }))
)
import { useToast } from '../../context/useToast'
import { Alert } from '../../components/ui/Alert'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { InputField } from '../../components/ui/InputField'
import { ConfirmVehicleActionModal } from '../../components/vehicles/ConfirmVehicleActionModal'
import { VehicleDetailsModal } from '../../components/vehicles/VehicleDetailsModal'
import { VehicleFormModal } from '../../components/vehicles/VehicleFormModal'
import { AssignOfficerModal } from '../../components/violations/AssignOfficerModal'
import { ViolationDetailsModal } from '../../components/violations/ViolationDetailsModal'
import { ViolationTypeFormModal } from '../../components/violations/ViolationTypeFormModal'
import { useAuth } from '../../context/useAuth'
import { DashboardLayout } from '../../layouts/DashboardLayout'
import {
  CHALLAN_STATUSES,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
} from '../../constants/challanConstants'
import { VEHICLE_STATUSES, VEHICLE_TYPES } from '../../constants/vehicleConstants'
import {
  VIOLATION_VEHICLE_CATEGORIES,
  VIOLATION_WORKFLOW_STATUSES,
} from '../../constants/violationConstants'
import { analyticsService } from '../../services/analyticsService'
import { dashboardDataService } from '../../services/dashboardDataService'
import { downloadCsvReport } from '../../utils/csvExport'
import { formatAppErrorMessage } from '../../utils/errorMessages'
import { formatInr } from '../../utils/formatters'

const SmartCityDigitalTwin = lazy(() =>
  import('../../components/mobility/SmartCityDigitalTwin').then((m) => ({
    default: m.SmartCityDigitalTwin,
  }))
)

const ReportStudioPanel = lazy(() =>
  import('../../components/reports/ReportStudioPanel').then((m) => ({
    default: m.ReportStudioPanel,
  }))
)

const CitizenManagementModule = lazy(() =>
  import('../../components/admin/CitizenManagementModule').then((m) => ({
    default: m.CitizenManagementModule,
  }))
)

const OfficialManagementModule = lazy(() =>
  import('../../components/admin/OfficialManagementModule').then((m) => ({
    default: m.OfficialManagementModule,
  }))
)

const EmergencyCommandCenter = lazy(() =>
  import('../../components/emergency/EmergencyCommandCenter').then((m) => ({
    default: m.EmergencyCommandCenter,
  }))
)

const ADMIN_NAV_ITEMS = [
  { sectionGroup: 'Command & Mobility', label: 'Command Center', to: '/dashboard/admin', end: true, icon: LayoutDashboard },
  { sectionGroup: 'Command & Mobility', label: '3D Digital Twin', to: '/dashboard/admin/digital-twin', icon: Box },
  { sectionGroup: 'Command & Mobility', label: 'Live Traffic Map', to: '/dashboard/admin/traffic-map', icon: MapIcon },
  { sectionGroup: 'Command & Mobility', label: 'Junction Management', to: '/dashboard/admin/junctions', icon: TrafficCone },
  { sectionGroup: 'Command & Mobility', label: 'Signal Simulator', to: '/dashboard/admin/signal-simulator', icon: Activity },
  { sectionGroup: 'Command & Mobility', label: 'Emergency Ops', to: '/dashboard/admin/emergency', icon: Ambulance },
  { sectionGroup: 'A. Citizen Management', label: 'Citizen Management', to: '/dashboard/admin/citizens', icon: Users },
  { sectionGroup: 'A. Citizen Management', label: 'Vehicle Registry', to: '/dashboard/admin/vehicles', icon: Car },
  { sectionGroup: 'A. Citizen Management', label: 'Violation Management', to: '/dashboard/admin/violations', icon: ShieldAlert },
  { sectionGroup: 'A. Citizen Management', label: 'E-Challan Management', to: '/dashboard/admin/challans', icon: FileText },
  { sectionGroup: 'A. Citizen Management', label: 'Challan Appeals', to: '/dashboard/admin/appeals', icon: Gavel },
  { sectionGroup: 'A. Citizen Management', label: 'Payment Records', to: '/dashboard/admin/payments', icon: CreditCard },
  { sectionGroup: 'B. Official Management', label: 'Official Management', to: '/dashboard/admin/officials', icon: ShieldCheck },
  { sectionGroup: 'B. Official Management', label: 'All Directory Users', to: '/dashboard/admin/users', icon: UserCheck },
  { sectionGroup: 'C. Emergency Management', label: 'Emergency Command Center', to: '/dashboard/admin/emergency-management', icon: Siren },
  { sectionGroup: 'Operations & Intelligence', label: 'Incident Management', to: '/dashboard/admin/incidents', icon: AlertTriangle },
  { sectionGroup: 'Operations & Intelligence', label: 'Evidence Vault', to: '/dashboard/admin/evidence', icon: FileCheck2 },
  { sectionGroup: 'Operations & Intelligence', label: 'Operations & Health', to: '/dashboard/admin/operations', icon: Activity },
  { sectionGroup: 'Operations & Intelligence', label: 'Violation Categories', to: '/dashboard/admin/violation-types', icon: ListChecks },
  { sectionGroup: 'Operations & Intelligence', label: 'Analytics & Reports', to: '/dashboard/admin/analytics', icon: BarChart3 },
  { sectionGroup: 'Operations & Intelligence', label: 'Report Studio', to: '/dashboard/admin/reports', icon: Download },
  { sectionGroup: 'Operations & Intelligence', label: 'Audit Logs', to: '/dashboard/admin/audit-logs', icon: FileText },
  { sectionGroup: 'Operations & Intelligence', label: 'Settings', to: '/dashboard/admin/settings', icon: Settings },
]

const SECTION_TITLES = {
  overview: 'Command Center',
  'digital-twin': '3D Smart City Digital Twin',
  'traffic-map': 'Live Traffic Map',
  junctions: 'Junction Management',
  'signal-simulator': 'Signal Simulator',
  emergency: 'Emergency Operations',
  'emergency-management': 'Emergency Command Center',
  operations: 'Operations, Stolen Registry & System Health',
  incidents: 'Incident Management',
  citizens: 'Citizen Management',
  officials: 'Official Management',
  users: 'User Management',
  officers: 'Official Management',
  vehicles: 'Vehicle Registry',
  violations: 'Violation Management',
  'violation-types': 'Violation Categories',
  evidence: 'Digital Evidence Vault',
  challans: 'E-Challan Management',
  appeals: 'Challan Appeals',
  payments: 'Payment Records',
  analytics: 'Analytics & Reports',
  reports: 'Advanced Report Studio',
  'audit-logs': 'Audit Logs',
  settings: 'Settings',
}

const DEFAULT_ANALYTICS_FILTERS = {
  timeRange: 'all',
  dateFrom: '',
  dateTo: '',
  violationTypeId: 'all',
  vehicleType: 'all',
  location: 'all',
  reviewStatus: 'all',
  challanStatus: 'all',
  granularity: 'monthly',
  repeatMode: 'vehicles',
  minRepeatViolations: 2,
}

/**
 * Enterprise Administration Dashboard supporting Overview metrics, User & Officer
 * previews, mock registry views, and clearly labeled Phase 3 placeholders.
 */
export function AdminDashboardPage() {
  const { section = 'overview', subSection = '' } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const { pushToast } = useToast()
  const activeSection = SECTION_TITLES[section] ? section : 'overview'

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [overviewData, setOverviewData] = useState(null)

  // User Management filters
  const [userSearch, setUserSearch] = useState('')
  const [userRoleFilter, setUserRoleFilter] = useState('all')
  const [userStatusFilter, setUserStatusFilter] = useState('all')
  const [usersList, setUsersList] = useState([])

  // Officer search filter passed to violation/incident components
  const [officerSearch] = useState('')
  const [officerZoneFilter] = useState('all')
  const [officersList, setOfficersList] = useState([])

  // Vehicle / Violation / Challan / Payment state
  const [vehicleSearch, setVehicleSearch] = useState('')
  const [vehicleTypeFilter, setVehicleTypeFilter] = useState('all')
  const [vehicleStatusFilter, setVehicleStatusFilter] = useState('all')
  const [allVehiclesList, setAllVehiclesList] = useState([])
  const [vehiclesList, setVehiclesList] = useState([])
  const [vehicleFeedback, setVehicleFeedback] = useState(null)
  const [selectedVehicleDetails, setSelectedVehicleDetails] = useState(null)
  const [editingVehicle, setEditingVehicle] = useState(null)
  const [vehicleEditError, setVehicleEditError] = useState('')
  const [vehicleEditFieldErrors, setVehicleEditFieldErrors] = useState({})
  const [confirmVehicleAction, setConfirmVehicleAction] = useState(null)
  const [isVehicleMutating, setIsVehicleMutating] = useState(false)

  // Violation Management & Violation Types state (Phase 4)
  const [violationSearch, setViolationSearch] = useState('')
  const [violationTypeFilter, setViolationTypeFilter] = useState('all')
  const [violationStatusFilter, setViolationStatusFilter] = useState('all')
  const [violationOfficerFilter, setViolationOfficerFilter] = useState('all')
  const [violationDateFrom, setViolationDateFrom] = useState('')
  const [violationDateTo, setViolationDateTo] = useState('')
  const [allViolationsList, setAllViolationsList] = useState([])
  const [violationsList, setViolationsList] = useState([])
  const [violationFeedback, setViolationFeedback] = useState(null)
  const [assignTargetViolation, setAssignTargetViolation] = useState(null)
  const [isViolationMutating, setIsViolationMutating] = useState(false)
  const [violationViewMode, setViolationViewMode] = useState('folders')
  const [expandedOwnerFolders, setExpandedOwnerFolders] = useState({})
  const [expandedVehicleFolders, setExpandedVehicleFolders] = useState({})

  const [vtSearch, setVtSearch] = useState('')
  const [vtCategoryFilter, setVtCategoryFilter] = useState('all')
  const [vtStatusFilter, setVtStatusFilter] = useState('all')
  const [allViolationTypes, setAllViolationTypes] = useState([])
  const [violationTypesList, setViolationTypesList] = useState([])
  const [vtModalState, setVtModalState] = useState(null)
  const [vtServerError, setVtServerError] = useState('')
  const [vtFieldErrors, setVtFieldErrors] = useState({})
  const [vtFeedback, setVtFeedback] = useState(null)
  const [isVtSaving, setIsVtSaving] = useState(false)

  // Phase 5 E-Challan & Demo Payment state
  const [challanSearch, setChallanSearch] = useState('')
  const [challanStatusFilter, setChallanStatusFilter] = useState('all')
  const [challanTypeFilter, setChallanTypeFilter] = useState('all')
  const [challanPaymentStatusFilter, setChallanPaymentStatusFilter] = useState('all')
  const [challanDateFrom, setChallanDateFrom] = useState('')
  const [challanDateTo, setChallanDateTo] = useState('')
  const [challansList, setChallansList] = useState([])
  const [challanStats, setChallanStats] = useState(null)
  const [selectedChallanDetails, setSelectedChallanDetails] = useState(null)
  const [cancelTargetChallan, setCancelTargetChallan] = useState(null)
  const [cancelChallanError, setCancelChallanError] = useState('')
  const [isChallanMutating, setIsChallanMutating] = useState(false)
  const [challanFeedback, setChallanFeedback] = useState(null)

  const [paymentSearch, setPaymentSearch] = useState('')
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('all')
  const [paymentMethodFilter, setPaymentMethodFilter] = useState('all')
  const [paymentDateFrom, setPaymentDateFrom] = useState('')
  const [paymentDateTo, setPaymentDateTo] = useState('')
  const [paymentsList, setPaymentsList] = useState([])
  const [paymentStats, setPaymentStats] = useState(null)
  const [selectedReceipt, setSelectedReceipt] = useState(null)

  // Phase 6 Analytics & Road Safety Intelligence state
  const [analyticsFilters, setAnalyticsFilters] = useState(DEFAULT_ANALYTICS_FILTERS)
  const [analyticsData, setAnalyticsData] = useState(null)
  const [analyticsDrillDown, setAnalyticsDrillDown] = useState(null)

  const [selectedViolationDetails, setSelectedViolationDetails] = useState(null)
  const [junctionsList, setJunctionsList] = useState([])
  const [incidentsList, setIncidentsList] = useState([])
  const [emergenciesList, setEmergenciesList] = useState([])
  const [evidenceVaultList, setEvidenceVaultList] = useState([])
  const [appealsList, setAppealsList] = useState([])
  const [citizenBroadcastAlerts, setCitizenBroadcastAlerts] = useState([])
  const [refreshTick, setRefreshTick] = useState(0)

  const loadSectionData = () => {
    setLoading(true)
    setError('')
    setRefreshTick((t) => t + 1)
  }

  // Base dashboard initialization (independent of filter keystrokes)
  useEffect(() => {
    let active = true
    Promise.all([
      dashboardDataService.getAdminDashboardData(),
      dashboardDataService.getAllVehicles(),
      dashboardDataService.getAllViolations(),
      dashboardDataService.getViolationTypes(),
      dashboardDataService.getChallanStatistics(),
      dashboardDataService.getPaymentStatistics(),
      dashboardDataService.getJunctions().catch(() => []),
      dashboardDataService.getIncidents(user).catch(() => []),
      dashboardDataService.getEmergencyOperations().catch(() => []),
      dashboardDataService.getEvidenceVaultRecords(user).catch(() => []),
      dashboardDataService.getAppeals(user).catch(() => []),
    ])
      .then(
        ([
          overview,
          allVehicles,
          allViolations,
          allTypes,
          cStats,
          pStats,
          junctions,
          incidents,
          emergencies,
          evVault,
          appeals,
        ]) => {
          if (!active) return
          setOverviewData(overview)
          setAllVehiclesList(allVehicles)
          setAllViolationsList(allViolations)
          setAllViolationTypes(allTypes)
          setChallanStats(cStats)
          setPaymentStats(pStats)
          setJunctionsList(junctions)
          setIncidentsList(incidents)
          setEmergenciesList(emergencies)
          setEvidenceVaultList(evVault)
          setAppealsList(appeals)
          setError('')
          setLoading(false)
        }
      )
      .catch((err) => {
        if (!active) return
        setError(formatAppErrorMessage(err, 'administrative dashboard records'))
        setLoading(false)
      })

    return () => {
      active = false
    }
  }, [user, refreshTick])

  // Scoped, debounced filter effects (preventing 19-query fan-out per keystroke)
  useEffect(() => {
    let active = true
    const timer = setTimeout(() => {
      dashboardDataService
        .getUsers({ search: userSearch, role: userRoleFilter, status: userStatusFilter })
        .then((users) => {
          if (active) setUsersList(users)
        })
        .catch((err) => {
          if (active) setError(formatAppErrorMessage(err, 'user directory'))
        })
    }, userSearch ? 250 : 0)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [userSearch, userRoleFilter, userStatusFilter, refreshTick])

  useEffect(() => {
    let active = true
    const timer = setTimeout(() => {
      dashboardDataService
        .getOfficers({ search: officerSearch, zone: officerZoneFilter })
        .then((officers) => {
          if (active) setOfficersList(officers)
        })
        .catch(() => {})
    }, officerSearch ? 250 : 0)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [officerSearch, officerZoneFilter, refreshTick])

  useEffect(() => {
    let active = true
    const timer = setTimeout(() => {
      dashboardDataService
        .searchVehicles({
          query: vehicleSearch,
          vehicleType: vehicleTypeFilter,
          status: vehicleStatusFilter,
        })
        .then((filteredVehicles) => {
          if (active) setVehiclesList(filteredVehicles)
        })
        .catch(() => {})
    }, vehicleSearch ? 250 : 0)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [vehicleSearch, vehicleTypeFilter, vehicleStatusFilter, refreshTick])

  useEffect(() => {
    let active = true
    const timer = setTimeout(() => {
      dashboardDataService
        .getAllViolations({
          search: violationSearch,
          violationTypeId: violationTypeFilter,
          status: violationStatusFilter,
          officerId: violationOfficerFilter,
          dateFrom: violationDateFrom,
          dateTo: violationDateTo,
        })
        .then((filteredViolations) => {
          if (active) setViolationsList(filteredViolations)
        })
        .catch(() => {})
    }, violationSearch ? 250 : 0)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [
    violationSearch,
    violationTypeFilter,
    violationStatusFilter,
    violationOfficerFilter,
    violationDateFrom,
    violationDateTo,
    refreshTick,
  ])

  useEffect(() => {
    let active = true
    const timer = setTimeout(() => {
      dashboardDataService
        .getViolationTypes({
          search: vtSearch,
          category: vtCategoryFilter,
          status: vtStatusFilter,
        })
        .then((filteredTypes) => {
          if (active) setViolationTypesList(filteredTypes)
        })
        .catch(() => {})
    }, vtSearch ? 250 : 0)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [vtSearch, vtCategoryFilter, vtStatusFilter, refreshTick])

  useEffect(() => {
    let active = true
    const timer = setTimeout(() => {
      dashboardDataService
        .searchChallans({
          search: challanSearch,
          status: challanStatusFilter,
          violationTypeId: challanTypeFilter,
          paymentStatus: challanPaymentStatusFilter,
          dateFrom: challanDateFrom,
          dateTo: challanDateTo,
        })
        .then((challans) => {
          if (active) setChallansList(challans)
        })
        .catch(() => {})
    }, challanSearch ? 250 : 0)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [
    challanSearch,
    challanStatusFilter,
    challanTypeFilter,
    challanPaymentStatusFilter,
    challanDateFrom,
    challanDateTo,
    refreshTick,
  ])

  useEffect(() => {
    let active = true
    const timer = setTimeout(() => {
      dashboardDataService
        .getAllPayments({
          search: paymentSearch,
          paymentStatus: paymentStatusFilter,
          paymentMethod: paymentMethodFilter,
          dateFrom: paymentDateFrom,
          dateTo: paymentDateTo,
        })
        .then((payments) => {
          if (active) setPaymentsList(payments)
        })
        .catch(() => {})
    }, paymentSearch ? 250 : 0)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [
    paymentSearch,
    paymentStatusFilter,
    paymentMethodFilter,
    paymentDateFrom,
    paymentDateTo,
    refreshTick,
  ])

  useEffect(() => {
    let active = true
    analyticsService
      .getAdminAnalytics(analyticsFilters)
      .then((adminAnalytics) => {
        if (active) setAnalyticsData(adminAnalytics)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [analyticsFilters, refreshTick])

  const renderOverview = () => (
    <AdminOverviewSection
      overviewData={overviewData}
      loading={loading}
      error={error}
      onRetry={loadSectionData}
      onNavigate={navigate}
      onInspectViolation={setSelectedViolationDetails}
    />
  )

  const renderUsersSection = () => (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#101B2D]">User Management</h1>
          <p className="text-sm text-slate-600">
            Searchable and filterable directory of Citizen, Traffic Official, and Administrator accounts in Cloud Firestore.
          </p>
        </div>
        <Badge variant="neutral">{usersList.length} Matching Users</Badge>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-12">
        <div className="sm:col-span-6">
          <InputField
            id="admin-user-search"
            placeholder="Search by User ID, Name, or Email..."
            leftIcon={Search}
            value={userSearch}
            onChange={(e) => setUserSearch(e.target.value)}
          />
        </div>
        <div className="sm:col-span-3">
          <select
            id="admin-user-role-filter"
            name="userRoleFilter"
            aria-label="Filter by role"
            value={userRoleFilter}
            onChange={(e) => setUserRoleFilter(e.target.value)}
            className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-[#101B2D] focus:outline-none"
          >
            <option value="all">All Roles</option>
            <option value="Citizen">Citizen</option>
            <option value="Official">Official</option>
            <option value="Administrator">Administrator</option>
          </select>
        </div>
        <div className="sm:col-span-3">
          <select
            id="admin-user-status-filter"
            name="userStatusFilter"
            aria-label="Filter by account status"
            value={userStatusFilter}
            onChange={(e) => setUserStatusFilter(e.target.value)}
            className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-[#101B2D] focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Pending Verification">Pending Verification</option>
            <option value="Suspended">Suspended</option>
            <option value="On Leave">On Leave</option>
          </select>
        </div>
      </div>

      <DataTable
        loading={loading}
        error={error}
        onRetry={loadSectionData}
        rows={usersList}
        columns={[
          {
            key: 'id',
            label: 'User ID',
            render: (u) => <span className="font-mono text-xs font-semibold">{u.id}</span>,
          },
          {
            key: 'fullName',
            label: 'Name',
            render: (u) => <span className="font-medium text-[#101B2D]">{u.fullName}</span>,
          },
          { key: 'email', label: 'Email' },
          {
            key: 'role',
            label: 'Role',
            render: (u) => <Badge variant={u.role === 'Administrator' ? 'navy' : 'neutral'}>{u.role}</Badge>,
          },
          {
            key: 'status',
            label: 'Account Status',
            render: (u) => <StatusBadge status={u.status} />,
          },
          {
            key: 'registrationDate',
            label: 'Registration Date',
            render: (u) => <span className="font-mono text-xs">{u.registrationDate || '—'}</span>,
          },
        ]}
      />
    </div>
  )

  const handleVehicleEditSubmit = async (formValues) => {
    if (!editingVehicle) return
    setIsVehicleMutating(true)
    setVehicleEditError('')
    setVehicleEditFieldErrors({})

    const result = await dashboardDataService.updateVehicle(
      editingVehicle.vehicleId,
      formValues,
      user
    )
    setIsVehicleMutating(false)

    if (!result.success) {
      setVehicleEditError(result.error || 'Unable to update vehicle metadata.')
      if (result.fieldErrors) setVehicleEditFieldErrors(result.fieldErrors)
      return
    }

    setEditingVehicle(null)
    setVehicleFeedback({
      type: 'success',
      title: 'Vehicle Metadata Updated',
      message: result.message,
    })
    setRefreshTick((t) => t + 1)
  }

  const handleConfirmVehicleAction = async (rejectionReason) => {
    if (!confirmVehicleAction) return
    const { type, vehicle } = confirmVehicleAction
    setIsVehicleMutating(true)

    let result
    if (type === 'approve') {
      result = await dashboardDataService.approveVehicle(vehicle.vehicleId, user)
    } else if (type === 'reject') {
      result = await dashboardDataService.rejectVehicle(
        vehicle.vehicleId,
        rejectionReason,
        user
      )
    } else if (type === 'suspend') {
      result = await dashboardDataService.suspendVehicle(
        vehicle.vehicleId,
        { suspend: true },
        user
      )
    } else if (type === 'reactivate') {
      result = await dashboardDataService.suspendVehicle(
        vehicle.vehicleId,
        { suspend: false },
        user
      )
    }

    setIsVehicleMutating(false)
    setConfirmVehicleAction(null)

    if (!result?.success) {
      setVehicleFeedback({
        type: 'error',
        title: 'Vehicle Action Failed',
        message: result?.error || 'Could not complete operation.',
      })
      return
    }

    setVehicleFeedback({
      type: 'success',
      title: 'Vehicle Status Updated',
      message: result.message,
    })
    setRefreshTick((t) => t + 1)
  }

  const renderVehiclesSection = () => {
    const totalVehicles = allVehiclesList.length
    const verifiedVehicles = allVehiclesList.filter(
      (v) => v.status === 'Verified'
    ).length
    const pendingRegistrations = allVehiclesList.filter(
      (v) => v.status === 'Pending Verification'
    ).length
    const rejectedRegistrations = allVehiclesList.filter(
      (v) => v.status === 'Rejected'
    ).length
    const suspendedVehicles = allVehiclesList.filter(
      (v) => v.status === 'Suspended'
    ).length

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#101B2D]">
              Vehicle Records &amp; Verification
            </h1>
            <p className="text-sm text-slate-600">
              Review citizen vehicle registrations, verify metadata, or suspend records.
            </p>
          </div>
          <Badge variant="neutral">{vehiclesList.length} Matching Records</Badge>
        </div>

        {/* 5 Dataset-Derived Vehicle Statistics */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <StatCard
            label="Total Vehicles"
            value={totalVehicles}
            icon={Car}
            accent="navy"
          />
          <StatCard
            label="Verified Vehicles"
            value={verifiedVehicles}
            icon={CheckCircle2}
            accent="emerald"
          />
          <StatCard
            label="Pending Registrations"
            value={pendingRegistrations}
            icon={Clock}
            accent="amber"
          />
          <StatCard
            label="Rejected Registrations"
            value={rejectedRegistrations}
            icon={XCircle}
            accent="slate"
          />
          <StatCard
            label="Suspended Vehicles"
            value={suspendedVehicles}
            icon={PauseCircle}
            accent="slate"
          />
        </div>

        {vehicleFeedback && (
          <Alert variant={vehicleFeedback.type} title={vehicleFeedback.title}>
            {vehicleFeedback.message}
          </Alert>
        )}

        {/* Search & Filter Panel */}
        <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-12">
          <div className="sm:col-span-6">
            <InputField
              id="admin-vehicle-search"
              placeholder="Search by Registration Number or Owner Name..."
              leftIcon={Search}
              value={vehicleSearch}
              onChange={(e) => setVehicleSearch(e.target.value)}
            />
          </div>
          <div className="sm:col-span-3">
            <select
              id="admin-vehicle-type-filter"
              name="vehicleTypeFilter"
              aria-label="Filter by vehicle type"
              value={vehicleTypeFilter}
              onChange={(e) => setVehicleTypeFilter(e.target.value)}
              className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-[#101B2D] focus:outline-none"
            >
              <option value="all">All Vehicle Types</option>
              {VEHICLE_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-3">
            <select
              id="admin-vehicle-status-filter"
              name="vehicleStatusFilter"
              aria-label="Filter by verification status"
              value={vehicleStatusFilter}
              onChange={(e) => setVehicleStatusFilter(e.target.value)}
              className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-[#101B2D] focus:outline-none"
            >
              <option value="all">All Verification Statuses</option>
              {VEHICLE_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </div>
        </div>

        <DataTable
          loading={loading}
          error={error}
          onRetry={loadSectionData}
          rows={vehiclesList}
          columns={[
            {
              key: 'vehicleId',
              label: 'ID',
              render: (v) => (
                <span className="font-mono text-xs font-semibold whitespace-nowrap">
                  {v.vehicleId}
                </span>
              ),
            },
            {
              key: 'registrationNumber',
              label: 'Plate Number',
              render: (v) => (
                <span className="font-mono text-xs font-semibold text-[#101B2D] whitespace-nowrap">
                  {v.registrationNumber}
                </span>
              ),
            },
            { key: 'ownerName', label: 'Owner' },
            {
              key: 'manufacturer',
              label: 'Vehicle',
              render: (v) => (
                <div>
                  <p className="text-xs font-semibold text-[#17243A]">
                    {v.manufacturer} {v.model}
                  </p>
                  <p className="text-[11px] text-[#64748B]">
                    {v.vehicleType} • {v.fuelType}
                  </p>
                </div>
              ),
            },
            {
              key: 'registrationDate',
              label: 'Registered',
              render: (v) => (
                <span className="font-mono text-xs whitespace-nowrap">
                  {v.registrationDate}
                </span>
              ),
            },
            {
              key: 'status',
              label: 'Status',
              render: (v) => <StatusBadge status={v.status} />,
            },
            {
              key: 'actions',
              label: 'Actions',
              render: (v) => (
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedVehicleDetails(v)}
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    View
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setVehicleEditError('')
                      setVehicleEditFieldErrors({})
                      setEditingVehicle(v)
                    }}
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    Edit
                  </Button>
                  {(v.status === 'Pending Verification' || v.status === 'Rejected') && (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() =>
                        setConfirmVehicleAction({ type: 'approve', vehicle: v })
                      }
                    >
                      <CheckCircle2
                        className="h-3.5 w-3.5 text-[#F5A623]"
                        aria-hidden="true"
                      />
                      Approve
                    </Button>
                  )}
                  {v.status === 'Pending Verification' && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        setConfirmVehicleAction({ type: 'reject', vehicle: v })
                      }
                      className="border-red-300 text-red-700 hover:bg-red-50"
                    >
                      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      Reject
                    </Button>
                  )}
                  {v.status === 'Verified' && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        setConfirmVehicleAction({ type: 'suspend', vehicle: v })
                      }
                      className="border-amber-300 text-amber-800 hover:bg-[#FEF3D9]"
                    >
                      <PauseCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      Suspend
                    </Button>
                  )}
                  {v.status === 'Suspended' && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        setConfirmVehicleAction({ type: 'reactivate', vehicle: v })
                      }
                    >
                      <PlayCircle className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                      Reactivate
                    </Button>
                  )}
                </div>
              ),
            },
          ]}
        />

        {/* Historical Activity Statistical Projection */}
        <ForecastingPanel violations={allViolationsList} incidents={incidentsList} />
      </div>
    )
  }

  const handleAssignOfficerConfirm = async (violationId, officerId, isReassign) => {
    setIsViolationMutating(true)
    const result = isReassign
      ? await dashboardDataService.reassignViolation(violationId, officerId, user)
      : await dashboardDataService.assignViolation(violationId, officerId, user)
    setIsViolationMutating(false)
    setAssignTargetViolation(null)

    if (!result.success) {
      setViolationFeedback({
        type: 'error',
        title: 'Assignment Failed',
        message: result.error,
      })
      return
    }

    setViolationFeedback({
      type: 'success',
      title: isReassign ? 'Case Reassigned' : 'Case Assigned',
      message: result.message,
    })
    setRefreshTick((t) => t + 1)
  }

  const handleViolationTypeSubmit = async (formValues) => {
    setIsVtSaving(true)
    setVtServerError('')
    setVtFieldErrors({})

    const result = vtModalState?.typeObj
      ? await dashboardDataService.updateViolationType(
          vtModalState.typeObj.typeId,
          formValues,
          user
        )
      : await dashboardDataService.createViolationType(formValues, user)

    setIsVtSaving(false)

    if (!result.success) {
      setVtServerError(result.error || 'Could not save violation type.')
      if (result.fieldErrors) setVtFieldErrors(result.fieldErrors)
      return
    }

    setVtModalState(null)
    setVtFeedback({
      type: 'success',
      title: vtModalState?.typeObj
        ? 'Violation Type Updated'
        : 'Violation Type Created',
      message: result.message,
    })
    setRefreshTick((t) => t + 1)
  }

  const handleToggleViolationTypeStatus = async (typeObj) => {
    const nextActive = typeObj.status !== 'Active'
    const result = await dashboardDataService.deactivateViolationType(
      typeObj.typeId,
      nextActive,
      user
    )
    if (!result.success) {
      setVtFeedback({
        type: 'error',
        title: 'Status Change Failed',
        message: result.error,
      })
      return
    }
    setVtFeedback({
      type: 'info',
      title: 'Category Status Updated',
      message: result.message,
    })
    setRefreshTick((t) => t + 1)
  }

  const renderViolationsSection = () => {
    const totalCount = allViolationsList.length
    const pendingCount = allViolationsList.filter((v) =>
      ['Pending Review', 'Assigned'].includes(v.reviewStatus)
    ).length
    const underReviewCount = allViolationsList.filter(
      (v) => v.reviewStatus === 'Under Review'
    ).length
    const approvedCount = allViolationsList.filter((v) =>
      ['Approved', 'Challan Issued'].includes(v.reviewStatus)
    ).length
    const rejectedCount = allViolationsList.filter(
      (v) => v.reviewStatus === 'Rejected'
    ).length
    const challanLinkedCount = allViolationsList.filter((v) =>
      Boolean(v.linkedChallan)
    ).length

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#101B2D]">
              Violation Management
            </h1>
            <p className="text-sm text-slate-600">
              Monitor manual and sample violation reports, assign officers, and inspect
              evidence &amp; review timelines.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
              <button
                type="button"
                onClick={() => setViolationViewMode('folders')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  violationViewMode === 'folders'
                    ? 'bg-[#101B2D] text-white'
                    : 'text-slate-600 hover:text-[#101B2D]'
                }`}
              >
                <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                Folder View
              </button>
              <button
                type="button"
                onClick={() => setViolationViewMode('table')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  violationViewMode === 'table'
                    ? 'bg-[#101B2D] text-white'
                    : 'text-slate-600 hover:text-[#101B2D]'
                }`}
              >
                <LayoutList className="h-3.5 w-3.5" aria-hidden="true" />
                Flat Table
              </button>
            </div>
            <Badge variant="neutral">{violationsList.length} Matching Violations</Badge>
          </div>
        </div>

        {/* 6 Dataset-Derived Violation Statistics */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <StatCard label="Total Violations" value={totalCount} icon={ShieldAlert} accent="navy" />
          <StatCard label="Pending / Assigned" value={pendingCount} icon={Clock} accent="amber" />
          <StatCard label="Under Review" value={underReviewCount} icon={Eye} accent="slate" />
          <StatCard label="Approved" value={approvedCount} icon={CheckCircle2} accent="emerald" />
          <StatCard label="Rejected" value={rejectedCount} icon={XCircle} accent="slate" />
          <StatCard label="Challan-Linked" value={challanLinkedCount} icon={FileText} accent="slate" />
        </div>

        {violationFeedback && (
          <Alert variant={violationFeedback.type} title={violationFeedback.title}>
            {violationFeedback.message}
          </Alert>
        )}

        {/* Advanced Search & Filters */}
        <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="md:col-span-4">
              <InputField
                id="admin-violation-search"
                placeholder="Search ID, Plate, Owner, Location..."
                leftIcon={Search}
                value={violationSearch}
                onChange={(e) => setViolationSearch(e.target.value)}
              />
            </div>
            <div className="md:col-span-3">
              <select
                id="admin-violation-type-filter"
                name="violationTypeFilter"
                aria-label="Filter by violation category"
                value={violationTypeFilter}
                onChange={(e) => setViolationTypeFilter(e.target.value)}
                className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-[#101B2D] focus:outline-none"
              >
                <option value="all">All Violation Types</option>
                {allViolationTypes.map((vt) => (
                  <option key={vt.typeId} value={vt.typeId}>
                    {vt.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-3">
              <select
                id="admin-violation-status-filter"
                name="violationStatusFilter"
                aria-label="Filter by review status"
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
            <div className="md:col-span-2">
              <select
                id="admin-violation-officer-filter"
                name="violationOfficerFilter"
                aria-label="Filter by officer"
                value={violationOfficerFilter}
                onChange={(e) => setViolationOfficerFilter(e.target.value)}
                className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-[#101B2D] focus:outline-none"
              >
                <option value="all">All Officers</option>
                <option value="unassigned">Unassigned</option>
                {officersList.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
            <label className="inline-flex items-center gap-2">
              <span>Date From:</span>
              <input
                id="admin-violation-date-from"
                name="violationDateFrom"
                type="date"
                value={violationDateFrom}
                onChange={(e) => setViolationDateFrom(e.target.value)}
                className="h-9 rounded-md border border-slate-300 px-2.5 text-xs text-slate-800"
              />
            </label>
            <label className="inline-flex items-center gap-2">
              <span>Date To:</span>
              <input
                id="admin-violation-date-to"
                name="violationDateTo"
                type="date"
                value={violationDateTo}
                onChange={(e) => setViolationDateTo(e.target.value)}
                className="h-9 rounded-md border border-slate-300 px-2.5 text-xs text-slate-800"
              />
            </label>
            {(violationSearch ||
              violationTypeFilter !== 'all' ||
              violationStatusFilter !== 'all' ||
              violationOfficerFilter !== 'all' ||
              violationDateFrom ||
              violationDateTo) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setViolationSearch('')
                  setViolationTypeFilter('all')
                  setViolationStatusFilter('all')
                  setViolationOfficerFilter('all')
                  setViolationDateFrom('')
                  setViolationDateTo('')
                }}
              >
                Clear Filters
              </Button>
            )}
          </div>
        </div>

        {violationViewMode === 'folders' ? (
          (() => {
            const ownerGroupsMap = new Map()
            for (const v of violationsList) {
              const ownerKey = String(v.ownerId || v.ownerName || 'Unknown Owner')
              if (!ownerGroupsMap.has(ownerKey)) {
                ownerGroupsMap.set(ownerKey, {
                  ownerKey,
                  ownerName: v.ownerName || 'Unknown Owner',
                  vehicles: new Map(),
                  totalViolations: 0,
                  pendingCount: 0,
                  totalFine: 0,
                })
              }
              const ownerGroup = ownerGroupsMap.get(ownerKey)
              ownerGroup.totalViolations += 1
              ownerGroup.totalFine += Number(v.fineAmountSnapshot || 0)
              if (['Pending Review', 'Assigned', 'Under Review'].includes(v.reviewStatus)) {
                ownerGroup.pendingCount += 1
              }
              const plateKey = String(v.registrationNumber || v.vehicleId || 'Unknown Plate')
              if (!ownerGroup.vehicles.has(plateKey)) {
                ownerGroup.vehicles.set(plateKey, {
                  plateKey,
                  registrationNumber: v.registrationNumber || 'Unknown Plate',
                  items: [],
                  totalFine: 0,
                })
              }
              const vehGroup = ownerGroup.vehicles.get(plateKey)
              vehGroup.items.push(v)
              vehGroup.totalFine += Number(v.fineAmountSnapshot || 0)
            }
            const ownerGroups = Array.from(ownerGroupsMap.values())

            if (loading) {
              return <DataTable loading={true} rows={[]} columns={[]} />
            }
            if (ownerGroups.length === 0) {
              return (
                <DataTable
                  loading={false}
                  error={error}
                  onRetry={loadSectionData}
                  rows={[]}
                  columns={[]}
                  emptyTitle="No matching violation folders"
                  emptyDescription="Try clearing filters or wait for new field violation reports."
                />
              )
            }

            return (
              <div className="space-y-3">
                {ownerGroups.map((ownerGroup) => {
                  const isOwnerOpen =
                    expandedOwnerFolders[ownerGroup.ownerKey] ?? ownerGroups.length <= 3
                  const vehicleList = Array.from(ownerGroup.vehicles.values())
                  return (
                    <div
                      key={ownerGroup.ownerKey}
                      className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedOwnerFolders((prev) => ({
                            ...prev,
                            [ownerGroup.ownerKey]: !isOwnerOpen,
                          }))
                        }
                        className="w-full flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-slate-50/80 hover:bg-slate-100/80 transition-colors text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5">
                          {isOwnerOpen ? (
                            <ChevronDown className="h-4 w-4 text-slate-500" />
                          ) : (
                            <ChevronRight className="h-4 w-4 text-slate-500" />
                          )}
                          {isOwnerOpen ? (
                            <FolderOpen className="h-5 w-5 text-[#101B2D]" />
                          ) : (
                            <Folder className="h-5 w-5 text-[#101B2D]" />
                          )}
                          <div>
                            <p className="text-sm font-bold text-[#101B2D]">
                              {ownerGroup.ownerName}
                            </p>
                            <p className="text-xs text-slate-500">
                              {vehicleList.length} vehicle{vehicleList.length === 1 ? '' : 's'} •{' '}
                              {ownerGroup.totalViolations} violation
                              {ownerGroup.totalViolations === 1 ? '' : 's'}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {ownerGroup.pendingCount > 0 && (
                            <Badge variant="amber">
                              {ownerGroup.pendingCount} Pending / Assigned
                            </Badge>
                          )}
                          <Badge variant="navy">
                            Total Fine: {formatInr(ownerGroup.totalFine)}
                          </Badge>
                        </div>
                      </button>

                      {isOwnerOpen && (
                        <div className="p-3 sm:p-4 space-y-3 border-t border-slate-200 bg-white">
                          {vehicleList.map((vehGroup) => {
                            const vehFolderId = `${ownerGroup.ownerKey}::${vehGroup.plateKey}`
                            const isVehOpen = expandedVehicleFolders[vehFolderId] ?? true
                            return (
                              <div
                                key={vehFolderId}
                                className="rounded-lg border border-slate-200 overflow-hidden"
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedVehicleFolders((prev) => ({
                                      ...prev,
                                      [vehFolderId]: !isVehOpen,
                                    }))
                                  }
                                  className="w-full flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 bg-slate-50 hover:bg-slate-100 transition-colors text-left cursor-pointer"
                                >
                                  <div className="flex items-center gap-2">
                                    {isVehOpen ? (
                                      <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
                                    ) : (
                                      <ChevronRight className="h-3.5 w-3.5 text-slate-500" />
                                    )}
                                    <Car className="h-4 w-4 text-slate-600" />
                                    <span className="font-mono text-xs font-bold text-[#101B2D]">
                                      {vehGroup.registrationNumber}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-2 text-xs text-slate-600">
                                    <span>
                                      {vehGroup.items.length} case
                                      {vehGroup.items.length === 1 ? '' : 's'}
                                    </span>
                                    <span className="font-semibold text-[#101B2D]">
                                      {formatInr(vehGroup.totalFine)}
                                    </span>
                                  </div>
                                </button>

                                {isVehOpen && (
                                  <div className="divide-y divide-slate-100">
                                    {vehGroup.items.map((v) => {
                                      const canAssign = ![
                                        'Approved',
                                        'Rejected',
                                        'Challan Issued',
                                      ].includes(v.reviewStatus)
                                      return (
                                        <div
                                          key={v.violationId}
                                          className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 text-xs hover:bg-slate-50/70"
                                        >
                                          <div className="space-y-0.5 min-w-[200px]">
                                            <div className="flex flex-wrap items-center gap-2">
                                              <span className="font-mono font-semibold text-[#101B2D]">
                                                {v.violationId}
                                              </span>
                                              <span className="font-medium text-slate-700">
                                                {v.violationType}
                                              </span>
                                              <StatusBadge status={v.reviewStatus} />
                                            </div>
                                            <p className="text-[11px] text-slate-500">
                                              {v.location} • {v.dateTime} • Officer:{' '}
                                              <span
                                                className={
                                                  v.assignedOfficerId
                                                    ? 'font-medium text-slate-700'
                                                    : 'font-semibold text-amber-700'
                                                }
                                              >
                                                {v.assignedOfficerName}
                                              </span>
                                            </p>
                                          </div>
                                          <div className="flex flex-wrap items-center gap-2">
                                            <span className="font-semibold text-[#101B2D] mr-1">
                                              {formatInr(v.fineAmountSnapshot)}
                                            </span>
                                            <Button
                                              variant="ghost"
                                              size="sm"
                                              onClick={() => setSelectedViolationDetails(v)}
                                            >
                                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                              Details
                                            </Button>
                                            {canAssign && (
                                              <Button
                                                variant={v.assignedOfficerId ? 'secondary' : 'primary'}
                                                size="sm"
                                                onClick={() => setAssignTargetViolation(v)}
                                              >
                                                <UserCheck
                                                  className="h-3.5 w-3.5"
                                                  aria-hidden="true"
                                                />
                                                {v.assignedOfficerId ? 'Reassign' : 'Assign'}
                                              </Button>
                                            )}
                                          </div>
                                        </div>
                                      )
                                    })}
                                  </div>
                                )}
                              </div>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )
          })()
        ) : (
        <DataTable
          loading={loading}
          error={error}
          onRetry={loadSectionData}
          rows={violationsList}
          columns={[
            {
              key: 'violationId',
              label: 'Violation ID',
              render: (v) => (
                <div>
                  <p className="font-mono text-xs font-semibold text-[#101B2D]">
                    {v.violationId}
                  </p>
                  <p className="text-[10px] text-slate-400">{v.detectionSource}</p>
                </div>
              ),
            },
            {
              key: 'registrationNumber',
              label: 'Vehicle Plate',
              render: (v) => (
                <span className="font-mono text-xs font-semibold">
                  {v.registrationNumber}
                </span>
              ),
            },
            { key: 'ownerName', label: 'Owner Name' },
            { key: 'violationType', label: 'Violation Type' },
            { key: 'location', label: 'Location' },
            {
              key: 'dateTime',
              label: 'Date & Time',
              render: (v) => <span className="font-mono text-xs">{v.dateTime}</span>,
            },
            {
              key: 'assignedOfficerName',
              label: 'Assigned Officer',
              render: (v) => (
                <span
                  className={
                    v.assignedOfficerId
                      ? 'text-xs font-medium text-slate-800'
                      : 'text-xs font-semibold text-amber-700'
                  }
                >
                  {v.assignedOfficerName}
                </span>
              ),
            },
            {
              key: 'reviewStatus',
              label: 'Review Status',
              render: (v) => <StatusBadge status={v.reviewStatus} />,
            },
            {
              key: 'fineAmountSnapshot',
              label: 'Fine Snapshot',
              render: (v) => (
                <span className="font-semibold">{formatInr(v.fineAmountSnapshot)}</span>
              ),
            },
            {
              key: 'actions',
              label: 'Actions',
              render: (v) => {
                const canAssign = !['Approved', 'Rejected', 'Challan Issued'].includes(
                  v.reviewStatus
                )
                return (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setSelectedViolationDetails(v)}
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      Details
                    </Button>
                    {canAssign && (
                      <Button
                        variant={v.assignedOfficerId ? 'secondary' : 'primary'}
                        size="sm"
                        onClick={() => setAssignTargetViolation(v)}
                      >
                        <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        {v.assignedOfficerId ? 'Reassign' : 'Assign'}
                      </Button>
                    )}
                  </div>
                )
              },
            },
          ]}
        />
        )}

        {/* Historical Activity Statistical Projection */}
        <ForecastingPanel violations={allViolationsList} incidents={incidentsList} />
      </div>
    )
  }

  const renderViolationTypesSection = () => (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#101B2D]">
            Violation Types Management
          </h1>
          <p className="text-sm text-slate-600">
            Configure offense categories and demonstration fine amounts. Referenced
            categories are protected from deletion and can be deactivated instead.
          </p>
        </div>
        <Button
          variant="primary"
          size="md"
          onClick={() => {
            setVtServerError('')
            setVtFieldErrors({})
            setVtModalState({ typeObj: null })
          }}
        >
          <Plus className="h-4 w-4 text-[#F5A623]" aria-hidden="true" />
          Add Violation Type
        </Button>
      </div>

      <Alert variant="info" title="Configurable Demonstration Values">
        Fine amounts and sample legal references shown here are configurable
        academic fixtures and not authoritative legal statutes. When a violation is
        reported, its fine amount is snapshotted so later edits never modify existing
        violation records.
      </Alert>

      {vtFeedback && (
        <Alert variant={vtFeedback.type} title={vtFeedback.title}>
          {vtFeedback.message}
        </Alert>
      )}

      <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-12">
        <div className="sm:col-span-6">
          <InputField
            id="admin-vt-search"
            placeholder="Search by Type ID, Violation Name, or Description..."
            leftIcon={Search}
            value={vtSearch}
            onChange={(e) => setVtSearch(e.target.value)}
          />
        </div>
        <div className="sm:col-span-3">
          <select
            aria-label="Filter by vehicle category"
            value={vtCategoryFilter}
            onChange={(e) => setVtCategoryFilter(e.target.value)}
            className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-[#101B2D] focus:outline-none"
          >
            <option value="all">All Vehicle Categories</option>
            {VIOLATION_VEHICLE_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-3">
          <select
            aria-label="Filter by category status"
            value={vtStatusFilter}
            onChange={(e) => setVtStatusFilter(e.target.value)}
            className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-[#101B2D] focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Inactive">Inactive</option>
          </select>
        </div>
      </div>

      <DataTable
        loading={loading}
        error={error}
        onRetry={loadSectionData}
        rowKey="typeId"
        rows={violationTypesList}
        columns={[
          {
            key: 'typeId',
            label: 'Type ID',
            render: (vt) => (
              <span className="font-mono text-xs font-semibold">{vt.typeId}</span>
            ),
          },
          {
            key: 'name',
            label: 'Violation Name',
            render: (vt) => (
              <div>
                <p className="font-semibold text-[#101B2D]">{vt.name}</p>
                <p className="text-xs text-slate-500 max-w-xs">{vt.description}</p>
              </div>
            ),
          },
          { key: 'vehicleCategory', label: 'Vehicle Category' },
          {
            key: 'defaultFineAmount',
            label: 'Default Fine (Demo)',
            render: (vt) => (
              <span className="font-semibold text-[#101B2D]">
                {formatInr(vt.defaultFineAmount)}
              </span>
            ),
          },
          {
            key: 'severity',
            label: 'Severity',
            render: (vt) => <StatusBadge status={vt.severity} />,
          },
          {
            key: 'status',
            label: 'Status',
            render: (vt) => <StatusBadge status={vt.status} />,
          },
          {
            key: 'usageCount',
            label: 'Reports',
            render: (vt) => (
              <span className="font-mono text-xs">{vt.usageCount || 0}</span>
            ),
          },
          {
            key: 'actions',
            label: 'Actions',
            render: (vt) => (
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setVtServerError('')
                    setVtFieldErrors({})
                    setVtModalState({ typeObj: vt })
                  }}
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  Edit
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => handleToggleViolationTypeStatus(vt)}
                >
                  {vt.status === 'Active' ? 'Deactivate' : 'Activate'}
                </Button>
              </div>
            ),
          },
        ]}
      />
    </div>
  )

  const handleCancelChallanConfirm = async (challan, reason) => {
    setIsChallanMutating(true)
    setCancelChallanError('')
    const result = await dashboardDataService.cancelChallan(
      challan.challanId,
      reason,
      user
    )
    setIsChallanMutating(false)

    if (!result.success) {
      setCancelChallanError(result.error)
      return
    }

    setCancelTargetChallan(null)
    setSelectedChallanDetails(null)
    setChallanFeedback({
      type: 'success',
      title: 'E-Challan Cancelled',
      message: result.message,
    })
    setRefreshTick((t) => t + 1)
  }

  const handleOpenDemoReceipt = async (paymentOrChallanId) => {
    const result = await dashboardDataService.generateDemoReceipt(
      paymentOrChallanId,
      user
    )
    if (!result.success) {
      setChallanFeedback({
        type: 'error',
        title: 'Receipt Unavailable',
        message: result.error,
      })
      return
    }
    setSelectedReceipt(result.data)
  }

  const handleInspectLinkedViolation = (violationId) => {
    const match = allViolationsList.find(
      (v) => v.violationId === violationId || v.id === violationId
    )
    if (match) {
      setSelectedChallanDetails(null)
      setSelectedViolationDetails(match)
    }
  }

  const renderChallansSection = () => {
    const stats = challanStats || {
      totalChallans: 0,
      pendingPaymentCount: 0,
      paidCount: 0,
      cancelledCount: 0,
      totalOutstandingAmount: 0,
      totalCollectedAmount: 0,
    }
    const hasActiveFilters =
      challanSearch ||
      challanStatusFilter !== 'all' ||
      challanTypeFilter !== 'all' ||
      challanPaymentStatusFilter !== 'all' ||
      challanDateFrom ||
      challanDateTo

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-[#101B2D]">
              E-Challan Management
            </h1>
            <p className="text-sm text-slate-600">
              Monitor auto-generated E-Challans, inspect linked violation evidence,
              verify settlement status, or cancel eligible unpaid notices.
            </p>
          </div>
          <Badge variant="amber">Demonstration Ledger • Mock Totals</Badge>
        </div>

        {challanFeedback && (
          <Alert variant={challanFeedback.type} title={challanFeedback.title}>
            {challanFeedback.message}
          </Alert>
        )}

        {/* 6 Required Statistics Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <StatCard
            label="Total Challans"
            value={stats.totalChallans}
            subtext="Generated from approved cases"
            icon={FileText}
            accent="navy"
          />
          <StatCard
            label="Pending Payment"
            value={stats.pendingPaymentCount}
            subtext="Awaiting citizen settlement"
            icon={Clock}
            accent="amber"
          />
          <StatCard
            label="Paid Challans"
            value={stats.paidCount}
            subtext="Settled via demo payments"
            icon={CheckCircle2}
            accent="emerald"
          />
          <StatCard
            label="Cancelled Challans"
            value={stats.cancelledCount}
            subtext="Voided by admin with reason"
            icon={XCircle}
            accent="slate"
          />
          <StatCard
            label="Outstanding (Demo)"
            value={formatInr(stats.totalOutstandingAmount)}
            subtext="Illustrative unpaid balance"
            icon={IndianRupee}
            accent="amber"
          />
          <StatCard
            label="Collected (Demo)"
            value={formatInr(stats.totalCollectedAmount)}
            subtext="Successful demo receipts only"
            icon={IndianRupee}
            accent="emerald"
          />
        </div>

        {/* Search & Multi-Filter Panel */}
        <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <InputField
                id="admin-challan-search"
                placeholder="Search Challan No., Vehicle No., or Owner Name..."
                leftIcon={Search}
                value={challanSearch}
                onChange={(e) => setChallanSearch(e.target.value)}
              />
            </div>
            <div className="lg:col-span-2">
              <select
                aria-label="Filter challans by status"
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
            <div className="lg:col-span-3">
              <select
                aria-label="Filter challans by violation type"
                value={challanTypeFilter}
                onChange={(e) => setChallanTypeFilter(e.target.value)}
                className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-[#101B2D] focus:outline-none"
              >
                <option value="all">All Violation Types</option>
                {allViolationTypes.map((vt) => (
                  <option key={vt.typeId} value={vt.typeId}>
                    {vt.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="lg:col-span-2">
              <select
                aria-label="Filter challans by payment status"
                value={challanPaymentStatusFilter}
                onChange={(e) => setChallanPaymentStatusFilter(e.target.value)}
                className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-[#101B2D] focus:outline-none"
              >
                <option value="all">All Payment States</option>
                <option value="Unpaid">Unpaid</option>
                <option value="Successful">Successful</option>
                <option value="Failed">Failed</option>
                <option value="Initiated">Initiated</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-xs text-slate-600">
                <span>Issue From</span>
                <input
                  type="date"
                  aria-label="Challan issue date from"
                  value={challanDateFrom}
                  onChange={(e) => setChallanDateFrom(e.target.value)}
                  className="h-8 rounded border border-slate-300 bg-white px-2 text-xs text-slate-800 focus:border-[#101B2D] focus:outline-none"
                />
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-600">
                <span>To</span>
                <input
                  type="date"
                  aria-label="Challan issue date to"
                  value={challanDateTo}
                  onChange={(e) => setChallanDateTo(e.target.value)}
                  className="h-8 rounded border border-slate-300 bg-white px-2 text-xs text-slate-800 focus:border-[#101B2D] focus:outline-none"
                />
              </label>
            </div>
            {hasActiveFilters && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setChallanSearch('')
                  setChallanStatusFilter('all')
                  setChallanTypeFilter('all')
                  setChallanPaymentStatusFilter('all')
                  setChallanDateFrom('')
                  setChallanDateTo('')
                }}
              >
                Reset Filters
              </Button>
            )}
          </div>
        </div>

        <DataTable
          loading={loading}
          error={error}
          onRetry={loadSectionData}
          rows={challansList}
          rowKey="challanId"
          emptyTitle="No matching E-Challans"
          emptyDescription="Adjust your search query or filters to inspect E-Challan records."
          columns={[
            {
              key: 'challanNumber',
              label: 'Challan Number',
              render: (c) => (
                <div>
                  <p className="font-mono text-xs font-semibold text-[#101B2D]">
                    {c.challanNumber}
                  </p>
                  <p className="font-mono text-[10px] text-slate-400">
                    {c.challanId}
                  </p>
                </div>
              ),
            },
            {
              key: 'registrationNumber',
              label: 'Vehicle Reg. No.',
              render: (c) => (
                <span className="font-mono text-xs font-semibold text-[#101B2D]">
                  {c.registrationNumber}
                </span>
              ),
            },
            { key: 'ownerName', label: 'Owner Name' },
            { key: 'violationType', label: 'Violation Type' },
            {
              key: 'issuedAt',
              label: 'Issue Date',
              render: (c) => (
                <span className="font-mono text-xs text-slate-700">
                  {c.issuedAt}
                </span>
              ),
            },
            {
              key: 'fineAmount',
              label: 'Fine Amount',
              render: (c) => (
                <span className="font-semibold text-[#101B2D]">
                  {formatInr(c.fineAmount)}
                </span>
              ),
            },
            {
              key: 'status',
              label: 'Challan Status',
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
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setSelectedChallanDetails(c)}
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    Details
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleInspectLinkedViolation(c.violationId)}
                  >
                    Violation
                  </Button>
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
                  {c.status === 'Pending Payment' && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setCancelChallanError('')
                        setCancelTargetChallan(c)
                      }}
                      className="border-red-200 text-red-700 hover:bg-red-50"
                    >
                      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      Cancel
                    </Button>
                  )}
                </div>
              ),
            },
          ]}
        />

        {/* Historical Activity Statistical Projection */}
        <ForecastingPanel violations={allViolationsList} incidents={incidentsList} />
      </div>
    )
  }

  const renderPaymentsSection = () => {
    const pStats = paymentStats || {
      totalTransactions: 0,
      successfulCount: 0,
      failedCount: 0,
      initiatedCount: 0,
      totalCollectedAmount: 0,
    }

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-[#101B2D]">
              Payment Records (Demonstration Ledger)
            </h1>
            <p className="text-sm text-slate-600">
              Immutable audit log of simulated citizen payment sessions, including
              historical failed attempts and successful demo receipts.
            </p>
          </div>
          <Badge variant="amber">Demo Payment Only • Read-Only Audit</Badge>
        </div>

        <Alert
          variant="info"
          title="Demo Payment Ledger — Historical Records Protected"
        >
          No real payment gateway is connected and no real money is processed.
          Historical payment attempts (including Failed transactions) are preserved
          and cannot be deleted or edited.
        </Alert>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Total Transactions"
            value={pStats.totalTransactions}
            subtext="All simulated attempts logged"
            icon={CreditCard}
            accent="navy"
          />
          <StatCard
            label="Successful Demo Payments"
            value={pStats.successfulCount}
            subtext="Settled with Demo Receipt"
            icon={CheckCircle2}
            accent="emerald"
          />
          <StatCard
            label="Failed Attempts"
            value={pStats.failedCount}
            subtext="Excluded from collected total"
            icon={XCircle}
            accent="slate"
          />
          <StatCard
            label="Total Collected (Demo)"
            value={formatInr(pStats.totalCollectedAmount)}
            subtext="Sum of Successful transactions only"
            icon={IndianRupee}
            accent="emerald"
          />
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <InputField
                id="admin-payment-search"
                placeholder="Search Transaction ID, Challan No., Vehicle, or Citizen..."
                leftIcon={Search}
                value={paymentSearch}
                onChange={(e) => setPaymentSearch(e.target.value)}
              />
            </div>
            <div className="lg:col-span-2">
              <select
                aria-label="Filter payments by status"
                value={paymentStatusFilter}
                onChange={(e) => setPaymentStatusFilter(e.target.value)}
                className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-[#101B2D] focus:outline-none"
              >
                <option value="all">All Statuses</option>
                {PAYMENT_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
            <div className="lg:col-span-2">
              <select
                aria-label="Filter payments by method"
                value={paymentMethodFilter}
                onChange={(e) => setPaymentMethodFilter(e.target.value)}
                className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-[#101B2D] focus:outline-none"
              >
                <option value="all">All Payment Methods</option>
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div className="lg:col-span-2">
              <input
                type="date"
                aria-label="Payment date from"
                value={paymentDateFrom}
                onChange={(e) => setPaymentDateFrom(e.target.value)}
                className="h-10 w-full rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-800 focus:border-[#101B2D] focus:outline-none"
              />
            </div>
            <div className="lg:col-span-2">
              <input
                type="date"
                aria-label="Payment date to"
                value={paymentDateTo}
                onChange={(e) => setPaymentDateTo(e.target.value)}
                className="h-10 w-full rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-800 focus:border-[#101B2D] focus:outline-none"
              />
            </div>
          </div>
        </div>

        <DataTable
          loading={loading}
          error={error}
          onRetry={loadSectionData}
          rows={paymentsList}
          rowKey="paymentId"
          emptyTitle="No matching payment transactions"
          emptyDescription="Adjust your search or status filters to inspect simulated payment records."
          columns={[
            {
              key: 'transactionId',
              label: 'Transaction ID',
              render: (p) => (
                <div>
                  <p className="font-mono text-xs font-semibold text-[#101B2D]">
                    {p.transactionId}
                  </p>
                  <p className="font-mono text-[10px] text-slate-400">
                    {p.paymentId}
                  </p>
                </div>
              ),
            },
            {
              key: 'challanNumber',
              label: 'Challan Number',
              render: (p) => (
                <span className="font-mono text-xs font-medium">
                  {p.challanNumber}
                </span>
              ),
            },
            {
              key: 'registrationNumber',
              label: 'Vehicle',
              render: (p) => (
                <span className="font-mono text-xs">{p.registrationNumber}</span>
              ),
            },
            { key: 'ownerName', label: 'Citizen' },
            { key: 'paymentMethod', label: 'Method' },
            {
              key: 'completedAt',
              label: 'Date',
              render: (p) => (
                <span className="font-mono text-xs">
                  {p.completedAt || p.initiatedAt}
                </span>
              ),
            },
            {
              key: 'amount',
              label: 'Amount',
              render: (p) => (
                <span className="font-semibold">{formatInr(p.amount)}</span>
              ),
            },
            {
              key: 'paymentStatus',
              label: 'Status',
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
                  <span className="text-xs text-slate-400">—</span>
                ),
            },
          ]}
        />

        {/* Historical Activity Statistical Projection */}
        <ForecastingPanel violations={allViolationsList} incidents={incidentsList} />
      </div>
    )
  }

  const buildAnalyticsFilterSummary = () =>
    [
      `Range=${analyticsFilters.timeRange}`,
      analyticsFilters.timeRange === 'custom'
        ? `(${analyticsFilters.dateFrom || '*'}..${analyticsFilters.dateTo || '*'})`
        : '',
      `Type=${analyticsFilters.violationTypeId}`,
      `Vehicle=${analyticsFilters.vehicleType}`,
      `Location=${analyticsFilters.location}`,
      `Review=${analyticsFilters.reviewStatus}`,
      `Challan=${analyticsFilters.challanStatus}`,
    ]
      .filter(Boolean)
      .join(', ')

  const exportRecordsCsv = (kind, customRows = null, filenameOverride = '') => {
    const records = analyticsData?.filteredRecords || {
      violations: [],
      challans: [],
      payments: [],
    }
    const filterSummary = buildAnalyticsFilterSummary()

    if (kind === 'violations') {
      const rows = (customRows || records.violations).map((v) => ({
        violationId: v.violationId || v.id,
        registrationNumber: v.registrationNumber,
        vehicleType: v.vehicleType || '',
        ownerName: v.ownerName || '',
        violationType: v.violationType,
        violationDate: v.violationDate || String(v.dateTime || '').slice(0, 10),
        violationTime: v.violationTime || '',
        location: v.location,
        reviewStatus: v.reviewStatus,
        fineAmountSnapshot: v.fineAmountSnapshot ?? v.fineAmount ?? 0,
        linkedChallanNumber: v.linkedChallanNumber || '',
      }))
      downloadCsvReport({
        filename: filenameOverride || 'demo-violation-analytics-summary.csv',
        title: 'Violation Summary (Demonstration)',
        filterSummary,
        headers: [
          { key: 'violationId', label: 'Violation ID' },
          { key: 'registrationNumber', label: 'Vehicle Reg No' },
          { key: 'vehicleType', label: 'Vehicle Type' },
          { key: 'ownerName', label: 'Owner Name' },
          { key: 'violationType', label: 'Violation Type' },
          { key: 'violationDate', label: 'Violation Date' },
          { key: 'violationTime', label: 'Time' },
          { key: 'location', label: 'Location' },
          { key: 'reviewStatus', label: 'Review Status' },
          { key: 'fineAmountSnapshot', label: 'Snapshot Fine (INR)' },
          { key: 'linkedChallanNumber', label: 'Linked Challan' },
        ],
        rows,
      })
      return
    }

    if (kind === 'challans') {
      const rows = (customRows || records.challans).map((c) => ({
        challanNumber: c.challanNumber || c.id,
        violationId: c.violationId,
        registrationNumber: c.registrationNumber,
        ownerName: c.ownerName || '',
        violationType: c.violationType,
        location: c.location || '',
        issuedAt: c.issuedAt,
        fineAmount: c.fineAmount ?? c.amount ?? 0,
        status: c.status,
        paidAt: c.paidAt || '',
        cancellationReason: c.cancellationReason || '',
      }))
      downloadCsvReport({
        filename: filenameOverride || 'demo-challan-analytics-summary.csv',
        title: 'E-Challan Summary (Demonstration)',
        filterSummary,
        headers: [
          { key: 'challanNumber', label: 'Challan Number' },
          { key: 'violationId', label: 'Violation ID' },
          { key: 'registrationNumber', label: 'Vehicle Reg No' },
          { key: 'ownerName', label: 'Owner Name' },
          { key: 'violationType', label: 'Violation Type' },
          { key: 'location', label: 'Location' },
          { key: 'issuedAt', label: 'Issued At' },
          { key: 'fineAmount', label: 'Fine Amount (INR)' },
          { key: 'status', label: 'Challan Status' },
          { key: 'paidAt', label: 'Paid At' },
          { key: 'cancellationReason', label: 'Cancellation Reason' },
        ],
        rows,
      })
      return
    }

    if (kind === 'payments') {
      const rows = (customRows || records.payments).map((p) => ({
        transactionId: p.transactionId,
        paymentId: p.paymentId || p.id,
        challanNumber: p.challanNumber || p.challanId,
        registrationNumber: p.registrationNumber || '',
        ownerName: p.ownerName || '',
        paymentMethod: p.paymentMethod,
        paymentStatus: p.paymentStatus,
        amount: p.amount,
        initiatedAt: p.initiatedAt,
        completedAt: p.completedAt || '',
        receiptNumber: p.receiptNumber || '',
        failureReason: p.failureReason || '',
      }))
      downloadCsvReport({
        filename: filenameOverride || 'demo-payment-analytics-summary.csv',
        title: 'Simulated Payment Summary (Demonstration)',
        filterSummary,
        headers: [
          { key: 'transactionId', label: 'Transaction ID' },
          { key: 'paymentId', label: 'Payment ID' },
          { key: 'challanNumber', label: 'Challan Number' },
          { key: 'registrationNumber', label: 'Vehicle Reg No' },
          { key: 'ownerName', label: 'Citizen Owner' },
          { key: 'paymentMethod', label: 'Demo Method' },
          { key: 'paymentStatus', label: 'Payment Status' },
          { key: 'amount', label: 'Amount (INR)' },
          { key: 'initiatedAt', label: 'Initiated At' },
          { key: 'completedAt', label: 'Completed At' },
          { key: 'receiptNumber', label: 'Demo Receipt No' },
          { key: 'failureReason', label: 'Failure Reason' },
        ],
        rows,
      })
    }
  }

  const renderAnalyticsSection = () => {
    const kpis = analyticsData?.kpis || {
      totalViolations: 0,
      approvedViolations: 0,
      rejectedViolations: 0,
      pendingReviews: 0,
      totalChallansIssued: 0,
      successfulPayments: 0,
      totalFineAmountIssued: 0,
      totalFineAmountCollected: 0,
      outstandingFineAmount: 0,
    }
    const filteredViolations = analyticsData?.filteredRecords?.violations || []
    const filteredChallans = analyticsData?.filteredRecords?.challans || []
    const filteredPayments = analyticsData?.filteredRecords?.payments || []

    const openViolationsDrillDown = (title, subtitle, subset) =>
      setAnalyticsDrillDown({
        title,
        subtitle,
        kind: 'violations',
        records: subset,
      })

    const openChallansDrillDown = (title, subtitle, subset) =>
      setAnalyticsDrillDown({
        title,
        subtitle,
        kind: 'challans',
        records: subset,
      })

    const openPaymentsDrillDown = (title, subtitle, subset) =>
      setAnalyticsDrillDown({
        title,
        subtitle,
        kind: 'payments',
        records: subset,
      })

    const isModalOpen = Boolean(
      selectedViolationDetails ||
        selectedChallanDetails ||
        selectedReceipt ||
        analyticsDrillDown
    )

    return (
      <div className={`${isModalOpen ? '' : 'printable-document '}space-y-6`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#101B2D]">
              Analytics &amp; Road Safety Intelligence
            </h1>
            <p className="text-sm text-slate-600">
              All KPIs, trends, hotspots, repeat-offender profiles, and collection
              summaries are computed dynamically from Cloud Firestore records.
            </p>
          </div>
          <div className="no-print flex flex-wrap items-center gap-2">
            <Badge variant="navy">Firestore Analytics</Badge>
          </div>
        </div>

        <Alert
          variant="info"
          title="Academic Prototype Scope — No Official Municipal Authority Claims"
        >
          Statistics below are derived from records stored in your Cloud Firestore
          database. They do not represent city-wide traffic density, confirmed accident
          black spots, or official municipal revenue.
        </Alert>

        {/* Global Filters */}
        <AnalyticsFilterBar
          filters={analyticsFilters}
          filterOptions={analyticsData?.filterOptions}
          onChange={setAnalyticsFilters}
          onReset={() => setAnalyticsFilters(DEFAULT_ANALYTICS_FILTERS)}
        />

        {/* Export & Print Toolbar */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3">
          <div className="text-xs text-slate-600">
            <strong>Demonstration Exports:</strong> CSV downloads export the exact{' '}
            <strong>{filteredViolations.length}</strong> violations,{' '}
            <strong>{filteredChallans.length}</strong> challans, and{' '}
            <strong>{filteredPayments.length}</strong> payments matching your active
            filters.
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => exportRecordsCsv('violations')}
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Violations CSV
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => exportRecordsCsv('challans')}
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Challans CSV
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => exportRecordsCsv('payments')}
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Payments CSV
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => window.print()}
            >
              <Printer className="h-3.5 w-3.5 text-[#F5A623]" aria-hidden="true" />
              Print Summary
            </Button>
          </div>
        </div>

        {/* 9 Required KPI Cards (Interactive Drill-Down) */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          <button
            type="button"
            onClick={() =>
              openViolationsDrillDown(
                'All Filtered Violations',
                'Violation records matching active global filters',
                filteredViolations
              )
            }
            className="text-left cursor-pointer"
          >
            <StatCard
              label="Total Violations"
              value={kpis.totalViolations}
              subtext="Click to inspect violation records"
              icon={ShieldAlert}
              accent="navy"
            />
          </button>

          <button
            type="button"
            onClick={() =>
              openViolationsDrillDown(
                'Approved Violations',
                'Verified violations eligible for E-Challan',
                filteredViolations.filter((v) =>
                  ['Approved', 'Challan Issued'].includes(v.reviewStatus)
                )
              )
            }
            className="text-left cursor-pointer"
          >
            <StatCard
              label="Approved Violations"
              value={kpis.approvedViolations}
              subtext="Click to inspect approved cases"
              icon={CheckCircle2}
              accent="emerald"
            />
          </button>

          <button
            type="button"
            onClick={() =>
              openViolationsDrillDown(
                'Rejected Violations',
                'Dismissed captures (no challan generated)',
                filteredViolations.filter((v) => v.reviewStatus === 'Rejected')
              )
            }
            className="text-left cursor-pointer"
          >
            <StatCard
              label="Rejected Violations"
              value={kpis.rejectedViolations}
              subtext="Click to inspect rejected cases"
              icon={XCircle}
              accent="slate"
            />
          </button>

          <button
            type="button"
            onClick={() =>
              openViolationsDrillDown(
                'Pending Violation Reviews',
                'Pending Review, Assigned, and Under Review cases',
                filteredViolations.filter((v) =>
                  ['Pending Review', 'Assigned', 'Under Review'].includes(
                    v.reviewStatus
                  )
                )
              )
            }
            className="text-left cursor-pointer"
          >
            <StatCard
              label="Pending Reviews"
              value={kpis.pendingReviews}
              subtext="Click to inspect officer queue"
              icon={Clock}
              accent="amber"
            />
          </button>

          <button
            type="button"
            onClick={() =>
              openChallansDrillDown(
                'Valid Issued E-Challans',
                'Non-cancelled challans in active filter scope',
                filteredChallans.filter((c) => c.status !== 'Cancelled')
              )
            }
            className="text-left cursor-pointer"
          >
            <StatCard
              label="Total Challans Issued"
              value={kpis.totalChallansIssued}
              subtext="Excludes cancelled challans"
              icon={FileText}
              accent="navy"
            />
          </button>

          <button
            type="button"
            onClick={() =>
              openPaymentsDrillDown(
                'Successful Demo Payments',
                'Simulated transactions counted toward collected totals',
                filteredPayments.filter((p) => p.paymentStatus === 'Successful')
              )
            }
            className="text-left cursor-pointer"
          >
            <StatCard
              label="Successful Payments"
              value={kpis.successfulPayments}
              subtext="Click to inspect successful tx"
              icon={CreditCard}
              accent="emerald"
            />
          </button>

          <StatCard
            label="Fine Issued (Demo)"
            value={formatInr(kpis.totalFineAmountIssued)}
            subtext="Valid non-cancelled challans"
            icon={IndianRupee}
            accent="navy"
          />

          <button
            type="button"
            onClick={() =>
              openPaymentsDrillDown(
                'Fine Amount Collected (Demo)',
                'Successful demo transactions contributing to collection',
                filteredPayments.filter((p) => p.paymentStatus === 'Successful')
              )
            }
            className="text-left cursor-pointer"
          >
            <StatCard
              label="Fine Collected (Demo)"
              value={formatInr(kpis.totalFineAmountCollected)}
              subtext="Successful transactions only"
              icon={IndianRupee}
              accent="emerald"
            />
          </button>

          <button
            type="button"
            onClick={() =>
              openChallansDrillDown(
                'Outstanding Unpaid Challans',
                'Pending Payment challans (Cancelled excluded)',
                filteredChallans.filter((c) => c.status === 'Pending Payment')
              )
            }
            className="text-left cursor-pointer"
          >
            <StatCard
              label="Outstanding Fine (Demo)"
              value={formatInr(kpis.outstandingFineAmount)}
              subtext="Pending Payment challans only"
              icon={IndianRupee}
              accent="amber"
            />
          </button>
        </div>

        {/* Trend & Category Analytics */}
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="xl:col-span-7">
            <InteractiveTrendChart
              data={analyticsData?.trend || []}
              granularity={analyticsFilters.granularity}
              onGranularityChange={(granularity) =>
                setAnalyticsFilters((prev) => ({ ...prev, granularity }))
              }
              onSelectBucket={(bucket) => {
                const matching = filteredViolations.filter((v) => {
                  const iso = String(
                    v.violationDate || v.dateTime || v.createdAt || ''
                  ).slice(0, 10)
                  if (analyticsFilters.granularity === 'daily') {
                    return iso === bucket.key
                  }
                  if (analyticsFilters.granularity === 'monthly') {
                    return iso.slice(0, 7) === bucket.key
                  }
                  return iso >= bucket.key
                })
                openViolationsDrillDown(
                  `Violations in ${bucket.label}`,
                  `${bucket.total} recorded violations in this ${analyticsFilters.granularity} bucket`,
                  matching
                )
              }}
            />
          </div>
          <div className="xl:col-span-5">
            <CategoryAnalyticsPanel
              categories={analyticsData?.categories || []}
              onSelectCategory={(cat) =>
                openViolationsDrillDown(
                  `Category: ${cat.name}`,
                  `${cat.count} filtered violations in ${cat.name}`,
                  filteredViolations.filter(
                    (v) =>
                      v.violationTypeId === cat.violationTypeId ||
                      v.violationType === cat.name
                  )
                )
              }
            />
          </div>
        </div>

        {/* Peak Violation Hours */}
        <PeakHoursPanel peakHours={analyticsData?.peakHours} />

        {/* Road Safety Hotspots */}
        <HotspotsPanel
          hotspots={analyticsData?.hotspots}
          incidents={incidentsList}
          junctions={junctionsList}
          onSelectLocation={(locName) =>
            openViolationsDrillDown(
              `Location: ${locName}`,
              `Recorded violations at ${locName}`,
              filteredViolations.filter(
                (v) => String(v.location || '').trim() === locName
              )
            )
          }
        />

        {/* Repeat Offender Analytics */}
        <RepeatOffendersPanel
          records={analyticsData?.repeatOffenders || []}
          mode={analyticsFilters.repeatMode}
          minViolations={analyticsFilters.minRepeatViolations}
          onModeChange={(repeatMode) =>
            setAnalyticsFilters((prev) => ({ ...prev, repeatMode }))
          }
          onMinViolationsChange={(minRepeatViolations) =>
            setAnalyticsFilters((prev) => ({ ...prev, minRepeatViolations }))
          }
          onSelectOffender={(item) =>
            openViolationsDrillDown(
              `Approved History: ${item.registrationNumber} (${item.ownerName})`,
              `${item.approvedViolationsCount} verified Approved violations`,
              filteredViolations.filter((v) => {
                const isApproved = ['Approved', 'Challan Issued'].includes(
                  v.reviewStatus
                )
                if (!isApproved) return false
                return item.mode === 'owners'
                  ? v.ownerId === item.ownerId
                  : v.vehicleId === item.vehicleId
              })
            )
          }
        />

        {/* E-Challan & Payment Financial Analytics */}
        <FinancialAnalyticsPanel
          analytics={analyticsData?.challanPayments}
          onSelectPaidChallans={() =>
            openChallansDrillDown(
              'Paid E-Challans',
              'Challans settled via Successful demo payments',
              filteredChallans.filter((c) => c.status === 'Paid')
            )
          }
          onSelectMonthlyCollection={(monthPoint) =>
            openPaymentsDrillDown(
              `Successful Collections — ${monthPoint.label}`,
              `Demo receipts settled during ${monthPoint.label}`,
              filteredPayments.filter(
                (p) =>
                  p.paymentStatus === 'Successful' &&
                  String(p.completedAt || p.initiatedAt || '').slice(0, 7) ===
                    monthPoint.monthKey
              )
            )
          }
          onSelectPaymentsByStatus={(statusLabel) =>
            openPaymentsDrillDown(
              `${statusLabel} Payment Transactions`,
              `Simulated payment attempts with status ${statusLabel}`,
              filteredPayments.filter((p) => p.paymentStatus === statusLabel)
            )
          }
          onSelectCategoryPayments={(categoryName) => {
            const matchingChallanIds = new Set(
              filteredChallans
                .filter((c) => c.violationType === categoryName)
                .map((c) => c.challanId || c.id)
            )
            openPaymentsDrillDown(
              `Successful Collections: ${categoryName}`,
              `Simulated collections linked to ${categoryName} E-Challans`,
              filteredPayments.filter(
                (p) =>
                  p.paymentStatus === 'Successful' &&
                  matchingChallanIds.has(p.challanId)
              )
            )
          }}
        />

        {/* Historical Activity Statistical Projection */}
        <ForecastingPanel violations={allViolationsList} incidents={incidentsList} />
      </div>
    )
  }

  const renderSettingsSection = () => (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-xl font-bold text-[#101B2D]">Platform Settings</h1>
        <p className="text-sm text-slate-600">
          Active Firebase configuration, Spark plan boundaries, and privileged role
          provisioning guidance.
        </p>
      </div>

      <div className="clay-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-base font-semibold text-[#101B2D]">
              Backend Provider Configuration
            </h2>
            <p className="text-xs text-slate-500">
              Firebase Authentication &amp; Cloud Firestore (Spark Tier)
            </p>
          </div>
          <Badge variant="emerald">Firebase Spark Mode</Badge>
        </div>

        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
          <div className="clay-inset p-3">
            <dt className="text-slate-500">Authentication</dt>
            <dd className="mt-1 font-semibold text-[#101B2D]">
              Firebase Auth (Email/Password)
            </dd>
          </div>
          <div className="clay-inset p-3">
            <dt className="text-slate-500">Database</dt>
            <dd className="mt-1 font-semibold text-[#101B2D]">
              Cloud Firestore (Spark Limits)
            </dd>
          </div>
          <div className="clay-inset p-3">
            <dt className="text-slate-500">Cloud Storage</dt>
            <dd className="mt-1 font-semibold text-[#101B2D]">
              Disabled (Spark-Compatible)
            </dd>
          </div>
        </dl>

        <Alert variant="info" title="Trusted Admin &amp; Officer Provisioning">
          Admin and Traffic Officer accounts cannot be self-registered or
          promoted from the browser. Provision Administrator accounts manually in
          Firebase Authentication with{' '}
          <span className="font-mono">users/admin/users/&#123;slug&#125;</span> +{' '}
          <span className="font-mono">roleIndex/&#123;uid&#125;</span>, and Traffic
          Official accounts via Officer Management or Firebase Console under{' '}
          <span className="font-mono">users/office/users/&#123;slug&#125;</span> with{' '}
          <span className="font-mono">accountStatus: &quot;active&quot;</span>.
        </Alert>
      </div>

      <UpcomingModulePlaceholder
        title="Live Payment Webhook &amp; Cloud Storage Upgrade"
        targetPhase="Planned Integration"
        description="Trusted server-side payment gateway webhooks, Cloud Functions, and Cloud Storage evidence uploads belong to a future production stage beyond Spark."
        plannedItems={[
          'Cloud Functions payment webhook verification',
          'Firebase Storage signed evidence uploads (when upgraded beyond Spark)',
          'Automated AI / ANPR corridor ingestion pipeline',
        ]}
      />
    </div>
  )

  return (
    <DashboardLayout
      portalLabel="Admin Portal"
      currentSectionLabel={SECTION_TITLES[activeSection]}
      navItems={ADMIN_NAV_ITEMS}
      profilePath="/dashboard/admin/settings"
      notificationRefreshToken={refreshTick}
    >
      <SectionErrorBoundary
        key={activeSection}
        sectionTitle={SECTION_TITLES[activeSection]}
        onRetry={loadSectionData}
        onReturnOverview={() => navigate('/dashboard/admin')}
      >
        {activeSection === 'overview' && renderOverview()}
        {activeSection === 'digital-twin' && (
          <Suspense
            fallback={
              <div className="rounded-xl border border-[#DDE5F0] bg-[#0B1220] p-10 text-center text-sm text-slate-300">
                Initializing 3D Smart City Digital Twin engine...
              </div>
            }
          >
            <SmartCityDigitalTwin
              junctions={junctionsList}
              incidents={incidentsList}
              emergencies={emergenciesList}
            />
          </Suspense>
        )}
        {activeSection === 'traffic-map' && (
          <Suspense
            fallback={
              <div className="clay-card p-10 text-center text-xs text-slate-500">
                Loading Interactive Live Traffic Map...
              </div>
            }
          >
            <LiveTrafficMap
              junctions={junctionsList}
              incidents={incidentsList}
              emergencies={emergenciesList}
              violations={allViolationsList}
              onOpenJunctions={() => navigate('/dashboard/admin/junctions')}
              onOpenIncidents={() => navigate('/dashboard/admin/incidents')}
            />
          </Suspense>
        )}
        {activeSection === 'junctions' && (
          <JunctionManagementPanel
            junctions={junctionsList}
            incidents={incidentsList}
            loading={loading}
            error={error}
            onRetry={loadSectionData}
            currentUser={user}
            onChanged={loadSectionData}
            onOpenMap={() => navigate('/dashboard/admin/traffic-map')}
            onNotify={pushToast}
          />
        )}
        {activeSection === 'signal-simulator' && (
          <AdaptiveSignalSimulator junctions={junctionsList} />
        )}
        {activeSection === 'emergency' && (
          <EmergencyCorridorPanel
            emergencies={emergenciesList}
            junctions={junctionsList}
            loading={loading}
            error={error}
            onRetry={loadSectionData}
            currentUser={user}
            onChanged={loadSectionData}
            onOpenMap={() => navigate('/dashboard/admin/traffic-map')}
            onNotify={pushToast}
          />
        )}
        {activeSection === 'incidents' && (
          <IncidentManagementPanel
            incidents={incidentsList}
            officers={officersList}
            violations={allViolationsList}
            emergencies={emergenciesList}
            loading={loading}
            error={error}
            onRetry={loadSectionData}
            currentUser={user}
            onChanged={loadSectionData}
            onNotify={pushToast}
          />
        )}
        {activeSection === 'citizens' && (
          <Suspense
            fallback={
              <div className="rounded-xl border border-[#DDE5F0] bg-white p-8 text-center text-sm text-slate-500">
                Loading Citizen Management Module...
              </div>
            }
          >
            <CitizenManagementModule
              activeTab={subSection || 'directory'}
              onSelectTab={(tab) => navigate(`/dashboard/admin/citizens/${tab}`)}
              currentUser={user}
              vehicles={allVehiclesList}
              violations={allViolationsList}
              challans={challansList}
              payments={paymentsList}
              incidents={incidentsList}
              appeals={appealsList}
              officers={officersList}
              onInspectViolation={setSelectedViolationDetails}
              onInspectChallan={setSelectedChallanDetails}
              onInspectReceipt={(p) =>
                handleOpenDemoReceipt(p.paymentId || p.challanId)
              }
              onOpenAppealTab={() => navigate('/dashboard/admin/appeals')}
              onDataChanged={loadSectionData}
              onNotify={pushToast}
            />
          </Suspense>
        )}
        {(activeSection === 'officials' || activeSection === 'officers') && (
          <Suspense
            fallback={
              <div className="rounded-xl border border-[#DDE5F0] bg-white p-8 text-center text-sm text-slate-500">
                Loading Official Management Module...
              </div>
            }
          >
            <OfficialManagementModule
              activeTab={subSection || 'directory'}
              onSelectTab={(tab) => navigate(`/dashboard/admin/officials/${tab}`)}
              currentUser={user}
              violations={allViolationsList}
              junctions={junctionsList}
              onDataChanged={loadSectionData}
              onNotify={pushToast}
            />
          </Suspense>
        )}
        {activeSection === 'emergency-management' && (
          <div className="space-y-6">
            <div id="active-citizen-alerts" className="scroll-mt-24">
              <ActiveCitizenBroadcastAlertsCard
                alerts={citizenBroadcastAlerts}
                currentUserId={user?.uid}
                onNotify={pushToast}
              />
            </div>
            <Suspense
              fallback={
                <div className="rounded-xl border border-[#DDE5F0] bg-white p-8 text-center text-sm text-slate-500">
                  Loading Emergency Command Center...
                </div>
              }
            >
              <EmergencyCommandCenter
                activeTab={subSection || 'overview'}
                onSelectTab={(tab) =>
                  navigate(`/dashboard/admin/emergency-management/${tab}`)
                }
                currentUser={user}
                onNotify={pushToast}
              />
            </Suspense>
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              <PersistentNotificationCenter
                userId={user?.uid}
                role="admin"
                enableSoundControls={true}
                onBroadcastsChange={setCitizenBroadcastAlerts}
                onNavigate={(path) => navigate(path)}
              />
              <EscalationCenterPanel
                incidents={incidentsList || []}
                currentUser={user}
                canEditPolicy={true}
                onSelectIncident={() =>
                  navigate('/dashboard/admin/emergency-management/incidents')
                }
                onAssignSupervisor={() =>
                  navigate('/dashboard/admin/emergency-management/dispatch')
                }
                onRequestReassignment={() =>
                  navigate('/dashboard/admin/emergency-management/dispatch')
                }
              />
            </div>
          </div>
        )}
        {activeSection === 'users' && renderUsersSection()}
        {activeSection === 'vehicles' && renderVehiclesSection()}
        {activeSection === 'violations' && renderViolationsSection()}
        {activeSection === 'violation-types' && renderViolationTypesSection()}
        {activeSection === 'operations' && (
          <div className="space-y-6">
            <SystemHealthPanel />
            <StolenVehiclePanel currentUser={user} />
            <VehicleCompliancePanel />
            <RoadClosureManagerPanel currentUser={user} />
            <CityResourcePlannerPanel />
            <SchoolAndEventSafetyPanel currentUser={user} />
            <CityPlanningSuitePanel
              incidents={incidentsList}
              currentUser={user}
              canManageCameras={true}
            />
          </div>
        )}
        {activeSection === 'evidence' && (
          <EvidenceVaultPanel
            records={evidenceVaultList}
            violations={allViolationsList}
            incidents={incidentsList}
            loading={loading}
            error={error}
            onRetry={loadSectionData}
            currentUser={user}
            onChanged={loadSectionData}
            onNotify={pushToast}
          />
        )}
        {activeSection === 'challans' && renderChallansSection()}
        {activeSection === 'appeals' && (
          <ChallanAppealsPanel
            appeals={appealsList}
            challans={challansList}
            loading={loading}
            error={error}
            onRetry={loadSectionData}
            currentUser={user}
            onChanged={loadSectionData}
            onNotify={pushToast}
          />
        )}
        {activeSection === 'payments' && renderPaymentsSection()}
        {activeSection === 'analytics' && renderAnalyticsSection()}
        {activeSection === 'reports' && (
          <Suspense
            fallback={
              <div className="rounded-xl border border-[#DDE5F0] bg-white p-8 text-center text-sm text-slate-500">
                Loading Advanced Report Studio...
              </div>
            }
          >
            <ReportStudioPanel
              currentUser={user}
              violations={allViolationsList}
              challans={challansList}
              payments={paymentsList}
              incidents={incidentsList}
              officers={officersList}
              junctions={junctionsList}
              emergencies={emergenciesList}
              evidence={evidenceVaultList}
            />
          </Suspense>
        )}
        {activeSection === 'audit-logs' && <AuditLogsPanel />}
        {activeSection === 'settings' && renderSettingsSection()}
      </SectionErrorBoundary>

      <ViolationDetailsModal
        key={`admin-vio-${selectedViolationDetails?.violationId || 'none'}`}
        violation={selectedViolationDetails}
        viewerRole="admin"
        onClose={() => setSelectedViolationDetails(null)}
      />

      <DigitalChallanModal
        challan={selectedChallanDetails}
        viewerRole="admin"
        onClose={() => setSelectedChallanDetails(null)}
        onInspectViolation={handleInspectLinkedViolation}
        onCancelChallan={(challan) => {
          setCancelChallanError('')
          setCancelTargetChallan(challan)
        }}
        onViewReceipt={(challan) =>
          handleOpenDemoReceipt(challan.paymentId || challan.challanId)
        }
      />

      <CancelChallanModal
        key={cancelTargetChallan?.challanId || 'cancel-closed'}
        challan={cancelTargetChallan}
        isSubmitting={isChallanMutating}
        serverError={cancelChallanError}
        onClose={() => {
          setCancelTargetChallan(null)
          setCancelChallanError('')
        }}
        onConfirm={handleCancelChallanConfirm}
      />

      <DemoReceiptModal
        receipt={selectedReceipt}
        onClose={() => setSelectedReceipt(null)}
      />

      <AnalyticsDrillDownModal
        drillDown={analyticsDrillDown}
        onClose={() => setAnalyticsDrillDown(null)}
        onInspectViolation={(v) => {
          const full =
            allViolationsList.find(
              (item) => (item.violationId || item.id) === (v.violationId || v.id)
            ) || v
          setAnalyticsDrillDown(null)
          setSelectedViolationDetails(full)
        }}
        onInspectChallan={(c) => {
          setAnalyticsDrillDown(null)
          dashboardDataService
            .getChallanById(c.challanId || c.id, user)
            .then((res) => {
              if (res.success) setSelectedChallanDetails(res.data)
            })
        }}
        onExportCsv={(dd) =>
          exportRecordsCsv(
            dd.kind,
            dd.records,
            `demo-drilldown-${dd.kind}.csv`
          )
        }
      />

      <AssignOfficerModal
        key={`admin-assign-${assignTargetViolation?.violationId || 'none'}`}
        violation={assignTargetViolation}
        officers={officersList}
        isSubmitting={isViolationMutating}
        onClose={() => setAssignTargetViolation(null)}
        onConfirm={handleAssignOfficerConfirm}
      />

      <ViolationTypeFormModal
        key={
          vtModalState
            ? vtModalState.typeObj?.typeId || 'new-vt'
            : 'closed-vt'
        }
        isOpen={Boolean(vtModalState)}
        initialType={vtModalState?.typeObj || null}
        isSubmitting={isVtSaving}
        serverError={vtServerError}
        serverFieldErrors={vtFieldErrors}
        onClose={() => setVtModalState(null)}
        onSubmit={handleViolationTypeSubmit}
      />

      <SectionErrorBoundary
        key={`admin-veh-modal-${selectedVehicleDetails?.vehicleId || 'none'}`}
        sectionTitle="Vehicle Details Drawer"
        onRetry={() => setSelectedVehicleDetails(null)}
      >
        <VehicleDetailsModal
          vehicle={selectedVehicleDetails}
          onClose={() => setSelectedVehicleDetails(null)}
          showOwnerDetails={true}
        />
      </SectionErrorBoundary>

      <VehicleFormModal
        key={editingVehicle ? `admin-edit-${editingVehicle.vehicleId}` : 'admin-edit-closed'}
        isOpen={Boolean(editingVehicle)}
        mode="admin-edit"
        initialVehicle={editingVehicle}
        isSubmitting={isVehicleMutating}
        serverError={vehicleEditError}
        serverFieldErrors={vehicleEditFieldErrors}
        onClose={() => setEditingVehicle(null)}
        onSubmit={handleVehicleEditSubmit}
      />

      <ConfirmVehicleActionModal
        key={
          confirmVehicleAction
            ? `admin-confirm-${confirmVehicleAction.type}-${confirmVehicleAction.vehicle?.vehicleId}`
            : 'admin-confirm-closed'
        }
        actionState={confirmVehicleAction}
        isSubmitting={isVehicleMutating}
        onClose={() => setConfirmVehicleAction(null)}
        onConfirm={handleConfirmVehicleAction}
      />
    </DashboardLayout>
  )
}
