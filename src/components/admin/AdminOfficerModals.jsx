import { useState } from 'react'
import { Check, Copy, Eye, EyeOff, KeyRound, ShieldCheck } from 'lucide-react'
import { Alert } from '../ui/Alert'
import { Button } from '../ui/Button'
import { InputField } from '../ui/InputField'
import { Modal } from '../ui/Modal'

const INITIAL_FORM = {
  fullName: '',
  email: '',
  password: '',
  assignedZone: 'Zone A — MG Road & Central Corridor',
  badgeNumber: '',
  shift: 'Morning',
  phone: '',
}

const ZONE_OPTIONS = [
  'Zone A — MG Road & Central Corridor',
  'Zone B — East Ring & Sector 14',
  'Zone C — Airport Expressway',
  'Zone D — North Bypass & Highway',
]

function generateTempPassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789'
  let out = 'STMS-'
  for (let i = 0; i < 6; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)]
  }
  return out
}

/**
 * Admin Official provisioning modal (creates Firebase Auth + Firestore office profile
 * + roleIndex atomically while keeping the Admin signed in) and officer detail modal.
 */
export function AdminOfficerModals({
  showAddOfficerPreview,
  onCloseAddPreview,
  onCreateOfficial,
  isSubmitting = false,
  serverError = '',
  serverFieldErrors = {},
  createdOfficial = null,
  onResetCreatedOfficial,
  managedOfficerPreview,
  onCloseManagedPreview,
}) {
  const [form, setForm] = useState(INITIAL_FORM)
  const [showPassword, setShowPassword] = useState(true)
  const [copied, setCopied] = useState(false)

  const handleClose = () => {
    setForm(INITIAL_FORM)
    setCopied(false)
    if (onResetCreatedOfficial) onResetCreatedOfficial()
    onCloseAddPreview()
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    if (onCreateOfficial) {
      onCreateOfficial(form)
    }
  }

  const handleCopyCredentials = async () => {
    if (!createdOfficial) return
    const text = `Name: ${createdOfficial.fullName}\nRole: Official\nLogin ID: ${createdOfficial.email}\nPassword: ${createdOfficial.password}\nZone: ${createdOfficial.assignedZone}`
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  }

  return (
    <>
      <Modal
        open={Boolean(showAddOfficerPreview)}
        onClose={handleClose}
        icon={ShieldCheck}
        maxWidthClass="max-w-lg"
        subtitle="ADMIN PROVISIONING • USERS/OFFICE"
        title={
          createdOfficial
            ? 'Official Account Created'
            : 'Create New Traffic Official'
        }
        bodyClassName="p-6 space-y-4"
        footer={
          createdOfficial ? (
            <>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setForm(INITIAL_FORM)
                  setCopied(false)
                  if (onResetCreatedOfficial) onResetCreatedOfficial()
                }}
              >
                Create Another
              </Button>
              <Button variant="primary" size="sm" onClick={handleClose}>
                Done
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="secondary"
                size="sm"
                onClick={handleClose}
                disabled={isSubmitting}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                type="submit"
                form="create-official-form"
                disabled={isSubmitting}
              >
                {isSubmitting ? 'Creating Official...' : 'Create Official Account'}
              </Button>
            </>
          )
        }
      >
        {createdOfficial ? (
          <div className="space-y-4">
            <Alert variant="success" title="Official Provisioned in Firebase">
              Saved under <span className="font-mono">users/office/users/{createdOfficial.profileDocId}</span>{' '}
              and indexed in <span className="font-mono">roleIndex</span>. Share these login
              credentials with the Official:
            </Alert>

            <div className="space-y-2 rounded-lg border border-slate-200 bg-[#F5F7FA] p-4 text-xs text-[#17243A]">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Official Name</span>
                <span className="font-semibold">{createdOfficial.fullName}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Login ID (Email)</span>
                <span className="font-mono font-semibold">{createdOfficial.email}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Password</span>
                <span className="font-mono font-semibold">{createdOfficial.password}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Assigned Zone</span>
                <span className="font-medium">{createdOfficial.assignedZone}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Badge / Shift</span>
                <span className="font-mono">
                  {createdOfficial.badgeNumber} • {createdOfficial.shift}
                </span>
              </div>
            </div>

            <Button
              variant="secondary"
              size="sm"
              className="w-full"
              onClick={handleCopyCredentials}
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  Copied Login Credentials
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Copy Login ID &amp; Password
                </>
              )}
            </Button>
          </div>
        ) : (
          <form id="create-official-form" onSubmit={handleSubmit} className="space-y-4">
            <Alert variant="info" title="Admin-Controlled Official Access">
              Creates a Firebase Auth login (ID &amp; Password) and saves the Official
              profile under <span className="font-mono">users/office/users</span> without
              signing you out.
            </Alert>

            {serverError && (
              <Alert variant="error" title="Could Not Create Official">
                {serverError}
              </Alert>
            )}

            <InputField
              id="official-full-name"
              label="Official Full Name"
              placeholder="e.g., Atif / Prince / Rudraneel"
              value={form.fullName}
              onChange={(e) => setForm((prev) => ({ ...prev, fullName: e.target.value }))}
              error={serverFieldErrors.fullName}
              required
            />

            <InputField
              id="official-email"
              type="email"
              label="Login ID (Email)"
              placeholder="e.g., atif@stms.demo"
              value={form.email}
              onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
              error={serverFieldErrors.email}
              required
            />

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="official-password"
                  className="block text-xs font-semibold text-[#17243A]"
                >
                  Login Password
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({ ...prev, password: generateTempPassword() }))
                  }
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#101B2D] hover:underline cursor-pointer"
                >
                  <KeyRound className="h-3 w-3" aria-hidden="true" />
                  Generate Password
                </button>
              </div>
              <div className="relative">
                <input
                  id="official-password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Minimum 6 characters"
                  value={form.password}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, password: e.target.value }))
                  }
                  required
                  minLength={6}
                  className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 pr-10 text-sm text-slate-800 focus:border-[#101B2D] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              {serverFieldErrors.password && (
                <p className="text-xs text-red-600">{serverFieldErrors.password}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="official-zone"
                className="block text-xs font-semibold text-[#17243A]"
              >
                Assigned Enforcement Zone
              </label>
              <select
                id="official-zone"
                value={form.assignedZone}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, assignedZone: e.target.value }))
                }
                className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-[#101B2D] focus:outline-none"
              >
                {ZONE_OPTIONS.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
              {serverFieldErrors.assignedZone && (
                <p className="text-xs text-red-600">{serverFieldErrors.assignedZone}</p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <InputField
                id="official-badge"
                label="Badge Number (Optional)"
                placeholder="e.g., TRF-101"
                value={form.badgeNumber}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, badgeNumber: e.target.value }))
                }
              />

              <div className="space-y-1.5">
                <label
                  htmlFor="official-shift"
                  className="block text-xs font-semibold text-[#17243A]"
                >
                  Duty Shift
                </label>
                <select
                  id="official-shift"
                  value={form.shift}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, shift: e.target.value }))
                  }
                  className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-[#101B2D] focus:outline-none"
                >
                  <option value="Morning">Morning</option>
                  <option value="Evening">Evening</option>
                  <option value="Night">Night</option>
                </select>
              </div>
            </div>

            <InputField
              id="official-phone"
              label="Phone Number (Optional)"
              placeholder="e.g., +91 98765 43210"
              value={form.phone}
              onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
            />
          </form>
        )}
      </Modal>

      <Modal
        open={Boolean(managedOfficerPreview)}
        onClose={onCloseManagedPreview}
        icon={ShieldCheck}
        maxWidthClass="max-w-md"
        subtitle={
          managedOfficerPreview
            ? `${managedOfficerPreview.id} • ROSTER PROFILE`
            : ''
        }
        title={managedOfficerPreview?.name || 'Officer Profile'}
        bodyClassName="p-6 space-y-4 text-sm"
        footer={
          <Button variant="primary" size="sm" onClick={onCloseManagedPreview}>
            Done
          </Button>
        }
      >
        {managedOfficerPreview && (
          <>
            <div className="space-y-2 rounded-lg border border-[#E2E8F0] bg-[#F5F7FA] p-4 text-xs text-[#17243A]">
              <p>
                <strong>Email:</strong> {managedOfficerPreview.email || '—'}
              </p>
              <p>
                <strong>Badge:</strong>{' '}
                <span className="font-mono">{managedOfficerPreview.badgeNumber}</span>
              </p>
              <p>
                <strong>Zone:</strong> {managedOfficerPreview.assignedZone}
              </p>
              <p>
                <strong>Shift:</strong> {managedOfficerPreview.shift}
              </p>
              <p>
                <strong>Assigned Cases:</strong> {managedOfficerPreview.assignedCases}
              </p>
            </div>
            <p className="text-xs text-[#64748B]">
              Official profile stored under <span className="font-mono">users/office/users</span>.
            </p>
          </>
        )}
      </Modal>
    </>
  )
}
