import { useEffect, useMemo, useState } from 'react'
import { Download, RefreshCw, Search, ShieldCheck } from 'lucide-react'
import { dashboardDataService } from '../../services/dashboardDataService'
import { downloadCsvReport } from '../../utils/csvExport'
import { DataTable } from '../dashboard/DataTable'
import { Alert } from '../ui/Alert'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { InputField } from '../ui/InputField'
import { PageHeader } from '../ui/PageHeader'

/**
 * Admin System-Wide Audit Log Viewer (`users/admin/activities`).
 * Immutable append-only events guarded by Firestore Security Rules.
 */
export function AuditLogsPanel() {
  const [logs, setLogs] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('all')
  const [refreshTick, setRefreshTick] = useState(0)

  const triggerReload = () => {
    setLoading(true)
    setError('')
    setRefreshTick((t) => t + 1)
  }

  useEffect(() => {
    let active = true
    dashboardDataService
      .getAllAuditLogs(150)
      .then((items) => {
        if (!active) return
        setLogs(items)
        setError('')
        setLoading(false)
      })
      .catch((err) => {
        if (!active) return
        setError(err?.message || 'Unable to load system audit logs.')
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [refreshTick])

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase()
    return logs.filter((l) => {
      const mRole = roleFilter === 'all' || l.actorRole === roleFilter
      const mQ =
        !q ||
        l.id.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q) ||
        l.actorName.toLowerCase().includes(q) ||
        l.targetId.toLowerCase().includes(q) ||
        l.description.toLowerCase().includes(q)
      return mRole && mQ
    })
  }, [logs, search, roleFilter])

  const handleExport = () => {
    downloadCsvReport({
      filename: 'smarttraffic_audit_logs.csv',
      title: 'System-Wide Audit Logs',
      filterSummary: `Role=${roleFilter}${search ? `, Query=${search}` : ''}`,
      headers: [
        { key: 'id', label: 'Event ID' },
        { key: 'actorName', label: 'Actor Name' },
        { key: 'actorRole', label: 'Role' },
        { key: 'action', label: 'Action' },
        { key: 'targetType', label: 'Entity Type' },
        { key: 'targetId', label: 'Target ID' },
        { key: 'description', label: 'Summary' },
        { key: 'timestamp', label: 'Timestamp' },
      ],
      rows: filteredLogs,
    })
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Governance & Compliance"
        title="System-Wide Audit Logs"
        description="Inspect append-only platform activity events recorded across vehicle reviews, violations, E-Challans, appeals, junctions, incidents, and evidence access."
        badges={
          <>
            <Badge variant="green">
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              Append-Only Rules Enforced
            </Badge>
          </>
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={triggerReload}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Refresh
            </Button>
            <Button variant="primary" size="sm" onClick={handleExport} disabled={filteredLogs.length === 0}>
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export CSV
            </Button>
          </div>
        }
      />

      <Alert variant="info" title="Audit Scope Notice">
        Activity entries are append-only in Cloud Firestore (`update, delete: if false`),
        preventing client-side tampering or history deletion. They record application events
        without storing passwords or secrets.
      </Alert>

      <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#DDE5F0] bg-white p-4 sm:grid-cols-12">
        <div className="sm:col-span-8">
          <InputField
            id="audit-search-input"
            placeholder="Search Event ID, actor, action, target ID, or summary..."
            leftIcon={Search}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="sm:col-span-4">
          <select
            id="audit-role-filter"
            name="auditRoleFilter"
            aria-label="Filter audit logs by actor role"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
          >
            <option value="all">All Roles</option>
            <option value="admin">Administrator</option>
            <option value="office">Traffic Official</option>
            <option value="citizen">Citizen</option>
          </select>
        </div>
      </div>

      <DataTable
        loading={loading}
        error={error}
        onRetry={triggerReload}
        rows={filteredLogs}
        rowKey="id"
        emptyTitle="No matching audit events"
        emptyDescription="Actions across portals generate immutable activity entries here."
        columns={[
          {
            key: 'id',
            label: 'Event ID',
            render: (l) => (
              <span className="font-mono text-xs font-semibold text-[#101B32]">{l.id}</span>
            ),
          },
          {
            key: 'actor',
            label: 'Actor',
            render: (l) => (
              <div className="text-xs">
                <p className="font-semibold text-[#17243A]">{l.actorName || l.actorId}</p>
                <p className="uppercase text-[10px] font-semibold text-[#74839A]">{l.actorRole}</p>
              </div>
            ),
          },
          {
            key: 'action',
            label: 'Action',
            render: (l) => <Badge variant="navy">{l.action}</Badge>,
          },
          {
            key: 'target',
            label: 'Related Entity',
            render: (l) => (
              <span className="font-mono text-xs text-slate-600">
                {l.targetType}: {l.targetId || '—'}
              </span>
            ),
          },
          {
            key: 'description',
            label: 'Change Summary',
            render: (l) => <p className="max-w-sm text-xs text-slate-700">{l.description}</p>,
          },
          {
            key: 'timestamp',
            label: 'Timestamp',
            render: (l) => (
              <span className="font-mono text-xs text-slate-500 whitespace-nowrap">
                {l.timestamp || '—'}
              </span>
            ),
          },
        ]}
      />
    </div>
  )
}
