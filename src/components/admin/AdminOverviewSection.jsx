import { useEffect, useState } from 'react'
import {
  Activity,
  Ambulance,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BarChart3,
  Box,
  Car,
  Clock,
  CreditCard,
  Eye,
  FileText,
  Map as MapIcon,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  TrafficCone,
  Users,
} from 'lucide-react'
import { useLanguage } from '../../context/useLanguage'
import { ChallanStatusOverview } from '../dashboard/ChallanStatusOverview'
import { DataTable } from '../dashboard/DataTable'
import { StatusBadge } from '../dashboard/StatusBadge'
import { ViolationTrendChart } from '../dashboard/ViolationTrendChart'
import { Alert } from '../ui/Alert'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { ErrorState } from '../ui/ErrorState'
import { PageHeader } from '../ui/PageHeader'
import { SkeletonTable } from '../ui/Skeleton'

const WIDGET_LAYOUT_STORAGE_KEY = 'smarttraffic.adminOverviewWidgets.v1'

const DEFAULT_WIDGETS = [
  { id: 'quickActions', label: 'Quick Actions Bar', visible: true },
  { id: 'kpiStrip', label: 'Executive Command KPIs', visible: true },
  { id: 'analyticsCharts', label: 'Violation Trends & Challan Status', visible: true },
  { id: 'activityStream', label: 'Recent Violations & System Activity', visible: true },
]

