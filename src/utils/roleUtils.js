const ROLE_TO_DASHBOARD = {
  admin: '/dashboard/admin',
  officer: '/dashboard/officer',
  citizen: '/dashboard/citizen',
}

export function normalizeRoleKey(roleOrKey) {
  const value = String(roleOrKey || '').trim().toLowerCase()
  if (value === 'admin' || value === 'administrator') return 'admin'
  if (value === 'officer' || value === 'traffic officer') return 'officer'
  if (value === 'citizen') return 'citizen'
  return ''
}

export function formatRoleLabel(roleKey) {
  if (roleKey === 'admin') return 'Administrator'
  if (roleKey === 'officer') return 'Traffic Officer'
  if (roleKey === 'citizen') return 'Citizen'
  return 'Unprovisioned'
}

export function getDashboardPathForRole(roleOrKey) {
  const key = normalizeRoleKey(roleOrKey)
  return ROLE_TO_DASHBOARD[key] || '/unauthorized'
}
