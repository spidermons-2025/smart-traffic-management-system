import { Car, ShieldCheck, User } from 'lucide-react'
import { formatVehicleTimestamp, safeVehicleText } from '../../utils/formatters'
import { StatusBadge } from '../dashboard/StatusBadge'
import { Alert } from '../ui/Alert'
import { Button } from '../ui/Button'
import { Drawer } from '../ui/Drawer'
import { EmptyState } from '../ui/EmptyState'
import { ErrorState } from '../ui/ErrorState'

/**
 * Displays complete vehicle metadata, verification timestamps, rejection rationale,
 * linked owner summary (when authorized), and linked violation/challan counts,
 * while handling missing/nullable fields, loading, and error states safely.
 */
export function VehicleDetailsModal({
  vehicle,
  onClose,
  showOwnerDetails = false,
  loading = false,
  error = '',
  onRetry,
}) {
  const isOpen = Boolean(vehicle || loading || error)
  if (!isOpen) return null

  const regNumber = safeVehicleText(vehicle?.registrationNumber, 'Unknown Plate')
  const makeModel = [
    safeVehicleText(vehicle?.manufacturer, ''),
    safeVehicleText(vehicle?.model, ''),
  ]
    .filter(Boolean)
    .join(' ')
  const headerTitle = makeModel ? `${regNumber} — ${makeModel}` : regNumber
  const subtitleParts = [
    safeVehicleText(vehicle?.vehicleId, ''),
    safeVehicleText(vehicle?.normalizedRegistrationNumber, ''),
  ].filter(Boolean)

  return (
    <Drawer
      open={isOpen}
      onClose={onClose}
      icon={Car}
      titleId="vehicle-details-title"
      widthClass="max-w-2xl"
      subtitle={
        loading
          ? 'Loading vehicle record...'
          : error
            ? 'Vehicle Lookup Error'
            : subtitleParts.join(' • ') || 'Vehicle Registry Record'
      }
      title={loading ? 'Loading Vehicle Details' : error ? 'Unable to Load Vehicle' : headerTitle}
      footer={
        <Button type="button" variant="primary" size="sm" onClick={onClose}>
          Close Drawer
        </Button>
      }
    >
      {loading ? (
        <div className="space-y-3" aria-busy="true" aria-label="Loading vehicle details">
          {[1, 2, 3, 4].map((skeleton) => (
            <div key={skeleton} className="clay-inset h-14 w-full animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <ErrorState
          title="Vehicle details unavailable"
          message={error}
          onRetry={onRetry}
        />
      ) : !vehicle ? (
        <EmptyState
          title="Vehicle details not available"
          description="Select a registered vehicle record to inspect its metadata and status."
        />
      ) : (
        <div className="space-y-5">
          <div className="clay-inset flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <ShieldCheck className="h-4 w-4 text-[#101B2D]" aria-hidden="true" />
              <span>Verification Status</span>
            </div>
            <StatusBadge status={safeVehicleText(vehicle.status, 'Pending Verification')} />
          </div>

          {vehicle.status === 'Rejected' && safeVehicleText(vehicle.rejectionReason, '') && (
            <Alert variant="error" title="Registration Rejection Reason">
              {safeVehicleText(vehicle.rejectionReason)}
            </Alert>
          )}

          {vehicle.status === 'Suspended' && (
            <Alert variant="warning" title="Vehicle Suspended">
              This vehicle registration is currently marked Suspended in the registry.
            </Alert>
          )}

          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="clay-card !rounded-xl px-3.5 py-2.5">
              <dt className="text-[11px] font-medium text-slate-500">Vehicle ID</dt>
              <dd className="mt-0.5 font-mono text-sm font-semibold text-[#101B2D]">
                {safeVehicleText(vehicle.vehicleId)}
              </dd>
            </div>
            <div className="clay-card !rounded-xl px-3.5 py-2.5">
              <dt className="text-[11px] font-medium text-slate-500">
                Registration Number
              </dt>
              <dd className="mt-0.5 font-mono text-sm font-semibold text-[#101B2D]">
                {regNumber}
              </dd>
            </div>
            <div className="clay-card !rounded-xl px-3.5 py-2.5">
              <dt className="text-[11px] font-medium text-slate-500">Vehicle Type</dt>
              <dd className="mt-0.5 text-sm font-medium text-slate-800">
                {safeVehicleText(vehicle.vehicleType)}
              </dd>
            </div>
            <div className="clay-card !rounded-xl px-3.5 py-2.5">
              <dt className="text-[11px] font-medium text-slate-500">
                Manufacturer &amp; Model
              </dt>
              <dd className="mt-0.5 text-sm font-medium text-slate-800">
                {makeModel || 'Not specified'}
              </dd>
            </div>
            <div className="clay-card !rounded-xl px-3.5 py-2.5">
              <dt className="text-[11px] font-medium text-slate-500">Color &amp; Fuel</dt>
              <dd className="mt-0.5 text-sm font-medium text-slate-800">
                {safeVehicleText(vehicle.color)} • {safeVehicleText(vehicle.fuelType)}
              </dd>
            </div>
            <div className="clay-card !rounded-xl px-3.5 py-2.5">
              <dt className="text-[11px] font-medium text-slate-500">
                Registration Date
              </dt>
              <dd className="mt-0.5 font-mono text-sm font-medium text-slate-800">
                {safeVehicleText(vehicle.registrationDate)}
              </dd>
            </div>
          </dl>

          {showOwnerDetails && (
            <div className="clay-inset p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-600">
                <User className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  Linked Registered Owner (Via ownerId: {safeVehicleText(vehicle.ownerId)})
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-xs">
                <p>
                  <span className="text-slate-500">Name:</span>{' '}
                  <strong className="text-[#101B2D]">
                    {safeVehicleText(vehicle.ownerName, 'Registered Citizen')}
                  </strong>
                </p>
                {safeVehicleText(vehicle.ownerEmail, '') && (
                  <p className="truncate">
                    <span className="text-slate-500">Email:</span>{' '}
                    <span className="text-slate-800">{safeVehicleText(vehicle.ownerEmail)}</span>
                  </p>
                )}
                {safeVehicleText(vehicle.ownerPhone, '') && (
                  <p>
                    <span className="text-slate-500">Phone:</span>{' '}
                    <span className="text-slate-800">{safeVehicleText(vehicle.ownerPhone)}</span>
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 border-t border-slate-200 pt-4 text-xs">
            <div>
              <p className="text-slate-500">Created At</p>
              <p className="mt-0.5 font-mono text-slate-800">
                {formatVehicleTimestamp(vehicle.createdAt)}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Updated At</p>
              <p className="mt-0.5 font-mono text-slate-800">
                {formatVehicleTimestamp(vehicle.updatedAt)}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Verified At</p>
              <p className="mt-0.5 font-mono text-slate-800">
                {formatVehicleTimestamp(vehicle.verifiedAt, 'Not verified')}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Linked Records</p>
              <p className="mt-0.5 font-medium text-[#101B2D]">
                {Number(vehicle.violationCount || 0)} Violations •{' '}
                {Number(vehicle.challanCount || 0)} Challans
              </p>
            </div>
          </div>
        </div>
      )}
    </Drawer>
  )
}
