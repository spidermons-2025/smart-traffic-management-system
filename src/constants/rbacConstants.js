/**
 * Enterprise 5-Role RBAC Matrix, Department/Designation catalogs, Attendance/Duty
 * states, and Grievance/Complaint constants for SmartTraffic Admin Restructuring.
 */

export const STAFF_ROLES = {
  SUPER_ADMIN: 'super_admin',
  ADMIN: 'admin',
  DEPARTMENT_MANAGER: 'department_manager',
  SENIOR_OFFICER: 'senior_officer',
  TRAFFIC_POLICE_OFFICER: 'traffic_police_officer',
  CITIZEN: 'citizen',
}

export const STAFF_ROLE_LABELS = {
  [STAFF_ROLES.SUPER_ADMIN]: 'Super Admin',
  [STAFF_ROLES.ADMIN]: 'Admin',
  [STAFF_ROLES.DEPARTMENT_MANAGER]: 'Department Manager',
  [STAFF_ROLES.SENIOR_OFFICER]: 'Senior Officer',
  [STAFF_ROLES.TRAFFIC_POLICE_OFFICER]: 'Traffic Police Officer',
  [STAFF_ROLES.CITIZEN]: 'Citizen',
}

export const STAFF_ROLE_PORTAL_MAP = {
  [STAFF_ROLES.SUPER_ADMIN]: 'admin',
  [STAFF_ROLES.ADMIN]: 'admin',
  [STAFF_ROLES.DEPARTMENT_MANAGER]: 'office',
  [STAFF_ROLES.SENIOR_OFFICER]: 'office',
  [STAFF_ROLES.TRAFFIC_POLICE_OFFICER]: 'office',
  [STAFF_ROLES.CITIZEN]: 'citizen',
}

export const ROLE_PERMISSIONS = {
  [STAFF_ROLES.SUPER_ADMIN]: [
    'admin.portal',
    'roles.assignAdmin',
    'citizens.view',
    'citizens.manage',
    'citizens.suspend',
    'officials.view',
    'officials.create',
    'officials.manage',
    'officials.remove',
    'departments.manage',
    'designations.manage',
    'duty.assign',
    'attendance.manage',
    'performance.view',
    'grievances.resolve',
    'violations.review',
    'challans.cancel',
    'audit.view',
  ],
  [STAFF_ROLES.ADMIN]: [
    'admin.portal',
    'citizens.view',
    'citizens.manage',
    'citizens.suspend',
    'officials.view',
    'officials.create',
    'officials.manage',
    'officials.suspend',
    'departments.manage',
    'designations.manage',
    'duty.assign',
    'attendance.manage',
    'performance.view',
    'grievances.resolve',
    'violations.review',
    'challans.cancel',
    'audit.view',
  ],
  [STAFF_ROLES.DEPARTMENT_MANAGER]: [
    'office.portal',
    'department.ops',
    'officials.view',
    'duty.assign',
    'attendance.manage',
    'performance.view',
    'grievances.viewAssigned',
    'violations.report',
    'violations.review',
    'incidents.dispatch',
    'evidence.register',
    'anpr.scan',
  ],
  [STAFF_ROLES.SENIOR_OFFICER]: [
    'office.portal',
    'officials.view',
    'attendance.markSelf',
    'duty.viewOwn',
    'violations.report',
    'violations.review',
    'incidents.dispatch',
    'evidence.register',
    'anpr.scan',
  ],
  [STAFF_ROLES.TRAFFIC_POLICE_OFFICER]: [
    'office.portal',
    'attendance.markSelf',
    'duty.viewOwn',
    'violations.report',
    'violations.reviewAssigned',
    'incidents.report',
    'evidence.register',
    'anpr.scan',
  ],
  [STAFF_ROLES.CITIZEN]: [
    'citizen.portal',
    'vehicles.own',
    'challans.payOwn',
    'grievances.createOwn',
    'appeals.createOwn',
  ],
}

export function resolveStaffRole(userOrRole) {
  if (!userOrRole) return STAFF_ROLES.CITIZEN
  if (typeof userOrRole === 'string') {
    const raw = userOrRole.trim().toLowerCase().replace(/[\s-]+/g, '_')
    if (STAFF_ROLE_PORTAL_MAP[raw]) return raw
    if (raw === 'office' || raw === 'official' || raw === 'officer' || raw === 'traffic_officer') {
      return STAFF_ROLES.TRAFFIC_POLICE_OFFICER
    }
    if (raw === 'administrator') return STAFF_ROLES.SUPER_ADMIN
    return STAFF_ROLES.CITIZEN
  }
  if (userOrRole.staffRole && STAFF_ROLE_PORTAL_MAP[userOrRole.staffRole]) {
    return userOrRole.staffRole
  }
  const roleKey = String(userOrRole.roleKey || userOrRole.role || '').trim().toLowerCase()
  if (roleKey === 'admin' || roleKey === 'administrator') return STAFF_ROLES.SUPER_ADMIN
  if (roleKey === 'office' || roleKey === 'official' || roleKey === 'traffic official') {
    return STAFF_ROLES.TRAFFIC_POLICE_OFFICER
  }
  return STAFF_ROLES.CITIZEN
}

