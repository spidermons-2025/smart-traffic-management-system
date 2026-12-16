import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Eye,
  FileText,
  Gavel,
  MessageSquareWarning,
  PauseCircle,
  PlayCircle,
  Search,
  ShieldAlert,
  UserCheck,
  Users,
} from 'lucide-react'
import { GRIEVANCE_STATUSES, hasPermission } from '../../constants/rbacConstants'
import { adminGovernanceService } from '../../services/providers/firebase/adminGovernanceService'
import { formatInr } from '../../utils/formatters'
import { DataTable } from '../dashboard/DataTable'
import { StatCard } from '../dashboard/StatCard'
import { StatusBadge } from '../dashboard/StatusBadge'
import { Alert } from '../ui/Alert'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { InputField } from '../ui/InputField'
import { Modal } from '../ui/Modal'
import { PageHeader } from '../ui/PageHeader'

const CITIZEN_TABS = [
  { key: 'directory', label: 'All Registered Citizens', icon: Users },
  { key: 'profiles', label: 'Citizen Profiles', icon: UserCheck },
  { key: 'complaints', label: 'Complaint Management', icon: MessageSquareWarning },
  { key: 'violations', label: 'Traffic Violation Reports', icon: ShieldAlert },
  { key: 'grievances', label: 'Grievance Management', icon: Gavel },
  { key: 'challans', label: 'E-Challan Records', icon: FileText },
  { key: 'payments', label: 'Payment History', icon: CreditCard },
  { key: 'status', label: 'Citizen Account Status & Control', icon: PauseCircle },
]

/**
 * Dedicated Admin Module A: Citizen Management.
 * Isolates Citizen records, profiles, complaints, violations, grievances,
 * E-Challans, payments, and Activate/Suspend controls from Staff/Officials.
 */
