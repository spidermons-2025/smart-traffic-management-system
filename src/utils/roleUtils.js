const ROLE_TO_DASHBOARD = {
  admin: '/dashboard/admin',
  office: '/dashboard/office',
  citizen: '/dashboard/citizen',
}

export function normalizeRoleKey(roleOrKey) {
  const value = String(roleOrKey || '').trim().toLowerCase()
  if (value === 'admin' || value === 'administrator') return 'admin'
  if (
    value === 'office' ||
    value === 'official' ||
    value === 'traffic official' ||
    value === 'officer' ||
    value === 'traffic officer'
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

export function getDashboardPathForRole(roleOrKey) {
  const key = normalizeRoleKey(roleOrKey)
  return ROLE_TO_DASHBOARD[key] || '/unauthorized'
}
