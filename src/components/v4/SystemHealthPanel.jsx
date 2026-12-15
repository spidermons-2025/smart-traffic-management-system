import { useEffect, useState } from 'react'
import { Activity, RefreshCw, Server } from 'lucide-react'
import { v4OperationsService } from '../../services/v4OperationsService'
import { Badge } from '../ui/Badge'

export function SystemHealthPanel() {
  const [health, setHealth] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const runCheck = async () => {
    setLoading(true)
    setError('')
    try {
      const data = await v4OperationsService.fetchSystemHealth()
      setHealth(data)
    } catch (err) {
      setError(err?.message || 'Unable to run system health check.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    runCheck()
  }, [])

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-[#101B2D] flex items-center gap-2">
            <Activity className="w-4 h-4 text-emerald-600" />
            System Health Monitoring (Admin-Only)
          </h2>
          <p className="text-xs text-slate-500">
            Real-time service dependency status and Firestore latency. No credentials or secrets are ever exposed.
          </p>
        </div>
        <button
          type="button"
          onClick={runCheck}
          disabled={loading}
          className="text-xs font-medium px-3 py-1.5 rounded-lg bg-[#101B2D] text-white hover:bg-[#182A46] flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Health Check
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900">
          {error}
        </div>
      )}

      {health && !health.success && health.error && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 space-y-1">
          <p className="font-semibold">
            {health.code === 'ADMIN_SDK_NOT_CONFIGURED'
              ? 'Server Admin SDK Not Configured (Client & Firestore Read Checked Independently)'
              : 'Backend Health Diagnostic'}
          </p>
          <p>{health.error}</p>
          {health.code === 'ADMIN_SDK_NOT_CONFIGURED' && (
            <p className="text-[11px] text-amber-800">
              Configure <code>FIREBASE_SERVICE_ACCOUNT_JSON</code> (or <code>FIREBASE_PROJECT_ID</code>,{' '}
              <code>FIREBASE_CLIENT_EMAIL</code>, and <code>FIREBASE_PRIVATE_KEY</code>) in Vercel / server
              environment variables to enable server-side Admin SDK checks.
            </p>
          )}
        </div>
      )}

      {health && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {(health.services || []).map((svc) => (
              <div key={svc.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <Server className="w-4 h-4 text-slate-500" />
                  <Badge
                    variant={
                      svc.status === 'Operational' || svc.status === 'Configured'
                        ? 'emerald'
                        : svc.status === 'Failed' || svc.status === 'Degraded'
                          ? 'red'
                          : svc.status === 'Not Configured' || svc.status === 'Optional / Unset'
                            ? 'amber'
                            : 'neutral'
                    }
                  >
                    {svc.status}
                  </Badge>
                </div>
                <p className="font-semibold text-[#101B2D]">{svc.name}</p>
                <p className="text-[11px] text-slate-500">{svc.detail}</p>
                {svc.latencyMs !== null && svc.latencyMs !== undefined && (
                  <p className="text-[11px] font-mono text-slate-600">Latency: {svc.latencyMs} ms</p>
                )}
              </div>
            ))}
          </div>
          <p className="text-[11px] text-slate-400">
            Last checked: {new Date(health.checkedAt).toLocaleString()}
            {health.totalResponseMs !== null && health.totalResponseMs !== undefined
              ? ` (${health.totalResponseMs} ms)`
              : ''}
          </p>
        </>
      )}
    </div>
  )
}
