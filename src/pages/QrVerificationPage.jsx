import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Car, FileText, Lock, QrCode, Search, ShieldCheck } from 'lucide-react'
import { StatusBadge } from '../components/dashboard/StatusBadge'
import { Alert } from '../components/ui/Alert'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { InputField } from '../components/ui/InputField'
import { useAuth } from '../context/useAuth'
import { MainLayout } from '../layouts/MainLayout'
import { dashboardDataService } from '../services/dashboardDataService'
import { formatInr } from '../utils/formatters'

/**
 * Authorized QR Reference Verification Page (`/verify` and `/verify/:kind/:recordId`).
 * Strictly requires an authorized signed-in account (validated by Firestore Rules)
 * and renders ONLY non-PII vehicle or E-Challan compliance status.
 */
export function QrVerificationPage() {
  const { kind: paramKind, recordId: paramId } = useParams()
  const navigate = useNavigate()
  const { user, dashboardPath } = useAuth()

  const [kind, setKind] = useState(paramKind === 'challan' ? 'challan' : 'vehicle')
  const [recordId, setRecordId] = useState(paramId || '')
  const [lookupState, setLookupState] = useState({
    loading: false,
    result: null,
  })

  useEffect(() => {
    let active = true
    if (!paramId || !paramKind) return undefined
    Promise.resolve()
      .then(() => {
        if (active) setLookupState({ loading: true, result: null })
        return dashboardDataService.verifyQrReference(paramKind, paramId, user)
      })
      .then((res) => {
        if (active) setLookupState({ loading: false, result: res })
      })
      .catch(() => {
        if (active) {
          setLookupState({
            loading: false,
            result: { success: false, error: 'Verification request failed.' },
          })
        }
      })
    return () => {
      active = false
    }
  }, [paramKind, paramId, user])

  const { loading, result } = lookupState

  const handleLookup = (e) => {
    e.preventDefault()
    if (!recordId.trim()) return
    navigate(`/verify/${kind}/${encodeURIComponent(recordId.trim())}`)
  }

  return (
    <MainLayout>
      <section className="mx-auto max-w-3xl px-4 py-12 sm:px-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to={user ? dashboardPath : '/'}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#182A46] hover:text-[#20C6D7]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {user ? 'Back to Portal' : 'Back to Home'}
          </Link>
          <Badge variant="navy">
            <QrCode className="h-3.5 w-3.5 text-[#20C6D7]" aria-hidden="true" />
            QR Compliance Verifier (No PII)
          </Badge>
        </div>

        <div className="clay-card p-6 sm:p-8 space-y-5 bg-white">
          <div>
            <h1 className="text-2xl font-bold text-[#101B32]">
              QR Vehicle &amp; E-Challan Verification
            </h1>
            <p className="mt-1 text-sm text-[#74839A]">
              Verify a SmartTraffic Vehicle ID or E-Challan ID. Access is strictly
              controlled by role permissions, and citizen contact details are never
              returned.
            </p>
          </div>

          <form onSubmit={handleLookup} className="grid grid-cols-1 gap-3 sm:grid-cols-12 items-end">
            <div className="sm:col-span-3 space-y-1.5">
              <label htmlFor="qr-kind" className="block text-xs font-semibold text-slate-700">
                Record Type
              </label>
              <select
                id="qr-kind"
                value={kind}
                onChange={(e) => setKind(e.target.value)}
                className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="vehicle">Vehicle ID</option>
                <option value="challan">E-Challan ID</option>
              </select>
            </div>
            <div className="sm:col-span-6">
              <InputField
                id="qr-id-input"
                label="Reference ID"
                placeholder="VEH-... or CHL-VIO-..."
                value={recordId}
                onChange={(e) => setRecordId(e.target.value)}
              />
            </div>
            <div className="sm:col-span-3">
              <Button type="submit" variant="primary" size="md" className="w-full">
                <Search className="h-4 w-4" aria-hidden="true" />
                Verify
              </Button>
            </div>
          </form>

          {loading && (
            <div className="rounded-lg border border-slate-200 bg-[#F5F7FB] p-6 text-center text-sm text-slate-600">
              Verifying QR reference in Cloud Firestore...
            </div>
          )}

          {!loading && result && !result.success && (
            <Alert
              variant={result.restricted ? 'warning' : 'error'}
              title={result.restricted ? 'Access Restricted' : 'Verification Failed'}
            >
              <div className="space-y-2">
                <p>{result.error}</p>
                {!user && (
                  <Button to="/login" variant="primary" size="sm">
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    Sign In to Verify Record
                  </Button>
                )}
              </div>
            </Alert>
          )}

          {!loading && result?.success && result.record && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200/70 pb-3">
                <div className="flex items-center gap-2">
                  {result.kind === 'vehicle' ? (
                    <Car className="h-5 w-5 text-[#101B32]" aria-hidden="true" />
                  ) : (
                    <FileText className="h-5 w-5 text-[#101B32]" aria-hidden="true" />
                  )}
                  <h2 className="text-base font-bold text-[#101B32]">
                    {result.kind === 'vehicle'
                      ? `Vehicle ${result.record.registrationNumber}`
                      : `E-Challan ${result.record.challanNumber}`}
                  </h2>
                </div>
                <StatusBadge status={result.record.status} />
              </div>

              {result.kind === 'vehicle' ? (
                <dl className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
                  <div>
                    <dt className="text-slate-500">Vehicle ID</dt>
                    <dd className="font-mono font-semibold text-[#101B32]">
                      {result.record.vehicleId}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Make / Model</dt>
                    <dd className="font-semibold text-[#101B32]">
                      {result.record.manufacturer} {result.record.model}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Class / Fuel</dt>
                    <dd className="font-semibold text-[#101B32]">
                      {result.record.vehicleType} • {result.record.fuelType}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Color</dt>
                    <dd>{result.record.color}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Verified At</dt>
                    <dd className="font-mono">{result.record.verifiedAt || 'Pending'}</dd>
                  </div>
                </dl>
              ) : (
                <dl className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
                  <div>
                    <dt className="text-slate-500">Challan ID</dt>
                    <dd className="font-mono font-semibold text-[#101B32]">
                      {result.record.challanId}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Vehicle Plate</dt>
                    <dd className="font-mono font-semibold text-[#101B32]">
                      {result.record.registrationNumber}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Offense</dt>
                    <dd className="font-semibold text-[#101B32]">
                      {result.record.violationType}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Fine Amount</dt>
                    <dd className="font-bold text-[#101B32]">
                      {formatInr(result.record.fineAmount)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Issued</dt>
                    <dd className="font-mono">{result.record.issuedAt || '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Due Date</dt>
                    <dd className="font-mono">{result.record.dueAt || '—'}</dd>
                  </div>
                </dl>
              )}

              <div className="flex items-center gap-2 text-[11px] text-emerald-900 pt-2 border-t border-emerald-200/70">
                <ShieldCheck className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
                <span>
                  Verified against Firestore Security Rules. Private owner contact fields
                  are excluded from QR verification views.
                </span>
              </div>
            </div>
          )}
        </div>
      </section>
    </MainLayout>
  )
}
