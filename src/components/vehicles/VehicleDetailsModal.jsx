import { Car, ShieldCheck, User } from 'lucide-react'
import { StatusBadge } from '../dashboard/StatusBadge'
import { Alert } from '../ui/Alert'
import { Button } from '../ui/Button'
import { Drawer } from '../ui/Drawer'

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
    <Drawer
      open={Boolean(vehicle)}
      onClose={onClose}
      icon={Car}
      titleId="vehicle-details-title"
      widthClass="max-w-2xl"
      subtitle={`${vehicle.vehicleId} • ${vehicle.normalizedRegistrationNumber}`}
      title={`${vehicle.registrationNumber} — ${vehicle.manufacturer} ${vehicle.model}`}
      footer={
        <Button type="button" variant="primary" size="sm" onClick={onClose}>
          Close Drawer
        </Button>
      }
    >
      <div className="space-y-5">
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

        </div>
    </Drawer>
  )
}
