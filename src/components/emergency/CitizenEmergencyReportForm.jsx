import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  AlertOctagon,
  AlertTriangle,
  Ban,
  CameraOff,
  Car,
  CheckCircle2,
  Clock,
  Crosshair,
  FileCheck2,
  Flame,
  HeartPulse,
  Info,
  Loader2,
  MapPin,
  PhoneCall,
  RefreshCw,
  ShieldAlert,
  Siren,
  UserCheck,
  Waves,
  Wrench,
} from 'lucide-react'
import {
  CITIZEN_EMERGENCY_CATEGORIES,
  CITIZEN_EMERGENCY_CATEGORY_MAP,
  CITIZEN_EMERGENCY_SAFETY_NOTICE,
  computeTrustedEmergencyPriority,
  EMERGENCY_STATUS_LABELS,
  OFFICIAL_EMERGENCY_HELPLINES,
  validateCitizenSosInput,
} from '../../constants/emergencyConstants'
import { emergencyDataService } from '../../services/providers/firebase/emergencyDataService'
import { emergencyNotificationService } from '../../services/emergencyNotificationService'
import { evidenceStorageService } from '../../services/evidenceStorageService'
import { requestCurrentLocation } from '../../utils/geolocationHelper'
import { Alert } from '../ui/Alert'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { PageHeader } from '../ui/PageHeader'
import { EmergencyPriorityBadge } from './EmergencyPriorityBadge'

const CATEGORY_ICONS = {
  Car,
  HeartPulse,
  Flame,
  Waves,
  Ban,
  Wrench,
  Siren,
  AlertCircle,
}

