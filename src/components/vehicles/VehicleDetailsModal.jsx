import { Car, ShieldCheck, User, X } from 'lucide-react'
import { StatusBadge } from '../dashboard/StatusBadge'
import { Alert } from '../ui/Alert'
import { Button } from '../ui/Button'

/**
 * Displays complete vehicle metadata, verification timestamps, rejection rationale,
 * linked owner summary (when authorized), and linked violation/challan counts.
 */
export function VehicleDetailsModal({
  vehicle,
  onClose,
  showOwnerDetails = false,
}) {
  if (!vehicle) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="vehicle-details-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
        <div className="flex items-center justify-between border-b border-slate-200 bg-[#101B2D] px-5 py-4 text-white">
          <div className="flex items-center gap-3">
            <Car className="h-5 w-5 text-[#F5A623]" aria-hidden="true" />
            <div>
              <p className="font-mono text-xs text-[#F5A623]">
                {vehicle.vehicleId} • {vehicle.normalizedRegistrationNumber}
              </p>
              <h2 id="vehicle-details-title" className="text-base font-semibold">
                {vehicle.registrationNumber} — {vehicle.manufacturer} {vehicle.model}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close vehicle details"
            className="rounded p-1.5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-[#F5F7FA] px-4 py-3">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <ShieldCheck className="h-4 w-4 text-[#101B2D]" aria-hidden="true" />
              <span>Verification Status</span>
            </div>
            <StatusBadge status={vehicle.status} />
          </div>

          {vehicle.status === 'Rejected' && vehicle.rejectionReason && (
            <Alert variant="error" title="Registration Rejection Reason">
              {vehicle.rejectionReason}
            </Alert>
          )}

          {vehicle.status === 'Suspended' && (
            <Alert variant="warning" title="Vehicle Suspended">
              This vehicle registration is currently marked Suspended in the registry.
            </Alert>
          )}

          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-md border border-slate-200 bg-white px-3.5 py-2.5">
              <dt className="text-[11px] font-medium text-slate-500">Vehicle ID</dt>
              <dd className="mt-0.5 font-mono text-sm font-semibold text-[#101B2D]">
                {vehicle.vehicleId}
              </dd>
            </div>
            <div className="rounded-md border border-slate-200 bg-white px-3.5 py-2.5">
              <dt className="text-[11px] font-medium text-slate-500">
                Registration Number
              </dt>
              <dd className="mt-0.5 font-mono text-sm font-semibold text-[#101B2D]">
                {vehicle.registrationNumber}
              </dd>
            </div>
            <div className="rounded-md border border-slate-200 bg-white px-3.5 py-2.5">
              <dt className="text-[11px] font-medium text-slate-500">Vehicle Type</dt>
              <dd className="mt-0.5 text-sm font-medium text-slate-800">
                {vehicle.vehicleType}
              </dd>
            </div>
            <div className="rounded-md border border-slate-200 bg-white px-3.5 py-2.5">
              <dt className="text-[11px] font-medium text-slate-500">
                Manufacturer &amp; Model
              </dt>
              <dd className="mt-0.5 text-sm font-medium text-slate-800">
                {vehicle.manufacturer} {vehicle.model}
              </dd>
            </div>
            <div className="rounded-md border border-slate-200 bg-white px-3.5 py-2.5">
              <dt className="text-[11px] font-medium text-slate-500">Color &amp; Fuel</dt>
              <dd className="mt-0.5 text-sm font-medium text-slate-800">
                {vehicle.color} • {vehicle.fuelType}
              </dd>
            </div>
            <div className="rounded-md border border-slate-200 bg-white px-3.5 py-2.5">
              <dt className="text-[11px] font-medium text-slate-500">
                Registration Date
              </dt>
              <dd className="mt-0.5 font-mono text-sm font-medium text-slate-800">
                {vehicle.registrationDate}
              </dd>
            </div>
          </dl>

          {showOwnerDetails && (
            <div className="rounded-md border border-slate-200 bg-[#F5F7FA] p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-600">
                <User className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Linked Registered Owner (Via ownerId: {vehicle.ownerId})</span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-xs">
                <p>
                  <span className="text-slate-500">Name:</span>{' '}
                  <strong className="text-[#101B2D]">{vehicle.ownerName}</strong>
                </p>
                {vehicle.ownerEmail && (
                  <p>
                    <span className="text-slate-500">Email:</span>{' '}
                    <span className="text-slate-800">{vehicle.ownerEmail}</span>
                  </p>
                )}
                {vehicle.ownerPhone && (
                  <p>
                    <span className="text-slate-500">Phone:</span>{' '}
                    <span className="text-slate-800">{vehicle.ownerPhone}</span>
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 border-t border-slate-200 pt-4 text-xs">
            <div>
              <p className="text-slate-500">Created At</p>
              <p className="mt-0.5 font-mono text-slate-800">{vehicle.createdAt}</p>
            </div>
            <div>
              <p className="text-slate-500">Updated At</p>
              <p className="mt-0.5 font-mono text-slate-800">{vehicle.updatedAt}</p>
            </div>
            <div>
              <p className="text-slate-500">Verified At</p>
              <p className="mt-0.5 font-mono text-slate-800">
                {vehicle.verifiedAt || 'Not verified'}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Linked Records</p>
              <p className="mt-0.5 font-medium text-[#101B2D]">
                {vehicle.violationCount || 0} Violations • {vehicle.challanCount || 0}{' '}
                Challans
              </p>
            </div>
          </div>

          <div className="flex justify-end border-t border-slate-200 pt-4">
            <Button type="button" variant="primary" size="sm" onClick={onClose}>
              Close Details
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
