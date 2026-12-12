import { useState } from 'react'
import { Car, X } from 'lucide-react'
import { FUEL_TYPES, VEHICLE_TYPES } from '../../mockData/mockVehicles'
import {
  formatRegistrationNumber,
  normalizeRegistrationNumber,
  validateVehicleForm,
} from '../../utils/validation'
import { Alert } from '../ui/Alert'
import { Button } from '../ui/Button'
import { InputField } from '../ui/InputField'

/**
 * Reusable modal for Citizen Vehicle Registration, Citizen Pending Vehicle Edit,
 * and Admin Vehicle Metadata Edit. Ownership is always bound server/service-side
 * to the authenticated Citizen during registration.
 */
export function VehicleFormModal({
  isOpen,
  mode = 'register',
  initialVehicle = null,
  ownerLabel = '',
  isSubmitting = false,
  serverError = '',
  serverFieldErrors = {},
  onClose,
  onSubmit,
}) {
  const [formValues, setFormValues] = useState(() => ({
    registrationNumber: initialVehicle?.registrationNumber || '',
    vehicleType: initialVehicle?.vehicleType || 'Car',
    manufacturer: initialVehicle?.manufacturer || '',
    model: initialVehicle?.model || '',
    color: initialVehicle?.color || '',
    fuelType: initialVehicle?.fuelType || 'Petrol',
    registrationDate: initialVehicle?.registrationDate || '',
  }))
  const [clientErrors, setClientErrors] = useState({})

  if (!isOpen) return null

  const combinedErrors = { ...clientErrors, ...serverFieldErrors }

  const title =
    mode === 'register'
      ? 'Register New Vehicle'
      : mode === 'admin-edit'
        ? `Edit Vehicle Metadata (${initialVehicle?.vehicleId})`
        : `Edit Pending Vehicle (${initialVehicle?.vehicleId})`

  const handleFieldChange = (field) => (event) => {
    const value = event.target.value
    setFormValues((prev) => ({ ...prev, [field]: value }))
    if (clientErrors[field]) {
      setClientErrors((prev) => ({ ...prev, [field]: '' }))
    }
  }

  const handleRegistrationBlur = () => {
    if (!formValues.registrationNumber.trim()) return
    setFormValues((prev) => ({
      ...prev,
      registrationNumber: formatRegistrationNumber(prev.registrationNumber),
    }))
  }

  const handleSubmit = (event) => {
    event.preventDefault()
    const validation = validateVehicleForm(formValues)
    if (!validation.isValid) {
      setClientErrors(validation.errors)
      return
    }
    onSubmit(formValues)
  }

  const normalizedPreview = normalizeRegistrationNumber(formValues.registrationNumber)

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="vehicle-form-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
    >
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
        <div className="flex items-center justify-between border-b border-slate-200 bg-[#101B2D] px-5 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <Car className="h-5 w-5 text-[#F5A623]" aria-hidden="true" />
            <div>
              <p className="font-mono text-[11px] uppercase tracking-wider text-[#F5A623]">
                {mode === 'admin-edit' ? 'Admin Registry Editor' : 'Citizen Vehicle Registry'}
              </p>
              <h2 id="vehicle-form-modal-title" className="text-base font-semibold">
                {title}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close vehicle form"
            className="rounded p-1.5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-5 space-y-4">
          {mode === 'register' && ownerLabel && (
            <div className="rounded-md border border-slate-200 bg-[#F5F7FA] px-3.5 py-2.5 text-xs text-slate-700">
              Registered Owner: <strong className="text-[#101B2D]">{ownerLabel}</strong>{' '}
              (assigned automatically from your signed-in Citizen session; submitted as{' '}
              <strong>Pending Verification</strong>).
            </div>
          )}

          {serverError && (
            <Alert variant="error" title="Could Not Save Vehicle">
              {serverError}
            </Alert>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <InputField
              id="vehicle-reg-number"
              label="Registration Number"
              placeholder="e.g., MH-12-AB-1234"
              required
              value={formValues.registrationNumber}
              onChange={handleFieldChange('registrationNumber')}
              onBlur={handleRegistrationBlur}
              error={combinedErrors.registrationNumber}
              hint={
                normalizedPreview
                  ? `Normalized ID: ${normalizedPreview}`
                  : 'Format: MH-12-AB-1234, DL-04-C-1234, or 22-BH-1234-AA'
              }
            />

            <div className="space-y-1.5">
              <label
                htmlFor="vehicle-type"
                className="block text-sm font-medium text-slate-800"
              >
                Vehicle Type <span className="text-red-600">*</span>
              </label>
              <select
                id="vehicle-type"
                value={formValues.vehicleType}
                onChange={handleFieldChange('vehicleType')}
                className="h-[42px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#101B2D] focus:outline-none focus:ring-2 focus:ring-[#101B2D]/15"
              >
                {VEHICLE_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
              {combinedErrors.vehicleType && (
                <p className="text-xs font-medium text-red-600">
                  {combinedErrors.vehicleType}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <InputField
              id="vehicle-manufacturer"
              label="Manufacturer"
              placeholder="e.g., Honda, Tata, TVS"
              required
              value={formValues.manufacturer}
              onChange={handleFieldChange('manufacturer')}
              error={combinedErrors.manufacturer}
            />

            <InputField
              id="vehicle-model"
              label="Model"
              placeholder="e.g., City ZX, Nexon EV"
              required
              value={formValues.model}
              onChange={handleFieldChange('model')}
              error={combinedErrors.model}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <InputField
              id="vehicle-color"
              label="Color"
              placeholder="e.g., Platinum White"
              required
              value={formValues.color}
              onChange={handleFieldChange('color')}
              error={combinedErrors.color}
            />

            <div className="space-y-1.5">
              <label
                htmlFor="vehicle-fuel-type"
                className="block text-sm font-medium text-slate-800"
              >
                Fuel Type <span className="text-red-600">*</span>
              </label>
              <select
                id="vehicle-fuel-type"
                value={formValues.fuelType}
                onChange={handleFieldChange('fuelType')}
                className="h-[42px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#101B2D] focus:outline-none focus:ring-2 focus:ring-[#101B2D]/15"
              >
                {FUEL_TYPES.map((fuel) => (
                  <option key={fuel} value={fuel}>
                    {fuel}
                  </option>
                ))}
              </select>
              {combinedErrors.fuelType && (
                <p className="text-xs font-medium text-red-600">
                  {combinedErrors.fuelType}
                </p>
              )}
            </div>

            <InputField
              id="vehicle-reg-date"
              type="date"
              label="Registration Date"
              required
              value={formValues.registrationDate}
              onChange={handleFieldChange('registrationDate')}
              error={combinedErrors.registrationDate}
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200 pt-4">
            <Button type="button" variant="secondary" size="md" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="md" disabled={isSubmitting}>
              {isSubmitting
                ? 'Saving...'
                : mode === 'register'
                  ? 'Submit Vehicle Registration'
                  : 'Save Vehicle Changes'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
