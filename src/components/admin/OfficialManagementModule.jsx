import { useEffect, useMemo, useState } from 'react'
import {
  Award,
  BarChart3,
  Briefcase,
  Building2,
  CalendarCheck,
  Check,
  ClipboardList,
  Copy,
  IdCard,
  KeyRound,
  Link2,
  MapPin,
  PauseCircle,
  PlayCircle,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react'
import {
  ATTENDANCE_STATUSES,
  DUTY_STATUSES,
  DUTY_TYPES,
  generateUniqueEmployeeId,
  hasPermission,
  ROLE_PERMISSIONS,
  STAFF_ROLE_LABELS,
  STAFF_ROLES,
  TRAFFIC_ZONES,
} from '../../constants/rbacConstants'
import { adminGovernanceService } from '../../services/providers/firebase/adminGovernanceService'
import { getTodayIsoDate } from '../../utils/dateUtils'
import { DataTable } from '../dashboard/DataTable'
import { StatusBadge } from '../dashboard/StatusBadge'
import { Alert } from '../ui/Alert'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { InputField } from '../ui/InputField'
import { Modal } from '../ui/Modal'
import { PageHeader } from '../ui/PageHeader'

const OFFICIAL_TABS = [
  { key: 'directory', label: 'All Officials', icon: Users },
  { key: 'onboarding', label: 'Add New Employee', icon: UserPlus },
  { key: 'employee-ids', label: 'Employee ID Management', icon: IdCard },
  { key: 'accounts', label: 'Official Account Management', icon: ShieldCheck },
  { key: 'departments', label: 'Department Management', icon: Building2 },
  { key: 'designations', label: 'Designation Management', icon: Award },
  { key: 'zones', label: 'Traffic Zone Assignment', icon: MapPin },
  { key: 'duties', label: 'Duty Assignment', icon: ClipboardList },
  { key: 'attendance', label: 'Attendance Management', icon: CalendarCheck },
  { key: 'performance', label: 'Performance Monitoring', icon: BarChart3 },
  { key: 'lifecycle', label: 'Suspend / Remove Official Accounts', icon: PauseCircle },
]

const EMPTY_EMPLOYEE_FORM = {
  fullName: '',
  email: '',
  phone: '',
  designation: 'Traffic Police Officer',
  department: 'Traffic Enforcement',
  assignedZone: TRAFFIC_ZONES[0],
  joiningDate: getTodayIsoDate(),
  staffRole: STAFF_ROLES.TRAFFIC_POLICE_OFFICER,
  shift: 'Morning',
  badgeNumber: '',
  password: '',
}

/**
 * Dedicated Admin Module B: Official Management & HR Governance.
 * Separates employee onboarding, RBAC roles, departments, designations,
 * zones, duties, attendance, performance, and suspension/removal from Citizens.
 */
export function OfficialManagementModule({
  activeTab = 'directory',
  onSelectTab,
  currentUser,
  violations = [],
  junctions = [],
  onDataChanged,
  onNotify,
}) {
  const safeTab = OFFICIAL_TABS.some((t) => t.key === activeTab) ? activeTab : 'directory'
  const canCreate = hasPermission(currentUser, 'officials.create')
  const canManage = hasPermission(currentUser, 'officials.manage')
  const canAssignAdmins = hasPermission(currentUser, 'roles.assignAdmin')
  const canRemove = hasPermission(currentUser, 'officials.remove')

  const [staffList, setStaffList] = useState([])
  const [departments, setDepartments] = useState([])
  const [designations, setDesignations] = useState([])
  const [duties, setDuties] = useState([])
  const [attendanceRows, setAttendanceRows] = useState([])
  const [backendStatus, setBackendStatus] = useState({ configured: false })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadTick, setReloadTick] = useState(0)

  const [search, setSearch] = useState('')
  const [zoneFilter, setZoneFilter] = useState('all')
  const [deptFilter, setDeptFilter] = useState('all')

  // Onboarding form state
  const [empForm, setEmpForm] = useState(EMPTY_EMPLOYEE_FORM)
  const [empSaving, setEmpSaving] = useState(false)
  const [empError, setEmpError] = useState('')
  const [empFieldErrors, setEmpFieldErrors] = useState({})
  const [createdResult, setCreatedResult] = useState(null)
  const [copiedId, setCopiedId] = useState(false)

  // Department & Designation creation state
  const [deptForm, setDeptForm] = useState({ name: '', code: '', headName: '', description: '' })
  const [desigForm, setDesigForm] = useState({
    title: '',
    defaultStaffRole: STAFF_ROLES.TRAFFIC_POLICE_OFFICER,
    gradeLevel: 'L1',
    description: '',
  })

  // Duty assignment state
  const [dutyForm, setDutyForm] = useState({
    officerUid: '',
    assignedZone: TRAFFIC_ZONES[0],
    junctionId: '',
    dutyType: DUTY_TYPES[0],
    dutyDate: getTodayIsoDate(),
    shift: 'Morning',
    notes: '',
  })

  // Attendance recording state
  const [attForm, setAttForm] = useState({
    officerUid: '',
    date: getTodayIsoDate(),
    shift: 'Morning',
    status: 'On Duty',
    checkInTime: '08:30',
    notes: '',
  })

  // Employee ID / Role / Zone edit dialog
  const [editTarget, setEditTarget] = useState(null)
  const [editValues, setEditValues] = useState({})
  const [editSaving, setEditSaving] = useState(false)

  // Suspend / Remove confirmation modal
  const [statusConfirm, setStatusConfirm] = useState(null)
  const [statusReason, setStatusReason] = useState('')
  const [statusSaving, setStatusSaving] = useState(false)

  useEffect(() => {
    if (!currentUser?.uid) return
    let active = true
    const canViewAdmins = currentUser?.roleKey === 'admin'
    Promise.all([
      adminGovernanceService.getStaffDirectory({ includeAdmins: canViewAdmins }),
      adminGovernanceService.getDepartments().catch(() => []),
      adminGovernanceService.getDesignations().catch(() => []),
      adminGovernanceService.getStaffDuties(currentUser).catch(() => []),
      adminGovernanceService.getAttendanceRecords(currentUser).catch(() => []),
      adminGovernanceService.checkAdminBackendStatus(),
    ])
      .then(([staff, depts, desigs, dRows, aRows, bk]) => {
        if (!active) return
        setStaffList(staff)
        setDepartments(depts)
        setDesignations(desigs)
        setDuties(dRows)
        setAttendanceRows(aRows)
        setBackendStatus(bk)
        const firstOffice = staff.find((s) => s.roleKey === 'office')
        if (firstOffice) {
          setDutyForm((p) => (p.officerUid ? p : { ...p, officerUid: firstOffice.uid }))
          setAttForm((p) => (p.officerUid ? p : { ...p, officerUid: firstOffice.uid }))
        }
        setError('')
        setLoading(false)
      })
      .catch((err) => {
        if (!active) return
        setError(
          err?.code === 'permission-denied'
            ? 'Missing or insufficient permissions. Verify your active Admin/Supervisor roleIndex and accountStatus.'
            : err?.message || 'Unable to load Official Management directory.'
        )
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [currentUser, reloadTick])

  const refreshAll = () => {
    setLoading(true)
    setReloadTick((n) => n + 1)
    onDataChanged?.()
  }

  const officeOfficials = useMemo(
    () => staffList.filter((s) => s.roleKey === 'office'),
    [staffList]
  )

  const staffWithPerformance = useMemo(() => {
    return staffList.map((emp) => {
      const uid = emp.uid || emp.id
      const assigned = violations.filter((v) => v.assignedOfficerId === uid)
      const reviewed = violations.filter(
        (v) =>
          v.reviewedBy === uid &&
          ['Approved', 'Rejected', 'Challan Issued'].includes(v.reviewStatus)
      )
      const approved = reviewed.filter((v) =>
        ['Approved', 'Challan Issued'].includes(v.reviewStatus)
      )
      const myDuties = duties.filter((d) => d.officerUid === uid)
      const completedDuties = myDuties.filter((d) => d.status === 'Completed').length
      const myAttendance = attendanceRows.filter((a) => a.officerUid === uid)
      return {
        ...emp,
        assignedCases: assigned.length,
        pendingCases: assigned.filter((v) =>
          ['Pending Review', 'Assigned', 'Under Review'].includes(v.reviewStatus)
        ).length,
        reviewedCases: reviewed.length,
        approvalRate: reviewed.length ? Math.round((approved.length / reviewed.length) * 100) : 0,
        totalDuties: myDuties.length,
        completedDuties,
        attendanceLogsCount: myAttendance.length,
      }
    })
  }, [staffList, violations, duties, attendanceRows])

  const filteredStaff = useMemo(() => {
    const q = search.trim().toLowerCase()
    return staffWithPerformance.filter((emp) => {
      const mZone = zoneFilter === 'all' || emp.assignedZone === zoneFilter
      const mDept = deptFilter === 'all' || emp.department === deptFilter
      const mQ =
        !q ||
        emp.fullName.toLowerCase().includes(q) ||
        emp.email.toLowerCase().includes(q) ||
        String(emp.employeeId || '').toLowerCase().includes(q) ||
        String(emp.badgeNumber || '').toLowerCase().includes(q) ||
        String(emp.designation || '').toLowerCase().includes(q)
      return mZone && mDept && mQ
    })
  }, [staffWithPerformance, search, zoneFilter, deptFilter])

  const handleCreateEmployee = async (e) => {
    e.preventDefault()
    setEmpSaving(true)
    setEmpError('')
    setEmpFieldErrors({})
    const res = await adminGovernanceService.createEmployee(empForm, currentUser)
    setEmpSaving(false)
    if (!res.success) {
      setEmpError(res.error || 'Could not create employee account.')
      if (res.fieldErrors) setEmpFieldErrors(res.fieldErrors)
      return
    }
    setCreatedResult({
      ...res.data,
      tempPasswordDisplay: empForm.password || '',
    })
    onNotify?.({
      variant: 'success',
      title: 'Employee Onboarded',
      message: res.message,
    })
    refreshAll()
  }

  const handleSaveDepartment = async (e) => {
    e.preventDefault()
    const res = await adminGovernanceService.saveDepartment(deptForm, currentUser)
    if (!res.success) {
      onNotify?.({ variant: 'error', title: 'Department Error', message: res.error })
      return
    }
    setDeptForm({ name: '', code: '', headName: '', description: '' })
    onNotify?.({ variant: 'success', title: 'Department Saved', message: res.message })
    refreshAll()
  }

  const handleSaveDesignation = async (e) => {
    e.preventDefault()
    const res = await adminGovernanceService.saveDesignation(desigForm, currentUser)
    if (!res.success) {
      onNotify?.({ variant: 'error', title: 'Designation Error', message: res.error })
      return
    }
    setDesigForm({
      title: '',
      defaultStaffRole: STAFF_ROLES.TRAFFIC_POLICE_OFFICER,
      gradeLevel: 'L1',
      description: '',
    })
    onNotify?.({ variant: 'success', title: 'Designation Saved', message: res.message })
    refreshAll()
  }

  const handleCreateDuty = async (e) => {
    e.preventDefault()
    const officer = staffList.find((s) => s.uid === dutyForm.officerUid)
    const jnc = junctions.find((j) => (j.junctionId || j.id) === dutyForm.junctionId)
    const res = await adminGovernanceService.createStaffDuty(
      {
        ...dutyForm,
        officerName: officer?.fullName || '',
        employeeId: officer?.employeeId || '',
        department: officer?.department || 'Traffic Enforcement',
        junctionId: jnc ? jnc.junctionId || jnc.id : null,
        junctionName: jnc ? jnc.name : dutyForm.assignedZone,
      },
      currentUser
    )
    if (!res.success) {
      onNotify?.({ variant: 'error', title: 'Duty Assignment Failed', message: res.error })
      return
    }
    onNotify?.({ variant: 'success', title: 'Duty Assigned', message: res.message })
    refreshAll()
  }

  const handleRecordAttendance = async (e) => {
    e.preventDefault()
    const officer = staffList.find((s) => s.uid === attForm.officerUid)
    const res = await adminGovernanceService.recordAttendance(
      {
        ...attForm,
        officerName: officer?.fullName || '',
        employeeId: officer?.employeeId || '',
        department: officer?.department || 'Traffic Enforcement',
        assignedZone: officer?.assignedZone || TRAFFIC_ZONES[0],
      },
      currentUser
    )
    if (!res.success) {
      onNotify?.({ variant: 'error', title: 'Attendance Failed', message: res.error })
      return
    }
    onNotify?.({ variant: 'success', title: 'Attendance Saved', message: res.message })
    refreshAll()
  }

  const handleSaveEditModal = async (e) => {
    e.preventDefault()
    if (!editTarget) return
    setEditSaving(true)
    const res = await adminGovernanceService.updateOfficialRecord(
      editTarget.uid,
      editValues,
      currentUser
    )
    setEditSaving(false)
    if (!res.success) {
      onNotify?.({ variant: 'error', title: 'Update Failed', message: res.error })
      return
    }
    onNotify?.({ variant: 'success', title: 'Official Updated', message: res.message })
    setEditTarget(null)
    refreshAll()
  }

  const handleConfirmLifecycleStatus = async (e) => {
    e.preventDefault()
    if (!statusConfirm) return
    setStatusSaving(true)
    const res = await adminGovernanceService.setOfficialAccountStatus(
      statusConfirm.emp.uid,
      {
        accountStatus: statusConfirm.nextStatus,
        reason: statusReason,
        removeAccount: Boolean(statusConfirm.removeAccount),
      },
      currentUser
    )
    setStatusSaving(false)
    if (!res.success) {
      onNotify?.({ variant: 'error', title: 'Operation Failed', message: res.error })
      return
    }
    onNotify?.({ variant: 'success', title: 'Official Account Updated', message: res.message })
    setStatusConfirm(null)
    setStatusReason('')
    refreshAll()
  }

  const openEditForOfficial = (emp, focusMode = 'general') => {
    setEditTarget({ ...emp, focusMode })
    setEditValues({
      employeeId:
        emp.employeeId ||
        generateUniqueEmployeeId(staffList.map((s) => s.employeeId)),
      badgeNumber: emp.badgeNumber || '',
      staffRole: emp.staffRole,
      designation: emp.designation || '',
      department: emp.department || 'Traffic Enforcement',
      assignedZone: emp.assignedZone || TRAFFIC_ZONES[0],
      shift: emp.shift || 'Morning',
      dutySummary: emp.dutySummary || '',
    })
  }

  const handleGenerateResetLink = async (emp) => {
    const res = await adminGovernanceService.generateEmployeePasswordLink(emp.email, currentUser)
    if (!res.success) {
      onNotify?.({ variant: 'warning', title: 'Password Setup Link', message: res.error })
      return
    }
    if (res.data?.passwordSetupLink) {
      try {
        await navigator.clipboard.writeText(res.data.passwordSetupLink)
      } catch {
        // clipboard optional
      }
      onNotify?.({
        variant: 'success',
        title: 'Setup Link Ready (Copied if permitted)',
        message: `${res.message} Link generated cleanly without storing passwords.`,
      })
      return
    }
    onNotify?.({
      variant: 'success',
      title: 'Password Reset Email Sent',
      message: res.message,
    })
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Module B • Workforce & Authority Governance"
        title="Official Management"
        description="Complete HR, RBAC role authorization, employee onboarding, department/designation catalog, traffic zone assignment, shift duties, attendance, performance, and suspension controls."
        badges={
          <>
            <Badge variant="navy">{officeOfficials.length} Field Officials</Badge>
            <Badge variant="neutral">{staffList.length} Total Staff</Badge>
            <Badge variant={backendStatus.configured ? 'green' : 'amber'}>
              {backendStatus.configured ? 'Firebase Admin SDK Active' : 'Spark Auth Fallback Mode'}
            </Badge>
          </>
        }
        actions={
          canCreate && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setCreatedResult(null)
                setEmpError('')
                setEmpFieldErrors({})
                onSelectTab?.('onboarding')
              }}
            >
              <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
              Add New Employee
            </Button>
          )
        }
      />

      {/* Dedicated Official Sub-Navigation */}
      <div className="rounded-xl border border-[#DDE5F0] bg-white p-2.5 shadow-2xs">
        <div className="flex flex-wrap gap-1.5">
          {OFFICIAL_TABS.map((tab) => {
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

      {/* Filter Bar for Table Views */}
      {['directory', 'employee-ids', 'accounts', 'zones', 'performance', 'lifecycle'].includes(
        safeTab
      ) && (
        <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#DDE5F0] bg-white p-4 sm:grid-cols-12">
          <div className="sm:col-span-6">
            <InputField
              id="official-module-search"
              name="officialModuleSearch"
              placeholder="Search Employee ID, Name, Email, Badge, or Designation..."
              leftIcon={Search}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="sm:col-span-3">
            <select
              id="official-dept-filter"
              name="officialDeptFilter"
              aria-label="Filter by Department"
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-[#17243A]"
            >
              <option value="all">All Departments</option>
              {departments.map((d) => (
                <option key={d.deptId || d.name} value={d.name}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-3">
            <select
              id="official-zone-filter"
              name="officialZoneFilter"
              aria-label="Filter by Traffic Zone"
              value={zoneFilter}
              onChange={(e) => setZoneFilter(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-[#17243A]"
            >
              <option value="all">All Traffic Zones</option>
              {TRAFFIC_ZONES.map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* 1. All Officials Directory */}
      {safeTab === 'directory' && (
        <DataTable
          loading={loading}
          error={error}
          onRetry={refreshAll}
          rows={filteredStaff}
          rowKey="uid"
          emptyTitle="No Officials match filters"
          columns={[
            {
              key: 'name',
              label: 'Official / Employee',
              render: (o) => (
                <div>
                  <p className="font-semibold text-[#101B32]">{o.fullName}</p>
                  <p className="text-xs text-slate-500">{o.email}</p>
                </div>
              ),
            },
            {
              key: 'employeeId',
              label: 'Employee ID / Badge',
              render: (o) => (
                <div>
                  <p className="font-mono text-xs font-semibold text-[#101B32]">
                    {o.employeeId || 'Unassigned'}
                  </p>
                  <p className="font-mono text-[10px] text-slate-500">{o.badgeNumber}</p>
                </div>
              ),
            },
            {
              key: 'staffRoleLabel',
              label: 'Role & Designation',
              render: (o) => (
                <div>
                  <Badge variant={o.roleKey === 'admin' ? 'navy' : 'neutral'}>
                    {o.staffRoleLabel}
                  </Badge>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {o.designation} • {o.department}
                  </p>
                </div>
              ),
            },
            {
              key: 'assignedZone',
              label: 'Zone & Shift',
              render: (o) => (
                <div className="text-xs">
                  <p className="font-medium text-[#17243A]">{o.assignedZone}</p>
                  <p className="text-[11px] text-slate-500">Shift: {o.shift}</p>
                </div>
              ),
            },
            {
              key: 'status',
              label: 'Account / Attendance',
              render: (o) => (
                <div className="space-y-1">
                  <StatusBadge status={o.status} />
                  <p className="text-[10px] font-mono text-slate-500">{o.attendanceStatus}</p>
                </div>
              ),
            },
            {
              key: 'actions',
              label: 'Actions',
              render: (o) =>
                canManage ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => openEditForOfficial(o)}
                  >
                    Manage
                  </Button>
                ) : (
                  <span className="text-xs text-slate-400">Read Only</span>
                ),
            },
          ]}
        />
      )}

      {/* 2. Add New Employee Onboarding Workflow */}
      {safeTab === 'onboarding' && (
        <div className="rounded-xl border border-[#DDE5F0] bg-white p-6 space-y-5 max-w-4xl">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-lg font-bold text-[#101B32]">Add New Employee</h2>
              <p className="text-xs text-slate-500">
                Generates a unique Employee ID, provisions Firebase Auth securely (without storing plaintext passwords in Firestore), and sets authoritative RBAC role claims.
              </p>
            </div>
            <Badge variant={backendStatus.configured ? 'green' : 'amber'}>
              {backendStatus.configured
                ? 'Admin SDK Backend Connected'
                : 'Admin SDK Unconfigured — Temp Auth Password Required'}
            </Badge>
          </div>

          {createdResult ? (
            <div className="space-y-4">
              <Alert variant="success" title="Employee Account Created Securely">
                Saved in Firebase Auth and Cloud Firestore (no password written to Firestore). Unique Employee ID:{' '}
                <strong className="font-mono">{createdResult.employeeId}</strong>.
              </Alert>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 rounded-xl border border-slate-200 bg-[#F5F7FB] p-4 text-xs">
                <p><strong>Employee ID:</strong> <span className="font-mono">{createdResult.employeeId}</span></p>
                <p><strong>Full Name:</strong> {createdResult.fullName}</p>
                <p><strong>Email Login:</strong> <span className="font-mono">{createdResult.email}</span></p>
                <p><strong>Assigned Role:</strong> {createdResult.staffRoleLabel}</p>
                <p><strong>Department:</strong> {createdResult.department}</p>
                <p><strong>Designation:</strong> {createdResult.designation}</p>
                <p><strong>Traffic Zone:</strong> {createdResult.assignedZone}</p>
                <p><strong>Joining Date:</strong> {createdResult.joiningDate}</p>
              </div>
              {createdResult.passwordSetupLink && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs space-y-2">
                  <p className="font-semibold text-emerald-900 flex items-center gap-1.5">
                    <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Secure Firebase Auth Password Setup Link
                  </p>
                  <p className="font-mono text-[11px] break-all text-emerald-950">
                    {createdResult.passwordSetupLink}
                  </p>
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={async () => {
                    const msg = [
                      `Employee ID: ${createdResult.employeeId}`,
                      `Name: ${createdResult.fullName}`,
                      `Role: ${createdResult.staffRoleLabel}`,
                      `Login Email: ${createdResult.email}`,
                      createdResult.tempPasswordDisplay
                        ? `Initial Password: ${createdResult.tempPasswordDisplay}`
                        : '',
                      createdResult.passwordSetupLink
                        ? `Password Setup Link: ${createdResult.passwordSetupLink}`
                        : '',
                    ]
                      .filter(Boolean)
                      .join('\n')
                    await navigator.clipboard?.writeText(msg).catch(() => {})
                    setCopiedId(true)
                    setTimeout(() => setCopiedId(false), 2000)
                  }}
                >
                  {copiedId ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedId ? 'Copied Onboarding Details' : 'Copy Onboarding Details'}
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    setCreatedResult(null)
                    setEmpForm({ ...EMPTY_EMPLOYEE_FORM, joiningDate: getTodayIsoDate() })
                  }}
                >
                  Onboard Another Employee
                </Button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleCreateEmployee} className="space-y-4">
              {empError && (
                <Alert variant="error" title="Onboarding Error">
                  {empError}
                </Alert>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <InputField
                  id="emp-full-name"
                  name="empFullName"
                  label="Full Name *"
                  placeholder="e.g., Arjun Sen"
                  value={empForm.fullName}
                  onChange={(e) => setEmpForm((p) => ({ ...p, fullName: e.target.value }))}
                  error={empFieldErrors.fullName}
                  required
                />
                <InputField
                  id="emp-email"
                  name="empEmail"
                  type="email"
                  label="Email Address *"
                  placeholder="arjun.sen@stms.demo"
                  value={empForm.email}
                  onChange={(e) => setEmpForm((p) => ({ ...p, email: e.target.value }))}
                  error={empFieldErrors.email}
                  required
                />
                <InputField
                  id="emp-phone"
                  name="empPhone"
                  label="Phone Number *"
                  placeholder="+91 98765 43210"
                  value={empForm.phone}
                  onChange={(e) => setEmpForm((p) => ({ ...p, phone: e.target.value }))}
                  error={empFieldErrors.phone}
                  required
                />
                <InputField
                  id="emp-joining-date"
                  name="empJoiningDate"
                  type="date"
                  label="Employee Joining Date *"
                  value={empForm.joiningDate}
                  onChange={(e) => setEmpForm((p) => ({ ...p, joiningDate: e.target.value }))}
                  error={empFieldErrors.joiningDate}
                  required
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="emp-dept" className="block text-xs font-semibold uppercase tracking-wider text-[#64748B] mb-1.5">
                    Department *
                  </label>
                  <select
                    id="emp-dept"
                    name="empDepartment"
                    value={empForm.department}
                    onChange={(e) => setEmpForm((p) => ({ ...p, department: e.target.value }))}
                    className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm"
                  >
                    {departments.map((d) => (
                      <option key={d.deptId || d.name} value={d.name}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="emp-desig" className="block text-xs font-semibold uppercase tracking-wider text-[#64748B] mb-1.5">
                    Designation *
                  </label>
                  <select
                    id="emp-desig"
                    name="empDesignation"
                    value={empForm.designation}
                    onChange={(e) => {
                      const nextTitle = e.target.value
                      const match = designations.find((d) => d.title === nextTitle)
                      setEmpForm((p) => ({
                        ...p,
                        designation: nextTitle,
                        staffRole:
                          match?.defaultStaffRole &&
                          (canAssignAdmins ||
                            ![STAFF_ROLES.ADMIN, STAFF_ROLES.SUPER_ADMIN].includes(match.defaultStaffRole))
                            ? match.defaultStaffRole
                            : p.staffRole,
                      }))
                    }}
                    className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm"
                  >
                    {designations.map((d) => (
                      <option key={d.designationId || d.title} value={d.title}>
                        {d.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="emp-role" className="block text-xs font-semibold uppercase tracking-wider text-[#64748B] mb-1.5">
                    RBAC Role *
                  </label>
                  <select
                    id="emp-role"
                    name="empStaffRole"
                    value={empForm.staffRole}
                    onChange={(e) => setEmpForm((p) => ({ ...p, staffRole: e.target.value }))}
                    className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm"
                  >
                    <option value={STAFF_ROLES.TRAFFIC_POLICE_OFFICER}>Traffic Police Officer</option>
                    <option value={STAFF_ROLES.SENIOR_OFFICER}>Senior Officer</option>
                    <option value={STAFF_ROLES.DEPARTMENT_MANAGER}>Department Manager</option>
                    {canAssignAdmins && <option value={STAFF_ROLES.ADMIN}>Admin</option>}
                    {canAssignAdmins && <option value={STAFF_ROLES.SUPER_ADMIN}>Super Admin</option>}
                  </select>
                  {empFieldErrors.staffRole && (
                    <p className="text-xs text-red-600 mt-1">{empFieldErrors.staffRole}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="emp-zone" className="block text-xs font-semibold uppercase tracking-wider text-[#64748B] mb-1.5">
                    Traffic Zone *
                  </label>
                  <select
                    id="emp-zone"
                    name="empZone"
                    value={empForm.assignedZone}
                    onChange={(e) => setEmpForm((p) => ({ ...p, assignedZone: e.target.value }))}
                    className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm"
                  >
                    {TRAFFIC_ZONES.map((z) => (
                      <option key={z} value={z}>
                        {z}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="emp-shift" className="block text-xs font-semibold uppercase tracking-wider text-[#64748B] mb-1.5">
                    Shift
                  </label>
                  <select
                    id="emp-shift"
                    name="empShift"
                    value={empForm.shift}
                    onChange={(e) => setEmpForm((p) => ({ ...p, shift: e.target.value }))}
                    className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm"
                  >
                    <option value="Morning">Morning</option>
                    <option value="Evening">Evening</option>
                    <option value="Night">Night</option>
                  </select>
                </div>

                <InputField
                  id="emp-badge"
                  name="empBadge"
                  label="Badge Number (Optional)"
                  placeholder="Auto-generated if blank"
                  value={empForm.badgeNumber}
                  onChange={(e) => setEmpForm((p) => ({ ...p, badgeNumber: e.target.value }))}
                />
              </div>

              <InputField
                id="emp-password"
                name="empPassword"
                type="password"
                label={
                  backendStatus.configured
                    ? 'Initial Auth Password (Optional — Reset Link Always Generated)'
                    : 'Initial Auth Password * (Stored in Firebase Auth Only)'
                }
                placeholder="Min 6 characters (never written to Firestore)"
                value={empForm.password}
                onChange={(e) => setEmpForm((p) => ({ ...p, password: e.target.value }))}
                error={empFieldErrors.password}
                required={!backendStatus.configured}
              />

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <Button variant="primary" size="md" type="submit" disabled={empSaving}>
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  {empSaving ? 'Provisioning Employee...' : 'Create Employee & Assign Employee ID'}
                </Button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* 3. Employee ID Management */}
      {safeTab === 'employee-ids' && (
        <DataTable
          loading={loading}
          rows={filteredStaff}
          rowKey="uid"
          columns={[
            {
              key: 'employeeId',
              label: 'Employee ID',
              render: (o) => (
                <span className="font-mono text-xs font-bold text-[#101B32]">
                  {o.employeeId || 'NOT ASSIGNED'}
                </span>
              ),
            },
            {
              key: 'badgeNumber',
              label: 'Badge ID',
              render: (o) => <span className="font-mono text-xs">{o.badgeNumber}</span>,
            },
            { key: 'fullName', label: 'Employee Name' },
            { key: 'department', label: 'Department' },
            { key: 'joiningDate', label: 'Joining Date', render: (o) => o.joiningDate || '—' },
            {
              key: 'actions',
              label: 'Manage ID',
              render: (o) =>
                canManage && o.roleKey === 'office' ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => openEditForOfficial(o, 'id')}
                  >
                    {o.employeeId ? 'Edit ID' : 'Assign Unique ID'}
                  </Button>
                ) : (
                  <span className="text-xs text-slate-400">Protected</span>
                ),
            },
          ]}
        />
      )}

      {/* 4. Official Account Management & Role Hierarchy */}
      {safeTab === 'accounts' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-[#DDE5F0] bg-white p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#101B32]">
              Authoritative 5-Role Permission Matrix (Enforced by Backend + Firestore Rules)
            </h3>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3 lg:grid-cols-5">
              {Object.entries(STAFF_ROLE_LABELS)
                .filter(([k]) => k !== STAFF_ROLES.CITIZEN)
                .map(([roleKey, label]) => (
                  <div
                    key={roleKey}
                    className="rounded-lg border border-slate-200 bg-[#F5F7FB] p-3 space-y-1.5"
                  >
                    <p className="text-xs font-bold text-[#101B32]">{label}</p>
                    <p className="text-[11px] font-mono text-slate-500">
                      {(ROLE_PERMISSIONS[roleKey] || []).length} permissions
                    </p>
                    <p className="text-[11px] text-slate-600 leading-snug">
                      {(ROLE_PERMISSIONS[roleKey] || []).slice(0, 4).join(', ')}
                    </p>
                  </div>
                ))}
            </div>
          </div>

          <DataTable
            loading={loading}
            rows={filteredStaff}
            rowKey="uid"
            columns={[
              { key: 'fullName', label: 'Official', render: (o) => `${o.fullName} (${o.email})` },
              { key: 'staffRoleLabel', label: 'RBAC Role', render: (o) => <Badge variant="navy">{o.staffRoleLabel}</Badge> },
              { key: 'status', label: 'Status', render: (o) => <StatusBadge status={o.status} /> },
              {
                key: 'actions',
                label: 'Account & Credentials',
                render: (o) => (
                  <div className="flex flex-wrap gap-1.5">
                    {canManage && o.roleKey === 'office' && (
                      <Button variant="secondary" size="sm" onClick={() => openEditForOfficial(o, 'role')}>
                        Change Role / Dept
                      </Button>
                    )}
                    {canManage && (
                      <Button variant="ghost" size="sm" onClick={() => handleGenerateResetLink(o)}>
                        <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                        Password Link
                      </Button>
                    )}
                  </div>
                ),
              },
            ]}
          />
        </div>
      )}

      {/* 5. Department Management */}
      {safeTab === 'departments' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form onSubmit={handleSaveDepartment} className="lg:col-span-4 rounded-xl border border-[#DDE5F0] bg-white p-5 space-y-3 self-start">
            <h3 className="text-sm font-bold text-[#101B32]">Add / Update Department</h3>
            <InputField
              id="dept-name"
              label="Department Name *"
              placeholder="e.g., Highway Interceptor Unit"
              value={deptForm.name}
              onChange={(e) => setDeptForm((p) => ({ ...p, name: e.target.value }))}
              required
            />
            <InputField
              id="dept-code"
              label="Department Code *"
              placeholder="e.g., HWY-INT"
              value={deptForm.code}
              onChange={(e) => setDeptForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
            />
            <InputField
              id="dept-head"
              label="Department Head"
              placeholder="e.g., Department Manager"
              value={deptForm.headName}
              onChange={(e) => setDeptForm((p) => ({ ...p, headName: e.target.value }))}
            />
            <Button variant="primary" size="sm" type="submit" className="w-full">
              Save Department to Firestore
            </Button>
          </form>
          <div className="lg:col-span-8">
            <DataTable
              rows={departments}
              rowKey="name"
              columns={[
                { key: 'code', label: 'Code', render: (d) => <span className="font-mono text-xs font-bold">{d.code}</span> },
                { key: 'name', label: 'Department Name' },
                { key: 'headName', label: 'Head' },
                { key: 'status', label: 'Status', render: (d) => <StatusBadge status={d.status || 'Active'} /> },
              ]}
            />
          </div>
        </div>
      )}

      {/* 6. Designation Management */}
      {safeTab === 'designations' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form onSubmit={handleSaveDesignation} className="lg:col-span-4 rounded-xl border border-[#DDE5F0] bg-white p-5 space-y-3 self-start">
            <h3 className="text-sm font-bold text-[#101B32]">Add / Update Designation</h3>
            <InputField
              id="desig-title"
              label="Designation Title *"
              placeholder="e.g., Traffic Sub-Inspector"
              value={desigForm.title}
              onChange={(e) => setDesigForm((p) => ({ ...p, title: e.target.value }))}
              required
            />
            <div>
              <label htmlFor="desig-role" className="block text-xs font-semibold text-[#64748B] mb-1">
                Mapped RBAC Role
              </label>
              <select
                id="desig-role"
                value={desigForm.defaultStaffRole}
                onChange={(e) => setDesigForm((p) => ({ ...p, defaultStaffRole: e.target.value }))}
                className="h-10 w-full rounded-lg border border-slate-200 px-3 text-xs"
              >
                <option value={STAFF_ROLES.TRAFFIC_POLICE_OFFICER}>Traffic Police Officer</option>
                <option value={STAFF_ROLES.SENIOR_OFFICER}>Senior Officer</option>
                <option value={STAFF_ROLES.DEPARTMENT_MANAGER}>Department Manager</option>
                {canAssignAdmins && <option value={STAFF_ROLES.ADMIN}>Admin</option>}
              </select>
            </div>
            <InputField
              id="desig-grade"
              label="Grade Level"
              placeholder="L1 / L2 / L3"
              value={desigForm.gradeLevel}
              onChange={(e) => setDesigForm((p) => ({ ...p, gradeLevel: e.target.value }))}
            />
            <Button variant="primary" size="sm" type="submit" className="w-full">
              Save Designation
            </Button>
          </form>
          <div className="lg:col-span-8">
            <DataTable
              rows={designations}
              rowKey="title"
              columns={[
                { key: 'title', label: 'Designation' },
                { key: 'gradeLevel', label: 'Grade', render: (d) => <span className="font-mono text-xs">{d.gradeLevel}</span> },
                { key: 'defaultStaffRole', label: 'Default Role', render: (d) => STAFF_ROLE_LABELS[d.defaultStaffRole] || d.defaultStaffRole },
                { key: 'status', label: 'Status', render: (d) => <StatusBadge status={d.status || 'Active'} /> },
              ]}
            />
          </div>
        </div>
      )}

      {/* 7. Traffic Zone Assignment */}
      {safeTab === 'zones' && (
        <DataTable
          loading={loading}
          rows={filteredStaff}
          rowKey="uid"
          columns={[
            { key: 'fullName', label: 'Official' },
            { key: 'department', label: 'Department' },
            { key: 'assignedZone', label: 'Current Traffic Zone' },
            { key: 'shift', label: 'Shift' },
            {
              key: 'actions',
              label: 'Reassign Zone',
              render: (o) =>
                o.roleKey === 'office' ? (
                  <Button variant="secondary" size="sm" onClick={() => openEditForOfficial(o, 'zone')}>
                    Assign Zone
                  </Button>
                ) : (
                  <span className="text-xs text-slate-400">Command-Wide</span>
                ),
            },
          ]}
        />
      )}

      {/* 8. Duty Assignment */}
      {safeTab === 'duties' && (
        <div className="space-y-5">
          <form onSubmit={handleCreateDuty} className="rounded-xl border border-[#DDE5F0] bg-white p-5 space-y-4">
            <h3 className="text-sm font-bold text-[#101B32]">Assign Field Duty</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <select
                aria-label="Select Official"
                value={dutyForm.officerUid}
                onChange={(e) => setDutyForm((p) => ({ ...p, officerUid: e.target.value }))}
                className="h-10 rounded-lg border border-slate-200 px-3 text-xs"
                required
              >
                <option value="">Select Official...</option>
                {officeOfficials.map((o) => (
                  <option key={o.uid} value={o.uid}>
                    {o.fullName} ({o.employeeId || o.badgeNumber})
                  </option>
                ))}
              </select>
              <select
                aria-label="Duty Type"
                value={dutyForm.dutyType}
                onChange={(e) => setDutyForm((p) => ({ ...p, dutyType: e.target.value }))}
                className="h-10 rounded-lg border border-slate-200 px-3 text-xs"
              >
                {DUTY_TYPES.map((dt) => (
                  <option key={dt} value={dt}>
                    {dt}
                  </option>
                ))}
              </select>
              <select
                aria-label="Traffic Zone"
                value={dutyForm.assignedZone}
                onChange={(e) => setDutyForm((p) => ({ ...p, assignedZone: e.target.value }))}
                className="h-10 rounded-lg border border-slate-200 px-3 text-xs"
              >
                {TRAFFIC_ZONES.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
              <input
                type="date"
                aria-label="Duty Date"
                value={dutyForm.dutyDate}
                onChange={(e) => setDutyForm((p) => ({ ...p, dutyDate: e.target.value }))}
                className="h-10 rounded-lg border border-slate-200 px-3 text-xs"
                required
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <select
                aria-label="Junction"
                value={dutyForm.junctionId}
                onChange={(e) => setDutyForm((p) => ({ ...p, junctionId: e.target.value }))}
                className="h-9 rounded-lg border border-slate-200 px-3 text-xs"
              >
                <option value="">All Corridor Junctions</option>
                {junctions.map((j) => (
                  <option key={j.junctionId || j.id} value={j.junctionId || j.id}>
                    {j.name}
                  </option>
                ))}
              </select>
              <Button variant="primary" size="sm" type="submit">
                Assign Duty
              </Button>
            </div>
          </form>

          <DataTable
            loading={loading}
            rows={duties}
            rowKey="dutyId"
            emptyTitle="No active duty rosters scheduled"
            columns={[
              { key: 'dutyId', label: 'Duty ID', render: (d) => <span className="font-mono text-xs">{d.dutyId}</span> },
              { key: 'officerName', label: 'Official' },
              { key: 'dutyType', label: 'Duty Type' },
              { key: 'junctionName', label: 'Junction / Zone' },
              { key: 'dutyDate', label: 'Date / Shift', render: (d) => `${d.dutyDate} (${d.shift})` },
              { key: 'status', label: 'Status', render: (d) => <StatusBadge status={d.status} /> },
              {
                key: 'actions',
                label: 'Update',
                render: (d) => (
                  <select
                    aria-label={`Duty status ${d.dutyId}`}
                    value={d.status}
                    onChange={async (e) => {
                      const next = e.target.value
                      const res = await adminGovernanceService.updateStaffDutyStatus(
                        d.dutyId,
                        { status: next },
                        currentUser
                      )
                      if (res.success) refreshAll()
                    }}
                    className="h-8 rounded border border-slate-200 px-2 text-xs"
                  >
                    {DUTY_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                ),
              },
            ]}
          />
        </div>
      )}

      {/* 9. Attendance Management */}
      {safeTab === 'attendance' && (
        <div className="space-y-5">
          <form onSubmit={handleRecordAttendance} className="rounded-xl border border-[#DDE5F0] bg-white p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#101B32]">Record Official Attendance</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
              <select
                aria-label="Official"
                value={attForm.officerUid}
                onChange={(e) => setAttForm((p) => ({ ...p, officerUid: e.target.value }))}
                className="h-10 rounded-lg border border-slate-200 px-3 text-xs"
                required
              >
                <option value="">Select Official...</option>
                {officeOfficials.map((o) => (
                  <option key={o.uid} value={o.uid}>
                    {o.fullName}
                  </option>
                ))}
              </select>
              <input
                type="date"
                aria-label="Attendance Date"
                value={attForm.date}
                onChange={(e) => setAttForm((p) => ({ ...p, date: e.target.value }))}
                className="h-10 rounded-lg border border-slate-200 px-3 text-xs"
                required
              />
              <select
                aria-label="Attendance Status"
                value={attForm.status}
                onChange={(e) => setAttForm((p) => ({ ...p, status: e.target.value }))}
                className="h-10 rounded-lg border border-slate-200 px-3 text-xs"
              >
                {ATTENDANCE_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
              <input
                type="time"
                aria-label="Check-in Time"
                value={attForm.checkInTime}
                onChange={(e) => setAttForm((p) => ({ ...p, checkInTime: e.target.value }))}
                className="h-10 rounded-lg border border-slate-200 px-3 text-xs"
              />
              <Button variant="primary" size="sm" type="submit">
                Save Attendance
              </Button>
            </div>
          </form>

          <DataTable
            loading={loading}
            rows={attendanceRows}
            rowKey="attendanceId"
            emptyTitle="No attendance entries logged yet"
            columns={[
              { key: 'date', label: 'Date', render: (a) => <span className="font-mono text-xs">{a.date}</span> },
              { key: 'officerName', label: 'Official' },
              { key: 'department', label: 'Department' },
              { key: 'shift', label: 'Shift' },
              { key: 'checkInTime', label: 'Check-In', render: (a) => a.checkInTime || '—' },
              { key: 'status', label: 'Status', render: (a) => <StatusBadge status={a.status} /> },
            ]}
          />
        </div>
      )}

      {/* 10. Performance Monitoring (Derived strictly from Firestore records) */}
      {safeTab === 'performance' && (
        <DataTable
          loading={loading}
          rows={filteredStaff.filter((s) => s.roleKey === 'office')}
          rowKey="uid"
          emptyTitle="No Officials available for performance monitoring"
          columns={[
            { key: 'fullName', label: 'Official', render: (o) => `${o.fullName} (${o.designation})` },
            { key: 'assignedCases', label: 'Assigned Violations' },
            { key: 'reviewedCases', label: 'Reviewed Cases' },
            { key: 'approvalRate', label: 'Approval Rate', render: (o) => `${o.approvalRate}%` },
            { key: 'completedDuties', label: 'Completed Duties', render: (o) => `${o.completedDuties}/${o.totalDuties}` },
            { key: 'attendanceLogsCount', label: 'Attendance Logs' },
          ]}
        />
      )}

      {/* 11. Suspend / Remove Official Accounts */}
      {safeTab === 'lifecycle' && (
        <div className="space-y-4">
          <Alert variant="warning" title="Audited Account Control">
            Suspending or removing an Official revokes active tokens and disables Firebase Auth sign-in (when Firebase Admin SDK is configured) while preserving violation and E-Challan audit history.
          </Alert>
          <DataTable
            loading={loading}
            rows={filteredStaff}
            rowKey="uid"
            columns={[
              { key: 'fullName', label: 'Staff Member', render: (o) => `${o.fullName} (${o.employeeId || o.email})` },
              { key: 'staffRoleLabel', label: 'Role', render: (o) => <Badge variant="navy">{o.staffRoleLabel}</Badge> },
              { key: 'status', label: 'Status', render: (o) => <StatusBadge status={o.status} /> },
              { key: 'statusReason', label: 'Status Rationale', render: (o) => o.statusReason || 'Active' },
              {
                key: 'actions',
                label: 'Suspend / Remove',
                render: (o) => {
                  const isSelf = o.uid === (currentUser?.uid || currentUser?.id)
                  const blockedByAdminLevel =
                    (o.roleKey === 'admin' || o.staffRole === STAFF_ROLES.SUPER_ADMIN) &&
                    !canAssignAdmins
                  if (isSelf || blockedByAdminLevel) {
                    return <span className="text-xs text-slate-400">Protected</span>
                  }
                  return (
                    <div className="flex flex-wrap gap-1.5">
                      <Button
                        variant={o.accountStatus === 'active' ? 'secondary' : 'primary'}
                        size="sm"
                        onClick={() => {
                          setStatusReason('')
                          setStatusConfirm({
                            emp: o,
                            nextStatus: o.accountStatus === 'active' ? 'suspended' : 'active',
                            removeAccount: false,
                          })
                        }}
                      >
                        {o.accountStatus === 'active' ? (
                          <>
                            <PauseCircle className="h-3.5 w-3.5 text-amber-700" />
                            Suspend
                          </>
                        ) : (
                          <>
                            <PlayCircle className="h-3.5 w-3.5" />
                            Activate
                          </>
                        )}
                      </Button>
                      {canRemove && o.accountStatus !== 'inactive' && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setStatusReason('')
                            setStatusConfirm({
                              emp: o,
                              nextStatus: 'inactive',
                              removeAccount: true,
                            })
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-red-700" />
                          Remove
                        </Button>
                      )}
                    </div>
                  )
                },
              },
            ]}
          />
        </div>
      )}

      {/* Edit Official Metadata / Role / ID Modal */}
      <Modal
        open={Boolean(editTarget)}
        onClose={() => !editSaving && setEditTarget(null)}
        title={`Manage ${editTarget?.fullName || 'Official'}`}
        subtitle={editTarget?.email}
        icon={Briefcase}
        maxWidthClass="max-w-lg"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setEditTarget(null)} disabled={editSaving}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" type="submit" form="edit-official-modal-form" disabled={editSaving}>
              {editSaving ? 'Saving...' : 'Save Changes'}
            </Button>
          </>
        }
      >
        <form id="edit-official-modal-form" onSubmit={handleSaveEditModal} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <InputField
              id="edit-emp-id"
              label="Employee ID"
              value={editValues.employeeId || ''}
              onChange={(e) => setEditValues((p) => ({ ...p, employeeId: e.target.value.toUpperCase() }))}
            />
            <InputField
              id="edit-badge-no"
              label="Badge Number"
              value={editValues.badgeNumber || ''}
              onChange={(e) => setEditValues((p) => ({ ...p, badgeNumber: e.target.value }))}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="edit-staff-role" className="block text-xs font-semibold text-[#64748B] mb-1">
                Staff Role
              </label>
              <select
                id="edit-staff-role"
                value={editValues.staffRole || STAFF_ROLES.TRAFFIC_POLICE_OFFICER}
                onChange={(e) => setEditValues((p) => ({ ...p, staffRole: e.target.value }))}
                className="h-10 w-full rounded-lg border border-slate-200 px-3 text-xs"
              >
                <option value={STAFF_ROLES.TRAFFIC_POLICE_OFFICER}>Traffic Police Officer</option>
                <option value={STAFF_ROLES.SENIOR_OFFICER}>Senior Officer</option>
                <option value={STAFF_ROLES.DEPARTMENT_MANAGER}>Department Manager</option>
              </select>
            </div>
            <div>
              <label htmlFor="edit-emp-dept" className="block text-xs font-semibold text-[#64748B] mb-1">
                Department
              </label>
              <select
                id="edit-emp-dept"
                value={editValues.department || 'Traffic Enforcement'}
                onChange={(e) => setEditValues((p) => ({ ...p, department: e.target.value }))}
                className="h-10 w-full rounded-lg border border-slate-200 px-3 text-xs"
              >
                {departments.map((d) => (
                  <option key={d.deptId || d.name} value={d.name}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="edit-emp-zone" className="block text-xs font-semibold text-[#64748B] mb-1">
                Traffic Zone
              </label>
              <select
                id="edit-emp-zone"
                value={editValues.assignedZone || TRAFFIC_ZONES[0]}
                onChange={(e) => setEditValues((p) => ({ ...p, assignedZone: e.target.value }))}
                className="h-10 w-full rounded-lg border border-slate-200 px-3 text-xs"
              >
                {TRAFFIC_ZONES.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="edit-emp-shift" className="block text-xs font-semibold text-[#64748B] mb-1">
                Shift
              </label>
              <select
                id="edit-emp-shift"
                value={editValues.shift || 'Morning'}
                onChange={(e) => setEditValues((p) => ({ ...p, shift: e.target.value }))}
                className="h-10 w-full rounded-lg border border-slate-200 px-3 text-xs"
              >
                <option value="Morning">Morning</option>
                <option value="Evening">Evening</option>
                <option value="Night">Night</option>
              </select>
            </div>
          </div>
          <InputField
            id="edit-emp-desig"
            label="Designation"
            value={editValues.designation || ''}
            onChange={(e) => setEditValues((p) => ({ ...p, designation: e.target.value }))}
          />
        </form>
      </Modal>

      {/* Confirmation Modal: Suspend / Activate / Remove Official */}
      <Modal
        open={Boolean(statusConfirm)}
        onClose={() => !statusSaving && setStatusConfirm(null)}
        title={
          statusConfirm?.removeAccount
            ? 'Confirm Official Account Removal'
            : statusConfirm?.nextStatus === 'active'
              ? 'Confirm Official Activation'
              : 'Confirm Official Suspension'
        }
        subtitle={statusConfirm?.emp?.email}
        icon={ShieldAlert}
        maxWidthClass="max-w-md"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setStatusConfirm(null)} disabled={statusSaving}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" type="submit" form="official-status-confirm-form" disabled={statusSaving}>
              {statusSaving ? 'Applying...' : 'Confirm'}
            </Button>
          </>
        }
      >
        <form id="official-status-confirm-form" onSubmit={handleConfirmLifecycleStatus} className="space-y-4">
          <Alert variant={statusConfirm?.nextStatus === 'active' ? 'info' : 'warning'} title="RBAC Enforcement Notice">
            {statusConfirm?.removeAccount
              ? `Marks ${statusConfirm?.emp?.fullName} as Inactive/Removed and disables Firebase Auth login while preserving historical audit trails.`
              : `Updates ${statusConfirm?.emp?.fullName} accountStatus to ${statusConfirm?.nextStatus}.`}
          </Alert>
          {statusConfirm?.nextStatus !== 'active' && (
            <div>
              <label htmlFor="official-status-reason" className="block text-xs font-semibold text-[#17243A] mb-1">
                Mandatory Rationale *
              </label>
              <textarea
                id="official-status-reason"
                rows={3}
                required
                minLength={5}
                value={statusReason}
                onChange={(e) => setStatusReason(e.target.value)}
                placeholder="Reason for suspension or offboarding..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
          )}
        </form>
      </Modal>
    </div>
  )
}