function getCurrentLocalDateTimeInput() {
  const now = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(
    now.getHours()
  )}:${pad(now.getMinutes())}`
}

function createDraftIdempotencyKey(uid = 'cit') {
  const rand = Math.random().toString(36).slice(2, 10).toUpperCase()
  return `SOS-${String(uid).slice(0, 12)}-${Date.now()}-${rand}`
}

/**
 * Step 3: Dedicated Citizen Emergency SOS & Reporting Form.
 *
 * Reuses Step 2 Firestore collections (emergencyIncidents, emergencyReports,
 * emergencyAuditLogs) via atomic submission in emergencyDataService.
 */
export function CitizenEmergencyReportForm({
  user,
  onSubmitted,
  onViewMyReports,
  onBackToOverview,
}) {
  const [selectedCategory, setSelectedCategory] = useState('')
  const [additionalDetails, setAdditionalDetails] = useState({})
  const [description, setDescription] = useState('')
  const [address, setAddress] = useState('')
  const [latitude, setLatitude] = useState('')
  const [longitude, setLongitude] = useState('')
  const [locationSource, setLocationSource] = useState('manual')
  const [locationAccuracyMeters, setLocationAccuracyMeters] = useState(null)
  const [incidentOccurredAt, setIncidentOccurredAt] = useState(getCurrentLocalDateTimeInput)

  const [geoLoading, setGeoLoading] = useState(false)
  const [geoMessage, setGeoMessage] = useState(null) // { type: 'success'|'warning'|'error', text }

  const [fieldErrors, setFieldErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [confirmation, setConfirmation] = useState(null)

  const submittingLockRef = useRef(false)
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    createDraftIdempotencyKey(user?.uid || user?.id)
  )

  const storageProvider = useMemo(
    () => evidenceStorageService.getActiveStorageProvider(),
    []
  )
  const storagePolicyNotice = useMemo(
    () => evidenceStorageService.getStoragePolicyNotice(),
    []
  )

  const activeCategoryConfig = selectedCategory
    ? CITIZEN_EMERGENCY_CATEGORY_MAP[selectedCategory]
    : null

  const [informSending, setInformSending] = useState(false)
  const [informFeedback, setInformFeedback] = useState(null)
  const [informCooldownSec, setInformCooldownSec] = useState(0)

  useEffect(() => {
    if (informCooldownSec <= 0) return undefined
    const timer = window.setTimeout(() => {
      setInformCooldownSec((s) => Math.max(0, s - 1))
    }, 1000)
    return () => window.clearTimeout(timer)
  }, [informCooldownSec])

  const handleInformOfficerNow = async () => {
    const uid = user?.uid || user?.id
    if (!uid || informSending || informCooldownSec > 0) {
      if (!uid) {
        setInformFeedback({
          type: 'error',
          text: 'Authenticated Citizen session required to alert officers.',
        })
      }
      return
    }
    setInformSending(true)
    setInformFeedback(null)
    const res = await emergencyNotificationService.sendOfficerEmergencyBroadcast({
      citizenUid: uid,
      category: activeCategoryConfig?.label || 'Citizen Urgent Alert',
      priority: 'Critical',
      locationLabel: address.trim(),
      latitude: latitude.trim() ? Number(latitude) : null,
      longitude: longitude.trim() ? Number(longitude) : null,
    })
    setInformSending(false)
    if (res.success) {
      setInformCooldownSec(15)
      setInformFeedback({
        type: 'success',
        text: `Urgent beep alert sent to all Traffic Officers & Command Center (${res.data?.alertId}).`,
      })
    } else {
      setInformFeedback({
        type: 'error',
        text: res.error || 'Could not send quick officer alert. Please call 112 or submit the form below.',
      })
    }
  }

  const trustedPriority = useMemo(() => {
    if (!selectedCategory) return null
    return computeTrustedEmergencyPriority(selectedCategory, additionalDetails)
  }, [selectedCategory, additionalDetails])

  const handleSelectCategory = (categoryKey) => {
    setSelectedCategory(categoryKey)
    setAdditionalDetails({})
    setFieldErrors((prev) => ({ ...prev, incidentType: undefined }))
    setSubmitError('')
  }

  const handleDetectGps = async () => {
    setGeoLoading(true)
    setGeoMessage(null)
    setFieldErrors((prev) => ({ ...prev, coordinates: undefined }))

    const result = await requestCurrentLocation()
    setGeoLoading(false)
    if (!result.success) {
      setLocationSource('manual')
      setGeoMessage({
        type: 'error',
        text: result.error,
      })
      return
    }

    setLatitude(String(result.latitude))
    setLongitude(String(result.longitude))
    setLocationAccuracyMeters(result.accuracyMeters)
    setLocationSource('gps')

    if (!address.trim()) {
      setAddress(`GPS Location (${result.latitude.toFixed(5)}, ${result.longitude.toFixed(5)})`)
    }

    if (result.isInaccurate) {
      setGeoMessage({
        type: 'warning',
        text: result.warning,
      })
    } else {
      setGeoMessage({
        type: 'success',
        text: `GPS location acquired (${result.latitude.toFixed(5)}, ${result.longitude.toFixed(
          5
        )})${result.accuracyMeters !== null ? ` • Accuracy ±${result.accuracyMeters}m` : ''}. Please refine the landmark/address if helpful.`,
      })
    }
  }

  // Automatically attempt GPS location sharing on form mount (optional — never blocks submission)
  useEffect(() => {
    let active = true
    if (typeof navigator === 'undefined' || !navigator.geolocation) return undefined
    setGeoLoading(true)
    requestCurrentLocation()
      .then((result) => {
        if (!active) return
        setGeoLoading(false)
        if (!result.success) return
        setLatitude((prev) => (prev === '' ? String(result.latitude) : prev))
        setLongitude((prev) => (prev === '' ? String(result.longitude) : prev))
        setLocationAccuracyMeters((prev) => (prev === null ? result.accuracyMeters : prev))
        setLocationSource('gps')
        setAddress((prev) =>
          prev.trim()
            ? prev
            : `GPS Location (${result.latitude.toFixed(5)}, ${result.longitude.toFixed(5)})`
        )
        setGeoMessage(
          result.isInaccurate
            ? { type: 'warning', text: result.warning }
            : {
                type: 'success',
                text: `Automatic GPS location shared (${result.latitude.toFixed(
                  5
                )}, ${result.longitude.toFixed(5)})${
                  result.accuracyMeters !== null ? ` • Accuracy ±${result.accuracyMeters}m` : ''
                }.`,
              }
        )
      })
      .catch(() => {
        if (active) setGeoLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const handleManualCoordChange = (setter) => (e) => {
    setter(e.target.value)
    setLocationSource('manual')
    setLocationAccuracyMeters(null)
    setFieldErrors((prev) => ({ ...prev, coordinates: undefined }))
  }

  const handleResetForNewReport = () => {
    setConfirmation(null)
    setSelectedCategory('')
    setAdditionalDetails({})
    setDescription('')
    setAddress('')
    setLatitude('')
    setLongitude('')
    setLocationSource('manual')
    setLocationAccuracyMeters(null)
    setIncidentOccurredAt(getCurrentLocalDateTimeInput())
    setGeoMessage(null)
    setFieldErrors({})
    setSubmitError('')
    setIdempotencyKey(createDraftIdempotencyKey(user?.uid || user?.id))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (submittingLockRef.current || isSubmitting) return

    const payload = {
      incidentType: selectedCategory,
      description,
      address,
      latitude: latitude === '' ? null : Number(latitude),
      longitude: longitude === '' ? null : Number(longitude),
      locationSource,
      locationAccuracyMeters,
      incidentOccurredAt,
      additionalDetails,
      imageReferences: [],
    }

    const validation = validateCitizenSosInput(payload)
    if (!validation.valid) {
      setFieldErrors(validation.errors)
      setSubmitError('Please fix the highlighted fields before submitting your emergency report.')
      return
    }

    submittingLockRef.current = true
    setIsSubmitting(true)
    setFieldErrors({})
    setSubmitError('')

    const result = await emergencyDataService.submitCitizenEmergencySos(payload, user, {
      idempotencyKey,
    })

    submittingLockRef.current = false
    setIsSubmitting(false)

    if (!result.success) {
      if (result.fieldErrors) setFieldErrors(result.fieldErrors)
      setSubmitError(result.error || 'Could not submit emergency report. Please retry.')
      return
    }

    setConfirmation(result.data)
    if (onSubmitted) onSubmitted(result.data)
  }

  // ---------------------------------------------------------------------------
  // Submission Confirmation Screen (only rendered after Firestore commit succeeds)
  // ---------------------------------------------------------------------------
  if (confirmation) {
    return (
      <div className="space-y-6 max-w-3xl">
        <PageHeader
          eyebrow="Emergency SOS Submitted"
          title="Emergency Report Confirmed"
          description="Your emergency report has been securely recorded in Firestore and linked to an initial Master Incident."
          badges={<Badge variant="emerald">Saved to Database</Badge>}
        />

        <div className="rounded-2xl border-2 border-emerald-200 bg-white p-6 shadow-sm space-y-5">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-bold text-[#101B2D]">
                Emergency Confirmation — Status:{' '}
                {EMERGENCY_STATUS_LABELS[confirmation.status] || confirmation.status}
              </h2>
              <p className="text-xs leading-relaxed text-slate-600">
                Keep these reference IDs to track official review and status updates under{' '}
                <strong>My Emergency Reports</strong>.
              </p>
            </div>
          </div>

          <dl className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2 text-xs">
            <div>
              <dt className="font-medium text-slate-500">Unique Report ID</dt>
              <dd className="mt-1 font-mono text-sm font-bold text-[#101B2D]">
                {confirmation.reportId}
              </dd>
            </div>
            <div>
              <dt className="font-medium text-slate-500">Master Incident ID</dt>
              <dd className="mt-1 font-mono text-sm font-bold text-[#101B2D]">
                {confirmation.incidentId}
              </dd>
            </div>
            <div>
              <dt className="font-medium text-slate-500">Emergency Category</dt>
              <dd className="mt-1 font-semibold text-slate-800 flex items-center gap-2 flex-wrap">
                <span>{confirmation.incidentType}</span>
                <EmergencyPriorityBadge priority={confirmation.priority} showLevel />
              </dd>
            </div>
            <div>
              <dt className="font-medium text-slate-500">Current Status</dt>
              <dd className="mt-1">
                <Badge variant="amber">
                  {EMERGENCY_STATUS_LABELS[confirmation.status] || confirmation.status}
                </Badge>
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="font-medium text-slate-500">Submitted Location</dt>
              <dd className="mt-1 font-medium text-slate-800">
                {confirmation.address}
                <span className="block font-mono text-[11px] text-slate-500 mt-0.5">
                  Lat {confirmation.latitude.toFixed(6)}, Lng {confirmation.longitude.toFixed(6)} (
                  {confirmation.locationSource === 'gps' ? 'GPS Detected' : 'Manual Entry'}
                  {confirmation.locationAccuracyMeters !== null
                    ? ` • ±${confirmation.locationAccuracyMeters}m`
                    : ''}
                  )
                </span>
              </dd>
            </div>
            <div>
              <dt className="font-medium text-slate-500">Submission Time</dt>
              <dd className="mt-1 font-mono text-slate-700">
                {new Date(confirmation.submittedAtIso).toLocaleString()}
              </dd>
            </div>
            <div>
              <dt className="font-medium text-slate-500">Audit Reference</dt>
              <dd className="mt-1 font-mono text-slate-600">{confirmation.logId}</dd>
            </div>
          </dl>

          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 space-y-2 text-xs text-amber-950">
            <p className="font-bold flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4 text-amber-700" aria-hidden="true" />
              Next Steps &amp; Safety Reminder
            </p>
            <ul className="list-disc pl-5 space-y-1 leading-relaxed">
              <li>
                Your report is currently <strong>Reported</strong> and awaiting Traffic Command
                review. No emergency response team is dispatched until an authorized officer
                assignment is accepted.
              </li>
              <li>
                If anyone is in immediate danger, call official emergency services directly:{' '}
                <a href="tel:112" className="font-bold text-red-800 underline hover:text-red-900">
                  112
                </a>{' '}
                (National),{' '}
                <a href="tel:100" className="font-bold text-red-800 underline hover:text-red-900">
                  100
                </a>{' '}
                (Police),{' '}
                <a href="tel:108" className="font-bold text-red-800 underline hover:text-red-900">
                  108
                </a>{' '}
                (Ambulance), or{' '}
                <a href="tel:101" className="font-bold text-red-800 underline hover:text-red-900">
                  101
                </a>{' '}
                (Fire).
              </li>
              <li>
                Move to a safe location away from live traffic while awaiting assistance.
              </li>
            </ul>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            {onViewMyReports && (
              <Button variant="primary" size="sm" onClick={onViewMyReports}>
                <FileCheck2 className="h-4 w-4" aria-hidden="true" />
                View My Emergency Reports
              </Button>
            )}
            <Button variant="secondary" size="sm" onClick={handleResetForNewReport}>
              Submit Another Emergency Report
            </Button>
            {onBackToOverview && (
              <Button variant="ghost" size="sm" onClick={onBackToOverview}>
                Back to Citizen Overview
              </Button>
            )}
          </div>
        </div>
      </div>
    )
  }

  // ---------------------------------------------------------------------------
  // Emergency Reporting Form
  // ---------------------------------------------------------------------------
  return (
    <div className="space-y-6 max-w-4xl">
      <PageHeader
        eyebrow="Citizen Emergency SOS"
        title="Report an Emergency"
        description="Submit a structured emergency report to Traffic Command. Each submission creates a unique Report ID and initial Master Incident."
        badges={<Badge variant="red">Emergency Intake</Badge>}
        actions={
          onViewMyReports && (
            <Button variant="secondary" size="sm" onClick={onViewMyReports}>
              My Emergency Reports
            </Button>
          )
        }
      />

      {/* Safety Notice & Direct Helplines */}
      <div className="rounded-xl border border-red-200 bg-red-50/80 p-4 space-y-3">
        <div className="flex items-start gap-3">
          <ShieldAlert className="h-5 w-5 shrink-0 text-red-700 mt-0.5" aria-hidden="true" />
          <div className="space-y-1 text-xs leading-relaxed text-red-900">
            <p className="font-bold">Important Emergency Safety Disclosure</p>
            <p>{CITIZEN_EMERGENCY_SAFETY_NOTICE}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-900 mr-1">
            <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
            Call directly:
          </span>
          {OFFICIAL_EMERGENCY_HELPLINES.map((h) => (
            <a
              key={h.number}
              href={`tel:${h.number}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-800 hover:bg-red-100/70 transition-colors"
            >
              <span>{h.label}</span>
              <span className="font-mono font-bold">{h.number}</span>
            </a>
          ))}
          <button
            type="button"
            onClick={handleInformOfficerNow}
            disabled={informSending || informCooldownSec > 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-red-700 disabled:opacity-60 transition-colors cursor-pointer"
          >
            {informSending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Siren className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>
              {informSending
                ? 'Alerting Officers...'
                : informCooldownSec > 0
                  ? `Alert Sent (${informCooldownSec}s)`
                  : 'Inform Officer (SOS Beep Alert)'}
            </span>
          </button>
        </div>
        {informFeedback && (
          <div
            className={`rounded-lg border px-3 py-2 text-xs font-medium ${
              informFeedback.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-red-300 bg-white text-red-800'
            }`}
          >
            {informFeedback.text}
          </div>
        )}
      </div>

      {submitError && (
        <Alert variant="error" title="Submission Could Not Be Completed">
          <div className="space-y-2">
            <p>{submitError}</p>
            <p className="text-[11px] opacity-90">
              Your form details have been preserved. Fix any errors or retry below.
            </p>
          </div>
        </Alert>
      )}

      <form onSubmit={handleSubmit} className="space-y-6" noValidate>
        {/* 1. Emergency Category Selection */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#101B2D]">
                1. Select Emergency Category *
              </h2>
              <p className="text-xs text-slate-500">
                Priority is assigned automatically by trusted system rules based on category
                and severity details.
              </p>
            </div>
            {trustedPriority && (
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-medium text-slate-500">
                  System Priority:
                </span>
                <EmergencyPriorityBadge priority={trustedPriority} showLevel />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {CITIZEN_EMERGENCY_CATEGORIES.map((cat) => {
              const Icon = CATEGORY_ICONS[cat.iconName] || AlertCircle
              const isSelected = selectedCategory === cat.key
              return (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => handleSelectCategory(cat.key)}
                  aria-pressed={isSelected}
                  className={`flex flex-col items-start gap-2 rounded-xl border p-3.5 text-left transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#101B2D] ${
                    isSelected
                      ? 'border-red-500 bg-red-50/70 ring-2 ring-red-500/20 shadow-sm'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <div
                      className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                        isSelected
                          ? 'bg-red-600 text-white'
                          : 'bg-slate-100 text-[#101B2D]'
                      }`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <EmergencyPriorityBadge priority={cat.defaultPriority} />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-[#101B2D]">{cat.label}</p>
                    <p className="mt-0.5 text-[11px] leading-snug text-slate-600">
                      {cat.description}
                    </p>
                  </div>
                </button>
              )
            })}
          </div>
          {fieldErrors.incidentType && (
            <p className="text-xs font-medium text-red-700" role="alert">
              {fieldErrors.incidentType}
            </p>
          )}

          {/* Category-Specific Additional Fields */}
          {activeCategoryConfig?.additionalFields?.length > 0 && (
            <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-4 space-y-3">
              <p className="text-xs font-semibold text-[#101B2D]">
                Additional Details for {activeCategoryConfig.label}
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {activeCategoryConfig.additionalFields.map((field) => (
                  <div key={field.key} className="space-y-1">
                    <label
                      htmlFor={`sos-extra-${field.key}`}
                      className="block text-xs font-medium text-slate-700"
                    >
                      {field.label}
                    </label>
                    {field.type === 'select' ? (
                      <select
                        id={`sos-extra-${field.key}`}
                        value={additionalDetails[field.key] || ''}
                        onChange={(e) =>
                          setAdditionalDetails((prev) => ({
                            ...prev,
                            [field.key]: e.target.value,
                          }))
                        }
                        className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-800 focus:border-[#101B2D] focus:outline-none"
                      >
                        <option value="">Select an option (optional)</option>
                        {field.options.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        id={`sos-extra-${field.key}`}
                        type="text"
                        value={additionalDetails[field.key] || ''}
                        onChange={(e) =>
                          setAdditionalDetails((prev) => ({
                            ...prev,
                            [field.key]: e.target.value,
                          }))
                        }
                        placeholder={field.placeholder || ''}
                        className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-800 focus:border-[#101B2D] focus:outline-none"
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* 2. Incident Location & Automatic GPS Detection */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-[#101B2D] flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-red-600" aria-hidden="true" />
                2. Incident Location &amp; GPS Coordinates *
              </h2>
              <p className="text-xs text-slate-500">
                Use GPS detection with your permission, or enter the location and coordinates
                manually. Coordinates are never fabricated.
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleDetectGps}
              disabled={geoLoading}
            >
              {geoLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Crosshair className="h-3.5 w-3.5 text-red-600" aria-hidden="true" />
              )}
              {geoLoading ? 'Detecting GPS...' : 'Detect My GPS Location'}
            </Button>
          </div>

          {geoMessage && (
            <Alert
              variant={
                geoMessage.type === 'success'
                  ? 'success'
                  : geoMessage.type === 'warning'
                    ? 'warning'
                    : 'error'
              }
              title={
                geoMessage.type === 'success'
                  ? 'GPS Coordinates Acquired'
                  : geoMessage.type === 'warning'
                    ? 'Low GPS Accuracy Warning'
                    : 'Manual Location Entry Required'
              }
            >
              {geoMessage.text}
            </Alert>
          )}

          <div className="space-y-3">
            <div>
              <label
                htmlFor="sos-location-address"
                className="block text-xs font-semibold text-[#17243A] mb-1"
              >
                Incident Location / Landmark *
              </label>
              <input
                id="sos-location-address"
                type="text"
                required
                value={address}
                onChange={(e) => {
                  setAddress(e.target.value)
                  setFieldErrors((prev) => ({ ...prev, address: undefined }))
                }}
                placeholder="e.g., Park Street Crossing near Metro Gate 2, Kolkata"
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-[#101B2D] focus:outline-none"
              />
              {fieldErrors.address && (
                <p className="mt-1 text-xs font-medium text-red-700" role="alert">
                  {fieldErrors.address}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="sos-latitude"
                  className="block text-xs font-semibold text-[#17243A] mb-1"
                >
                  Latitude <span className="font-normal text-slate-400">(Optional)</span>
                </label>
                <input
                  id="sos-latitude"
                  type="number"
                  step="any"
                  value={latitude}
                  onChange={handleManualCoordChange(setLatitude)}
                  placeholder="Auto-detected or optional"
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 focus:border-[#101B2D] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="sos-longitude"
                  className="block text-xs font-semibold text-[#17243A] mb-1"
                >
                  Longitude <span className="font-normal text-slate-400">(Optional)</span>
                </label>
                <input
                  id="sos-longitude"
                  type="number"
                  step="any"
                  value={longitude}
                  onChange={handleManualCoordChange(setLongitude)}
                  placeholder="e.g., 88.352600"
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 focus:border-[#101B2D] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="sos-accuracy-display"
                  className="block text-xs font-semibold text-[#17243A] mb-1"
                >
                  Location Source &amp; Accuracy
                </label>
                <div
                  id="sos-accuracy-display"
                  className="flex h-10 items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-700"
                >
                  <span className="font-medium">
                    {locationSource === 'gps' ? 'GPS' : 'Manual'}
                  </span>
                  <span className="font-mono text-[11px] text-slate-500">
                    {locationAccuracyMeters !== null ? `±${locationAccuracyMeters}m` : 'N/A'}
                  </span>
                </div>
              </div>
            </div>
            {fieldErrors.coordinates && (
              <p className="text-xs font-medium text-red-700" role="alert">
                {fieldErrors.coordinates}
              </p>
            )}
          </div>
        </section>

        {/* 3. Incident Description & Date/Time */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <h2 className="text-sm font-bold text-[#101B2D]">
            3. Incident Description &amp; Time *
          </h2>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label
                htmlFor="sos-description"
                className="block text-xs font-semibold text-[#17243A]"
              >
                What happened? (Minimum 10 characters) *
              </label>
              <span className="font-mono text-[11px] text-slate-400">
                {description.trim().length}/1500
              </span>
            </div>
            <textarea
              id="sos-description"
              rows={4}
              required
              minLength={10}
              maxLength={1500}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value)
                setFieldErrors((prev) => ({ ...prev, description: undefined }))
              }}
              placeholder="Describe the emergency clearly: landmarks, lanes affected, immediate hazards, or visible injuries..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-xs text-slate-900 focus:border-[#101B2D] focus:outline-none"
            />
            {fieldErrors.description && (
              <p className="mt-1 text-xs font-medium text-red-700" role="alert">
                {fieldErrors.description}
              </p>
            )}
          </div>

          <div className="max-w-xs">
            <label
              htmlFor="sos-incident-datetime"
              className="block text-xs font-semibold text-[#17243A] mb-1 flex items-center gap-1.5"
            >
              <Clock className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              Incident Date &amp; Time
            </label>
            <input
              id="sos-incident-datetime"
              type="datetime-local"
              value={incidentOccurredAt}
              onChange={(e) => setIncidentOccurredAt(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 focus:border-[#101B2D] focus:outline-none"
            />
          </div>
        </section>

        {/* 4. Citizen Contact Information (Reused from Authenticated Profile) */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#101B2D] flex items-center gap-1.5">
              <UserCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              4. Citizen Contact Information (Authenticated Profile)
            </h2>
            <Badge variant="emerald">Verified Session</Badge>
          </div>
          <dl className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 sm:grid-cols-3 text-xs">
            <div>
              <dt className="text-slate-500">Full Name</dt>
              <dd className="mt-0.5 font-semibold text-[#101B2D]">
                {user?.fullName || user?.name || 'Authenticated Citizen'}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Email</dt>
              <dd className="mt-0.5 font-medium text-slate-800 break-all">
                {user?.email || 'Not provided'}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Phone</dt>
              <dd className="mt-0.5 font-medium text-slate-800">
                {user?.phone || 'Not provided in profile'}
              </dd>
            </div>
          </dl>
          <p className="text-[11px] text-slate-500">
            Your report is automatically bound to your authenticated Firebase Citizen account
            and cannot be submitted under another user&apos;s identity.
          </p>
        </section>

        {/* 5. Optional Image Evidence (Honest Spark Storage Disclosure) */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#101B2D] flex items-center gap-1.5">
              <CameraOff className="h-4 w-4 text-slate-500" aria-hidden="true" />
              5. Image Evidence (Optional)
            </h2>
            <Badge variant="neutral">{storageProvider.label}</Badge>
          </div>
          {storageProvider.permanentUploadSupported ? (
            <p className="text-xs text-slate-600">{storagePolicyNotice}</p>
          ) : (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 flex items-start gap-2.5 text-xs text-slate-700">
              <Info className="h-4 w-4 shrink-0 text-slate-500 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-semibold text-[#101B2D]">
                  Persistent Image Upload Unavailable on Firebase Spark Plan
                </p>
                <p className="leading-relaxed text-slate-600">
                  Cloud file storage is not enabled in this free-tier deployment, so image
                  uploads are intentionally disabled rather than pretending files were saved.
                  Please describe visual details clearly in the Incident Description above.
                </p>
              </div>
            </div>
          )}
        </section>

        {/* Submit Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-600">
            Submitting logs a new Report ID and Master Incident in Firestore with status{' '}
            <strong className="text-[#101B2D]">Reported</strong>.
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            {onBackToOverview && (
              <Button
                type="button"
                variant="secondary"
                size="md"
                onClick={onBackToOverview}
                disabled={isSubmitting}
              >
                Cancel
              </Button>
            )}
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-red-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-red-700 disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 transition-colors cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Submitting Emergency Report...
                </>
              ) : submitError ? (
                <>
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  Retry Emergency Submission
                </>
              ) : (
                <>
                  <AlertOctagon className="h-4 w-4" aria-hidden="true" />
                  Submit Emergency Report
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  )
}
