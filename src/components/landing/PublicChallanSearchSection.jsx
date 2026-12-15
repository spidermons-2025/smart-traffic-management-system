import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  Car,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FileSearch,
  Info,
  Loader2,
  Lock,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import {
  validatePublicRegistrationNumber,
} from '../../utils/publicChallanSanitizer'

const STATUS_BADGE_STYLES = {
  Pending: 'bg-amber-50 text-amber-800 border-amber-200',
  Paid: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'Under Review': 'bg-blue-50 text-blue-700 border-blue-200',
  Cancelled: 'bg-slate-100 text-slate-600 border-slate-200',
}

function formatDateDisplay(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

function formatInr(amount) {
  const num = Number(amount || 0)
  return `₹${num.toLocaleString('en-IN')}`
}

export function PublicChallanSearchSection() {
  const [registrationInput, setRegistrationInput] = useState('')
  const [validationError, setValidationError] = useState('')
  const [loading, setLoading] = useState(false)
  const [apiError, setApiError] = useState('')
  const [result, setResult] = useState(null)
  const [expandedId, setExpandedId] = useState('')

  const handleSearch = async (e) => {
    e.preventDefault()
    setApiError('')
    setExpandedId('')

    const check = validatePublicRegistrationNumber(registrationInput)
    if (!check.valid) {
      setValidationError(check.error)
      setResult(null)
      return
    }

    setValidationError('')
    setLoading(true)

    try {
      const response = await fetch(
        `/api/public-vehicle-challans?registrationNumber=${encodeURIComponent(
          check.normalized
        )}`
      )
      const data = await response.json().catch(() => ({}))

      if (!response.ok || !data?.success) {
        setResult(null)
        setApiError(
          data?.error ||
            'Unable to check challan records right now. Please try again later.'
        )
        return
      }

      setResult(data)
    } catch {
      setResult(null)
      setApiError(
        'Network error while connecting to SmartTraffic lookup service. Please try again.'
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <section
      id="public-challan-search"
      className="bg-[#F5F7FA] py-16 px-4 sm:px-6 lg:px-8 border-b border-slate-200"
    >
      <div className="mx-auto max-w-6xl space-y-10">
        {/* Header & Search Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-10 shadow-sm">
          <div className="max-w-3xl mx-auto text-center space-y-3">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
              <FileSearch className="h-3.5 w-3.5" />
              Public Vehicle Lookup
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#101B2D]">
              Check Your Vehicle Challan Status
            </h2>
            <p className="text-sm sm:text-base text-slate-600">
              Check pending traffic challans, previous violations and vehicle records
              using your vehicle registration number.
            </p>
          </div>

          <form
            onSubmit={handleSearch}
            noValidate
            className="mt-7 max-w-2xl mx-auto space-y-3"
          >
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Car className="h-5 w-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="public-challan-reg-input"
                  name="registrationNumber"
                  type="text"
                  value={registrationInput}
                  onChange={(e) => {
                    setRegistrationInput(e.target.value.toUpperCase())
                    if (validationError) setValidationError('')
                  }}
                  placeholder="WB06AB1234"
                  aria-label="Vehicle Registration Number"
                  maxLength={16}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50/70 pl-11 pr-4 py-3.5 font-mono text-base font-semibold tracking-wider text-[#101B2D] placeholder:text-slate-400 focus:border-[#101B2D] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#101B2D]/15"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#101B2D] px-6 py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-[#182A46] disabled:opacity-60 cursor-pointer transition-colors"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Searching...
                  </>
                ) : (
                  <>
                    <Search className="h-4 w-4" />
                    Search Challans
                  </>
                )}
              </button>
            </div>

            {validationError && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                {validationError}
              </div>
            )}

            {apiError && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                {apiError}
              </div>
            )}
          </form>

          {/* Search Results Panel */}
          {result && (
            <div className="mt-8 pt-8 border-t border-slate-200 space-y-6">
              {/* Vehicle Info + Privacy Note */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Vehicle Information
                  </p>
                  <p className="font-mono text-xl font-bold text-[#101B2D]">
                    {result.vehicle?.registrationNumber}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 pt-1">
                    {result.vehicle?.vehicleCategory && (
                      <span>
                        Category:{' '}
                        <strong className="text-slate-900">
                          {result.vehicle.vehicleCategory}
                        </strong>
                      </span>
                    )}
                    {result.vehicle?.registrationState && (
                      <span>
                        State:{' '}
                        <strong className="text-slate-900">
                          {result.vehicle.registrationState}
                        </strong>
                      </span>
                    )}
                  </div>
                </div>
                <div className="max-w-sm rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-600 flex items-start gap-2">
                  <Lock className="h-4 w-4 text-slate-500 shrink-0 mt-0.5" />
                  <div>
                    <p>{result.vehicle?.ownerDisclosureNote}</p>
                    <Link
                      to="/login"
                      className="inline-block mt-1 font-semibold text-[#101B2D] underline hover:text-blue-700"
                    >
                      Sign in for Citizen Portal
                    </Link>
                  </div>
                </div>
              </div>

              {/* 3 Summary Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                  <p className="text-xs font-medium text-slate-500">Total Challans</p>
                  <p className="mt-1 text-2xl font-bold text-[#101B2D]">
                    {result.summary?.totalChallans ?? 0}
                  </p>
                </div>
                <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 shadow-xs">
                  <p className="text-xs font-medium text-amber-800">Pending Challans</p>
                  <p className="mt-1 text-2xl font-bold text-amber-700">
                    {result.summary?.pendingChallans ?? 0}
                  </p>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 shadow-xs">
                  <p className="text-xs font-medium text-emerald-800">Paid Challans</p>
                  <p className="mt-1 text-2xl font-bold text-emerald-700">
                    {result.summary?.paidChallans ?? 0}
                  </p>
                </div>
              </div>

              {/* Challan History or Empty State */}
              {!result.challans || result.challans.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center space-y-1.5">
                  <CheckCircle2 className="h-8 w-8 text-emerald-600 mx-auto" />
                  <p className="text-sm font-semibold text-[#101B2D]">
                    No challan records found for this vehicle in the available database.
                  </p>
                  <p className="text-xs text-slate-500 max-w-lg mx-auto">
                    Database coverage may be limited to SmartTraffic-recorded violations.
                    For official government confirmation, please check with your state
                    transport authority.
                  </p>
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
                  <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-[#101B2D]">
                      Challan History ({result.challans.length})
                    </h3>
                    <span className="text-xs text-slate-500">Sorted newest first</span>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {result.challans.map((ch) => {
                      const isOpen = expandedId === ch.challanId
                      const badgeStyle =
                        STATUS_BADGE_STYLES[ch.status] || STATUS_BADGE_STYLES.Pending
                      return (
                        <div key={ch.challanId} className="p-4 hover:bg-slate-50/60">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="space-y-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-xs font-bold text-[#101B2D]">
                                  {ch.challanId}
                                </span>
                                <span
                                  className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${badgeStyle}`}
                                >
                                  {ch.status}
                                </span>
                              </div>
                              <p className="text-sm font-semibold text-slate-900">
                                {ch.violationType}
                              </p>
                              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="h-3.5 w-3.5" />
                                  {formatDateDisplay(ch.violationDate)}
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <MapPin className="h-3.5 w-3.5" />
                                  {ch.location}
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center gap-3">
                              <div className="text-right">
                                <p className="text-sm font-bold text-[#101B2D]">
                                  {formatInr(ch.fineAmount)}
                                </p>
                                {ch.paymentDate && (
                                  <p className="text-[11px] text-emerald-700">
                                    Paid {formatDateDisplay(ch.paymentDate)}
                                  </p>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedId(isOpen ? '' : ch.challanId)
                                }
                                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                                aria-label="Toggle challan details"
                              >
                                {isOpen ? (
                                  <ChevronUp className="h-4 w-4" />
                                ) : (
                                  <ChevronDown className="h-4 w-4" />
                                )}
                              </button>
                            </div>
                          </div>

                          {isOpen && (
                            <div className="mt-3 pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-slate-600 bg-slate-50 rounded-lg p-3">
                              <div>
                                <span className="text-slate-400 block">Challan ID</span>
                                <span className="font-mono font-semibold text-slate-800">
                                  {ch.challanId}
                                </span>
                              </div>
                              <div>
                                <span className="text-slate-400 block">Due Date</span>
                                <span className="font-medium text-slate-800">
                                  {formatDateDisplay(ch.dueDate)}
                                </span>
                              </div>
                              <div>
                                <span className="text-slate-400 block">Payment Date</span>
                                <span className="font-medium text-slate-800">
                                  {ch.paymentDate
                                    ? formatDateDisplay(ch.paymentDate)
                                    : 'Not paid yet'}
                                </span>
                              </div>
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Below Search: How It Works, Why Use SmartTraffic?, Important Notice */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* How It Works */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-3">
            <h3 className="text-base font-bold text-[#101B2D] flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#F5A623]" />
              How It Works
            </h3>
            <ol className="space-y-2 text-xs sm:text-sm text-slate-600 list-decimal list-inside">
              <li>Enter your vehicle registration number.</li>
              <li>Search available challan records.</li>
              <li>Review your challan status.</li>
            </ol>
          </div>

          {/* Why Use SmartTraffic? */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-3">
            <h3 className="text-base font-bold text-[#101B2D] flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              Why Use SmartTraffic?
            </h3>
            <ul className="space-y-2 text-xs sm:text-sm text-slate-600 list-disc list-inside">
              <li>Quick challan lookup.</li>
              <li>Transparent violation history.</li>
              <li>Easy access to official services.</li>
            </ul>
          </div>

          {/* Important Notice */}
          <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-6 shadow-xs space-y-2.5">
            <h3 className="text-base font-bold text-[#101B2D] flex items-center gap-2">
              <Info className="h-4 w-4 text-amber-700" />
              Important Notice
            </h3>
            <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
              Information is retrieved from available SmartTraffic records. This service
              does not guarantee that all government traffic challans are included. For
              official confirmation, contact the relevant traffic authority.
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}
