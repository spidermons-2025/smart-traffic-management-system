import { useEffect, useMemo, useState } from 'react'
import { Download, FileSpreadsheet, Printer, Search, ShieldCheck } from 'lucide-react'
import { dashboardDataService } from '../../services/dashboardDataService'
import { downloadCsvReport } from '../../utils/csvExport'
import { buildReportDataset, REPORT_DOMAINS } from '../../utils/reportStudioEngine'
import { Alert } from '../ui/Alert'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { InputField } from '../ui/InputField'
import { PageHeader } from '../ui/PageHeader'
import { useLanguage } from '../../context/useLanguage'
import { GeminiTrafficAssistantCard } from '../common/GeminiTrafficAssistantCard'

/**
 * Advanced Report Studio (Admin Portal).
 * Generates permission-checked CSV and branded printable PDF reports across
 * all 9 SmartTraffic operational domains with multi-dimensional filtering.
 */
export function ReportStudioPanel({
  currentUser,
  violations = [],
  challans = [],
  payments = [],
  incidents = [],
  officers = [],
  junctions = [],
  emergencies = [],
  evidence = [],
}) {
  const { tLabel } = useLanguage()
  const [domainKey, setDomainKey] = useState('violations')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [officerId, setOfficerId] = useState('all')
  const [junctionId, setJunctionId] = useState('all')
  const [status, setStatus] = useState('all')
  const [category, setCategory] = useState('all')
  const [search, setSearch] = useState('')
  const [auditLogs, setAuditLogs] = useState([])

  useEffect(() => {
    if (currentUser?.roleKey !== 'admin') return
    let active = true
    dashboardDataService
      .getAllAuditLogs(150)
      .then((logs) => {
        if (active && Array.isArray(logs)) setAuditLogs(logs)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [currentUser?.roleKey])

  const report = useMemo(
    () =>
      buildReportDataset(
        domainKey,
        {
          violations,
          challans,
          payments,
          incidents,
          officers,
          junctions,
          emergencies,
          evidence,
          auditLogs,
        },
        { dateFrom, dateTo, officerId, junctionId, status, category, search },
        currentUser?.roleKey
      ),
    [
      domainKey,
      violations,
      challans,
      payments,
      incidents,
      officers,
      junctions,
      emergencies,
      evidence,
      auditLogs,
      dateFrom,
      dateTo,
      officerId,
      junctionId,
      status,
      category,
      search,
      currentUser?.roleKey,
    ]
  )

  const selectedOfficerLabel =
    officerId === 'all'
      ? ''
      : officers.find((o) => o.id === officerId)?.name || officerId

  const filterSummary = [
    dateFrom || dateTo ? `Dates: ${dateFrom || '*'} to ${dateTo || '*'}` : 'Dates: All',
    officerId !== 'all' ? `Officer: ${selectedOfficerLabel}` : '',
    junctionId !== 'all'
      ? `Junction: ${junctions.find((j) => j.junctionId === junctionId)?.name || junctionId}`
      : '',
    status !== 'all' ? `Status: ${status}` : '',
    category !== 'all' ? `Category: ${category}` : '',
    search ? `Search: "${search}"` : '',
  ]
    .filter(Boolean)
    .join(' | ')

  const handleExportCsv = () => {
    if (!report.authorized || !report.domain) return
    downloadCsvReport({
      filename: `smarttraffic-3.0-${report.domain.key}-report.csv`,
      title: `SmartTraffic 3.0 — ${report.domain.label} (${report.domain.dataTier})`,
      filterSummary,
      headers: report.headers,
      rows: report.rows,
    })
  }

  return (
    <div className="printable-document space-y-5">
      <div className="no-print">
        <PageHeader
          eyebrow="Enterprise Reporting & Governance"
          title="Advanced Report Studio"
          description="Generate permission-verified CSV and branded printable PDF reports across all 9 SmartTraffic operational domains."
          badges={
            <>
              <Badge variant="navy">
                <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                Admin Permission Verified
              </Badge>
              {report.domain && !String(report.domain.dataTier || '').startsWith('LIVE FIRESTORE') && (
                <Badge variant="cyan">{report.domain.dataTier}</Badge>
              )}
            </>
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={!report.authorized || report.rows.length === 0}
                onClick={handleExportCsv}
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                {tLabel('Export CSV')} ({report.rows.length})
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={!report.authorized}
                onClick={() => window.print()}
              >
                <Printer className="h-3.5 w-3.5 text-[#FFB547]" aria-hidden="true" />
                {tLabel('Print / Save Branded PDF')}
              </Button>
            </div>
          }
        />
      </div>

      {/* Domain Selector Pills (9 Domains) */}
      <div className="no-print flex flex-wrap gap-2 rounded-xl border border-[#DDE5F0] bg-white p-4">
        {REPORT_DOMAINS.map((d) => (
          <button
            key={d.key}
            type="button"
            onClick={() => {
              setDomainKey(d.key)
              setStatus('all')
              setCategory('all')
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              domainKey === d.key
                ? 'border-[#101B2D] bg-[#101B2D] text-white'
                : 'border-slate-200 bg-[#F5F7FB] text-[#17243A] hover:bg-slate-100'
            }`}
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-[#20C6D7]" aria-hidden="true" />
            {d.label}
          </button>
        ))}
      </div>

      {/* Multi-Filter Bar */}
      <div className="no-print grid grid-cols-1 gap-3 rounded-xl border border-[#DDE5F0] bg-white p-4 sm:grid-cols-12">
        <div className="sm:col-span-4">
          <InputField
            id="report-studio-search"
            placeholder="Search within selected report..."
            leftIcon={Search}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="sm:col-span-2">
          <input
            id="report-date-from"
            name="dateFrom"
            type="date"
            aria-label="Report date from"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="h-10 w-full rounded-md border border-slate-300 bg-white px-2 text-xs"
          />
        </div>
        <div className="sm:col-span-2">
          <input
            id="report-date-to"
            name="dateTo"
            type="date"
            aria-label="Report date to"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="h-10 w-full rounded-md border border-slate-300 bg-white px-2 text-xs"
          />
        </div>
        <div className="sm:col-span-2">
          <select
            id="report-officer-filter"
            name="officerId"
            aria-label="Filter by officer"
            value={officerId}
            onChange={(e) => setOfficerId(e.target.value)}
            className="h-10 w-full rounded-md border border-slate-300 bg-white px-2 text-xs"
          >
            <option value="all">All Officers</option>
            {officers.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2">
          <select
            id="report-junction-filter"
            name="junctionId"
            aria-label="Filter by junction"
            value={junctionId}
            onChange={(e) => setJunctionId(e.target.value)}
            className="h-10 w-full rounded-md border border-slate-300 bg-white px-2 text-xs"
          >
            <option value="all">All Junctions</option>
            {junctions.map((j) => (
              <option key={j.junctionId} value={j.junctionId}>
                {j.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {!report.authorized ? (
        <Alert variant="error" title="Permission Denied">
          {report.error}
        </Alert>
      ) : (
        <div className="rounded-xl border border-[#DDE5F0] bg-white p-5 space-y-4">
          {/* Branded Printable Header */}
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-widest text-[#20C6D7]">
                SMARTTRAFFIC 3.0 — INTELLIGENT URBAN MOBILITY PLATFORM
              </p>
              <h2 className="text-lg font-bold text-[#101B2D]">
                {report.domain.label}
              </h2>
              <p className="text-xs text-slate-500">
                Scope: {filterSummary}
                {!String(report.domain.dataTier || '').startsWith('LIVE FIRESTORE') && (
                  <>
                    {' '}
                    • Data Tier: <strong>{report.domain.dataTier}</strong>
                  </>
                )}
              </p>
            </div>
            <div className="text-right text-xs text-slate-500">
              <p className="font-semibold text-[#101B2D]">
                {report.rows.length} Matching Records
              </p>
              <p>Generated by {currentUser?.fullName || 'Administrator'}</p>
            </div>
          </div>

          {report.rows.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-xs text-slate-500">
              No records match the selected domain and filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-600">
                  <tr>
                    {report.headers.map((h) => (
                      <th key={h.key} className="px-3 py-2.5 whitespace-nowrap">
                        {h.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.rows.slice(0, 100).map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/70">
                      {report.headers.map((h) => (
                        <td
                          key={h.key}
                          className="px-3 py-2 text-slate-700 max-w-xs truncate"
                        >
                          {String(row[h.key] ?? '—')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              {report.rows.length > 100 && (
                <p className="mt-2 text-[11px] text-slate-500">
                  Showing first 100 rows in preview. Use Export CSV to download all{' '}
                  {report.rows.length} rows.
                </p>
              )}
            </div>
          )}
        </div>
      )}

      <GeminiTrafficAssistantCard
        contextSummary={`Report Domain: ${report.domain?.label || 'Traffic'}, Matching Rows: ${report.rows?.length || 0}, Scope: ${filterSummary}.`}
      />
    </div>
  )
}
