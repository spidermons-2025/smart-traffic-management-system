import {
  getPermissionsForStaffRole,
  resolveStaffRole,
  STAFF_ROLE_LABELS,
  STAFF_ROLE_PORTAL_MAP,
  STAFF_ROLES,
} from '../constants/rbacConstants.js'

const ROLE_TO_DASHBOARD = {
  admin: '/dashboard/admin',
  office: '/dashboard/office',
  citizen: '/dashboard/citizen',
}

export function normalizeRoleKey(roleOrKey) {
  const value = String(roleOrKey || '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
  if (
    value === 'admin' ||
    value === 'administrator' ||
    value === 'super_admin'
  ) {
    return 'admin'
  }
  if (
    value === 'office' ||
    value === 'official' ||
    value === 'traffic_official' ||
    value === 'officer' ||
    value === 'traffic_officer' ||
    value === 'traffic_police_officer' ||
    value === 'senior_officer' ||
    value === 'department_manager'
  ) {
    return 'office'
  }
  if (value === 'citizen') return 'citizen'
  return ''
}

export function formatRoleLabel(roleKey) {
  if (roleKey === 'admin') return 'Administrator'
  if (roleKey === 'office') return 'Official'
  if (roleKey === 'citizen') return 'Citizen'
  return 'Unprovisioned'
}

export function normalizeStaffRole(staffRoleOrRole, fallbackRoleKey = '') {
  if (staffRoleOrRole && STAFF_ROLE_PORTAL_MAP[staffRoleOrRole]) {
    return staffRoleOrRole
  }
  if (staffRoleOrRole) {
    const resolved = resolveStaffRole(String(staffRoleOrRole))
    if (resolved) return resolved
  }
  const dirKey = normalizeRoleKey(fallbackRoleKey)
  if (dirKey === 'admin') return STAFF_ROLES.SUPER_ADMIN
  if (dirKey === 'office') return STAFF_ROLES.TRAFFIC_POLICE_OFFICER
  return STAFF_ROLES.CITIZEN
}

export function formatStaffRoleLabel(staffRole) {
  const normalized = normalizeStaffRole(staffRole)
  return STAFF_ROLE_LABELS[normalized] || 'Citizen'
}

export function getPermissionsForRole(staffRole) {
  return getPermissionsForStaffRole(normalizeStaffRole(staffRole))
}

export function getDashboardPathForRole(roleOrKey) {
  const key = normalizeRoleKey(roleOrKey)
  return ROLE_TO_DASHBOARD[key] || '/unauthorized'
}