function loadWidgetPreferences() {
  try {
    const raw = localStorage.getItem(WIDGET_LAYOUT_STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : null
    if (Array.isArray(parsed) && parsed.length === DEFAULT_WIDGETS.length) {
      return parsed
    }
  } catch {
    // ignore
  }
  return DEFAULT_WIDGETS
}

/**
 * Admin Command Center Overview:
 * Features live command clock, customizable & reorderable dashboard widgets
 * (persisted in localStorage with one-click Restore Defaults), KPI row,
 * Quick Actions bar, violation & challan visual analytics, and live audit stream.
 */
export function AdminOverviewSection({
  overviewData,
  loading,
  error,
  onRetry,
  onNavigate,
  onInspectViolation,
}) {
  const [clockLabel, setClockLabel] = useState(() =>
    new Date().toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    })
  )
  const [widgets, setWidgets] = useState(loadWidgetPreferences)
  const [customizing, setCustomizing] = useState(false)

  useEffect(() => {
    const timer = window.setInterval(() => {
      setClockLabel(
        new Date().toLocaleString('en-IN', {
          dateStyle: 'medium',
          timeStyle: 'short',
        })
      )
    }, 30000)
    return () => window.clearInterval(timer)
  }, [])

  const saveWidgets = (nextWidgets) => {
    setWidgets(nextWidgets)
    try {
      localStorage.setItem(WIDGET_LAYOUT_STORAGE_KEY, JSON.stringify(nextWidgets))
    } catch {
      // ignore
    }
  }

  const toggleWidget = (id) => {
    saveWidgets(
      widgets.map((w) => (w.id === id ? { ...w, visible: !w.visible } : w))
    )
  }

  const moveWidget = (index, direction) => {
    const targetIndex = index + direction
    if (targetIndex < 0 || targetIndex >= widgets.length) return
    const copy = [...widgets]
    const [moved] = copy.splice(index, 1)
    copy.splice(targetIndex, 0, moved)
    saveWidgets(copy)
  }

  const resetWidgets = () => {
    saveWidgets(DEFAULT_WIDGETS)
  }

  const { tLabel, formatCurrency, formatNumber } = useLanguage()
  if (!overviewData && loading) {
    return <SkeletonTable rows={6} />
  }
  if (error || !overviewData) {
    return (
      <ErrorState
        title="Unable to Load Admin Command Center"
        message={error || 'Administrative overview records are unavailable.'}
        onRetry={onRetry}
      />
    )
  }

  const {
    metrics,
    violationTrends,
    challanStatusOverview,
    recentViolations,
    recentActivities,
    dataCoverage,
  } = overviewData

  const commandMetrics = [
    {
      label: 'Citizens & Officers',
      value: `${metrics.totalCitizens ?? metrics.totalUsers} / ${metrics.totalOfficers ?? 0}`,
      detail: `${metrics.totalUsers} active directory accounts`,
      icon: Users,
      accentClass: 'bg-[#101B32] text-[#F4F8FF]',
      onClick: () => onNavigate('/dashboard/admin/users'),
    },
    {
      label: 'Vehicle Registry',
      value: metrics.totalVehicles,
      detail: `${metrics.pendingVehiclesCount ?? 0} pending approvals`,
      icon: Car,
      accentClass: 'bg-[#F5F7FB] text-[#101B32] border border-[#DDE5F0]',
      onClick: () => onNavigate('/dashboard/admin/vehicles'),
    },
    {
      label: 'Pending Violation Reviews',
      value: metrics.pendingApprovals,
      detail: `${metrics.totalViolations} violations • ${metrics.activeIncidentsCount ?? 0} active incidents`,
      icon: Clock,
      accentClass: 'bg-[#FEF3D9] text-[#8F5A00] border border-[#FFB547]/45',
      onClick: () => onNavigate('/dashboard/admin/violations'),
    },
    {
      label: 'Challans & Collection',
      value: formatCurrency(metrics.totalFineCollection),
      detail: `${formatNumber(metrics.challansIssued)} E-Challans • ${formatNumber(metrics.totalJunctionsCount ?? 0)} junctions`,
      icon: CreditCard,
      accentClass: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
      onClick: () => onNavigate('/dashboard/admin/payments'),
    },
  ]

  const quickActions = [
    { label: '3D Digital Twin', to: '/dashboard/admin/digital-twin', icon: Box },
    { label: 'Review Vehicles', to: '/dashboard/admin/vehicles', icon: Car },
    { label: 'Review Violations', to: '/dashboard/admin/violations', icon: ShieldAlert },
    { label: 'Manage Officers', to: '/dashboard/admin/officers', icon: Users },
    { label: 'Report Studio', to: '/dashboard/admin/reports', icon: BarChart3 },
  ]

  if (metrics.supportsMobilityOps) {
    quickActions.splice(
      2,
      0,
      { label: 'Manage Incidents', to: '/dashboard/admin/incidents', icon: Activity },
      { label: 'View Live Traffic', to: '/dashboard/admin/traffic-map', icon: MapIcon },
      { label: 'Signal Simulator', to: '/dashboard/admin/signal-simulator', icon: TrafficCone },
      { label: 'Emergency Ops', to: '/dashboard/admin/emergency', icon: Ambulance }
    )
  }

  const renderWidget = (widgetId) => {
    if (widgetId === 'quickActions') {
      return (
        <div
          key="quickActions"
          className="flex flex-wrap items-center gap-2 rounded-xl border border-[#DDE5F0] bg-white px-4 py-3"
        >
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#74839A] mr-1">
            {tLabel('Quick Actions:')}
          </span>
          {quickActions.map((qa) => {
            const QIcon = qa.icon
            return (
              <Button
                key={qa.to}
                variant="secondary"
                size="sm"
                onClick={() => onNavigate(qa.to)}
              >
                <QIcon className="h-3.5 w-3.5 text-[#182A46]" aria-hidden="true" />
                {tLabel(qa.label)}
              </Button>
            )
          })}
        </div>
      )
    }

    if (widgetId === 'kpiStrip') {
      return (
        <div
          key="kpiStrip"
          className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-2xs"
        >
          <div className="grid grid-cols-1 divide-y divide-[#E2E8F0] sm:grid-cols-2 sm:divide-y-0 sm:divide-x xl:grid-cols-4">
            {commandMetrics.map((item) => {
              const Icon = item.icon
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={item.onClick}
                  className="flex items-center justify-between gap-4 p-5 text-left transition-colors hover:bg-[#F5F7FA]/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#101B2D] cursor-pointer"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] truncate">
                      {tLabel(item.label)}
                    </p>
                    <p className="text-2xl font-bold tracking-tight text-[#101B2D]">
                      {item.value}
                    </p>
                    <p className="text-xs text-[#64748B] truncate">{item.detail}</p>
                  </div>
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${item.accentClass}`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      )
    }

    if (widgetId === 'analyticsCharts') {
      return (
        <div
          key="analyticsCharts"
          className="grid grid-cols-1 gap-6 lg:grid-cols-12"
        >
          <div className="lg:col-span-7">
            <ViolationTrendChart data={violationTrends} />
          </div>
          <div className="lg:col-span-5 flex flex-col gap-5">
            <ChallanStatusOverview statusCounts={challanStatusOverview} />
            <div className="flex-1 rounded-xl border border-[#E2E8F0] bg-white p-5 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                    {tLabel('Queue Attention')}
                  </p>
                  <h3 className="text-base font-semibold text-[#101B2D]">
                    {metrics.pendingApprovals} Violations Awaiting Action
                  </h3>
                  <p className="text-xs leading-relaxed text-[#64748B]">
                    Assign unassigned captures to independent Traffic Officers to keep
                    review turnarounds predictable.
                  </p>
                </div>
                <Badge variant={metrics.pendingApprovals > 0 ? 'amber' : 'emerald'}>
                  {metrics.pendingApprovals > 0 ? 'Action Needed' : 'Cleared'}
                </Badge>
              </div>
              <div className="flex flex-wrap gap-2 border-t border-[#E2E8F0] pt-3.5">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => onNavigate('/dashboard/admin/violations')}
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-[#F5A623]" aria-hidden="true" />
                  {tLabel('Open Violation Queue')}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onNavigate('/dashboard/admin/officers')}
                >
                  {tLabel('Officer Roster')}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onNavigate('/dashboard/admin/challans')}
                >
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  {tLabel('Audit Challans')}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )
    }

    return (
      <div
        key="activityStream"
        className="grid grid-cols-1 gap-6 xl:grid-cols-12"
      >
        <div className="xl:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#101B2D]">
                {tLabel('Recent Violations')}
              </h2>
              <p className="text-xs text-[#64748B]">
                Latest flagged captures routed across enforcement zones
              </p>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onNavigate('/dashboard/admin/violations')}
            >
              {tLabel('View All')}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </div>
          <DataTable
            rows={recentViolations}
            paginate={false}
            onRowClick={(row) => onInspectViolation?.(row)}
            columns={[
              {
                key: 'id',
                label: 'Violation ID',
                render: (row) => (
                  <span className="font-mono text-xs font-semibold text-[#101B2D]">
                    {row.id || row.violationId}
                  </span>
                ),
              },
              {
                key: 'registrationNumber',
                label: 'Vehicle',
                render: (row) => (
                  <span className="font-mono text-xs">{row.registrationNumber}</span>
                ),
              },
              { key: 'violationType', label: 'Offense' },
              {
                key: 'reviewStatus',
                label: 'Status',
                render: (row) => <StatusBadge status={row.reviewStatus} />,
              },
              {
                key: 'actions',
                label: 'Evidence',
                render: (row) => (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation()
                      onInspectViolation?.(row)
                    }}
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    {tLabel('Inspect')}
                  </Button>
                ),
              },
            ]}
          />
        </div>

        <div className="xl:col-span-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#101B2D]">
                {tLabel('Recent System Activity')}
              </h2>
              <p className="text-xs text-[#64748B]">
                Latest recorded administrative &amp; enforcement transitions
              </p>
            </div>
          </div>
          <div className="rounded-xl border border-[#E2E8F0] bg-white divide-y divide-[#E2E8F0] shadow-2xs">
            {recentActivities.length === 0 ? (
              <p className="p-8 text-center text-xs text-[#64748B]">
                No recent system activities logged.
              </p>
            ) : (
              recentActivities.map((act) => (
                <div key={act.id} className="p-4 flex items-start gap-3">
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F5F7FA] border border-[#E2E8F0] text-[#101B2D]">
                    <Activity className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#101B2D] truncate">
                        {act.actor}
                      </p>
                      <span className="font-mono text-[10px] text-[#64748B] shrink-0">
                        {act.category}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-[#64748B]">
                      {act.action}
                    </p>
                    <p className="text-[11px] font-mono text-slate-400">
                      {act.timestamp}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Urban Mobility Operations Command"
        title="Admin Command Center"
        description="Unified oversight across citizens, vehicles, violation queues, E-Challans, incidents, junctions, and Firestore analytics."
        badges={
          <>
            <Badge variant="green">LIVE FIRESTORE</Badge>
            <Badge variant="navy">{clockLabel}</Badge>
          </>
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setCustomizing((v) => !v)}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              {customizing ? tLabel('Done Customizing') : tLabel('Customize Widgets')}
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => onNavigate('/dashboard/admin/reports')}
            >
              {tLabel('Report Studio')}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </div>
        }
      />

      {/* Customizable Dashboard Widget Drawer */}
      {customizing && (
        <div className="rounded-xl border border-[#20C6D7]/40 bg-white p-4 space-y-3 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#101B2D]">
              Dashboard Widget Layout (Saved Locally)
            </p>
            <Button variant="ghost" size="sm" onClick={resetWidgets}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Restore Defaults
            </Button>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {widgets.map((w, idx) => (
              <div
                key={w.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-[#F5F7FB] px-3 py-2 text-xs"
              >
                <label
                  htmlFor={`widget-toggle-${w.id}`}
                  className="inline-flex items-center gap-2 font-medium text-[#101B2D] cursor-pointer"
                >
                  <input
                    id={`widget-toggle-${w.id}`}
                    name={`widget-${w.id}`}
                    type="checkbox"
                    checked={w.visible}
                    onChange={() => toggleWidget(w.id)}
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  <span>{w.label}</span>
                </label>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveWidget(idx, -1)}
                    aria-label={`Move ${w.label} up`}
                    className="rounded border border-slate-300 bg-white p-1 text-slate-600 disabled:opacity-40 cursor-pointer"
                  >
                    <ArrowUp className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === widgets.length - 1}
                    onClick={() => moveWidget(idx, 1)}
                    aria-label={`Move ${w.label} down`}
                    className="rounded border border-slate-300 bg-white p-1 text-slate-600 disabled:opacity-40 cursor-pointer"
                  >
                    <ArrowDown className="h-3 w-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {dataCoverage?.isPartialSample && (
        <Alert variant="warning" title="Bounded Spark Dataset Notice">
          {dataCoverage.notice}
        </Alert>
      )}

      {/* Two Distinct Administrative Governance Modules (Citizen vs Official Separation) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#087BFF]">
                Module A • Citizen Governance
              </span>
              <h2 className="text-base font-bold text-[#101B2D] mt-0.5">
                Citizen Management
              </h2>
              <p className="text-xs text-[#64748B] mt-1">
                Public portal Citizen accounts, profiles, road complaints, grievances, E-Challans, payments, and activation/suspension controls.
              </p>
            </div>
            <Badge variant="navy">
              {metrics.totalCitizens ?? 0} Citizens
            </Badge>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" size="sm" onClick={() => onNavigate('/dashboard/admin/citizens/directory')}>
              All Registered Citizens
            </Button>
            <Button variant="secondary" size="sm" onClick={() => onNavigate('/dashboard/admin/citizens/complaints')}>
              Complaints
            </Button>
            <Button variant="secondary" size="sm" onClick={() => onNavigate('/dashboard/admin/citizens/grievances')}>
              Grievances
            </Button>
            <Button variant="secondary" size="sm" onClick={() => onNavigate('/dashboard/admin/citizens/status')}>
              Account Status
            </Button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-amber-700">
                Module B • Staff &amp; HR Governance
              </span>
              <h2 className="text-base font-bold text-[#101B2D] mt-0.5">
                Official Management
              </h2>
              <p className="text-xs text-[#64748B] mt-1">
                Employee onboarding (Admin SDK), Employee IDs, RBAC roles, departments, designations, traffic zones, duties, attendance &amp; performance.
              </p>
            </div>
            <Badge variant="amber">
              {metrics.totalOfficers ?? 0} Officials
            </Badge>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" size="sm" onClick={() => onNavigate('/dashboard/admin/officials/onboarding')}>
              Add New Employee
            </Button>
            <Button variant="secondary" size="sm" onClick={() => onNavigate('/dashboard/admin/officials/directory')}>
              All Officials
            </Button>
            <Button variant="secondary" size="sm" onClick={() => onNavigate('/dashboard/admin/officials/duties')}>
              Duty Assignment
            </Button>
            <Button variant="secondary" size="sm" onClick={() => onNavigate('/dashboard/admin/officials/attendance')}>
              Attendance
            </Button>
          </div>
        </div>
      </div>

      {widgets.filter((w) => w.visible).map((w) => renderWidget(w.id))}
    </div>
  )
}