export function CitizenManagementModule({
  activeTab = 'directory',
  onSelectTab,
  currentUser,
  vehicles = [],
  violations = [],
  challans = [],
  payments = [],
  incidents = [],
  appeals = [],
  officers = [],
  onInspectViolation,
  onInspectChallan,
  onInspectReceipt,
  onOpenAppealTab,
  onDataChanged,
  onNotify,
}) {
  const safeTab = CITIZEN_TABS.some((t) => t.key === activeTab) ? activeTab : 'directory'
  const canSuspend = hasPermission(currentUser, 'citizens.suspend')
  const canResolveGrievances = hasPermission(currentUser, 'grievances.resolve')

  const [citizens, setCitizens] = useState([])
  const [grievances, setGrievances] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadTick, setReloadTick] = useState(0)

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [selectedCitizen, setSelectedCitizen] = useState(null)

  const [statusDialog, setStatusDialog] = useState(null)
  const [statusReason, setStatusReason] = useState('')
  const [statusMutating, setStatusMutating] = useState(false)
  const [statusError, setStatusError] = useState('')

  const [grievanceDialog, setGrievanceDialog] = useState(null)
  const [grievanceNextStatus, setGrievanceNextStatus] = useState('Under Review')
  const [grievanceAssignUid, setGrievanceAssignUid] = useState('')
  const [grievanceNotes, setGrievanceNotes] = useState('')
  const [grievanceSaving, setGrievanceSaving] = useState(false)

  useEffect(() => {
    let active = true
    Promise.all([
      adminGovernanceService.getCitizens(),
      adminGovernanceService.getGrievances(currentUser).catch(() => []),
    ])
      .then(([cRows, gRows]) => {
        if (!active) return
        setCitizens(cRows)
        setGrievances(gRows)
        setError('')
        setLoading(false)
      })
      .catch((err) => {
        if (!active) return
        setError(err?.message || 'Unable to load Citizen management records.')
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [currentUser, reloadTick])

  const refreshModule = () => {
    setLoading(true)
    setReloadTick((n) => n + 1)
    onDataChanged?.()
  }

  const citizensWithStats = useMemo(() => {
    return citizens.map((c) => {
      const uid = c.uid || c.id
      const ownedVehicles = vehicles.filter((v) => v.ownerId === uid)
      const ownedViolations = violations.filter((v) => v.ownerId === uid)
      const ownedChallans = challans.filter((ch) => ch.ownerId === uid)
      const pendingChallans = ownedChallans.filter((ch) => ch.status === 'Pending Payment')
      const ownedPayments = payments.filter((p) => p.ownerId === uid)
      const ownedGrievances = grievances.filter((g) => g.ownerId === uid)
      const ownedIncidents = incidents.filter((inc) => inc.reporterId === uid)
      return {
        ...c,
        vehicleCount: ownedVehicles.length,
        violationCount: ownedViolations.length,
        challanCount: ownedChallans.length,
        pendingChallanCount: pendingChallans.length,
        outstandingAmount: pendingChallans.reduce((s, ch) => s + Number(ch.fineAmount || 0), 0),
        paymentCount: ownedPayments.length,
        complaintCount: ownedIncidents.length + ownedGrievances.length,
        ownedVehicles,
        ownedViolations,
        ownedChallans,
        ownedPayments,
        ownedGrievances,
        ownedIncidents,
      }
    })
  }, [citizens, vehicles, violations, challans, payments, grievances, incidents])

  const filteredCitizens = useMemo(() => {
    const q = search.trim().toLowerCase()
    return citizensWithStats.filter((c) => {
      const mStatus =
        statusFilter === 'all' ||
        c.status === statusFilter ||
        c.accountStatus === statusFilter.toLowerCase()
      const mQ =
        !q ||
        c.fullName.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.uid.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q)
      return mStatus && mQ
    })
  }, [citizensWithStats, search, statusFilter])

  const activeProfile = useMemo(() => {
    if (selectedCitizen) {
      return (
        citizensWithStats.find((c) => c.uid === selectedCitizen.uid) ||
        citizensWithStats[0] ||
        null
      )
    }
    return citizensWithStats[0] || null
  }, [selectedCitizen, citizensWithStats])

  const complaintsRows = useMemo(() => {
    const q = search.trim().toLowerCase()
    const combined = [
      ...grievances
        .filter((g) => g.type === 'Complaint')
        .map((g) => ({
          id: g.grievanceId,
          source: 'Complaint Form',
          citizenName: g.ownerName,
          category: g.category,
          subject: g.subject,
          status: g.status,
          date: g.createdAt,
          rawGrievance: g,
        })),
      ...incidents
        .filter((inc) => inc.reporterRole === 'citizen')
        .map((inc) => ({
          id: inc.incidentId,
          source: 'Citizen Road Report',
          citizenName: inc.reporterName,
          category: inc.category,
          subject: `${inc.location} — ${inc.description}`,
          status: inc.status,
          date: inc.createdAt,
          rawIncident: inc,
        })),
    ]
    if (!q) return combined
    return combined.filter(
      (r) =>
        r.id.toLowerCase().includes(q) ||
        String(r.citizenName || '').toLowerCase().includes(q) ||
        String(r.subject || '').toLowerCase().includes(q)
    )
  }, [grievances, incidents, search])

  const grievanceRows = useMemo(() => {
    const q = search.trim().toLowerCase()
    const merged = [
      ...grievances.map((g) => ({
        id: g.grievanceId,
        kind: g.type,
        ownerName: g.ownerName,
        category: g.category,
        subject: g.subject,
        status: g.status,
        date: g.createdAt,
        rawGrievance: g,
      })),
      ...appeals.map((a) => ({
        id: a.appealId,
        kind: 'Challan Appeal',
        ownerName: a.ownerName,
        category: a.challanNumber,
        subject: a.reason,
        status: a.status,
        date: a.createdAt,
        rawAppeal: a,
      })),
    ]
    if (!q) return merged
    return merged.filter(
      (r) =>
        r.id.toLowerCase().includes(q) ||
        String(r.ownerName || '').toLowerCase().includes(q) ||
        String(r.subject || '').toLowerCase().includes(q)
    )
  }, [grievances, appeals, search])

  const filteredViolations = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return violations
    return violations.filter(
      (v) =>
        String(v.violationId || '').toLowerCase().includes(q) ||
        String(v.registrationNumber || '').toLowerCase().includes(q) ||
        String(v.ownerName || '').toLowerCase().includes(q) ||
        String(v.violationType || '').toLowerCase().includes(q)
    )
  }, [violations, search])

  const filteredChallans = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return challans
    return challans.filter(
      (c) =>
        String(c.challanNumber || '').toLowerCase().includes(q) ||
        String(c.registrationNumber || '').toLowerCase().includes(q) ||
        String(c.ownerName || '').toLowerCase().includes(q)
    )
  }, [challans, search])

  const filteredPayments = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return payments
    return payments.filter(
      (p) =>
        String(p.transactionId || '').toLowerCase().includes(q) ||
        String(p.challanNumber || '').toLowerCase().includes(q) ||
        String(p.registrationNumber || '').toLowerCase().includes(q)
    )
  }, [payments, search])

  const handleConfirmAccountStatus = async (e) => {
    e.preventDefault()
    if (!statusDialog) return
    setStatusMutating(true)
    setStatusError('')
    const res = await adminGovernanceService.setCitizenAccountStatus(
      statusDialog.citizen.uid,
      {
        accountStatus: statusDialog.nextStatus,
        reason: statusReason,
      },
      currentUser
    )
    setStatusMutating(false)
    if (!res.success) {
      setStatusError(res.error || 'Unable to update Citizen status.')
      return
    }
    onNotify?.({
      variant: 'success',
      title: 'Citizen Status Updated',
      message: res.message,
    })
    setStatusDialog(null)
    setStatusReason('')
    refreshModule()
  }

  const handleUpdateGrievance = async (e) => {
    e.preventDefault()
    if (!grievanceDialog) return
    setGrievanceSaving(true)
    const res = await adminGovernanceService.updateGrievanceResolution(
      grievanceDialog.grievanceId,
      {
        status: grievanceNextStatus,
        assignedOfficerId: grievanceAssignUid || null,
        adminNotes: grievanceNotes,
      },
      currentUser
    )
    setGrievanceSaving(false)
    if (!res.success) {
      onNotify?.({ variant: 'error', title: 'Update Failed', message: res.error })
      return
    }
    onNotify?.({ variant: 'success', title: 'Grievance Updated', message: res.message })
    setGrievanceDialog(null)
    refreshModule()
  }

  const activeCount = citizens.filter((c) => c.accountStatus === 'active').length
  const suspendedCount = citizens.filter((c) => c.accountStatus !== 'active').length

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Module A • Public Portal Governance"
        title="Citizen Management"
        description="Dedicated administrative workspace for registered Citizens, profiles, road complaints, violation reports, grievances, E-Challans, payment ledgers, and account activation/suspension."
        badges={
          <>
            <Badge variant="navy">{citizens.length} Citizens</Badge>
            <Badge variant="green">{activeCount} Active</Badge>
            {suspendedCount > 0 && <Badge variant="amber">{suspendedCount} Suspended / Inactive</Badge>}
          </>
        }
      />

      {/* Dedicated Citizen Management Sub-Navigation */}
      <div className="rounded-xl border border-[#DDE5F0] bg-white p-2.5 shadow-2xs">
        <div className="flex flex-wrap gap-1.5">
          {CITIZEN_TABS.map((tab) => {
            const Icon = tab.icon
            const active = safeTab === tab.key
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => onSelectTab?.(tab.key)}
                className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-all cursor-pointer ${
                  active
                    ? 'bg-[#101B32] text-white shadow-xs'
                    : 'bg-[#F5F7FB] text-[#17243A] hover:bg-slate-200/70'
                }`}
              >
                <Icon
                  className={`h-3.5 w-3.5 ${active ? 'text-[#FFB547]' : 'text-[#182A46]'}`}
                  aria-hidden="true"
                />
                {tab.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Shared Search Bar for Active Sub-Module */}
      {safeTab !== 'profiles' && (
        <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#DDE5F0] bg-white p-4 sm:grid-cols-12">
          <div className="sm:col-span-8">
            <InputField
              id="citizen-module-search"
              name="citizenModuleSearch"
              placeholder="Search Citizens, IDs, registration plates, complaints, challans, or transactions..."
              leftIcon={Search}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {(safeTab === 'directory' || safeTab === 'status') && (
            <div className="sm:col-span-4">
              <select
                id="citizen-module-status-filter"
                name="citizenStatusFilter"
                aria-label="Filter Citizen accounts by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-[#17243A] focus:border-[#101B32] focus:outline-none"
              >
                <option value="all">All Account Statuses</option>
                <option value="Active">Active</option>
                <option value="Suspended">Suspended</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
          )}
        </div>
      )}

      {/* 1. All Registered Citizens */}
      {safeTab === 'directory' && (
        <DataTable
          loading={loading}
          error={error}
          onRetry={refreshModule}
          rows={filteredCitizens}
          rowKey="uid"
          emptyTitle="No registered Citizens found"
          emptyDescription="No Citizen documents under users/citizen/users match the current filters."
          columns={[
            {
              key: 'fullName',
              label: 'Citizen',
              render: (c) => (
                <div>
                  <p className="font-semibold text-[#101B32]">{c.fullName}</p>
                  <p className="text-xs text-slate-500">{c.email}</p>
                </div>
              ),
            },
            {
              key: 'uid',
              label: 'UID / Doc Slug',
              render: (c) => (
                <div>
                  <p className="font-mono text-xs font-semibold">{c.profileDocId}</p>
                  <p className="font-mono text-[10px] text-slate-400">{c.uid}</p>
                </div>
              ),
            },
            { key: 'phone', label: 'Phone', render: (c) => c.phone || '—' },
            {
              key: 'vehicleCount',
              label: 'Vehicles / Challans',
              render: (c) => (
                <span className="text-xs font-medium text-[#17243A]">
                  {c.vehicleCount} veh • {c.pendingChallanCount} pending
                </span>
              ),
            },
            {
              key: 'status',
              label: 'Status',
              render: (c) => <StatusBadge status={c.status} />,
            },
            {
              key: 'actions',
              label: 'Actions',
              render: (c) => (
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setSelectedCitizen(c)
                      onSelectTab?.('profiles')
                    }}
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    Profile
                  </Button>
                  {canSuspend && (
                    <Button
                      variant={c.accountStatus === 'active' ? 'ghost' : 'primary'}
                      size="sm"
                      onClick={() => {
                        setStatusError('')
                        setStatusReason('')
                        setStatusDialog({
                          citizen: c,
                          nextStatus: c.accountStatus === 'active' ? 'suspended' : 'active',
                        })
                      }}
                    >
                      {c.accountStatus === 'active' ? 'Suspend' : 'Activate'}
                    </Button>
                  )}
                </div>
              ),
            },
          ]}
        />
      )}

      {/* 2. Citizen Profiles Inspector */}
      {safeTab === 'profiles' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-4 space-y-3 rounded-xl border border-[#DDE5F0] bg-white p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Select Registered Citizen
            </p>
            <div className="max-h-[460px] divide-y divide-slate-100 overflow-y-auto">
              {citizensWithStats.map((c) => {
                const selected = activeProfile?.uid === c.uid
                return (
                  <button
                    key={c.uid}
                    type="button"
                    onClick={() => setSelectedCitizen(c)}
                    className={`w-full px-3 py-2.5 text-left transition-colors rounded-lg cursor-pointer ${
                      selected ? 'bg-[#101B32] text-white' : 'hover:bg-slate-50 text-[#17243A]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold truncate">{c.fullName}</span>
                      <StatusBadge status={c.status} />
                    </div>
                    <p className={`text-[11px] truncate ${selected ? 'text-slate-300' : 'text-slate-500'}`}>
                      {c.email} • {c.vehicleCount} vehicles
                    </p>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="lg:col-span-8 space-y-4">
            {!activeProfile ? (
              <Alert variant="info" title="No Citizen Selected">
                No Citizen profile records exist in Firestore yet.
              </Alert>
            ) : (
              <div className="space-y-4 rounded-xl border border-[#DDE5F0] bg-white p-6">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <h2 className="text-lg font-bold text-[#101B32]">{activeProfile.fullName}</h2>
                    <p className="text-xs text-slate-500">
                      {activeProfile.email} • {activeProfile.phone || 'No phone on file'}
                    </p>
                    <p className="font-mono text-[11px] text-slate-400 mt-1">
                      UID: {activeProfile.uid} • Doc: users/citizen/users/{activeProfile.profileDocId}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={activeProfile.status} />
                    {canSuspend && (
                      <Button
                        variant={activeProfile.accountStatus === 'active' ? 'secondary' : 'primary'}
                        size="sm"
                        onClick={() => {
                          setStatusError('')
                          setStatusReason('')
                          setStatusDialog({
                            citizen: activeProfile,
                            nextStatus:
                              activeProfile.accountStatus === 'active' ? 'suspended' : 'active',
                          })
                        }}
                      >
                        {activeProfile.accountStatus === 'active' ? 'Suspend Account' : 'Activate Account'}
                      </Button>
                    )}
                  </div>
                </div>

                {activeProfile.statusReason && (
                  <Alert variant="warning" title="Suspension Rationale on Record">
                    {activeProfile.statusReason}
                  </Alert>
                )}

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <StatCard label="Vehicles" value={activeProfile.vehicleCount} accent="navy" />
                  <StatCard label="Violations" value={activeProfile.violationCount} accent="amber" />
                  <StatCard
                    label="Pending Fine"
                    value={formatInr(activeProfile.outstandingAmount)}
                    accent="slate"
                  />
                  <StatCard
                    label="Complaints / Grievances"
                    value={activeProfile.complaintCount}
                    accent="emerald"
                  />
                </div>

                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Registered Vehicles
                  </h3>
                  {activeProfile.ownedVehicles.length === 0 ? (
                    <p className="text-xs text-slate-500">No vehicles registered under this Citizen.</p>
                  ) : (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {activeProfile.ownedVehicles.map((v) => (
                        <div
                          key={v.vehicleId}
                          className="rounded-lg border border-slate-200 bg-[#F5F7FB] p-3 flex items-center justify-between gap-2"
                        >
                          <div>
                            <p className="font-mono text-xs font-bold text-[#101B32]">
                              {v.registrationNumber}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {v.manufacturer} {v.model} ({v.vehicleType})
                            </p>
                          </div>
                          <StatusBadge status={v.status} />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. Complaint Management */}
      {safeTab === 'complaints' && (
        <DataTable
          loading={loading}
          rows={complaintsRows}
          rowKey="id"
          emptyTitle="No Citizen complaints on record"
          emptyDescription="Citizen road complaints and safety hazard submissions appear here."
          columns={[
            {
              key: 'id',
              label: 'Complaint ID',
              render: (r) => <span className="font-mono text-xs font-semibold">{r.id}</span>,
            },
            { key: 'citizenName', label: 'Citizen' },
            { key: 'source', label: 'Channel' },
            { key: 'category', label: 'Category' },
            {
              key: 'subject',
              label: 'Details',
              render: (r) => <p className="max-w-md truncate text-xs text-slate-600">{r.subject}</p>,
            },
            {
              key: 'status',
              label: 'Status',
              render: (r) => <StatusBadge status={r.status} />,
            },
            {
              key: 'actions',
              label: 'Action',
              render: (r) =>
                r.rawGrievance && canResolveGrievances ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setGrievanceDialog(r.rawGrievance)
                      setGrievanceNextStatus(r.rawGrievance.status)
                      setGrievanceAssignUid(r.rawGrievance.assignedOfficerId || '')
                      setGrievanceNotes(r.rawGrievance.adminNotes || '')
                    }}
                  >
                    Resolve / Assign
                  </Button>
                ) : (
                  <span className="text-[11px] text-slate-400">Incident Queue</span>
                ),
            },
          ]}
        />
      )}

      {/* 4. Traffic Violation Reports */}
      {safeTab === 'violations' && (
        <DataTable
          loading={loading}
          rows={filteredViolations}
          rowKey="violationId"
          emptyTitle="No Traffic Violation Reports found"
          columns={[
            {
              key: 'violationId',
              label: 'Violation ID',
              render: (v) => <span className="font-mono text-xs font-semibold">{v.violationId}</span>,
            },
            {
              key: 'registrationNumber',
              label: 'Vehicle Plate',
              render: (v) => <span className="font-mono text-xs">{v.registrationNumber}</span>,
            },
            { key: 'ownerName', label: 'Citizen Owner' },
            { key: 'violationType', label: 'Offense' },
            {
              key: 'fineAmountSnapshot',
              label: 'Fine',
              render: (v) => <span className="font-semibold">{formatInr(v.fineAmountSnapshot)}</span>,
            },
            {
              key: 'reviewStatus',
              label: 'Status',
              render: (v) => <StatusBadge status={v.reviewStatus} />,
            },
            {
              key: 'actions',
              label: 'Action',
              render: (v) => (
                <Button variant="ghost" size="sm" onClick={() => onInspectViolation?.(v)}>
                  Inspect
                </Button>
              ),
            },
          ]}
        />
      )}

      {/* 5. Grievance Management */}
      {safeTab === 'grievances' && (
        <div className="space-y-4">
          {appeals.length > 0 && (
            <Alert variant="info" title="E-Challan Appeals Included">
              Dedicated E-Challan waiver appeals can also be adjudicated in full detail inside the{' '}
              <button
                type="button"
                onClick={onOpenAppealTab}
                className="font-semibold underline cursor-pointer"
              >
                Challan Appeals Workspace
              </button>
              .
            </Alert>
          )}
          <DataTable
            loading={loading}
            rows={grievanceRows}
            rowKey="id"
            emptyTitle="No Citizen grievances or appeals logged"
            columns={[
              {
                key: 'id',
                label: 'Grievance / Appeal ID',
                render: (r) => <span className="font-mono text-xs font-semibold">{r.id}</span>,
              },
              { key: 'kind', label: 'Type' },
              { key: 'ownerName', label: 'Citizen' },
              { key: 'category', label: 'Category / Ref', render: (r) => <span className="block max-w-[140px] truncate text-xs">{r.category}</span> },
              {
                key: 'subject',
                label: 'Statement',
                render: (r) => <p className="max-w-[180px] truncate text-xs text-slate-600" title={r.subject}>{r.subject}</p>,
              },
              {
                key: 'status',
                label: 'Status',
                render: (r) => <StatusBadge status={r.status} />,
              },
              {
                key: 'actions',
                label: 'Action',
                render: (r) =>
                  r.rawGrievance && canResolveGrievances ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setGrievanceDialog(r.rawGrievance)
                        setGrievanceNextStatus(r.rawGrievance.status)
                        setGrievanceAssignUid(r.rawGrievance.assignedOfficerId || '')
                        setGrievanceNotes(r.rawGrievance.adminNotes || '')
                      }}
                    >
                      Adjudicate
                    </Button>
                  ) : (
                    <Button variant="ghost" size="sm" onClick={onOpenAppealTab}>
                      Open Appeals
                    </Button>
                  ),
              },
            ]}
          />
        </div>
      )}

      {/* 6. E-Challan Records */}
      {safeTab === 'challans' && (
        <DataTable
          loading={loading}
          rows={filteredChallans}
          rowKey="challanId"
          emptyTitle="No Citizen E-Challans found"
          columns={[
            {
              key: 'challanNumber',
              label: 'Challan Number',
              render: (c) => <span className="font-mono text-xs font-semibold">{c.challanNumber}</span>,
            },
            { key: 'ownerName', label: 'Citizen' },
            {
              key: 'registrationNumber',
              label: 'Plate',
              render: (c) => <span className="font-mono text-xs">{c.registrationNumber}</span>,
            },
            { key: 'violationType', label: 'Violation' },
            {
              key: 'fineAmount',
              label: 'Amount',
              render: (c) => <span className="font-semibold">{formatInr(c.fineAmount)}</span>,
            },
            {
              key: 'status',
              label: 'Status',
              render: (c) => <StatusBadge status={c.status} />,
            },
            {
              key: 'actions',
              label: 'Inspect',
              render: (c) => (
                <Button variant="ghost" size="sm" onClick={() => onInspectChallan?.(c)}>
                  View Challan
                </Button>
              ),
            },
          ]}
        />
      )}

      {/* 7. Payment History */}
      {safeTab === 'payments' && (
        <DataTable
          loading={loading}
          rows={filteredPayments}
          rowKey="paymentId"
          emptyTitle="No Citizen payment records found"
          columns={[
            {
              key: 'transactionId',
              label: 'Transaction ID',
              render: (p) => <span className="font-mono text-xs font-semibold">{p.transactionId}</span>,
            },
            {
              key: 'challanNumber',
              label: 'Challan No.',
              render: (p) => <span className="font-mono text-xs">{p.challanNumber}</span>,
            },
            { key: 'registrationNumber', label: 'Vehicle' },
            { key: 'paymentMethod', label: 'Method' },
            {
              key: 'amount',
              label: 'Amount',
              render: (p) => <span className="font-semibold">{formatInr(p.amount)}</span>,
            },
            {
              key: 'paymentStatus',
              label: 'Status',
              render: (p) => <StatusBadge status={p.paymentStatus} />,
            },
            {
              key: 'actions',
              label: 'Receipt',
              render: (p) => (
                <Button variant="ghost" size="sm" onClick={() => onInspectReceipt?.(p)}>
                  Receipt
                </Button>
              ),
            },
          ]}
        />
      )}

      {/* 8. Citizen Account Status & Activate / Suspend Accounts */}
      {safeTab === 'status' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <StatCard label="Total Citizens" value={citizens.length} icon={Users} accent="navy" />
            <StatCard label="Active Accounts" value={activeCount} icon={CheckCircle2} accent="emerald" />
            <StatCard label="Suspended / Inactive" value={suspendedCount} icon={AlertTriangle} accent="amber" />
          </div>

          <DataTable
            loading={loading}
            rows={filteredCitizens}
            rowKey="uid"
            columns={[
              {
                key: 'fullName',
                label: 'Citizen Account',
                render: (c) => (
                  <div>
                    <p className="font-semibold text-[#101B32]">{c.fullName}</p>
                    <p className="text-xs text-slate-500">{c.email}</p>
                  </div>
                ),
              },
              {
                key: 'status',
                label: 'Account Status',
                render: (c) => <StatusBadge status={c.status} />,
              },
              {
                key: 'statusReason',
                label: 'Latest Status Note',
                render: (c) => <span className="text-xs text-slate-600">{c.statusReason || 'In good standing'}</span>,
              },
              {
                key: 'actions',
                label: 'Activate / Suspend',
                render: (c) =>
                  canSuspend ? (
                    <Button
                      variant={c.accountStatus === 'active' ? 'secondary' : 'primary'}
                      size="sm"
                      onClick={() => {
                        setStatusError('')
                        setStatusReason('')
                        setStatusDialog({
                          citizen: c,
                          nextStatus: c.accountStatus === 'active' ? 'suspended' : 'active',
                        })
                      }}
                    >
                      {c.accountStatus === 'active' ? (
                        <>
                          <PauseCircle className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
                          Suspend Citizen
                        </>
                      ) : (
                        <>
                          <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          Activate Citizen
                        </>
                      )}
                    </Button>
                  ) : (
                    <span className="text-xs text-slate-400">Read Only</span>
                  ),
              },
            ]}
          />
        </div>
      )}

      {/* Confirmation Modal: Activate / Suspend Citizen */}
      <Modal
        open={Boolean(statusDialog)}
        onClose={() => !statusMutating && setStatusDialog(null)}
        title={
          statusDialog?.nextStatus === 'active'
            ? 'Confirm Citizen Account Activation'
            : 'Confirm Citizen Account Suspension'
        }
        subtitle={statusDialog?.citizen?.email}
        icon={statusDialog?.nextStatus === 'active' ? PlayCircle : PauseCircle}
        maxWidthClass="max-w-md"
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setStatusDialog(null)}
              disabled={statusMutating}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              type="submit"
              form="citizen-status-confirm-form"
              disabled={statusMutating}
            >
              {statusMutating
                ? 'Updating...'
                : statusDialog?.nextStatus === 'active'
                  ? 'Confirm Activation'
                  : 'Confirm Suspension'}
            </Button>
          </>
        }
      >
        <form id="citizen-status-confirm-form" onSubmit={handleConfirmAccountStatus} className="space-y-4">
          {statusError && (
            <Alert variant="error" title="Status Update Failed">
              {statusError}
            </Alert>
          )}
          <Alert variant={statusDialog?.nextStatus === 'active' ? 'info' : 'warning'} title="Audited Action">
            {statusDialog?.nextStatus === 'active'
              ? `Reactivating ${statusDialog?.citizen?.fullName} restores portal sign-in in Firestore & Firebase Auth.`
              : `Suspending ${statusDialog?.citizen?.fullName} blocks sign-in and revokes active tokens when Admin SDK is enabled.`}
          </Alert>
          {statusDialog?.nextStatus !== 'active' && (
            <div className="space-y-1.5">
              <label htmlFor="citizen-suspend-reason" className="block text-xs font-semibold text-[#17243A]">
                Mandatory Suspension Reason *
              </label>
              <textarea
                id="citizen-suspend-reason"
                name="citizenSuspendReason"
                rows={3}
                required
                minLength={5}
                value={statusReason}
                onChange={(e) => setStatusReason(e.target.value)}
                placeholder="Explain the policy or verification rationale..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-[#17243A] focus:border-[#101B32] focus:outline-none"
              />
            </div>
          )}
        </form>
      </Modal>

      {/* Grievance / Complaint Adjudication Modal */}
      <Modal
        open={Boolean(grievanceDialog)}
        onClose={() => !grievanceSaving && setGrievanceDialog(null)}
        title={`Resolve ${grievanceDialog?.type || 'Grievance'} — ${grievanceDialog?.grievanceId || ''}`}
        subtitle={grievanceDialog?.ownerName}
        maxWidthClass="max-w-lg"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setGrievanceDialog(null)} disabled={grievanceSaving}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" type="submit" form="grievance-resolve-form" disabled={grievanceSaving}>
              {grievanceSaving ? 'Saving...' : 'Save Resolution'}
            </Button>
          </>
        }
      >
        <form id="grievance-resolve-form" onSubmit={handleUpdateGrievance} className="space-y-4">
          <p className="rounded-lg border border-slate-200 bg-[#F5F7FB] p-3 text-xs text-[#17243A]">
            <strong>{grievanceDialog?.subject}:</strong> {grievanceDialog?.description}
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="grv-status" className="block text-xs font-semibold text-[#17243A] mb-1">
                Status
              </label>
              <select
                id="grv-status"
                name="grievanceStatus"
                value={grievanceNextStatus}
                onChange={(e) => setGrievanceNextStatus(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-300 px-3 text-xs"
              >
                {GRIEVANCE_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="grv-assign" className="block text-xs font-semibold text-[#17243A] mb-1">
                Assign Official (Optional)
              </label>
              <select
                id="grv-assign"
                name="grievanceAssignOfficer"
                value={grievanceAssignUid}
                onChange={(e) => setGrievanceAssignUid(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-300 px-3 text-xs"
              >
                <option value="">Unassigned</option>
                {officers.map((o) => (
                  <option key={o.uid} value={o.uid}>
                    {o.name} ({o.assignedZone})
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="grv-notes" className="block text-xs font-semibold text-[#17243A] mb-1">
              Administrative Notes
            </label>
            <textarea
              id="grv-notes"
              name="grievanceNotes"
              rows={3}
              value={grievanceNotes}
              onChange={(e) => setGrievanceNotes(e.target.value)}
              placeholder="Document review findings or resolution notes..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>
        </form>
      </Modal>
    </div>
  )
}
