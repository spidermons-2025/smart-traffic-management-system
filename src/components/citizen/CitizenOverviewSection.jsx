import {
  AlertTriangle,
  Car,
  CheckCircle2,
  Clock,
  IndianRupee,
} from 'lucide-react'
import { formatInr } from '../../utils/formatters'
import { useLanguage } from '../../context/useLanguage'
import { DataTable } from '../dashboard/DataTable'
import { StatCard } from '../dashboard/StatCard'
import { StatusBadge } from '../dashboard/StatusBadge'
import { Alert } from '../ui/Alert'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { ErrorState } from '../ui/ErrorState'
import { PageHeader } from '../ui/PageHeader'
import { CitizenSosButton } from '../emergency/CitizenSosButton'

/**
 * Modular Citizen Portal Overview section highlighting owned vehicles, pending
 * E-Challans, upcoming reminders, and simulated payment history (strictly scoped).
 */
export function CitizenOverviewSection({
  user,
  citizenData,
  loading,
  error,
  onRetry,
  onNavigate,
  onSelectChallan,
  onPayChallan,
  onMarkRead,
}) {
  const { tLabel, formatCurrency, formatNumber } = useLanguage()
  if (!citizenData && loading) return <DataTable loading rows={[]} />
  if (error || !citizenData) {
    return (
      <ErrorState
        title="Unable to Load Citizen Portal"
        message={error || 'Citizen records could not be retrieved.'}
        onRetry={onRetry}
      />
    )
  }

  const { metrics, vehicles, challans, paymentHistory, notifications } = citizenData
  const pendingChallansList = challans.filter((c) => c.status === 'Pending Payment')
  const pendingVehiclesCount = vehicles.filter((v) => v.status === 'Pending').length

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Citizen Self-Service Portal"
        title={`Welcome, ${user?.fullName || 'Citizen'}`}
        description="Track your registered vehicles, inspect violation notices, test demo E-Challan settlement, and save printable receipts."
        badges={<Badge variant="emerald">Connected: Firebase Spark</Badge>}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <CitizenSosButton
              variant="compact"
              onConfirm={() => onNavigate('/dashboard/citizen/emergency-sos')}
            />
            <Button
              variant="primary"
              size="sm"
              onClick={() => onNavigate('/dashboard/citizen/vehicles')}
            >
              <Car className="h-4 w-4" aria-hidden="true" />
              Manage My Vehicles
            </Button>
          </div>
        }
      />

      {/* Prominent Citizen Emergency SOS Access Banner (requires confirmation) */}
      <CitizenSosButton
        variant="banner"
        onConfirm={() => onNavigate('/dashboard/citizen/emergency-sos')}
      />

      {/* Newly registered citizen onboarding banner */}
      {vehicles.length === 0 && (
        <Alert variant="info" title="No Vehicles Linked Yet">
          Your Citizen profile currently has 0 registered vehicles. Add a vehicle under{' '}
          <button
            type="button"
            onClick={() => onNavigate('/dashboard/citizen/vehicles')}
            className="font-semibold underline cursor-pointer"
          >
            My Vehicles
          </button>{' '}
          to track verification and E-Challans.
        </Alert>
      )}

      {/* Action Reminders Strip */}
      {(pendingChallansList.length > 0 || pendingVehiclesCount > 0) && (
        <div className="rounded-xl border border-[#F5A623]/40 bg-[#FEF3D9]/55 px-5 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[#8F5A00] mt-0.5" aria-hidden="true" />
            <div className="text-xs leading-relaxed text-[#7A4D00]">
              <p className="font-semibold text-[#101B2D]">Action Reminders</p>
              <p>
                {pendingChallansList.length > 0
                  ? `${pendingChallansList.length} pending E-Challan${pendingChallansList.length === 1 ? '' : 's'} totaling ${formatInr(metrics.outstandingFineAmount)} (demo settlement available). `
                  : ''}
                {pendingVehiclesCount > 0
                  ? `${pendingVehiclesCount} vehicle registration${pendingVehiclesCount === 1 ? '' : 's'} awaiting Administrator verification.`
                  : ''}
              </p>
            </div>
          </div>
          {pendingChallansList.length > 0 && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => onNavigate('/dashboard/citizen/challans')}
            >
              Review Pending Challans
            </Button>
          )}
        </div>
      )}

      {/* Priority 4 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Registered Vehicles"
          value={metrics.registeredVehicles}
          subtext="Owned vehicles linked to your profile"
          icon={Car}
          accent="navy"
          onClick={() => onNavigate('/dashboard/citizen/vehicles')}
        />
        <StatCard
          label="Pending Challans"
          value={metrics.pendingChallans}
          subtext={`${metrics.cancelledChallans || 0} cancelled`}
          icon={Clock}
          accent="amber"
          onClick={() => onNavigate('/dashboard/citizen/challans')}
        />
        <StatCard
          label="Outstanding Fine (Demo)"
          value={formatInr(metrics.outstandingFineAmount)}
          subtext="Payable across pending notices"
          icon={IndianRupee}
          accent="slate"
          onClick={() => onNavigate('/dashboard/citizen/payments')}
        />
        <StatCard
          label="Paid Challans"
          value={metrics.paidChallans}
          subtext={`${formatInr(metrics.totalPaidAmount || 0)} settled via demo`}
          icon={CheckCircle2}
          accent="emerald"
          onClick={() => onNavigate('/dashboard/citizen/payments')}
        />
      </div>

      {/* Recent Challans & Vehicle Summary */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-8 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#101B2D]">Recent Challans</h2>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onNavigate('/dashboard/citizen/challans')}
            >
              View All Challans
            </Button>
          </div>
          <DataTable
            rows={challans.slice(0, 5)}
            paginate={false}
            rowKey="challanId"
            emptyTitle="No challans on record"
            emptyDescription="No digital E-Challans are currently linked to your vehicles."
            columns={[
              {
                key: 'challanNumber',
                label: 'Challan Number',
                render: (c) => (
                  <span className="font-mono text-xs font-semibold text-[#101B2D] whitespace-nowrap">
                    {c.challanNumber}
                  </span>
                ),
              },
              {
                key: 'registrationNumber',
                label: 'Vehicle',
                render: (c) => (
                  <span className="font-mono text-xs whitespace-nowrap">{c.registrationNumber}</span>
                ),
              },
              { key: 'violationType', label: 'Offense' },
              {
                key: 'fineAmount',
                label: 'Amount',
                render: (c) => (
                  <span className="font-semibold">{formatInr(c.fineAmount)}</span>
                ),
              },
              {
                key: 'status',
                label: 'Status',
                render: (c) => <StatusBadge status={c.status} />,
              },
              {
                key: 'actions',
                label: 'Action',
                render: (c) =>
                  c.status === 'Pending Payment' ? (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => onPayChallan(c)}
                    >
                      {tLabel('Pay Now')}
                    </Button>
                  ) : (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onSelectChallan(c)}
                    >
                      {tLabel('View')}
                    </Button>
                  ),
              },
            ]}
          />
        </div>

        <div className="xl:col-span-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#101B2D]">
              {tLabel('Registered Vehicles')}
            </h2>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onNavigate('/dashboard/citizen/vehicles')}
            >
              {tLabel('Manage My Vehicles')}
            </Button>
          </div>

          {vehicles.length === 0 ? (
            <DataTable
              rows={[]}
              emptyTitle="No vehicles registered"
              emptyDescription="Register your vehicle under My Vehicles for Administrator review."
            />
          ) : (
            <div className="space-y-3">
              {vehicles.slice(0, 4).map((vehicle) => (
                <div
                  key={vehicle.id}
                  className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-bold text-[#101B2D]">
                      {vehicle.registrationNumber}
                    </span>
                    <StatusBadge status={vehicle.status} />
                  </div>
                  <p className="text-xs font-medium text-[#17243A]">
                    {vehicle.manufacturer} {vehicle.model}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
                    <span>
                      {vehicle.vehicleType} • {vehicle.fuelType}
                    </span>
                    <Badge
                      variant={vehicle.pendingChallans > 0 ? 'amber' : 'emerald'}
                    >
                      {formatNumber(vehicle.pendingChallans || 0)} {tLabel('Pending Challans')}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Payments & Activity / Notifications */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-6 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#101B2D]">
              {tLabel('Recent Payment Activity')}
            </h2>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onNavigate('/dashboard/citizen/payments')}
            >
              {tLabel('Full Ledger')}
            </Button>
          </div>
          <DataTable
            rows={paymentHistory.slice(0, 5)}
            paginate={false}
            rowKey="paymentId"
            emptyTitle="No demo payment records yet"
            emptyDescription="Demo payment attempts and receipts appear here once initiated."
            columns={[
              {
                key: 'transactionId',
                label: 'Transaction ID',
                render: (p) => (
                  <span className="font-mono text-xs font-semibold text-[#101B2D]">
                    {p.transactionId || p.id}
                  </span>
                ),
              },
              {
                key: 'challanNumber',
                label: 'Challan',
                render: (p) => (
                  <span className="font-mono text-xs">
                    {p.challanNumber || p.challanId}
                  </span>
                ),
              },
              {
                key: 'amount',
                label: 'Amount',
                render: (p) => <span className="font-semibold">{formatCurrency(p.amount)}</span>,
              },
              {
                key: 'paymentStatus',
                label: 'Status',
                render: (p) => <StatusBadge status={p.paymentStatus || p.status} />,
              },
            ]}
          />
        </div>

        <div className="lg:col-span-6 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#101B2D]">
              {tLabel('Recent Activity & Alerts')}
            </h2>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onNavigate('/dashboard/citizen/notifications')}
            >
              {tLabel('All Alerts')}
            </Button>
          </div>
          <div className="rounded-xl border border-[#E2E8F0] bg-white divide-y divide-[#E2E8F0]">
            {notifications.length === 0 ? (
              <p className="p-6 text-center text-xs text-[#64748B]">
                {tLabel('No notifications for this account.')}
              </p>
            ) : (
              notifications.slice(0, 4).map((notif) => (
                <div key={notif.id} className="p-4 flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-[#101B2D]">
                      {notif.title}
                    </p>
                    <p className="text-xs leading-relaxed text-[#64748B]">
                      {notif.message}
                    </p>
                    <p className="font-mono text-[11px] text-slate-400">
                      {notif.timestamp}
                    </p>
                  </div>
                  {!notif.read && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => onMarkRead(notif.id)}
                    >
                      {tLabel('Mark Read')}
                    </Button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
