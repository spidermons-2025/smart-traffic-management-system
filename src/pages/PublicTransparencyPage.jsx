import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, ArrowLeft, BookOpen, ShieldCheck } from 'lucide-react'
import { StatusBadge } from '../components/dashboard/StatusBadge'
import { Alert } from '../components/ui/Alert'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { EmptyState } from '../components/ui/EmptyState'
import { MainLayout } from '../layouts/MainLayout'
import { dashboardDataService } from '../services/dashboardDataService'
import { formatInr } from '../utils/formatters'

/**
 * Public Civic Transparency Portal (`/transparency`).
 * Surfaces anonymized city traffic notices, active penalty schedules, and safety guidance
 * without exposing citizen PII, private vehicle records, or internal officer notes.
 */
export function PublicTransparencyPage() {
  const [data, setData] = useState({ notices: [], activeViolationRules: [] })
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    dashboardDataService
      .getPublicTransparencyData()
      .then((res) => {
        if (active) setData(res)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  return (
    <MainLayout>
      <section className="border-b border-[#DDE5F0] bg-[#101B32] py-12 text-[#F4F8FF]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#20C6D7] hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to SmartTraffic Home
            </Link>
            <div className="flex flex-wrap gap-2">
              <Badge variant="darkEmerald">Zero PII Exposed</Badge>
              <Badge variant="darkCyan">Anonymized Civic Feeds</Badge>
            </div>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Public Road Safety &amp; Transparency Portal
          </h1>
          <p className="max-w-3xl text-sm leading-relaxed text-[#B8CCF0]">
            View anonymized public road advisories published by Traffic Administration,
            standard traffic fine rules, and civic safety guidelines. Private citizen
            identities, plates, and evidence files are strictly excluded.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 space-y-10">
        <Alert variant="info" title="Data Protection & Scope">
          Public notices appear here only after an Administrator publishes an anonymized
          incident summary. Citizens must sign in to report new issues or inspect their own
          E-Challans.
        </Alert>

        {/* Active Public Advisories */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-bold text-[#17243A] flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-[#FFB547]" aria-hidden="true" />
              Published City Traffic Advisories ({data.notices.length})
            </h2>
            <Button to="/login?mode=register" variant="primary" size="sm">
              Sign In to Report Hazard
            </Button>
          </div>

          {loading ? (
            <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
              Loading anonymized civic notices...
            </div>
          ) : data.notices.length === 0 ? (
            <EmptyState
              title="No active public road advisories"
              description="Administrators can publish anonymized incident advisories from Incident Management without revealing reporter details."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {data.notices.map((n) => (
                <article
                  key={n.id}
                  className="clay-card border border-slate-200 bg-white p-5 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-[#101B32]">
                      {n.id}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <StatusBadge status={n.severity} />
                      <StatusBadge status={n.advisoryStatus} />
                    </div>
                  </div>
                  <h3 className="text-base font-bold text-[#17243A]">
                    {n.category} — {n.location}
                  </h3>
                  <p className="text-xs leading-relaxed text-[#74839A]">{n.summary}</p>
                  <p className="font-mono text-[11px] text-slate-400">
                    Updated: {n.updatedAt || 'Recorded'}
                  </p>
                </article>
              ))}
            </div>
          )}
        </div>

        {/* Standard Offense & Fine Schedule */}
        <div className="space-y-4">
          <h2 className="text-xl font-bold text-[#17243A] flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-[#20C6D7]" aria-hidden="true" />
            Configured Violation Penalty Schedule ({data.activeViolationRules.length})
          </h2>
          {data.activeViolationRules.length === 0 ? (
            <EmptyState
              title="Penalty catalog available after Administrator configuration"
              description="Configured active violation categories will appear publicly once enabled by Traffic Administration."
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-[#F5F7FB] text-[11px] font-semibold uppercase tracking-wider text-[#74839A]">
                  <tr>
                    <th className="px-4 py-3">Violation Category</th>
                    <th className="px-4 py-3">Vehicle Class</th>
                    <th className="px-4 py-3">Severity</th>
                    <th className="px-4 py-3">Reference</th>
                    <th className="px-4 py-3">Standard Fine (Demo Schedule)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.activeViolationRules.map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-3 font-semibold text-[#17243A]">{r.name}</td>
                      <td className="px-4 py-3 text-slate-600">{r.vehicleCategory}</td>
                      <td className="px-4 py-3">
                        <StatusBadge status={r.severity} />
                      </td>
                      <td className="px-4 py-3 text-slate-500">{r.legalReference || '—'}</td>
                      <td className="px-4 py-3 font-bold text-[#101B32]">
                        {formatInr(r.defaultFineAmount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 flex items-start gap-3 text-xs text-slate-600">
          <ShieldCheck className="h-5 w-5 text-[#37D6A0] shrink-0" aria-hidden="true" />
          <p>
            <strong>Privacy Guarantee:</strong> SmartTraffic enforces document-level and
            collection-level isolation in Cloud Firestore Security Rules. Public portals
            never query user profiles, vehicle ownership, phone numbers, or payment
            sessions.
          </p>
        </div>
      </section>
    </MainLayout>
  )
}
