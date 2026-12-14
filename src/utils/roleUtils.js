const ROLE_TO_DASHBOARD = {
  admin: '/dashboard/admin',
  official: '/dashboard/official',
  citizen: '/dashboard/citizen',
}

export function normalizeRoleKey(roleOrKey) {
  const value = String(roleOrKey || '').trim().toLowerCase()
  if (value === 'admin' || value === 'administrator') return 'admin'
  if (
    value === 'official' ||
    value === 'traffic official' ||
    value === 'officer' ||
    value === 'traffic officer'
  ) {
    return 'official'
  }
  if (value === 'citizen') return 'citizen'
  return ''
}

export function formatRoleLabel(roleKey) {
  if (roleKey === 'admin') return 'Administrator'
  if (roleKey === 'official') return 'Official'
  if (roleKey === 'citizen') return 'Citizen'
  return 'Unprovisioned'
}

export function getDashboardPathForRole(roleOrKey) {
  const key = normalizeRoleKey(roleOrKey)
  return ROLE_TO_DASHBOARD[key] || '/unauthorized'
}