export function getPermissionsForStaffRole(staffRole) {
  const resolved = resolveStaffRole(staffRole)
  return ROLE_PERMISSIONS[resolved] || ROLE_PERMISSIONS[STAFF_ROLES.CITIZEN]
}

export function hasPermission(userOrRole, permission) {
  if (!userOrRole || !permission) return false
  if (typeof userOrRole === 'object' && Array.isArray(userOrRole.permissions)) {
    return userOrRole.permissions.includes(permission)
  }
  const perms = getPermissionsForStaffRole(userOrRole)
  return perms.includes(permission)
}

export const TRAFFIC_ZONES = [
  'Zone A — MG Road & Central Corridor',
  'Zone B — East Ring & Sector 14',
  'Zone C — Airport Expressway',
  'Zone D — North Bypass & Highway',
]

export const DEFAULT_DEPARTMENTS = [
  {
    deptId: 'DEPT-ENF',
    name: 'Traffic Enforcement',
    code: 'TRF-ENF',
    headName: 'Central Command',
    description: 'Patrol enforcement, automated violation review, and corridor discipline.',
    status: 'Active',
  },
  {
    deptId: 'DEPT-SIG',
    name: 'Road Safety & Signals',
    code: 'RDS-SIG',
    headName: 'Junction Engineering Lead',
    description: 'Adaptive signal timing, junction health, and urban safety audits.',
    status: 'Active',
  },
  {
    deptId: 'DEPT-EMG',
    name: 'Emergency & Incident Response',
    code: 'EMG-RSP',
    headName: 'Rapid Response Coordinator',
    description: 'Green corridor priority, hazard clearance, and collision incident response.',
    status: 'Active',
  },
  {
    deptId: 'DEPT-CMP',
    name: 'Compliance & Public Grievances',
    code: 'CMP-GRV',
    headName: 'Adjudication Desk',
    description: 'Citizen complaints, E-Challan appeals, grievance resolution, and audits.',
    status: 'Active',
  },
  {
    deptId: 'DEPT-CMD',
    name: 'Command Administration',
    code: 'CMD-ADM',
    headName: 'Super Admin Office',
    description: 'Executive governance, RBAC authorization, and cross-zone administration.',
    status: 'Active',
  },
]

export const DEFAULT_DESIGNATIONS = [
  {
    designationId: 'DES-CTPO',
    title: 'Traffic Police Officer',
    defaultStaffRole: STAFF_ROLES.TRAFFIC_POLICE_OFFICER,
    gradeLevel: 'L1',
    description: 'Field patrol, manual violation capture, ANPR verification, and junction duty.',
    status: 'Active',
  },
  {
    designationId: 'DES-SRIN',
    title: 'Senior Traffic Inspector',
    defaultStaffRole: STAFF_ROLES.SENIOR_OFFICER,
    gradeLevel: 'L2',
    description: 'Senior enforcement review, escalation handling, and field evidence verification.',
    status: 'Active',
  },
  {
    designationId: 'DES-MGR',
    title: 'Department Manager',
    defaultStaffRole: STAFF_ROLES.DEPARTMENT_MANAGER,
    gradeLevel: 'L3',
    description: 'Zonal duty scheduling, shift attendance oversight, and officer performance supervision.',
    status: 'Active',
  },
  {
    designationId: 'DES-ADM',
    title: 'System Administrator',
    defaultStaffRole: STAFF_ROLES.ADMIN,
    gradeLevel: 'L4',
    description: 'Citizen/official lifecycle operations, vehicle registry, and compliance administration.',
    status: 'Active',
  },
  {
    designationId: 'DES-SADM',
    title: 'Super Admin Commissioner',
    defaultStaffRole: STAFF_ROLES.SUPER_ADMIN,
    gradeLevel: 'L5',
    description: 'Highest authority including privileged Admin role provisioning and platform governance.',
    status: 'Active',
  },
]

export const ATTENDANCE_STATUSES = [
  'On Duty',
  'Present',
  'Late',
  'On Leave',
  'Off Duty',
  'Absent',
]

export const DUTY_TYPES = [
  'Patrol',
  'Signal Control',
  'Violation Audit',
  'Emergency Stand-by',
  'Desk Supervision',
]

export const DUTY_STATUSES = [
  'Scheduled',
  'Active',
  'Completed',
  'Reassigned',
  'Cancelled',
]

export const GRIEVANCE_TYPES = ['Complaint', 'Grievance']

export const GRIEVANCE_CATEGORIES = [
  'Road Safety Complaint',
  'Signal Malfunction',
  'Payment Dispute',
  'Officer Conduct',
  'Account Inquiry',
  'Other',
]

export const GRIEVANCE_STATUSES = [
  'Submitted',
  'Under Review',
  'Assigned',
  'Resolved',
  'Closed',
  'Rejected',
]

export function generateUniqueEmployeeId(existingIds = [], year = new Date().getFullYear()) {
  const used = new Set(existingIds.map((id) => String(id || '').trim().toUpperCase()))
  for (let i = 1; i <= 9999; i += 1) {
    const candidate = `STMS-EMP-${year}-${String(i).padStart(4, '0')}`
    if (!used.has(candidate)) {
      return candidate
    }
  }
  const randomTag = Math.random().toString(36).slice(2, 6).toUpperCase()
  return `STMS-EMP-${year}-${randomTag}`
}
