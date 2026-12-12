import { useState } from 'react'
import { ShieldAlert, X } from 'lucide-react'
import {
  VIOLATION_SEVERITIES,
  VIOLATION_VEHICLE_CATEGORIES,
} from '../../mockData/mockViolationTypes'
import { validateViolationTypeForm } from '../../utils/validation'
import { Alert } from '../ui/Alert'
import { Button } from '../ui/Button'
import { InputField } from '../ui/InputField'

/**
 * Reusable Admin modal for creating or editing Violation Type categories.
 * Clearly clarifies that fine amounts are configurable demonstration values.
 */
export function ViolationTypeFormModal({
  isOpen,
  initialType = null,
  isSubmitting = false,
  serverError = '',
  serverFieldErrors = {},
  onClose,
  onSubmit,
}) {
  const [formValues, setFormValues] = useState(() => ({
    name: initialType?.name || '',
    description: initialType?.description || '',
    vehicleCategory: initialType?.vehicleCategory || 'All Vehicles',
    defaultFineAmount: initialType?.defaultFineAmount ?? 500,
    legalReference: initialType?.legalReference || '',
    severity: initialType?.severity || 'Medium',
    status: initialType?.status || 'Active',
  }))
  const [clientErrors, setClientErrors] = useState({})

  if (!isOpen) return null

  const errors = { ...clientErrors, ...serverFieldErrors }
  const isEdit = Boolean(initialType)

  const handleChange = (field) => (e) => {
    const value = e.target.value
    setFormValues((prev) => ({ ...prev, [field]: value }))
    if (clientErrors[field]) {
      setClientErrors((prev) => ({ ...prev, [field]: '' }))
    }
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    const validation = validateViolationTypeForm(formValues)
    if (!validation.isValid) {
      setClientErrors(validation.errors)
      return
    }
    onSubmit(formValues)
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="violation-type-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
    >
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
        <div className="flex items-center justify-between border-b border-slate-200 bg-[#101B2D] px-5 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="h-5 w-5 text-[#F5A623]" aria-hidden="true" />
            <div>
              <p className="font-mono text-[11px] text-[#F5A623]">
                {isEdit ? initialType.typeId : 'NEW CATEGORY'}
              </p>
              <h2 id="violation-type-modal-title" className="text-base font-semibold">
                {isEdit ? 'Edit Violation Type' : 'Add Violation Type'}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close violation type form"
            className="rounded p-1.5 text-slate-300 hover:bg-white/10 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-5 space-y-4">
          <Alert variant="info" title="Demonstration Fine Policy">
            Configured fine amounts are demonstration fixtures only. Editing a
            category fine amount will never retroactively alter fine snapshots on
            existing violation records.
          </Alert>

          {serverError && (
            <Alert variant="error" title="Could Not Save Violation Type">
              {serverError}
            </Alert>
          )}

          <InputField
            id="vt-name"
            label="Violation Name"
            placeholder="e.g., Tinted Glass Non-Compliance"
            required
            value={formValues.name}
            onChange={handleChange('name')}
            error={errors.name}
          />

          <div className="space-y-1.5">
            <label htmlFor="vt-desc" className="block text-sm font-medium text-slate-800">
              Description <span className="text-red-600">*</span>
            </label>
            <textarea
              id="vt-desc"
              rows={3}
              value={formValues.description}
              onChange={handleChange('description')}
              placeholder="Clear operational definition of this violation category..."
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#101B2D] focus:outline-none focus:ring-2 focus:ring-[#101B2D]/15"
            />
            {errors.description && (
              <p className="text-xs font-medium text-red-600">{errors.description}</p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="vt-category"
                className="block text-sm font-medium text-slate-800"
              >
                Vehicle Category <span className="text-red-600">*</span>
              </label>
              <select
                id="vt-category"
                value={formValues.vehicleCategory}
                onChange={handleChange('vehicleCategory')}
                className="h-[42px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#101B2D] focus:outline-none"
              >
                {VIOLATION_VEHICLE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <InputField
              id="vt-fine"
              type="number"
              min={50}
              max={50000}
              step={50}
              label="Default Fine Amount (₹ Demo)"
              required
              value={formValues.defaultFineAmount}
              onChange={handleChange('defaultFineAmount')}
              error={errors.defaultFineAmount}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="vt-severity"
                className="block text-sm font-medium text-slate-800"
              >
                Severity <span className="text-red-600">*</span>
              </label>
              <select
                id="vt-severity"
                value={formValues.severity}
                onChange={handleChange('severity')}
                className="h-[42px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#101B2D] focus:outline-none"
              >
                {VIOLATION_SEVERITIES.map((sev) => (
                  <option key={sev} value={sev}>
                    {sev}
                  </option>
                ))}
              </select>
            </div>

            <InputField
              id="vt-legal-ref"
              label="Legal Reference (Optional Demo Note)"
              placeholder="e.g., Sample Ref: Sec. 184 (Demo)"
              value={formValues.legalReference}
              onChange={handleChange('legalReference')}
            />
          </div>

          <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4">
            <Button type="button" variant="secondary" size="md" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="md" disabled={isSubmitting}>
              {isSubmitting
                ? 'Saving...'
                : isEdit
                  ? 'Save Changes'
                  : 'Create Violation Type'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
